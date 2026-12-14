import * as THREE from 'three';

const _balancePos = new THREE.Vector3();
const _balanceQuat = new THREE.Quaternion();
const _balanceInv = new THREE.Quaternion();

// ==== SECTION: 站立、跪姿与坐姿的平衡目标 ====
const dummyPitchAxis = new THREE.Vector3(1, 0, 0);

function setDummyStance(d) {
  const missing = key => d.destroyed.has(key + 'L') || d.destroyed.has(key + 'R');
  const seated = missing('upperLeg');
  const kneeling = !seated && missing('lowerLeg');
  d.stance = seated ? 'sit' : kneeling ? 'kneel' : 'lean';
  const scale = d.parts.pelvis.group.scale.x;
  const hasThigh = !d.destroyed.has('upperLegL') || !d.destroyed.has('upperLegR');
  const left = d.destroyed.has('footL'), right = d.destroyed.has('footR');
  const tilt = d.stance !== 'lean' ? 0 : left === right ? 0.12 : left ? -0.15 : 0.15;
  const hipY = seated ? (hasThigh ? 0.138 : 0.09) : kneeling ? 0.535 : left && right ? 0.854 : 0.9;
  const hipZ = seated ? -0.2 : kneeling ? -0.1 : 0;
  const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -tilt);
  for (const p of d.partList) {
    p.intErr.set(0, 0, 0);
    p.stanceOffset.copy(p.homeOffset).sub(d.parts.pelvis.homeOffset).applyQuaternion(roll);
    p.stanceOffset.y += hipY * scale;
    p.stanceOffset.z += hipZ * scale;
    p.stanceQuat.copy(roll).multiply(p.targetQuat);
  }
  // 沿髋、膝、踝的真实枢轴推导各段质心，避免关节约束和位置控制器互相拉扯。
  for (const side of ['L', 'R']) {
    let parent = d.parts.pelvis;
    for (const segment of ['upperLeg', 'lowerLeg', 'foot']) {
      const child = d.parts[segment + side];
      if (child.joint.cut) break;
      let angle = 0;
      if (seated) angle = segment === 'foot' ? -1.26 : -Math.PI / 2;
      else if (kneeling) angle = segment === 'upperLeg' ? -0.25 : 1.68;
      else if (!d.destroyed.has('foot' + side)) {
        // 健侧微屈，补偿两条腿的支撑高度差。
        angle = segment === 'upperLeg' ? -0.25 : segment === 'lowerLeg' ? 0.25 : 0;
      }
      child.stanceQuat.setFromAxisAngle(dummyPitchAxis, angle);
      const { pivotA, pivotB } = child.joint.constraint;
      child.stanceOffset.copy(pivotA).applyQuaternion(parent.stanceQuat).add(parent.stanceOffset)
        .sub(_balancePos.copy(pivotB).applyQuaternion(child.stanceQuat));
      parent = child;
    }
  }
}

function clearDummyPool(d) {
  d.pool.set(0, 0, 0);
  d.poolHits = 0;
  d.rapidImpact = false;
  d.poolAge = Infinity;
}

function drainDummyPool(d, dt, cfg) {
  if (!d.poolHits) return;
  const remaining = cfg.dummyPoolDrainMs * 0.001 - d.poolAge;
  if (remaining <= dt + 1e-9) clearDummyPool(d);
  else {
    d.pool.multiplyScalar(1 - dt / remaining);
    d.poolAge += dt;
  }
}

