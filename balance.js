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

function recordImpact(d, dir, dv, speed, cfg, block, point, knockDv = dv) {
  // 只累计实际施加的水平冲量。快速同向连击可击倒，反向冲量相抵。击倒使用独立部位倍率。
  d.push.multiplyScalar(Math.exp(-d.hitAge / 0.23));
  d.push.x += dir.x * knockDv;
  d.push.z += dir.z * knockDv;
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

  // 命中点相对胸骨的水平力臂决定转肩方向。每一发保留自己的相位，连击不重播前一发。
  const chest = d.parts.torso.body.position;
  const scale = d.parts.pelvis.group.scale.x;
  const x = ((point?.x ?? chest.x) - chest.x) / scale;
  const z = ((point?.z ?? chest.z) - chest.z) / scale;
  const side = block.endsWith('L') ? -1 : block.endsWith('R') ? 1 : 0;
  d.reactions.push({
    age: 0, x: dir.x, z: dir.z, power: Math.min(1.35, dv * 1.2),
    yaw: THREE.MathUtils.clamp((z * dir.x - x * dir.z) / 0.18, -1, 1),
    head: block === 'head' || block === 'neck', gut: block === 'pelvis',
    arm: /Arm|hand/.test(block) ? side : 0, leg: /Leg|foot/.test(block) ? side : 0
  });
  if (d.reactions.length > 10) d.reactions.shift();
}

function checkKnockdown(d, cfg, capacity) {
  const canTopple = d.state === 'alive' || (d.state === 'recovering' && d.recoverTimer >= 0.68 * d.riseDuration);
  const threshold = cfg.dummyKnockdownSpeed * (0.78 + 0.22 * d.stamina / capacity);
  return canTopple && d.hitAge === 0 && d.push.length() >= threshold;
}

// ==== SECTION: 分部位冲击、转肩与卸载伤腿 ====
function sampleReaction(d, a, dt) {
  const smooth = THREE.MathUtils.smoothstep;
  let pitch = 0, roll = 0, yaw = 0, nod = 0, dip = 0, unload = 0, left = 0, right = 0;
  for (let i = d.reactions.length - 1; i >= 0; i--) {
    const r = d.reactions[i];
    r.age += dt;
    if (r.age >= 0.46) {
      d.reactions.splice(i, 1);
      continue;
    }
    const kick = r.power * smooth(r.age, 0, 0.055) * (1 - smooth(r.age, 0.065, 0.25));
    const catchUp = r.power * smooth(r.age, 0.055, 0.17) * (1 - smooth(r.age, 0.18, 0.46));
    const lever = r.leg ? 0.3 : r.gut ? 0.52 : 1;
    pitch += r.z * kick * 0.19 * lever + catchUp * (r.gut ? 0.26 : 0.038);
    roll -= (r.x * lever * 0.21 + r.arm * 0.085) * kick;
    yaw += r.yaw * (0.28 * kick - 0.08 * catchUp);
    nod += (r.head ? r.z * 0.32 : -r.z * 0.09) * kick + 0.085 * catchUp;
    dip += (r.leg ? 0.104 : r.gut ? 0.055 : 0.018) * catchUp;
    unload += r.leg * catchUp;
    if (r.arm < 0) left += kick;
    if (r.arm > 0) right += kick;
  }
  const limit = THREE.MathUtils.clamp;
  a.kickPitch = limit(pitch, -0.28, 0.37);
  a.kickRoll = limit(roll, -0.28, 0.28);
  a.yaw = limit(yaw, -0.46, 0.46);
  a.nod = limit(nod, -0.38, 0.38);
  a.dip = Math.min(0.14, dip);
  a.unload = limit(unload, -1, 1);
  a.armL = Math.min(1.2, left);
  a.armR = Math.min(1.2, right);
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
  sampleReaction(d, a, dt);
  // 先顺力，后反压。大小冲击都响应，连击时只重新定向，不反复重置前摇。
  if (d.hitAge <= dt) {
    const charge = d.pool.length() / cfg.dummyPoolThreshold;
    if (a.sinceImpact > 0.25 && a.brace < 0.01) a.guardAge = 0;
    const resistance = d.rapidImpact ? Math.min(1, 0.52 * charge) : Math.min(0.46, 0.42 * charge);
    a.incoming.copy(d.pool).normalize().multiplyScalar(-resistance);
    a.sinceImpact = 0;
  }
  a.sinceImpact += dt;
  if (Number.isFinite(a.sinceImpact)) a.guardAge += dt;
  const attack = THREE.MathUtils.smoothstep(a.guardAge, 0.065, 0.165);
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
  d.rise.shift = right - left || (d.rise.arms ? 0.55 * d.rise.lead : 0);
}

