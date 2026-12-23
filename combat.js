import * as T from 'three';
import { blocks, bounds, distance, obstruction, clampPosition, SQUAD_ROSTER } from './arena.js';
import { CONFIG } from './config.js';
import { createSquadBrain } from './squadBrain.js';
import { createWeapon, pose } from './combatPose.js';
import { createSquadMap } from './squadMap.js';
import { getArmorProfile } from './rangeArmor.js';

const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const approach = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = T.MathUtils.clamp;
const isArmLost = (d, side) =>
  d.destroyed.has('upperArm' + side) || d.destroyed.has('lowerArm' + side) || d.destroyed.has('hand' + side);
const lostArmCount = (d) => (isArmLost(d, 'L') ? 1 : 0) + (isArmLost(d, 'R') ? 1 : 0);
const hasLegLost = (d) =>
  d.destroyed.has('upperLegL') || d.destroyed.has('upperLegR') ||
  d.destroyed.has('lowerLegL') || d.destroyed.has('lowerLegR') ||
  d.destroyed.has('footL') || d.destroyed.has('footR');
const legLostLabel = (d) =>
  (d.destroyed.has('upperLegL') || d.destroyed.has('upperLegR')) ? '断腿坐倒'
    : (d.destroyed.has('lowerLegL') || d.destroyed.has('lowerLegR')) ? '断腿跪倒'
      : '断足';

