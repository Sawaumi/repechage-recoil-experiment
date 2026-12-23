import { upperArm, forearm } from './rig.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const down=v(0,-1,0), up=v(0,1,0);
const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
const clamp=T.MathUtils.clamp;

// ==== SECTION: 共用卡宾枪网格与枪口 ====
const parts=[];
function box(color,x,y,z,w,h,d,pitch=0){
  const g=new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z);
  const colors=[], c=new T.Color(color);
  for(let i=0;i<g.attributes.position.count;i++) colors.push(c.r,c.g,c.b);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  parts.push(g);
}
const dark=0x171c22, steel=0x414955, sand=0xa58a59;
box(dark,0,-.022,.07,.056,.095,.14);
box(steel,0,0,.155,.034,.034,.12);
box(dark,0,-.01,.295,.063,.096,.23);
box(sand,0,0,.50,.068,.075,.21);
box(steel,0,0,.68,.022,.022,.16);
box(dark,0,0,.76,.035,.035,.06);
box(dark,0,-.092,.243,.04,.122,.046,.32);
const magazine=new T.BoxGeometry(.042,.158,.074);
box(dark,0,.071,.27,.046,.055,.079);
box(0xf48639,0,.071,.311,.031,.036,.006);
box(dark,0,.048,.584,.015,.054,.014);
for(let i=0;i<12;i++) box(dark,0,.042,.36+i*.019,.056,.012,.012);
const rifleGeometry=mergeGeometries(parts);
const rifleMaterial=new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.53});
export function createWeapon(scene){
  const gun=new T.Mesh(rifleGeometry,rifleMaterial);
  const flare=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xffc663,toneMapped:false}));
  flare.position.z=.86;
  flare.scale.set(.085,.085,.17);
  flare.visible=false;
  const mag=new T.Mesh(magazine,new T.MeshStandardMaterial({color:steel}));
  mag.rotation.x=-.17;
  gun.add(flare,mag);
  scene.add(gun);
  return {gun,flare,mag};
}

// ==== SECTION: 双骨 IK 与按步距推进的持枪姿态 ====
function joint(a,b,pole,l1,l2){
  const line=b.clone().sub(a), len=clamp(line.length(),Math.abs(l1-l2)+.001,l1+l2);
  line.normalize();
  const along=(l1*l1-l2*l2+len*len)/(2*len);
  const side=pole.addScaledVector(line,-pole.dot(line)).normalize();
  b.copy(a).addScaledVector(line,len);
  return a.clone().addScaledVector(line,along).addScaledVector(side,Math.sqrt(Math.max(0,l1*l1-along*along)));
}