function captureRiseStance(d) {
  const pelvis = d.parts.pelvis;
  d.rise = {
    ...d.rise,
    hip: pelvis.stanceOffset.clone(), rotation: pelvis.stanceQuat.clone(),
    legs: new Map(d.partList.filter(p => p.zone === 'lowerLimb' && !d.destroyed.has(p.name))
      .map(p => [p, p.stanceQuat.clone()]))
  };
  updateRiseSupports(d);
}

function beginDummyRise(d, cfg, releaseDummyBrace, opts = null) {
  releaseDummyBrace(d);
  // 胸部正面朝天为仰卧，朝地为俯卧。侧卧按贴地侧决定先用哪只手。
  const chest = d.parts.torso.body;
  const facing = _balancePos.set(0, 0, 1).applyQuaternion(chest.quaternion).y;
  const right = _balancePos.set(1, 0, 0).applyQuaternion(chest.quaternion).y;
  const quick = !!opts?.quick;
  const knockDir = opts?.knockDir ? opts.knockDir.clone() : null;
  const catchSide = opts?.catchSide ?? 0;
  const startGain = quick ? 0.48 : 0;
  d.rise = {
    back: facing > 0.38, side: Math.abs(facing) <= 0.38,
    lead: catchSide || (right < 0 ? 1 : -1),
    quick, knockDir, catchSide, startGain,
    origin: new THREE.Vector3().copy(d.parts.pelvis.body.position),
    from: new Map(d.partList.map(p => [p, new THREE.Quaternion().copy(p.body.quaternion)]))
  };
  d.fall = d.balance = null;
  d.state = 'recovering';
  d.recoverTimer = 0;
  d.pidGainScale = startGain;
  d.riseDuration = (cfg.dummyRiseMs / 1000) * (quick ? 0.62 : knockDir ? 0.78 : 1.0);
  d.restX = d.parts.pelvis.body.position.x;
  d.restZ = d.parts.pelvis.body.position.z + (d.rise.back ? 0.22 : -0.07) * d.parts.pelvis.group.scale.x;
  d.stagger = 0;
  d.hitAge = Infinity;
  d.push.set(0, 0, 0);
  clearDummyPool(d);
  for (const p of d.partList) p.intErr.set(0, 0, 0);
  if (d.stance !== 'stand') setDummyStance(d);
  captureRiseStance(d);
}

// 先在落地点撑起躯干，随后把重量移到脚底。仰卧时先坐起，双手撑在身后。
function aimRiseBase(d, press, scale) {
  const base = d.rise;
  const hip = d.parts.pelvis;
  const low = d.stance === 'sit' ? 0.13 : base.back ? 0.17 : base.arms ? 0.30 : 0.37;
  const reach = base.back ? -0.52 : base.side ? 0.32 : 0.64;
  _balancePos.copy(base.origin);
  _balancePos.y = low * scale;
  _balancePos.x += base.shift * 0.085 * scale;
  hip.stanceOffset.lerp(_balancePos, press);
  hip.stanceQuat.slerp(_balanceQuat.setFromAxisAngle(dummyPitchAxis, reach), press);
  for (const [p] of base.legs) {
    if (d.stance === 'sit') continue;
    const lead = p.name.endsWith('R') === (base.lead > 0);
    const thigh = base.back ? -1.93 : lead ? -1.22 : -0.82;
    const shin = base.back ? (lead ? 0.95 : 1.27) : (lead ? 1.28 : 1.76);
    const pitch = p.name.startsWith('upperLeg') ? thigh : p.name.startsWith('lowerLeg') ? shin : base.back ? 0 : 1.16;
    p.stanceQuat.slerp(_balanceQuat.setFromAxisAngle(dummyPitchAxis, pitch), press);
  }
}