export function initCombat(world, ragdoll, audio, impacts) {
  const player = world.yawObject.position;
  const units = ragdoll.dummies.map((d, i) => Object.assign(createWeapon(world.scene), {
    d, i, x: d.homeX, z: d.homeZ, yaw: 0, pitch: 0, vx: 0, vz: 0,
    phase: 0, ads: 0, crouch: 0, kneel: 0, peekLean: 0, sprint: 0, transition: 0, weightCoeff: 1,
    kick: 0, flinch: 0, reload: 0,
    scale: 1, hits: 0, shot: null, flash: 0, active: true, dead: false,
    life: d.life, drop: null
  }));
  const hud = document.getElementById('combat');
  const health = hud.querySelector('strong'), damage = document.getElementById('incoming');
  const message = document.getElementById('combat-message');
  const mapEl = document.getElementById('squad-map');
  const modeBtn = document.getElementById('mode-toggle');
  const hintEl = document.getElementById('hint');
  let mode = 'combat'; // 'combat' | 'dummy'
  const modeListeners = new Set();
  let hp = 100, down = 0, sinceHit = 100, kills = 0, invulnerable = 1.8;
  let observing = false;
  let prevPX = player.x, prevPZ = player.z;
  let aiMs = 0, mapTick = 0;
  const ray = new T.Raycaster();
  const surfaces = world.collidables.filter(m => !m.userData.isDummy && (['wall', 'floor'].includes(m.userData.surface) || m.userData.isTarget));
  const geometry = new T.CylinderGeometry(.003, .009, 1, 5);
  const glow = new T.MeshBasicMaterial({ color: 0xffb54b, transparent: true, opacity: .84, toneMapped: false });
  for (const a of units) {
    a.trace = new T.Mesh(geometry, glow);
    a.trace.visible = false;
    world.scene.add(a.trace);
  }

  const spawns = ragdoll.dummies.map((d, i) => {
    const r = SQUAD_ROSTER[i % SQUAD_ROSTER.length];
    return {
      id: r.id, role: r.role, team: r.team, flankSign: r.flankSign,
      x: d.homeX, z: d.homeZ,
      waypoints: [[d.homeX, d.homeZ], ...r.way]
    };
  });

  const brain = createSquadBrain({
    blocks,
    bounds,
    pxPerM: 24,
    spawns,
    playerLos(e) {
      const a = units[e.index];
      const w = brain.toWorld(e.x, e.y);
      const sc = a ? a.scale : 1;
      const lean = e.peekLean || 0;
      const rx = -Math.sin(e.aimAngle || 0);
      const rz = Math.cos(e.aimAngle || 0);
      const eye = {
        x: w.x + rx * 0.16 * lean * sc,
        z: w.z + rz * 0.16 * lean * sc,
        y: brain.getSoldierEyeH(e) * sc
      };
      return (
        obstruction(eye, { x: player.x, z: player.z, y: player.y - .06 }) === 1 ||
        obstruction(eye, { x: player.x, z: player.z, y: player.y - .50 }) === 1
      );
    },
    onSoldierFire(e, ang, dmg, suppressive, ax, ay) {
      const a = units[e.index];
      if (!a || !a.active || a.drop) return false;
      a.shot = {
        ang,
        damage: dmg,
        suppressive,
        aim: brain.toWorld(ax, ay),
        target: e.canSee
      };
      return true;
    }
  });

  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (isLocal) window.squadBrain = brain;

  const squadMap = mapEl ? createSquadMap(mapEl, brain) : null;

  function resetPlayer() {
    hp = 100; sinceHit = 100; invulnerable = 2; kills = 0; down = 0;
    player.set(0, CONFIG.move.standHeight, 6);
    prevPX = player.x; prevPZ = player.z;
    world.yawObject.rotation.y = world.pitchObject.rotation.x = 0;
    ragdoll.resetAllDummies();
    brain.reset();
    for (const a of units) {
      if (a.drop) { a.drop.remove(); a.drop = null; }
      a.life = a.d.life;
      a.x = a.d.homeX; a.z = a.d.homeZ;
      a.vx = a.vz = 0; a.yaw = a.pitch = 0;
      a.ads = a.crouch = a.kneel = a.peekLean = a.sprint = a.transition = a.kick = a.flinch = a.reload = 0;
      a.hits = a.d.hitCount || 0;
      a.shot = null; a.dead = false; a.active = true;
      a.gun.visible = true;
      a.trace.visible = a.flare.visible = false;
    }
  }

  function syncModeUI() {
    const isDummy = mode === 'dummy';
    if (modeBtn) {
      modeBtn.textContent = isDummy ? 'G　模式：假人' : 'G　模式：实战';
      modeBtn.classList.toggle('is-dummy', isDummy);
      modeBtn.setAttribute('aria-pressed', String(isDummy));
    }
    if (hintEl) {
      const kicker = hintEl.querySelector('.kicker');
      const title = hintEl.querySelector('.title');
      const dim = hintEl.querySelector('.dim');
      if (kicker) kicker.textContent = isDummy ? 'RANGE  /  05　 ·　 假人靶场模式' : 'COMBAT  /  05　 ·　 实战训练场';
      if (title) title.textContent = isDummy ? '点击开始打靶' : '点击进入交战';
      if (dim) dim.textContent = isDummy
        ? 'G 切换实战模式 · B 配装 · ESC 解锁调参'
        : 'G 切换假人模式 · V 无敌观察 · M 小队地图 · B 配装 · ESC 暂停并调参';
    }
  }

  function setMode(next) {
    const target = next === 'dummy' ? 'dummy' : 'combat';
    if (target === mode) return mode;
    mode = target;
    const isDummy = mode === 'dummy';
    world.setArenaCoversEnabled(!isDummy);
    ragdoll.setArenaCoversEnabled(!isDummy);
    if (isDummy) {
      hp = 100; sinceHit = 100; invulnerable = 0; down = 0; observing = false;
      hud.hidden = true;
      damage.style.opacity = 0;
      message.hidden = true;
      if (mapEl) mapEl.hidden = true;
      for (const a of units) {
        if (a.drop) { a.drop.remove(); a.drop = null; }
        a.shot = null; a.active = false; a.dead = false;
        a.gun.visible = false;
        a.flare.visible = false;
        a.trace.visible = false;
        a.d.combatLabel = '';
        a.d.observed = false;
        a.d.motion = null;
        ragdoll.setDriven(a.d, false);
      }
      ragdoll.resetAllDummies();
      clampPosition(player, .32);
    } else {
      hud.hidden = false;
      resetPlayer();
    }
    syncModeUI();
    for (const fn of modeListeners) fn(mode);
    return mode;
  }
  syncModeUI();

  // ==== SECTION: 枪口射线、队友遮挡与玩家受击 ====
  function shoot(a) {
    const s = a.shot;
    if (!s) return;
    const muzzle = vec(0, 0, .79).applyQuaternion(a.gun.quaternion).multiplyScalar(a.scale).add(a.gun.position);
    if (obstruction(a.gun.position, muzzle) < 1) return;
    let ty = 1.25 * a.scale;
    if (s.target) {
      const chestClear = obstruction(muzzle, { x: player.x, z: player.z, y: player.y - .32 }) === 1;
      ty = chestClear ? player.y - .32 : player.y - .12;
    }
    const hx = Math.cos(s.ang), hz = Math.sin(s.ang);
    const range = Math.max(.5, Math.hypot(s.aim.x - muzzle.x, s.aim.z - muzzle.z));
    const spread = s.suppressive ? .05 : .022;
    const p = Math.atan2(ty - muzzle.y, range) + (Math.random() - .5) * spread;
    const dir = vec(hx * Math.cos(p), Math.sin(p), hz * Math.cos(p)).normalize();
    if (dir.lengthSq() < .99) return;
    ray.set(muzzle, dir);
    ray.far = 90;
    for (const mate of units) {
      if (!mate.active || mate === a) continue;
      const chest = mate.d.parts.torso.body.position;
      const center = vec(chest.x, chest.y, chest.z);
      if (center.distanceTo(muzzle) < range && ray.ray.distanceSqToPoint(center) < .26 * mate.scale ** 2) return;
    }
    const contact = ray.intersectObjects(surfaces, false).find(h => h.object.visible && h.object.parent.visible);
    let limit = contact?.distance ?? 90;
    const box = new T.Box3(vec(player.x - .235, .04, player.z - .235), vec(player.x + .235, player.y + .1, player.z + .235));
    const hit = ray.ray.intersectBox(box, vec());
    const landed = hit && hit.distanceTo(muzzle) < limit;
    if (landed) {
      limit = hit.distanceTo(muzzle);
      if (!observing && !invulnerable && !down) {
        hp = Math.max(0, hp - s.damage);
        sinceHit = 0;
        const local = muzzle.clone().sub(player).applyQuaternion(world.yawObject.quaternion.clone().invert());
        damage.style.setProperty('--bearing', Math.atan2(local.x, -local.z) + 'rad');
        if (!hp) down = 2.5;
      }
    }
    if (!landed && contact && contact.distance < 45) {
      const normal = contact.face.normal.clone().transformDirection(contact.object.matrixWorld);
      impacts.spawnImpactVfx(contact.point, normal, dir, contact.object.userData.surface || 'target');
    }
    audio.playEnemyShot(muzzle);
    // 只显示靠近枪口的一段弹道，避免贴近相机时放大成整屏光柱。
    const trail = Math.max(0, Math.min(limit, 8, muzzle.distanceTo(player) - 1.5));
    a.trace.position.copy(muzzle).addScaledVector(dir, trail / 2);
    a.trace.scale.y = trail;
    a.trace.quaternion.setFromUnitVectors(vec(0, 1, 0), dir);
    a.trace.visible = trail > .1;
    a.flare.visible = true;
    a.flash = .055;
    a.kick = 1;
  }

  function update(dt, locked) {
    if (mode === 'dummy') return false;
    const scale = units[0].d.parts.pelvis.group.scale.x;
    let respawn = false;
    if (locked) {
      sinceHit += dt;
      invulnerable = Math.max(0, invulnerable - dt);
      if (down) {
        down = Math.max(0, down - dt);
        if (!down) { resetPlayer(); respawn = true; }
      } else if (sinceHit > 4) hp = Math.min(100, hp + dt * 13);
    }

    // 1. 同步 3D 人偶状态与护甲/调参到大脑
    brain.setCombatConfig(CONFIG.combat);
    for (const a of units) {
      const { d, i } = a;
      a.scale = scale;
      d.observed = observing;
      a.flash -= dt;
      if (!(a.flash > 0)) a.trace.visible = a.flare.visible = false;
      const legLost = hasLegLost(d);
      const lostArms = lostArmCount(d);
      const weaponLost = lostArms >= 2;
      if (a.drop && (a.life !== d.life || (d.state === 'alive' && !weaponLost))) {
        a.drop.remove();
        a.drop = null;
      }
      if (a.life !== d.life) {
        a.life = d.life;
        a.x = d.homeX; a.z = d.homeZ;
        a.vx = a.vz = 0; a.yaw = a.pitch = 0;
        a.ads = a.crouch = a.kneel = a.peekLean = a.sprint = a.transition = a.kick = a.flinch = a.reload = 0;
        a.hits = d.hitCount || 0;
        a.shot = null; a.dead = false; a.active = true;
        a.trace.visible = a.flare.visible = false;
        brain.respawn(i, d.homeX, d.homeZ);
      }
      brain.setUnitArmor(i, getArmorProfile(d));
      if (d.state === 'dead' && !a.dead) {
        kills++;
        a.dead = true;
        brain.kill(i);
      }
      if (d.state !== 'alive') {
        ragdoll.setDriven(d, false);
        if (!a.drop) a.drop = ragdoll.dropRifle(a);
        a.drop.sync();
        a.flare.visible = false;
        const p = d.parts.pelvis.body.position;
        brain.setDisabled(i, true, p.x, p.z);
        a.active = false;
        d.combatLabel = '';
        continue;
      }
      if (weaponLost) {
        if (!a.drop) a.drop = ragdoll.dropRifle(a);
        a.drop.sync();
        a.flare.visible = false;
      }
      if (!a.active) {
        const p = d.parts.pelvis.body.position;
        a.x = p.x; a.z = p.z;
        brain.setDisabled(i, false, p.x, p.z);
        a.active = true;
      }
      const { maxHp } = ragdoll.getDummyMaxStats(d);
      brain.setHp(i, d.hp / Math.max(1, maxHp));
      brain.setWeaponLost(i, weaponLost);
      if (legLost) {
        const e = brain.squad[i];
        const p = d.parts.pelvis.body.position;
        if (e) {
          const bpos = brain.toPx ? brain.toPx(p.x, p.z) : null;
          if (bpos) { e.x = bpos.x; e.y = bpos.y; }
          e.vx = 0; e.vy = 0; e.isSprinting = false; e.path = [];
        }
      }
      if (d.hitCount > a.hits) {
        a.hits = d.hitCount;
        a.flinch = 1;
        brain.hit(i, player.x, player.z);
      }
    }

    // 2. 推进大脑
    const step = locked && !down ? dt : 0;
    const pinnedLegs = [];
    if (step > 0) {
      for (const a of units) {
        if (a.active && hasLegLost(a.d) && brain.squad[a.i]) {
          const e = brain.squad[a.i];
          pinnedLegs.push({ e, x: e.x, y: e.y });
        }
      }
      const pvx = (player.x - prevPX) / step;
      const pvz = (player.z - prevPZ) / step;
      const yaw = world.yawObject.rotation.y;
      const aimAngle = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      const pCrouch = clamp((CONFIG.move.standHeight - player.y) / Math.max(0.1, CONFIG.move.standHeight - CONFIG.move.crouchHeight), 0, 1);
      brain.setPlayer({ x: player.x, z: player.z, vx: pvx, vz: pvz, aimAngle, down: down > 0, hp, crouch: pCrouch, eyeY: player.y });
      const t0 = performance.now();
      let rem = step;
      while (rem > 1e-6) {
        const sub = Math.min(0.02, rem);
        brain.step(sub);
        rem -= sub;
      }
      for (const pin of pinnedLegs) {
        pin.e.x = pin.x; pin.e.y = pin.y;
        pin.e.vx = 0; pin.e.vy = 0;
        pin.e.isSprinting = false;
        pin.e.path = [];
      }
      const ms = performance.now() - t0;
      aiMs = aiMs === 0 ? ms : aiMs * 0.85 + ms * 0.15;
    }
    prevPX = player.x; prevPZ = player.z;

    // 3. 大脑输出回写到 3D 姿态
    for (const a of units) {
      const { d, i } = a;
      if (!a.active) { a.shot = null; continue; }
      const e = brain.squad[i];
      if (!e || !e.alive) { a.shot = null; continue; }
      const w = brain.toWorld(e.x, e.y);
      a.x = w.x; a.z = w.z;
      a.vx = e.vx / brain.S; a.vz = e.vy / brain.S;
      a.yaw = Math.atan2(Math.cos(e.aimAngle), Math.sin(e.aimAngle));
      const speed = Math.hypot(a.vx, a.vz);
      const task = e.task.type;
      const wCoeff = e.armor ? e.armor.weightCoeff : 1.0;
      const dtPose = step || dt;
      a.weightCoeff = wCoeff;
      a.crouch = e.crouch ?? 0;
      a.kneel = e.kneelWeight ?? 0;
      a.peekLean = e.peekLean ?? 0;
      a.transition = e.stateTransitionDur > 0 ? clamp((e.stateTransitionTimer || 0) / e.stateTransitionDur, 0, 1) : 0;
      a.sprint = approach(a.sprint, e.isSprinting ? 1 : 0, Math.max(1, CONFIG.combat.aiStanceTransitionRate) * wCoeff, dtPose);
      const legLost = hasLegLost(d);
      const lostArms = lostArmCount(d);
      const oneArmLost = lostArms === 1;
      const weaponLost = lostArms >= 2;
      const canAds = (!e.armor || e.armor.canAds) && !oneArmLost && !weaponLost;
      const aimed = canAds && e.stance !== 'crouch' && e.reloadTimer <= 0 && !e.isSprinting && a.transition < 0.35 &&
        (e.canSee || task === 'HOLD_ANGLE' || task === 'ADVANCE_SUPPRESS');
      const adsRate = (aimed ? CONFIG.combat.aiAdsRaiseRate : CONFIG.combat.aiAdsLowerRate) * wCoeff;
      a.ads = canAds ? approach(a.ads, aimed ? 1 : 0, Math.max(0.8, adsRate), dtPose) : 0;
      let targetPos = null, ty = 1.3;
      if (e.canSee) {
        targetPos = player;
        ty = player.y - .35;
      } else if (e.aimDebug) {
        targetPos = brain.toWorld(e.aimDebug.x, e.aimDebug.y);
        ty = 1.3;
      }
      const aimTrackRate = Math.max(1, CONFIG.combat.aiAimTrackRate) * wCoeff;
      const muzzleRefY = legLost ? d.parts.torso.body.position.y : brain.getSoldierMuzzleH(e) * a.scale;
      if (targetPos) {
        const range = Math.max(.5, distance(a, targetPos));
        const targetPitch = Math.atan2(ty - muzzleRefY, range);
        a.pitch = approach(a.pitch, targetPitch, aimTrackRate, dtPose);
      } else {
        a.pitch = approach(a.pitch, 0, aimTrackRate, dtPose);
      }
      a.reload = e.reloadTimer > 0 ? 1.65 * clamp(e.reloadTimer / Math.max(.1, e.cfg.reloadTime), 0, 1) : 0;
      a.kick *= Math.exp(-17 * dt);
      a.flinch *= Math.exp(-6 * dt);
      const baseLabel = brain.label(i);
      d.combatLabel = weaponLost ? '失去武器'
        : legLost ? (oneArmLost ? `${legLostLabel(d)} · 仅腰射` : legLostLabel(d))
          : oneArmLost ? `${baseLabel} · 仅腰射` : baseLabel;
      if (legLost) {
        ragdoll.setDriven(d, false);
        const tp = d.parts.torso.body.position;
        const yawQ = new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), a.yaw);
        const gunQ = new T.Quaternion().setFromEuler(new T.Euler(-a.pitch + .62 * Math.sin(Math.PI * a.reload / 1.65) - .09 * a.kick, 0, 0, 'YXZ'));
        const sideX = isArmLost(d, 'R') && !isArmLost(d, 'L') ? -0.14 : 0.14;
        const butt = vec(sideX * a.scale, 0.02 * a.scale, 0.05 * a.scale).applyQuaternion(yawQ);
        a.gun.scale.setScalar(a.scale);
        a.gun.position.set(tp.x + butt.x, tp.y + butt.y, tp.z + butt.z);
        a.gun.quaternion.copy(yawQ).multiply(gunQ);
        a.gun.visible = !weaponLost;
      } else {
        ragdoll.setDriven(d, true);
        d.restX = a.x; d.restZ = a.z;
        d.motion = a;
        const foot = Math.floor(a.phase / Math.PI);
        pose(d, a, step);
        if (speed > .8 && foot !== Math.floor(a.phase / Math.PI)) audio.playFootstep(a.gun.position, speed);
      }
      if (a.drop) {
        a.gun.visible = true;
        a.drop.sync();
        d.combatLabel = '失去武器';
      } else if (a.shot && a.gun.visible && !down) {
        shoot(a);
      }
      a.shot = null;
    }

    // 4. HUD 与小地图
    health.textContent = Math.ceil(hp);
    hud.style.setProperty('--health', hp + '%');
    hud.querySelector('b').textContent = String(kills).padStart(2, '0');
    hud.querySelector('em').textContent = observing ? '观察模式' : invulnerable ? '出生保护' : '交战中';
    damage.style.opacity = down ? 1 : Math.max(0, 1 - sinceHit * 2.4);
    message.hidden = !down;
    if (down) message.textContent = '被击倒　·　' + Math.ceil(down) + ' 秒后重新部署';
    if (squadMap && squadMap.visible) {
      mapTick += dt;
      if (mapTick >= 0.1) { mapTick = 0; squadMap.draw(aiMs); }
    }
    return respawn;
  }

  function constrainPlayer() {
    if (mode === 'dummy') {
      for (const d of ragdoll.dummies) {
        if (d.state !== 'alive') continue;
        const p = d.parts.pelvis.body.position;
        const len = Math.hypot(player.x - p.x, player.z - p.z);
        const radius = .31 + .26 * d.parts.pelvis.group.scale.x;
        if (len >= radius) continue;
        const dx = (player.x - p.x) / (len || 1), dz = (player.z - p.z) / (len || 1);
        player.x += dx * (radius - len);
        player.z += (len ? dz : 1) * (radius - len);
      }
      clampPosition(player, .32);
      return;
    }
    for (const a of units) {
      const len = distance(a, player);
      const radius = .31 + .26 * a.scale;
      if (!a.active || len >= radius) continue;
      const dx = (player.x - a.x) / (len || 1), dz = (player.z - a.z) / (len || 1);
      player.x += dx * (radius - len);
      player.z += (len ? dz : 1) * (radius - len);
    }
    clampPosition(player, .32);
  }

  function noise() {
    if (mode === 'dummy') return;
    const o = world.camera.getWorldPosition(vec());
    const dir = world.camera.getWorldDirection(vec());
    ray.set(o, dir);
    ray.far = 80;
    const hit = ray.intersectObjects(surfaces, false).find(h => h.object.visible && h.object.parent.visible);
    const end = hit ? hit.point : o.clone().addScaledVector(dir, 80);
    brain.playerShot(o.x, o.z, end.x, end.z);
  }

  return {
    update, constrainPlayer, noise, setMode,
    get mode() { return mode; },
    onModeChange(fn) { modeListeners.add(fn); return () => modeListeners.delete(fn); },
    get down() { return down > 0; },
    toggle() { if (mode === 'combat') observing = !observing; },
    toggleMap() { if (mode === 'combat' && squadMap) { squadMap.toggle(); if (squadMap.visible) squadMap.draw(aiMs); } }
  };
}