function recordImpact(d, dir, dv, speed, cfg) {
  // 只累计实际施加的水平冲量。快速同向连击可击倒，反向冲量相抵。
  d.push.multiplyScalar(Math.exp(-d.hitAge / 0.095));
  d.push.x += dir.x * dv;
  d.push.z += dir.z * dv;
  // 迈步池按水平速度变化累积，击倒仍使用上面的短时冲量。
  if (Math.hypot(dir.x, dir.z) * dv > 1e-6) {
    d.pool.x += dir.x * dv;
    d.pool.z += dir.z * dv;
    d.pool.clampLength(0, cfg.dummyPoolThreshold * 2);
    d.rapidImpact = d.poolAge <= 0.25 + 1e-9;
    d.poolHits++;
    d.poolAge = 0;
    if (d.pool.lengthSq() < 1e-10) clearDummyPool(d);
  }
  // 连续受击从当前偏移继续叠加，限制最大偏移，反向冲击可抵消。
  d.hitOffset.multiplyScalar(dummyRecoilEnvelope(d.hitAge, cfg))
    .addScaledVector(dir, speed * cfg.dummyHitTravel)
    .clampLength(0, 0.42 * d.parts.pelvis.group.scale.x);
  d.hitAge = 0;
}

function checkKnockdown(d, speed, cfg) {
  const canTopple = d.state === 'alive' || (d.state === 'recovering' && d.recoverTimer >= 0.68 * d.riseDuration);
  if (canTopple && speed > 0 && cfg.dummyStrongAssist && d.poolHits >= 2 && d.push.length() >= cfg.dummyKnockdownSpeed) {
    // 与耗尽体力的击晕分开，后续伤害判定仍可立即转入击晕或死亡。
    d.state = 'knocked';
    d.downTime = 0;
    d.pidGainScale = 0;
    d.balance = d.rise = null;
    d.hitAge = Infinity;
    d.push.set(0, 0, 0);
    clearDummyPool(d);
    if (d.stance !== 'stand') setDummyStance(d);
  }
}

function dummyHitEnvelope(age, cfg) {
  const t = Math.min(1, age * 1000 / cfg.dummyHitRecoveryMs);
  return 1 - t * t * (3 - 2 * t);
}

// 每发只累加上一发尚未回正的偏移，避免重置计时后放大旧反冲。
function dummyRecoilEnvelope(age, cfg) {
  return dummyHitEnvelope(age, cfg) * (0.52 + 0.48 * Math.exp(-age / 0.055));
}

// ==== SECTION: 平地后撤与支撑转换（面向 +Z） ====
const balanceSides = ['L', 'R'];
const balanceHip = new THREE.Vector3();
const swingDuration = 0.29;
const thighLength = 0.42, shinLength = 0.364;
const legLength = thighLength + shinLength;

function aimDummyLeg(d, side, ankleX, ankleZ, lift, scale) {
  const thigh = d.parts['upperLeg' + side];
  const pelvis = d.parts.pelvis.body;
  balanceHip.copy(thigh.joint.constraint.pivotA).applyQuaternion(pelvis.quaternion).add(pelvis.position);
  const dz = (ankleZ - balanceHip.z) / scale;
  // 承重腿主动伸膝，避免把冲击后的下蹲高度当成永久站姿。
  const hipHeight = d.balance.swing === side ? balanceHip.y : Math.max(balanceHip.y, 0.82 * scale);
  const down = (hipHeight - lift) / scale - 0.086;
  const dx = (ankleX - balanceHip.x) / scale;
  solveDummyLeg(d, side, dz, Math.hypot(down, dx));
  _balanceQuat.setFromAxisAngle(balanceRollAxis, Math.atan2(dx, Math.max(0.1, down)));
  thigh.stanceQuat.premultiply(_balanceQuat);
  d.parts['lowerLeg' + side].stanceQuat.premultiply(_balanceQuat);
}

function solveDummyLeg(d, side, dz, down) {
  const thigh = d.parts['upperLeg' + side], shin = d.parts['lowerLeg' + side];
  const reach = THREE.MathUtils.clamp(Math.hypot(dz, down), thighLength, legLength);
  const bend = Math.acos(THREE.MathUtils.clamp((reach * reach - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength), -1, 1));
  const pitch = -Math.atan2(dz, down) - Math.atan2(shinLength * Math.sin(bend), thighLength + shinLength * Math.cos(bend));
  thigh.stanceQuat.setFromAxisAngle(dummyPitchAxis, pitch);
  shin.stanceQuat.setFromAxisAngle(dummyPitchAxis, pitch + bend);
  d.parts['foot' + side].stanceQuat.identity();
}

