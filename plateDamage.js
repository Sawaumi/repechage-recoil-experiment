import * as T from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { CONFIG } from './config.js';
import { groups, damageStage, markMaterial, markScale, wearMap } from './armorTextures.js';

// position、normal、scale 为命中瞬间的世界空间数据，裁切结果保存在甲面局部空间。
/** @typedef {{materialGroup:'MAT_POLYMER'|'MAT_CERAMIC'|'MAT_ALLOY_STD'|'MAT_ALLOY_HEAVY',
 * stage:'LIGHT'|'HEAVY'|'BROKEN', position:T.Vector3, normal:T.Vector3,
 * rotation:number, scale:number, isPermanent:boolean}} DecalConfig */
const limit=16;
export function gradedPlate(plate) {
  return plate && plate.name!=='亚克力面罩' && groups[Math.floor(plate.grade)];
}

// ==== SECTION: 独立甲片的整面 UV 与材质 ====
// 装备源网格跨靶位共享，仅在进入重损时复制。每个三角形沿其主法线投影。
function wearGeometry(source) {
  const geo=source.index ? source.toNonIndexed() : source.clone();
  geo.computeBoundingBox();
  const {min,max}=geo.boundingBox, pos=geo.attributes.position;
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
  const a=new T.Vector3(), b=new T.Vector3(), d=new T.Vector3();
  for(let i=0;i<pos.count;i+=3) {
    a.fromBufferAttribute(pos,i);
    b.fromBufferAttribute(pos,i+1).sub(a);
    d.fromBufferAttribute(pos,i+2).sub(a);
    const n=b.cross(d);
    const axis=[0,1,2].sort((x,y)=>Math.abs(n.getComponent(x))-Math.abs(n.getComponent(y)));
    const u=Math.min(axis[0],axis[1]), v=Math.max(axis[0],axis[1]);
    for(let j=i;j<i+3;j++) {
      a.fromBufferAttribute(pos,j);
      const coord=k=>(a.getComponent(k)-min.getComponent(k))/Math.max(1e-8,max.getComponent(k)-min.getComponent(k));
      uv.setXY(j,coord(u),coord(v));
    }
  }
  geo.setAttribute('uv',uv);
  return geo;
}

function setWear(plate,stage) {
  if (plate.stage===stage) return;
  plate.stage=stage;
  if(stage!=='HEAVY' && stage!=='BROKEN') return;
  const group=plate.materialGroup, broken=stage==='BROKEN';
  plate.wear=wearMap(group,broken);
  plate.roughness=group==='MAT_CERAMIC' ? .99 : group==='MAT_POLYMER' ? .92 : broken ? .84 : .64;
  // 闪光材质从新的受损底材重建，消退后还原的也是受损底材。
  for(const m of plate.flashMats || []) m.dispose();
  plate.flashMats=null;
  for(const item of plate.meshes) {
    if(!item.worn) {
      item.mesh.geometry=wearGeometry(item.mesh.geometry);
      item.orig=Array.isArray(item.orig) ? item.orig.map(m=>m.clone()) : item.orig.clone();
      item.worn=true;
    }
    for (const mat of [item.orig].flat()) {
      mat.map=plate.wear;
      mat.roughness=plate.roughness;
      if(group==='MAT_ALLOY_HEAVY') mat.roughnessMap=plate.wear;
    }
    item.mesh.material=item.mesh.userData.origMaterial=item.orig;
  }
}

// ==== SECTION: 裁切投影与逐片 FIFO ====
function project(mesh,config) {
  const {position,normal,rotation,scale}=config;
  const basis=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),normal);
  basis.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),rotation));
  const size=new T.Vector3(scale,scale,Math.min(.012,scale*.16));
  const geo=new DecalGeometry(mesh,position,new T.Euler().setFromQuaternion(basis),size);
  // 三维投影盒可能同时穿过薄板背面，仅留下朝向命中面的三角形。
  const pos=geo.attributes.position, keep=[];
  const a=new T.Vector3(), b=new T.Vector3(), d=new T.Vector3();
  for(let i=0;i<pos.count;i+=3) {
    a.fromBufferAttribute(pos,i);
    b.fromBufferAttribute(pos,i+1).sub(a);
    d.fromBufferAttribute(pos,i+2).sub(a);
    if(b.cross(d).dot(normal)>0) keep.push(i,i+1,i+2);
  }
  geo.setIndex(keep);
  geo.translate(normal.x*.00024,normal.y*.00024,normal.z*.00024);
  geo.applyMatrix4(mesh.matrixWorld.clone().invert());
  return geo;
}

export function markPlate(plate,hit) {
  const group=gradedPlate(plate);
  if(!group || !hit?.face || plate.stage==='BROKEN') return;
  plate.materialGroup=group;
  const stage=damageStage(plate.hp,plate.max);
  setWear(plate,stage);
  // 关闭耐久消耗时仍然显示轻型单点反馈。
  const kind=stage==='INTACT' ? 'LIGHT' : stage;
  const mesh=hit.object;
  const normal=hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld));
  const head=plate.id==='head';
  const base=T.MathUtils.clamp(head ? CONFIG.impact.decalHeadSize : CONFIG.impact.decalTargetSize,.04,.4);
  /** @type {DecalConfig} */
  const config={materialGroup:group,stage:kind,position:hit.point.clone(),normal,
    rotation:Math.random()*Math.PI*2,scale:base*markScale(group,kind),isPermanent:kind==='BROKEN'};
  const marks=plate.marks ??= [];
  let mark;
  if(marks.length===limit) {
    const i=marks.findIndex(m=>!m.config.isPermanent);
    if(i<0) return;
    [mark]=marks.splice(i,1);
    mark.geometry.dispose();
  }
  const geometry=project(mesh,config);
  const material=markMaterial(group,kind);
  if(!mark) {
    mark=new T.Mesh(geometry,material);
    mark.raycast=()=>{};
  } else {
    mark.geometry=geometry;
    mark.material=material;
  }
  mark.config=config;
  mesh.add(mark);
  marks.push(mark);
  marks.forEach((m,i)=>m.renderOrder=3+i);
}

export function disposePlateDamage(plate) {
  for(const mark of plate.marks || []) {
    mark.removeFromParent();
    mark.geometry.dispose();
  }
  for(const item of plate.meshes) if(item.worn) {
    item.mesh.geometry.dispose();
    for (const mat of [item.orig].flat()) mat.dispose();
  }
}