function aimRiseArm(d, p, press) {
  const side = p.name.slice(-1);
  const sign = side === 'L' ? -1 : 1;
  const upper = p.name.startsWith('upperArm');
  // 缺手时以前臂支撑，缺前臂时先屈肩收残肢。单侧可用时向健侧移重。
  const elbow = d.destroyed.has('hand' + side);
  const tuck = d.destroyed.has('lowerArm' + side);
  const behind = d.rise.back;
  const prop = behind && d.rise.catchSide && sign === d.rise.catchSide;
  const counterSweep = behind && d.rise.catchSide && sign !== d.rise.catchSide;
  const pitch = tuck ? -0.8
    : upper ? (prop ? 0.78 : counterSweep ? -0.68 : behind ? 0.61 : 0.21)
    : elbow ? -0.73 : (prop ? -0.22 : counterSweep ? -1.05 : behind ? 0.18 : -0.45);
  _balanceQuat.setFromAxisAngle(dummyPitchAxis, pitch);
  _balanceInv.setFromAxisAngle(balanceRollAxis, sign * (tuck ? 0.08 : prop ? 0.52 : behind ? 0.42 : 0.27));
  p.stanceQuat.slerp(_balanceQuat.premultiply(_balanceInv), press);
}

// ==== SECTION: 多方向修正、撑停与战斗站姿 ====
function startGuardStep(a, side, scale) {
  a.phase = a.steps ? 'plant' : 'step';
  a.elapsed = 0;
  a.swing = side;
  a.support = side === 'L' ? 'R' : 'L';
  // 连续受力时缩短步幅，保留清晰的换脚动作。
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
  const charge = d.pool.length() / cfg.dummyPoolThreshold;
  const heavy = d.push.length() >= 0.46 * cfg.dummyKnockdownSpeed;
  const triggered = d.poolAge === 0 && (d.rapidImpact || heavy) && charge >= 1;
  if (triggered) {
    a.pressure = Math.min(1, Math.max(0, charge - 1));
    a.lastStepHit = 0;
    a.direction.copy(d.pool).normalize();
    if (a.phase === 'stand') {
      a.steps = 0;
      // 纵向先收落后脚，侧向先开同侧脚。已撑到最大足距时改收另一只脚。
      const lateral = Math.abs(a.direction.x) > 0.42;
      const spread = a.feet.R.x - a.feet.L.x;
      const right = lateral ? (a.direction.x > 0) !== (spread > 0.43 * scale)
        : (a.feet.R.z - a.feet.L.z) * a.direction.z < 0;
      const first = right ? 'R' : 'L';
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
  const crouch = 1 - smooth(progress, 0.48, 0.96);
  const press = 1 - smooth(progress, 0.27, 0.62);
  const gather = 1 - smooth(progress, 0, 0.31);
  if (rising && d.rise.knockDir) {
    const braceBlend = smooth(progress, 0.45, 0.95);
    if (braceBlend > 0) {
      a.counter.lerp(_balancePos.copy(d.rise.knockDir).multiplyScalar(-0.88), braceBlend);
      a.brace = a.counter.length();
    }
  }
  const weightShift = (a.swing === 'L' ? 1 : -1) * arc;
  const landing = a.swing ? Math.sin(Math.PI * smooth(a.elapsed, swingDuration - 0.06, swingDuration + 0.065)) : 0;
  d.breath += dt * (2.1 + 1.9 * a.brace);
  const breath = Math.sin(d.breath);
  const hipY = 0.903 - 0.32 * crouch - 0.035 * arc - 0.035 * landing - 0.065 * a.brace
    - 0.025 * d.stagger - a.dip + 0.003 * breath;
  const hit = dummyRecoilEnvelope(d.hitAge, cfg);
  const hipX = d.restX + (0.042 * weightShift + 0.047 * a.counter.x - 0.075 * a.unload) * scale + 0.38 * hit * d.hitOffset.x;
  const hipZ = d.restZ + (0.044 * a.counter.z - 0.16 * crouch) * scale + 0.38 * hit * d.hitOffset.z;
  pelvis.stanceOffset.set(hipX, hipY * scale, hipZ);
  pelvis.stanceQuat.setFromAxisAngle(balanceYawAxis, 0.28 * a.yaw);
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
  if (press) aimRiseBase(d, press, scale);
  if (gather) {
    pelvis.stanceOffset.lerp(d.rise.origin, gather);
    pelvis.stanceQuat.slerp(d.rise.from.get(pelvis), gather);
  }

  // 短促的受击晃动独立叠加到抵抗姿态上，连续受击也保留每次的反冲。
  const pushPitch = press ? d.rise.back ? -0.88 : d.rise.side ? 0.26 : 0.61 : 0;
  const pitch = 0.085 + 0.014 * breath + 0.40 * crouch + pushPitch * press
    + a.counter.z * 0.33 + hit * d.hitOffset.z * 0.54 + a.kickPitch;
  const tilt = -d.armBias - d.lean - a.counter.x * 0.31 - hit * d.hitOffset.x * 0.43 + a.kickRoll
    - (press ? d.rise.shift * press * (d.rise.side ? 0.72 : 0.33) : 0);
  torso.stanceQuat.setFromAxisAngle(dummyPitchAxis, pitch);
  _balanceQuat.setFromAxisAngle(balanceRollAxis, tilt);
  torso.stanceQuat.premultiply(_balanceQuat);
  const riseYaw = (rising && d.rise.back && d.rise.catchSide && press > 0) ? -d.rise.catchSide * 0.45 * press : 0;
  torso.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(balanceYawAxis, 0.105 + a.yaw + riseYaw));
  for (const p of d.partList) {
    if (!p.parentPart || d.destroyed.has(p.name)) continue;
    if (p !== torso && p.zone !== 'lowerLimb') {
      p.stanceQuat.copy(torso.stanceQuat).multiply(p.targetQuat);
      if (!rising && p.name === 'head') {
        p.stanceQuat.slerp(p.targetQuat, 0.51);
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(dummyPitchAxis, 0.044 + a.nod));
      } else if (!rising && p.zone === 'upperLimb') {
        const side = p.name.endsWith('L') ? -1 : 1;
        const swing = side * weightShift * a.direction.z;
        const struck = side < 0 ? a.armL : a.armR;
        const elbow = p.name.startsWith('upperArm') ? -0.32 * struck
          : 0.20 * a.brace + 0.36 * struck + 0.033 * Math.sin(d.breath + side);
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(dummyPitchAxis, -0.24 * swing - elbow));
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(balanceRollAxis, side * (0.12 * a.brace + 0.09 * arc + 0.35 * struck)));
      }
      if (press && p.zone === 'upperLimb') aimRiseArm(d, p, press);
      if (press && p.name === 'head') {
        p.stanceQuat.premultiply(_balanceQuat.setFromAxisAngle(dummyPitchAxis, (d.rise.back ? 0.35 : -0.26) * press));
      }
    }
  }
  // 先生成整套姿势再混合，避免父段上的过渡权重对子段重复生效。
  for (const p of d.partList) {
    if (!p.parentPart || d.destroyed.has(p.name)) continue;
    if (gather) p.stanceQuat.slerp(d.rise.from.get(p), gather);
    const { pivotA, pivotB } = p.joint.constraint;
    const parent = p.parentPart;
    p.stanceOffset.copy(pivotA).applyQuaternion(parent.stanceQuat).add(parent.stanceOffset)
      .sub(_balancePos.copy(pivotB).applyQuaternion(p.stanceQuat));
  }
}

const balanceYawAxis = new THREE.Vector3(0, 1, 0);
const balanceRollAxis = new THREE.Vector3(0, 0, 1);

export { clearDummyPool, setDummyStance, captureRiseStance, updateRiseSupports, recordImpact,
  checkKnockdown, swingDuration, dummyRecoilEnvelope, updateDummyBalance,
  drainDummyPool, beginDummyRise, balanceSides };
