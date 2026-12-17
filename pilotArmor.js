import { baseScale, shoulderY, elbowY } from './rig.js';
import * as T from 'three';
import { buildDummyPartVisuals, createLoftBuilder } from './dummyModel.js';

const black = 0x20252a, rim = 0x353c3e, steel = 0x828888, olive = 0x80874b;
const textile = new T.MeshStandardMaterial({vertexColors:true, roughness:.82});
const hard = new T.MeshStandardMaterial({vertexColors:true, metalness:.32, roughness:.45});
const glass = new T.MeshPhysicalMaterial({color:0x97c7d2, transparent:true, opacity:.42,
  roughness:.13, metalness:.18, clearcoat:1, side:T.DoubleSide, depthWrite:false});
const sides = [-1,1];

// ==== SECTION: 审核用甲片，沿局部前方弯曲的切角面板，单位 mm ====
function panel(parent, color, x,y,z, w,h,d, bend=0, taper=1, yaw=0, cut=10) {
  const a=w/2, b=h/2, c=Math.min(cut,b*.42,a*taper*.45);
  const shape=new T.Shape();
  shape.moveTo(-a+c,b);
  shape.lineTo(-a,b-c);
  shape.lineTo(-a*taper,-b+c);
  shape.lineTo(-a*taper+c,-b);
  shape.lineTo(a*taper-c,-b);
  shape.lineTo(a*taper,-b+c);
  shape.lineTo(a,b-c);
  shape.lineTo(a-c,b);
  const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelSize:2,bevelThickness:2,bevelSegments:2});
  // 横向细分使宽面与上下边缘具有相同弧度
  const src=geo.attributes.position, pts=[];
  function split(p,q,r) {
    if(Math.abs(p.x-q.x)>36 || Math.abs(q.x-r.x)>36 || Math.abs(r.x-p.x)>36) {
      const ab=p.clone().lerp(q,.5),bc=q.clone().lerp(r,.5),ca=r.clone().lerp(p,.5);
      split(p,ab,ca); split(ab,q,bc); split(ca,bc,r); split(ab,bc,ca);
    } else for(const v of [p,q,r]) pts.push(v.x,v.y,v.z-bend*(v.x/a)**2);
  }
  const v=i=>new T.Vector3().fromBufferAttribute(src,i);
  for(let i=0;i<src.count;i+=3) split(v(i),v(i+1),v(i+2));
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.computeVertexNormals();
  if (color === glass) {
    // 用弧面的连续斜率平滑正背面的反光，保留倒角自身的硬边。
    const {position,normal} = g.attributes;
    const slope = new T.Vector3();
    for (let i=0; i<position.count; i+=3) {
      if (Math.abs(normal.getY(i)) > .001 || Math.abs(normal.getZ(i)) < .2) continue;
      const side = Math.sign(normal.getZ(i));
      for (let j=i; j<i+3; j++) {
        slope.set(2*bend*position.getX(j)/(a*a),0,1).normalize().multiplyScalar(side);
        normal.setXYZ(j,slope.x,0,slope.z);
      }
    }
  }
  geo.dispose();
  const mesh=new T.Mesh(g,color===glass ? glass : new T.MeshStandardMaterial({
    color,roughness:.56,metalness:.18,flatShading:true}));
  mesh.position.set(x,y,z);
  mesh.rotation.y=yaw;
  parent.add(mesh);
  return mesh;
}


