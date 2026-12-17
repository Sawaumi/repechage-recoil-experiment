import {clampPosition, distance, obstruction} from './arena.js';

const turn = angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const approach = (a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const point=(a,y)=>({x:a.x,z:a.z,y});
const rand=(lo,hi)=>lo+Math.random()*(hi-lo);

export function soldier(x,z,id){
  return {id,x,z,yaw:0,pitch:0,vx:0,vz:0,phase:0,ads:0,crouch:0,kick:0,flinch:0,
    mode:'watch',timer:.55+.18*id,path:[],slot:null,stuck:0,
    last:null,unseen:100,contact:0,aimTime:0,ammo:24,reload:0,burst:0,cooldown:.8+id*.23,
    hurt:0,pressure:0,retreatLock:0,alert:0,shots:0,scale:1,active:true};
}

export function alert(a,pos,injured=false){
  a.last=point(pos,pos.y);
  a.alert=4;
  if(injured){
    a.flinch=1;
    a.hurt=2.8;
    a.pressure+=1;
    a.burst=0;
    a.cooldown=Math.max(.38,a.cooldown);
  }
}

// ==== SECTION: 选择能挡住来火且能再次探出的掩体 ====
function selectCover(a,nav,squad,retreat){
  const target=a.last, range=distance(a,target);
  let score=Infinity, chosen=null;
  for(const slot of nav.cover){
    const step=distance(a,slot), next=distance(slot,target);
    if(step<1.4 || next<4 || step>24 || (retreat && next<range+1.2)) continue;
    if(!retreat && range>11 && next>range-2) continue;
    if(squad.some(b=>b!==a && b.active && distance(slot,b.slot||b)<2.1)) continue;
    if(obstruction(point(slot,1.08*a.scale),target)===1) continue;
    const exposed=obstruction(point(slot.peek||slot,1.43*a.scale),target)===1;
    const flank=(a.id===0?-1:a.id===4?1:0);
    const rank=step*.8+Math.abs(next-(retreat?range+6:8))*.68+
      (exposed?0:7)+(nav.clear(a,slot)?0:3)-flank*(slot.x-a.x)*.45+Math.random()*1.6;
    if(rank<score){chosen=slot;score=rank;}
  }
  return chosen;
}

function go(a,nav,mode,p){
  a.mode=mode;
  a.path=nav.route(a,p);
  a.stuck=0;
  a.timer=0;
}

function decide(a,nav,squad){
  const range=distance(a,a.last);
  const retreat=a.hurt>0 && (a.retreatLock<=0 || a.pressure>2);
  if(retreat){a.retreatLock=4;a.pressure=0;}
  a.slot=selectCover(a,nav,squad,retreat);
  if(a.slot){
    go(a,nav,retreat?'retreat':'advance',a.slot);
    return;
  }
  const theta=Math.atan2(a.x-a.last.x,a.z-a.last.z);
  const dir=theta+(a.id%2?1:-1)*rand(.36,.86);
  const r=retreat?range+6:Math.max(4,Math.min(9,range*.57));
  go(a,nav,retreat?'retreat':'flank',{x:a.last.x+r*Math.sin(dir),z:a.last.z+r*Math.cos(dir)});
}

function hold(a,mode,time){
  a.mode=mode;
  a.timer=time;
  a.path=[];
  a.vx=a.vz=0;
}

// ==== SECTION: 加速、转向、队友避让和重新寻路 ====
function move(a,dt,nav,squad,player){
  const wp=a.path[0];
  if(!wp) return;
  const dist=distance(a,wp);
  const fast=a.mode==='retreat'||a.mode==='flank'||(a.mode==='advance' && (a.id%2===0 || !a.visible) && dist>3);
  const speed=(fast?4.6:1.65)*(a.limp ? .48 : 1);
  const k=Math.min(speed/Math.max(.001,dist),1/dt);
  let dx=(wp.x-a.x)*k,dz=(wp.z-a.z)*k;
  for(const b of [...squad,player]){
    if(b===a || b.active===false) continue;
    const len=distance(a,b);
    if(len>=1.12 || len<.001) continue;
    const push=(1.12-len)*5/len;
    dx+=(a.x-b.x)*push;
    dz+=(a.z-b.z)*push;
  }
  const x=a.x,z=a.z;
  a.vx=approach(a.vx,dx,12,dt);
  a.vz=approach(a.vz,dz,12,dt);
  a.x+=a.vx*dt;
  a.z+=a.vz*dt;
  clampPosition(a,nav.radius);
  a.vx=(a.x-x)/dt; a.vz=(a.z-z)/dt;
  const left=distance(a,wp);
  a.stuck=dist-left<dt*.12?a.stuck+dt:0;
  if(left<.14){
    a.path.shift();
    if(!a.path.length){
      if(a.mode==='peek') hold(a,'fire',rand(1.5,2.6));
      else if(a.slot) hold(a,'hide',a.mode==='retreat'?rand(2,3):rand(.48,1.2));
      else hold(a,'fire',1.6);
    }
  }else if(a.stuck>.65){
    a.slot=null;
    hold(a,'watch',.12);
  }
}

export function think(a,dt,nav,squad,player){
  if(dt<=0) return false;
  for(const key of ['cooldown','hurt','timer','retreatLock','alert','reload']) a[key]=Math.max(0,a[key]-dt);
  a.pressure=Math.max(0,a.pressure-dt*.5);
  a.kick*=Math.exp(-17*dt);
  a.flinch*=Math.exp(-6*dt);
  const eye=point(a,(1.58-.52*a.crouch)*a.scale);
  const angle=Math.atan2(player.x-a.x,player.z-a.z);
  const sees=Math.abs(turn(angle-a.yaw))<1.28 || distance(a,player)<3;
  a.visible=sees && obstruction(eye,player)===1;
  a.unseen=a.visible?0:a.unseen+dt;
  a.contact=a.visible?a.contact+dt:0;
  if(a.visible){a.last=point(player,player.y);a.alert=5;}
  if(!a.last){
    a.phase+=dt*.6;
    a.yaw+=turn(Math.sin(a.phase)*.65-a.yaw)*(1-Math.exp(-2*dt));
    a.ads=approach(a.ads,0,9,dt);
    a.crouch=approach(a.crouch,0,9,dt);
    return false;
  }
  if(!a.ammo && !a.reload){
    a.reload=1.65;
    a.ammo=24;
    a.burst=0;
    if(a.slot && a.mode==='fire') go(a,nav,'return',a.slot);
  }
  if(a.hurt && (!a.retreatLock || a.pressure>2) && a.mode!=='retreat') decide(a,nav,squad);
  if(a.mode==='search' && a.visible) hold(a,'fire',1.3);
  // 远端两翼先掩护中路队友，再换位。
  if(a.mode==='watch' && a.visible && !a.timer && (a.id===0 || a.id===4)) hold(a,'fire',1.4);
  if(!a.path.length && !a.timer){
    if(a.mode==='hide' && a.reload) a.timer=a.reload;
    else if(a.mode==='hide' && a.slot?.peek) go(a,nav,'peek',a.slot.peek);
    else if(a.mode==='hide') hold(a,'fire',rand(1.7,3));
    else if(a.mode==='fire' && a.slot && a.visible && Math.random()<.45) go(a,nav,'return',a.slot);
    else if(!a.alert && a.unseen>5){
      a.slot=null;
      if(distance(a,a.last)>3) go(a,nav,'search',a.last);
      else {a.last=null;hold(a,'watch',.5);return false;}
    }else decide(a,nav,squad);
  }
  move(a,dt,nav,squad,player);
  const speed=Math.hypot(a.vx,a.vz);
  const sprint=speed>2.35;
  const dir=sprint?Math.atan2(a.vx,a.vz):Math.atan2(a.last.x-a.x,a.last.z-a.z);
  const error=turn(dir-a.yaw);
  a.yaw+=Math.sign(error)*Math.min(Math.abs(error),dt*5.8);
  const low=a.mode==='hide'||(a.reload && speed<.3);
  a.crouch=approach(a.crouch,low?1:0,9,dt);
  const aimed=!low && speed<.6 && a.visible && !a.reload && a.mode!=='watch';
  a.ads=approach(a.ads,aimed?1:0,9,dt);
  a.aimTime=aimed?a.aimTime+dt:0;
  const range=distance(a,a.last);
  a.pitch=approach(a.pitch,Math.atan2(a.last.y-.22-(1.14+.31*a.ads-.49*a.crouch)*a.scale,range),9,dt);
  const suppress=a.unseen<.8 && a.last && a.mode!=='search';
  if(low || sprint || a.reload || a.cooldown || a.crouch>.18 || Math.abs(error)>.14 ||
     (!a.visible && !suppress) || (aimed && a.aimTime<.36) || (a.visible && a.contact<.2)) return false;
  a.precise=a.ads>.92 && aimed;
  return true;
}

export function fired(a){
  if(!a.burst) a.burst=a.precise?2:4+Math.floor(Math.random()*3);
  a.shots++;
  a.ammo--;
  a.burst--;
  a.kick=1;
  a.cooldown=a.burst?(a.precise ? .17 : .105):rand(.85,1.55);
}