function planDummyStep(a, pelvis, scale) {
  const base = a[a.support].position;
  const hipZ = pelvis.position.z + a.v * swingDuration + 0.024 * scale;
  const hipX = pelvis.position.x + a.vx * swingDuration;
  const radius = Math.sqrt(legLength ** 2 - 0.70 ** 2) * scale;
  const sign = a.support === 'L' ? 1 : -1;
  const minX = Math.max(base.x + (sign > 0 ? 0.16 : -0.50) * scale, hipX - radius);
  const maxX = Math.min(base.x + (sign > 0 ? 0.50 : -0.16) * scale, hipX + radius);
  const minZ = Math.max(base.z - 0.30 * scale, hipZ - radius);
  const maxZ = Math.min(base.z + 0.30 * scale, hipZ + radius);
  if (minZ > maxZ || minX > maxX) {
    a.phase = 'fallen';
    return;
  }
  a.swing = a.support === 'L' ? 'R' : 'L';
  a.phase = 'step';
  a.elapsed = a.stable = a.loaded = a.loadImpulse = 0;
  a.lifted = false;
  a.startX = a[a.swing].position.x;
  a.goalX = THREE.MathUtils.clamp(a.predX + sign * 0.10 * scale, minX, maxX);
  a.start = a[a.swing].position.z;
  a.goal = THREE.MathUtils.clamp(a.pred, minZ, maxZ);
}

