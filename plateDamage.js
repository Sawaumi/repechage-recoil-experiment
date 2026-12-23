import * as T from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { CONFIG } from './config.js';
import { ARMOR_MATERIALS, markMaterial, markScale } from './armorTextures.js';

// position、normal、scale 为命中瞬间的世界空间数据，裁切结果保存在甲面局部空间。
/** @typedef {{materialGroup:'MAT_KEVLAR'|'MAT_METAL'|'MAT_CERAMIC'|'MAT_ALLOY'|'MAT_COMPOSITE',
 * hitState:'BLOCKED'|'PARTIAL'|'PENETRATE'|'NO_ARMOR', position:T.Vector3, normal:T.Vector3,
 * rotation:number, scale:number, isPermanent:boolean}} DecalConfig */
const limit = 16;

export function gradedPlate(plate) {
  if (!plate || plate.name === '亚克力面罩') return null;
  const group = plate.materialGroup;
  return group && group !== ARMOR_MATERIALS.VISOR ? group : null;
}

// ==== SECTION: 裁切投影与逐片 FIFO ====
function project(mesh, config) {
  const { position, normal, rotation, scale } = config;
  const basis = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
  basis.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), rotation));
  const size = new T.Vector3(scale, scale, Math.min(0.012, scale * 0.16));
  const geo = new DecalGeometry(mesh, position, new T.Euler().setFromQuaternion(basis), size);
  // 三维投影盒可能同时穿过薄板背面，仅留下朝向命中面的三角形。
  const pos = geo.attributes.position, keep = [];
  const a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    d.fromBufferAttribute(pos, i + 2).sub(a);
    if (b.cross(d).dot(normal) > 0) keep.push(i, i + 1, i + 2);
  }
  geo.setIndex(keep);
  geo.translate(normal.x * 0.00024, normal.y * 0.00024, normal.z * 0.00024);
  geo.applyMatrix4(mesh.matrixWorld.clone().invert());
  return geo;
}

export function markPlate(plate, hit, hitState = 'PENETRATE', broken = false) {
  const group = gradedPlate(plate);
  if (!group || !hit?.face) return;
  const mesh = hit.object;
  const normal = hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld)).normalize();
  const head = plate.id === 'head';
  const base = T.MathUtils.clamp(head ? CONFIG.impact.decalHeadSize : CONFIG.impact.decalTargetSize, 0.04, 0.4);
  const resolvedState = hitState === 'BLOCKED' ? 'BLOCKED' : 'PENETRATE';
  /** @type {DecalConfig} */
  const config = {
    materialGroup: group,
    hitState: resolvedState,
    position: hit.point.clone(),
    normal,
    rotation: Math.random() * Math.PI * 2,
    scale: base * markScale(group, resolvedState, broken),
    isPermanent: !!broken
  };
  const marks = plate.marks ??= [];
  let mark;
  if (marks.length === limit) {
    const i = marks.findIndex(m => !m.config.isPermanent);
    if (i < 0) return;
    [mark] = marks.splice(i, 1);
    mark.geometry.dispose();
  }
  const geometry = project(mesh, config);
  const material = markMaterial(group, resolvedState);
  if (!mark) {
    mark = new T.Mesh(geometry, material);
    mark.raycast = () => {};
  } else {
    mark.geometry = geometry;
    mark.material = material;
  }
  mark.config = config;
  mesh.add(mark);
  marks.push(mark);
  marks.forEach((m, i) => m.renderOrder = 3 + i);
}

export function disposePlateDamage(plate) {
  for (const mark of plate.marks || []) {
    mark.removeFromParent();
    mark.geometry.dispose();
  }
  plate.marks = [];
}