// ==== SECTION: 审核装备与独立甲片 ====
export const slots={helmet:'头盔',collar:'护颈',vest:'背心',skirt:'裙甲'};
export const pairs={shoulder:'肩甲',upperArm:'上臂',elbow:'护肘',lowerArm:'前臂',upperLeg:'大腿',knee:'护膝',lowerLeg:'小腿'};
export function preset(n) {
  const cfg={suit:n===5,visor:true,mask:n===2,sync:true,liner:n===3||n===4};
  for(const k in slots) cfg[k]=Math.min(4,n);
  for(const k in pairs) for(const side of ['L','R']) cfg[k+side]=Math.min(n,4);
  return cfg;
}
const cloth=new T.MeshStandardMaterial({color:0x59636a,roughness:1});
const dark=new T.MeshStandardMaterial({color:0x303539,roughness:1});
const paints=[0,0x987e55,0x71776c,0x49574f,0x49574f,0x262d30];
const trims=[0,0xbba479,0xb2a17b,0x73816b,0x73816b,0x394141];
export function unpack(file){
  const check=ok=>{if(!ok)throw Error('请选择 Pilot 导出的单套着甲 JSON')};
  check(file?.type==='repechage-armor'&&file.version===1&&typeof file.name==='string'&&file.name.trim()&&file.name.length<=64);
  const g=file.gear;
  check(typeof g?.suit==='boolean'&&typeof g.mask==='boolean');
  const c=preset(g.suit?5:0);
  c.mask=g.mask;
  if(!g.suit){
    for(const k of ['visor','liner','sync']){
      check(typeof g[k]==='boolean');
      c[k]=g[k];
    }
    const level=n=>{check(Number.isInteger(n)&&n>=0&&n<=4);return n};
    for(const k in slots)c[k]=level(g[k]);
    for(const k in pairs){
      c[k+'R']=level(g.left?.[k]);
      c[k+'L']=level(g.right?.[k]);
      check(!c.sync||c[k+'R']===c[k+'L']);
    }
  }
  return c;
}

// ==== SECTION: 护肘与护膝围绕关节中心，朝向平分上下肢段夹角 ====
const lowerInverse = new T.Quaternion();
const upperAnchor = new T.Vector3();
const halfQuat = new T.Quaternion();
const bendOffset = new T.Vector3();
export function poseJointGuard(group, guard, upper, lower, upperY, lowerY, unit = 1) {
  // 上下段处于同一父空间。物理约束允许少量偏移，取两端锚点中点。
  lowerInverse.copy(lower.quaternion).invert();
  upperAnchor.set(0,upperY,0).applyQuaternion(upper.quaternion)
    .add(upper.position).sub(lower.position).applyQuaternion(lowerInverse)
    .multiplyScalar(1/lower.scale.x);
  group.position.set(0,lowerY/lower.scale.x,0).lerp(upperAnchor,.5);
  halfQuat.identity().slerp(lowerInverse.multiply(upper.quaternion),.5);
  // 随弯曲角沿角平分线微调，使护肘/护膝贴合并完整覆盖外凸关节顶点。
  const sinHalf = 2 * Math.abs(halfQuat.w) * Math.sqrt(Math.max(0, 1 - halfQuat.w * halfQuat.w));
  if (sinHalf > 1e-4) {
    const isElbow = guard.upper.startsWith('upperArm');
    bendOffset.set(0, 6 * sinHalf * unit, (isElbow ? 10 : -14) * sinHalf * unit).applyQuaternion(halfQuat);
    group.position.add(bendOffset);
  }
  group.quaternion.copy(halfQuat).multiply(guard.rest);
}