// 每个 preStep 在 PID 之前更新 d.balance 和各部位的目标姿势。
// 接触集合与承重数据由 ragdoll 原地刷新。返回 false 时本子步停用主动控制。
function updateDummyBalance(d, dt, cfg, { groundedParts, groundLoad, material }) {
  const assisted = cfg.dummyStrongAssist || d.state === 'recovering';
  if (d.balance && d.balance.assisted !== assisted) d.balance = null;
  const a = d.balance ??= {
    assisted, counter: new THREE.Vector3(), incoming: new THREE.Vector3(), sinceImpact: Infinity, guardAge: 0, brace: 0,
    phase: 'stand', steps: 0, swing: null, stable: 0, elapsed: 0, unsupported: 0,
    L: d.parts.footL.body, R: d.parts.footR.body
  };
  const scale = d.parts.pelvis.group.scale.x;
  const pelvis = d.parts.pelvis.body;
  let x = 0, z = 0, v = 0, vx = 0;
  for (const p of d.partList) {
    if (d.destroyed.has(p.name)) continue;
    const b = p.body;
    x += b.mass * b.position.x;
    z += b.mass * b.position.z;
    v += b.mass * b.velocity.z;
    vx += b.mass * b.velocity.x;
  }
  a.x = x / d.attachedMass;
  a.z = z / d.attachedMass;
  a.v = v / d.attachedMass;
  a.vx = vx / d.attachedMass;
  a.speed = Math.hypot(a.v, a.vx);
  a.pred = a.z + a.v * cfg.dummyPredictTime;
  a.predX = a.x + vx / d.attachedMass * cfg.dummyPredictTime;
  a.contacts = '';
  let rear = Infinity, front = -Infinity, left = Infinity, right = -Infinity;
  for (const side of balanceSides) {
    const foot = a[side];
    if (d.destroyed.has('foot' + side) || !groundedParts.has(foot)) continue;
    a.contacts += side;
    const h = foot.shapes[0].halfExtents;
    const q = foot.quaternion;
    const extent = h.z * Math.abs(1 - 2 * (q.x * q.x + q.y * q.y)) + h.x * Math.abs(2 * (q.x * q.z - q.w * q.y));
    const width = h.x * Math.abs(1 - 2 * (q.y * q.y + q.z * q.z)) + h.z * Math.abs(2 * (q.x * q.z + q.w * q.y));
    left = Math.min(left, foot.position.x - width);
    right = Math.max(right, foot.position.x + width);
    rear = Math.min(rear, foot.position.z - extent);
    front = Math.max(front, foot.position.z + extent);
  }
  if (d.state === 'knocked') {
    a.phase = 'fallen';
    return false;
  }
  // 单发只给冲量。快速连击启动迎力，后续命中只更新方向和保持时间。
  if (d.poolAge === 0 && d.rapidImpact) {
    const charge = d.pool.length() / cfg.dummyPoolThreshold;
    if (a.sinceImpact > 0.25 && a.brace < 0.01) a.guardAge = 0;
    a.incoming.copy(d.pool).normalize().multiplyScalar(-Math.min(0.55 * charge, 0.1 + 0.45 * charge, 1));
    a.sinceImpact = 0;
  } else if (d.hitAge <= dt) {
    // 孤立冲击或反向抵消时，平滑撤掉残余迎力。
    a.incoming.set(0, 0, 0);
    a.guardAge = 0;
    a.sinceImpact = Infinity;
  }
  a.sinceImpact += dt;
  if (Number.isFinite(a.sinceImpact)) a.guardAge += dt;
  const attack = THREE.MathUtils.smoothstep(a.guardAge, 0.035, 0.10);
  const fade = THREE.MathUtils.smoothstep(a.sinceImpact, 0.08, 0.08 + cfg.dummyHitRecoveryMs * 0.001);
  const response = 1 - Math.exp(-dt * 18);
  a.counter.multiplyScalar(1 - response).addScaledVector(a.incoming, (1 - fade) * attack * response);
  a.brace = a.counter.length();
  if (assisted) {
    updateAssistedPose(d, a, dt, cfg, scale);
    return true;
  }
  if (a.phase === 'fallen') return false;
  const supported = a.support ? a.contacts.includes(a.support) : a.contacts.length > 0;
  a.unsupported = supported ? 0 : a.unsupported + dt;
  a.elapsed += dt;
  const speed = a.speed;
  const overX = a.predX - THREE.MathUtils.clamp(a.predX, left, right);
  const overZ = a.pred - THREE.MathUtils.clamp(a.pred, rear, front);
  const outside = Math.hypot(overX, overZ);
  const inside = a.contacts && outside === 0;
  if (a.swing) {
    const foot = a[a.swing];
    if (foot.position.y > 0.055 * scale && !groundedParts.has(foot)) a.lifted = true;
    const landed = a.lifted && groundedParts.has(foot) && Math.abs(foot.velocity.y) < 0.24
      && Math.hypot(foot.position.x - a.goalX, foot.position.z - a.goal) < 0.11 * scale;
    a.loaded = landed ? a.loaded + dt : 0;
    a.loadImpulse = landed ? a.loadImpulse + groundLoad.get(foot) * dt : 0;
    if (a.loaded >= 0.042 && a.loadImpulse / a.loaded > 0.04 * d.attachedMass * 9.82) {
      a.support = a.swing;
      a.swing = null;
      a.phase = 'settle';
      a.elapsed = a.unsupported = 0;
      a.steps++;
    }
  }
  if (!a.swing) {
    if (a.phase === 'stand' && (!inside || speed > cfg.dummyStableSpeed)) {
      a.phase = 'settle';
      a.elapsed = a.stable = 0;
      a.steps = 0;
    }
    if (a.phase === 'settle') {
      a.stable = a.contacts.length === 2 && inside && speed < cfg.dummyStableSpeed ? a.stable + dt : 0;
      if (a.stable > 0.38) {
        a.phase = 'stand';
        a.support = null;
        d.restZ = pelvis.position.z;
      } else if (a.contacts && outside > cfg.dummyStepMargin) {
        const leadLeft = (a.L.position.z - a.R.position.z) * overZ > 0;
        a.support ??= a.contacts.length === 1 ? a.contacts : Math.abs(overX) > Math.abs(overZ)
          ? (overX > 0 ? 'L' : 'R') : (leadLeft ? 'L' : 'R');
        if (a.steps >= cfg.dummyStepLimit) a.phase = 'fallen';
        else if (a.contacts.includes(a.support)) planDummyStep(a, pelvis, scale);
      }
    }
  }
  if (a.unsupported > 0.14 || pelvis.position.y < 0.59 * scale ||
      (a.phase === 'step' && a.elapsed > 0.72) || (a.phase === 'settle' && a.elapsed > 1.6)) a.phase = 'fallen';
  if (a.phase === 'fallen') return false;
  a.pitch = a.roll = 0;
  if (a.contacts) {
    const center = (rear + front) / 2;
    const error = (a.swing ? 0 : center - a.z) - a.v * (a.swing ? 0.025 : 0.32);
    a.pitch = THREE.MathUtils.clamp(error / scale * 4.8, -0.65, 0.65);
    a.roll = THREE.MathUtils.clamp((a.x - (a.L.position.x + a.R.position.x) / 2 + vx / d.attachedMass * 0.32) / scale * 1.8, -0.3, 0.3);
    const assist = 7 + (0.92 * scale - pelvis.position.y) * 60 - pelvis.velocity.y * 5;
    pelvis.force.y += d.attachedMass * THREE.MathUtils.clamp(assist, 0, 9.82 * cfg.dummyLiftLimit);
  }
  const t = Math.min(1, a.elapsed / swingDuration);
  for (const side of balanceSides) {
    const swing = a.swing === side;
    const phase = t * t * (3 - 2 * t);
    const x = swing ? THREE.MathUtils.lerp(a.startX, a.goalX, phase) : a[side].position.x;
    const z = swing ? THREE.MathUtils.lerp(a.start, a.goal, phase) : a[side].position.z;
    const lift = swing ? 0.15 * scale * Math.sin(Math.PI * t) : 0;
    aimDummyLeg(d, side, x, z - 0.024 * scale, lift, scale);
    // 接地静摩擦只作用于脚，离地即释放。超过摩擦上限允许打滑。
    const foot = a[side], key = 'plant' + side;
    if (swing || !groundedParts.has(foot)) {
      a[key] = null;
    } else {
      const plant = a[key] ??= foot.position.clone();
      const limit = material.friction * groundLoad.get(foot);
      const dx = plant.x - foot.position.x, dz = plant.z - foot.position.z;
      const k = 4200;
      const grip = Math.min(1, limit / (k * Math.max(1e-6, Math.hypot(dx, dz))));
      foot.force.x += dx * grip * k;
      foot.force.z += dz * grip * k;
      plant.x = foot.position.x + dx * grip;
      plant.z = foot.position.z + dz * grip;
    }
  }
  return true;
}

