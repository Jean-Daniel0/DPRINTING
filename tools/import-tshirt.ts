// Importe un GLB de vêtement (ex. male_basic_t_shirt.glb) vers un GLB compact prêt pour le studio :
// orientation Y-haut, millimètres, centré, hauteur 700 mm, sans textures ni matériaux.
// Usage : npx tsx tools/import-tshirt.ts <source.glb> [sortie.glb]
import fs from 'node:fs';
import path from 'node:path';

type Mat4 = number[];

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function nodeMatrix(node: { matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }): Mat4 {
  if (node.matrix) return node.matrix.slice();
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2;
  const yy = qy * y2, yz = qy * z2, zz = qz * z2;
  const wx = qw * x2, wy = qw * y2, wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

type Accessor = { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string };

function readAccessor(json: any, bin: Buffer, index: number): { values: Float32Array | Uint32Array; itemSize: number } {
  const accessor: Accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const itemSize = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type] ?? 1;
  const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[accessor.componentType] ?? 4;
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? itemSize * size;
  const values = accessor.componentType === 5126
    ? new Float32Array(accessor.count * itemSize)
    : new Uint32Array(accessor.count * itemSize);
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < itemSize; c++) {
      const at = offset + i * stride + c * size;
      const value = accessor.componentType === 5126
        ? bin.readFloatLE(at)
        : accessor.componentType === 5125
          ? bin.readUInt32LE(at)
          : accessor.componentType === 5123
            ? bin.readUInt16LE(at)
            : bin.readUInt8(at);
      values[i * itemSize + c] = value;
    }
  }
  return { values, itemSize };
}

function readGlb(file: string) {
  const data = fs.readFileSync(file);
  if (data.toString('ascii', 0, 4) !== 'glTF') throw new Error('Ce fichier n’est pas un GLB.');
  let offset = 12;
  let json: any = null;
  let bin = Buffer.alloc(0);
  while (offset < data.length) {
    const length = data.readUInt32LE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    const body = data.subarray(offset + 8, offset + 8 + length);
    if (type.startsWith('JSON')) json = JSON.parse(body.toString());
    else if (type.startsWith('BIN')) bin = body;
    offset += 8 + length;
  }
  if (!json) throw new Error('Chunk JSON absent.');
  return { json, bin };
}

function meshWorldMatrix(json: any): Mat4 {
  const scene = json.scenes?.[json.scene ?? 0];
  const nodes = json.nodes ?? [];
  let found: Mat4 | null = null;
  const walk = (index: number, parent: Mat4) => {
    if (found) return;
    const node = nodes[index];
    const world = multiply(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      found = world;
      return;
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const index of scene?.nodes ?? []) walk(index, IDENTITY);
  return found ?? IDENTITY;
}

function pad4(buffer: Buffer, fill: number): Buffer {
  const rest = (4 - (buffer.length % 4)) % 4;
  return rest ? Buffer.concat([buffer, Buffer.alloc(rest, fill)]) : buffer;
}

function writeGlb(file: string, positions: Float32Array, normals: Float32Array, indices: Uint32Array) {
  const pos = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
  const nor = Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength);
  const idx = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength);
  const bin = Buffer.concat([pos, nor, idx]);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], positions[i + a]);
      max[a] = Math.max(max[a], positions[i + a]);
    }
  }
  const json = {
    asset: { version: '2.0', generator: 'dprinting-import' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'TShirt' }],
    meshes: [{ name: 'TShirt', primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, mode: 4 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length, byteLength: nor.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length + nor.length, byteLength: idx.length, target: 34963 },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  const jsonChunk = pad4(Buffer.from(JSON.stringify(json)), 0x20);
  const binChunk = pad4(bin, 0);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.write('JSON', 4, 'ascii');
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.write('BIN\0', 4, 'ascii');
  fs.writeFileSync(file, Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]));
}

function main() {
  const source = process.argv[2];
  const target = process.argv[3] ?? 'apps/web/public/models/tshirt.glb';
  if (!source) throw new Error('Usage : npx tsx tools/import-tshirt.ts <source.glb> [sortie.glb]');

  const { json, bin } = readGlb(source);
  const mesh = json.meshes[0];
  const primitive = mesh.primitives[0];
  const positionAccessor = readAccessor(json, bin, primitive.attributes.POSITION);
  const normalAccessor = readAccessor(json, bin, primitive.attributes.NORMAL);
  const indexAccessor = readAccessor(json, bin, primitive.indices);

  const world = meshWorldMatrix(json);
  const count = positionAccessor.values.length / 3;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = positionAccessor.values[i * 3];
    const y = positionAccessor.values[i * 3 + 1];
    const z = positionAccessor.values[i * 3 + 2];
    positions[i * 3] = (world[0] * x + world[4] * y + world[8] * z + world[12]) * 1000;
    positions[i * 3 + 1] = (world[1] * x + world[5] * y + world[9] * z + world[13]) * 1000;
    positions[i * 3 + 2] = (world[2] * x + world[6] * y + world[10] * z + world[14]) * 1000;
    const nx = normalAccessor.values[i * 3];
    const ny = normalAccessor.values[i * 3 + 1];
    const nz = normalAccessor.values[i * 3 + 2];
    const tx = world[0] * nx + world[4] * ny + world[8] * nz;
    const ty = world[1] * nx + world[5] * ny + world[9] * nz;
    const tz = world[2] * nx + world[6] * ny + world[10] * nz;
    const length = Math.hypot(tx, ty, tz) || 1;
    normals[i * 3] = tx / length;
    normals[i * 3 + 1] = ty / length;
    normals[i * 3 + 2] = tz / length;
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); maxX = Math.max(maxX, positions[i]);
    minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]); maxZ = Math.max(maxZ, positions[i + 2]);
  }
  const height = maxY - minY;
  const scale = 700 / height;
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] - centerX) * scale;
    positions[i + 1] = (positions[i + 1] - minY) * scale;
    positions[i + 2] = (positions[i + 2] - centerZ) * scale;
  }

  const indices = indexAccessor.values as Uint32Array;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  writeGlb(target, positions, normals, indices);
  console.log(`source : ${source}`);
  console.log(`sortie : ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} Ko)`);
  console.log(`sommets : ${count} · triangles : ${indices.length / 3} · échelle : ${scale.toFixed(4)}`);
  console.log(`bornes mm : x ${(-(maxX - centerX) * scale).toFixed(1)} → ${((maxX - centerX) * scale).toFixed(1)}, y 0 → 700, z ${((minZ - centerZ) * scale).toFixed(1)} → ${((maxZ - centerZ) * scale).toFixed(1)}`);
}

main();
