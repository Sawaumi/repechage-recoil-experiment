import * as T from 'three';
import { navigation, clampPosition, distance, obstruction } from './arena.js';
import { soldier, alert, think, fired } from './combatBrain.js';
import { createWeapon, pose } from './combatPose.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const modes={watch:'警戒',advance:'推进',flank:'迂回',retreat:'撤退',hide:'隐蔽',peek:'探出',fire:'交火',return:'回掩体',search:'搜索'};

export function initCombat(world,ragdoll,audio,impacts){
  const player=world.yawObject.position;
  const units=ragdoll.dummies.map(d=>Object.assign(createWeapon(world.scene),{d}));
  const hud=document.getElementById('combat');
  const health=hud.querySelector('strong'), damage=document.getElementById('incoming');
  const message=document.getElementById('combat-message');
  let nav, hp=100, down=0, sinceHit=100, kills=0, invulnerable=1.8;
  let observing=false;
  const ray=new T.Raycaster();
  const surfaces=world.collidables.filter(m=>!m.userData.isDummy && (['wall','floor'].includes(m.userData.surface)||m.userData.isTarget));
  const geometry=new T.CylinderGeometry(.003,.009,1,5);
  const glow=new T.MeshBasicMaterial({color:0xffb54b,transparent:true,opacity:.84,toneMapped:false});
  for(const a of units){
    a.trace=new T.Mesh(geometry,glow);
    a.trace.visible=false;
    world.scene.add(a.trace);
  }
  function resetPlayer(){
    hp=100; sinceHit=100; invulnerable=2; kills=0; down=0;
    player.set(0,1.7,6);
    world.yawObject.rotation.y=world.pitchObject.rotation.x=0;
    ragdoll.resetAllDummies();
  }

  // ==== SECTION: 枪口射线、队友遮挡与玩家受击 ====
  function shoot(a){
    const muzzle=vec(0,0,.79).applyQuaternion(a.gun.quaternion).multiplyScalar(a.scale).add(a.gun.position);
    const target=a.last;
    // Don't let a barrel poking out of a wall bypass cover.
    if(obstruction(a.gun.position,muzzle)<1 || obstruction(muzzle,target)<1) return;
    const range=distance(muzzle,target);
    const spread=(a.precise ? .023 : .082)*(a.d.destroyed.has('handL')?2:1);
    const r=(.11+range*spread)*Math.sqrt(Math.random());
    const angle=Math.random()*Math.PI*2;
    const dir=vec(target.x+Math.cos(a.yaw)*r*Math.cos(angle),target.y-.22+r*Math.sin(angle),
      target.z-Math.sin(a.yaw)*r*Math.cos(angle)).sub(muzzle).normalize();
    if(dir.lengthSq()<.99) return;
    ray.set(muzzle,dir);
    ray.far=90;
    for(const mate of units){
      if(!mate.active || mate===a) continue;
      const chest=mate.d.parts.torso.body.position;
      const center=vec(chest.x,chest.y,chest.z);
      if(center.distanceTo(muzzle)<range && ray.ray.distanceSqToPoint(center)<.26*mate.scale**2) return;
    }
    const contact=ray.intersectObjects(surfaces,false).find(h=>h.object.visible && h.object.parent.visible);
    let limit=contact?.distance ?? 90;
    const box=new T.Box3(vec(player.x-.235,.04,player.z-.235),vec(player.x+.235,player.y+.1,player.z+.235));
    const hit=ray.ray.intersectBox(box,vec());
    const landed=hit && hit.distanceTo(muzzle)<limit;
    if(landed){
      limit=hit.distanceTo(muzzle);
      if(!observing && !invulnerable && !down){
        hp=Math.max(0,hp-(a.precise?11:6));
        sinceHit=0;
        const local=muzzle.clone().sub(player).applyQuaternion(world.yawObject.quaternion.clone().invert());
        damage.style.setProperty('--bearing',Math.atan2(local.x,-local.z)+'rad');
        if(!hp) down=2.5;
      }
    }
    if(!landed && contact && contact.distance<45){
      const normal=contact.face.normal.clone().transformDirection(contact.object.matrixWorld);
      impacts.spawnImpactVfx(contact.point,normal,dir,contact.object.userData.surface||'target');
    }
    fired(a);
    audio.playEnemyShot(muzzle);
    // 只显示靠近枪口的一段弹道，避免贴近相机时放大成整屏光柱。
    const trail=Math.max(0,Math.min(limit,8,muzzle.distanceTo(player)-1.5));
    a.trace.position.copy(muzzle).addScaledVector(dir,trail/2);
    a.trace.scale.y=trail;
    a.trace.quaternion.setFromUnitVectors(vec(0,1,0),dir);
    a.trace.visible=trail>.1;
    a.flare.visible=true;
    a.flash=.055;
  }

  function update(dt,locked){
    const scale=units[0].d.parts.pelvis.group.scale.x;
    const radius=.45*scale;
    if(nav?.radius!==radius) nav=navigation(radius);
    let respawn=false;
    if(locked){
      sinceHit+=dt;
      invulnerable=Math.max(0,invulnerable-dt);
      if(down){
        down=Math.max(0,down-dt);
        if(!down){resetPlayer();respawn=true;}
      }else if(sinceHit>4) hp=Math.min(100,hp+dt*13);
    }
    const step=locked && !down?dt:0;
    for(const a of units){
      const {d}=a;
      d.observed=observing;
      a.flash-=dt;
      if(!(a.flash>0)) a.trace.visible=a.flare.visible=false;
      if(a.drop && (a.life!==d.life || (d.state==='alive' && !d.destroyed.has('handR')))){
        a.drop.remove();
        a.drop=null;
      }
      if(a.life!==d.life){
        Object.assign(a,soldier(d.homeX,d.homeZ,d.index),{life:d.life,scale,hits:0,dead:false});
        a.trace.visible=a.flare.visible=false;
        clampPosition(a,radius);
      }
      if(d.state!=='alive' || d.destroyed.has('handR')){
        if(!a.drop) a.drop=ragdoll.dropRifle(a);
        a.drop.sync();
        a.flare.visible=false;
        if(!a.dead && d.state==='dead'){kills++;a.dead=true;}
        if(d.state!=='alive'){a.active=false;continue;}
      }
      if(!a.active){
        const p=d.parts.pelvis.body.position;
        a.x=p.x;a.z=p.z;
        clampPosition(a,radius);
        a.active=true;a.path=[];a.mode='watch';a.timer=.55;a.hurt=2;a.cooldown=.75;
      }
      if(d.hitCount>a.hits){
        alert(a,player,true);
        a.hits=d.hitCount;
      }
      a.limp=['footL','footR','lowerLegL','lowerLegR'].some(id=>d.destroyed.has(id));
      const ready=think(a,step,nav,units,player);
      // 只转发确认过的目标位置，队友仍须亲自取得射界。
      if(step && a.visible && a.contact>.4){
        for(const mate of units){
          if(mate.active && !mate.visible && !mate.alert && distance(mate,a)<18) alert(mate,a.last);
        }
      }
      d.combatLabel=a.reload?'换弹':a.mode==='retreat'?'撤退':a.ads>.9?'抵肩':a.burst?'压制':modes[a.mode];
      ragdoll.setDriven(d,true);
      d.restX=a.x; d.restZ=a.z;
      d.motion=a;
      const foot=Math.floor(a.phase/Math.PI);
      pose(d,a,step);
      const speed=Math.hypot(a.vx,a.vz);
      if(speed>.8 && foot!==Math.floor(a.phase/Math.PI)) audio.playFootstep(a.gun.position,speed);
      if(a.drop){
        a.gun.visible=true;
        a.drop.sync();
        d.combatLabel='失去武器';
      }else if(ready && a.gun.visible && !down) shoot(a);
    }
    health.textContent=Math.ceil(hp);
    hud.style.setProperty('--health',hp+'%');
    hud.querySelector('b').textContent=String(kills).padStart(2,'0');
    hud.querySelector('em').textContent=observing?'观察模式':invulnerable?'出生保护':'交战中';
    damage.style.opacity=down?1:Math.max(0,1-sinceHit*2.4);
    message.hidden=!down;
    if(down) message.textContent='被击倒　·　'+Math.ceil(down)+' 秒后重新部署';
    return respawn;
  }

  function constrainPlayer(){
    for(const a of units){
      const len=distance(a,player);
      const radius=.31+.26*a.scale;
      if(!a.active || len>=radius) continue;
      const dx=(player.x-a.x)/(len||1), dz=(player.z-a.z)/(len||1);
      player.x+=dx*(radius-len);
      player.z+=(len?dz:1)*(radius-len);
    }
    clampPosition(player,.32);
  }

  return {update,constrainPlayer,get down(){return down>0;},
    toggle(){observing=!observing;},
    noise(){for(const a of units) if(a.active && distance(a,player)<32) alert(a,player);}
  };
}