// ==== SECTION: 倒地后的支撑与起身 ====
function updateRiseSupports(d) {
  const support = side => d.destroyed.has('lowerArm' + side) ? 0 : d.destroyed.has('hand' + side) ? 0.6 : 1;
  const left = support('L'), right = support('R');
  d.rise.arms = left + right;
  d.rise.shift = right - left;
}

function captureRiseStance(d) {
  const pelvis = d.parts.pelvis;
  d.rise = {
    hip: pelvis.stanceOffset.clone(), rotation: pelvis.stanceQuat.clone(),
    legs: new Map(d.partList.filter(p => p.zone === 'lowerLimb' && !d.destroyed.has(p.name))
      .map(p => [p, p.stanceQuat.clone()]))
  };
  updateRiseSupports(d);
}

function beginDummyRise(d, cfg, releaseDummyBrace) {
  releaseDummyBrace(d);
  d.fall = d.balance = null;
  d.state = 'recovering';
  d.recoverTimer = d.pidGainScale = 0;
  d.riseDuration = cfg.dummyRiseMs / 1000;
  d.restX = d.parts.pelvis.body.position.x;
  d.restZ = d.parts.pelvis.body.position.z;
  d.stagger = 0;
  d.hitAge = Infinity;
  d.push.set(0, 0, 0);
  clearDummyPool(d);
  for (const p of d.partList) p.intErr.set(0, 0, 0);
  if (d.stance !== 'stand') setDummyStance(d);
  captureRiseStance(d);
}

