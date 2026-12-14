import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initTargets(world) {
  /* ---------------- 靶标 ---------------- */
  const targets = [];

  function createTarget(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.scale.setScalar(1.5);   // 所有靶标 150% 大小

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xb9c2cf, roughness: 0.72, metalness: 0.08
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441, roughness: 0.68, metalness: 0.12
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.22), bodyMat);
    body.position.y = 0.78;
    body.userData = { isTarget: true, isHead: false, surface: 'target' };

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.27, 0.22), headMat);
    head.position.y = 1.62;
    head.userData = { isTarget: true, isHead: true, surface: 'targetHead' };

    const standMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.85 });
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), standMat);
    pole.position.y = 0.21;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 20), standMat);
    plate.position.y = 0.03;

    const pivotGroup = new THREE.Group();
    pivotGroup.position.y = 0.205;
    const headPivot = new THREE.Group();
    headPivot.position.y = 1.28;
    head.position.y = 0.135;
    headPivot.add(head);
    pivotGroup.add(body, headPivot);

    group.add(pole, plate, pivotGroup);
    world.scene.add(group);

    const maxHp = Math.max(10, CONFIG.impact.targetMaxHp ?? 100);
    const maxArmor = Math.max(0, Math.round(CONFIG.impact.targetArmorPlates ?? 0)) * 50;
    const targetEntry = {
      group,
      pivotGroup,
      headPivot,
      body,
      head,
      hp: maxHp,
      maxHp,
      armor: maxArmor,
      maxArmor,
      state: 'alive', // 'alive' | 'down' | 'rising'
      downTimer: 0,
      firstHitTime: 0,
      hitCount: 0,
      flinchPitch: 0,
      flinchPitchVel: 0,
      flinchRoll: 0,
      flinchRollVel: 0,
      flinchYaw: 0,
      flinchYawVel: 0,
      headPitch: 0,
      headPitchVel: 0,
      headRoll: 0,
      headRollVel: 0,
      knockAngle: 0,
      knockVel: 0,
      knockDirX: 0,
      knockDirZ: -1,
      flashIntensity: 0,
      flashColor: 0xc8d2de
    };
    body.userData.targetEntry = targetEntry;
    head.userData.targetEntry = targetEntry;

    world.collidables.push(body, head);
    targets.push(targetEntry);
    return group;
  }

  createTarget(-8, -10);
  createTarget(8, -10);
  createTarget(-4, -20);
  createTarget(4, -20);
  createTarget(0, -30);

  /* ---------------- 左右往复移动的靶标（两排，位于三排静态靶之间） ---------------- */
  const MOVING_TARGET_AMPLITUDE = 3.5;
  const movingTargets = [];

  function createMovingTarget(baseX, z, amplitude, speed, phase) {
    const group = createTarget(baseX, z);
    const entry = { group, baseX, amplitude, speed, phase, slowTimer: 0, speedMult: 1 };
    movingTargets.push(entry);
    group.traverse((obj) => {
      if (obj.userData && obj.userData.isTarget) obj.userData.movingTarget = entry;
    });
  }

  // z = -15（10m / 20m 之间）与 z = -25（20m / 30m 之间），每排两个，反向移动
  createMovingTarget(-5, -15, MOVING_TARGET_AMPLITUDE, 1.1, 0);
  createMovingTarget(5, -15, MOVING_TARGET_AMPLITUDE, 1.1, Math.PI);
  createMovingTarget(-5, -25, MOVING_TARGET_AMPLITUDE, 1.0, Math.PI / 2);
  createMovingTarget(5, -25, MOVING_TARGET_AMPLITUDE, 1.0, Math.PI * 1.5);

  let lastTargetBW = -1;
  let lastTargetBH = -1;
  let lastTargetHS = -1;
  function applyTargetDimensions() {
    const bw = THREE.MathUtils.clamp(CONFIG.impact.targetBodyWidth ?? 1.0, 0.4, 2.5);
    const bh = THREE.MathUtils.clamp(CONFIG.impact.targetBodyHeight ?? 1.0, 0.4, 2.5);
    const hs = THREE.MathUtils.clamp(CONFIG.impact.targetHeadSize ?? 1.0, 0.4, 2.5);
    if (bw === lastTargetBW && bh === lastTargetBH && hs === lastTargetHS) return;
    lastTargetBW = bw;
    lastTargetBH = bh;
    lastTargetHS = hs;

    // 躯干底部锚定在 pivotGroup 原点 (0.205)，头部紧随躯干顶部之上
    const bodyH = 1.15 * bh;
    const bodyY = bodyH * 0.5;
    const headPivotY = bodyH + 0.13;
    const headY = (0.27 * hs) * 0.5;

    for (const t of targets) {
      t.body.scale.set(bw, bh, 1);
      t.body.position.y = bodyY;
      t.headPivot.position.y = headPivotY;
      t.head.scale.set(hs, hs, hs);
      t.head.position.y = headY;
      t.pivotGroup.updateMatrixWorld(true);
    }
  }
  applyTargetDimensions();

  function resetAllTargetsCombat() {
    const maxHp = Math.max(10, CONFIG.impact.targetMaxHp ?? 100);
    const maxArmor = Math.max(0, Math.round(CONFIG.impact.targetArmorPlates ?? 0)) * 50;
    for (const t of targets) {
      t.maxHp = maxHp;
      t.maxArmor = maxArmor;
      t.hp = maxHp;
      t.armor = maxArmor;
      t.state = 'alive';
      t.downTimer = 0;
      t.firstHitTime = 0;
      t.hitCount = 0;
      t.knockAngle = 0;
      t.knockVel = 0;
      t.knockDirX = 0;
      t.knockDirZ = -1;
      t.flinchPitch = 0;
      t.flinchPitchVel = 0;
      t.flinchRoll = 0;
      t.flinchRollVel = 0;
      t.headPitch = 0;
      t.headPitchVel = 0;
      t.headRoll = 0;
      t.headRollVel = 0;
    }
  }

  const _targetLocalHit = new THREE.Vector3();
  const ricochetDamageScale = 0.6;

  function onTargetHit(targetEntry, isHead, hitPoint, rayDir, damageScale = 1) {
    if (!targetEntry) return { isHead, isArmor: false, armorLevel: 1, isArmorBreak: false, isKill: false, ttkMs: 0, hits: 0 };

    // 计算实际水平入射方向 (dirX, dirZ)：+X 为右、+Z 为朝向玩家
    let dirX = 0;
    let dirZ = -1;
    if (rayDir) {
      const hLen = Math.hypot(rayDir.x, rayDir.z);
      if (hLen > 1e-4) {
        dirX = rayDir.x / hLen;
        dirZ = rayDir.z / hLen;
      }
    }

    const flinchScale = THREE.MathUtils.clamp(CONFIG.impact.targetFlinchScale ?? 1.0, 0, 2.5);
    if (hitPoint && flinchScale > 0) {
      _targetLocalHit.copy(hitPoint);
      targetEntry.pivotGroup.worldToLocal(_targetLocalHit);
      // 偏心扭转力矩：r × F 的 Y 分量 = r.z * dirX - r.x * dirZ
      const yawTorque = THREE.MathUtils.clamp((_targetLocalHit.z * dirX - _targetLocalHit.x * dirZ) * 2.2, -0.9, 0.9);
      const bodyKick = (isHead ? 2.6 : 3.6) * flinchScale;
      // 右手定则：+rotX 将 +Y 倾倒向 +Z；-rotZ 将 +Y 倾倒向 +X
      targetEntry.flinchPitchVel += dirZ * bodyKick;
      targetEntry.flinchRollVel += -dirX * bodyKick;
      targetEntry.flinchYawVel += yawTorque * 3.8 * flinchScale;
      if (isHead) {
        const headKick = 6.5 * flinchScale;
        targetEntry.headPitchVel += dirZ * headKick;
        targetEntry.headRollVel += -dirX * headKick;
      }
    }

    let isArmor = false;
    let isArmorBreak = false;
    let isKill = false;
    let ttkMs = 0;
    let hits = 0;

    const infiniteHp = !!CONFIG.impact.targetInfiniteHp;
    if (CONFIG.impact.targetCombatEnabled && !infiniteHp && targetEntry.state === 'alive') {
      const now = performance.now();
      if (targetEntry.hitCount === 0) targetEntry.firstHitTime = now;
      targetEntry.hitCount += 1;
      hits = targetEntry.hitCount;

      const baseDmg = THREE.MathUtils.clamp(CONFIG.impact.targetBodyDamage ?? 30, 5, 200);
      const headMult = THREE.MathUtils.clamp(CONFIG.impact.targetHeadMult ?? 1.7, 1, 4);
      const dmg = baseDmg * damageScale * (isHead ? headMult : 1);

      if (targetEntry.armor > 0) {
        isArmor = true;
        targetEntry.armor -= dmg;
        if (targetEntry.armor <= 0) {
          isArmorBreak = true;
          const overflow = -targetEntry.armor;
          targetEntry.armor = 0;
          targetEntry.hp = Math.max(0, targetEntry.hp - overflow);
        }
      } else {
        targetEntry.hp = Math.max(0, targetEntry.hp - dmg);
      }

      if (targetEntry.hp <= 0) {
        isKill = true;
        ttkMs = Math.max(0, Math.round(now - targetEntry.firstHitTime));
        targetEntry.state = 'down';
        targetEntry.downTimer = THREE.MathUtils.clamp((CONFIG.impact.targetRespawnMs ?? 1500) / 1000, 0.3, 6.0);
        targetEntry.knockDirX = dirX;
        targetEntry.knockDirZ = dirZ;
        targetEntry.knockVel = 7.5;
      }
    }

    // 平滑受击高光（控制低于 Bloom 阈值）
    if (isKill) {
      targetEntry.flashColor = 0xff5252;
      targetEntry.flashIntensity = 0.85;
    } else if (isArmorBreak || isArmor) {
      targetEntry.flashColor = 0x38b6ff;
      targetEntry.flashIntensity = 0.72;
    } else if (isHead) {
      targetEntry.flashColor = 0xffa64d;
      targetEntry.flashIntensity = 0.75;
    } else {
      targetEntry.flashColor = 0xd8e6ff;
      targetEntry.flashIntensity = 0.62;
    }

    return { isHead, isArmor, armorLevel: 1, isArmorBreak, isKill, ttkMs, hits };
  }

  function updateTargets(dt, playTargetFallSound) {
    const halfPi = Math.PI * 0.5;
    const kRight = THREE.MathUtils.clamp(CONFIG.impact.targetRightingStiffness ?? 180, 40, 400);
    const dRight = THREE.MathUtils.clamp(CONFIG.impact.targetRightingDamping ?? 22, 4, 60);
    for (const t of targets) {
      // 二阶回正弹簧 + 阻尼：沿实际受击方向双轴（X/Z）倾倒与回正
      const pAcc = -kRight * t.flinchPitch - dRight * t.flinchPitchVel;
      t.flinchPitchVel += pAcc * dt;
      t.flinchPitch = THREE.MathUtils.clamp(t.flinchPitch + t.flinchPitchVel * dt, -1.25, 1.25);

      const rAcc = -kRight * t.flinchRoll - dRight * t.flinchRollVel;
      t.flinchRollVel += rAcc * dt;
      t.flinchRoll = THREE.MathUtils.clamp(t.flinchRoll + t.flinchRollVel * dt, -1.25, 1.25);

      // 二阶弹簧：偏心扭转
      const yAcc = -(kRight * 0.85) * t.flinchYaw - (dRight * 0.85) * t.flinchYawVel;
      t.flinchYawVel += yAcc * dt;
      t.flinchYaw += t.flinchYawVel * dt;

      // 二阶弹簧：头部独立双轴受击
      const hPAcc = -(kRight * 1.45) * t.headPitch - (dRight * 1.1) * t.headPitchVel;
      t.headPitchVel += hPAcc * dt;
      t.headPitch += t.headPitchVel * dt;

      const hRAcc = -(kRight * 1.45) * t.headRoll - (dRight * 1.1) * t.headRollVel;
      t.headRollVel += hRAcc * dt;
      t.headRoll += t.headRollVel * dt;

      // 击倒与阻尼弹簧复位状态机
      if (t.state === 'down') {
        if (t.knockAngle < halfPi) {
          t.knockVel += 22 * dt;
          t.knockAngle += t.knockVel * dt;
          if (t.knockAngle >= halfPi) {
            t.knockAngle = halfPi;
            t.knockVel = -t.knockVel * 0.22;
            if (typeof playTargetFallSound === 'function') {
              t.pivotGroup.getWorldPosition(_targetLocalHit);
              playTargetFallSound(_targetLocalHit);
            }
          }
        } else {
          t.knockAngle = halfPi;
          t.knockVel = 0;
        }
        t.downTimer -= dt;
        if (t.downTimer <= 0) {
          t.state = 'rising';
          t.knockVel = -6.5;
        }
      } else if (t.state === 'rising') {
        const kAcc = -(kRight * 0.8) * t.knockAngle - (dRight * 0.85) * t.knockVel;
        t.knockVel += kAcc * dt;
        t.knockAngle += t.knockVel * dt;
        if (Math.abs(t.knockAngle) < 0.005 && Math.abs(t.knockVel) < 0.05) {
          t.knockAngle = 0;
          t.knockVel = 0;
          t.state = 'alive';
          t.maxHp = Math.max(10, CONFIG.impact.targetMaxHp ?? 100);
          t.maxArmor = Math.max(0, Math.round(CONFIG.impact.targetArmorPlates ?? 0)) * 50;
          t.hp = t.maxHp;
          t.armor = t.maxArmor;
          t.hitCount = 0;
          t.firstHitTime = 0;
        }
      }

      t.pivotGroup.rotation.x = t.flinchPitch + t.knockAngle * t.knockDirZ;
      t.pivotGroup.rotation.z = t.flinchRoll - t.knockAngle * t.knockDirX;
      t.pivotGroup.rotation.y = t.flinchYaw;
      t.headPivot.rotation.x = t.headPitch;
      t.headPivot.rotation.z = t.headRoll;

      if (t.flashIntensity > 0.001) {
        t.flashIntensity *= Math.exp(-22 * dt);
        if (t.flashIntensity < 0.002) t.flashIntensity = 0;
        t.body.material.emissive.setHex(t.flashColor);
        t.body.material.emissiveIntensity = t.flashIntensity;
        t.head.material.emissive.setHex(t.flashColor);
        t.head.material.emissiveIntensity = t.flashIntensity;
      } else if (t.body.material.emissiveIntensity !== 0) {
        t.body.material.emissive.setHex(0x000000);
        t.body.material.emissiveIntensity = 0;
        t.head.material.emissive.setHex(0x000000);
        t.head.material.emissiveIntensity = 0;
      }
    }
  }

  function triggerMovingTargetSlow(mt) {
    if (!mt) return;
    mt.slowTimer = THREE.MathUtils.clamp((CONFIG.impact.movingTargetSlowMs ?? 650) / 1000, 0.05, 5.0);
  }

  function updateMovingTargets(dt) {
    const slowMult = THREE.MathUtils.clamp(CONFIG.impact.movingTargetSlowMult ?? 0.25, 0, 1);
    for (const t of movingTargets) {
      if (t.slowTimer > 0) {
        t.slowTimer = Math.max(0, t.slowTimer - dt);
        // 命中后快速进入减速并维持 lingering 阶段
        t.speedMult += (slowMult - t.speedMult) * (1 - Math.exp(-18 * dt));
      } else if (t.speedMult < 0.999) {
        // 持续期结束后平滑恢复正常移动速度
        t.speedMult += (1 - t.speedMult) * (1 - Math.exp(-4.5 * dt));
        if (t.speedMult > 0.999) t.speedMult = 1;
      }
      t.phase += dt * t.speed * t.speedMult;
      t.group.position.x = t.baseX + Math.sin(t.phase) * t.amplitude;
      t.group.updateMatrixWorld(true);
    }
  }

  function setSteelTargetsVisible(visible) {
    const v = !!visible;
    for (const t of targets) {
      t.group.visible = v;
      if (t.body) t.body.visible = v;
      if (t.head) t.head.visible = v;
    }
    for (const t of movingTargets) {
      t.group.visible = v;
      if (t.targetEntry) {
        if (t.targetEntry.body) t.targetEntry.body.visible = v;
        if (t.targetEntry.head) t.targetEntry.head.visible = v;
      }
    }
  }

  return {
    ricochetDamageScale, resetAllTargetsCombat, setSteelTargetsVisible,
    triggerMovingTargetSlow, onTargetHit, applyTargetDimensions, updateMovingTargets,
    updateTargets
  };
}