export function makePilot(cfg) {
  const root=new T.Group(), parts={}, plates=[];
  const suit=cfg.suit, helmet=suit?5:cfg.helmet;
  root.userData={parts,plates,suit};
  root.scale.setScalar(baseScale);
  function body(name,x,y,z=0,roll=0) {
    const mat=/head|hand|foot/.test(name)?dark:cloth;
    const {hitMeshes}=buildDummyPartVisuals(name,mat,name==='torso'?dark:null);
    const part=new T.Group();
    part.name=name;
    part.position.set(x,y,z);
    part.rotation.z=roll;
    for(const m of hitMeshes) {m.scale.setScalar(1000);part.add(m);}
    if(cfg.liner&&!suit&&/^(torso|pelvis|upperArm|lowerArm|upperLeg|lowerLeg)/.test(name)){
      // 只使用当前体段的表面。颈部是 torso 的第二个网格，不随基层复制。
      const liner=layer(part,'基层护甲',1,(_,g)=>{
        const mesh=new T.Mesh(hitMeshes[0].geometry.clone(),new T.MeshStandardMaterial({
          color:0x303b40,roughness:.85,vertexColors:true
        }));
        mesh.scale.set(1040,1020,1040);
        g.add(mesh);
      });
      liner.userData.fixed=true;
    }
    parts[name]=part;
    root.add(part);
    return part;
  }

  function layer(parent,name,grade,fn,outer=false,dir=[0,0,1]) {
    const group=new T.Group();
    group.name=name;
    if(suit && outer && grade===4) grade=4.5;
    group.userData={grade,outer,dir:new T.Vector3(...dir),base:new T.Vector3()};
    plates.push(group);
    parent.add(group);
    const builder=createLoftBuilder(1,col=>[black,steel,olive,rim].includes(col)?1:0);
    fn(builder,group);
    const geometry=builder.build();
    if(geometry.attributes.position.count){
      const mesh=new T.Mesh(geometry,[textile,hard]);
      mesh.scale.setScalar(1000);
      group.add(mesh);
    } else geometry.dispose();
    group.traverse(m=>{if(m.isMesh){m.userData.plate=group;m.userData.original=m.material}});
    return group;
  }
  // ==== SECTION: 盔壳、独立面罩与护颈 ====
  const head=body('head',0,1590), torso=body('torso',0,1250), hip=body('pelvis',0,940);
  // 固定上沿与观察窗，只拉长下段。尺寸含面板两端各 2 mm 的倒角。
  const acrylicExtra=(47.5+75.5)*.2, metalExtra=(59.5+95.5)*.2;
  const lip=340-(helmet>=4?95.5+metalExtra:75.5+acrylicExtra);
  if(helmet) {
    const w=[0,93,102,105,117,135][helmet], bottom=helmet===1?35:21;
    const paint=[0,0x978568,0x596052,0x555d59,0x646f45,0x252c31][helmet];
    layer(head,'头盔',helmet,({loft,pad},g)=>{
      {
        loft(paint,[[-62,w-18,52,-48],[-44,w-6,61,-51],[26,w-3,65,-49]],.76);
        pad(rim,0,-32,-111,92,16,9);
      }
      panel(g,0x101519,0,9,111,117,24,3,23,.92);
      loft(paint,[[bottom,w,119],[53,w,117],[83,w*.9,104],[107,w*.67,81],[121,w*.4,48],[126,14,18]],.89);
      loft(black,[[bottom-5,w+2,122],[bottom+4,w+2,122]],.88);
      for(const s of sides) {
        pad(black,75*s,-19,32,12,101,17,-s*.18);
        if(helmet>=3) {
          pad(paint,s*(w-13),-8,-14,35,102,140,0,0,-.16);
          pad(rim,s*w,5,22,13,43,46);
          pad(steel,s*(w+7),6,22,5,19,19);
        }
      }
      if(helmet===3) {
        pad(black,0,68,111,44,44,12);
        pad(steel,0,70,120,27,24,8);
      }
      if(suit) loft(olive,[[29,140,127],[53,139,128],[73,131,123]],.8);
    },false,[0,1,0]);

    if(helmet===5 || (helmet===3&&cfg.visor)) layer(head,'亚克力面罩',helmet===5?3:2,({pad},g)=>{
      const w=suit?245:207;
      panel(g,black,0,39,137,w,13,7,64);
      panel(g,glass,0,-17-acrylicExtra/2,137,w,103+acrylicExtra,3,65,.95);
      panel(g,rim,0,-71-acrylicExtra,138,w-10,5,4,60);
      for(const s of sides) {
        pad(rim,s*w*.48,25,55,14,23,54);
        pad(steel,s*w*.48,-16-acrylicExtra/2,71,5,106+acrylicExtra,6);
      }
    });
    if(helmet>=4) layer(head,'金属面罩',4,({pad},g)=>{
      const w=suit?265:232,z=suit?165:142,c=suit?0x292e31:paint;
      panel(g,black,0,1,z-7,w,65,6,63);
      panel(g,c,0,37,z,w,42,10,65);
      panel(g,c,0,-53-metalExtra/2,z,w,81+metalExtra,12,65,suit?.79:1,0,suit?18:7);
      panel(g,0x37515a,0,2,z+3,w*.64,18,3,22);
      for(const s of sides) {
        // T4 侧翼与面罩一起拆下，直边延伸至盔壳铰链下方。
        if(!suit)panel(g,c,s*111,-48,40,101,147,10,3,1,s*Math.PI/2,9);
        pad(black,s*w*.46,5,z-83,19,46,68);
        pad(c,s*w*.38,0,z-32,42,55,15,0,s*.69);
        for(let i=0;i<3;i++)pad(black,s*(24+i*10),-62-metalExtra/2,z+10-i*3,4,18,5);
      }

    },suit);
  }
  if(cfg.mask) layer(head,'贴脸面具',1,({pad},g)=>{
    panel(g,rim,0,-43,114,144,84,6,41,.63,0,17);
    panel(g,rim,0,26,110,152,14,5,40);
    for(const s of sides) {
      pad(rim,s*67,9,81,15,32,14);
      for(let j=0;j<3;j++)pad(black,s*21,-36-j*10,119,19,4,4);
    }
    pad(rim,0,0,112,14,43,14);
  });

  // ==== SECTION: 分向护甲与套装内外层 ====
  // 以部件局部轴为中心的环形扇区。y 为挂点，正面朝 +Z。
  function wrap(parent,name,grade,y,w,r,h,angle,span,color,outer=false,taper=.91,profile=null) {
    const dir=[Math.sin(angle),0,Math.cos(angle)];
    const group=layer(parent,name,grade,(_,g)=>{
      const points=[],faces=[],colors=[],n=profile?2*Math.ceil(span*10):Math.ceil(span*8);
      const rings=[[-h/2,taper,.58],[-h/2+5,taper+.03,.88],[h*.32,1,1],[h/2-4,.99,1],[h/2,.95,.8],
        [h/2,.88,.46],[-h/2,taper-.08,.4],[-h/2,taper,.58]];
      const tint=new T.Color(color);
      for(const [j,[dy,k,shade]] of rings.entries())for(let i=0;i<=n;i++){
        const a=angle+span*(i/n-.5),idx=points.length/3;
        points.push(Math.sin(a)*w*k,dy+(profile?profile(a,y+dy):0),Math.cos(a)*r*k);
        const factor=shade*(i===0||i===n?.69:1);
        colors.push(tint.r*factor,tint.g*factor,tint.b*factor);
        if(i&&j)faces.push(idx-n-2,idx-n-1,idx,idx-n-2,idx,idx-1);
      }
      for(const i of [0,n])for(let j=1;j<6;j++)faces.push(i,i+j*(n+1),i+(j+1)*(n+1));
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.setIndex(faces);geo.computeVertexNormals();
      g.add(new T.Mesh(geo,skin));
    },outer,dir);
    group.position.y=group.userData.base.y=y;
    return group;
  }
  const skin=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.68});
  const pi=Math.PI;
  const collar=suit?5:cfg.collar;
  if(suit){
    // 高领采用中空环体，最高边缘在视窗下方。整圈预留重盔旋转空间。
    const w=209,r=212;
    const top=326,bottom=143;
    // 正前方浅 V 口，包边与内外甲共用轮廓，下缘和扣件保持原位。
    function neckline(angle,height){
      const v=Math.max(0,1-Math.abs(angle)/1.28);
      const slope=48*Math.cos(angle);
      return -((top-lip-48)*v+slope)*T.MathUtils.clamp((height-bottom)/(top-bottom),0,1);
    }
    function ring(name,grade,y,h,width,radius,color,outer,span=2*pi){
      const part=wrap(torso,name,grade,y,width,radius,h,0,span,color,outer,1.02,neckline);
      part.userData.dir.set(0,.8,.35);
      return part;
    }
    const base=ring('护颈',3,(top+bottom)/2,top-bottom,w,r,paints[collar],false);
    function binding(owner,y,width,radius,color,span){
      const band=ring('护颈包边',owner.userData.grade,y,14,width,radius,color,owner.userData.outer,span);
      band.userData.owner=owner;
    }
    binding(base,top-7,w+4,r+4,black);
    binding(base,bottom+12,w+9,r+9,trims[collar]);
    const front=ring('外护颈',4,(top+bottom)/2,top-bottom-17,w+18,r+18,olive,true);
    binding(front,bottom+21,w+26,r+26,rim);
  }else if(collar>=3){
    // 前缘与包边共用 V 形轮廓。保留中空领口，肩胛片只沿后半圈延伸。
    const notch=(angle,y)=>(lip-244.5+36*Math.min(1,Math.abs(angle)/1.28))*T.MathUtils.smoothstep(y,145,223);
    const neck=wrap(torso,'护颈',3,192,183,181,104,0,2*pi,trims[collar],false,1.06,notch);
    const edge=wrap(torso,'护颈包边',3,238,187,185,13,0,2*pi,rim,false,1,notch);
    const back=layer(torso,'肩胛片',3,({loft},g)=>{
      loft(paints[collar],[[129,201,70,-55],[155,219,75,-54],[181,202,68,-54],[206,137,58,-38]],.82,1.1);
      panel(g,trims[collar],0,139,-159,365,124,9,45,.73,pi,24);
      panel(g,rim,0,155,-171,196,24,5,13,1,pi);
    },false,[0,0,1]);
    edge.userData.owner=back.userData.owner=neck;
    if(collar===4){
      const shield=wrap(torso,'护颈外板',4,183,201,198,106,0,2.24,olive,true,1.05,notch);
      const border=wrap(torso,'外板包边',4,230,205,202,12,0,2.24,black,true,1,notch);
      border.userData.owner=shield;
    }
  }else if(collar){
    const h=collar===1?56:90,w=collar===1?103:132;
    layer(torso,'护颈',collar,({loft},g)=>{
      loft(trims[collar],[[160,w+13,119],[191,w,109],[160+h,w-8,101]],.87,1.6);
      loft(black,[[155+h,w-5,106],[162+h,w-5,106]]);
      panel(g,paints[collar],0,171,122,w*1.58,h*.87,8,37,.57,0,18);
    },false,[0,.45,1]);
  }
  function panelLayer(part,name,y,z,w,h,back=false) {
    const s=back?-1:1;
    return layer(part,name,4,({pad},g)=>{
      panel(g,black,0,y,s*z,w,h,11,27,.84,back?pi:0,27);
      panel(g,olive,0,y,s*(z+13),w-9,h-10,9,27,.84,back?pi:0,26);
      pad(rim,0,y+h*.23,s*(z+23),w*.44,10,6);
      for(const k of sides)pad(steel,k*w*.28,y-h*.27,s*(z+13),8,8,8);
    },true,[0,0,s]);
  }

  const directions=['前','左侧','后','右侧'];
  // ==== SECTION: 模块化背带、独立背心与悬挂裙片 ====
  // 0 级只作装饰，不参与选片。各片在自身正面空间成形，再转到对应挂点。
  function turnPlate(piece,yaw){
    piece.rotation.y=yaw;
    piece.userData.dir.applyAxisAngle(new T.Vector3(0,1,0),yaw);
    return piece;
  }
  function harness(part,chest,lv){
    const color=lv===1?0x796746:0x42463d;
    if(chest){
      layer(part,'肩带',0,({pad})=>{
        for(const s of sides){
          pad(color,s*105,198,0,41,19,196);
          for(const d of sides){
            pad(color,s*101,103,d*104,40,194,17,-s*.06,0,-d*.11);
            pad(color,s*89,-90,d*108,39,207,16,-s*.06,0,d*.06);
            pad(black,s*99,96,d*118,46,42,10);
            pad(steel,s*99,96,d*125,35,11,5);
          }
        }
      });
      for(const y of [-50,-158])wrap(part,'胸带',0,y,y===-50?169:157,125,31,0,2*pi,color,false,1);
    }else{
      wrap(part,'腰带',0,79,180,134,48,0,2*pi,black,false,1);
      layer(part,'腰扣',0,({pad})=>{
        pad(steel,0,84,136,67,29,12);
        pad(rim,0,84,144,49,19,5);
      });
    }
  }
  function hangingPlate(part,chest,i,grade,outer=false){
    const side=i%2, angle=i*pi/2;
    const name=(chest?'背心':'裙甲')+directions[i]+(outer?'外板':'');
    const lv=cfg[chest?'vest':'skirt'];
    const width=(chest?(side?150:274):(side?176:264))+[0,-32,0,24,38][lv]+(outer?28:0);
    const height=(chest?(side?236:316):(side?283:332))+[0,-28,0,20,32][lv]+(outer?20:0);
    const y=chest?(side?-52:-32):61-height/2;
    const z=(chest?(side?171:134):(side?193:143))+(outer?30:0);
    const curve=side?19:chest?36:24,taper=chest?.91:(side?.56:.46)+Math.max(0,lv-2)*.055;
    const color=outer?olive:paints[grade];
    const piece=layer(part,name,grade,({pad},g)=>{
      panel(g,outer?black:rim,0,y,z,width,height,7,curve,taper,0,19);
      panel(g,color,0,y,z+8,width-10,height-11,9,curve,taper,0,18);
      if(chest&&outer){
        panel(g,black,0,42,z+21,241,75,9,22,.95,0,14);
        for(let j=-2;j<=2;j++)pad(0xc7ccac,25*j,42,z+33-j*j,14,29,4,-.34);
        for(let j=0;j<3;j++)pad(0x606838,0,-59-j*28,z+20,167,11,4);
      }else if(chest){
        const count=side?1:2;
        for(let j=0;j<4;j++)for(let k=-count;k<=count;k++){
          const x=k*(side?37:44);
          pad(trims[grade],x,y+33-j*36,z+20-curve*(2*x/width)**2,side?33:40,15,6,0,x*.0036);
        }
        if(!side)pad(black,0,y+85,z+18,130,30,6);
      }else{
        pad(rim,0,y+height*.27,z+19,width*.43,11,5);
        for(const s of sides)pad(steel,s*width*.28,y+height*.34,z+18-curve*.31,9,9,6);
      }
    },outer);
    turnPlate(piece,angle);
    if(!chest)piece.userData.flap=i;
    if(!outer&&!chest){
      turnPlate(layer(part,name+'挂带',0,({pad})=>{
        for(const s of sides)pad(black,s*width*.29,62,z-21,29,62,51);
      }),angle);
    }
  }
  for(const key of ['vest','skirt']){
    const lv=suit?5:cfg[key];
    if(!lv)continue;
    const chest=key==='vest',part=chest?torso:hip;
    if(!suit){
      harness(part,chest,lv);
      for(let i=0;i<4;i++){
        if(i%2&&lv<3||i===2&&lv===1)continue;
        const grade=i===0?Math.min(3,lv):lv===2?1:2;
        hangingPlate(part,chest,i,grade);
        if(lv===4&&i===0)hangingPlate(part,chest,i,4,true);
      }
      continue;
    }
    // 仅防爆套装采用连续环绕的双层壳体。
    const w=chest?237:238,r=chest?169:174;
    const y=chest?-30:-46, h=chest?380:286;
    for(let i=0;i<4;i++){
      const side=i%2,back=i===2,angle=i*pi/2;
      const grade=3;
      const name=slots[key]+directions[i];
      const base=wrap(part,name,grade,y,w,r,h,angle,pi/2,paints[lv],false,chest?.84:.94);
      if(chest){
        const belt=wrap(part,name+'下缘',grade,-210,w*.91,r+8,44,angle,pi/2,black);
        belt.userData.owner=base;
      }
      if(!chest) base.userData.flap=i;
      const extra=wrap(part,name+'外板',4,y,w+22,r+28,h-10,angle,pi/2,side?0x535f39:olive,true,chest?.92:.96);
      if(chest){
        const belt=wrap(part,name+'外下缘',4,-210,w+14,r+35,48,angle,pi/2,rim,true);
        belt.userData.owner=extra;
      }
      if(!chest)extra.userData.flap=i;
      if(side)continue;
      const s=back?-1:1;
      const cover=layer(part,name+'外饰',4,(_,g)=>{
        const z=r+32;
        panel(g,olive,0,y,s*z,chest?334:275,h-22,12,44,chest?.88:.72,angle,44);
      },true,[0,0,s]);
      cover.userData.owner=extra;
      if(!chest)cover.userData.flap=i;
    }
  }

  // ==== SECTION: 左右肢节与联动末端 ====
  for(const s of sides){
    const suffix=s<0?'L':'R',label=s<0?'右':'左';
    const level=k=>suit?5:cfg[k+suffix];
    const arm=body('upperArm'+suffix,242*s,1271),fore=body('lowerArm'+suffix,305*s,994);
    const hand=body('hand'+suffix,334*s,836),thigh=body('upperLeg'+suffix,121*s,660);
    const shin=body('lowerLeg'+suffix,149*s,268),foot=body('foot'+suffix,158*s,43);
    const shoulder=level('shoulder');
    const shoulderStart=plates.length;
    if(shoulder&&!suit){
      // 开放式肩盖，沿肩峰弯下，腋下与内侧留空。
      const yaw=s*1.41;
      function cap(outer){
        const d=outer?24:0,grade=outer?4:Math.min(3,shoulder);
        const plate=layer(arm,label+(outer?'肩外板':'肩甲'),grade,({pad},g)=>{
          const w=161+grade*5+(outer?19:0);
          panel(g,rim,0,135,88+d,w,162+d,7,57,.94,0,24);
          panel(g,outer?olive:paints[grade],0,136,96+d,w-9,153+d,7,55,.94,0,22);
          for(let j=0;j<3;j++)pad(trims[grade],0,99+j*30,105+d,94,14,5);
        },outer);
        turnPlate(plate,yaw);
        plate.rotateX(-.59);
        // 旋转轴移到肩盖中心。
        plate.userData.base.set(0,135,88).sub(new T.Vector3(0,135,88).applyAxisAngle(new T.Vector3(1,0,0),-.59))
          .applyAxisAngle(new T.Vector3(0,1,0),yaw);
      }
      cap(false);
      if(shoulder===4)cap(true);
    }else if(shoulder){
      const w=[0,83,89,100,100,117][shoulder];
      layer(arm,label+'肩甲',Math.min(3,shoulder),({loft,pad})=>{
        loft(paints[shoulder],[[39,w,95],[123,w+2,107],[178,w-9,87],[212,35,42]],.85);
        for(let j=0;j<3;j++)pad(trims[shoulder],0,144-j*30,104-j*2,88,14,7);
      },false,[s,.6,0]);
      if(shoulder>=4)layer(arm,label+'肩外板',4,({loft})=>{
        for(let j=0;j<3;j++){
          const y=19+j*65,a=suit?140:116;
          loft(black,[[y,a,121],[y+16,a,123]],.84);
          loft(olive,[[y+10,a+3,128],[y+23,a+3,129],[y+79,j===2?65:a-10,j===2?72:115]],.84);
        }
      },true,[s,1,0]);
    }
    for(const plate of plates.slice(shoulderStart)) plate.userData.base.y+=shoulderY*1000-135;
    for(const [key,part,y,w,r,h] of [
      ['upperArm',arm,-42,72,79,shoulderY*2000-88],['lowerArm',fore,-10,69,72,elbowY*2000-27],
      ['upperLeg',thigh,0,99,122,316],['lowerLeg',shin,-13,78,96,291],
      ['elbow',fore,0,65,69,108],['knee',shin,0,79,87,128]
    ]){
      const lv=level(key);
      if(!lv)continue;
      const joint=key==='elbow'||key==='knee';
      const isArm=part===arm||part===fore;
      const firstPlate=plates.length;
      // 护肘正对肘尖后侧 (-Z)，护膝正对膝盖前侧 (+Z)，弯曲时均居中覆盖关节顶点。
      const front=key==='elbow'?pi:isArm?s*pi/2:0;
      if(!suit&&key==='upperLeg'){
        // 大腿外前侧半片，给内侧裙片留出空间。
        const yaw=s*.91,grade=Math.min(lv,3);
        for(const k of sides)wrap(part,label+'腿带',0,k*87,k>0?96:81,k>0?110:90,26,0,2*pi,black,false,1);
        const guard=layer(part,label+'大腿外甲',grade,({pad},g)=>{
          panel(g,rim,0,-14,115,193,265,7,55,.84,0,30);
          panel(g,paints[grade],0,-14,123,184,255,7,52,.84,0,27);
          for(const k of sides)pad(trims[grade],0,k*79,132,115,16,6);
        });
        turnPlate(guard,yaw);
        if(lv===4)turnPlate(panelLayer(part,label+'大腿外板',-14,140,213,286),yaw);
        continue;
      }
      const a=w+(suit?10:0),b=r+(suit?10:0);
      for(let i=0;i<4;i++){
        const side=i%2;
        if(!suit){
          if(i&&lv<2)continue;
          if(side&&(joint||lv===2))continue;
          if(i===2&&!joint&&lv===2)continue;
        }
        const angle=front+i*pi/2;
        const grade=suit?3:(side||joint&&i===2)?1:Math.min(lv,3);
        const name=label+pairs[key]+(joint||isArm?['外','侧 A','内','侧 B'][i]:directions[i]);
        const span=suit?pi/2:joint?pi*.91:lv<3?2.27:pi*.46;
        const base=wrap(part,name,grade,y,a,b,h,angle,span,side?rim:paints[lv]);
        const outer=suit&&wrap(part,name+'外板',4,y,a+14,b+16,h-3,angle,span,i?0x414c39:olive,true);
        if(i)continue;
        const face=layer(part,name+'饰面',suit?4:grade,({pad},g)=>{
          const z=(key==='elbow'||!isArm?b:a)+(suit?18:0);
          panel(g,suit?0x666e3f:trims[lv],0,y,z,a*1.42,h*.85,9,18,.85,0,19);
          if(!suit)for(const k of sides)pad(rim,0,y+k*h*.27,z+10,a*.81,7,5);
        },suit);
        turnPlate(face,front);
        face.userData.owner=outer||base;
        if(lv===4)turnPlate(panelLayer(part,name+'外板',y,(key==='elbow'||!isArm?b:a)+18,a*1.83,h*1.07),front);
      }
      if(joint)for(const plate of plates.slice(firstPlate)){
        plate.userData.guard={upper:(isArm?arm:thigh).name,rest:plate.quaternion.clone()};
      }
    }
    for(const [key,part,glove] of [['lowerArm',hand,true],['lowerLeg',foot,false]]){
      if(level(key)<2)continue;
      for(const outer of suit?[false,true]:[false]){
        const d=outer?15:0;
        layer(part,label+(glove?'手套':'鞋甲')+(outer?'外层':''),suit?(outer?4:3):1,({loft,pad})=>{
          const c=outer?0x58603d:rim;
          if(glove){
            loft(c,[[-68,41+d,48+d],[-28,54+d,63+d],[34,46+d,48+d],[suit?72:52,49+d,49+d]],.76);
            for(let i=0;i<4;i++)pad(black,s*(48+d),-32,22*i-32,14,29,17);
          }else{
            loft(c,[[-35,66+d,140+d,26],[18,65+d,141+d,26],[58,60+d,85+d,-7],[96,57+d,68+d,-18]],.71);
            pad(black,0,-30,26,133+d*2,20,286+2*d);
          }
        },outer,[s,0,1]);
      }
    }
  }
  return root;
}

export function disposePilot(root){
  for(const p of root.userData.plates)p.traverse(m=>{
    if(!m.isMesh)return;
    m.geometry.dispose();
    const mat=m.userData.original;
    if(!Array.isArray(mat)&&mat!==glass)mat.dispose();
  });
}
