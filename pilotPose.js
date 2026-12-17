import { shoulderY, elbowY } from './rig.js';
import { poseJointGuard } from './pilotArmor.js';
import { skirtAngles, poseFlap } from './skirtPose.js';
import * as T from 'three';

// ==== SECTION: 审核姿态，毫米制，髋膝与肩肘分别沿关节链求解 ====
const vec=(...xyz)=>new T.Vector3(...xyz);
function segment(part,start,length,offset,pitch,roll){
  part.rotation.set(pitch,0,roll,'ZXY');
  const axis=vec(0,-1,0).applyQuaternion(part.quaternion);
  part.position.copy(start).addScaledVector(axis,offset);
  return start.clone().addScaledVector(axis,length);
}
export function pose(model,action,t,exploded){
  const {parts:p,plates,suit}=model.userData;
  const wave=Math.sin(t*Math.PI*2),amount=(1-Math.cos(t*Math.PI*2))*.5;
  const walk=action==='walk'?wave:0;
  const ready=action==='ready'?amount:0, squat=action==='squat'?amount:0;
  const kneel=action==='kneel'?amount:0,reach=action==='reach'?amount:0;
  const bend=ready*.36+squat*.99+kneel*1.5;
  // 站姿的外展角会缩短竖直投影，脚底仍须贴地。
  const hipDrop=940-86-420*Math.cos(.1)-364*Math.cos(.045);
  const height=940-(kneel ? 420 : 784)*(1-Math.cos(bend))-784*(1-Math.cos(walk*.32));
  const lean=ready*.21+squat*.4+kneel*.12;
  p.pelvis.position.set(0,height,-squat*135);
  segment(p.torso,p.pelvis.position,-650,-310,lean,0);
  p.head.position.copy(p.pelvis.position).add(vec(0,650,0).applyQuaternion(p.torso.quaternion));
  const nod=action==='nod'?amount*Math.PI/8:0;
  p.head.rotation.set(lean*.2+nod,action==='turn'?wave*1.22:0,0);
  if(nod)p.head.position.add(vec(0,65,0).applyQuaternion(p.head.quaternion)).y-=65;
  for(const s of [-1,1]){
    const k=s<0?'L':'R';
    const hip=p.pelvis.position.clone().add(vec(s*(suit?124:100),-hipDrop,0));
    const lift=Math.max(0,s*Math.sin(t*4*Math.PI))*(action==='walk'?1:0);
    const thigh=-bend+walk*s*.32-lift*.18+(s===1?kneel*1.5:0);
    const calf=bend+walk*s*.32+lift*.18+(s===1 ? .33 : -1.5)*kneel;
    const knee=segment(p['upperLeg'+k],hip,420,210,thigh,s*.1);
    const heel=segment(p['lowerLeg'+k],knee,364,182,calf,s*.045);
    const boot=p['foot'+k];
    boot.rotation.set(s===1?kneel*1.27:0,s*.15,0);
    boot.position.copy(heel).add(vec(0,-43,24).applyQuaternion(boot.quaternion));
    const shoulder=p.torso.position.clone().add(vec(s*(suit?249:225),155,0).applyQuaternion(p.torso.quaternion));
    const swing=-walk*s*.44,up=lean+swing-reach*1.44-ready*.65-squat*.61;
    const elbow=segment(p['upperArm'+k],shoulder,shoulderY*2000,shoulderY*1000,up,s*(.24+.15*ready));
    const wrist=segment(p['lowerArm'+k],elbow,elbowY*2000,elbowY*1000,up-.09-ready*.92-reach*.12-squat*.5,s*(.16-.46*ready-.23*reach));
    segment(p['hand'+k],wrist,90,38,up-.09-ready*.92-reach*.12-squat*.5,s*.1);
  }
  const angles=skirtAngles(p.pelvis,p.upperLegL,p.upperLegR);
  for(const plate of plates){
    const {base,dir,outer,flap}=plate.userData;
    plate.position.copy(base);
    const guard=plate.userData.guard;
    if(guard){
      const elbow=plate.parent.name.startsWith('lowerArm');
      poseJointGuard(plate,guard,p[guard.upper],plate.parent,elbow?-shoulderY*1000:-210,elbow?elbowY*1000:182);
    }
    if(flap!==undefined) poseFlap(plate,plate.userData,angles,1,suit);
    if(exploded&&plate.userData.grade&&!plate.userData.fixed){
      plate.position.addScaledVector(dir,outer?295:130);
      if(plate.parent===p.head){
        plate.position.y+=134;
        if(plate.name==='贴脸面具')plate.position.z-=87;
      }
      if(plate.parent.name.endsWith('ArmL')||plate.parent.name.endsWith('LegL'))plate.position.x-=160;
      if(plate.parent.name.endsWith('ArmR')||plate.parent.name.endsWith('LegR'))plate.position.x+=160;
    }
  }
}
