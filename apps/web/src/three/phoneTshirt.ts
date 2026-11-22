// Maillage importé depuis le téléphone (tshirt.glb) : le fichier d'origine ne contient que des
// positions, des normales et un unique matériau. On ajoute ici ce qui manque pour la plateforme :
// unités en millimètres, découpage devant/dos, coordonnées d'impression (dpUv) et extensions des panneaux.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MeshData, PanelMesh, TshirtModel, Vec3 } from '@dprinting/core';

export const PHONE_TSHIRT_URL = '/models/tshirt.glb';

/** Le fichier est en mètres (glTF) ; la scène travaille en millimètres. */
const UNIT_TO_MM = 1000;

/** Bas du col mesuré sur le fichier (mm) : origine des zones d'impression, devant et dos. */
const NECK_BOTTOM = { front: 595, back: 670 };

type PartId = 'body' | 'yoke' | 'sleeveLeft' | 'sleeveRight' | 'collar';

type Source = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
};

/** Découpe le maillage en pièces connexes (corps, empiècement, manches, col). */
function components(indices: Uint32Array, count: number): { root: Int32Array; tris: Map<number, number[]> } {
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let t = 0; t < indices.length; t += 3) {
    union(indices[t], indices[t + 1]);
    union(indices[t + 1], indices[t + 2]);
  }
  const tris = new Map<number, number[]>();
  for (let t = 0; t < indices.length; t += 3) {
    const root = find(indices[t]);
    let list = tris.get(root);
    if (!list) tris.set(root, (list = []));
    list.push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return { root: parent, tris };
}

function bounds(positions: Float32Array, tris: number[]): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const index of tris) {
    for (let a = 0; a < 3; a++) {
      const value = positions[index * 3 + a];
      if (value < min[a]) min[a] = value;
      if (value > max[a]) max[a] = value;
    }
  }
  return { min, max };
}

function classify(positions: Float32Array, tris: number[]): PartId {
  const { min, max } = bounds(positions, tris);
  const width = max[0] - min[0];
  if (min[0] > 100) return 'sleeveLeft';
  if (max[0] < -100) return 'sleeveRight';
  if (min[1] > 550 && width < 250) return 'collar';
  if (min[1] < 10) return 'body';
  return 'yoke';
}

function emptyMesh(source: Source, tris: number[]): MeshData {
  const count = source.positions.length / 3;
  const uvs = new Float32Array(count * 2).fill(0.5);
  const uvs2 = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    uvs2[i * 2] = source.positions[i * 3] / 50;
    uvs2[i * 2 + 1] = source.positions[i * 3 + 1] / 50;
  }
  return {
    positions: source.positions,
    normals: source.normals,
    uvs,
    uvs2,
    indices: Uint32Array.from(tris),
  };
}

/** Panneau devant/dos : u = x, v = distance sous le bas du col, comme le patron du projet. */
function panel(source: Source, tris: number[], front: boolean): PanelMesh {
  const yRef = front ? NECK_BOTTOM.front : NECK_BOTTOM.back;
  const used = new Set<number>(tris);
  const ext = { uMin: Infinity, uMax: -Infinity, vMin: Infinity, vMax: -Infinity };
  for (const index of used) {
    const u = source.positions[index * 3];
    const v = yRef - source.positions[index * 3 + 1];
    if (u < ext.uMin) ext.uMin = u;
    if (u > ext.uMax) ext.uMax = u;
    if (v < ext.vMin) ext.vMin = v;
    if (v > ext.vMax) ext.vMax = v;
  }
  const count = source.positions.length / 3;
  const uvs = new Float32Array(count * 2);
  const uvs2 = new Float32Array(count * 2);
  const du = Math.max(1e-6, ext.uMax - ext.uMin);
  const dv = Math.max(1e-6, ext.vMax - ext.vMin);
  for (let i = 0; i < count; i++) {
    const u = source.positions[i * 3];
    const v = yRef - source.positions[i * 3 + 1];
    uvs[i * 2] = (u - ext.uMin) / du;
    uvs[i * 2 + 1] = 1 - (v - ext.vMin) / dv;
    uvs2[i * 2] = u / 50;
    uvs2[i * 2 + 1] = v / 50;
  }
  return {
    positions: source.positions,
    normals: source.normals,
    uvs,
    uvs2,
    indices: Uint32Array.from(tris),
    extents: ext,
  };
}

/** Convertit la scène glTF du téléphone en modèle compatible avec le studio. */
export function convertPhoneTshirt(root: THREE.Object3D): TshirtModel {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  root.traverse(object => {
    if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh);
  });
  const mesh = meshes[0];
  if (!mesh) throw new Error('Le fichier GLB ne contient aucun maillage.');

  const geometry = mesh.geometry as THREE.BufferGeometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const count = position.count;

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(UNIT_TO_MM);
    positions[i * 3] = point.x;
    positions[i * 3 + 1] = point.y;
    positions[i * 3 + 2] = point.z;
    if (normal) {
      direction.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      normals[i * 3] = direction.x;
      normals[i * 3 + 1] = direction.y;
      normals[i * 3 + 2] = direction.z;
    }
  }

  let indices: Uint32Array;
  if (geometry.index) {
    const array = geometry.index.array;
    indices = array instanceof Uint32Array ? array : Uint32Array.from(array);
  } else {
    indices = new Uint32Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
  }

  const source: Source = { positions, normals, indices };
  const { tris } = components(indices, count);

  const parts: Record<PartId, number[]> = {
    body: [], yoke: [], sleeveLeft: [], sleeveRight: [], collar: [],
  };
  for (const [root, list] of tris) {
    const id = classify(positions, list);
    parts[id].push(...list);
    // Le nom du composant n'est pas conservé par le fichier : on garde l'ordre des pièces via l'id.
    void root;
  }

  // Corps + empiècement : le devant est la moitié z > 0, le dos la moitié z < 0 (couture sur les côtés).
  const frontTris: number[] = [];
  const backTris: number[] = [];
  for (const list of [parts.body, parts.yoke]) {
    for (let t = 0; t < list.length; t += 3) {
      const z = (positions[list[t] * 3 + 2] + positions[list[t + 1] * 3 + 2] + positions[list[t + 2] * 3 + 2]) / 3;
      if (z >= 0) frontTris.push(list[t], list[t + 1], list[t + 2]);
      else backTris.push(list[t], list[t + 1], list[t + 2]);
    }
  }

  const front = panel(source, frontTris, true);
  const back = panel(source, backTris, false);
  const sleeveLeft = emptyMesh(source, parts.sleeveLeft);
  const sleeveRight = emptyMesh(source, parts.sleeveRight);
  const collar = emptyMesh(source, parts.collar);

  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 3; a++) {
      const value = positions[i * 3 + a];
      if (value < min[a]) min[a] = value;
      if (value > max[a]) max[a] = value;
    }
  }

  return { front, back, sleeveLeft, sleeveRight, collar, bounds: { min, max } };
}

/** Charge le fichier du téléphone (chemin public) et le convertit. */
export async function loadPhoneTshirt(url: string = PHONE_TSHIRT_URL): Promise<TshirtModel> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return convertPhoneTshirt(gltf.scene);
}
