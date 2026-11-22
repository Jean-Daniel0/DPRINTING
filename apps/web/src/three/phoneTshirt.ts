// Maillage importé (tshirt.glb) : le fichier ne contient que la géométrie (sommets, normales, faces).
// On ajoute ici ce qui manque pour la plateforme : découpage devant/dos, manches, col, coordonnées
// d'impression (dpUv) et extensions des panneaux. La couleur est fournie par les matériaux du studio.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MeshData, PanelMesh, TshirtModel, Vec3 } from '@dprinting/core';

export const PHONE_TSHIRT_URL = '/models/tshirt.glb';

type Source = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
};

type Piece = { root: number; list: number[]; min: Vec3; max: Vec3; tris: number };

/** Découpe le maillage en pièces connexes (panneaux, manches, col, ourlets). */
function pieces(source: Source): Piece[] {
  const count = source.positions.length / 3;
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let t = 0; t < source.indices.length; t += 3) {
    const a = find(source.indices[t]);
    const b = find(source.indices[t + 1]);
    const c = find(source.indices[t + 2]);
    if (b !== a) parent[b] = a;
    if (c !== a) parent[c] = a;
  }
  const grouped = new Map<number, number[]>();
  for (let t = 0; t < source.indices.length; t += 3) {
    const root = find(source.indices[t]);
    let list = grouped.get(root);
    if (!list) grouped.set(root, (list = []));
    list.push(source.indices[t], source.indices[t + 1], source.indices[t + 2]);
  }
  const out: Piece[] = [];
  for (const [root, list] of grouped) {
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const index of list) {
      for (let a = 0; a < 3; a++) {
        const value = source.positions[index * 3 + a];
        if (value < min[a]) min[a] = value;
        if (value > max[a]) max[a] = value;
      }
    }
    out.push({ root, list, min, max, tris: list.length / 3 });
  }
  return out;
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

/** Panneau devant/dos : u = x, v = distance sous le bas du col (comme le patron du projet). */
function panel(source: Source, tris: number[], yRef: number): PanelMesh {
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

/** Convertit la scène glTF importée en modèle compatible avec le studio. */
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
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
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
  const all = pieces(source);

  // Bornes globales (le fichier est déjà en millimètres, centré, posé sur y = 0).
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    for (let a = 0; a < 3; a++) {
      const value = positions[i * 3 + a];
      if (value < min[a]) min[a] = value;
      if (value > max[a]) max[a] = value;
    }
  }
  const height = max[1] - min[1];
  const width = max[0] - min[0];

  const sorted = [...all].sort((a, b) => b.tris - a.tris);
  const bodyA = sorted[0];
  const bodyB = sorted[1];
  const frontPiece = bodyA.max[2] > bodyB.max[2] ? bodyA : bodyB;
  const backPiece = frontPiece === bodyA ? bodyB : bodyA;

  const sleeveLeft: number[] = [];
  const sleeveRight: number[] = [];
  const collar: number[] = [];
  const trim: number[] = [];
  for (const piece of sorted.slice(2)) {
    if (piece.min[0] > 150) sleeveLeft.push(...piece.list);
    else if (piece.max[0] < -150) sleeveRight.push(...piece.list);
    else if (piece.min[1] > min[1] + height * 0.85) collar.push(...piece.list);
    else trim.push(...piece.list);
  }
  // Ourlets et finitions : même tissu que les manches, sans impression.
  sleeveLeft.push(...trim);

  // Bas du col devant/dos, mesuré au centre : origine des zones d'impression.
  const collarVertices = new Set<number>(collar);
  const nearCenter = width * 0.05;
  const neckFront: number[] = [];
  const neckBack: number[] = [];
  for (const index of collarVertices) {
    if (Math.abs(positions[index * 3]) > nearCenter) continue;
    (positions[index * 3 + 2] > 0 ? neckFront : neckBack).push(positions[index * 3 + 1]);
  }
  const yRefFront = neckFront.length ? Math.min(...neckFront) : min[1] + height * 0.92;
  const yRefBack = neckBack.length ? Math.min(...neckBack) : min[1] + height * 0.95;

  return {
    front: panel(source, frontPiece.list, yRefFront),
    back: panel(source, backPiece.list, yRefBack),
    sleeveLeft: emptyMesh(source, sleeveLeft),
    sleeveRight: emptyMesh(source, sleeveRight),
    collar: emptyMesh(source, collar),
    bounds: { min, max },
  };
}

/** Charge le fichier importé (chemin public) et le convertit. */
export async function loadPhoneTshirt(url: string = PHONE_TSHIRT_URL): Promise<TshirtModel> {
  const gltf = await new GLTFLoader().loadAsync(url);
  return convertPhoneTshirt(gltf.scene);
}