function aimRiseArm(d, p, press) {
  const side = p.name.slice(-1);
  const sign = side === 'L' ? -1 : 1;
  const upper = p.name.startsWith('upperArm');
  // 缺手时以前臂支撑，缺前臂时先屈肩收残肢。单侧可用时向健侧移重。
  const elbow = d.destroyed.has('hand' + side);
  const tuck = d.destroyed.has('lowerArm' + side);
  const pitch = tuck ? -0.8 : upper ? 0.08 : elbow ? -0.54 : -0.24;
  _balanceQuat.setFromAxisAngle(dummyPitchAxis, pitch);
  _balanceInv.setFromAxisAngle(balanceRollAxis, sign * (tuck ? 0.08 : 0.26));
  p.stanceQuat.slerp(_balanceQuat.premultiply(_balanceInv), press);
}

// ==== SECTION: 多方向修正、撑停与战斗站姿 ====
function startGuardStep(a, side, scale) {
  a.phase = a.steps ? 'plant' : 'step';
  a.elapsed = 0;
  a.swing = side;
  a.support = side === 'L' ? 'R' : 'L';
  // 单次冲击仍用大跨步撑停。连续受力时缩短步幅，保留清晰的换脚动作。
  const stride = a.steps === 0 ? 0.18 : a.steps === 1 ? 0.32 - 0.18 * a.pressure : 0.14 - 0.045 * a.pressure;
  a.goal.copy(a.feet[side]).addScaledVector(a.direction, stride * scale);
  // 横移时避免交叉脚。限制两脚跨度，使支撑腿仍能伸向地面。
  const other = a.feet[a.support];
  const sign = side === 'L' ? -1 : 1;
  a.goal.x = other.x + sign * THREE.MathUtils.clamp((a.goal.x - other.x) * sign, 0.20 * scale, 0.53 * scale);
  a.goal.z = other.z + THREE.MathUtils.clamp(a.goal.z - other.z, -0.43 * scale, 0.43 * scale);
}

function advanceGuard(d, a, dt, cfg, scale) {
  a.elapsed += dt;
  const smooth = THREE.MathUtils.smoothstep;
  const charge = d.pool.length() / cfg.dummyPoolThreshold;
  const triggered = d.poolAge === 0 && d.rapidImpact && charge >= 1;
  if (triggered) {
    a.pressure = Math.min(1, charge - 1);
    a.lastStepHit = 0;
    a.direction.copy(d.pool).normalize();
    if (a.phase === 'stand') {
      a.steps = 0;
      // 侧向先打开同侧脚，纵向先收后方脚，再由另一脚跨出撑停。
      const lateral = Math.abs(a.direction.x) > 0.42;
      const first = lateral ? (a.direction.x > 0 ? 'R' : 'L') : (a.direction.z > 0 ? 'R' : 'L');
      startGuardStep(a, first, scale);
    }
  }
  a.lastStepHit += dt;
  const continuing = d.poolHits >= 2 && a.lastStepHit < cfg.dummyPoolDrainMs * 0.001;
  if (a.swing && a.elapsed >= swingDuration + 0.065 &&
      (a.contacts.includes(a.swing) || a.elapsed >= swingDuration + 0.16)) {
    a.feet[a.swing].copy(a.goal);
    a.steps++;
    if (a.steps < cfg.dummyStepLimit && continuing) {
      startGuardStep(a, a.support, scale);
    } else {
      a.support = a.swing;
      a.swing = null;
      a.phase = 'hold';
      a.elapsed = 0;
    }
  }
  if (a.phase === 'hold' && triggered && a.steps < cfg.dummyStepLimit) {
    startGuardStep(a, a.support === 'L' ? 'R' : 'L', scale);
  }
  if (a.phase === 'hold' && a.brace < 0.01 && a.speed < cfg.dummyStableSpeed && a.contacts === 'LR') {
    a.phase = 'stand';
  }
}

