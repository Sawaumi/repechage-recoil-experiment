// ==== SECTION: 场地与导航共用的障碍物 ====
export const bounds = { left:-24, right:24, back:-48, front:15 };
export const blocks = [
  // x, z, width, depth, height
  [-3.5, 3, 3, .9, 1.48], [4.5, 2, 3, .9, 1.48],
  [-10, 5, 2, 6, 2.8], [11, 6, 3, 5, 2.8],
  [-7, -5, 4, 1, 1.48], [7, -6, 4, 1, 1.48],
  [0, -7, 2.8, 1, 1.48], [-13, -10, 3, 7, 3.2], [13, -11, 3, 7, 3.2],
  [-18, -2, 4, 1, 1.48], [18, -4, 4, 1, 1.48],
  [-4, -14, 1.8, 3, 2.7], [4, -14, 1.8, 3, 2.7],
  [-9, -20, 4, 1, 1.48], [9, -20, 4, 1, 1.48],
  [-18, -17, 4, 1, 1.48], [18, -18, 4, 1, 1.48],
  [0, -23, 5, 1, 1.48], [-14, -26, 3, 6, 3], [14, -26, 3, 6, 3],
  [-6, -29, 4, 1, 1.48], [6, -29, 4, 1, 1.48]
].map(([x,z,w,d,h])=>({x,z,w,d,h,left:x-w/2,right:x+w/2,back:z-d/2,front:z+d/2}));

export const LOW_COVER_MAX_H = 2.0;
export const isHighCover = (b) => b.h >= LOW_COVER_MAX_H;

// 与 ragdoll 5 个靶位顺序一致（homeX, homeZ）
export const SQUAD_ROSTER = [
  { id: 'RFL-1', role: 'RFL', team: 'A', flankSign: -1, x: -8.6, z: -17, way: [[-6, -15], [-11, -15]] },
  { id: 'SCT',   role: 'SCT', team: 'A', flankSign: -1, x: -3.6, z: -11, way: [[-1.5, -9], [-6, -9]] },
  { id: 'CPT',   role: 'CPT', team: 'A', flankSign:  1, x:  0,   z: -18, way: [[2, -20], [-2, -20]] },
  { id: 'HVY',   role: 'HVY', team: 'B', flankSign:  1, x:  3.6, z: -11, way: [[6, -9], [1.5, -9]] },
  { id: 'RFL-2', role: 'RFL', team: 'B', flankSign:  1, x:  8.6, z: -17, way: [[10.5, -16], [6, -15]] }
];

let coversEnabled = true;
export function setCoversEnabled(enabled) { coversEnabled = !!enabled; }
export function areCoversEnabled() { return coversEnabled; }

export const distance = (a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function clampPosition(p,r) {
  p.x=Math.max(bounds.left+r,Math.min(bounds.right-r,p.x));
  p.z=Math.max(bounds.back+r,Math.min(bounds.front-r,p.z));
  if(!coversEnabled) return p;
  for(const b of blocks){
    const dx=p.x-b.x, dz=p.z-b.z;
    const px=b.w/2+r-Math.abs(dx), pz=b.d/2+r-Math.abs(dz);
    if(px<=0 || pz<=0) continue;
    if(px<pz) p.x+=Math.sign(dx||1)*px;
    else p.z+=Math.sign(dz||1)*pz;
  }
  return p;
}

// Slab intersection on a finite segment. Ignore height for navigation.
export function obstruction(a,b,pad=0){
  if(!coversEnabled) return 1;
  let first=1;
  for(const box of blocks){
    let near=0, far=first;
    for(const axis of ['x','z','y']){
      if(axis==='y' && a.y==null) break;
      const lo=axis==='x'?box.left-pad:axis==='z'?box.back-pad:0;
      const hi=axis==='x'?box.right+pad:axis==='z'?box.front+pad:box.h;
      const v=b[axis]-a[axis];
      if(Math.abs(v)<1e-8){
        if(a[axis]<lo || a[axis]>hi){ far=-1; break; }
      }else{
        const t=(lo-a[axis])/v,u=(hi-a[axis])/v;
        near=Math.max(near,Math.min(t,u));
        far=Math.min(far,Math.max(t,u));
        if(near>far) break;
      }
    }
    if(near<=far) first=near;
  }
  return first;
}

// ==== SECTION: 膨胀障碍顶点可视图与 A* ====
export function navigation(radius){
  const corners=[], cover=[];
  const reach=radius+.1;
  for(const b of blocks){
    for(const sign of [-1,1]){
      const x=b.x+sign*(b.w/2+reach), z=b.z+sign*(b.d/2+reach);
      for(const side of [-1,1]) corners.push({x,z:b.z+side*(b.d/2+reach)});
      // Full-height walls need a side peek. Low walls allow standing up in place.
      for(const s of [-1,1]){
        cover.push({x:b.x+s*(b.w/2-.43),z,peek:b.h>2?{x:b.x+s*(b.w/2+reach),z}:null});
        cover.push({x,z:b.z+s*(b.d/2-.43),peek:b.h>2?{x,z:b.z+s*(b.d/2+reach)}:null});
      }
    }
  }
  const clear=(a,b)=>obstruction(a,b,radius-.005)===1;
  const edges=corners.map(a=>corners.filter(b=>a!==b && clear(a,b)));
  const links=new Map(corners.map((p,i)=>[p,edges[i]]));
  function route(start,end){
    const a={x:start.x,z:start.z}, goal=clampPosition({x:end.x,z:end.z},radius);
    if(clear(a,goal)) return [goal];
    const cost=new Map([[a,0]]), from=new Map(), open=new Map([[a,0]]);
    while(open.size){
      let p, best=Infinity;
      for(const [q,f] of open) if(f<best){best=f;p=q;}
      if(p===goal){
        const path=[];
        while(p!==a){path.unshift(p);p=from.get(p);}
        return path;
      }
      open.delete(p);
      const next=p===a?corners.filter(q=>clear(a,q)):links.get(p);
      for(const q of clear(p,goal)?[goal]:next){
        const g=cost.get(p)+distance(p,q);
        if(g>=(cost.get(q)??Infinity)-1e-6) continue;
        from.set(q,p);
        cost.set(q,g);
        open.set(q,g+distance(q,goal));
      }
    }
    return [];
  }
  return {route,cover,clear,radius};
}