export function pose(d,a,dt){
  const scale=d.parts.pelvis.group.scale.x;
  const yaw=new T.Quaternion().setFromAxisAngle(up,a.yaw);
  const origin=v(a.x,0,a.z);
  function put(name,pos,q){
    if(d.destroyed.has(name)) return;
    const body=d.parts[name].body;
    pos.multiplyScalar(scale).applyQuaternion(yaw).add(origin);
    body.position.copy(pos);
    body.quaternion.copy(q.premultiply(yaw));
    body.aabbNeedsUpdate=true;
    body.updateInertiaWorld(true);
  }
  function segment(name,p,q){
    const dir=q.clone().sub(p).normalize();
    put(name,p.clone().lerp(q,.5),new T.Quaternion().setFromUnitVectors(down,dir));
  }
  const speed=Math.hypot(a.vx,a.vz), move=Math.min(1,speed/1.4);
  const run=Math.max(clamp((speed-2)/2,0,1), a.sprint||0);
  const squat=clamp(a.crouch||0,0,1);
  const kneelAmt=clamp(a.kneel||0,0,1);
  const deepSquat=clamp((squat-0.45)/0.55,0,1);
  const peek=clamp(a.peekLean||0,-1,1);
  const trans=clamp(a.transition||0,0,1);
  const sight=a.ads;
  const stride=(.58+run*.47)*(1-.35*deepSquat-.22*kneelAmt);
  a.phase+=dt*speed*Math.PI/(stride*scale);
  const step=Math.sin(a.phase), bob=Math.cos(2*a.phase)*move;
  const lean=.08*move+.06*sight+.21*run+.10*kneelAmt+.30*deepSquat+.09*trans-.19*a.flinch;
  const pelvisY=.94-.27*kneelAmt-.58*deepSquat-.05*run-.048*move-.012*sight+.022*bob;
  const pelvisZ=-.05*kneelAmt-.12*deepSquat;
  const pelvisX=.023*move*step-.07*peek;
  const pelvis=v(pelvisX,pelvisY,pelvisZ);
  const spineRoll=.035*move*step+.26*peek;
  const spine=rot(lean,.43+.045*step*move,spineRoll);
  const torso=pelvis.clone().add(v(0,.095,0)).add(v(0,.215,0).applyQuaternion(spine));
  const head=torso.clone().add(v(0,.225,0).applyQuaternion(spine)).add(v(.081*sight-.04*peek,.115-.028*sight,.022));
  put('pelvis',pelvis.clone(),rot(0,-.105*step*move,.04*peek));
  put('torso',torso.clone(),spine.clone());
  put('head',head,rot(-a.pitch+.08*sight,0,-.14*sight-.12*peek));
  const travel=v(a.vx,0,a.vz).applyQuaternion(yaw.clone().invert()).normalize();
  const dip=Math.sin(Math.PI*a.reload/1.65);
  // 只有深蹲躲避(deepSquat)下压枪口抱胸；半跪架枪(kneelAmt)保持平举抵肩瞄准。
  const gunQ=rot(-a.pitch+.55*run+.62*dip+.65*deepSquat+.22*trans-.09*a.kick+.13*a.flinch,0,-.5*dip-.19*run+.12*peek);
  const lostR = d.destroyed.has('upperArmR') || d.destroyed.has('lowerArmR') || d.destroyed.has('handR');
  const lostL = d.destroyed.has('upperArmL') || d.destroyed.has('lowerArmL') || d.destroyed.has('handL');
  const weaponLost = lostR && lostL;
  const buttSide = (lostR && !lostL) ? -.121 : .121;
  const butt=torso.clone().add(v(buttSide-.03*peek,-.085+.355*sight+.11*run-.06*trans,.012+.035*(1-sight)-.035*a.kick));
  const socket=(x,y,z)=>v(x,y,z).applyQuaternion(gunQ).add(butt);
  const {gun,mag}=a;
  mag.position.set(-.05*dip,-.117-.135*dip,.352-.034*dip);
  mag.visible=dip<.96;
  gun.scale.setScalar(scale);
  gun.position.copy(butt).multiplyScalar(scale).applyQuaternion(yaw).add(origin);
  gun.quaternion.copy(yaw).multiply(gunQ);
  gun.visible=!weaponLost;
  for(const s of [-1,1]){
    const side=s<0?'L':'R';
    const hip=pelvis.clone().add(v(s*.10,-.07,0));
    const swing=Math.max(0,-s*Math.sin(a.phase));
    const isKneelFront = s < 0;
    const kneelAnkleZ = isKneelFront ? .28 : -.34;
    const kneelAnkleY = isKneelFront ? .086 : .11;
    const standAnkleX = s*(.10+.042*move+.035*deepSquat+.026*sight)-.03*peek;
    const standAnkleY = .086+move*swing*(.092+.152*run);
    const standAnkleZ = -.092*s*(1-move)*sight;
    const ankle=v(
      standAnkleX + (s*.135 - standAnkleX)*kneelAmt*(1-move),
      standAnkleY + (kneelAnkleY - standAnkleY)*kneelAmt*(1-move),
      standAnkleZ + (kneelAnkleZ - standAnkleZ)*kneelAmt*(1-move)
    ).addScaledVector(travel,s*Math.cos(a.phase)*stride*.5*move);
    const kneePole = v(s*.16, isKneelFront ? 0 : -.45*kneelAmt, 1);
    const knee=joint(hip,ankle,kneePole,.42,.364);
    segment('upperLeg'+side,hip,knee);
    segment('lowerLeg'+side,knee,ankle);
    const footPitch = .47*run*swing + (isKneelFront ? 0 : .65*kneelAmt*(1-move));
    const footQ=rot(footPitch,s*.095,0);
    put('foot'+side,ankle.clone().sub(v(0,.043,-.024).applyQuaternion(footQ)),footQ);
    const shoulder=torso.clone().add(v(s*.225,.155,0).applyQuaternion(spine));
    // 前手在护木上滑动，深蹲或枪口下压时让握点留在手臂可达范围内。
    const grip=s>0?socket(.008,-.085,.245):socket(-.029,-.04-.17*dip,.407-.09*dip);
    const pivot=v(0,.038,-.008);
    const reach=upperArm+forearm+pivot.length()-.004;
    if(s<0 && shoulder.distanceTo(grip)>reach){
      const axis=v(0,0,1).applyQuaternion(gunQ);
      const offset=grip.clone().sub(shoulder), along=offset.dot(axis);
      const slide=along-Math.sqrt(Math.max(0,reach*reach-offset.lengthSq()+along*along));
      grip.addScaledVector(axis,-clamp(slide,0,.14));
    }
    const wrist=grip.clone().addScaledVector(shoulder.clone().sub(grip).normalize(),pivot.length());
    const elbow=joint(shoulder,wrist,v(.68*s,-1,-.24),upperArm,forearm);
    segment('upperArm'+side,shoulder,elbow);
    segment('lowerArm'+side,elbow,wrist);
    const handQ=new T.Quaternion().setFromUnitVectors(pivot.clone().normalize(),wrist.clone().sub(grip).normalize());
    put('hand'+side,wrist.clone().sub(pivot.applyQuaternion(handQ)),handQ);
  }
}