function updateAssistedPose(d, a, dt, cfg, scale) {
  const rising = d.state === 'recovering';
  const smooth = THREE.MathUtils.smoothstep;
  if (!a.feet) {
    const foot = sign => new THREE.Vector3(d.restX + sign * 0.16 * scale, 0, d.restZ + (0.024 - sign * 0.115) * scale);
    a.feet = { L: foot(-1), R: foot(1) };
    a.direction = new THREE.Vector3();
    a.lastStepHit = Infinity;
    a.pressure = 0;
    a.goal = new THREE.Vector3();
    a.moving = new THREE.Vector3();
  }
  if (rising) a.phase = 'rise';
  else advanceGuard(d, a, dt, cfg, scale);

  const t = a.swing ? Math.min(1, a.elapsed / swingDuration) : 0;
  const arc = Math.sin(Math.PI * t);
  if (a.swing) a.moving.lerpVectors(a.feet[a.swing], a.goal, smooth(t, 0, 1));
  const left = a.swing === 'L' ? a.moving : a.feet.L;
  const right = a.swing === 'R' ? a.moving : a.feet.R;
  d.restX = (left.x + right.x) * 0.5;
  d.restZ = (left.z + right.z) * 0.5 - 0.024 * scale;
  const pelvis = d.parts.pelvis, torso = d.parts.torso;
  const progress = rising ? d.recoverTimer / d.riseDuration : 1;
  const crouch = 1 - smooth(progress, 0.38, 0.92);
  const press = rising ? 1 - smooth(progress, 0.39, 0.68) : 0;
  const weightShift = (a.swing === 'L' ? 1 : -1) * arc;
  const landing = a.swing ? Math.sin(Math.PI * smooth(a.elapsed, swingDuration - 0.06, swingDuration + 0.065)) : 0;
  const hipY = 0.91 - 0.32 * crouch - 0.035 * arc - 0.035 * landing - 0.075 * a.brace - 0.025 * d.stagger;
  const hit = dummyRecoilEnvelope(d.hitAge, cfg);
  const hipX = d.restX + (0.042 * weightShift + 0.055 * a.counter.x) * scale + 0.16 * hit * d.hitOffset.x;
  const hipZ = d.restZ + (0.055 * a.counter.z - 0.16 * crouch) * scale + 0.16 * hit * d.hitOffset.z;
  pelvis.stanceOffset.set(hipX, hipY * scale, hipZ);
  pelvis.stanceQuat.identity();
  if (d.stance === 'stand') {
    for (const side of balanceSides) {
      const pos = side === 'L' ? left : right;
      const dx = (pos.x - hipX) / scale - (side === 'L' ? -0.10 : 0.10);
      const dz = (pos.z - hipZ) / scale - 0.024;
      const down = hipY - 0.156 - (a.swing === side ? 0.12 * arc : 0);
      solveDummyLeg(d, side, dz, Math.hypot(down, dx));
      if (side === a.swing) {
        const travel = (a.goal.z - a.feet[side].z) / scale;
        d.parts['foot' + side].stanceQuat.setFromAxisAngle(dummyPitchAxis, -travel * arc * (1 - t) * 1.8);
      }
      // 在矢状面解膝角后，绕 Z 轴展开整条腿，脚掌保持水平。
      _balanceQuat.setFromAxisAngle(balanceRollAxis, Math.atan2(dx, down));
      d.parts['upperLeg' + side].stanceQuat.premultiply(_balanceQuat);
      d.parts['lowerLeg' + side].stanceQuat.premultiply(_balanceQuat);
    }
  } else {
    const base = d.rise;
    pelvis.stanceOffset.set(d.restX, 0, d.restZ).add(base.hip);
    pelvis.stanceOffset.y *= 1 - 0.32 * crouch;
    pelvis.stanceQuat.copy(base.rotation);
    for (const [part, rotation] of base.legs) part.stanceQuat.copy(rotation);
  }
  if (press) {
    // 先把膝收至身下，手或前臂着地后再推起。无可用前臂时靠卷腹和膝髋支撑。
    const base = d.rise;
    const low = d.stance === 'sit' ? 0.12 : base.arms ? 0.30 : 0.43;
    pelvis.stanceOffset.y = THREE.MathUtils.lerp(pelvis.stanceOffset.y, low * scale, press);
    pelvis.stanceOffset.x += base.shift * 0.075 * press * scale;
    pelvis.stanceQuat.slerp(_balanceQuat.setFromAxisAngle(dummyPitchAxis, 0.66), press);
    for (const [p] of base.legs) {
      const pitch = p.name.startsWith('upperLeg') ? -0.88 : p.name.startsWith('lowerLeg') ? 1.32 : 1.05;
      p.stanceQuat.slerp(_balanceQuat.setFromAxisAngle(dummyPitchAxis, pitch), press);
    }
  }

  // 短促的受击晃动独立叠加到抵抗姿态上，连续受击也保留每次的反冲。
  const pitch = 0.48 * crouch + 0.75 * press + a.counter.z * 0.48 + hit * d.hitOffset.z * 0.55;
  const tilt = -d.armBias - d.lean - a.counter.x * 0.39 - hit * d.hitOffset.x * 0.43
    - (press ? d.rise.shift * press * 0.22 : 0);
  torso.stanceQuat.setFromAxisAngle(dummyPitchAxis, pitch);
  _balanceQuat.setFromAxisAngle(balanceRollAxis, tilt);
  torso.stanceQuat.premultiply(_balanceQuat);
  for (const p of d.partList) {
    if (!p.parentPart || d.destroyed.has(p.name)) continue;
    if (p !== torso && p.zone !== 'lowerLimb') {
      p.stanceQuat.copy(torso.stanceQuat).multiply(p.targetQuat);
      if (!rising && p.name === 'head') {
        p.stanceQuat.slerp(p.targetQuat, 0.38);
      } else if (!rising && p.zone === 'upperLimb') {
        const side = p.name.endsWith('L') ? -1 : 1;
        const swing = side * weightShift * a.direction.z;
        const elbow = p.name.startsWith('upperArm') ? 0 : 0.13 * a.brace;
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(dummyPitchAxis, -0.24 * swing - elbow));
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(balanceRollAxis, side * (0.20 * a.brace + 0.09 * arc)));
      }
      if (press && p.zone === 'upperLimb') aimRiseArm(d, p, press);
    }
    const { pivotA, pivotB } = p.joint.constraint;
    const parent = p.parentPart;
    p.stanceOffset.copy(pivotA).applyQuaternion(parent.stanceQuat).add(parent.stanceOffset)
      .sub(_balancePos.copy(pivotB).applyQuaternion(p.stanceQuat));
  }
}

const balanceRollAxis = new THREE.Vector3(0, 0, 1);

export { clearDummyPool, setDummyStance, captureRiseStance, updateRiseSupports, recordImpact,
  checkKnockdown, swingDuration, dummyRecoilEnvelope, updateDummyBalance,
  drainDummyPool, beginDummyRise, balanceSides };
