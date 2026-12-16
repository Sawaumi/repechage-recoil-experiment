// ==== SECTION: 单层护甲结算 ====
export const armorRules = {
  penBaseMult: 1, penMaxMult: 2, penMaxDiff: 3,
  partialRange: 1, partialBaseFleshRatio: .2, partialArmorMult: 1,
  blockFullRange: 1, blockFalloffRange: 2
};

const positive = n => Number.isFinite(n) ? Math.max(0,n) : 0;
const clamp = n => Math.min(1,positive(n));
const normalizeDiff = (d,max) => max <= 1 ? 1 : clamp((d-1)/(max-1));

export function validateRules(r) {
  if (!Object.keys(armorRules).every(k => Number.isFinite(r[k]) && r[k]>=0) ||
      r.penMaxMult < r.penBaseMult || r.partialBaseFleshRatio>1)
    throw new RangeError('护甲倍率、等级差或透传比例无效');
  return r;
}
validateRules(armorRules);

export function rulesFromConfig(cfg = {}) {
  const num = (key, fallback) => {
    const v = cfg?.[key];
    return Number.isFinite(v) ? Math.max(0, v) : fallback;
  };
  const penBaseMult = num('dummyPenBaseMult', armorRules.penBaseMult);
  const penMaxMult = Math.max(penBaseMult, num('dummyPenMaxMult', armorRules.penMaxMult));
  const penMaxDiff = Math.max(1, Math.round(num('dummyPenMaxDiff', armorRules.penMaxDiff)));
  const partialRange = num('dummyPartialRange', armorRules.partialRange);
  const partialBaseFleshRatio = clamp(cfg?.dummyPartialBaseFleshRatio ?? armorRules.partialBaseFleshRatio);
  const partialArmorMult = num('dummyPartialArmorMult', armorRules.partialArmorMult);
  const blockFullRange = num('dummyBlockFullRange', armorRules.blockFullRange);
  const blockFalloffRange = num('dummyBlockFalloffRange', armorRules.blockFalloffRange);
  return validateRules({
    penBaseMult, penMaxMult, penMaxDiff,
    partialRange, partialBaseFleshRatio, partialArmorMult,
    blockFullRange, blockFalloffRange
  });
}

export function resolveArmorDamage({penLevel, armorLevel, baseFleshDmg, baseArmorDmg,
  currentDurability, maxDurability}, rules=armorRules) {
  const r = validateRules(rules);
  const flesh = positive(baseFleshDmg);
  if (!(currentDurability>0 && maxDurability>0))
    return {hitState:'NO_ARMOR', finalFleshDmg:flesh, finalArmorDmg:0, remainingDurability:0};
  const ratio = clamp(currentDurability/maxDurability);
  const pen = positive(penLevel), arm = positive(armorLevel);
  // 护甲有效等级随当前耐久从 arm 连续降至 arm - 1；支持浮点穿甲与浮点甲级。
  const effArm = Math.max(0, arm - (1 - ratio));
  let hitState, hp, wear;
  if (effArm > pen) {
    hitState = 'BLOCKED';
    hp = 0;
    const gap = effArm - pen;
    let mult = 0;
    if (gap <= r.blockFullRange + 1e-9) mult = 1;
    else if (r.blockFalloffRange > 0 && gap < r.blockFullRange + r.blockFalloffRange)
      mult = 1 - (gap - r.blockFullRange) / r.blockFalloffRange;
    wear = baseArmorDmg * mult;
  } else if (r.partialRange > 0 && effArm > pen - r.partialRange) {
    hitState = 'PARTIAL';
    const u = clamp((effArm - (pen - r.partialRange)) / r.partialRange);
    hp = flesh*(r.partialBaseFleshRatio+(1-r.partialBaseFleshRatio)*(1-u));
    wear = baseArmorDmg*r.partialArmorMult;
  } else {
    hitState = 'PENETRATE';
    hp = flesh;
    wear = baseArmorDmg*(r.penBaseMult+(r.penMaxMult-r.penBaseMult)*normalizeDiff(Math.max(0, pen - arm), r.penMaxDiff));
  }
  const finalArmorDmg = positive(wear);
  return {hitState, finalFleshDmg:positive(hp), finalArmorDmg,
    remainingDurability:positive(currentDurability-finalArmorDmg)};
}

export const armorLabels = {NO_ARMOR:'', PENETRATE:'击穿', PARTIAL:'部分击穿', BLOCKED:'未击穿'};

// ==== SECTION: 射线仅追踪至同一假人的首个有效素体 ====
export function traceArmor(dummy, hits) {
  const plates = new Map();
  for (const hit of hits) {
    const u = hit.object.userData;
    if (u.dummyEntry !== dummy || dummy.destroyed.has(u.blockId) || dummy.removed.has(u.blockId)) break;
    if (!u.armorPlate) return {plates, body:u};
    if (!plates.has(u.armorPlate)) plates.set(u.armorPlate,hit.point);
  }
  return {plates, body:null};
}

// ==== SECTION: 0° 为垂直入射，90° 为沿表面掠过 ====
export function incidenceLerp(degrees, a, b, vFull, vGrazing) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const t = lo === hi ? Number(degrees > hi) : clamp((degrees - lo) / (hi - lo));
  const max = Math.max(vFull, vGrazing), min = Math.min(vFull, vGrazing);
  return max + (min - max) * t;
}

export function incidenceMultiplier(degrees, cfg) {
  return incidenceLerp(degrees, cfg.dummyAngleFull, cfg.dummyAngleGrazing, cfg.dummyAngleMax, cfg.dummyAngleMin);
}

export function incidencePen(degrees, cfg) {
  return incidenceLerp(degrees, cfg.dummyPenAngleFull, cfg.dummyPenAngleGrazing, cfg.dummyPenMax, cfg.dummyPenMin);
}

export function incidenceArmorDamage(degrees, cfg) {
  return incidenceLerp(degrees, cfg.dummyArmorDmgAngleFull, cfg.dummyArmorDmgAngleGrazing, cfg.dummyArmorDmgMax, cfg.dummyArmorDmgMin);
}
