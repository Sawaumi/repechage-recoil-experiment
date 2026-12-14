import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CONFIG, DEFAULT_CONFIG } from './config.js';
import { clearDummyPool, setDummyStance, captureRiseStance, updateRiseSupports, recordImpact,
  checkKnockdown, swingDuration, dummyRecoilEnvelope, updateDummyBalance,
  drainDummyPool, beginDummyRise } from './balance.js';

export function initRagdoll(world, steel) {
  /* ---------------- 布娃娃假人靶子 (Active Ragdoll Dummies) ---------------- */
  const DUMMY_ZONE_MULT = {
    head:      { hp: 1.5,  stamina: 1.5 },
    body:      { hp: 1.0,  stamina: 0.65 },
    upperLimb: { hp: 0.65, stamina: 0.85 },
    lowerLimb: { hp: 0.85, stamina: 1.8 }
  };

  const DUMMY_ARMOR_TABLE = [
    { hpRed: 0.0,  stamRed: 0.0,  color: 0x000000, emissive: 0x000000, trim: 0x000000 }, // 0: 无甲
    { hpRed: 0.20, stamRed: 0.05, color: 0x6d8eb5, emissive: 0x0c1826, trim: 0x9fc2ea }, // 1: 浅灰蓝轻甲
    { hpRed: 0.35, stamRed: 0.15, color: 0x3b6856, emissive: 0x091c15, trim: 0x68ad91 }, // 2: 战术深青/橄榄中甲
    { hpRed: 0.65, stamRed: 0.35, color: 0x20242c, emissive: 0x1a1305, trim: 0xe5a93b }  // 3: 深炭黑重甲 + 金色饰边
  ];

  const cannonWorld = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0)
  });
  cannonWorld.broadphase = new CANNON.SAPBroadphase(cannonWorld);
  cannonWorld.solver.iterations = 16;
  cannonWorld.defaultContactMaterial.friction = 0.78;
  cannonWorld.defaultContactMaterial.restitution = 0;

  const cannonGroundBody = new CANNON.Body({
    mass: 0,
    shape: new CANNON.Plane(),
    collisionFilterGroup: 1,
    collisionFilterMask: 2
  });
  cannonGroundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  cannonWorld.addBody(cannonGroundBody);

  const dummies = [];
  const dummyBarsLayer = document.getElementById('dummy-bars-layer');
  let xbotBaseScene = null;

  const dummyInvisibleHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false
  });
  const dummyHitboxDebugMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    wireframe: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });

  function getDummyZoneMult(hitZone) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    if (hitZone === 'head') return { hp: d.dummyMultHeadHp ?? 1.5, stamina: d.dummyMultHeadStam ?? 1.5 };
    if (hitZone === 'neck') return { hp: d.dummyMultNeckHp ?? 1.25, stamina: d.dummyMultNeckStam ?? 1.35 };
    if (hitZone === 'upperBody') return { hp: d.dummyMultUpperBodyHp ?? 1.0, stamina: d.dummyMultUpperBodyStam ?? 0.65 };
    if (hitZone === 'lowerBody') return { hp: d.dummyMultLowerBodyHp ?? 0.9, stamina: d.dummyMultLowerBodyStam ?? 0.85 };
    if (hitZone === 'upperLimb') return { hp: d.dummyMultUpperLimbHp ?? 0.65, stamina: d.dummyMultUpperLimbStam ?? 0.85 };
    if (hitZone === 'lowerLimb') return { hp: d.dummyMultLowerLimbHp ?? 0.85, stamina: d.dummyMultLowerLimbStam ?? 1.8 };
    return { hp: d.dummyMultUpperBodyHp ?? 1.0, stamina: d.dummyMultUpperBodyStam ?? 0.65 };
  }

  function getDummyImpulseMult(hitZone) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    if (hitZone === 'head') return d.dummyImpHead ?? 1.35;
    if (hitZone === 'neck') return d.dummyImpNeck ?? 1.20;
    if (hitZone === 'upperBody') return d.dummyImpUpperBody ?? 1.00;
    if (hitZone === 'lowerBody') return d.dummyImpLowerBody ?? 0.90;
    if (hitZone === 'upperLimb') return d.dummyImpUpperLimb ?? 0.75;
    if (hitZone === 'lowerLimb') return d.dummyImpLowerLimb ?? 1.15;
    return 1.0;
  }

  const DUMMY_ZONE_ARMOR_DUR_MULT = {
    head: 0.40,
    neck: 0.40,
    upperBody: 1.00,
    lowerBody: 0.85,
    upperLimb: 0.70,
    lowerLimb: 0.70
  };

  function getDummyArmorReduction(armorLv, weaponPen) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    if (armorLv <= 0) return { hpRed: 0, stamRed: 0, durMult: 1 };

    let baseHpRed = 0;
    let baseStamRed = 0;
    if (armorLv === 1) {
      baseHpRed = THREE.MathUtils.clamp(d.dummyArmor1HpRed ?? 0.55, 0, 0.95);
      baseStamRed = THREE.MathUtils.clamp(d.dummyArmor1StamRed ?? 0.10, 0, 0.95);
    } else if (armorLv === 2) {
      baseHpRed = THREE.MathUtils.clamp(d.dummyArmor2HpRed ?? 0.72, 0, 0.95);
      baseStamRed = THREE.MathUtils.clamp(d.dummyArmor2StamRed ?? 0.15, 0, 0.95);
    } else if (armorLv === 3) {
      baseHpRed = THREE.MathUtils.clamp(d.dummyArmor3HpRed ?? 0.85, 0, 0.95);
      baseStamRed = THREE.MathUtils.clamp(d.dummyArmor3StamRed ?? 0.25, 0, 0.95);
    }


    if (weaponPen >= armorLv) {
      const over = weaponPen - armorLv;
      const hpRed = THREE.MathUtils.clamp(baseHpRed * THREE.MathUtils.clamp(1 - over * 0.35, 0.25, 1.0), 0, 0.95);
      const stamRed = THREE.MathUtils.clamp(baseStamRed * THREE.MathUtils.clamp(1 - over * 0.25, 0.35, 1.0), 0, 0.95);
      const durMult = THREE.MathUtils.clamp(1 + over * 0.25, 1.0, 1.6);
      return { hpRed, stamRed, durMult };
    }

    const under = armorLv - weaponPen;
    const durMult = THREE.MathUtils.clamp(1 - under * 0.25, 0.35, 1.0);
    return { hpRed: baseHpRed, stamRed: baseStamRed, durMult };
  }

  // 16 个略大于肢体的胶囊碰撞箱定义（含头、脖子、上半身、下半身、大臂/小臂/手、大腿/小腿/脚）
  const DUMMY_HITBOX_SPECS = [
    { id: 'head',      part: 'head',      zone: 'head',      r: 0.10,  len: 0.04,  sx: 1.0,  sy: 1.0, sz: 1.05, localPos: [0, 0.049, 0],     localRot: [0, 0, 0],           boneA: 'mixamorigHead',          boneB: 'mixamorigHeadTop_End',    boneExt: 0.12 },
    { id: 'neck',      part: 'torso',     zone: 'neck',      r: 0.046, len: 0.010, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0.22, 0],     localRot: [0, 0, 0],           boneA: 'mixamorigNeck',          boneB: 'mixamorigHead',           boneExt: 0.0 },
    { id: 'torso',     part: 'torso',     zone: 'upperBody', r: 0.15,  len: 0.13,  sx: 1.12, sy: 1.0, sz: 0.72, localPos: [0, -0.043, 0],    localRot: [0, 0, 0],           boneA: 'mixamorigSpine1',        boneB: 'mixamorigSpine2',         boneExt: 0.04 },
    { id: 'pelvis',    part: 'pelvis',    zone: 'lowerBody', r: 0.16,  len: 0.07, sx: 1.05, sy: 1.0, sz: 0.78, localPos: [0, 0.0, 0],       localRot: [0, 0, 0],           boneA: 'mixamorigHips',          boneB: 'mixamorigSpine1',         boneExt: 0.0 },
    { id: 'upperArmL', part: 'upperArmL', zone: 'upperLimb', r: 0.07,  len: 0.18, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0.0, 0],       localRot: [0, 0, 0],           boneA: 'mixamorigRightArm',      boneB: 'mixamorigRightForeArm',   boneExt: 0.0 },
    { id: 'lowerArmL', part: 'lowerArmL', zone: 'upperLimb', r: 0.062, len: 0.17, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, -0.009, 0],     localRot: [0, 0, 0],           boneA: 'mixamorigRightForeArm',  boneB: 'mixamorigRightHand',      boneExt: 0.0 },
    { id: 'handL',     part: 'handL', zone: 'upperLimb', r: 0.065, len: 0.06, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0, 0], localRot: [0, 0, 0],           boneA: 'mixamorigRightHand',     boneB: 'mixamorigRightHandMiddle1', boneExt: 0.07 },
    { id: 'upperArmR', part: 'upperArmR', zone: 'upperLimb', r: 0.07,  len: 0.18, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0.0, 0],       localRot: [0, 0, 0],           boneA: 'mixamorigLeftArm',       boneB: 'mixamorigLeftForeArm',    boneExt: 0.0 },
    { id: 'lowerArmR', part: 'lowerArmR', zone: 'upperLimb', r: 0.062, len: 0.17, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, -0.009, 0],     localRot: [0, 0, 0],           boneA: 'mixamorigLeftForeArm',   boneB: 'mixamorigLeftHand',       boneExt: 0.0 },
    { id: 'handR',     part: 'handR', zone: 'upperLimb', r: 0.065, len: 0.06, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0, 0], localRot: [0, 0, 0],           boneA: 'mixamorigLeftHand',      boneB: 'mixamorigLeftHandMiddle1', boneExt: 0.07 },
    { id: 'upperLegL', part: 'upperLegL', zone: 'lowerLimb', r: 0.092, len: 0.27, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0.0, 0],       localRot: [0, 0, 0],           boneA: 'mixamorigRightUpLeg',    boneB: 'mixamorigRightLeg',       boneExt: 0.0 },
    { id: 'lowerLegL', part: 'lowerLegL', zone: 'lowerLimb', r: 0.078, len: 0.25, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, -0.003, 0],      localRot: [0, 0, 0],           boneA: 'mixamorigRightLeg',      boneB: 'mixamorigRightFoot',      boneExt: 0.0 },
    { id: 'footL',     part: 'footL', zone: 'lowerLimb', r: 0.068, len: 0.11, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0, 0],  localRot: [Math.PI / 2, 0, 0], boneA: 'mixamorigRightFoot',     boneB: 'mixamorigRightToeBase',   boneExt: 0.06 },
    { id: 'upperLegR', part: 'upperLegR', zone: 'lowerLimb', r: 0.092, len: 0.27, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0.0, 0],       localRot: [0, 0, 0],           boneA: 'mixamorigLeftUpLeg',     boneB: 'mixamorigLeftLeg',        boneExt: 0.0 },
    { id: 'lowerLegR', part: 'lowerLegR', zone: 'lowerLimb', r: 0.078, len: 0.25, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, -0.003, 0],      localRot: [0, 0, 0],           boneA: 'mixamorigLeftLeg',       boneB: 'mixamorigLeftFoot',       boneExt: 0.0 },
    { id: 'footR',     part: 'footR', zone: 'lowerLimb', r: 0.068, len: 0.11, sx: 1.0,  sy: 1.0, sz: 1.0,  localPos: [0, 0, 0],  localRot: [Math.PI / 2, 0, 0], boneA: 'mixamorigLeftFoot',      boneB: 'mixamorigLeftToeBase',    boneExt: 0.06 }
  ];

  const dummyJointDarkMat = new THREE.MeshStandardMaterial({
    color: 0x252a33,
    roughness: 0.38,
    metalness: 0.55
  });
  const dummyVisorMat = new THREE.MeshStandardMaterial({
    color: 0x1e232b,
    roughness: 0.26,
    metalness: 0.62
  });
  const dummyAccentRedMat = new THREE.MeshStandardMaterial({
    color: 0xd94836,
    emissive: 0x3a0c06,
    roughness: 0.4,
    metalness: 0.15
  });
  const dummyAccentAmberMat = new THREE.MeshStandardMaterial({
    color: 0xe69d28,
    emissive: 0x331f04,
    roughness: 0.42,
    metalness: 0.15
  });

  const DUMMY_CUSTOM_LIVE_KEY = '面板当前配置';

  function getDummyLoadoutOptions() {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const keys = Object.keys((d && d.dummyLoadouts) || {});
    return [DUMMY_CUSTOM_LIVE_KEY, ...keys];
  }

  function getDummyPresetName(dummyEntry) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    if (!dummyEntry || dummyEntry.index == null) return DUMMY_CUSTOM_LIVE_KEY;
    if (dummyEntry.runtimePreset) return dummyEntry.runtimePreset;
    const key = `dummy${dummyEntry.index + 1}Preset`;
    return d[key] || DUMMY_CUSTOM_LIVE_KEY;
  }

  function getDummyLoadout(dummyEntry) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const pname = getDummyPresetName(dummyEntry);
    if (!pname || pname === DUMMY_CUSTOM_LIVE_KEY) return null;
    return (d.dummyLoadouts && d.dummyLoadouts[pname]) || null;
  }

  function pickRandomDummyPresetName(dummyEntry) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const slotKey = dummyEntry && dummyEntry.index != null ? `dummy${dummyEntry.index + 1}Preset` : null;
    const cfgPreset = slotKey ? d[slotKey] : null;
    if (cfgPreset === DUMMY_CUSTOM_LIVE_KEY) return DUMMY_CUSTOM_LIVE_KEY;
    const keys = Object.keys((d && d.dummyLoadouts) || {});
    if (!keys.length) return DUMMY_CUSTOM_LIVE_KEY;
    return keys[Math.floor(Math.random() * keys.length)];
  }

  function getDummyMaxStats(dummyEntry) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const lo = getDummyLoadout(dummyEntry);
    return {
      maxHp: Math.max(10, (lo && Number.isFinite(lo.maxHp)) ? lo.maxHp : (d.dummyMaxHp ?? 100)),
      maxStamina: Math.max(10, (lo && Number.isFinite(lo.maxStamina)) ? lo.maxStamina : (d.dummyMaxStamina ?? 100))
    };
  }

  function getDummyBaseArmorLevel(hitZone, dummyEntry) {
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const lo = getDummyLoadout(dummyEntry);
    if (lo) {
      if (hitZone === 'head') return THREE.MathUtils.clamp(Math.round(lo.armorHead ?? 0), 0, 3);
      if (hitZone === 'neck') return THREE.MathUtils.clamp(Math.round(lo.armorNeck ?? 0), 0, 3);
      if (hitZone === 'upperBody') return THREE.MathUtils.clamp(Math.round(lo.armorUpperBody ?? 0), 0, 3);
      if (hitZone === 'lowerBody') return THREE.MathUtils.clamp(Math.round(lo.armorLowerBody ?? 0), 0, 3);
      if (hitZone === 'upperLimb') return THREE.MathUtils.clamp(Math.round(lo.armorUpperLimb ?? 0), 0, 3);
      if (hitZone === 'lowerLimb') return THREE.MathUtils.clamp(Math.round(lo.armorLowerLimb ?? 0), 0, 3);
      return 0;
    }
    if (hitZone === 'head') return THREE.MathUtils.clamp(Math.round(d.dummyArmorHead ?? 0), 0, 3);
    if (hitZone === 'neck') return THREE.MathUtils.clamp(Math.round(d.dummyArmorNeck ?? 0), 0, 3);
    if (hitZone === 'upperBody') return THREE.MathUtils.clamp(Math.round(d.dummyArmorUpperBody ?? 1), 0, 3);
    if (hitZone === 'lowerBody') return THREE.MathUtils.clamp(Math.round(d.dummyArmorLowerBody ?? 0), 0, 3);
    if (hitZone === 'upperLimb') return THREE.MathUtils.clamp(Math.round(d.dummyArmorUpperLimb ?? 0), 0, 3);
    if (hitZone === 'lowerLimb') return THREE.MathUtils.clamp(Math.round(d.dummyArmorLowerLimb ?? 0), 0, 3);
    return 0;
  }

  function getDummyZoneMaxArmorDurability(hitZone, armorLv) {
    if (armorLv <= 0) return 0;
    const d = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const baseDur = armorLv === 1
      ? Math.max(10, d.dummyArmor1Durability ?? 75)
      : (armorLv === 2 ? Math.max(10, d.dummyArmor2Durability ?? 125) : Math.max(10, d.dummyArmor3Durability ?? 260));
    const zoneMult = DUMMY_ZONE_ARMOR_DUR_MULT[hitZone] ?? 1.0;
    return baseDur * zoneMult;
  }

  // ==== SECTION: 假人分块护甲、肢体与核心生命 ====
  const dummyBlocks = Object.fromEntries(DUMMY_HITBOX_SPECS.map(spec => [spec.id, spec]));
  const dummyBlockRules = {
    head:   { label: '头', hp: 'dummyHeadHp', transfer: 'dummyVitalTransfer', lethal: true },
    neck:   { label: '颈', hp: 'dummyNeckHp', transfer: 'dummyVitalTransfer', lethal: true },
    torso:  { label: '上躯干', trunk: true, hp: 'dummyTorsoHp', transfer: 'dummyBodyTransfer' },
    pelvis: { label: '下躯干', trunk: true, hp: 'dummyPelvisHp', transfer: 'dummyBodyTransfer' }
  };
  for (const side of ['L', 'R']) {
    const prefix = side === 'L' ? '左' : '右';
    for (const [key, label, hp, next] of [
      ['upperArm', '大臂', 'Arm', 'lowerArm'], ['lowerArm', '小臂', 'Arm', 'hand'], ['hand', '手', 'Hand'],
      ['upperLeg', '大腿', 'Leg', 'lowerLeg'], ['lowerLeg', '小腿', 'Leg', 'foot'], ['foot', '脚', 'Foot']
    ]) {
      dummyBlockRules[key + side] = {
        label: prefix + label, hp: 'dummy' + hp + 'Hp', next: next && next + side,
        transfer: hp === 'Arm' || hp === 'Hand' ? 'dummyArmTransfer' : 'dummyLegTransfer'
      };
    }
  }

  function initDummyArmorDurability(d) {
    for (const { id, zone } of DUMMY_HITBOX_SPECS) {
      const max = getDummyZoneMaxArmorDurability(zone, getDummyBaseArmorLevel(zone, d));
      d.armorMaxDurability[id] = d.armorDurability[id] = max;
    }
  }

  function getDummyArmorLevel(id, d) {
    if (d.destroyed.has(id) || (CONFIG.dummy.dummyArmorDurabilityEnabled && d.armorDurability[id] <= 0)) return 0;
    return getDummyBaseArmorLevel(dummyBlocks[id].zone, d);
  }

  function resetDummyBlocks(d) {
    releaseDummyBrace(d);
    clearDummyBreaks(d);
    d.removed = new Set();
    d.fragments = [];
    d.splits = [];
    d.destroyed = new Set();
    d.stagger = 0;
    d.lean = 0;
    d.armBias = 0;
    d.stance = 'stand';
    d.balance = null;
    d.restX = d.homeX;
    d.restZ = d.homeZ;
    d.hitOffset = new THREE.Vector3();
    d.push = new THREE.Vector3();
    d.pool = new THREE.Vector3();
    clearDummyPool(d);
    d.rise = null;
    d.hitAge = Infinity;
    d.fall = null;
    d.attachedMass = d.totalMass;
    for (const joint of d.joints) {
      if (joint.cut) cannonWorld.addConstraint(joint.constraint);
      joint.cut = false;
    }
    for (const item of d.xbotBoneOrder || []) item.bone.position.copy(item.restPosition);
    if (d.skins) updateDummySkinCuts(d);
    d.bleeds = 0;
    d.blockHp = {};
    for (const [id, rule] of Object.entries(dummyBlockRules)) {
      if (rule.hp) d.blockHp[id] = CONFIG.dummy[rule.hp];
    }
    if (d.barEl) d.barEl.detail.textContent = '';
    for (const hb of d.hitboxes) {
      hb.flash = 0;
      hb.mesh.layers.enable(0);
      hb.mesh.visible = true;
    }
  }

  // ==== SECTION: 断开近端关节与 Xbot 蒙皮分离 ====
  // 按各顶点权重最大的骨骼分组，去掉跨断面的三角形及跨组权重。原始几何体由三个假人共享。
  function updateDummySkinCuts(d) {
    if (!d.skins) return;
    d.skinDirty = d.destroyed.size > 0 && !CONFIG.dummy.dummyUseGlbModel;
    if (d.skinDirty) return;
    const roots = new Set(d.xbotBoneOrder.filter(item => d.parts[item.partName].joint?.cut).map(item => item.bone));
    const hidden = new Set();
    for (const hb of d.hitboxes) {
      if (!hb.boneA) continue;
      if (d.removed.has(hb.spec.id)) {
        if (hb.spec.id === 'neck') hidden.add(hb.boneA);
        else hb.boneA.traverse(bone => hidden.add(bone));
      }
      if (hb.part.split) hidden.add(hb.boneA);
    }
    for (const { mesh, original } of d.skins) {
      if (mesh.geometry !== original) mesh.geometry.dispose();
      mesh.geometry = original;
      if (!roots.size && !hidden.size) continue;
      const groups = mesh.skeleton.bones.map(bone => {
        while (bone && !roots.has(bone)) bone = bone.parent;
        return bone;
      });
      const geo = original.clone();
      const indices = geo.attributes.skinIndex.array;
      const weights = geo.attributes.skinWeight.array;
      const owner = [];
      for (let i = 0; i < weights.length; i += 4) {
        let best = i;
        for (let k = i + 1; k < i + 4; k++) if (weights[k] > weights[best]) best = k;
        const group = groups[indices[best]];
        owner.push(hidden.has(mesh.skeleton.bones[indices[best]]) ? false : group);
        let sum = 0;
        for (let k = i; k < i + 4; k++) {
          if (groups[indices[k]] !== group) weights[k] = 0;
          sum += weights[k];
        }
        if (sum > 0) for (let k = i; k < i + 4; k++) weights[k] /= sum;
      }
      const faces = geo.index.array;
      let count = 0;
      for (let i = 0; i < faces.length; i += 3) {
        const a = faces[i], b = faces[i+1], c = faces[i+2];
        if (owner[a] === false || owner[a] !== owner[b] || owner[a] !== owner[c]) continue;
        faces[count++] = a;
        faces[count++] = b;
        faces[count++] = c;
      }
      geo.setDrawRange(0, count);
      mesh.geometry = geo;
    }
  }

  // ==== SECTION: 假人外壳碎裂和中段断开 ====
  const shardGeometry = new THREE.DodecahedronGeometry(1);
  const splitGeometry = new THREE.CylinderGeometry(0.93, 1, 1, 12);
  const splitGlbMat = new THREE.MeshStandardMaterial({ color: 0xec958c, roughness: 0.65 });

  // 独立材质保留破甲前的颜色，避免碎片随假人表面一起退回无甲色。
  const armorShardMaterials = DUMMY_ARMOR_TABLE.map(({ color, trim, emissive }) =>
    [color, trim].map(tint => new THREE.MeshStandardMaterial({
      color: tint, emissive, metalness: 0.55, roughness: 0.32, flatShading: true
    }))
  );
  const plateShardGeometry = new THREE.IcosahedronGeometry(1);

  function scatterDummyShell(d, id, count, radius, origin = null, armorLv = 0) {
    const hb = d.hitboxes.find(h => h.spec.id === id);
    const scale = hb.part.group.scale.x;
    const source = hb.part.body;
    const shell = CONFIG.dummy.dummyUseGlbModel && d.xbotRoot ? splitGlbMat : hb.material;
    const center = origin ?? hb.mesh.position;
    const outward = new THREE.Vector3().subVectors(center, hb.mesh.position).normalize();
    const thickness = armorLv ? 0.18 : 0.52;
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3().randomDirection();
      if (armorLv) dir.addScaledVector(outward, 0.85).normalize();
      const material = armorLv ? armorShardMaterials[armorLv][i % 2] : (i % 3 ? shell : dummyJointDarkMat);
      const mesh = new THREE.Mesh(armorLv ? plateShardGeometry : shardGeometry, material);
      mesh.position.copy(center).addScaledVector(dir, radius * scale * 0.5);
      const size = radius * scale * (0.22 + Math.random() * 0.28);
      mesh.scale.set(size, size * thickness, size * 0.78);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, i);
      mesh.castShadow = true;
      const velocity = dir.multiplyScalar(0.7 + Math.random() * 1.9).addScaledVector(source.velocity, 0.55);
      velocity.y += 0.85;
      world.scene.add(mesh);
      d.fragments.push({ mesh, velocity, size, thickness, life: 0.85 + Math.random() * 0.55 });
    }
  }

  function updateDummyBreaks(d, dt) {
    for (let i = d.fragments.length - 1; i >= 0; i--) {
      const f = d.fragments[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.removeFromParent();
        d.fragments.splice(i, 1);
        continue;
      }
      const { mesh, velocity, size } = f;
      velocity.y -= 9.82 * dt;
      mesh.position.addScaledVector(velocity, dt);
      if (mesh.position.y < size) {
        mesh.position.y = size;
        velocity.multiplyScalar(0.56);
        velocity.y *= -0.4;
      }
      mesh.rotation.x += velocity.length() * dt * 5;
      mesh.rotation.z += velocity.x * dt * 7;
      if (f.life < 0.2) mesh.scale.set(1, f.thickness, 0.78).multiplyScalar(size * f.life * 5);
    }
  }

  function replaceDummyShape(body, shape, mass) {
    body.removeShape(body.shapes[0]);
    body.mass = mass;
    body.addShape(shape);
    body.aabbNeedsUpdate = true;
    body.updateInertiaWorld(true);
  }

  function splitDummySegment(d, id) {
    const part = d.parts[id], b = part.body, joint = part.joint;
    const next = d.parts[dummyBlockRules[id].next].joint;
    const scale = part.group.scale.x;
    const [x, half, z] = part.baseHalfExtents;
    const radius = x * 0.94;
    const length = 0.8 * half;
    const shift = 0.6 * half * scale;
    const offset = b.quaternion.vmult(new CANNON.Vec3(0, shift, 0));
    const shape = () => new CANNON.Box(new CANNON.Vec3(x * scale, length * scale / 2, z * scale));
    const mass = b.mass;
    // 近端保留原关节位置，远端重心移向肘、膝或腕踝，保留下一节的世界枢轴。
    const body = new CANNON.Body({
      mass: mass * 0.4, shape: shape(), position: b.position.vadd(offset),
      quaternion: b.quaternion, velocity: b.velocity, angularVelocity: b.angularVelocity,
      collisionFilterGroup: 2, collisionFilterMask: 3, angularDamping: 0.88
    });
    const constraint = new CANNON.PointToPointConstraint(joint.parentBody, joint.constraint.pivotA,
      body, new CANNON.Vec3(0, length * scale / 2, 0), 1e4);
    constraint.collideConnected = false;
    cannonWorld.addBody(body);
    cannonWorld.addConstraint(constraint);
    const original = b.shapes[0];
    b.position.vsub(offset, b.position);
    replaceDummyShape(b, shape(), mass * 0.4);
    next.constraint.pivotA.y += shift;
    joint.constraint.pivotB.y += shift; // Xbot 的断开骨骼仍以原段起点定位
    const near = new THREE.Mesh(splitGeometry, part.shellMat);
    const far = new THREE.Mesh(splitGeometry, part.shellMat);
    near.scale.set(radius, length, radius).multiplyScalar(scale);
    far.scale.set(radius, length, radius);
    near.castShadow = far.castShadow = true;
    world.scene.add(near);
    part.group.add(far);
    const hb = d.hitboxes.find(h => h.spec.id === id);
    near.userData = { ...hb.mesh.userData, cannonBody: body, surface: 'flesh' };
    world.collidables.push(near);
    hb.mesh.scale.y *= 0.4;
    const cut = { near, far, body, constraint, part, original, mass, next, shift, hb };
    part.split = cut;
    d.splits.push(cut);
  }

  function clearDummyBreaks(d) {
    for (const f of d.fragments || []) f.mesh.removeFromParent();
    for (const cut of d.splits || []) {
      cannonWorld.removeConstraint(cut.constraint);
      cannonWorld.removeBody(cut.body);
      const index = world.collidables.indexOf(cut.near);
      if (index >= 0) world.collidables.splice(index, 1);
      cut.near.removeFromParent();
      cut.far.removeFromParent();
      replaceDummyShape(cut.part.body, cut.original, cut.mass);
      cut.next.constraint.pivotA.y -= cut.shift;
      cut.part.joint.constraint.pivotB.y -= cut.shift;
      cut.hb.mesh.scale.y = cut.hb.spec.sy * cut.part.group.scale.x;
      cut.part.split = null;
    }
    for (const p of d.partList) {
      if (p.shattered) {
        cannonWorld.addBody(p.body);
        p.shattered = false;
      }
      for (const m of [...p.hitMeshes, ...p.decorMeshes]) m.userData.removed = false;
    }
    d.fragments = [];
    d.splits = [];
  }

  function removeDummyBlock(d, id) {
    const hb = d.hitboxes.find(h => h.spec.id === id);
    d.removed.add(id);
    hb.mesh.layers.disable(0);
    hb.mesh.visible = false;
    if (id === 'neck') {
      for (const mesh of d.parts.torso.hitMeshes) {
        if (mesh.material === d.parts.torso.neckMat) mesh.userData.removed = true;
      }
      d.parts.head.decorMeshes.find(m => m.userData.neckJoint).userData.removed = true;
    } else {
      hb.part.shattered = true;
      cannonWorld.removeBody(hb.part.body);
    }
  }

  function breakDummyVital(d, id, overkill) {
    d.hp = 0;
    if (id === 'head') {
      // 死亡与碎裂分开判定，只在头部 HP 首次归零时抽取一次。
      const cfg = CONFIG.dummy;
      const chance = THREE.MathUtils.clamp(
        (overkill - cfg.dummyHeadOverkillThreshold) / Math.max(1, cfg.dummyHeadOverkillRange), 0, 1
      );
      if (Math.random() >= chance) return;
    }
    const head = d.parts.head;
    cannonWorld.removeConstraint(head.joint.constraint);
    head.joint.cut = true;
    d.destroyed.add(id);
    d.destroyed.add('head');
    scatterDummyShell(d, id, id === 'head' ? 21 : 9, id === 'head' ? 0.1 : 0.052);
    removeDummyBlock(d, id);
    refreshDummyBreaks(d);
  }

  function refreshDummyBreaks(d) {
    updateDummySkinCuts(d);
    const glb = !!(CONFIG.dummy.dummyUseGlbModel && d.xbotRoot);
    for (const p of d.partList) setDummyPartVisible(p, p.group.visible, glb);
    syncDummyHitboxes(d, glb);
  }

  function destroyDummyChain(d, id) {
    const joint = d.parts[id].joint;
    cannonWorld.removeConstraint(joint.constraint);
    joint.cut = true;
    d.bleeds++;
    for (let key = id; key && !d.destroyed.has(key); key = dummyBlockRules[key].next) {
      d.destroyed.add(key);
      d.blockHp[key] = 0;
      const mass = d.parts[key].body.mass;
      d.attachedMass -= mass;
      if (dummyBlocks[key].zone === 'upperLimb') d.armBias += (key.endsWith('L') ? -1 : 1) * mass * 0.01;
      d.parts[key].intErr.set(0, 0, 0);
    }
    const sign = id.endsWith('L') ? -1 : 1;
    const leg = dummyBlocks[id].zone === 'lowerLimb';
    d.lean += sign * (leg ? 0.32 : 0.1);
    if (dummyBlockRules[id].next) {
      scatterDummyShell(d, id, leg ? 18 : 14, leg ? 0.078 : 0.062, d.parts[id].body.position);
      splitDummySegment(d, id);
    } else {
      scatterDummyShell(d, id, 12, 0.058);
      removeDummyBlock(d, id);
    }
    if (leg) {
      releaseDummyBrace(d);
      setDummyStance(d);
      if (d.state === 'recovering') captureRiseStance(d);
    } else if (d.rise) {
      updateRiseSupports(d);
    }
    refreshDummyBreaks(d);
  }

  // ==== SECTION: 站姿失能时短暂绷紧膝髋，绕脚踝倾倒 ====
  function releaseDummyBrace(d) {
    if (!d.brace) return;
    for (const joint of d.brace.joints) cannonWorld.removeConstraint(joint);
    d.brace = null;
  }

  // 只限制相邻刚体的相对弯曲，不限制整个人的平移、倾斜或绕长轴转动。
  function addDummyBraceJoint(part, brace, torque) {
    const a = part.parentPart.body, b = part.body;
    const joint = new CANNON.Constraint(a, b, { collideConnected: false });
    const pitch = new CANNON.RotationalEquation(a, b);
    const roll = new CANNON.RotationalEquation(a, b);
    // 刚度决定可弯曲程度，力矩上限限制大冲击时的抵抗能力。
    const stiffness = 1500 * brace.initial ** 3;
    pitch.setSpookParams(stiffness, 3, DUMMY_STEP);
    roll.setSpookParams(stiffness, 3, DUMMY_STEP);
    joint.equations.push(pitch, roll);
    joint.update = () => {
      a.vectorToWorldFrame(CANNON.Vec3.UNIT_Y, pitch.axisA);
      roll.axisA.copy(pitch.axisA);
      b.vectorToWorldFrame(CANNON.Vec3.UNIT_Z, pitch.axisB);
      b.vectorToWorldFrame(CANNON.Vec3.UNIT_X, roll.axisB);
      const limit = torque * brace.strength * DUMMY_STEP;
      pitch.maxForce = roll.maxForce = limit;
      pitch.minForce = roll.minForce = -limit;
    };
    cannonWorld.addConstraint(joint);
    brace.joints.push(joint);
  }

  function startDummyBrace(d, stun, dir) {
    const cfg = CONFIG.dummy;
    if (d.stance !== 'stand' || d.brace || !cfg.dummyBraceMs || !cfg.dummyBraceStrength ||
        !(stun ? cfg.dummyBraceOnStun : cfg.dummyBraceOnDeath) ||
        Math.random() >= cfg[d.fall.profile.prefix + 'BraceChance']) return;
    const scale = d.parts.pelvis.group.scale.x;
    if (d.parts.pelvis.body.position.y < 0.8 * scale) return;
    const mode = cfg.dummyBraceDirection;
    const incoming = Math.abs(dir?.z ?? 0) > 0.05 ? dir.z : d.parts.torso.body.velocity.z;
    const sign = mode === 'forward' ? 1 : mode === 'backward' ? -1 :
      mode === 'random' ? (Math.random() < 0.5 ? -1 : 1) : (incoming > 0.05 ? 1 : -1);
    const brace = d.brace = {
      sign, mode, joints: [], elapsed: 0, duration: Math.min(cfg.dummyBraceMs / 1000, stun ? d.stunTimer : Infinity),
      strength: cfg.dummyBraceStrength, initial: cfg.dummyBraceStrength
    };
    for (const side of ['L', 'R']) {
      addDummyBraceJoint(d.parts['lowerLeg' + side], brace, 160 * scale);
      addDummyBraceJoint(d.parts['upperLeg' + side], brace, 200 * scale);
    }
    addDummyBraceJoint(d.parts.torso, brace, 150 * scale);

    // 给足倾倒方向的初始动量，脚底几乎不受附加冲量。已有同向动量足够时不再加速。
    if (cfg.dummyBraceSpeed > 0) {
      const impulse = new CANNON.Vec3();
      for (const p of d.partList) {
        if (d.destroyed.has(p.name)) continue;
        const b = p.body;
        const speed = cfg.dummyBraceSpeed * p.baseHomeOffset.y / 1.25;
        const delta = Math.max(0, speed - sign * b.velocity.z);
        impulse.set(0, 0, sign * delta * b.mass);
        b.applyImpulse(impulse);
      }
    }
  }

  function updateDummyBrace(d, dt) {
    const brace = d.brace;
    brace.elapsed += dt;
    if (brace.elapsed >= brace.duration) {
      releaseDummyBrace(d);
      return;
    }
    const remaining = Math.min(1, (brace.duration - brace.elapsed) / Math.min(0.18, brace.duration));
    brace.strength = brace.initial * remaining * remaining * (3 - 2 * remaining);
  }

  // ==== SECTION: 击晕和三类击杀的附加速度与卸力 ====
  const dummyFallProfiles = {
    head:   { label: '头颈击杀', prefix: 'dummyHead', boost: 'dummyHeadKillBoost', fold: 0.35, buckle: 0.55 },
    bleed:  { label: '流血击杀', prefix: 'dummyBleed', boost: 'dummyBleedBoost', fold: 1.1, buckle: 0.85 },
    normal: { label: '普通击杀', prefix: 'dummyDeath', boost: 'dummyDeathBoost', fold: 1, buckle: 1 },
    stun:   { label: '击晕', prefix: 'dummyStun', boost: 'dummyStunBoost', fold: 1, buckle: 1 }
  };

  const releaseChannels = {
    Release: '肢体关节', Position: '相对位置回正', Damping: '相对平动阻尼', Gravity: '重力补偿', Upright: '骨盆相对躯干回正'
  };

  function applyDummyFallBoost(d, dir, speed) {
    if (!(speed > 0)) return;
    const direction = new THREE.Vector3();
    if (dir) direction.copy(dir);
    else {
      // 流血没有本次入射方向，延续已有水平运动，避免把竖直下坠转为额外冲击。
      const v = d.parts.torso.body.velocity;
      direction.set(v.x, 0, v.z);
      if (direction.lengthSq() < 0.0025) direction.set(0, 0, -1);
    }
    if (d.brace && d.brace.mode !== 'auto') direction.set(0, 0, d.brace.sign);
    direction.normalize();
    const impulse = new CANNON.Vec3();
    for (const p of d.partList) {
      if (d.destroyed.has(p.name)) continue;
      const amount = speed * p.body.mass * (0.55 + 0.5 * p.baseHomeOffset.y);
      impulse.set(direction.x * amount, direction.y * amount, direction.z * amount);
      p.body.applyImpulse(impulse);
    }
  }

  function beginDummyFall(d, cause, dir, side = 0) {
    d.rise = null;
    clearDummyPool(d);
    const cfg = CONFIG.dummy;
    const profile = dummyFallProfiles[cause];
    const stun = cause === 'stun';
    const entering = !d.fall;
    // 每项独立记录进入失能时的剩余控制力。晕中死亡时，已经关闭的项不能重新启动。
    const channels = {};
    let duration = 0;
    for (const key of Object.keys(releaseChannels)) {
      const ms = cfg[profile.prefix + key + 'Ms'];
      const initial = d.balance?.phase === 'fallen' ? 0 : (d.fall?.channels[key].gain ?? d.pidGainScale);
      const seconds = initial > 0 ? Math.min(Math.max(0, ms) / 1000, stun ? d.stunTimer * 0.8 : Infinity) : 0;
      channels[key] = { initial, seconds, gain: seconds > 0 ? initial : 0 };
      duration = Math.max(duration, seconds);
    }
    const v = d.parts.torso.body.velocity;
    const forward = dir?.z ?? (v.z > 0.05 ? 1 : -1);
    const lateral = side ? side * 0.9 : (dir?.x ?? 0);
    // 二次失能从当前控制强度继续衰减，已倒地时不会重新启动防守或屈膝。
    const start = channels.Release.initial;
    d.pidGainScale = channels.Release.gain;
    d.hitAge = Infinity;
    for (const p of d.partList) p.intErr.set(0, 0, 0);
    d.fall = {
      cause, profile, start, forward, lateral, elapsed: 0, duration, channels
    };
    // 直倒先补足最低初速度，再单独叠加状态切换的速度，晕中追加命中不重复触发。
    if (entering && d.balance?.phase !== 'fallen') startDummyBrace(d, stun, dir);
    applyDummyFallBoost(d, dir, cfg[profile.boost]);
    d.fall.straight = !!d.brace;
  }

  function killDummy(d, blockId, dir = null) {
    const cause = blockId === 'head' || blockId === 'neck' ? 'head'
      : blockId === 'bleed' ? 'bleed' : 'normal';
    const side = blockId.endsWith('L') ? -1 : blockId.endsWith('R') ? 1 : 0;
    beginDummyFall(d, cause, dir, side);
    d.hp = 0;
    d.state = 'dead';
    const braceRemaining = d.brace ? d.brace.duration - d.brace.elapsed : 0;
    d.deadTimer = 2 + Math.max(d.fall.duration, braceRemaining);
  }

  function updateDummyFall(d, dt) {
    const f = d.fall;
    f.elapsed += dt;
    for (const channel of Object.values(f.channels)) {
      if (!channel.gain) continue;
      const progress = Math.min(1, f.elapsed / channel.seconds);
      channel.gain = channel.initial * (1 - progress * progress * (3 - 2 * progress));
    }
    const { profile, start } = f;
    d.pidGainScale = f.channels.Release.gain;
    // 屈膝与折髋是独立的短暂物理动作。
    const phase = f.elapsed / 0.32;
    if (!f.straight && phase > 0 && phase < 1 && start > 0) {
      const pulse = start * Math.sin(Math.PI * phase) ** 2;
      if (d.stance === 'stand' || d.stance === 'lean') {
        for (const side of ['L', 'R']) {
          const thigh = d.parts['upperLeg' + side], shin = d.parts['lowerLeg' + side];
          if (thigh.joint.cut || shin.joint.cut) continue;
          const torque = 64 * pulse * profile.buckle * shin.body.inertia.x;
          thigh.body.torque.x -= torque;
          shin.body.torque.x += torque;
        }
      }
      const fold = 115 * pulse * profile.fold * d.parts.torso.group.scale.x;
      for (const p of [d.parts.torso, d.parts.pelvis]) {
        const amount = p === d.parts.torso ? fold : -fold;
        p.body.force.z += amount * f.forward;
        p.body.force.x += amount * f.lateral;
      }
    }
  }

  function damageDummyBlock(d, id, damage, result) {
    const rule = dummyBlockRules[id];
    const cfg = CONFIG.dummy;
    const before = d.blockHp[id];
    d.blockHp[id] = Math.max(0, before - damage);
    const broken = before > 0 && d.blockHp[id] === 0;
    // 躯干破坏后仍可正常受击和传导，首次越过阈值只新增一处流血。
    if (rule.trunk) {
      d.hp = Math.max(0, d.hp - damage * cfg[rule.transfer]);
      if (broken) d.bleeds++;
    } else if (!broken) {
      d.hp = Math.max(0, d.hp - damage * cfg[rule.transfer]);
    } else if (rule.lethal) {
      breakDummyVital(d, id, damage - before);
    } else {
      destroyDummyChain(d, id);
    }
    if (d.blockHp[id] === 0) {
      const label = id === 'head' && !d.removed.has(id) ? '致死'
        : rule.trunk || id === 'neck' ? '破坏' : rule.next ? '断肢' : '碎裂';
      result = result ? result + ' · ' + label : label;
    }
    if (d.barEl) {
      d.barEl.detail.textContent = [rule.label, result, d.bleeds ? '流血×' + d.bleeds : ''].filter(Boolean).join(' · ');
      d.barEl.local.style.width = (100 * d.blockHp[id] / cfg[rule.hp]) + '%';
    }
  }

  function buildDummyPartVisuals(name, shellMat, neckMat) {
    const group = new THREE.Group();
    const hitMeshes = [];
    const decorMeshes = [];

    const addHit = (geo, mat, px = 0, py = 0, pz = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      hitMeshes.push(m);
      return m;
    };
    const addDecor = (geo, mat, px = 0, py = 0, pz = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
      decorMeshes.push(m);
      return m;
    };

    if (name === 'head') {
      addHit(new THREE.CapsuleGeometry(0.09, 0.055, 8, 16), shellMat, 0, 0.005, 0, 0.96, 1.0, 1.05);
      addHit(new THREE.BoxGeometry(0.154, 0.038, 0.036), dummyVisorMat, 0, 0.018, 0.082);
      addDecor(new THREE.BoxGeometry(0.052, 0.012, 0.008), dummyAccentRedMat, 0, 0.018, 0.101);
      addDecor(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 10), dummyJointDarkMat, -0.09, 0.005, 0, 1, 1, 1, 0, 0, Math.PI / 2);
      addDecor(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 10), dummyJointDarkMat,  0.09, 0.005, 0, 1, 1, 1, 0, 0, Math.PI / 2);
      addDecor(new THREE.SphereGeometry(0.042, 10, 8), dummyJointDarkMat, 0, -0.105, -0.005).userData.neckJoint = true;
    } else if (name === 'torso') {
      addHit(new THREE.CylinderGeometry(0.168, 0.136, 0.25, 16), shellMat, 0, 0.08, 0, 1.0, 1.0, 0.62);
      addHit(new THREE.CylinderGeometry(0.135, 0.126, 0.18, 14), shellMat, 0, -0.125, 0, 1.0, 1.0, 0.62);
      addHit(new THREE.BoxGeometry(0.16, 0.19, 0.016), dummyJointDarkMat, 0, 0.08, 0.101);
      addDecor(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 14), dummyAccentAmberMat, 0, 0.09, 0.108, 1, 1, 1, Math.PI / 2, 0, 0);
      addDecor(new THREE.SphereGeometry(0.048, 10, 8), dummyJointDarkMat, -0.19, 0.155, 0);
      addDecor(new THREE.SphereGeometry(0.048, 10, 8), dummyJointDarkMat,  0.19, 0.155, 0);
      // 独立脖子网格（使用独立 neckMat，支持换护甲颜色与受击闪烁）
      addHit(new THREE.CylinderGeometry(0.05, 0.056, 0.085, 12), neckMat || shellMat, 0, 0.22, 0);
    } else if (name === 'pelvis') {
      addHit(new THREE.CylinderGeometry(0.132, 0.112, 0.17, 14), shellMat, 0, 0, 0, 1.0, 1.0, 0.66);
      addDecor(new THREE.SphereGeometry(0.056, 10, 8), dummyJointDarkMat, 0, 0.09, 0);
      addDecor(new THREE.SphereGeometry(0.048, 10, 8), dummyJointDarkMat, -0.10, -0.068, 0);
      addDecor(new THREE.SphereGeometry(0.048, 10, 8), dummyJointDarkMat,  0.10, -0.068, 0);
    } else if (name === 'upperArmL' || name === 'upperArmR') {
      addHit(new THREE.CapsuleGeometry(0.045, 0.18, 6, 12), shellMat, 0, 0, 0);
      addDecor(new THREE.SphereGeometry(0.04, 10, 8), dummyJointDarkMat, 0, -0.135, 0);
    } else if (name === 'lowerArmL' || name === 'lowerArmR') {
      addHit(new THREE.CapsuleGeometry(0.038, 0.165, 6, 12), shellMat, 0, -0.008, 0);
    } else if (name.startsWith('hand')) {
      addHit(new THREE.SphereGeometry(0.046, 10, 8), shellMat, 0, 0, 0, 0.92, 1.12, 0.92);
    } else if (name === 'upperLegL' || name === 'upperLegR') {
      addHit(new THREE.CapsuleGeometry(0.064, 0.29, 6, 14), shellMat, 0, 0, 0);
      addDecor(new THREE.SphereGeometry(0.052, 10, 8), dummyJointDarkMat, 0, -0.21, 0);
    } else if (name === 'lowerLegL' || name === 'lowerLegR') {
      addHit(new THREE.CapsuleGeometry(0.051, 0.26, 6, 14), shellMat, 0, -0.005, 0);
    } else if (name.startsWith('foot')) {
      addHit(new THREE.BoxGeometry(0.088, 0.086, 0.156), shellMat, 0, 0, 0);
    }

    return { group, hitMeshes, decorMeshes };
  }

  function createDummyPart(dummyEntry, spec) {
    const { name, zone, pos, halfExtents, radius, mass, targetQuat } = spec;
    const q0 = targetQuat ? targetQuat.clone() : new THREE.Quaternion();
    const shape = radius
      ? new CANNON.Sphere(radius)
      : new CANNON.Box(new CANNON.Vec3(halfExtents[0], halfExtents[1], halfExtents[2]));
    const body = new CANNON.Body({
      mass,
      shape,
      position: new CANNON.Vec3(pos[0], pos[1], pos[2]),
      quaternion: new CANNON.Quaternion(q0.x, q0.y, q0.z, q0.w),
      linearDamping: 0.07,
      angularDamping: 0.66,
      collisionFilterGroup: 2,
      collisionFilterMask: 3 // 1(地面) | 2(非相邻肢体自碰撞，相邻关节已设 collideConnected=false)
    });
    cannonWorld.addBody(body);

    const baseColor =
      zone === 'head' ? 0xd8c8b4 :
      name === 'torso' ? 0xb8afa2 :
      name === 'pelvis' ? 0x8f8a82 :
      zone === 'upperLimb' ? 0x9aa2ad : 0x88919e;

    const shellMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.52,
      metalness: 0.12
    });
    const neckMat = name === 'torso'
      ? new THREE.MeshStandardMaterial({ color: 0xcab8a3, roughness: 0.52, metalness: 0.12 })
      : null;

    const vis = buildDummyPartVisuals(name, shellMat, neckMat);
    vis.group.position.set(pos[0], pos[1], pos[2]);
    vis.group.quaternion.copy(q0);
    world.scene.add(vis.group);
    vis.group.updateMatrixWorld(true);

    const partObj = {
      name,
      zone,
      baseColor,
      baseHalfExtents: halfExtents ? halfExtents.slice() : null,
      baseRadius: radius || 0,
      body,
      group: vis.group,
      shellMat,
      neckMat,
      hitMeshes: vis.hitMeshes,
      decorMeshes: vis.decorMeshes,
      baseHomeOffset: new THREE.Vector3(pos[0] - dummyEntry.homeX, pos[1], pos[2] - dummyEntry.homeZ),
      homeOffset: new THREE.Vector3(pos[0] - dummyEntry.homeX, pos[1], pos[2] - dummyEntry.homeZ),
      targetQuat: q0,
      stanceOffset: new THREE.Vector3(),
      stanceQuat: q0.clone(),
      intErr: new THREE.Vector3(),
      flinchTimer: 0
    };

    return partObj;
  }

  function connectDummyJoint(entry, bodyA, bodyB, pivotA, pivotB, limits) {
    const c = new CANNON.PointToPointConstraint(
      bodyA,
      new CANNON.Vec3(pivotA[0], pivotA[1], pivotA[2]),
      bodyB,
      new CANNON.Vec3(pivotB[0], pivotB[1], pivotB[2]),
      1e4
    );
    c.collideConnected = false;
    cannonWorld.addConstraint(c);
    if (limits) {
      const joint = {
        constraint: c,
        basePivotA: pivotA.slice(),
        basePivotB: pivotB.slice(),
        parentBody: bodyA,
        childBody: bodyB,
        ...limits,
        cut: false
      };
      entry.joints.push(joint);
      const child = entry.partList.find(p => p.body === bodyB);
      child.joint = joint;
      child.parentPart = entry.partList.find(p => p.body === bodyA);
      joint.childName = child.name;
    }
  }

  function createDummy(homeX, homeZ) {
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const maxHp = dCfg.dummyMaxHp ?? 100;
    const maxStam = dCfg.dummyMaxStamina ?? 100;

    const entry = {
      index: dummies.length,
      runtimePreset: null,
      armorDurability: {},
      armorMaxDurability: {},
      homeX,
      homeZ,
      hp: maxHp,
      stamina: maxStam,
      state: 'alive', // 'alive' | 'knocked' | 'stunned' | 'recovering' | 'dead'
      pidGainScale: 1,
      recoverTimer: 0,
      stunTimer: 0,
      stunDuration: 0,
      stunChainCount: 0,
      stunHits: 0,
      deadTimer: 0,
      lastDamageTime: -999,
      firstHitTime: 0,
      hitCount: 0,
      parts: {},
      partList: [],
      joints: [],
      hitboxes: [],
      totalMass: 64.1,
      xbotRoot: null,
      xbotBoneOrder: null,
      xbotHipsOffsetY: 0,
      barEl: null
    };

    entry.runtimePreset = dCfg[`dummy${entry.index + 1}Preset`] || DUMMY_CUSTOM_LIVE_KEY;
    const initStats = getDummyMaxStats(entry);
    entry.hp = initStats.maxHp;
    entry.stamina = initStats.maxStamina;
    resetDummyBlocks(entry);
    initDummyArmorDurability(entry);

    // 双手一前一后稍稍分开的拳击防守站姿（左前手稍前探、右后手护下巴，左右自然错开不挤在一起）
    const qUpL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.85, 0.08, 0.10, 'XYZ'));
    const qLoL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.95, 0.05, 0.16, 'XYZ'));
    const qUpR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, -0.06, -0.14, 'XYZ'));
    const qLoR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-2.35, -0.05, -0.20, 'XYZ'));

    const calcArmPos = (shX, shY, shZ, qUp, qLo) => {
      const sh = new THREE.Vector3(shX, shY, shZ);
      const upCenter = sh.clone().sub(new THREE.Vector3(0, 0.135, 0).applyQuaternion(qUp));
      const elbow = upCenter.clone().add(new THREE.Vector3(0, -0.135, 0).applyQuaternion(qUp));
      const loCenter = elbow.clone().sub(new THREE.Vector3(0, 0.111, 0).applyQuaternion(qLo));
      const hand = elbow.clone().add(new THREE.Vector3(0, -0.26, 0.008).applyQuaternion(qLo));
      return { hand: hand.toArray(), up: [upCenter.x, upCenter.y, upCenter.z], lo: [loCenter.x, loCenter.y, loCenter.z] };
    };
    const armL = calcArmPos(homeX - 0.225, 1.405, homeZ, qUpL, qLoL);
    const armR = calcArmPos(homeX + 0.225, 1.405, homeZ, qUpR, qLoR);

    // 15 块刚体：靴底紧贴地面 y = 0.000，双手拳击防守姿势置胸前
    const specs = [
      { name: 'pelvis',    zone: 'lowerBody', pos: [homeX, 0.94, homeZ],         halfExtents: [0.135, 0.09, 0.088],  mass: 12 },
      { name: 'torso',     zone: 'upperBody', pos: [homeX, 1.25, homeZ],         halfExtents: [0.165, 0.21, 0.10],   mass: 18 },
      { name: 'head',      zone: 'head',      pos: [homeX, 1.59, homeZ],         radius: 0.11,                       mass: 4.5 },
      { name: 'upperArmL', zone: 'upperLimb', pos: armL.up,                      halfExtents: [0.048, 0.135, 0.048], mass: 2.5, targetQuat: qUpL },
      { name: 'lowerArmL', zone: 'upperLimb', pos: armL.lo,                      halfExtents: [0.042, 0.111, 0.042], mass: 1.3, targetQuat: qLoL },
      { name: 'upperArmR', zone: 'upperLimb', pos: armR.up,                      halfExtents: [0.048, 0.135, 0.048], mass: 2.5, targetQuat: qUpR },
      { name: 'lowerArmR', zone: 'upperLimb', pos: armR.lo,                      halfExtents: [0.042, 0.111, 0.042], mass: 1.3, targetQuat: qLoR },
      { name: 'upperLegL', zone: 'lowerLimb', pos: [homeX - 0.10,  0.66, homeZ], halfExtents: [0.066, 0.21,  0.066], mass: 6.5 },
      { name: 'lowerLegL', zone: 'lowerLimb', pos: [homeX - 0.10,  0.268, homeZ],halfExtents: [0.055, 0.182, 0.058], mass: 3.1 },
      { name: 'upperLegR', zone: 'lowerLimb', pos: [homeX + 0.10,  0.66, homeZ], halfExtents: [0.066, 0.21,  0.066], mass: 6.5 },
      { name: 'lowerLegR', zone: 'lowerLimb', pos: [homeX + 0.10,  0.268, homeZ],halfExtents: [0.055, 0.182, 0.058], mass: 3.1 }
    ];

    for (const side of ['L', 'R']) {
      const left = side === 'L';
      specs.push(
        { name: 'hand' + side, zone: 'upperLimb', pos: (left ? armL : armR).hand, radius: 0.046, mass: 0.5, targetQuat: left ? qLoL : qLoR },
        { name: 'foot' + side, zone: 'lowerLimb', pos: [homeX + (left ? -0.1 : 0.1), 0.043, homeZ + 0.024], halfExtents: [0.044, 0.043, 0.078], mass: 0.9 }
      );
    }
    let totalMass = 0;
    for (const s of specs) {
      const p = createDummyPart(entry, s);
      entry.parts[s.name] = p;
      entry.partList.push(p);
      totalMass += s.mass;
    }
    entry.attachedMass = entry.totalMass = totalMass;

    // 创建 16 个世界空间胶囊碰撞箱（含头、脖子、上半身、下半身、大小臂、手、大小腿、脚），持续精确跟随对应骨骼
    const showHb = !!(dCfg.dummyShowHitboxes);
    for (const hs of DUMMY_HITBOX_SPECS) {
      const part = entry.parts[hs.part];
      if (!part) continue;
      const geo = new THREE.CapsuleGeometry(hs.r, hs.len, 6, 12);
      const mesh = new THREE.Mesh(geo, showHb ? dummyHitboxDebugMat : dummyInvisibleHitMat);
      mesh.scale.set(hs.sx, hs.sy, hs.sz);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const lv = getDummyArmorLevel(hs.id, entry);
      mesh.userData = {
        isTarget: true,
        isDummy: true,
        isHead: hs.zone === 'head',
        surface: lv > 0 ? (hs.zone === 'head' ? 'targetHead' : 'target') : 'flesh',
        dummyEntry: entry,
        hitZone: hs.zone,
        blockId: hs.id,
        cannonBody: part.body,
        partName: hs.part,
        partRef: part
      };
      world.scene.add(mesh);
      world.collidables.push(mesh);
      entry.hitboxes.push({
        spec: hs,
        flash: 0,
        material: hs.id === 'neck' ? part.neckMat : part.shellMat,
        baseColor: hs.id === 'neck' ? 0xcab8a3 : part.baseColor,
        part,
        mesh,
        localPos: new THREE.Vector3(hs.localPos[0], hs.localPos[1], hs.localPos[2]),
        localQuat: new THREE.Quaternion().setFromEuler(new THREE.Euler(hs.localRot[0], hs.localRot[1], hs.localRot[2], 'XYZ')),
        boneA: null,
        boneB: null
      });
    }

    const P = entry.parts;
    for (const side of ['L', 'R']) {
      connectDummyJoint(entry, P['lowerArm' + side].body, P['hand' + side].body, [0, -0.111, 0], [0, 0.038, -0.008],
        { minX: -0.6, maxX: 0.6, minY: -0.45, maxY: 0.45, minZ: -0.3, maxZ: 0.3 });
      connectDummyJoint(entry, P['lowerLeg' + side].body, P['foot' + side].body, [0, -0.182, 0], [0, 0.043, -0.024],
        { minX: -0.55, maxX: 0.4, minY: -0.25, maxY: 0.25, minZ: -0.2, maxZ: 0.2 });
    }
    // 其余 10 组解剖学关节限位（+Z 朝向玩家，+X 为视角右侧）：
    connectDummyJoint(entry, P.pelvis.body,    P.torso.body,     [0, 0.095, 0],      [0, -0.215, 0], { minX: -0.35, maxX: 0.55, minY: -0.45, maxY: 0.45, minZ: -0.35, maxZ: 0.35 });
    connectDummyJoint(entry, P.torso.body,     P.head.body,      [0, 0.225, 0],      [0, -0.115, 0], { minX: -0.55, maxX: 0.55, minY: -0.75, maxY: 0.75, minZ: -0.40, maxZ: 0.40 });
    connectDummyJoint(entry, P.torso.body,     P.upperArmL.body, [-0.225, 0.155, 0], [0, 0.135, 0],  { minX: -1.85, maxX: 0.85, minY: -0.75, maxY: 0.75, minZ: -1.65, maxZ: 0.32 });
    connectDummyJoint(entry, P.upperArmL.body, P.lowerArmL.body, [0, -0.135, 0],     [0, 0.111, 0],  { minX: -2.45, maxX: 0.02, minY: -0.45, maxY: 0.45, minZ: -0.25, maxZ: 0.25 });
    connectDummyJoint(entry, P.torso.body,     P.upperArmR.body, [0.225, 0.155, 0],  [0, 0.135, 0],  { minX: -1.85, maxX: 0.85, minY: -0.75, maxY: 0.75, minZ: -0.32, maxZ: 1.65 });
    connectDummyJoint(entry, P.upperArmR.body, P.lowerArmR.body, [0, -0.135, 0],     [0, 0.111, 0],  { minX: -2.45, maxX: 0.02, minY: -0.45, maxY: 0.45, minZ: -0.25, maxZ: 0.25 });
    connectDummyJoint(entry, P.pelvis.body,    P.upperLegL.body, [-0.10, -0.07, 0],  [0, 0.21, 0],   { minX: -1.55, maxX: 0.55, minY: -0.45, maxY: 0.45, minZ: -0.85, maxZ: 0.10 });
    connectDummyJoint(entry, P.upperLegL.body, P.lowerLegL.body, [0, -0.21, 0],      [0, 0.182, 0],  { minX: -0.02, maxX: 2.05, minY: -0.18, maxY: 0.18, minZ: -0.12, maxZ: 0.12 });
    connectDummyJoint(entry, P.pelvis.body,    P.upperLegR.body, [0.10, -0.07, 0],   [0, 0.21, 0],   { minX: -1.55, maxX: 0.55, minY: -0.45, maxY: 0.45, minZ: -0.10, maxZ: 0.85 });
    connectDummyJoint(entry, P.upperLegR.body, P.lowerLegR.body, [0, -0.21, 0],      [0, 0.182, 0],  { minX: -0.02, maxX: 2.05, minY: -0.18, maxY: 0.18, minZ: -0.12, maxZ: 0.12 });

    // 核心、体力、分块护甲及最近命中块生命
    if (dummyBarsLayer) {
      const wrap = document.createElement('div');
      wrap.className = 'dummy-bar-wrap';
      wrap.innerHTML = `
        <div class="dummy-stun-badge">STUNNED</div>
        <div class="dummy-stun-bar"><div class="dummy-stun-fill"></div></div>
        <div class="dummy-track"><div class="dummy-trail hp"></div><div class="dummy-fill-hp"></div></div>
        <div class="dummy-track stamina"><div class="dummy-trail stam"></div><div class="dummy-fill-stam"></div></div>
        <div class="dummy-armor-dots">
          ${DUMMY_HITBOX_SPECS.map(({ id }) => `<span class="dummy-armor-dot" data-z="${id}"></span>`).join('')}
        </div>
        <div class="dummy-detail"></div>
        <div class="dummy-local"><div></div></div>`;
      dummyBarsLayer.appendChild(wrap);
      entry.barEl = {
        wrap,
        stunBadge: wrap.querySelector('.dummy-stun-badge'),
        stunBar: wrap.querySelector('.dummy-stun-bar'),
        stunFill: wrap.querySelector('.dummy-stun-fill'),
        hpTrail: wrap.querySelector('.dummy-trail.hp'),
        hpFill: wrap.querySelector('.dummy-fill-hp'),
        stamTrail: wrap.querySelector('.dummy-trail.stam'),
        stamFill: wrap.querySelector('.dummy-fill-stam'),
        detail: wrap.querySelector('.dummy-detail'),
        local: wrap.querySelector('.dummy-local div'),
        dots: Array.from(wrap.querySelectorAll('.dummy-armor-dot'))
      };
    }

    syncDummyHitboxes(entry, false);
    dummies.push(entry);
    return entry;
  }

  function setDummyPartVisible(p, visible, glbMode = false) {
    p.group.visible = visible && !p.shattered;
    for (const m of p.hitMeshes) m.visible = visible && !glbMode && !p.split && !m.userData.removed;
    for (const m of p.decorMeshes) m.visible = visible && !glbMode && !m.userData.removed;
    if (p.split) {
      p.split.near.visible = visible;
      p.split.near.material = p.split.far.material = glbMode ? splitGlbMat : p.shellMat;
    }
  }

  const _hbPosA = new THREE.Vector3();
  const _hbPosB = new THREE.Vector3();
  const _hbDir = new THREE.Vector3();
  const _hbUp = new THREE.Vector3(0, 1, 0);
  const _hbQ = new THREE.Quaternion();

  function syncDummyHitboxes(d, useGlb) {
    const s = THREE.MathUtils.clamp((CONFIG.dummy && CONFIG.dummy.dummyScale) ?? 1.0, 0.5, 2.0);
    if (useGlb && d.xbotBoneOrder) {
      for (const item of d.xbotBoneOrder) {
        const part = d.parts[item.partName];
        if (!part || !item.bone.parent) continue;
        const b = part.body;
        if (part.joint?.cut) {
          const pivot = part.joint.constraint.pivotB;
          _xbotPos.copy(pivot).applyQuaternion(b.quaternion).add(b.position);
          item.bone.parent.updateWorldMatrix(true, false);
          item.bone.position.copy(item.bone.parent.worldToLocal(_xbotPos));
        } else if (item.partName === 'pelvis') {
          _xbotPos.set(b.position.x, b.position.y + d.xbotHipsOffsetY * s, b.position.z);
          item.bone.parent.updateWorldMatrix(true, false);
          item.bone.parent.worldToLocal(_xbotPos);
          item.bone.position.copy(_xbotPos);
        }
        item.bone.parent.getWorldQuaternion(_xbotParentQ);
        _xbotBodyQ.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        _xbotTargetQ.copy(_xbotBodyQ).multiply(item.restWorldQuat);
        item.bone.quaternion.copy(_xbotParentQ.invert().multiply(_xbotTargetQ));
        item.bone.updateMatrixWorld(false);
      }
    }

    for (const hb of d.hitboxes) {
      if (d.removed.has(hb.spec.id)) continue;
      if (hb.part.split) {
        const { near, body } = hb.part.split;
        near.quaternion.copy(body.quaternion);
        if (useGlb && hb.boneA) {
          // Xbot 的肩和髋与程序化骨架有偏移，近端锚定在原关节上。
          _hbPosA.copy(hb.startRest).applyMatrix4(hb.boneA.parent.matrixWorld);
          near.position.set(0, -near.scale.y * 0.38, 0).applyQuaternion(near.quaternion).add(_hbPosA);
        } else {
          near.position.copy(body.position);
        }
        near.updateMatrixWorld(true);
        hb.mesh.position.copy(hb.part.body.position);
        hb.mesh.quaternion.copy(hb.part.body.quaternion);
      } else if (useGlb && hb.boneA) {
        hb.boneA.updateWorldMatrix(true, false);
        _hbPosA.setFromMatrixPosition(hb.boneA.matrixWorld);
        if (hb.boneB) {
          hb.boneB.updateWorldMatrix(true, false);
          const next = hb.spec.id === 'neck' ? 'head' : dummyBlockRules[hb.spec.id].next;
          if (next && d.parts[next].joint.cut) _hbPosB.copy(hb.endRest).applyMatrix4(hb.boneB.parent.matrixWorld);
          else _hbPosB.setFromMatrixPosition(hb.boneB.matrixWorld);
        } else {
          hb.boneA.getWorldQuaternion(_hbQ);
          _hbPosB.copy(_hbPosA).add(_hbDir.set(0, (hb.spec.boneExt || 0.12) * s, 0).applyQuaternion(_hbQ));
        }
        _hbDir.subVectors(_hbPosB, _hbPosA);
        const len = _hbDir.length();
        if (len > 1e-4) {
          _hbDir.divideScalar(len);
          hb.mesh.position.copy(_hbPosA).addScaledVector(_hbDir, len * 0.5 + (hb.spec.boneExt || 0) * s * 0.25);
          hb.mesh.quaternion.setFromUnitVectors(_hbUp, _hbDir);
        } else {
          hb.mesh.position.copy(_hbPosA);
        }
      } else {
        const b = hb.part.body;
        _hbQ.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        hb.mesh.position.copy(hb.localPos).multiplyScalar(s).applyQuaternion(_hbQ).add(
          _hbPosA.set(b.position.x, b.position.y, b.position.z)
        );
        hb.mesh.quaternion.copy(_hbQ).multiply(hb.localQuat);
      }
      hb.mesh.updateMatrixWorld(true);
    }
  }

  const _xbotDir = new THREE.Vector3();
  const _xbotDown = new THREE.Vector3(0, -1, 0);
  const _xbotAlignQ = new THREE.Quaternion();
  const _xbotParentQ = new THREE.Quaternion();
  const _xbotTargetQ = new THREE.Quaternion();
  const _xbotBodyQ = new THREE.Quaternion();
  const _xbotPos = new THREE.Vector3();

  function alignBoneToDown(bone, childBone) {
    if (!bone || !childBone || !bone.parent) return;
    bone.updateWorldMatrix(true, false);
    childBone.updateWorldMatrix(true, false);
    const p0 = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
    const p1 = new THREE.Vector3().setFromMatrixPosition(childBone.matrixWorld);
    _xbotDir.subVectors(p1, p0);
    if (_xbotDir.lengthSq() < 1e-8) return;
    _xbotDir.normalize();
    _xbotAlignQ.setFromUnitVectors(_xbotDir, _xbotDown);
    bone.parent.getWorldQuaternion(_xbotParentQ);
    const curWorldQ = new THREE.Quaternion();
    bone.getWorldQuaternion(curWorldQ);
    _xbotTargetQ.copy(_xbotAlignQ).multiply(curWorldQ);
    bone.quaternion.copy(_xbotParentQ.invert().multiply(_xbotTargetQ));
    bone.updateMatrixWorld(true);
  }

  function attachXbotToDummy(entry) {
    if (!xbotBaseScene || entry.xbotRoot) return;
    const clone = SkeletonUtils.clone(xbotBaseScene);
    clone.position.set(0, 0, 0);
    clone.quaternion.set(0, 0, 0, 1);
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
      }
    });
    world.scene.add(clone);
    clone.updateMatrixWorld(true);

    // 将 Xbot 默认 T-pose 双臂自动旋至自然竖直下垂，与物理手臂刚体 1:1 对齐
    const lArm = clone.getObjectByName('mixamorigLeftArm');
    const lFore = clone.getObjectByName('mixamorigLeftForeArm');
    const lHand = clone.getObjectByName('mixamorigLeftHand');
    const rArm = clone.getObjectByName('mixamorigRightArm');
    const rFore = clone.getObjectByName('mixamorigRightForeArm');
    const rHand = clone.getObjectByName('mixamorigRightHand');
    alignBoneToDown(lArm, lFore);
    alignBoneToDown(lFore, lHand);
    alignBoneToDown(rArm, rFore);
    alignBoneToDown(rFore, rHand);
    clone.updateMatrixWorld(true);

    // 自顶向下父→子顺序映射（假人面朝 +Z：视角左 -X 为角色右肢 Right，视角右 +X 为角色左肢 Left）
    const mapPairs = [
      ['pelvis',    'mixamorigHips'],
      ['torso',     'mixamorigSpine2'],
      ['head',      'mixamorigHead'],
      ['upperArmL', 'mixamorigRightArm'],
      ['lowerArmL', 'mixamorigRightForeArm'],
      ['upperArmR', 'mixamorigLeftArm'],
      ['lowerArmR', 'mixamorigLeftForeArm'],
      ['upperLegL', 'mixamorigRightUpLeg'],
      ['lowerLegL', 'mixamorigRightLeg'],
      ['upperLegR', 'mixamorigLeftUpLeg'],
      ['lowerLegR', 'mixamorigLeftLeg']
    ];
    for (const side of ['L', 'R']) {
      const prefix = side === 'L' ? 'mixamorigRight' : 'mixamorigLeft';
      mapPairs.push(['hand' + side, prefix + 'Hand'], ['foot' + side, prefix + 'Foot']);
    }
    const boneOrder = [];
    for (const [partName, boneName] of mapPairs) {
      const bone = clone.getObjectByName(boneName);
      if (!bone) continue;
      const restWorldQuat = new THREE.Quaternion();
      bone.getWorldQuaternion(restWorldQuat);
      boneOrder.push({ partName, bone, restWorldQuat, restPosition: bone.position.clone() });
    }

    const hipsBone = clone.getObjectByName('mixamorigHips');
    let hipsOffsetY = 0;
    if (hipsBone) {
      const hipsW = new THREE.Vector3().setFromMatrixPosition(hipsBone.matrixWorld);
      hipsOffsetY = hipsW.y - 0.94;
    }

    entry.xbotRoot = clone;
    entry.xbotBoneOrder = boneOrder;
    entry.xbotHipsOffsetY = hipsOffsetY;
    const curScale = THREE.MathUtils.clamp((CONFIG.dummy && CONFIG.dummy.dummyScale) ?? 1.0, 0.5, 2.0);
    clone.scale.setScalar(curScale);
    for (const hb of entry.hitboxes) {
      hb.boneA = hb.spec.boneA ? clone.getObjectByName(hb.spec.boneA) : null;
      hb.boneB = hb.spec.boneB ? clone.getObjectByName(hb.spec.boneB) : null;
      hb.startRest = hb.boneA?.position.clone();
      hb.endRest = hb.boneB?.position.clone();
    }
    entry.skins = [];
    clone.traverse(mesh => {
      if (mesh.isSkinnedMesh) entry.skins.push({ mesh, original: mesh.geometry });
    });
    updateDummySkinCuts(entry);
    applyDummyVisualMode();
  }

  function applyDummyScale() {
    const s = THREE.MathUtils.clamp((CONFIG.dummy && CONFIG.dummy.dummyScale) ?? 1.0, 0.5, 2.0);
    for (const d of dummies) {
      clearDummyBreaks(d);
      for (const p of d.partList) {
        p.homeOffset.copy(p.baseHomeOffset).multiplyScalar(s);
        p.group.scale.setScalar(s);
        const newShape = p.baseRadius
          ? new CANNON.Sphere(p.baseRadius * s)
          : new CANNON.Box(new CANNON.Vec3(p.baseHalfExtents[0] * s, p.baseHalfExtents[1] * s, p.baseHalfExtents[2] * s));
        p.body.shapes.length = 0;
        p.body.shapeOffsets.length = 0;
        p.body.shapeOrientations.length = 0;
        p.body.addShape(newShape);
        p.body.updateMassProperties();
        p.body.updateBoundingRadius();
      }
      for (const j of d.joints) {
        if (j.constraint) {
          j.constraint.pivotA.set(j.basePivotA[0] * s, j.basePivotA[1] * s, j.basePivotA[2] * s);
          j.constraint.pivotB.set(j.basePivotB[0] * s, j.basePivotB[1] * s, j.basePivotB[2] * s);
        }
      }
      for (const hb of d.hitboxes) {
        hb.mesh.scale.set(hb.spec.sx * s, hb.spec.sy * s, hb.spec.sz * s);
      }
      if (d.xbotRoot) d.xbotRoot.scale.setScalar(s);
      resetDummyPose(d);
    }
  }

  function applyDummyHitboxVisuals() {
    const showHb = !!(CONFIG.dummy && CONFIG.dummy.dummyShowHitboxes);
    for (const d of dummies) {
      for (const hb of d.hitboxes) {
        hb.mesh.material = showHb ? dummyHitboxDebugMat : dummyInvisibleHitMat;
      }
    }
  }

  function applyDummyVisualMode() {
    const wantGlb = !!(CONFIG.dummy && CONFIG.dummy.dummyUseGlbModel);
    for (const d of dummies) {
      const useGlb = wantGlb && !!d.xbotRoot;
      if (d.xbotRoot) d.xbotRoot.visible = useGlb;
      if (useGlb && d.skinDirty) updateDummySkinCuts(d);
      for (const p of d.partList) {
        setDummyPartVisible(p, p.group.visible !== false, useGlb);
      }
      syncDummyHitboxes(d, useGlb);
    }
  }

  function applyPartArmorColor(mat, baseColor, armorLv) {
    if (!mat) return;
    if (armorLv > 0) {
      const spec = DUMMY_ARMOR_TABLE[armorLv];
      mat.color.setHex(spec.color);
      mat.emissive.setHex(spec.emissive);
      mat.emissiveIntensity = 1.0;
      mat.metalness = armorLv === 3 ? 0.62 : (armorLv === 2 ? 0.48 : 0.42);
      mat.roughness = armorLv === 3 ? 0.30 : 0.38;
    } else {
      mat.color.setHex(baseColor);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
      mat.metalness = 0.12;
      mat.roughness = 0.52;
    }
  }

  function refreshDummyArmorVisualsForEntry(d) {
    if (!d) return;
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const durEnabled = dCfg.dummyArmorDurabilityEnabled !== false;
    for (const hb of d.hitboxes) {
      const lv = getDummyArmorLevel(hb.spec.id, d);
      applyPartArmorColor(hb.material, hb.baseColor, lv);
      hb.mesh.userData.surface = lv > 0 ? (hb.spec.zone === 'head' ? 'targetHead' : 'target') : 'flesh';
    }
    if (d.barEl) {
      for (const dot of d.barEl.dots) {
        const z = dot.dataset.z;
        const lv = getDummyArmorLevel(z, d);
        dot.className = 'dummy-armor-dot' + (lv > 0 ? ` lv${lv}` : '');
        if (lv > 0 && durEnabled && d.armorMaxDurability && d.armorMaxDurability[z] > 0) {
          const ratio = THREE.MathUtils.clamp((d.armorDurability[z] ?? 0) / d.armorMaxDurability[z], 0, 1);
          dot.style.opacity = (0.35 + 0.65 * ratio).toFixed(2);
        } else {
          dot.style.opacity = '';
        }
      }
    }
  }

  function refreshDummyArmorVisuals() {
    for (const d of dummies) {
      if (getDummyPresetName(d) === DUMMY_CUSTOM_LIVE_KEY) {
        initDummyArmorDurability(d);
      }
      refreshDummyArmorVisualsForEntry(d);
    }
  }

  function applyDummyLoadouts() {
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    for (const d of dummies) {
      d.runtimePreset = dCfg[`dummy${d.index + 1}Preset`] || DUMMY_CUSTOM_LIVE_KEY;
      resetDummyPose(d);
    }
  }

  let dummyHolesRef = null;
  function bindDummyHoles(holes) {
    dummyHolesRef = holes;
  }

  function setXbotModel(model) {
    xbotBaseScene = model;
    for (const d of dummies) attachXbotToDummy(d);
  }
  function clearDummyAttachedHoles(d) {
    if (!dummyHolesRef) return;
    for (const h of dummyHolesRef) {
      const p = h.parent;
      if (p && p.userData && p.userData.dummyEntry === d) {
        world.scene.add(h);
        h.visible = false;
        if (h.userData && h.userData.glow) {
          h.userData.glow.active = false;
          h.userData.glow.mesh.visible = false;
        }
      }
    }
  }

  function resetDummyPose(d) {
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const st = getDummyMaxStats(d);
    d.hp = st.maxHp;
    d.stamina = st.maxStamina;
    resetDummyBlocks(d);
    initDummyArmorDurability(d);
    refreshDummyArmorVisualsForEntry(d);
    d.state = 'alive';
    d.pidGainScale = 1;
    d.recoverTimer = 0;
    d.stunTimer = 0;
    d.stunDuration = 0;
    d.stunChainCount = 0;
    d.stunHits = 0;
    d.deadTimer = 0;
    d.hitCount = 0;
    d.firstHitTime = 0;
    clearDummyAttachedHoles(d);
    const useGlb = !!(dCfg.dummyUseGlbModel && d.xbotRoot);
    if (d.xbotRoot) d.xbotRoot.visible = useGlb;
    for (const p of d.partList) {
      const wx = d.homeX + p.homeOffset.x;
      const wy = p.homeOffset.y;
      const wz = d.homeZ + p.homeOffset.z;
      p.body.position.set(wx, wy, wz);
      p.body.quaternion.set(p.targetQuat.x, p.targetQuat.y, p.targetQuat.z, p.targetQuat.w);
      p.body.aabbNeedsUpdate = true;
      p.body.force.setZero();
      p.body.torque.setZero();
      p.body.updateInertiaWorld(true);
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
      p.intErr.set(0, 0, 0);
      p.flinchTimer = 0;
      setDummyPartVisible(p, true, useGlb);
      p.group.position.set(wx, wy, wz);
      p.group.quaternion.copy(p.targetQuat);
      p.group.updateMatrixWorld(true);
    }
    syncDummyHitboxes(d, useGlb);
  }

  function resetAllDummies() {
    for (const d of dummies) resetDummyPose(d);
  }

  // 创建 3 个假人靶位（避开中央枪模展示台）
  createDummy(-3.6, -11);
  createDummy(3.6, -11);
  createDummy(0, -18);
  refreshDummyArmorVisuals();
  if ((CONFIG.dummy && CONFIG.dummy.dummyScale) !== 1.0) applyDummyScale();

  function applyDummyHit(dummyEntry, blockId, cannonBody, hitPoint, rayDir, partRef, ricochet = false) {
    if (!dummyEntry || dummyEntry.destroyed.has(blockId)) {
      // 脱离后只响应自身的碰撞与冲量，不再触发本体反馈。
      if (dummyEntry && !dummyEntry.removed.has(blockId) && cannonBody && rayDir) {
        applyLocalDummyImpulse(cannonBody, hitPoint, rayDir, 1.8 * cannonBody.mass * CONFIG.dummy.dummyImpulseScale);
      }
      return { ignoreFeedback: true, isHead: false, isArmor: false, armorLevel: 0, isArmorBreak: false, isKill: false, ttkMs: 0, hits: 0, justStunned: false };
    }
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const hitZone = dummyBlocks[blockId].zone;
    const zoneMult = getDummyZoneMult(hitZone);
    const armorLv = getDummyArmorLevel(blockId, dummyEntry);
    const pen = THREE.MathUtils.clamp(dCfg.dummyWeaponPen - (ricochet ? 1 : 0), 0, 3.5);
    const armorRed = getDummyArmorReduction(armorLv, pen);
    const damageScale = ricochet ? steel.ricochetDamageScale : 1;
    const durEnabled = dCfg.dummyArmorDurabilityEnabled !== false;

    const baseHpDmg = dCfg.dummyBaseDamage ?? 35;
    const baseStamDmg = dCfg.dummyBaseStaminaDamage ?? 28;

    // 按本次命中前的耐久判定。挡下本发的护甲即使破碎也不会溢出生命伤害。
    const curDur = dummyEntry.armorDurability[blockId];
    const ratio = armorLv && durEnabled ? curDur / dummyEntry.armorMaxDurability[blockId] : 1;
    const chance = 1 - (1 - dCfg.dummyEqualPenChance) * ratio;
    const penetrated = !armorLv || pen > armorLv ||
      (pen === armorLv && Math.random() < chance);
    let isArmorBreak = false;
    if (armorLv && durEnabled && dummyEntry.state !== 'dead') {
      const remaining = Math.max(0, curDur - dCfg.dummyArmorDamage * armorRed.durMult);
      dummyEntry.armorDurability[blockId] = remaining;
      isArmorBreak = remaining === 0;
      if (isArmorBreak) {
        scatterDummyShell(dummyEntry, blockId, 10 + armorLv * 2, 0.075, hitPoint, armorLv);
      }
    }
    const effHpMult = penetrated ? 1 - armorRed.hpRed : 0;
    const effStamMult = 1 - armorRed.stamRed;
    const finalHpDmg = baseHpDmg * damageScale * zoneMult.hp * effHpMult;
    const finalStamDmg = baseStamDmg * damageScale * zoneMult.stamina * effStamMult;

    if (cannonBody && rayDir) {
      const strength = Math.min(32, baseHpDmg * effStamMult * 0.65 * getDummyImpulseMult(hitZone)) * dCfg.dummyImpulseScale;
      applyDummyImpact(dummyEntry, cannonBody, hitPoint, rayDir, strength);
    }

    dummyEntry.hitboxes.find(h => h.spec.id === blockId).flash = 1;
    if (partRef && dCfg.dummyImpulseScale > 0) partRef.flinchTimer = 0.14;

    if (dummyEntry.state === 'dead') {
      return { ignoreFeedback: true, isHead: false, isArmor: false, armorLevel: 0, isArmorBreak: false, isKill: false, ttkMs: 0, hits: 0, justStunned: false };
    }

    const now = performance.now();
    if (dummyEntry.hitCount === 0) dummyEntry.firstHitTime = now;
    dummyEntry.hitCount++;
    dummyEntry.lastDamageTime = now;

    damageDummyBlock(dummyEntry, blockId, finalHpDmg, !armorLv ? '' : penetrated ? '击穿' : '未击穿');
    if ((armorLv && durEnabled) || dummyEntry.destroyed.has(blockId)) refreshDummyArmorVisualsForEntry(dummyEntry);
    dummyEntry.stamina = Math.max(0, dummyEntry.stamina - finalStamDmg);

    const isHead = hitZone === 'head';
    const isArmor = armorLv > 0;
    let isKill = false;
    let justStunned = false;
    let ttkMs = 0;

    if (dummyEntry.hp <= 0) {
      killDummy(dummyEntry, blockId, rayDir);
      isKill = true;
      ttkMs = Math.round(now - dummyEntry.firstHitTime);
    } else if (dummyEntry.stamina <= 0) {
      if (dummyEntry.state !== 'stunned') {
        const tBase = (dCfg.dummyStunBaseMs ?? 2400) / 1000;
        const tMin = (dCfg.dummyStunMinMs ?? 450) / 1000;
        const kChain = dCfg.dummyStunChainDecay ?? 0.35;
        const dur = Math.max(tMin, tBase * Math.exp(-kChain * dummyEntry.stunChainCount));
        dummyEntry.state = 'stunned';
        dummyEntry.stunTimer = dur;
        beginDummyFall(dummyEntry, 'stun', rayDir);
        dummyEntry.stunDuration = dur;
        dummyEntry.stunChainCount++;
        dummyEntry.stunHits = 0;
        justStunned = true;
      } else {
        const tExt = (dCfg.dummyStunExtMs ?? 600) / 1000;
        const kHit = dCfg.dummyStunHitDecay ?? 0.45;
        const ext = tExt * Math.exp(-kHit * dummyEntry.stunHits);
        dummyEntry.stunTimer += ext;
        dummyEntry.stunDuration = Math.max(dummyEntry.stunDuration, dummyEntry.stunTimer);
        dummyEntry.stunHits++;
      }
    }

    return { ignoreFeedback: false, isHead, isArmor, armorLevel: armorLv, isArmorBreak, isKill, ttkMs, hits: dummyEntry.hitCount, justStunned };
  }

  const _tmpV3 = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpInvQuat = new THREE.Quaternion();
  const _tmpErrQuat = new THREE.Quaternion();
  const _tmpErrLocal = new THREE.Vector3();
  const _tmpWLocal = new THREE.Vector3();
  const _tmpTorqueWorld = new THREE.Vector3();
  const _zeroVec3 = new CANNON.Vec3(0, 0, 0);

  // ==== SECTION: 全身受击、失衡与被动倒地 ====
  function applyLocalDummyImpulse(body, point, dir, strength) {
    const offset = new CANNON.Vec3();
    if (point) {
      offset.set(point.x - body.position.x, point.y - body.position.y, point.z - body.position.z);
      const limit = Math.min(0.16, body.boundingRadius * 0.55);
      if (offset.length() > limit) offset.scale(limit / offset.length(), offset);
    }
    body.applyImpulse(new CANNON.Vec3(dir.x * strength, dir.y * strength, dir.z * strength), offset);
  }

  function applyDummyImpact(d, body, point, dir, strength) {
    // 局部偏心力矩受质量限制。其余动量分配给仍连接的身体，脚底少移、肩背先退。
    const local = Math.min(strength * 0.42, body.mass * 2.25);
    applyLocalDummyImpulse(body, point, dir, local);
    const shared = strength - local + strength * CONFIG.dummy.dummyWholeBodyKnockbackMult;
    let weight = 0;
    for (const p of d.partList) {
      if (d.destroyed.has(p.name)) continue;
      const height = p.baseHomeOffset.y;
      p.impactWeight = p.body.mass * (0.22 + height * 0.82);
      weight += p.impactWeight;
    }
    const cfg = CONFIG.dummy;
    const speed = (shared + local) / d.attachedMass;
    const active = d.state === 'alive' || d.state === 'recovering';
    if (active && speed > 0) {
      // 只累计实际施加的水平冲量。快速同向连击可击倒，反向冲量相抵。
      const dv = (local + shared * cfg.dummyHitSpeed) / d.attachedMass;
      recordImpact(d, dir, dv, speed, cfg);
    }
    const impulse = new CANNON.Vec3();
    for (const p of d.partList) {
      if (d.destroyed.has(p.name)) continue;
      const amount = shared * p.impactWeight / weight * (active ? cfg.dummyHitSpeed : 1);
      impulse.set(dir.x * amount, dir.y * amount, dir.z * amount);
      p.body.applyImpulse(impulse, _zeroVec3);
    }
    d.stagger = Math.min(1, d.stagger + speed * 1.6);
    checkKnockdown(d, speed, cfg);
  }

  const fallTarget = new THREE.Quaternion();
  const fallParentInv = new THREE.Quaternion();

  // 失能后仅保留关节相对姿态。随父段一起转动，不对齐世界竖直方向。
  function getFallJointTarget(p, parent, standing) {
    fallParentInv.copy(standing ? parent.targetQuat : parent.stanceQuat).invert();
    fallTarget.copy(parent.body.quaternion).multiply(fallParentInv);
    return fallTarget.multiply(standing ? p.targetQuat : p.stanceQuat);
  }

  const fallArm = new THREE.Vector3();
  const fallSpring = new THREE.Vector3();
  const fallVelocity = new THREE.Vector3();
  const fallInvA = new CANNON.Vec3();
  const fallInvB = new CANNON.Vec3();

  // 同一力矩同时转动父子段。沿施力轴用两端的约化惯量，避免轻的一端每步反向过冲。
  function applyFallAngularAccel(a, b, accel) {
    const lengthSq = accel.lengthSq();
    if (lengthSq < 1e-16) return;
    a.invInertiaWorld.vmult(accel, fallInvA);
    b.invInertiaWorld.vmult(accel, fallInvB);
    const inverse = accel.dot(fallInvA) + accel.dot(fallInvB);
    if (inverse <= 0) return;
    const torque = accel.multiplyScalar(lengthSq / inverse);
    a.torque.vadd(torque, a.torque);
    b.torque.vsub(torque, b.torque);
  }

  // 关节到子段质心的力臂随身体转动。只约束相对摆动，整身平移和共同旋转不产生回拉。
  function applyFallSpring(p, target, posK, posD) {
    const b = p.body, parent = p.parentPart.body;
    const pivot = p.joint.constraint.pivotB;
    fallArm.copy(pivot).negate().applyQuaternion(b.quaternion);
    fallVelocity.copy(b.angularVelocity).sub(parent.angularVelocity).cross(fallArm);
    fallSpring.copy(pivot).negate().applyQuaternion(target).sub(fallArm)
      .multiplyScalar(posK).addScaledVector(fallVelocity, -posD).clampLength(0, 55);
    // 切向加速度换算为角加速度，与段长和质量无关。
    const radiusSq = fallArm.lengthSq();
    if (radiusSq > 1e-8) applyFallAngularAccel(b, parent, fallArm.cross(fallSpring).divideScalar(radiusSq));
  }

  function driveAssistedPart(p, gain, balance) {
    const b = p.body;
    const foot = p.name.startsWith('foot');
    const upper = p.name === 'torso' || p.name === 'head' || p.zone === 'upperLimb';
    const k = (foot ? 1050 : 440) * gain;
    const damping = 1.75 * Math.sqrt(k);
    const limit = THREE.MathUtils.clamp;
    // 保留部分重力和脚底预压，避免站稳后浮在接触面上方。
    const swinging = balance.elapsed < swingDuration && p.name === 'foot' + balance.swing;
    const bearing = balance.swing && p.name === 'foot' + balance.support;
    const pressure = foot && !swinging ? (bearing ? 0.025 : 0.009) * p.group.scale.x : 0;
    for (const axis of ['x', 'y', 'z']) {
      const preload = axis === 'y' ? pressure : 0;
      // 冲击初段让身体顺势移动，脚底支撑和竖直承重保持不变。
      const follow = upper && axis !== 'y' ? balance.follow : 1;
      const accel = follow * (k * (p.stanceOffset[axis] - preload - b.position[axis]) - damping * b.velocity[axis]);
      b.force[axis] += b.mass * (limit(accel, -65, 65) + (axis === 'y' ? 8.9 * gain : 0));
    }
  }

  function applyDummyPidSubstep(subDt) {
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const kp = THREE.MathUtils.clamp(dCfg.dummyPidKp ?? 180, 20, 260);
    const ki = THREE.MathUtils.clamp(dCfg.dummyPidKi ?? 12, 0, 40);
    const kd = THREE.MathUtils.clamp(dCfg.dummyPidKd ?? 24, 4, 34);
    const pSpring = THREE.MathUtils.clamp(dCfg.dummyPelvisSpring ?? 320, 40, 450);
    const pDamp = THREE.MathUtils.clamp(dCfg.dummyPelvisDamp ?? 36, 4, 45);

    for (const d of dummies) {
      const fall = d.fall;
      if (d.brace) updateDummyBrace(d, subDt);
      if (fall && fall.elapsed < fall.duration + 0.32) updateDummyFall(d, subDt);
      d.hitAge += subDt;
      const envelope = dummyRecoilEnvelope(d.hitAge, dCfg);
      const standing = d.stance === 'stand';
      const balance = !fall && ((standing && d.state === 'alive') || d.state === 'recovering' || d.state === 'knocked');
      if (!balance) d.balance = null;
      const controlled = !balance || updateDummyBalance(d, subDt, dCfg, supportContacts);
      drainDummyPool(d, subDt, dCfg);
      if (!controlled) continue;
      const assisted = d.balance?.assisted;
      if (assisted) d.balance.follow = 0.22 + 0.78 * THREE.MathUtils.smoothstep(d.hitAge, 0.035, 0.10);
      d.stagger *= Math.exp(-6 * subDt);
      d.lean *= Math.exp(-3 * subDt);
      const g = d.pidGainScale;
      const position = fall ? fall.channels.Position.gain : g;
      const damping = fall ? fall.channels.Damping.gain : g;
      const gravity = fall ? fall.channels.Gravity.gain : g;
      const upright = fall ? fall.channels.Upright.gain : g;
      if (Math.max(g, position, damping, gravity, upright) <= 0) continue;
      for (const p of d.partList) {
        if (d.destroyed.has(p.name)) continue;
        const b = p.body;
        if (p.flinchTimer > 0) p.flinchTimer = Math.max(0, p.flinchTimer - subDt);
        const flinchRelax = p.flinchTimer > 0 ? (1 - 0.85 * (p.flinchTimer / 0.14)) : 1.0;

        const support = p.zone === 'lowerLimb';
        const anchor = support || (!standing && p.name === 'pelvis');
        const relax = 1 - d.stagger * (anchor ? 0.25 : 0.65);
        const response = relax * flinchRelax;
        // 骨盆是根段，失能后以躯干为参考，不再追踪世界竖直方向。
        const relative = fall && (p.parentPart || d.parts.torso);
        const target = relative ? getFallJointTarget(p, relative, standing) :
          (!standing || assisted || (balance && support) ? p.stanceQuat : p.targetQuat);
        if (assisted) driveAssistedPart(p, g, d.balance);
        if (fall) b.force.y += b.mass * 9.82 * gravity;
        if (!balance && (position || damping || (!fall && gravity))) {
          const posK = pSpring * (anchor ? 0.55 : 0.4) * position * response;
          const posD = pDamp * (anchor ? 0.55 : 0.44) * damping * response;
          if (fall) {
            if (p.parentPart) applyFallSpring(p, target, posK, posD);
          } else {
            const pose = standing ? p.homeOffset : p.stanceOffset;
            const shift = anchor ? 0 : (d.lean + d.armBias) * p.homeOffset.y;
            const travel = envelope * (anchor ? 0.12 : p.baseHomeOffset.y / 1.25);
            const tx = d.restX + pose.x + shift + d.hitOffset.x * travel;
            const ty = pose.y * (1 - 0.07 * d.stagger) + d.hitOffset.y * travel;
            const tz = d.restZ + pose.z + d.hitOffset.z * travel;
            const maxAccel = d.state === 'recovering' ? 18 : 55;
            const limit = THREE.MathUtils.clamp;
            b.force.x += b.mass * limit((tx - b.position.x) * posK - b.velocity.x * posD, -maxAccel, maxAccel);
            b.force.y += b.mass * limit(9.82 * gravity + (ty - b.position.y) * posK - b.velocity.y * posD, -maxAccel, maxAccel);
            b.force.z += b.mass * limit((tz - b.position.z) * posK - b.velocity.z * posD, -maxAccel, maxAccel);
          }
        }
        const angularGain = p.parentPart ? g : upright;
        if (!angularGain) continue;

        // 上身维持防守姿势，下肢按当前支撑状态选择目标。
        _tmpQuat.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        _tmpInvQuat.copy(_tmpQuat).invert();
        _tmpErrQuat.copy(target).multiply(_tmpInvQuat);
        if (_tmpErrQuat.w < 0) _tmpErrQuat.set(-_tmpErrQuat.x, -_tmpErrQuat.y, -_tmpErrQuat.z, -_tmpErrQuat.w);
        const angle = 2 * Math.acos(THREE.MathUtils.clamp(_tmpErrQuat.w, -1, 1));

        _tmpErrLocal.set(0, 0, 0);
        if (angle > 0.0005) {
          const s = Math.sqrt(Math.max(1e-6, 1 - _tmpErrQuat.w * _tmpErrQuat.w));
          _tmpErrLocal.set((_tmpErrQuat.x / s) * angle, (_tmpErrQuat.y / s) * angle, (_tmpErrQuat.z / s) * angle);
          _tmpErrLocal.applyQuaternion(_tmpInvQuat);
          p.intErr.x = THREE.MathUtils.clamp(p.intErr.x + _tmpErrLocal.x * subDt, -0.35, 0.35);
          p.intErr.y = THREE.MathUtils.clamp(p.intErr.y + _tmpErrLocal.y * subDt, -0.35, 0.35);
          p.intErr.z = THREE.MathUtils.clamp(p.intErr.z + _tmpErrLocal.z * subDt, -0.35, 0.35);
        }

        // 局部主轴系计算 PID 角加速度，站立用自身惯量，失能用关节两端的约化惯量。
        _tmpWLocal.copy(b.angularVelocity);
        if (relative) _tmpWLocal.sub(relative.body.angularVelocity);
        _tmpWLocal.applyQuaternion(_tmpInvQuat);
        // 承重腿需要带动上身惯量。限制离散阻尼增益并泄放积分，避免接触振荡和换脚残差。
        if (balance && support) p.intErr.multiplyScalar(Math.exp(-4 * subDt));
        const sGain = balance ? g * (support ? 6 : 3 * flinchRelax) * (1 - 0.3 * d.stagger) : angularGain * response;
        _tmpTorqueWorld.copy(_tmpErrLocal).multiplyScalar(kp)
          .addScaledVector(p.intErr, ki).addScaledVector(_tmpWLocal, balance && support ? -Math.min(kd, 21) : -kd).multiplyScalar(sGain);
        if (balance && !assisted && p.name === 'torso') {
          // 受击位移包络转换为上身俯仰，不再施加世界坐标位置弹簧。
          _tmpTorqueWorld.x += kp * (envelope * d.hitOffset.z * 0.65 + d.balance.counter.z);
          _tmpTorqueWorld.z -= kp * (envelope * d.hitOffset.x * 0.65 + d.balance.counter.x + d.lean + d.armBias);
        }
        if (balance && !assisted && support && !p.name.startsWith('foot') && (!d.balance.swing || !p.name.endsWith(d.balance.swing))) {
          _tmpTorqueWorld.x += d.balance.pitch * kp;
          _tmpTorqueWorld.z += d.balance.roll * kp;
        }
        if (relative) {
          applyFallAngularAccel(b, relative.body, _tmpTorqueWorld.applyQuaternion(_tmpQuat));
        } else {
          _tmpTorqueWorld.multiply(b.inertia).applyQuaternion(_tmpQuat);
          b.torque.vadd(_tmpTorqueWorld, b.torque);
        }
      }
    }
  }

  const _limParentQ = new THREE.Quaternion();
  const _limChildQ = new THREE.Quaternion();
  const _limRelQ = new THREE.Quaternion();
  const _limEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _limRelW = new THREE.Vector3();
  const _limTorque = new THREE.Vector3();

  function enforceDummyJointLimits() {
    const kLim = 210;
    const dLim = 22;
    for (const d of dummies) {
      if (!d.joints) continue;
      for (const j of d.joints) {
        if (j.cut) continue;
        const pb = j.parentBody;
        const cb = j.childBody;
        _limParentQ.set(pb.quaternion.x, pb.quaternion.y, pb.quaternion.z, pb.quaternion.w);
        _limChildQ.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w);
        _limRelQ.copy(_limParentQ).invert().multiply(_limChildQ);
        if (_limRelQ.w < 0) _limRelQ.set(-_limRelQ.x, -_limRelQ.y, -_limRelQ.z, -_limRelQ.w);
        _limEuler.setFromQuaternion(_limRelQ, 'XYZ');

        let ex = 0, ey = 0, ez = 0;
        if (_limEuler.x < j.minX) ex = j.minX - _limEuler.x;
        else if (_limEuler.x > j.maxX) ex = j.maxX - _limEuler.x;
        if (_limEuler.y < j.minY) ey = j.minY - _limEuler.y;
        else if (_limEuler.y > j.maxY) ey = j.maxY - _limEuler.y;
        if (_limEuler.z < j.minZ) ez = j.minZ - _limEuler.z;
        else if (_limEuler.z > j.maxZ) ez = j.maxZ - _limEuler.z;

        const damping = 8 * (d.balance?.phase === 'fallen' || d.destroyed.has(j.childName) ? 1 : 1 - d.pidGainScale);
        if (!damping && ex === 0 && ey === 0 && ez === 0) continue;

        // 在父骨骼局部系计算相对角速度，按子骨骼惯量施加等大反向恢复力矩（无求解器爆炸）
        _limRelW.set(
          cb.angularVelocity.x - pb.angularVelocity.x,
          cb.angularVelocity.y - pb.angularVelocity.y,
          cb.angularVelocity.z - pb.angularVelocity.z
        ).applyQuaternion(_limParentQ.invert());
        _limParentQ.invert();

        // 对相连的被动肢节施加相对角速度阻尼，防止倒地后反复摆动。
        const inertia = Math.min(cb.inertia.x, cb.inertia.y, cb.inertia.z, pb.inertia.x, pb.inertia.y, pb.inertia.z);
        const tx = (kLim * ex - (ex ? dLim : damping) * _limRelW.x) * Math.min(cb.inertia.x, inertia * 4);
        const ty = (kLim * ey - (ey ? dLim : damping) * _limRelW.y) * Math.min(cb.inertia.y, inertia * 4);
        const tz = (kLim * ez - (ez ? dLim : damping) * _limRelW.z) * Math.min(cb.inertia.z, inertia * 4);

        _limTorque.set(tx, ty, tz).applyQuaternion(_limParentQ);
        cb.torque.x += _limTorque.x;
        cb.torque.y += _limTorque.y;
        cb.torque.z += _limTorque.z;
        pb.torque.x -= _limTorque.x;
        pb.torque.y -= _limTorque.y;
        pb.torque.z -= _limTorque.z;
      }
    }
  }

  // 接地后只耗散接触块的侧滑与翻滚，不改变空中的重力加速度。
  const DUMMY_STEP = 1 / 120;
  const groundedParts = new Set();
  const groundLoad = new Map();
  const supportContacts = { groundedParts, groundLoad, material: cannonWorld.defaultContactMaterial };
  cannonWorld.addEventListener('preStep', () => {
    groundedParts.clear();
    groundLoad.clear();
    for (const contact of cannonWorld.contacts) {
      const body = contact.bi === cannonGroundBody ? contact.bj : contact.bj === cannonGroundBody ? contact.bi : null;
      if (!body) continue;
      groundedParts.add(body);
      groundLoad.set(body, (groundLoad.get(body) || 0) + contact.multiplier);
    }
    for (const b of groundedParts) {
      b.velocity.x *= 0.96;
      b.velocity.z *= 0.96;
      b.angularVelocity.scale(0.93, b.angularVelocity);
    }
    applyDummyPidSubstep(DUMMY_STEP);
    enforceDummyJointLimits();
  });

  function updateDummies(dt, showKillBanner, playHitSound) {
    if (!dummies.length) return;
    const clampedDt = Math.min(dt, 0.05);
    cannonWorld.step(DUMMY_STEP, clampedDt, 6);

    const now = performance.now();
    const dCfg = CONFIG.dummy || DEFAULT_CONFIG.dummy;
    const regenDelayMs = dCfg.dummyStaminaRegenDelayMs ?? 1800;
    const regenRate = dCfg.dummyStaminaRegenRate ?? 65;
    for (const d of dummies) {
      const { maxStamina: maxStam } = getDummyMaxStats(d);
      if (d.state !== 'dead' && d.bleeds > 0) {
        d.hp -= d.bleeds * dCfg.dummyBleedDps * clampedDt;
        if (d.hp <= 0) {
          killDummy(d, 'bleed');
          showKillBanner(`<span class="kb-tag">流血击杀</span> ${d.hitCount} HIT · ${Math.round(now - d.firstHitTime)} ms`, false);
          playHitSound({ isKill: true });
        }
      }
      // 状态机更新
      if (d.state === 'knocked') {
        d.downTime += clampedDt;
        const scale = d.parts.pelvis.group.scale.x;
        const down = groundedParts.has(d.parts.torso.body) || groundedParts.has(d.parts.head.body) ||
          (d.stance !== 'sit' && (groundedParts.has(d.parts.pelvis.body) || d.parts.pelvis.body.position.y < 0.26 * scale));
        if (down || d.downTime >= 1.25) beginDummyRise(d, dCfg, releaseDummyBrace);
      } else if (d.state === 'stunned') {
        d.stunTimer -= clampedDt;
        if (d.stunTimer <= 0) {
          d.stamina = maxStam;
          beginDummyRise(d, dCfg, releaseDummyBrace);
        }
      } else if (d.state === 'recovering') {
        d.recoverTimer += clampedDt;
        const progress = Math.min(1, d.recoverTimer / d.riseDuration);
        d.pidGainScale = THREE.MathUtils.smoothstep(progress, 0, 0.38);
        if (progress >= 1) {
          d.state = 'alive';
          d.rise = null;
          if (d.stance !== 'stand') setDummyStance(d);
          if (d.balance) d.balance.phase = 'stand';
        }
      } else if (d.state === 'dead') {
        d.deadTimer -= clampedDt;
        if (d.deadTimer <= 0.8 && d.deadTimer > 0) {
          const blink = Math.sin(now * 0.035) > 0;
          const useGlb = !!(dCfg.dummyUseGlbModel && d.xbotRoot);
          if (d.xbotRoot) d.xbotRoot.visible = useGlb && blink;
          for (const p of d.partList) {
            setDummyPartVisible(p, blink, useGlb);
          }
        }
        if (d.deadTimer <= 0) {
          d.runtimePreset = pickRandomDummyPresetName(d);
          resetDummyPose(d);
        }
      }

      // 脱战体力恢复
      if (d.state === 'alive' && d.stamina < maxStam && (now - d.lastDamageTime) > regenDelayMs) {
        d.stamina = Math.min(maxStam, d.stamina + regenRate * clampedDt);
        if (d.stamina >= maxStam) d.stunChainCount = 0;
      }

      // 防止物理数值异常飞出场地
      const pbCheck = d.parts.pelvis.body.position;
      if (!Number.isFinite(pbCheck.x) || !Number.isFinite(pbCheck.y) || !Number.isFinite(pbCheck.z) || Math.abs(pbCheck.x) > 40 || Math.abs(pbCheck.z) > 60 || pbCheck.y < -5 || pbCheck.y > 20) {
        resetDummyPose(d);
        continue;
      }

      updateDummyBreaks(d, clampedDt);
      // 1:1 同步每个刚体的 Three.js 部位组 + 对应部位命中闪烁
      for (const p of d.partList) {
        p.group.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
        p.group.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
        p.group.updateMatrixWorld(true);
      }
      for (const hb of d.hitboxes) {
        if (!hb.flash) continue;
        const lv = getDummyArmorLevel(hb.spec.id, d);
        hb.flash *= Math.exp(-18 * clampedDt);
        if (hb.flash < 0.003) {
          hb.flash = 0;
          applyPartArmorColor(hb.material, hb.baseColor, lv);
        } else {
          hb.material.emissive.setHex(lv > 0 ? 0x4fd1ff : 0xff4a22);
          hb.material.emissiveIntensity = (lv > 0 ? 0.3 : 0) + hb.flash * 0.85;
        }
      }

      // 全 15 骨骼实时物理驱动 Xbot.glb（仅在开启 GLB 开关且模型已加载时执行）
      const useGlb = !!(dCfg.dummyUseGlbModel && d.xbotRoot && d.xbotRoot.visible);
      // 每帧同步全部 16 个胶囊碰撞箱（GLB 模式下直接对齐真实骨骼段，消除头/大臂/小臂/手/脚偏差）
      syncDummyHitboxes(d, useGlb);
    }
  }

  return {
    dummyBarsLayer, dummies, getDummyMaxStats, bindDummyHoles, setXbotModel,
    getDummyArmorLevel, applyDummyVisualMode, applyDummyHitboxVisuals, applyDummyScale,
    getDummyLoadoutOptions, applyDummyLoadouts, DUMMY_CUSTOM_LIVE_KEY,
    refreshDummyArmorVisuals, resetAllDummies, dummyFallProfiles, releaseChannels,
    applyDummyHit, updateDummies
  };
}
