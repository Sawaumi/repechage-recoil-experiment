// 由 squad-ai-v2/index.html 抽取（2026-12-21），此后在本文件维护。
// 零构建原生 ES module，不依赖 Three.js 或 DOM，可在 Node 中无头运行测试。

export function createSquadBrain(opts) {
let strictComms = opts.strictComms ?? true;
const { blocks, bounds, onSoldierFire = () => false, onThink = null } = opts;
const S = opts.pxPerM ?? 24;
const WALL = 14;
const W = Math.round((bounds.right - bounds.left) * S + 2 * WALL);
const H = Math.round((bounds.front - bounds.back) * S + 2 * WALL);
const SPAWN_FACING = Math.PI / 2;
const tune = { reactDelay: 0.24, fireRate: 1.1, leaseSec: 4.0, aggression: 1.0, ...(opts.tune || {}) };
const DEFAULT_COMBAT_CFG = {
  armorWeightUltraLight: 1.0,
  armorWeightLight: 0.92,
  armorWeightMedium: 0.82,
  armorWeightHeavy: 0.68,
  armorWeightSuperHeavy: 0.55,
  armorWeightJuggernaut: 0.42,
  basePeriphFovDeg: 170,
  baseFocusFovDeg: 40,
  heavyHelmetPeriphLossDeg: 35,
  heavyShieldPeriphFovDeg: 60,
  heavyShieldFocusFovDeg: 20,
  aiBaseSpeed: 4.4,
  aiSprintMult: 1.22,
  aiWalkAccel: 14.0,
  aiSprintAccel: 7.5,
  aiDecel: 18.0,
  aiStanceTransitionRate: 6.5,
  aiAdsRaiseRate: 7.0,
  aiAdsLowerRate: 9.0,
  aiStateStartDelaySec: 0.22,
  aiCoverRetreatRate: 1.0,
  aiTurnHeadRate: 11.0,
  aiTurnBodyRate: 7.5,
  aiAimTrackRate: 10.0,
  aiReactDelaySec: 0.24,
  aiBodyHalfWidth: 0.28,
  aiCoverMarginAggressive: 0.04,
  aiCoverMarginConservative: 0.36,
  roleModifiersEnabled: true,
  roleCptSpeedMult: 0.94, roleCptFireCd: 0.62, roleCptReloadTime: 1.7, roleCptSuppressBias: 5,
  roleSctSpeedMult: 1.18, roleSctFireCd: 0.54, roleSctReloadTime: 1.4, roleSctSuppressBias: -35,
  roleRflSpeedMult: 1.02, roleRflFireCd: 0.58, roleRflReloadTime: 1.6, roleRflSuppressBias: -15,
  roleHvySpeedMult: 0.80, roleHvyFireCd: 0.26, roleHvyReloadTime: 2.4, roleHvySuppressBias: 38
};
const combatCfg = { ...DEFAULT_COMBAT_CFG };
const toPx = (x, z) => ({ x: (x - bounds.left) * S + WALL, y: (z - bounds.back) * S + WALL });
const toWorld = (px, py) => ({ x: (px - WALL) / S + bounds.left, z: (py - WALL) / S + bounds.back });

// =========================================================================
// SECTION: World Constants, Map Geometry & Dual-FOV Config
// =========================================================================
const FOCUS_HALF_RAD = (40 * Math.PI / 180) * 0.5;   // 40 deg focused cone (precise aiming/fire)
const PERIPH_HALF_RAD = (170 * Math.PI / 180) * 0.5; // 170 deg peripheral cone (instant awareness & head-turn)
const FOCUS_RANGE = 540;
const PERIPH_RANGE = 420;

// 2.5D height constants (meters, matched to 1.22m low covers, 1.83m dummy & combatPose.js)
const LOW_COVER_MAX_H = 2.0;
const WALL_H = 6.0;
const STAND_EYE_H = 1.58;
const KNEEL_EYE_H = 1.36;         // Low-cover kneeling brace eye height (clears 1.22m low cover)
const CROUCH_EYE_H = 0.96;        // Deep crouch hide eye height (below 1.22m low cover)
const STAND_HEAD_H = 1.68;
const KNEEL_HEAD_H = 1.46;
const CROUCH_HEAD_H = 1.10;       // Deep crouch helmet top safely tucked below 1.22m low cover
const STAND_MUZZLE_H = 1.52;
const KNEEL_MUZZLE_H = 1.30;      // Clears 1.22m low cover when kneeling ADS
const CROUCH_MUZZLE_H = 0.88;
const PLAYER_STAND_EYE_H = 1.83;  // Matches CONFIG.move.standHeight
const PLAYER_CROUCH_EYE_H = 1.10; // Matches CONFIG.move.crouchHeight
const PLAYER_STAND_TARGET_H = 1.70;
const PLAYER_CROUCH_TARGET_H = 1.16;
const HEIGHTS = {
  LOW_COVER_MAX_H, WALL_H, STAND_EYE_H, KNEEL_EYE_H, CROUCH_EYE_H,
  STAND_HEAD_H, KNEEL_HEAD_H, CROUCH_HEAD_H, STAND_MUZZLE_H, KNEEL_MUZZLE_H, CROUCH_MUZZLE_H,
  PLAYER_STAND_EYE_H, PLAYER_CROUCH_EYE_H, PLAYER_STAND_TARGET_H, PLAYER_CROUCH_TARGET_H
};

const obstacles = [
  { x: 0, y: 0, w: W, h: WALL, kind: 'wall', height: WALL_H, isHigh: true },
  { x: 0, y: H - WALL, w: W, h: WALL, kind: 'wall', height: WALL_H, isHigh: true },
  { x: 0, y: 0, w: WALL, h: H, kind: 'wall', height: WALL_H, isHigh: true },
  { x: W - WALL, y: 0, w: WALL, h: H, kind: 'wall', height: WALL_H, isHigh: true },
  ...blocks.map((b) => {
    const p = toPx(b.left, b.back);
    const height = b.h ?? WALL_H;
    return { x: p.x, y: p.y, w: b.w * S, h: b.d * S, kind: 'cover', height, isHigh: height >= LOW_COVER_MAX_H };
  })
];

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function lerpAngle(a, b, t) { return a + angleDiff(b, a) * t; }

// Dense cover edge samples + corner nodes (tagged with parent obsId)
const coverNodes = [];
const angleNodes = [];
let nextObsId = 0;
for (const o of obstacles) {
  if (o.kind !== 'cover') continue;
  const obsId = nextObsId++;
  o.obsId = obsId;
  const pad = 19;
  const pushCover = (x, y) => {
    const cx = clamp(x, WALL + 16, W - WALL - 16);
    const cy = clamp(y, WALL + 16, H - WALL - 16);
    for (const other of obstacles) {
      if (cx >= other.x - 10 && cx <= other.x + other.w + 10 && cy >= other.y - 10 && cy <= other.y + other.h + 10) return;
    }
    coverNodes.push({ x: cx, y: cy, obsId, isHigh: o.isHigh, coverHeight: o.height });
  };
  const hSteps = Math.max(2, Math.ceil(o.w / 26));
  for (let i = 0; i <= hSteps; i++) {
    const rx = o.x + (o.w * i) / hSteps;
    pushCover(rx, o.y - pad);
    pushCover(rx, o.y + o.h + pad);
  }
  const vSteps = Math.max(2, Math.ceil(o.h / 26));
  for (let i = 0; i <= vSteps; i++) {
    const ry = o.y + (o.h * i) / vSteps;
    pushCover(o.x - pad, ry);
    pushCover(o.x + o.w + pad, ry);
  }
  const cp = 17;
  angleNodes.push(
    { x: clamp(o.x - cp, WALL + 18, W - WALL - 18), y: clamp(o.y - cp, WALL + 18, H - WALL - 18), obsId },
    { x: clamp(o.x + o.w + cp, WALL + 18, W - WALL - 18), y: clamp(o.y - cp, WALL + 18, H - WALL - 18), obsId },
    { x: clamp(o.x - cp, WALL + 18, W - WALL - 18), y: clamp(o.y + o.h + cp, WALL + 18, H - WALL - 18), obsId },
    { x: clamp(o.x + o.w + cp, WALL + 18, W - WALL - 18), y: clamp(o.y + o.h + cp, WALL + 18, H - WALL - 18), obsId }
  );
}
const coverObstacles = obstacles.filter((o) => o.kind === 'cover');
const highCoverObstacles = coverObstacles.filter((o) => o.isHigh);
const lowCoverObstacles = coverObstacles.filter((o) => !o.isHigh);
const angleNodesByObs = Array.from({ length: nextObsId }, () => []);
for (let i = 0; i < angleNodes.length; i++) {
  angleNodes[i].idx = i;
  angleNodesByObs[angleNodes[i].obsId].push(angleNodes[i]);
}

// Role archetypes: armor/firepower bias directly drives Quick Advance vs Suppressive Advance!
const ROLES = {
  CPT: { label: 'CPT', r: 12, hp: 80, speed: 98, fireCd: 0.62, bulletSpeed: 360, damage: 11, magSize: 10, reloadTime: 1.7, suppressBias: 5 },
  SCT: { label: 'SCT', r: 10.5, hp: 60, speed: 126, fireCd: 0.54, bulletSpeed: 375, damage: 9, magSize: 8, reloadTime: 1.4, suppressBias: -35 },
  RFL: { label: 'RFL', r: 11, hp: 70, speed: 108, fireCd: 0.58, bulletSpeed: 360, damage: 10, magSize: 10, reloadTime: 1.6, suppressBias: -15 },
  HVY: { label: 'HVY', r: 13.5, hp: 120, speed: 80, fireCd: 0.26, bulletSpeed: 330, damage: 7, magSize: 20, reloadTime: 2.4, suppressBias: 38 }
};

// =========================================================================
// SECTION: Geometry, Raycast, Collision & Ally-Aware A* Pathfinding
// =========================================================================
function resolveCircleObstacles(ent) {
  for (const o of obstacles) {
    const cx = clamp(ent.x, o.x, o.x + o.w);
    const cy = clamp(ent.y, o.y, o.y + o.h);
    const dx = ent.x - cx, dy = ent.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < ent.r * ent.r) {
      const d = Math.sqrt(d2);
      if (d > 1e-5) {
        const push = ent.r - d;
        ent.x += (dx / d) * push;
        ent.y += (dy / d) * push;
      } else {
        const l = Math.abs(ent.x - o.x), r = Math.abs(o.x + o.w - ent.x);
        const t = Math.abs(ent.y - o.y), b = Math.abs(o.y + o.h - ent.y);
        const m = Math.min(l, r, t, b);
        if (m === l) ent.x = o.x - ent.r;
        else if (m === r) ent.x = o.x + o.w + ent.r;
        else if (m === t) ent.y = o.y - ent.r;
        else ent.y = o.y + o.h + ent.r;
      }
    }
  }
}

// Zero-allocation unrolled Liang-Barsky slab intersection (eliminates 45M+ temp arrays/4s!)
function segHitsRect(x1, y1, x2, y2, r) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;

  if (dx > -1e-8 && dx < 1e-8) {
    if (x1 < r.x || x1 > r.x + r.w) return -1;
  } else {
    const invDx = 1 / dx;
    let ta = (r.x - x1) * invDx;
    let tb = (r.x + r.w - x1) * invDx;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }

  if (dy > -1e-8 && dy < 1e-8) {
    if (y1 < r.y || y1 > r.y + r.h) return -1;
  } else {
    const invDy = 1 / dy;
    let ta = (r.y - y1) * invDy;
    let tb = (r.y + r.h - y1) * invDy;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  return t0;
}

// Fast zero-allocation 2.5D height-aware slab intersection against a cover/wall rect
function segHitsRect3D(x1, y1, z1, x2, y2, z2, r) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;

  if (dx > -1e-8 && dx < 1e-8) {
    if (x1 < r.x || x1 > r.x + r.w) return -1;
  } else {
    const invDx = 1 / dx;
    let ta = (r.x - x1) * invDx;
    let tb = (r.x + r.w - x1) * invDx;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }

  if (dy > -1e-8 && dy < 1e-8) {
    if (y1 < r.y || y1 > r.y + r.h) return -1;
  } else {
    const invDy = 1 / dy;
    let ta = (r.y - y1) * invDy;
    let tb = (r.y + r.h - y1) * invDy;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }

  const obsH = r.height ?? WALL_H;
  const dz = z2 - z1;
  if (z1 + dz * t0 > obsH && z1 + dz * t1 > obsH) return -1;
  return t0;
}

// Fast zero-allocation boolean LOS check against interior covers (early-out on first hit!)
// 2D version is strictly for physical walkability / movement / acoustics.
function rayHitsCover(x1, y1, x2, y2) {
  for (let i = 0; i < coverObstacles.length; i++) {
    if (segHitsRect(x1, y1, x2, y2, coverObstacles[i]) >= 0) return true;
  }
  return false;
}

function rayHitsHighCover(x1, y1, x2, y2) {
  for (let i = 0; i < highCoverObstacles.length; i++) {
    if (segHitsRect(x1, y1, x2, y2, highCoverObstacles[i]) >= 0) return true;
  }
  return false;
}

function raycastHighCoverObstacles(x1, y1, x2, y2) {
  let bestT = 1, hit = false, hitObs = null;
  for (let i = 0; i < highCoverObstacles.length; i++) {
    const o = highCoverObstacles[i];
    const t = segHitsRect(x1, y1, x2, y2, o);
    if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
  }
  return { hit, t: bestT, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, obs: hitObs };
}

let _lastHitObs = null;
function rayHitsLowCover3D(x1, y1, z1, x2, y2, z2) {
  _lastHitObs = null;
  let bestT = 1;
  for (let i = 0; i < lowCoverObstacles.length; i++) {
    const o = lowCoverObstacles[i];
    const t = segHitsRect3D(x1, y1, z1, x2, y2, z2, o);
    if (t >= 0 && t < bestT) { bestT = t; _lastHitObs = o; }
  }
  return _lastHitObs !== null;
}

function rayHitsHighCoverObs(x1, y1, x2, y2) {
  _lastHitObs = null;
  let bestT = 1;
  for (let i = 0; i < highCoverObstacles.length; i++) {
    const o = highCoverObstacles[i];
    const t = segHitsRect(x1, y1, x2, y2, o);
    if (t >= 0 && t < bestT) { bestT = t; _lastHitObs = o; }
  }
  return _lastHitObs !== null;
}

function rayHitsCover3D(x1, y1, z1, x2, y2, z2) {
  for (let i = 0; i < highCoverObstacles.length; i++) {
    if (segHitsRect(x1, y1, x2, y2, highCoverObstacles[i]) >= 0) return true;
  }
  if (z1 > LOW_COVER_MAX_H && z2 > LOW_COVER_MAX_H) return false;
  for (let i = 0; i < lowCoverObstacles.length; i++) {
    if (segHitsRect3D(x1, y1, z1, x2, y2, z2, lowCoverObstacles[i]) >= 0) return true;
  }
  return false;
}

function raycastCoverObstacles3D(x1, y1, z1, x2, y2, z2) {
  let bestT = 1, hit = false, hitObs = null;
  for (let i = 0; i < highCoverObstacles.length; i++) {
    const o = highCoverObstacles[i];
    const t = segHitsRect(x1, y1, x2, y2, o);
    if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
  }
  if (!(z1 > LOW_COVER_MAX_H && z2 > LOW_COVER_MAX_H)) {
    for (let i = 0; i < lowCoverObstacles.length; i++) {
      const o = lowCoverObstacles[i];
      const t = segHitsRect3D(x1, y1, z1, x2, y2, z2, o);
      if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
    }
  }
  return { hit, t: bestT, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, z: z1 + (z2 - z1) * bestT, obs: hitObs };
}

function raycastObstacles3D(x1, y1, z1, x2, y2, z2) {
  let bestT = 1, hit = false, hitObs = null;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const t = segHitsRect3D(x1, y1, z1, x2, y2, z2, o);
    if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
  }
  return { hit, t: bestT, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, z: z1 + (z2 - z1) * bestT, obs: hitObs };
}

function rayHitsVision3D(x1, y1, z1, x2, y2, z2) {
  return rayHitsCover3D(x1, y1, z1, x2, y2, z2) || segHitsSmoke(x1, y1, x2, y2);
}

function raycastVision3D(x1, y1, z1, x2, y2, z2) {
  const ray = raycastObstacles3D(x1, y1, z1, x2, y2, z2);
  if (ray.hit) return ray;
  if (segHitsSmoke(x1, y1, x2, y2)) {
    return { hit: true, t: 0.5, x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5, z: (z1 + z2) * 0.5, obs: null, smoke: true };
  }
  return ray;
}

function getSoldierEyeH(s) {
  const c = clamp(s?.crouch || 0, 0, 1);
  if (c <= 0.45) return STAND_EYE_H + (KNEEL_EYE_H - STAND_EYE_H) * (c / 0.45);
  return KNEEL_EYE_H + (CROUCH_EYE_H - KNEEL_EYE_H) * ((c - 0.45) / 0.55);
}
function getSoldierMuzzleH(s) {
  if (s?.stance === 'kneel') return KNEEL_MUZZLE_H;
  const c = clamp(s?.crouch || 0, 0, 1);
  if (c > 0.65) return CROUCH_MUZZLE_H;
  if (c > 0.25) return KNEEL_MUZZLE_H;
  return STAND_MUZZLE_H;
}
function getPlayerTargetH() {
  if (player && player.eyeY != null) return Math.max(1.05, player.eyeY - 0.12);
  return (player && player.crouch > 0.5) ? PLAYER_CROUCH_TARGET_H : PLAYER_STAND_TARGET_H;
}
function getThreatEyeH() {
  // Conservative: when player isn't actively spotted, assume they can stand and shoot over low cover!
  if (squad && squad.some((s) => s.alive && s.canSee) && player) {
    return player.eyeY != null ? player.eyeY : (player.crouch > 0.5 ? PLAYER_CROUCH_EYE_H : PLAYER_STAND_EYE_H);
  }
  return PLAYER_STAND_EYE_H;
}
function isObsHigh(obsId) {
  return obsId >= 0 && obsId < coverObstacles.length ? !!coverObstacles[obsId].isHigh : false;
}

// =========================================================================
// ==== SECTION: Armor Weight, FOV Penalty & 3D Bounding-Box Cover Helpers ====
// =========================================================================
function getArmorWeightCoeff(tier) {
  switch (tier) {
    case 'juggernaut': return clamp(combatCfg.armorWeightJuggernaut, 0.15, 1.5);
    case 'superHeavy': return clamp(combatCfg.armorWeightSuperHeavy, 0.15, 1.5);
    case 'heavy': return clamp(combatCfg.armorWeightHeavy, 0.15, 1.5);
    case 'medium': return clamp(combatCfg.armorWeightMedium, 0.15, 1.5);
    case 'light': return clamp(combatCfg.armorWeightLight, 0.15, 1.5);
    default: return clamp(combatCfg.armorWeightUltraLight, 0.15, 1.5);
  }
}

function getArmorCapabilities(tier) {
  const isJug = tier === 'juggernaut';
  const isSup = tier === 'superHeavy';
  const isHeavy = tier === 'heavy';
  return {
    tier: tier || 'ultraLight',
    weightCoeff: getArmorWeightCoeff(tier),
    canSprint: !(isHeavy || isSup || isJug),
    canCrouch: !isJug,
    canAds: !isJug,
    canTactical: !(isSup || isJug)
  };
}

function getEffectiveRoleCfg(roleKey, baseCfg) {
  if (!combatCfg.roleModifiersEnabled) {
    return {
      ...baseCfg,
      speed: Math.max(0.5, combatCfg.aiBaseSpeed) * S,
      fireCd: 0.56,
      reloadTime: 1.65,
      suppressBias: 0
    };
  }
  const key = roleKey === 'CPT' ? 'Cpt' : roleKey === 'SCT' ? 'Sct' : roleKey === 'HVY' ? 'Hvy' : 'Rfl';
  const speedMult = combatCfg[`role${key}SpeedMult`] ?? 1;
  return {
    ...baseCfg,
    speed: Math.max(0.5, combatCfg.aiBaseSpeed * speedMult) * S,
    fireCd: Math.max(0.08, combatCfg[`role${key}FireCd`] ?? baseCfg.fireCd),
    reloadTime: Math.max(0.4, combatCfg[`role${key}ReloadTime`] ?? baseCfg.reloadTime),
    suppressBias: combatCfg[`role${key}SuppressBias`] ?? baseCfg.suppressBias
  };
}

function refreshSoldierParams(e) {
  if (!e) return;
  const prof = e.armorProfile || { tier: 'ultraLight', helmetGrade: 0, hasVisor: false, isIronShieldHead: false, hasHeavyVisor: false };
  const caps = getArmorCapabilities(prof.tier);
  e.armor = caps;
  const baseCfg = e.baseCfg || ROLES[e.role] || ROLES.RFL;
  const eff = getEffectiveRoleCfg(e.role, baseCfg);
  eff.speed *= caps.weightCoeff;
  e.cfg = eff;
  e.effCfg = eff;
  const basePeriph = clamp(combatCfg.basePeriphFovDeg, 30, 340);
  const baseFocus = clamp(combatCfg.baseFocusFovDeg, 10, 140);
  let periphDeg = basePeriph;
  let focusDeg = baseFocus;
  if (prof.isIronShieldHead) {
    periphDeg = clamp(combatCfg.heavyShieldPeriphFovDeg, 20, 300);
    focusDeg = clamp(combatCfg.heavyShieldFocusFovDeg, 10, 120);
  } else if (prof.hasHeavyVisor) {
    periphDeg = Math.max(30, basePeriph - Math.max(0, combatCfg.heavyHelmetPeriphLossDeg));
    focusDeg = baseFocus;
  }
  e.periphHalfRad = (periphDeg * Math.PI / 180) * 0.5;
  e.focusHalfRad = (focusDeg * Math.PI / 180) * 0.5;
  tune.reactDelay = Math.max(0, combatCfg.aiReactDelaySec);
}

function getSoldierHideStance(e) {
  return (e && e.armor && !e.armor.canCrouch) ? 'stand' : 'crouch';
}

function getSoldierBodyHalfWidthPx(e) {
  const tier = e?.armor?.tier || 'ultraLight';
  const extra = tier === 'juggernaut' ? 0.05 : (tier === 'superHeavy' || tier === 'heavy' ? 0.03 : 0);
  return Math.max(0.14, (combatCfg.aiBodyHalfWidth || 0.28) + extra) * S;
}

function getSoldierCoverMarginPx(e) {
  const agg = clamp(1 - (e?.suppression || 0), 0, 1);
  const mAgg = Math.max(0, combatCfg.aiCoverMarginAggressive ?? 0.04);
  const mCon = Math.max(mAgg, combatCfg.aiCoverMarginConservative ?? 0.36);
  return (mCon + (mAgg - mCon) * agg) * S;
}

function getSoldierCoverHalfWidthPx(e) {
  return getSoldierBodyHalfWidthPx(e) + getSoldierCoverMarginPx(e);
}

function getStanceHeights(stance) {
  if (stance === 'stand') return { topH: STAND_HEAD_H, midH: 1.05 };
  if (stance === 'kneel') return { topH: KNEEL_HEAD_H, midH: 0.90 };
  return { topH: CROUCH_HEAD_H, midH: 0.62 };
}

function isBBoxHiddenFrom(x, y, tx, ty, threatH = PLAYER_STAND_EYE_H, stance = 'crouch', halfWidthPx = 0.35 * S, bodyHalfPx = 0.28 * S) {
  const { topH, midH } = getStanceHeights(stance);
  const dx = tx - x, dy = ty - y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return false;
  const fx = dx / dist, fy = dy / dist;
  const rx = -fy, ry = fx;
  // Check center, left edge, right edge at top & mid height, plus front edge toward threat at top height
  if (!rayHitsCover3D(tx, ty, threatH, x, y, topH)) return false;
  if (!rayHitsCover3D(tx, ty, threatH, x, y, midH)) return false;
  if (halfWidthPx > 1) {
    const lx = x - rx * halfWidthPx, ly = y - ry * halfWidthPx;
    const rxx = x + rx * halfWidthPx, ryy = y + ry * halfWidthPx;
    if (!rayHitsCover3D(tx, ty, threatH, lx, ly, topH)) return false;
    if (!rayHitsCover3D(tx, ty, threatH, lx, ly, midH)) return false;
    if (!rayHitsCover3D(tx, ty, threatH, rxx, ryy, topH)) return false;
    if (!rayHitsCover3D(tx, ty, threatH, rxx, ryy, midH)) return false;
  }
  const fPx = Math.min(bodyHalfPx, dist * 0.45);
  if (fPx > 1 && !rayHitsCover3D(tx, ty, threatH, x + fx * fPx, y + fy * fPx, topH)) return false;
  return true;
}

function evaluateCoverSafetyBBox(x, y, threatX, threatY, frontiers = null, stance = 'crouch', halfWidthPx = 0.35 * S, bodyHalfPx = 0.28 * S) {
  const threatH = PLAYER_STAND_EYE_H;
  if (!isBBoxHiddenFrom(x, y, threatX, threatY, threatH, stance, halfWidthPx, bodyHalfPx)) return 0;
  const pts = frontiers || worldModel.frontiers || [];
  for (let i = 0; i < pts.length; i++) {
    const f = pts[i];
    const fx = f.aimX ?? f.x, fy = f.aimY ?? f.y;
    const dx = x - fx, dy = y - fy;
    if (dx * dx + dy * dy < 1444) return 0;
    if (!isBBoxHiddenFrom(x, y, fx, fy, threatH, stance, halfWidthPx, bodyHalfPx)) return 1;
  }
  return 2;
}

function refineBBoxTuckSpot(x, y, obsId, threatX, threatY, frontiers, stance, halfWidthPx, bodyHalfPx, bot = null) {
  const threatH = PLAYER_STAND_EYE_H;
  if (isBBoxHiddenFrom(x, y, threatX, threatY, threatH, stance, halfWidthPx, bodyHalfPx)) {
    const saf = evaluateCoverSafetyBBox(x, y, threatX, threatY, frontiers, stance, halfWidthPx, bodyHalfPx);
    if (saf >= 2 || (saf === 1 && !(frontiers && frontiers.length))) return { x, y, safety: saf, obsId };
  }
  const obs = (obsId >= 0 && obsId < coverObstacles.length) ? coverObstacles[obsId] : null;
  if (!obs) {
    const saf = evaluateCoverSafetyBBox(x, y, threatX, threatY, frontiers, stance, halfWidthPx, bodyHalfPx);
    return saf >= 1 ? { x, y, safety: saf, obsId } : null;
  }
  const cx = obs.x + obs.w * 0.5, cy = obs.y + obs.h * 0.5;
  // Direction from threat toward cover center gives the shadow centerline to tuck toward
  const tx = cx - threatX, ty = cy - threatY;
  const tLen = Math.hypot(tx, ty) || 1;
  const awayX = tx / tLen, awayY = ty / tLen;
  const stepPx = 0.28 * S;
  let best = null, bestSaf = -1, bestDist = Infinity;
  const curSaf = evaluateCoverSafetyBBox(x, y, threatX, threatY, frontiers, stance, halfWidthPx, bodyHalfPx);
  if (curSaf >= 1) { best = { x, y, safety: curSaf, obsId }; bestSaf = curSaf; bestDist = 0; }

  const dirs = [];
  // Primary: slide along tangent toward cover centerline behind obstacle
  const tangX = (cx - x), tangY = (cy - y);
  const tangLen = Math.hypot(tangX, tangY);
  if (tangLen > 2) dirs.push([tangX / tangLen, tangY / tangLen]);
  // Secondary: project onto nearest rect edge slide (horizontal / vertical) + pull deeper away from threat
  dirs.push([Math.sign(cx - x) || awayX, 0], [0, Math.sign(cy - y) || awayY], [awayX, awayY]);
  for (const [dx, dy] of dirs) {
    const dl = Math.hypot(dx, dy);
    if (dl < 1e-4) continue;
    const ux = dx / dl, uy = dy / dl;
    for (let step = 1; step <= 6; step++) {
      const px = clamp(x + ux * stepPx * step, WALL + 16, W - WALL - 16);
      const py = clamp(y + uy * stepPx * step, WALL + 16, H - WALL - 16);
      if (!isPointClearOfObstacles(px, py, 10)) continue;
      if (bot) {
        let crowded = false;
        for (let si = 0; si < squad.length; si++) {
          const o = squad[si];
          if (o === bot || !o.alive) continue;
          const ox = o.x - px, oy = o.y - py;
          if (ox * ox + oy * oy < 484) { crowded = true; break; }
        }
        if (crowded) continue;
      }
      if (!isStepClear(x, y, px, py, 8)) break;
      const saf = evaluateCoverSafetyBBox(px, py, threatX, threatY, frontiers, stance, halfWidthPx, bodyHalfPx);
      if (saf <= 0) continue;
      const moved = stepPx * step;
      if (saf > bestSaf || (saf === bestSaf && moved < bestDist)) {
        best = { x: px, y: py, safety: saf, obsId };
        bestSaf = saf;
        bestDist = moved;
        if (saf === 2) return best;
      }
    }
  }
  return best;
}

function setCombatConfig(next) {
  if (!next || typeof next !== 'object') return;
  let changed = false;
  for (const k of Object.keys(DEFAULT_COMBAT_CFG)) {
    if (Object.hasOwn(next, k) && typeof next[k] === typeof DEFAULT_COMBAT_CFG[k]) {
      if (typeof next[k] === 'number' && !Number.isFinite(next[k])) continue;
      if (combatCfg[k] !== next[k]) { combatCfg[k] = next[k]; changed = true; }
    }
  }
  if (changed && squad) {
    for (const s of squad) refreshSoldierParams(s);
  }
}

function setUnitArmor(i, profile) {
  const e = squad && squad[i];
  if (!e || !profile) return;
  const prev = e.armorProfile;
  if (prev && prev.tier === profile.tier && prev.isIronShieldHead === profile.isIronShieldHead &&
      prev.hasHeavyVisor === profile.hasHeavyVisor && prev.helmetGrade === profile.helmetGrade &&
      prev.hasVisor === profile.hasVisor) return;
  e.armorProfile = { ...profile };
  refreshSoldierParams(e);
}

function raycastCoverObstacles(x1, y1, x2, y2) {
  let bestT = 1, hit = false, hitObs = null;
  for (let i = 0; i < coverObstacles.length; i++) {
    const o = coverObstacles[i];
    const t = segHitsRect(x1, y1, x2, y2, o);
    if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
  }
  return { hit, t: bestT, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, obs: hitObs };
}

function raycastObstacles(x1, y1, x2, y2) {
  let bestT = 1, hit = false, hitObs = null;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const t = segHitsRect(x1, y1, x2, y2, o);
    if (t >= 0 && t < bestT) { bestT = t; hit = true; hitObs = o; }
  }
  return { hit, t: bestT, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, obs: hitObs };
}

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1, vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / len2, 0, 1);
  return Math.hypot(px - (x1 + vx * t), py - (y1 + vy * t));
}

function segHitsSmoke(x1, y1, x2, y2) {
  if (smokes.length === 0) return false;
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    if (distPointToSegment(s.x, s.y, x1, y1, x2, y2) <= s.r * 0.92) return true;
  }
  return false;
}

function rayHitsVision(x1, y1, x2, y2) {
  return rayHitsCover(x1, y1, x2, y2) || segHitsSmoke(x1, y1, x2, y2);
}

function raycastVision(x1, y1, x2, y2) {
  const ray = raycastObstacles(x1, y1, x2, y2);
  if (ray.hit) return ray;
  if (segHitsSmoke(x1, y1, x2, y2)) {
    return { hit: true, t: 0.5, x: (x1 + x2) * 0.5, y: (y1 + y2) * 0.5, obs: null, smoke: true };
  }
  return ray;
}

function hasNearbyCover(x, y, maxDist = 48) {
  const maxD2 = maxDist * maxDist;
  for (let i = 0; i < coverObstacles.length; i++) {
    const o = coverObstacles[i];
    const dx = x - clamp(x, o.x, o.x + o.w);
    const dy = y - clamp(y, o.y, o.y + o.h);
    if (dx * dx + dy * dy <= maxD2) return true;
  }
  return false;
}

function nearestCoverObsId(x, y) {
  let bestId = -1, minD2 = Infinity;
  for (let i = 0; i < coverObstacles.length; i++) {
    const o = coverObstacles[i];
    const dx = x - clamp(x, o.x, o.x + o.w);
    const dy = y - clamp(y, o.y, o.y + o.h);
    const d2 = dx * dx + dy * dy;
    if (d2 < minD2) { minD2 = d2; bestId = o.obsId; }
  }
  return bestId;
}

function countCoverLayersBetween(x1, y1, x2, y2) {
  let count = 0;
  for (let i = 0; i < coverObstacles.length; i++) {
    if (segHitsRect(x1, y1, x2, y2, coverObstacles[i]) >= 0) count++;
  }
  return count;
}

function pointBlocksFiringSegment(px, py, x1, y1, x2, y2, clearance = 22) {
  const vx = x2 - x1, vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-4) return false;
  const t = ((px - x1) * vx + (py - y1) * vy) / len2;
  // Strictly IN FRONT of shooter and BEFORE target (a standby buddy BEHIND you never blocks your barrel!)
  if (t <= 0.04 || t >= 0.98) return false;
  const projX = x1 + vx * t, projY = y1 + vy * t;
  if (Math.hypot(projX - x1, projY - y1) < 12) return false;
  return Math.hypot(px - projX, py - projY) < clearance;
}

function findAllyInLineOfFire(shooter, x1, y1, x2, y2, margin = 10) {
  for (const ally of squad) {
    if (ally === shooter || !ally.alive) continue;
    if (pointBlocksFiringSegment(ally.x, ally.y, x1, y1, x2, y2, ally.r + margin)) return ally;
  }
  return null;
}

function resolveSoldierCollisions() {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < squad.length; i++) {
      const a = squad[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < squad.length; j++) {
        const b = squad[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minDist = a.r + b.r + 4;
        if (d < minDist) {
          const nx = d > 1e-4 ? dx / d : 1, ny = d > 1e-4 ? dy / d : 0;
          const push = (minDist - d) * 0.5;
          // Stationary HOLD_ANGLE holders (and active RELIEF_TAKEOVER over its swap partner) stay rooted; other yields
          const isSwap = (a.task.swapPartnerId && a.task.swapPartnerId === b.id) || (b.task.swapPartnerId && b.task.swapPartnerId === a.id);
          const aRoot = (a.task.type === 'HOLD_ANGLE' && a.stationary) || (isSwap && a.task.type === 'HOLD_ANGLE');
          const bRoot = (b.task.type === 'HOLD_ANGLE' && b.stationary) || (isSwap && b.task.type === 'HOLD_ANGLE');
          if (aRoot && !bRoot) { b.x += nx * push * 2; b.y += ny * push * 2; }
          else if (bRoot && !aRoot) { a.x -= nx * push * 2; a.y -= ny * push * 2; }
          else { a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push; }
          resolveCircleObstacles(a);
          resolveCircleObstacles(b);
        }
      }
    }
  }
}

// Grid A* (20px cells) with ally-fireline avoidance (routes BEHIND holding teammates!)
const NAV_CELL = 20;
const NAV_COLS = Math.ceil(W / NAV_CELL);
const NAV_ROWS = Math.ceil(H / NAV_CELL);
const navBlocked = new Uint8Array(NAV_COLS * NAV_ROWS);
for (let r = 0; r < NAV_ROWS; r++) {
  for (let c = 0; c < NAV_COLS; c++) {
    const cx = c * NAV_CELL + NAV_CELL * 0.5, cy = r * NAV_CELL + NAV_CELL * 0.5;
    let blocked = false;
    for (const o of obstacles) {
      if (cx >= o.x - 11 && cx <= o.x + o.w + 11 && cy >= o.y - 11 && cy <= o.y + o.h + 11) { blocked = true; break; }
    }
    navBlocked[r * NAV_COLS + c] = blocked ? 1 : 0;
  }
}

function nearestWalkableCell(col, row) {
  col = clamp(col, 0, NAV_COLS - 1);
  row = clamp(row, 0, NAV_ROWS - 1);
  if (!navBlocked[row * NAV_COLS + col]) return { c: col, r: row };
  for (let rad = 1; rad <= 4; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const nc = col + dc, nr = row + dr;
        if (nc >= 0 && nc < NAV_COLS && nr >= 0 && nr < NAV_ROWS && !navBlocked[nr * NAV_COLS + nc]) return { c: nc, r: nr };
      }
    }
  }
  return { c: col, r: row };
}

const ASTAR_DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];

const ROLE_PRIORITY_TIE = { CPT: 4, HVY: 3, 'RFL-1': 2, 'RFL-2': 1, SCT: 0 };
const moveBlackboard = new Map();
const NAV_TOTAL = NAV_COLS * NAV_ROWS;
const tempGrid = new Float32Array(NAV_TOTAL).fill(0.05);
const crouchTempGrid = new Float32Array(NAV_TOTAL).fill(0.05);
const penumbraGrid = new Uint8Array(NAV_TOTAL);
const crouchPenumbraGrid = new Uint8Array(NAV_TOTAL);
const bulletHeatGrid = new Float32Array(NAV_TOTAL);

// Cached per-cell visibility/safety tables (populated ONCE per computeTemperatureField pass!)
const cellBeliefBlockObs = new Int8Array(NAV_TOTAL).fill(-1);
const cellSafetyGrid = new Uint8Array(NAV_TOTAL);
const cellStandSafety = new Uint8Array(NAV_TOTAL);
const cellCrouchSafety = new Uint8Array(NAV_TOTAL);
const cellCoverType = new Uint8Array(NAV_TOTAL); // 0=exposed, 1=low-cover crouch-only, 2=high-cover full
const cellSeesAnyTarget = new Uint8Array(NAV_TOTAL);
const coverNodeSafety = new Uint8Array(coverNodes.length);
const coverNodeStandSafety = new Uint8Array(coverNodes.length);
const coverNodeCrouchSafety = new Uint8Array(coverNodes.length);
const tempUnseenMask = new Uint8Array(NAV_TOTAL);
const tempNearUnseenMask = new Uint8Array(NAV_TOTAL);
const tempFieldThreat = { x: -999, y: -999, valid: false };
let tempMapDirty = true;
let lastPatrolTempRender = -99;
let lastPatrolPlayerX = -999, lastPatrolPlayerY = -999;

function getCoverNodeSafety(ni, threatX, threatY, frontiers, stance = 'crouch') {
  if (tempFieldThreat.valid && Math.abs(threatX - tempFieldThreat.x) + Math.abs(threatY - tempFieldThreat.y) < 4) {
    return stance === 'stand' ? coverNodeStandSafety[ni] : coverNodeCrouchSafety[ni];
  }
  const n = coverNodes[ni];
  return evaluateCoverSafety(n.x, n.y, threatX, threatY, frontiers, stance);
}

function isPointClearOfObstacles(px, py, clearance = 11) {
  if (px < WALL + clearance || px > W - WALL - clearance || py < WALL + clearance || py > H - WALL - clearance) return false;
  for (let i = 0; i < coverObstacles.length; i++) {
    const o = coverObstacles[i];
    if (px >= o.x - clearance && px <= o.x + o.w + clearance && py >= o.y - clearance && py <= o.y + o.h + clearance) return false;
  }
  return true;
}

function isSegmentWalkable(x1, y1, x2, y2, clearance = 10) {
  if (!isPointClearOfObstacles(x2, y2, clearance)) return false;
  if (rayHitsCover(x1, y1, x2, y2)) return false;
  for (let k = 1; k <= 4; k++) {
    const t = k * 0.2;
    if (!isPointClearOfObstacles(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, clearance)) return false;
  }
  return true;
}

function isStepClear(x1, y1, x2, y2, clearance = 10) {
  if (rayHitsCover(x1, y1, x2, y2)) return false;
  for (let k = 1; k <= 3; k++) {
    const t = k * 0.25;
    const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (px >= o.x - clearance && px <= o.x + o.w + clearance && py >= o.y - clearance && py <= o.y + o.h + clearance) return false;
    }
  }
  return true;
}

// Precomputed STATIC nav-grid geometry tables (computed ONCE at page load -> 0ms at runtime!)
const staticNearCover40 = new Uint8Array(NAV_TOTAL);
const staticNearCover28 = new Uint8Array(NAV_TOTAL);
const staticNearestObs = new Int8Array(NAV_TOTAL);
const staticClearEdges = new Array(NAV_TOTAL);
for (let r = 0; r < NAV_ROWS; r++) {
  const sy = r * NAV_CELL + NAV_CELL * 0.5;
  for (let c = 0; c < NAV_COLS; c++) {
    const idx = r * NAV_COLS + c;
    const sx = c * NAV_CELL + NAV_CELL * 0.5;
    staticNearCover40[idx] = hasNearbyCover(sx, sy, 40) ? 1 : 0;
    staticNearCover28[idx] = hasNearbyCover(sx, sy, 28) ? 1 : 0;
    staticNearestObs[idx] = nearestCoverObsId(sx, sy);
    if (navBlocked[idx]) { staticClearEdges[idx] = null; continue; }
    const edges = [];
    for (let dr = -2; dr <= 2; dr++) {
      const pr = r + dr;
      if (pr < 0 || pr >= NAV_ROWS) continue;
      for (let dc = -2; dc <= 2; dc++) {
        if (dc === 0 && dr === 0) continue;
        const pc = c + dc;
        if (pc < 0 || pc >= NAV_COLS) continue;
        const pIdx = pr * NAV_COLS + pc;
        if (navBlocked[pIdx]) continue;
        const px = pc * NAV_CELL + NAV_CELL * 0.5, py = pr * NAV_CELL + NAV_CELL * 0.5;
        const dist = Math.hypot(px - sx, py - sy);
        if (dist < 19 || dist > 46) continue;
        if (isStepClear(sx, sy, px, py, 10)) edges.push(pIdx, dist);
      }
    }
    staticClearEdges[idx] = edges;
  }
}

// Reusable module-level buffers & binary min-heap for zero-GC O(log N) A* / Dijkstra / Wavefront!
const _heapNodes = new Int32Array(NAV_TOTAL * 4);
const _heapKeys = new Float32Array(NAV_TOTAL * 4);
let _heapSize = 0;
function _heapPush(node, key) {
  let i = _heapSize++;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (_heapKeys[p] <= key) break;
    _heapNodes[i] = _heapNodes[p];
    _heapKeys[i] = _heapKeys[p];
    i = p;
  }
  _heapNodes[i] = node;
  _heapKeys[i] = key;
}
function _heapPop() {
  const top = _heapNodes[0];
  const lastIdx = --_heapSize;
  if (lastIdx > 0) {
    const node = _heapNodes[lastIdx];
    const key = _heapKeys[lastIdx];
    let i = 0;
    const half = lastIdx >> 1;
    while (i < half) {
      let child = (i << 1) + 1;
      const right = child + 1;
      if (right < lastIdx && _heapKeys[right] < _heapKeys[child]) child = right;
      if (key <= _heapKeys[child]) break;
      _heapNodes[i] = _heapNodes[child];
      _heapKeys[i] = _heapKeys[child];
      i = child;
    }
    _heapNodes[i] = node;
    _heapKeys[i] = key;
  }
  return top;
}

const _allyPenGrid = new Float32Array(NAV_TOTAL);
const _astarG = new Float32Array(NAV_TOTAL);
const _astarCame = new Int32Array(NAV_TOTAL);
const _astarClosed = new Uint8Array(NAV_TOTAL);
const _dijkCost = new Float32Array(NAV_TOTAL);
const _dijkExp = new Float32Array(NAV_TOTAL);
const _dijkPeak = new Float32Array(NAV_TOTAL);
const _dijkClosed = new Uint8Array(NAV_TOTAL);
const _waveDist = new Float32Array(NAV_TOTAL);
const _waveCame = new Int32Array(NAV_TOTAL);
const _waveVis = new Uint8Array(NAV_TOTAL);
const _seedDist = new Float32Array(NAV_TOTAL);
const _seedVis = new Uint8Array(NAV_TOTAL);

// Stamp ally crowding & firing-line penalties onto a reusable grid ONCE per soldier (replaces per-edge nested loops!)
function buildAllyPenaltyGrid(ignoreBot) {
  _allyPenGrid.fill(0);
  if (!squad || squad.length === 0) return;
  const selfPri = ignoreBot ? (moveBlackboard.get(ignoreBot.id)?.priority ?? 50) : 0;

  const stampDisc = (cx, cy, rad, pen) => {
    const r2 = rad * rad;
    const c0 = clamp(Math.floor((cx - rad) / NAV_CELL), 0, NAV_COLS - 1);
    const c1 = clamp(Math.floor((cx + rad) / NAV_CELL), 0, NAV_COLS - 1);
    const r0 = clamp(Math.floor((cy - rad) / NAV_CELL), 0, NAV_ROWS - 1);
    const r1 = clamp(Math.floor((cy + rad) / NAV_CELL), 0, NAV_ROWS - 1);
    for (let r = r0; r <= r1; r++) {
      const wy = r * NAV_CELL + NAV_CELL * 0.5;
      const dy = wy - cy, dy2 = dy * dy;
      const rowOff = r * NAV_COLS;
      for (let c = c0; c <= c1; c++) {
        const wx = c * NAV_CELL + NAV_CELL * 0.5;
        const dx = wx - cx;
        if (dx * dx + dy2 < r2) _allyPenGrid[rowOff + c] += pen;
      }
    }
  };

  const ignoreSwapReloaderId = (ignoreBot && ignoreBot.task && ignoreBot.task.intent === 'RELIEF_TAKEOVER')
    ? ignoreBot.task.relievingFor
    : null;
  for (let si = 0; si < squad.length; si++) {
    const o = squad[si];
    if (o === ignoreBot || !o.alive) continue;
    if (ignoreSwapReloaderId && o.id === ignoreSwapReloaderId && o.task.type === 'COVER_RELOAD') continue;
    stampDisc(o.x, o.y, 28, 4.2);

    const oIntent = moveBlackboard.get(o.id);
    if (oIntent && oIntent.horizonPts.length > 1 && oIntent.priority >= selfPri - 2) {
      const hpts = oIntent.horizonPts;
      // Compute tight bbox of horizonPts
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let k = 1; k < hpts.length; k++) {
        if (hpts[k].x < minX) minX = hpts[k].x;
        if (hpts[k].x > maxX) maxX = hpts[k].x;
        if (hpts[k].y < minY) minY = hpts[k].y;
        if (hpts[k].y > maxY) maxY = hpts[k].y;
      }
      const c0 = clamp(Math.floor((minX - 24) / NAV_CELL), 0, NAV_COLS - 1);
      const c1 = clamp(Math.floor((maxX + 24) / NAV_CELL), 0, NAV_COLS - 1);
      const r0 = clamp(Math.floor((minY - 24) / NAV_CELL), 0, NAV_ROWS - 1);
      const r1 = clamp(Math.floor((maxY + 24) / NAV_CELL), 0, NAV_ROWS - 1);
      for (let r = r0; r <= r1; r++) {
        const wy = r * NAV_CELL + NAV_CELL * 0.5;
        const rowOff = r * NAV_COLS;
        for (let c = c0; c <= c1; c++) {
          const wx = c * NAV_CELL + NAV_CELL * 0.5;
          for (let k = 1; k < hpts.length; k++) {
            const dx = wx - hpts[k].x, dy = wy - hpts[k].y;
            if (dx * dx + dy * dy < 576) { _allyPenGrid[rowOff + c] += 3.4; break; }
          }
        }
      }
    } else if (o.path && o.path.length) {
      const lim = Math.min(o.path.length, 5);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let k = 0; k < lim; k++) {
        if (o.path[k].x < minX) minX = o.path[k].x;
        if (o.path[k].x > maxX) maxX = o.path[k].x;
        if (o.path[k].y < minY) minY = o.path[k].y;
        if (o.path[k].y > maxY) maxY = o.path[k].y;
      }
      const c0 = clamp(Math.floor((minX - 22) / NAV_CELL), 0, NAV_COLS - 1);
      const c1 = clamp(Math.floor((maxX + 22) / NAV_CELL), 0, NAV_COLS - 1);
      const r0 = clamp(Math.floor((minY - 22) / NAV_CELL), 0, NAV_ROWS - 1);
      const r1 = clamp(Math.floor((maxY + 22) / NAV_CELL), 0, NAV_ROWS - 1);
      for (let r = r0; r <= r1; r++) {
        const wy = r * NAV_CELL + NAV_CELL * 0.5;
        const rowOff = r * NAV_COLS;
        for (let c = c0; c <= c1; c++) {
          const wx = c * NAV_CELL + NAV_CELL * 0.5;
          for (let k = 0; k < lim; k++) {
            const dx = wx - o.path[k].x, dy = wy - o.path[k].y;
            if (dx * dx + dy * dy < 484) { _allyPenGrid[rowOff + c] += 2.4; break; }
          }
        }
      }
    }

    if ((o.task.type === 'HOLD_ANGLE' || o.task.type === 'ADVANCE_SUPPRESS') && o.aimDebug) {
      const ax = o.aimDebug.x, ay = o.aimDebug.y;
      const c0 = clamp(Math.floor((Math.min(o.x, ax) - 30) / NAV_CELL), 0, NAV_COLS - 1);
      const c1 = clamp(Math.floor((Math.max(o.x, ax) + 30) / NAV_CELL), 0, NAV_COLS - 1);
      const r0 = clamp(Math.floor((Math.min(o.y, ay) - 30) / NAV_CELL), 0, NAV_ROWS - 1);
      const r1 = clamp(Math.floor((Math.max(o.y, ay) + 30) / NAV_CELL), 0, NAV_ROWS - 1);
      for (let r = r0; r <= r1; r++) {
        const wy = r * NAV_CELL + NAV_CELL * 0.5;
        const rowOff = r * NAV_COLS;
        for (let c = c0; c <= c1; c++) {
          const wx = c * NAV_CELL + NAV_CELL * 0.5;
          if (distPointToSegment(wx, wy, o.x, o.y, ax, ay) < 30) _allyPenGrid[rowOff + c] += 16.0;
        }
      }
    }
  }
}

// Single-Source Heat-Aware Dijkstra per soldier: replaces 20-30 separate A* calls with 1 pass (~0.08ms) + O(1) lookups!
function computeSoldierThermalField(bot) {
  buildAllyPenaltyGrid(bot);
  const start = nearestWalkableCell(Math.floor(bot.x / NAV_CELL), Math.floor(bot.y / NAV_CELL));
  const sIdx = start.r * NAV_COLS + start.c;
  const heatWeight = (squadCombat && squadCombat.active && bot.task.type !== 'PATROL')
    ? (bot.task.type === 'ADVANCE_SUPPRESS' ? 2.2 : 4.4)
    : 0;

  _dijkCost.fill(Infinity);
  _dijkExp.fill(Infinity);
  _dijkPeak.fill(1.0);
  _dijkClosed.fill(0);
  _dijkCost[sIdx] = 0;
  _dijkExp[sIdx] = 0;
  _dijkPeak[sIdx] = tempGrid[sIdx];
  _heapSize = 0;
  _heapPush(sIdx, 0);

  while (_heapSize > 0) {
    const cur = _heapPop();
    if (_dijkClosed[cur]) continue;
    _dijkClosed[cur] = 1;
    const cr = (cur / NAV_COLS) | 0;
    const cc = cur - cr * NAV_COLS;
    const curCost = _dijkCost[cur];
    const curExp = _dijkExp[cur];
    const curPeak = _dijkPeak[cur];
    const curT = tempGrid[cur];

    for (let d = 0; d < 8; d++) {
      const dir = ASTAR_DIRS[d];
      const dc = dir[0], dr = dir[1], stepCost = dir[2];
      const nc = cc + dc, nr = cr + dr;
      if (nc < 0 || nc >= NAV_COLS || nr < 0 || nr >= NAV_ROWS) continue;
      const nIdx = nr * NAV_COLS + nc;
      if (_dijkClosed[nIdx] || navBlocked[nIdx]) continue;
      if (dc !== 0 && dr !== 0 && (navBlocked[cr * NAV_COLS + nc] || navBlocked[nr * NAV_COLS + cc])) continue;
      const nT = tempGrid[nIdx];
      const tent = curCost + stepCost + _allyPenGrid[nIdx] + nT * heatWeight;
      if (tent < _dijkCost[nIdx]) {
        _dijkCost[nIdx] = tent;
        _dijkExp[nIdx] = curExp + (curT + nT) * 0.5 * stepCost;
        _dijkPeak[nIdx] = nT > curPeak ? nT : curPeak;
        _heapPush(nIdx, tent);
      }
    }
  }
  return { exp: _dijkExp, peak: _dijkPeak, sIdx };
}

function queryThermalField(field, gx, gy, fallbackTemp = 0.05) {
  const gc = clamp((gx / NAV_CELL) | 0, 0, NAV_COLS - 1);
  const gr = clamp((gy / NAV_CELL) | 0, 0, NAV_ROWS - 1);
  let gIdx = gr * NAV_COLS + gc;
  if (navBlocked[gIdx]) {
    const nw = nearestWalkableCell(gc, gr);
    gIdx = nw.r * NAV_COLS + nw.c;
  }
  const e = field.exp[gIdx];
  if (e < Infinity) return { exposure: e, peak: field.peak[gIdx] };
  return { exposure: fallbackTemp * 2, peak: fallbackTemp };
}

function sampleTemp(x, y) {
  const c = clamp(Math.floor(x / NAV_CELL), 0, NAV_COLS - 1);
  const r = clamp(Math.floor(y / NAV_CELL), 0, NAV_ROWS - 1);
  return tempGrid[r * NAV_COLS + c];
}

function sampleCrouchTemp(x, y) {
  const c = clamp(Math.floor(x / NAV_CELL), 0, NAV_COLS - 1);
  const r = clamp(Math.floor(y / NAV_CELL), 0, NAV_ROWS - 1);
  return crouchTempGrid[r * NAV_COLS + c];
}

function depositBulletHeat(x, y, amount = 0.22) {
  const c = clamp(Math.floor(x / NAV_CELL), 0, NAV_COLS - 1);
  const r = clamp(Math.floor(y / NAV_CELL), 0, NAV_ROWS - 1);
  const idx = r * NAV_COLS + c;
  if (!navBlocked[idx]) bulletHeatGrid[idx] = Math.min(0.45, bulletHeatGrid[idx] + amount);
}

function decayBulletHeat(dt) {
  const dec = dt * 0.14;
  for (let i = 0; i < bulletHeatGrid.length; i++) {
    if (bulletHeatGrid[i] > 0) bulletHeatGrid[i] = Math.max(0, bulletHeatGrid[i] - dec);
  }
}

function fastSegmentTemp(x1, y1, x2, y2) {
  const steps = 6;
  let sum = 0, maxT = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const v = sampleTemp(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
    sum += v;
    if (v > maxT) maxT = v;
  }
  const len = Math.hypot(x2 - x1, y2 - y1);
  const avg = sum / steps;
  return { avg, max: maxT, integral: avg * (len / NAV_CELL) };
}

function computeTemperatureField(bx, by, frontiers, unseenCells, beliefConfidence = 0.85) {
  tempUnseenMask.fill(0);
  tempNearUnseenMask.fill(0);
  for (let ui = 0; ui < unseenCells.length; ui++) {
    const uIdx = unseenCells[ui].idx;
    if (uIdx >= 0 && uIdx < NAV_TOTAL) {
      tempUnseenMask[uIdx] = 1;
      const cr = (uIdx / NAV_COLS) | 0, cc = uIdx - cr * NAV_COLS;
      const r0 = Math.max(0, cr - 2), r1 = Math.min(NAV_ROWS - 1, cr + 2);
      const c0 = Math.max(0, cc - 2), c1 = Math.min(NAV_COLS - 1, cc + 2);
      for (let nr = r0; nr <= r1; nr++) {
        const ro = nr * NAV_COLS;
        for (let nc = c0; nc <= c1; nc++) tempNearUnseenMask[ro + nc] = 1;
      }
    }
  }
  const fCount = frontiers ? frontiers.length : 0;
  const fxs = [], fys = [], fNonDirect = [], fWeights = [];
  for (let fi = 0; fi < fCount; fi++) {
    const f = frontiers[fi];
    fxs.push(f.aimX ?? f.x);
    fys.push(f.aimY ?? f.y);
    const isND = f.kind !== 'DIRECT';
    fNonDirect.push(isND);
    fWeights.push(f.kind === 'LEAK' ? 0.56 : 0.42);
  }
  const uncertaintyFloor = beliefConfidence < 0.85 ? (1 - beliefConfidence) * 0.36 : 0;
  const hasSmoke = smokes.length > 0;
  const directScale = 0.56 + 0.36 * beliefConfidence;
  // Conservative threat eye height: assume threat can stand up and shoot over 1.48m low cover!
  const threatEyeH = PLAYER_STAND_EYE_H;

  for (let r = 0; r < NAV_ROWS; r++) {
    const wy = r * NAV_CELL + NAV_CELL * 0.5;
    const rowOff = r * NAV_COLS;
    for (let c = 0; c < NAV_COLS; c++) {
      const idx = rowOff + c;
      if (navBlocked[idx]) {
        tempGrid[idx] = 1.0;
        crouchTempGrid[idx] = 1.0;
        penumbraGrid[idx] = 1;
        crouchPenumbraGrid[idx] = 1;
        cellBeliefBlockObs[idx] = -1;
        cellSafetyGrid[idx] = 0;
        cellStandSafety[idx] = 0;
        cellCrouchSafety[idx] = 0;
        cellCoverType[idx] = 0;
        cellSeesAnyTarget[idx] = 0;
        continue;
      }
      const wx = c * NAV_CELL + NAV_CELL * 0.5;
      let T = 0.04;
      let cT = 0.04;
      let inPenumbra = 0;
      let inCrouchPenumbra = 0;

      // 1) Height-aware direct sightline from believed/live threat position (zero-alloc)
      const dxB = wx - bx, dyB = wy - by;
      const dBelief = Math.hypot(dxB, dyB);
      const distHeat = clamp(1 - dBelief / 580, 0.36, 1.0);
      let standObsBlocked = false;
      let crouchObsBlocked = false;
      let coverType = 0;

      if (rayHitsHighCoverObs(bx, by, wx, wy)) {
        standObsBlocked = true;
        crouchObsBlocked = true;
        coverType = 2; // High full cover
        cellBeliefBlockObs[idx] = _lastHitObs.obsId ?? staticNearestObs[idx];
      } else if (rayHitsLowCover3D(bx, by, threatEyeH, wx, wy, CROUCH_HEAD_H)) {
        crouchObsBlocked = true;
        coverType = 1; // Low cover: shields crouching ONLY, exposed when standing!
        cellBeliefBlockObs[idx] = _lastHitObs.obsId ?? staticNearestObs[idx];
      } else {
        cellBeliefBlockObs[idx] = -1;
      }
      cellCoverType[idx] = coverType;

      const smokeBlocked = hasSmoke && segHitsSmoke(bx, by, wx, wy);
      const standBeliefClear = !standObsBlocked && !smokeBlocked;
      const crouchBeliefClear = !crouchObsBlocked && !smokeBlocked;

      if (standBeliefClear) {
        // Low cover still leaves standing/walking bodies exposed (~0.82x heat vs open ground)
        T += directScale * (coverType === 1 ? 0.82 : 1.0) * distHeat;
      } else if (dBelief > 16) {
        const invD = 18 / dBelief;
        const nx = -dyB * invD, ny = dxB * invD;
        for (let sgn = -1; sgn <= 1; sgn += 2) {
          const sx = clamp(bx + nx * sgn, WALL + 8, W - WALL - 8);
          const sy = clamp(by + ny * sgn, WALL + 8, H - WALL - 8);
          if (!rayHitsHighCover(bx, by, sx, sy) && !rayHitsVision3D(sx, sy, threatEyeH, wx, wy, STAND_HEAD_H)) {
            inPenumbra = 1;
            T += 0.32 * clamp(1 - dBelief / 640, 0.6, 1.0);
            break;
          }
        }
      }

      if (crouchBeliefClear) {
        cT += directScale * distHeat;
      } else {
        if (coverType === 1) cT += 0.04; // Low cover slight residual risk vs high cover
        if (dBelief > 16) {
          const invD = 18 / dBelief;
          const nx = -dyB * invD, ny = dxB * invD;
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            const sx = clamp(bx + nx * sgn, WALL + 8, W - WALL - 8);
            const sy = clamp(by + ny * sgn, WALL + 8, H - WALL - 8);
            if (!rayHitsCover3D(bx, by, threatEyeH, sx, sy, threatEyeH) && !rayHitsVision3D(sx, sy, threatEyeH, wx, wy, CROUCH_HEAD_H)) {
              inCrouchPenumbra = 1;
              cT += 0.32 * clamp(1 - dBelief / 640, 0.6, 1.0);
              break;
            }
          }
        }
      }

      penumbraGrid[idx] = inPenumbra;
      crouchPenumbraGrid[idx] = inCrouchPenumbra;

      // 2) Exposure to emergence frontiers + cached stand/crouch safety & firing-over-low-cover sight
      let standSaf = standObsBlocked ? 2 : 0;
      let crouchSaf = crouchObsBlocked ? 2 : 0;
      let seesAny = standObsBlocked ? 0 : 1;
      for (let fi = 0; fi < fCount; fi++) {
        const fx = fxs[fi], fy = fys[fi];
        const dxF = wx - fx, dyF = wy - fy;
        const dF2 = dxF * dxF + dyF * dyF;
        if (dF2 < 1444) { standSaf = 0; crouchSaf = 0; } // < 38px from frontier
        const fStandBlocked = rayHitsHighCover(fx, fy, wx, wy);
        const fCrouchBlocked = fStandBlocked || rayHitsLowCover3D(fx, fy, threatEyeH, wx, wy, CROUCH_HEAD_H);
        const fSmoke = hasSmoke && segHitsSmoke(fx, fy, wx, wy);
        const fFalloff = clamp(1 - Math.sqrt(dF2) / 460, 0.28, 1.0);
        if (!fStandBlocked) {
          seesAny = 1;
          if (standSaf === 2) standSaf = 1;
          if (fNonDirect[fi] && !fSmoke) T += fWeights[fi] * fFalloff;
        }
        if (!fCrouchBlocked) {
          if (crouchSaf === 2) crouchSaf = 1;
          if (fNonDirect[fi] && !fSmoke) cT += fWeights[fi] * fFalloff;
        }
      }
      cellStandSafety[idx] = standSaf;
      cellCrouchSafety[idx] = crouchSaf;
      cellSafetyGrid[idx] = crouchSaf;
      cellSeesAnyTarget[idx] = seesAny;

      // 3) Unseen threat cloud & information uncertainty
      if (tempUnseenMask[idx]) { T += 0.34; cT += 0.34; }
      else if (tempNearUnseenMask[idx]) { T += 0.16; cT += 0.16; }
      if (uncertaintyFloor > 0 && !staticNearCover40[idx]) { T += uncertaintyFloor; cT += uncertaintyFloor; }

      // 4) Residual active bullet spray heat
      T += bulletHeatGrid[idx];
      cT += bulletHeatGrid[idx];

      // 5) Deep cover shadow cooling
      if (!standBeliefClear && !inPenumbra && T < 0.55 && staticNearCover28[idx]) T *= 0.84;
      if (!crouchBeliefClear && !inCrouchPenumbra && cT < 0.55 && staticNearCover28[idx]) cT *= 0.84;

      tempGrid[idx] = clamp(T, 0.02, 1.0);
      crouchTempGrid[idx] = clamp(cT, 0.02, 1.0);
    }
  }
  tempFieldThreat.x = bx;
  tempFieldThreat.y = by;
  tempFieldThreat.valid = true;
  // Cache coverNode stand & crouch safety ONCE per 4Hz field update
  for (let ni = 0; ni < coverNodes.length; ni++) {
    const n = coverNodes[ni];
    const sSaf = evaluateCoverSafety(n.x, n.y, bx, by, frontiers, 'stand');
    const cSaf = evaluateCoverSafety(n.x, n.y, bx, by, frontiers, 'crouch');
    coverNodeStandSafety[ni] = sSaf;
    coverNodeCrouchSafety[ni] = cSaf;
    coverNodeSafety[ni] = cSaf;
  }
  tempMapDirty = true;
}

// Layer 0 Thermal Cover Helper: find a true 1-step unobstructed solid cold shadow (respects unit crouch capability & bbox!)
function findImmediateColdRetreat(x, y, threatX, threatY, maxStep = 48, frontiers = null, bot = null) {
  const hideStance = getSoldierHideStance(bot);
  const needHighOnly = hideStance === 'stand';
  const bodyHalfPx = bot ? getSoldierBodyHalfWidthPx(bot) : 0.28 * S;
  const halfWidthPx = bot ? getSoldierCoverHalfWidthPx(bot) : bodyHalfPx;
  const targetH = needHighOnly ? STAND_HEAD_H : CROUCH_HEAD_H;
  const cc = clamp((x / NAV_CELL) | 0, 0, NAV_COLS - 1);
  const cr = clamp((y / NAV_CELL) | 0, 0, NAV_ROWS - 1);
  const rad = Math.ceil(maxStep / NAV_CELL) + 1;
  const maxStep2 = maxStep * maxStep;
  const useCache = tempFieldThreat.valid && Math.abs(threatX - tempFieldThreat.x) + Math.abs(threatY - tempFieldThreat.y) < 4;
  let best = null, bestSc = Infinity;

  const r0 = Math.max(0, cr - rad), r1 = Math.min(NAV_ROWS - 1, cr + rad);
  const c0 = Math.max(0, cc - rad), c1 = Math.min(NAV_COLS - 1, cc + rad);
  for (let nr = r0; nr <= r1; nr++) {
    const cy = nr * NAV_CELL + NAV_CELL * 0.5;
    const dy = cy - y, dy2 = dy * dy;
    const rowOff = nr * NAV_COLS;
    for (let nc = c0; nc <= c1; nc++) {
      const idx = rowOff + nc;
      if (navBlocked[idx] || (needHighOnly ? penumbraGrid[idx] : crouchPenumbraGrid[idx])) continue;
      const tVal = needHighOnly ? tempGrid[idx] : crouchTempGrid[idx];
      if (tVal > 0.34) continue;
      const cx = nc * NAV_CELL + NAV_CELL * 0.5;
      const dx = cx - x;
      const dist2 = dx * dx + dy2;
      if (dist2 > maxStep2) continue;

      let obsId, saf, isHigh = false;
      if (useCache) {
        obsId = cellBeliefBlockObs[idx];
        if (obsId < 0) continue;
        isHigh = cellCoverType[idx] === 2;
        if (needHighOnly && !isHigh) continue;
        saf = needHighOnly ? cellStandSafety[idx] : cellCrouchSafety[idx];
        if (saf < 1) continue;
      } else {
        const blockRay = raycastCoverObstacles3D(threatX, threatY, PLAYER_STAND_EYE_H, cx, cy, targetH);
        if (!blockRay.hit) continue;
        isHigh = !!(blockRay.obs && blockRay.obs.isHigh);
        if (needHighOnly && !isHigh) continue;
        saf = evaluateCoverSafety(cx, cy, threatX, threatY, frontiers, hideStance);
        if (saf < 1) continue;
        obsId = (blockRay.obs && blockRay.obs.obsId !== undefined) ? blockRay.obs.obsId : staticNearestObs[idx];
      }

      const dist = Math.sqrt(dist2);
      if (dist > 10 && !isStepClear(x, y, cx, cy, 10)) continue;
      if (bot) {
        let crowded = false;
        for (let si = 0; si < squad.length; si++) {
          const o = squad[si];
          if (o === bot || !o.alive) continue;
          const ox = o.x - cx, oy = o.y - cy;
          if (ox * ox + oy * oy < 484) { crowded = true; break; }
        }
        if (crowded) continue;
      }
      const bboxOk = isBBoxHiddenFrom(cx, cy, threatX, threatY, PLAYER_STAND_EYE_H, hideStance, halfWidthPx, bodyHalfPx);
      const bboxPen = bboxOk ? 0 : 28;
      const stepExp = dist > 10 ? fastSegmentTemp(x, y, cx, cy).integral : 0;
      const coverKindBonus = isHigh ? -20 : 8; // Prefer full high cover over crouch-only low cover
      const sc = tVal * 95 + dist * 0.95 + stepExp * 22 + (saf === 2 ? -18 : 0) + coverKindBonus + bboxPen;
      if (sc < bestSc) {
        bestSc = sc;
        best = { x: cx, y: cy, obsId, temp: tVal, dist, stepExp, safety: saf, isHigh, coverType: isHigh ? 2 : 1, bboxOk };
      }
    }
  }
  if (best && !best.bboxOk && bot) {
    const refined = refineBBoxTuckSpot(best.x, best.y, best.obsId, threatX, threatY, frontiers, hideStance, halfWidthPx, bodyHalfPx, bot);
    if (refined) {
      best.x = refined.x;
      best.y = refined.y;
      best.safety = refined.safety;
      best.dist = Math.hypot(best.x - x, best.y - y);
      best.bboxOk = true;
    }
  }
  return best;
}

// Layer 0 Thermal-Boundary Wide-Peek, Far-Wall Standoff & Low-Cover Shoot-Over Slot Generator
const _bestPeekScore = new Float32Array(NAV_TOTAL);
const _bestPeekSlot = new Array(NAV_TOTAL);
function buildThermalPeekSlots(threatX, threatY, frontiers) {
  _bestPeekScore.fill(Infinity);
  const touched = [];

  for (let sIdx = 0; sIdx < NAV_TOTAL; sIdx++) {
    if (navBlocked[sIdx] || crouchPenumbraGrid[sIdx] || crouchTempGrid[sIdx] > 0.30) continue;
    const obsId = cellBeliefBlockObs[sIdx];
    if (obsId < 0) continue;
    const safety = cellCrouchSafety[sIdx];
    if (safety < 1) continue;
    const cType = cellCoverType[sIdx];
    const isHigh = cType === 2;

    const sr = (sIdx / NAV_COLS) | 0;
    const sc = sIdx - sr * NAV_COLS;
    const sx = sc * NAV_CELL + NAV_CELL * 0.5;
    const sy = sr * NAV_CELL + NAV_CELL * 0.5;
    const sTemp = crouchTempGrid[sIdx];
    const safBonus = (safety === 2 ? -18 : 0) + (isHigh ? -16 : 14);
    const obs = coverObstacles[obsId];
    const distToWall = obs
      ? Math.hypot(sx - clamp(sx, obs.x, obs.x + obs.w), sy - clamp(sy, obs.y, obs.y + obs.h))
      : 99;
    const isStandoff = isHigh && distToWall > 34;

    // A) Low-cover in-place shoot-over slot (only for cells directly hugging a low wall, avoiding redundant far-field bloat)
    if (!isHigh && cType === 1 && distToWall <= 30 && cellSeesAnyTarget[sIdx]) {
      const lowScore = sTemp * 120 + safBonus + 10;
      if (lowScore < _bestPeekScore[sIdx]) {
        if (_bestPeekScore[sIdx] === Infinity) touched.push(sIdx);
        _bestPeekScore[sIdx] = lowScore;
        _bestPeekSlot[sIdx] = {
          x: sx, y: sy, shadowX: sx, shadowY: sy, obsId,
          shadowTemp: sTemp, retreatDist: 0, retreatExp: 0, safety,
          isStandoff: false, isWidePeek: false, isLowCover: true,
          peekType: 'low_over', shadowScore: lowScore, preVerified: true
        };
      }
    }

    // B) Side-peek / standoff neighbor slots (only for high covers stepping into a hotter firing cell)
    if (!isHigh) continue;
    const edges = staticClearEdges[sIdx];
    if (!edges || edges.length === 0) continue;
    for (let ei = 0; ei < edges.length; ei += 2) {
      const pIdx = edges[ei];
      if (!cellSeesAnyTarget[pIdx]) continue;
      if (tempGrid[pIdx] < sTemp + 0.12 && !cellCoverType[pIdx]) continue;
      const retreatDist = edges[ei + 1];
      const pr = (pIdx / NAV_COLS) | 0;
      const pc = pIdx - pr * NAV_COLS;
      const px = pc * NAV_CELL + NAV_CELL * 0.5;
      const py = pr * NAV_CELL + NAV_CELL * 0.5;
      const mIdx = (((sr + pr) >> 1) * NAV_COLS) + ((sc + pc) >> 1);
      const avgT = (tempGrid[pIdx] + tempGrid[mIdx] + sTemp) / 3;
      const retreatExp = avgT * (retreatDist / NAV_CELL);
      const shadowScore = sTemp * 120 + retreatDist * 0.9 + retreatExp * 22 + safBonus;
      if (shadowScore < _bestPeekScore[pIdx]) {
        if (_bestPeekScore[pIdx] === Infinity) touched.push(pIdx);
        _bestPeekScore[pIdx] = shadowScore;
        _bestPeekSlot[pIdx] = {
          x: px, y: py, shadowX: sx, shadowY: sy, obsId,
          shadowTemp: sTemp, retreatDist, retreatExp, safety,
          isStandoff, isWidePeek: !isStandoff && retreatDist >= 32,
          isLowCover: false, peekType: 'side',
          shadowScore, preVerified: true
        };
      }
    }
  }
  const out = new Array(touched.length);
  for (let i = 0; i < touched.length; i++) out[i] = _bestPeekSlot[touched[i]];
  if (out.length > 260) {
    out.sort((a, b) => a.shadowScore - b.shadowScore);
    out.length = 260;
  }
  return out;
}

function findPath(x1, y1, x2, y2, ignoreBot = null, mode = 'soldier') {
  const useAllyAware = mode !== 'pure' && squad && squad.length > 0;
  const useHeatAware = useAllyAware && squadCombat && squadCombat.active && ignoreBot && ignoreBot.task.type !== 'PATROL';
  let directBlockedByAlly = false;
  if (useAllyAware) {
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
    const ignoreSwapReloaderId = (ignoreBot && ignoreBot.task && ignoreBot.task.intent === 'RELIEF_TAKEOVER')
      ? ignoreBot.task.relievingFor
      : null;
    for (let si = 0; si < squad.length; si++) {
      const o = squad[si];
      if (o === ignoreBot || !o.alive) continue;
      if (ignoreSwapReloaderId && o.id === ignoreSwapReloaderId && o.task.type === 'COVER_RELOAD') continue;
      if (distPointToSegment(o.x, o.y, x1, y1, x2, y2) < o.r + 16) { directBlockedByAlly = true; break; }
      if ((o.task.type === 'HOLD_ANGLE' || o.task.type === 'ADVANCE_SUPPRESS') && o.aimDebug &&
        distPointToSegment(mx, my, o.x, o.y, o.aimDebug.x, o.aimDebug.y) < 30) { directBlockedByAlly = true; break; }
    }
  }
  // Don't take a straight-line shortcut right across a scorching hot fireline when cool shadowed cover exists
  // (exempt short <=115px RELIEF_TAKEOVER step directly onto a firing corner!)
  const isShortTakeover = ignoreBot && ignoreBot.task && ignoreBot.task.intent === 'RELIEF_TAKEOVER' && Math.hypot(x2 - x1, y2 - y1) <= 115;
  const directTooHot = useHeatAware && !isShortTakeover && Math.hypot(x2 - x1, y2 - y1) > 45 && fastSegmentTemp(x1, y1, x2, y2).max >= 0.48;
  if (!directBlockedByAlly && !directTooHot && !rayHitsCover(x1, y1, x2, y2)) return [{ x: x2, y: y2 }];

  const start = nearestWalkableCell((x1 / NAV_CELL) | 0, (y1 / NAV_CELL) | 0);
  const goal = nearestWalkableCell((x2 / NAV_CELL) | 0, (y2 / NAV_CELL) | 0);
  const sIdx = start.r * NAV_COLS + start.c, gIdx = goal.r * NAV_COLS + goal.c;
  if (sIdx === gIdx) return [{ x: x2, y: y2 }];

  if (useAllyAware) buildAllyPenaltyGrid(ignoreBot);
  const heatWeight = !useHeatAware ? 0 : (ignoreBot.task.type === 'ADVANCE_SUPPRESS' ? 2.2 : 4.4);

  _astarG.fill(Infinity);
  _astarCame.fill(-1);
  _astarClosed.fill(0);
  _astarG[sIdx] = 0;
  _heapSize = 0;
  _heapPush(sIdx, Math.hypot(goal.c - start.c, goal.r - start.r));

  while (_heapSize > 0) {
    const cur = _heapPop();
    if (_astarClosed[cur]) continue;
    if (cur === gIdx) {
      const path = [];
      let k = cur;
      while (k !== -1 && k !== sIdx) {
        const kr = (k / NAV_COLS) | 0;
        const kc = k - kr * NAV_COLS;
        path.push({ x: kc * NAV_CELL + NAV_CELL * 0.5, y: kr * NAV_CELL + NAV_CELL * 0.5 });
        k = _astarCame[k];
      }
      path.reverse();
      if (path.length) path[path.length - 1] = { x: x2, y: y2 };
      return path;
    }
    _astarClosed[cur] = 1;
    const cr = (cur / NAV_COLS) | 0;
    const cc = cur - cr * NAV_COLS;
    const curG = _astarG[cur];

    for (let d = 0; d < 8; d++) {
      const dir = ASTAR_DIRS[d];
      const dc = dir[0], dr = dir[1], cost = dir[2];
      const nc = cc + dc, nr = cr + dr;
      if (nc < 0 || nc >= NAV_COLS || nr < 0 || nr >= NAV_ROWS) continue;
      const nIdx = nr * NAV_COLS + nc;
      if (_astarClosed[nIdx] || navBlocked[nIdx]) continue;
      if (dc !== 0 && dr !== 0 && (navBlocked[cr * NAV_COLS + nc] || navBlocked[nr * NAV_COLS + cc])) continue;

      const allyPenalty = useAllyAware ? _allyPenGrid[nIdx] : 0;
      const heatPenalty = heatWeight > 0 ? tempGrid[nIdx] * heatWeight : 0;
      const tent = curG + cost + allyPenalty + heatPenalty;
      if (tent < _astarG[nIdx]) {
        _astarCame[nIdx] = cur;
        _astarG[nIdx] = tent;
        _heapPush(nIdx, tent + Math.hypot(goal.c - nc, goal.r - nr));
      }
    }
  }
  return [{ x: x2, y: y2 }];
}

// Compute exact integrated thermal exposure & peak temperature along the soldier's real temperature-aware A* path
function measureRealPathExposure(x1, y1, x2, y2, bot) {
  const dDirect = Math.hypot(x2 - x1, y2 - y1);
  if (dDirect < 18) {
    const t = sampleTemp(x2, y2);
    return { exposure: t * (dDirect / NAV_CELL), peak: t, pathLen: dDirect };
  }
  const path = findPath(x1, y1, x2, y2, bot, 'soldier');
  let px = x1, py = y1;
  let exposure = 0, peak = 0, pathLen = 0;
  for (const wp of path) {
    const segLen = Math.hypot(wp.x - px, wp.y - py);
    const steps = Math.max(1, Math.ceil(segLen / 18));
    for (let i = 1; i <= steps; i++) {
      const f = (i - 0.5) / steps;
      const v = sampleTemp(px + (wp.x - px) * f, py + (wp.y - py) * f);
      exposure += v * ((segLen / steps) / NAV_CELL);
      if (v > peak) peak = v;
    }
    pathLen += segLen;
    px = wp.x; py = wp.y;
  }
  return { exposure, peak, pathLen };
}

// =========================================================================
// SECTION: Shared Movement Corridor & Proactive Yield Blackboard
// =========================================================================
function computeMovePriority(s) {
  const tie = (ROLE_PRIORITY_TIE[s.id] ?? 0) * 0.5;
  if (s.task.type === 'HOLD_ANGLE' && s.stationary) return 100 + tie;
  if (s.task.intent === 'RELIEF_TAKEOVER' && simTime < (s.task.relievingUntil || 0)) return 95 + tie;
  if (s.task.type === 'COVER_RELOAD') return 85 + tie;
  if (s.task.type === 'HOLD_ANGLE') return 75 + tie;
  if (s.task.type === 'ADVANCE_SUPPRESS' || s.task.type === 'ADVANCE_SPRINT') return 65 + tie;
  if (s.task.type === 'SEARCH_CLEAR') return 55 + tie;
  if (s.task.type === 'STANDBY') return (s.stationary ? 50 : 44) + tie;
  return 30 + tie; // PATROL
}

function expectedTaskSpeed(s) {
  if (s.stationary || s.jamTimer > 0) return 0;
  switch (s.task.type) {
    case 'PATROL': return s.cfg.speed * 0.65;
    case 'ADVANCE_SPRINT': return s.cfg.speed * 1.18;
    case 'ADVANCE_SUPPRESS': return s.cfg.speed * 0.64;
    case 'COVER_RELOAD': return s.cfg.speed * (s.task.swapPartnerId ? 1.2 : 1.15);
    case 'HOLD_ANGLE': return s.cfg.speed * (s.canSee ? 0.65 : 1.0);
    case 'STANDBY': return s.cfg.speed * 0.92;
    case 'SEARCH_CLEAR': return s.cfg.speed * 0.75;
    default: return s.cfg.speed * 0.8;
  }
}

function updateMovementBlackboard(dt) {
  moveBlackboard.clear();
  const intents = [];
  for (const s of squad) {
    if (!s.alive) continue;
    const goalPt = (s.path && s.path.length > 0)
      ? s.path[0]
      : (s.task.type === 'PATROL' ? s.waypoints[s.wpIndex] : (s.task.slot ? { x: s.task.slot.x, y: s.task.slot.y } : null));
    const distGoal = goalPt ? Math.hypot(goalPt.x - s.x, goalPt.y - s.y) : 0;
    const moving = !s.stationary && s.jamTimer <= 0 && distGoal > 9;
    let dirX = Math.cos(s.bodyAngle), dirY = Math.sin(s.bodyAngle);
    if (moving && goalPt) {
      dirX = (goalPt.x - s.x) / distGoal;
      dirY = (goalPt.y - s.y) / distGoal;
    }
    const spd = moving ? expectedTaskSpeed(s) : 0;
    const horizonPts = [{ x: s.x, y: s.y }];
    if (moving) {
      let rem = 95, px = s.x, py = s.y;
      const pts = (s.path && s.path.length > 0) ? s.path : (goalPt ? [goalPt] : []);
      for (const wp of pts) {
        const segD = Math.hypot(wp.x - px, wp.y - py);
        if (segD < 1) continue;
        if (segD >= rem) {
          horizonPts.push({ x: px + ((wp.x - px) / segD) * rem, y: py + ((wp.y - py) / segD) * rem });
          break;
        }
        horizonPts.push({ x: wp.x, y: wp.y });
        rem -= segD; px = wp.x; py = wp.y;
      }
      if (horizonPts.length === 1) {
        horizonPts.push({ x: s.x + dirX * Math.min(60, distGoal), y: s.y + dirY * Math.min(60, distGoal) });
      }
    }
    const finalGoal = (s.path && s.path.length > 0) ? s.path[s.path.length - 1] : goalPt;
    const intent = {
      id: s.id, bot: s, x: s.x, y: s.y, r: s.r,
      dirX, dirY, spd, ivx: dirX * spd, ivy: dirY * spd,
      moving, priority: computeMovePriority(s),
      horizonPts, finalGoal,
      yieldInfo: null
    };
    moveBlackboard.set(s.id, intent);
    intents.push(intent);
  }

  // Pairwise pre-collision corridor negotiation (handles same-direction bunching, crossing, and head-on!)
  for (const A of intents) {
    A.bot.moveYield = null;
    if (!A.moving) {
      A.bot.yieldPauseTimer = 0;
      continue;
    }
    let bestConflict = null;
    let bestUrgency = 0;
    const aEnd = A.horizonPts[Math.min(1, A.horizonPts.length - 1)];

    for (const B of intents) {
      if (B.id === A.id) continue;
      const rx = B.x - A.x, ry = B.y - A.y;
      const dNow = Math.hypot(rx, ry);
      if (dNow > 115) continue;

      // Closest Point of Approach over next 1.15s using intended velocities
      const dvx = B.ivx - A.ivx, dvy = B.ivy - A.ivy;
      const dv2 = dvx * dvx + dvy * dvy;
      const tCPA = dv2 > 1e-3 ? clamp(-(rx * dvx + ry * dvy) / dv2, 0, 1.15) : 0;
      const cpaDist = Math.hypot(rx + dvx * tCPA, ry + dvy * tCPA);

      // Also test A's near trajectory against B's position and B's near corridor
      const bEnd = B.horizonPts[Math.min(1, B.horizonPts.length - 1)];
      const segDistB = distPointToSegment(B.x, B.y, A.x, A.y, aEnd.x, aEnd.y);
      const segDistMid = B.moving
        ? distPointToSegment((B.x + bEnd.x) * 0.5, (B.y + bEnd.y) * 0.5, A.x, A.y, aEnd.x, aEnd.y)
        : segDistB;

      const safeRadius = A.r + B.r + 14;
      const hasConflict = cpaDist < safeRadius || (dNow < 72 && Math.min(segDistB, segDistMid) < safeRadius);
      if (!hasConflict) continue;

      const dirDot = B.moving ? (A.dirX * B.dirX + A.dirY * B.dirY) : 0;
      const aheadDist = rx * A.dirX + ry * A.dirY; // >0 means B is in front of A

      // Determine right-of-way cleanly (prevents symmetric deadlock & enforces 1-for-1 swap priority!)
      const isSwapPair = (A.bot.task.swapPartnerId && A.bot.task.swapPartnerId === B.id) ||
        (B.bot.task.swapPartnerId && B.bot.task.swapPartnerId === A.id);
      let bHasRightOfWay = false;
      if (isSwapPair) {
        // Relief shooter ALWAYS owns right-of-way over retreating reloader (even if reloader paused!)
        const bIsRelief = B.bot.task.type === 'HOLD_ANGLE';
        const aIsRelief = A.bot.task.type === 'HOLD_ANGLE';
        bHasRightOfWay = bIsRelief && !aIsRelief;
      } else if (!B.moving) {
        bHasRightOfWay = true;
      } else if (dirDot > 0.35) {
        // Same-direction overlap: FRONT soldier always has right-of-way!
        bHasRightOfWay = aheadDist > 5 || (Math.abs(aheadDist) <= 5 && B.priority > A.priority);
      } else {
        // Head-on or crossing: higher priority (or closer to choke if tied) wins
        bHasRightOfWay = B.priority > A.priority;
      }
      if (!bHasRightOfWay) continue;

      const urgency = (120 - Math.min(dNow, cpaDist * 1.25)) + (isSwapPair ? 35 : 0) + (dirDot < -0.25 ? 20 : 0) + (!B.moving ? 10 : 0);
      if (urgency > bestUrgency) {
        bestUrgency = urgency;
        bestConflict = { B, dNow, cpaDist, tCPA, dirDot, aheadDist, safeRadius, isSwapPair };
      }
    }

    if (!bestConflict) {
      A.bot.yieldPauseTimer = Math.max(0, (A.bot.yieldPauseTimer || 0) - dt * 2);
      continue;
    }

    const { B, dNow, cpaDist, dirDot, isSwapPair } = bestConflict;
    const leftN = { x: -A.dirY, y: A.dirX };
    const rightN = { x: A.dirY, y: -A.dirX };
    const bEnd = B.horizonPts[Math.min(1, B.horizonPts.length - 1)];

    const evalSide = (n) => {
      const tx = clamp(A.x + n.x * 36, WALL + 14, W - WALL - 14);
      const ty = clamp(A.y + n.y * 36, WALL + 14, H - WALL - 14);
      const ray = raycastObstacles(A.x, A.y, tx, ty);
      const clearDist = ray.hit ? Math.hypot(ray.x - A.x, ray.y - A.y) : Math.hypot(tx - A.x, ty - A.y);
      if (clearDist < 22) return null;
      const sepB = B.moving
        ? distPointToSegment(tx, ty, B.x, B.y, bEnd.x, bEnd.y)
        : Math.hypot(tx - B.x, ty - B.y);
      // Prefer keeping clear of other teammates too
      let allyNearPen = 0;
      for (const O of intents) {
        if (O.id === A.id || O.id === B.id) continue;
        if (Math.hypot(tx - O.x, ty - O.y) < 30) allyNearPen += 25;
      }
      return { x: n.x, y: n.y, clearDist, score: sepB + clearDist * 0.35 - allyNearPen };
    };

    const candL = evalSide(leftN);
    const candR = evalSide(rightN);
    const bestSide = (candL && candR) ? (candL.score >= candR.score ? candL : candR) : (candL || candR);

    let mode = 'SIDE_STEP';
    let speedScale = 0.82;
    let steerX = bestSide ? bestSide.x : 0;
    let steerY = bestSide ? bestSide.y : 0;
    let weight = clamp((95 - Math.min(dNow, cpaDist * 1.3)) / 58, 0.35, 1.35);

    if (isSwapPair) {
      // Active 1-for-1 swap: retreating reloader NEVER pauses in front of relief — keep brisk lateral side-step!
      mode = 'SIDE_STEP';
      speedScale = 0.98;
      if (!bestSide) {
        const awayX = A.x - B.x, awayY = A.y - B.y, awayL = Math.hypot(awayX, awayY) || 1;
        steerX = awayX / awayL; steerY = awayY / awayL;
      }
      weight = clamp((105 - Math.min(dNow, cpaDist * 1.2)) / 50, 0.55, 1.45);
      A.bot.yieldPauseTimer = 0;
    } else if (B.moving && dirDot > 0.35) {
      // Same-direction bunching: overtake cleanly if different destination & wide lane; else staggered follow!
      const goalDiff = (A.finalGoal && B.finalGoal)
        ? Math.hypot(A.finalGoal.x - B.finalGoal.x, A.finalGoal.y - B.finalGoal.y)
        : 0;
      if (goalDiff > 58 && bestSide && bestSide.clearDist >= 30 && A.spd >= B.spd * 0.95) {
        mode = 'SIDE_STEP';
        speedScale = 0.92;
        weight = clamp((80 - dNow) / 55, 0.45, 1.15);
      } else {
        mode = 'FOLLOW_SPACE';
        speedScale = clamp((dNow - 28) / 30, 0.22, 0.84);
        weight = bestSide ? clamp((64 - dNow) / 60, 0.18, 0.65) : 0;
      }
      A.bot.yieldPauseTimer = Math.max(0, (A.bot.yieldPauseTimer || 0) - dt);
    } else if (bestSide && bestSide.clearDist >= 24) {
      // Head-on / crossing / passing stationary with open side: pre-emptively step out of corridor
      mode = 'SIDE_STEP';
      speedScale = dNow < 42 ? 0.68 : 0.86;
      A.bot.yieldPauseTimer = Math.max(0, (A.bot.yieldPauseTimer || 0) - dt);
    } else {
      // Tight choke with walls on both sides: brief corridor pause outside choke, then replan around
      mode = 'PAUSE_CORRIDOR';
      speedScale = 0.14;
      steerX = -A.dirX * 0.35 + (bestSide ? bestSide.x * 0.65 : 0);
      steerY = -A.dirY * 0.35 + (bestSide ? bestSide.y * 0.65 : 0);
      weight = 0.8;
      A.bot.yieldPauseTimer = (A.bot.yieldPauseTimer || 0) + dt;
      if (A.bot.yieldPauseTimer > 0.95) {
        A.bot.pathCd = 0;
        A.bot.path = [];
        A.bot.yieldPauseTimer = 0;
      }
    }

    A.yieldInfo = { mode, toId: B.id, speedScale, steerX, steerY, weight };
    A.bot.moveYield = A.yieldInfo;
  }
}

function stopSoldier(ent, dt) {
  const w = ent.armor ? ent.armor.weightCoeff : 1.0;
  const decel = Math.max(2, combatCfg.aiDecel) * S * w;
  const curSpd = Math.hypot(ent.vx, ent.vy);
  if (curSpd <= 1.5 || dt <= 0) {
    ent.vx = 0; ent.vy = 0;
  } else {
    const nextSpd = Math.max(0, curSpd - decel * dt);
    ent.vx *= nextSpd / curSpd;
    ent.vy *= nextSpd / curSpd;
  }
  ent.isSprinting = false;
  ent.lastMotionMode = 'hold';
}

function moveAlongPath(ent, tx, ty, speed, dt, wantsSprint = false) {
  const w = ent.armor ? ent.armor.weightCoeff : 1.0;
  const canSprint = !!(ent.armor ? ent.armor.canSprint : true);
  if (Math.hypot(tx - ent.x, ty - ent.y) < 10) {
    stopSoldier(ent, dt);
    ent.path = []; ent.moveYield = null;
    return true;
  }
  ent.pathCd = Math.max(0, (ent.pathCd || 0) - dt);
  const goalMoved = !ent.pathGoal || Math.hypot(tx - ent.pathGoal.x, ty - ent.pathGoal.y) > 22;
  if (!ent.path || ent.path.length === 0 || (goalMoved && ent.pathCd <= 0)) {
    ent.path = findPath(ent.x, ent.y, tx, ty, ent, 'soldier');
    ent.pathGoal = { x: tx, y: ty };
    ent.pathCd = 0.45;
  }
  while (ent.path.length > 1 && Math.hypot(ent.path[0].x - ent.x, ent.path[0].y - ent.y) < 14) ent.path.shift();
  const wp = ent.path[0] || { x: tx, y: ty };
  const dx = wp.x - ent.x, dy = wp.y - ent.y;
  const dist = Math.hypot(dx, dy) || 1;
  let fx = dx / dist, fy = dy / dist;
  const sprintAllowed = wantsSprint && canSprint && ent.stance === 'stand';
  let effSpeed = sprintAllowed ? speed : Math.min(speed, ent.cfg.speed);

  // Detect state change start-up transition (hold/crouch -> move/sprint or sharp turn from hold)
  const moveAng = Math.atan2(dy, dx);
  const nextMode = sprintAllowed ? 'sprint' : 'move';
  const sharpTurn = Math.abs(angleDiff(moveAng, ent.bodyAngle)) > 1.05;
  if ((ent.lastMotionMode === 'hold' && (nextMode === 'sprint' || sharpTurn)) ||
      (ent.lastMotionMode === 'move' && nextMode === 'sprint' && sharpTurn)) {
    const dur = Math.max(0, combatCfg.aiStateStartDelaySec) / Math.max(0.25, w);
    if (dur > 0.01 && (ent.stateTransitionTimer || 0) <= 0.02) {
      ent.stateTransitionDur = dur;
      ent.stateTransitionTimer = dur;
    }
  }
  ent.lastMotionMode = nextMode;
  const transRatio = ent.stateTransitionDur > 0 ? clamp((ent.stateTransitionTimer || 0) / ent.stateTransitionDur, 0, 1) : 0;
  const transSpeedMult = 1 - 0.72 * transRatio; // smoothly ramps 0.28 -> 1.0 during startup wind-up
  effSpeed *= transSpeedMult;
  ent.isSprinting = sprintAllowed && transRatio < 0.45 && Math.hypot(ent.vx, ent.vy) > ent.cfg.speed * 0.72;

  // Apply proactive Movement Blackboard negotiation (smooth spacing / side-step BEFORE physical crowding!)
  if (ent.moveYield) {
    effSpeed *= ent.moveYield.speedScale;
    fx += ent.moveYield.steerX * ent.moveYield.weight;
    fy += ent.moveYield.steerY * ent.moveYield.weight;
  }

  // Gentle close-range safety cushion (<30px, widened to <42px for active swap partner bypass)
  const dirX = dx / dist, dirY = dy / dist;
  for (const other of squad) {
    if (other === ent || !other.alive) continue;
    const sx = ent.x - other.x, sy = ent.y - other.y;
    const sd = Math.hypot(sx, sy);
    const isSwapYield = ent.task.type === 'COVER_RELOAD' && ent.task.swapPartnerId === other.id;
    const cushionR = isSwapYield ? 42 : 30;
    if (sd > 0.01 && sd < cushionR) {
      const cw = (cushionR - sd) / cushionR;
      let px = sx / sd, py = sy / sd;
      const backDot = px * dirX + py * dirY;
      if (backDot < 0) { px -= dirX * backDot; py -= dirY * backDot; }
      const gain = isSwapYield ? 1.25 : 0.9;
      fx += px * cw * gain;
      fy += py * cw * gain;
    }
  }

  const fl = Math.hypot(fx, fy) || 1;
  const tvx = (fx / fl) * effSpeed;
  const tvy = (fy / fl) * effSpeed;
  // Smooth acceleration / deceleration scaled by armor weight coefficient
  const dvx = tvx - ent.vx, dvy = tvy - ent.vy;
  const dLen = Math.hypot(dvx, dvy);
  const slowing = Math.hypot(tvx, tvy) + 4 < Math.hypot(ent.vx, ent.vy);
  const rate = (slowing ? combatCfg.aiDecel : (sprintAllowed ? combatCfg.aiSprintAccel : combatCfg.aiWalkAccel)) * S * w;
  const maxStepV = Math.max(1, rate) * dt;
  if (dLen <= maxStepV) {
    ent.vx = tvx; ent.vy = tvy;
  } else {
    ent.vx += (dvx / dLen) * maxStepV;
    ent.vy += (dvy / dLen) * maxStepV;
  }
  const nextX = ent.x + ent.vx * dt;
  const nextY = ent.y + ent.vy * dt;

  // Crossing-LOF protocol: if forced across a teammate's line of fire, call "过枪线" -> teammate holds fire
  for (const shooter of squad) {
    if (shooter === ent || !shooter.alive || !shooter.aimDebug) continue;
    if (shooter.task.type !== 'HOLD_ANGLE' && shooter.task.type !== 'ADVANCE_SUPPRESS') continue;
    if (distPointToSegment(nextX, nextY, shooter.x, shooter.y, shooter.aimDebug.x, shooter.aimDebug.y) < ent.r + 14) {
      shooter.holdFireForAllyUntil = Math.max(shooter.holdFireForAllyUntil, simTime + 0.9);
      if (ent.crossLofCd <= 0) {
        ent.crossLofCd = 2.2;
        say(ent, '过枪线', 1.0);
        say(shooter, '收枪放行', 1.0);
        think(ent, `被迫穿过${shooter.id}枪线`, '喊"过枪线"借道');
        think(shooter, `${ent.id}喊"过枪线"`, '收枪停火0.9s放行');
      }
    }
  }

  ent.x = nextX; ent.y = nextY;
  resolveCircleObstacles(ent);
  const bodyRate = Math.max(1, combatCfg.aiTurnBodyRate) * w;
  if (Math.hypot(ent.vx, ent.vy) > 4) ent.bodyAngle = lerpAngle(ent.bodyAngle, Math.atan2(ent.vy, ent.vx), Math.min(1, dt * bodyRate));
  else if (transRatio > 0) ent.bodyAngle = lerpAngle(ent.bodyAngle, moveAng, Math.min(1, dt * bodyRate));

  // Stuck detection
  if (!ent._stuckRef) ent._stuckRef = { x: ent.x, y: ent.y, t: simTime, count: 0 };
  if (simTime - ent._stuckRef.t > 0.5) {
    if (Math.hypot(ent.x - ent._stuckRef.x, ent.y - ent._stuckRef.y) < 4) {
      ent._stuckRef.count++;
      ent.path = findPath(ent.x, ent.y, tx, ty, ent, 'soldier');
      ent.pathCd = 0.4;
    } else {
      ent._stuckRef.count = 0;
    }
    ent._stuckRef = { x: ent.x, y: ent.y, t: simTime, count: ent._stuckRef.count };
  }
  return false;
}

// =========================================================================
// SECTION: LAYER 0 — Real Dual-FOV Combined Vision Frontiers & World Model
// =========================================================================
function canSoldierSeePoint(s, px, py, marginRad = 0, targetH = PLAYER_CROUCH_TARGET_H) {
  if (!s.alive || s.jamTimer > 0) return { seen: false, focus: false };
  const dx = px - s.x, dy = py - s.y;
  const dist = Math.hypot(dx, dy);
  if (dist > FOCUS_RANGE) return { seen: false, focus: false };
  const ang = Math.atan2(dy, dx);
  const headDelta = Math.abs(angleDiff(ang, s.headAngle));
  const fBase = s.focusHalfRad ?? FOCUS_HALF_RAD;
  const pBase = s.periphHalfRad ?? PERIPH_HALF_RAD;
  const fHalf = Math.max(0.05, fBase + marginRad);
  const pHalf = Math.max(0.1, pBase + marginRad);
  const inFocus = dist <= FOCUS_RANGE && headDelta <= fHalf;
  const inPeriph = dist <= PERIPH_RANGE && (headDelta <= pHalf || dist < 64);
  if (!inFocus && !inPeriph) return { seen: false, focus: false };
  if (rayHitsVision3D(s.x, s.y, getSoldierEyeH(s), px, py, targetH)) return { seen: false, focus: false };
  return { seen: true, focus: inFocus };
}

function canSoldierSeePlayer(e) {
  if (!e.alive || e.jamTimer > 0) return { seen: false, focus: false };
  const dx = player.x - e.x, dy = player.y - e.y;
  const dist = Math.hypot(dx, dy);
  if (dist > FOCUS_RANGE) return { seen: false, focus: false };
  const ang = Math.atan2(dy, dx);
  const headDelta = Math.abs(angleDiff(ang, e.headAngle));
  const fHalf = e.focusHalfRad ?? FOCUS_HALF_RAD;
  const pHalf = e.periphHalfRad ?? PERIPH_HALF_RAD;
  const inFocus = dist <= FOCUS_RANGE && headDelta <= fHalf;
  const inPeriph = dist <= PERIPH_RANGE && (headDelta <= pHalf || dist < 64);
  if (!inFocus && !inPeriph) return { seen: false, focus: false };
  if (segHitsSmoke(e.x, e.y, player.x, player.y)) return { seen: false, focus: false };
  const clear = opts.playerLos
    ? !!opts.playerLos(e)
    : !rayHitsCover3D(e.x, e.y, getSoldierEyeH(e), player.x, player.y, getPlayerTargetH());
  if (!clear) return { seen: false, focus: false };
  return { seen: true, focus: inFocus };
}

function getPointViewers(px, py, marginRad = -0.03) {
  const seenIds = [];
  const focusIds = [];
  for (let i = 0; i < squad.length; i++) {
    const s = squad[i];
    const r = canSoldierSeePoint(s, px, py, marginRad);
    if (r.seen) {
      seenIds.push(s.id);
      if (r.focus) focusIds.push(s.id);
    }
  }
  return { seenIds, focusIds };
}

// Pure-geometry threat reachability wavefront from (beliefX, beliefY):
// Expands ONLY through static walkable map cells (NEVER routes around allies!),
// and TERMINATES immediately wherever the player enters ANY squad member's real Dual-FOV vision!
// -> Produces SIGHT_CONTACT (first-sight endpoints to hold) & LEAK (unwatched escape lanes)!
function computeCombinedVisionFrontiers(beliefX, beliefY) {
  const WAVE_MAX_DIST = 175;
  _waveDist.fill(Infinity);
  _waveCame.fill(-1);
  _waveVis.fill(0);
  const unseenCells = [];
  const contactMap = new Map();
  const leakMap = new Map();

  const startCell = nearestWalkableCell((beliefX / NAV_CELL) | 0, (beliefY / NAV_CELL) | 0);
  const sIdx = startCell.r * NAV_COLS + startCell.c;
  const startView = getPointViewers(beliefX, beliefY, 0);
  const frontiers = [];
  const mainSeeds = [];

  if (startView.seenIds.length === 0) {
    _waveDist[sIdx] = 0;
    mainSeeds.push(sIdx);
  } else {
    // Player belief is ALREADY in someone's Dual-FOV -> register DIRECT contact,
    // AND seed adjacent unseen shadow cells within 85px so we also find secondary escape lanes behind cover!
    frontiers.push({
      id: 0, x: beliefX, y: beliefY, aimX: beliefX, aimY: beliefY,
      kind: 'DIRECT', distFromBelief: 0, path: [{ x: beliefX, y: beliefY }],
      viewers: startView.seenIds, focusViewers: startView.focusIds,
      leakSeverity: 0.25, angleFromBelief: 0, cellCount: 1
    });
    // Mini pure-geometry Dijkstra (<=4 steps) from start to discover adjacent hidden cover shadow seeds
    _seedDist.fill(Infinity);
    _seedVis.fill(0);
    _seedDist[sIdx] = 0;
    _heapSize = 0;
    _heapPush(sIdx, 0);
    while (_heapSize > 0) {
      const cur = _heapPop();
      if (_seedVis[cur]) continue;
      _seedVis[cur] = 1;
      const cr = (cur / NAV_COLS) | 0, cc = cur - cr * NAV_COLS;
      const curD = _seedDist[cur];
      for (let d = 0; d < 8; d++) {
        const dir = ASTAR_DIRS[d];
        const dc = dir[0], dr = dir[1], stepCost = dir[2];
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nc >= NAV_COLS || nr < 0 || nr >= NAV_ROWS) continue;
        const nIdx = nr * NAV_COLS + nc;
        if (_seedVis[nIdx] || navBlocked[nIdx]) continue;
        if (dc !== 0 && dr !== 0 && (navBlocked[cr * NAV_COLS + nc] || navBlocked[nr * NAV_COLS + cc])) continue;
        const nd = curD + stepCost * NAV_CELL;
        if (nd > 86 || nd >= _seedDist[nIdx]) continue;
        _seedDist[nIdx] = nd;
        _waveCame[nIdx] = cur;
        const nwx = nc * NAV_CELL + NAV_CELL * 0.5, nwy = nr * NAV_CELL + NAV_CELL * 0.5;
        const v = getPointViewers(nwx, nwy, -0.03);
        if (v.seenIds.length === 0) {
          if (nd < _waveDist[nIdx]) {
            _waveDist[nIdx] = nd;
            mainSeeds.push(nIdx);
          }
        } else {
          _heapPush(nIdx, nd);
        }
      }
    }
  }

  // Main pure-geometry Dijkstra expansion through UNSEEN space (binary min-heap!)
  _heapSize = 0;
  for (let i = 0; i < mainSeeds.length; i++) _heapPush(mainSeeds[i], _waveDist[mainSeeds[i]]);
  while (_heapSize > 0) {
    const cur = _heapPop();
    if (_waveVis[cur]) continue;
    _waveVis[cur] = 1;
    const cr = (cur / NAV_COLS) | 0, cc = cur - cr * NAV_COLS;
    const cwx = cc * NAV_CELL + NAV_CELL * 0.5, cwy = cr * NAV_CELL + NAV_CELL * 0.5;
    const curD = _waveDist[cur];
    unseenCells.push({ x: cwx, y: cwy, dist: curD, idx: cur });

    for (let d = 0; d < 8; d++) {
      const dir = ASTAR_DIRS[d];
      const dc = dir[0], dr = dir[1], stepCost = dir[2];
      const nc = cc + dc, nr = cr + dr;
      if (nc < 0 || nc >= NAV_COLS || nr < 0 || nr >= NAV_ROWS) continue;
      const nIdx = nr * NAV_COLS + nc;
      if (_waveVis[nIdx] || navBlocked[nIdx]) continue;
      if (dc !== 0 && dr !== 0 && (navBlocked[cr * NAV_COLS + nc] || navBlocked[nr * NAV_COLS + cc])) continue;

      const nwx = nc * NAV_CELL + NAV_CELL * 0.5, nwy = nr * NAV_CELL + NAV_CELL * 0.5;
      const newDist = curD + stepCost * NAV_CELL;
      const v = getPointViewers(nwx, nwy, -0.03);

      if (v.seenIds.length > 0) {
        // STOP! Player just stepped into combined squad Dual-FOV -> THIS is the contact endpoint!
        if (startView.seenIds.length > 0 && Math.hypot(nwx - beliefX, nwy - beliefY) < 46) continue;
        const prev = contactMap.get(nIdx);
        if (!prev || newDist < prev.dist) {
          contactMap.set(nIdx, {
            idx: nIdx, prevIdx: cur, x: nwx, y: nwy, dist: newDist,
            viewers: v.seenIds, focusViewers: v.focusIds
          });
        }
      } else if (newDist >= WAVE_MAX_DIST) {
        // Escaped WAVE_MAX_DIST without ever entering ANY teammate's vision -> LEAK!
        const prev = leakMap.get(nIdx);
        if (!prev || newDist < prev.dist) {
          leakMap.set(nIdx, { idx: nIdx, prevIdx: cur, x: nwx, y: nwy, dist: newDist });
        }
      } else if (newDist < _waveDist[nIdx]) {
        _waveDist[nIdx] = newDist;
        _waveCame[nIdx] = cur;
        _heapPush(nIdx, newDist);
      }
    }
  }

  const reconstructPath = (prevIdx, endX, endY) => {
    const pts = [{ x: endX, y: endY }];
    let k = prevIdx;
    let guard = 0;
    while (k !== -1 && k !== sIdx && guard++ < 40) {
      const kr = (k / NAV_COLS) | 0;
      pts.push({ x: (k - kr * NAV_COLS) * NAV_CELL + NAV_CELL * 0.5, y: kr * NAV_CELL + NAV_CELL * 0.5 });
      k = _waveCame[k];
    }
    pts.push({ x: beliefX, y: beliefY });
    pts.reverse();
    return pts;
  };

  // Cluster SIGHT_CONTACT endpoints (prefer earliest entry into vision along each lane!)
  const contacts = Array.from(contactMap.values()).sort((a, b) => a.dist - b.dist);
  const keptContacts = [];
  for (const c of contacts) {
    const cAng = Math.atan2(c.y - beliefY, c.x - beliefX);
    const mergeTarget = keptContacts.find((k) => {
      const d = Math.hypot(k.x - c.x, k.y - c.y);
      if (d < 64) return true;
      const sameViewer = c.viewers.some((id) => k.viewers.includes(id));
      return sameViewer && d < 88 && Math.abs(angleDiff(cAng, k.angleFromBelief)) < 0.65;
    });
    if (mergeTarget) {
      mergeTarget.cellCount++;
      for (const id of c.viewers) if (!mergeTarget.viewers.includes(id)) mergeTarget.viewers.push(id);
      for (const id of c.focusViewers) if (!mergeTarget.focusViewers.includes(id)) mergeTarget.focusViewers.push(id);
    } else {
      keptContacts.push({
        x: c.x, y: c.y, aimX: c.x, aimY: c.y,
        kind: 'SIGHT_CONTACT', distFromBelief: c.dist,
        path: reconstructPath(c.prevIdx, c.x, c.y),
        viewers: [...c.viewers], focusViewers: [...c.focusViewers],
        leakSeverity: 0.35, angleFromBelief: cAng, cellCount: 1
      });
    }
  }

  // Cluster LEAK endpoints (unwatched escape routes!)
  const leaks = Array.from(leakMap.values()).sort((a, b) => a.dist - b.dist);
  const keptLeaks = [];
  for (const l of leaks) {
    const fullPath = reconstructPath(l.prevIdx, l.x, l.y);
    // Pick a choke aim point along the leak path ~95-120px from belief (where player exits cover/doorway)
    let aimPt = { x: l.x, y: l.y };
    for (let i = 1; i < fullPath.length; i++) {
      const dFromB = Math.hypot(fullPath[i].x - beliefX, fullPath[i].y - beliefY);
      if (dFromB >= 88 && dFromB <= 130) { aimPt = fullPath[i]; break; }
    }
    // Skip if this leak path passes right next to an already-sealed contact point on the same corridor
    const nearSealed = keptContacts.some((k) =>
      fullPath.some((wp) => Math.hypot(wp.x - k.x, wp.y - k.y) < 34)
    );
    if (nearSealed) continue;

    const lAng = Math.atan2(aimPt.y - beliefY, aimPt.x - beliefX);
    const mergeTarget = keptLeaks.find((k) =>
      Math.hypot(k.aimX - aimPt.x, k.aimY - aimPt.y) < 78 ||
      (Math.abs(angleDiff(lAng, k.angleFromBelief)) < 0.72 && Math.hypot(k.x - l.x, k.y - l.y) < 120)
    );
    if (mergeTarget) {
      mergeTarget.cellCount++;
    } else {
      keptLeaks.push({
        x: l.x, y: l.y, aimX: aimPt.x, aimY: aimPt.y,
        kind: 'LEAK', distFromBelief: l.dist,
        path: fullPath,
        viewers: [], focusViewers: [],
        leakSeverity: 1.0, angleFromBelief: lAng, cellCount: 1
      });
    }
  }

  // Fallback if player is boxed into a tiny corner with zero viewers and walls < 175px away
  if (frontiers.length === 0 && keptContacts.length === 0 && keptLeaks.length === 0 && unseenCells.length > 0) {
    const sortedFar = [...unseenCells].sort((a, b) => b.dist - a.dist);
    for (const u of sortedFar) {
      if (u.dist < 28) break;
      if (keptLeaks.some((k) => Math.hypot(k.x - u.x, k.y - u.y) < 60)) continue;
      keptLeaks.push({
        x: u.x, y: u.y, aimX: u.x, aimY: u.y,
        kind: 'LEAK', distFromBelief: u.dist,
        path: reconstructPath(_waveCame[u.idx], u.x, u.y),
        viewers: [], focusViewers: [],
        leakSeverity: 0.9, angleFromBelief: Math.atan2(u.y - beliefY, u.x - beliefX), cellCount: 1
      });
      if (keptLeaks.length >= 2) break;
    }
  }

  // Combine & cap to 4 most tactically distinct frontiers
  for (const k of keptContacts.slice(0, 3)) frontiers.push(k);
  for (const l of keptLeaks.slice(0, Math.max(1, 4 - frontiers.length))) frontiers.push(l);
  frontiers.forEach((f, idx) => { f.id = idx; });

  const sealedCount = frontiers.filter((f) => f.kind !== 'LEAK').length;
  const containmentRatio = frontiers.length > 0 ? sealedCount / frontiers.length : 0;
  return { frontiers, unseenCells, containmentRatio, leakCount: keptLeaks.length };
}

// 2 = fully safe (blocks belief & all emergence frontiers), 1 = solid cover against belief (may be peeked from a frontier), 0 = exposed
// Uses conservative threat eye height (standing player = 1.83m) so far ground behind low cover is properly evaluated as EXPOSED!
function evaluateCoverSafety(x, y, threatX, threatY, frontiers = null, stance = 'crouch') {
  const threatH = PLAYER_STAND_EYE_H;
  const targetH = stance === 'stand' ? STAND_HEAD_H : CROUCH_HEAD_H;
  if (!rayHitsCover3D(threatX, threatY, threatH, x, y, targetH)) return 0;
  const pts = frontiers || worldModel.frontiers || [];
  const len = pts.length;
  if (len === 0) return 2;
  for (let i = 0; i < len; i++) {
    const f = pts[i];
    const fx = f.aimX ?? f.x, fy = f.aimY ?? f.y;
    const dx = x - fx, dy = y - fy;
    if (dx * dx + dy * dy < 1444) return 0;
    if (!rayHitsCover3D(fx, fy, threatH, x, y, targetH)) return 1;
  }
  return 2;
}

// Instant shadow tuck-in for reload / heavy suppression (respects crouch capability & full body bounding box!)
function findNearestShadowSpot(bot, threatX, threatY, maxRadius = 150) {
  const hideStance = getSoldierHideStance(bot);
  const needHighOnly = hideStance === 'stand';
  const bodyHalfPx = getSoldierBodyHalfWidthPx(bot);
  const halfWidthPx = getSoldierCoverHalfWidthPx(bot);
  const targetH = needHighOnly ? STAND_HEAD_H : CROUCH_HEAD_H;
  const frontiers = (worldModel.belief && Math.hypot(worldModel.belief.x - threatX, worldModel.belief.y - threatY) < 90)
    ? worldModel.frontiers
    : computeCombinedVisionFrontiers(threatX, threatY).frontiers;
  const selfRay = raycastObstacles3D(threatX, threatY, PLAYER_STAND_EYE_H, bot.x, bot.y, targetH);
  const selfObsHigh = !!(selfRay.obs && selfRay.obs.isHigh);
  const selfCellC = clamp(Math.floor(bot.x / NAV_CELL), 0, NAV_COLS - 1);
  const selfCellR = clamp(Math.floor(bot.y / NAV_CELL), 0, NAV_ROWS - 1);
  const selfIdx = selfCellR * NAV_COLS + selfCellC;
  if (selfRay.hit && (!needHighOnly || selfObsHigh) &&
      !(needHighOnly ? penumbraGrid[selfIdx] : crouchPenumbraGrid[selfIdx]) &&
      (needHighOnly ? tempGrid[selfIdx] : crouchTempGrid[selfIdx]) <= 0.30) {
    const nearObs = (selfRay.obs && selfRay.obs.obsId !== undefined)
      ? selfRay.obs.obsId
      : (bot.task.slot?.obsId ?? nearestCoverObsId(bot.x, bot.y));
    const refined = refineBBoxTuckSpot(bot.x, bot.y, nearObs, threatX, threatY, frontiers, hideStance, halfWidthPx, bodyHalfPx, bot);
    if (refined) {
      return { x: refined.x, y: refined.y, obsId: nearObs, isLowCover: !isObsHigh(nearObs) };
    }
  }
  // Prefer an immediate 1-step solid cold retreat (high cover preferred over low cover!)
  const imm = findImmediateColdRetreat(bot.x, bot.y, threatX, threatY, Math.min(maxRadius, 68), frontiers, bot);
  if (imm) return { x: imm.x, y: imm.y, obsId: imm.obsId, isLowCover: !imm.isHigh };

  const searchInRadius = (rad) => {
    let best = null, bestScore = Infinity;
    for (const n of coverNodes) {
      if (needHighOnly && !n.isHigh) continue;
      const d = Math.hypot(n.x - bot.x, n.y - bot.y);
      if (d > rad) continue;
      if (!raycastObstacles3D(threatX, threatY, PLAYER_STAND_EYE_H, n.x, n.y, targetH).hit) continue;
      if (isSlotClaimedByOther(bot, n.x, n.y, 26)) continue;
      const safety = evaluateCoverSafetyBBox(n.x, n.y, threatX, threatY, frontiers, hideStance, halfWidthPx, bodyHalfPx);
      if (safety === 0) continue;
      const nTemp = needHighOnly ? sampleTemp(n.x, n.y) : sampleCrouchTemp(n.x, n.y);
      const highBonus = n.isHigh ? -28 : 16;
      const sc = d + nTemp * 85 + (safety === 2 ? -35 : 15) + highBonus + (raycastObstacles(bot.x, bot.y, n.x, n.y).hit ? 40 : 0);
      if (sc < bestScore) { bestScore = sc; best = n; }
    }
    if (!best) {
      // Fallback if full bbox couldn't fit behind narrow cover: accept center-hidden spot and tuck later
      for (const n of coverNodes) {
        if (needHighOnly && !n.isHigh) continue;
        const d = Math.hypot(n.x - bot.x, n.y - bot.y);
        if (d > rad) continue;
        if (!raycastObstacles3D(threatX, threatY, PLAYER_STAND_EYE_H, n.x, n.y, targetH).hit) continue;
        if (isSlotClaimedByOther(bot, n.x, n.y, 26)) continue;
        const safety = evaluateCoverSafety(n.x, n.y, threatX, threatY, frontiers, hideStance);
        if (safety === 0) continue;
        const nTemp = needHighOnly ? sampleTemp(n.x, n.y) : sampleCrouchTemp(n.x, n.y);
        const sc = d + nTemp * 85 + (safety === 2 ? -35 : 15) + (n.isHigh ? -28 : 16) + 60;
        if (sc < bestScore) { bestScore = sc; best = n; }
      }
    }
    return best;
  };
  const found = searchInRadius(maxRadius) || searchInRadius(W * 1.5);
  if (!found) return null;
  const refined = refineBBoxTuckSpot(found.x, found.y, found.obsId, threatX, threatY, frontiers, hideStance, halfWidthPx, bodyHalfPx, bot);
  return refined
    ? { x: refined.x, y: refined.y, obsId: found.obsId, isLowCover: !found.isHigh }
    : { x: found.x, y: found.y, obsId: found.obsId, isLowCover: !found.isHigh };
}

function isSlotClaimedByOther(bot, x, y, radius = 32, extraClaims = null) {
  if (extraClaims) {
    for (const c of extraClaims) {
      if (c.botId !== bot.id && Math.hypot(c.x - x, c.y - y) < radius) return true;
    }
  }
  return squad.some((o) => {
    if (o === bot || !o.alive) return false;
    const s = o.task.slot;
    return s && Math.hypot(s.x - x, s.y - y) < radius;
  });
}

// =========================================================================
// SECTION: Global State, World Model, Comms & Thought Chain UI
// =========================================================================
let player, squad, bullets, smokes, flashes, signals, commLinks, simTime, lastTime;
let squadCombat = { active: false, lastContactTime: -99, lastPos: null };
let lastCoordinatorTick = -99;
let lastWorldModelTick = -99;
let coordinatorDirty = true;
let coordinatorUrgent = false;
let lastCasualtyTime = -99;
const spotClearedAt = new Float64Array(coverNodes.length).fill(-99);

let worldModel = {
  dirty: true,
  belief: null,
  frontiers: [],
  unseenCells: [],
  thermalPeekSlots: [],
  clearedSpots: [],
  stalemateSec: 0,
  containmentRatio: 0,
  leakCount: 0,
  activeEngagers: [],
  engagerAngles: [],
  echelonPairs: [],
  enemyPinned: 0,
  advantageScore: 0,
  combatReadyPower: 0,
  playerThreat: 1.8
};

function isSpotCleared(x, y, afterTime = -99) {
  const list = worldModel.clearedSpots;
  if (!list || list.length === 0) return false;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (simTime - c.time > 12.0) continue;
    if (c.time >= afterTime && Math.hypot(c.x - x, c.y - y) < 52) return true;
  }
  return false;
}

// Pick the nearest UNCERTAIN, UNCLEARED cover shadow anchored around the last real contact zone (no cross-map drift!)
function pickNextUnclearSuspect(refX, refY, bot = null) {
  const anchorX = squadCombat.lastPos ? squadCombat.lastPos.x : refX;
  const anchorY = squadCombat.lastPos ? squadCombat.lastPos.y : refY;
  const allyNear = (px, py) => squad.some((o) => o.alive && Math.hypot(o.x - px, o.y - py) < 56);
  let best = null, bestSc = Infinity;

  // Priority 1: unseen threat wavefront cells within 240px of last real contact (behind cover, outside combined Dual-FOV!)
  const uCells = worldModel.unseenCells || [];
  for (let i = 0; i < uCells.length; i++) {
    const u = uCells[i];
    if (Math.hypot(u.x - anchorX, u.y - anchorY) > 240) continue;
    if (isSpotCleared(u.x, u.y)) continue;
    if (allyNear(u.x, u.y)) continue;
    if (getPointViewers(u.x, u.y, 0).seenIds.length > 0) continue;
    const dRef = Math.hypot(u.x - refX, u.y - refY);
    const dBot = bot ? Math.hypot(u.x - bot.x, u.y - bot.y) : 0;
    const sc = dRef + dBot * 0.25;
    if (sc < bestSc) { bestSc = sc; best = { x: u.x, y: u.y }; }
  }
  if (best) return best;

  // Priority 2: nearest uncleared coverNode within 255px of last real contact, outside combined Dual-FOV & not occupied
  for (let i = 0; i < coverNodes.length; i++) {
    if (simTime - spotClearedAt[i] < 9.0) continue;
    const n = coverNodes[i];
    if (isSpotCleared(n.x, n.y)) continue;
    const dAnchor = Math.hypot(n.x - anchorX, n.y - anchorY);
    if (dAnchor > 255) continue;
    const dRef = Math.hypot(n.x - refX, n.y - refY);
    if (dRef < 28) continue;
    if (allyNear(n.x, n.y)) continue;
    if (getPointViewers(n.x, n.y, 0).seenIds.length > 0) continue;
    const dBot = bot ? Math.hypot(n.x - bot.x, n.y - bot.y) : 0;
    const sc = dAnchor * 0.7 + dRef * 0.4 + dBot * 0.25;
    if (sc < bestSc) { bestSc = sc; best = { x: n.x, y: n.y }; }
  }
  return best;
}

// Shared Squad Spot-Clearing Blackboard: when ANY soldier visually confirms a suspected point empty,
// record it globally and advance teammates stuck on that debunked point to the next uncertain cover shadow!
function markSpotCleared(bot, cx, cy, broadcast = true) {
  const list = worldModel.clearedSpots;
  let merged = false;
  for (let i = list.length - 1; i >= 0; i--) {
    if (simTime - list[i].time > 12.0) { list.splice(i, 1); continue; }
    if (Math.hypot(list[i].x - cx, list[i].y - cy) < 42) {
      list[i].x = cx; list[i].y = cy; list[i].time = simTime; list[i].byId = bot.id;
      merged = true;
    }
  }
  if (!merged) {
    list.push({ x: cx, y: cy, time: simTime, byId: bot.id });
    if (list.length > 14) list.shift();
  }
  for (let i = 0; i < coverNodes.length; i++) {
    const n = coverNodes[i];
    const d = Math.hypot(n.x - cx, n.y - cy);
    if (d <= 28 || (d <= 68 && !rayHitsVision(bot.x, bot.y, n.x, n.y))) spotClearedAt[i] = simTime;
  }
  const nextSus = pickNextUnclearSuspect(cx, cy, bot);
  bot.belief = nextSus
    ? { x: nextSus.x, y: nextSus.y, time: simTime, source: 'SEARCH', confidence: 0.48 }
    : null;

  if (broadcast) {
    if (bot.calloutCd <= 0) {
      bot.calloutCd = 2.4;
      say(bot, nextSus ? '此点已空·转搜' : '周边已清空', 1.2);
    }
    for (const ally of squad) {
      if (ally === bot || !ally.alive || ally.jamTimer > 0 || !ally.belief) continue;
      // Don't disturb someone who has live visual contact on the real player!
      if (ally.canSee || (ally.belief.source === 'SEEN' && simTime - ally.belief.time < 1.2)) continue;
      if (Math.hypot(ally.belief.x - cx, ally.belief.y - cy) <= 78) {
        const withinComms = captainAlive() || Math.hypot(ally.x - bot.x, ally.y - bot.y) <= 360;
        if (withinComms) {
          ally.belief = nextSus
            ? { x: nextSus.x, y: nextSus.y, time: simTime, source: 'SEARCH', confidence: 0.48 }
            : null;
          if (!ally.belief && ally.task.type !== 'PATROL') {
            ally.dutyMemory = null;
            assignTask(ally, 'PATROL');
            think(ally, `${bot.id}确认可疑点已空且周边无新目标`, '解除警戒恢复巡逻');
          }
        }
      }
    }
  }
  worldModel.dirty = true;
  coordinatorUrgent = true;
  return nextSus;
}

function updateWorldModel() {
  const wasDirty = worldModel.dirty;
  const wmDt = simTime - lastWorldModelTick;
  if (!wasDirty && wmDt < 0.25) return; // 4Hz + event-driven dirty flag
  const elapsedWm = clamp(wmDt, 0, 0.5);
  lastWorldModelTick = simTime;
  worldModel.dirty = false;
  if (wasDirty) coordinatorDirty = true;

  // Prune expired clearedSpots (>12s)
  for (let i = worldModel.clearedSpots.length - 1; i >= 0; i--) {
    if (simTime - worldModel.clearedSpots[i].time > 12.0) worldModel.clearedSpots.splice(i, 1);
  }

  const informed = squad.filter((s) => s.alive && s.jamTimer <= 0 && s.belief);
  if (informed.length === 0) {
    worldModel.belief = null;
    worldModel.frontiers = [];
    worldModel.unseenCells = [];
    worldModel.thermalPeekSlots = [];
    worldModel.stalemateSec = 0;
    worldModel.containmentRatio = 0;
    worldModel.leakCount = 0;
    worldModel.activeEngagers = [];
    worldModel.engagerAngles = [];
    worldModel.echelonPairs = [];
    worldModel.enemyPinned = 0;
    worldModel.advantageScore = 0;
    tempGrid.fill(0.05);
    crouchTempGrid.fill(0.05);
    penumbraGrid.fill(0);
    crouchPenumbraGrid.fill(0);
    cellCoverType.fill(0);
    for (const s of squad) { s.retreatPlan = null; s.echelonPartnerId = null; }
    return;
  }

  // Pick freshest/highest-confidence UNCLEARED consensus belief (prioritize live visual contact)
  const sortedBeliefs = [...informed].sort((a, b) => {
    const aCleared = !a.canSee && isSpotCleared(a.belief.x, a.belief.y, a.belief.time) ? -60 : 0;
    const bCleared = !b.canSee && isSpotCleared(b.belief.x, b.belief.y, b.belief.time) ? -60 : 0;
    const aScore = (a.canSee ? 100 : 0) + a.belief.confidence * 24 - (simTime - a.belief.time) * 3 + aCleared;
    const bScore = (b.canSee ? 100 : 0) + b.belief.confidence * 24 - (simTime - b.belief.time) * 3 + bCleared;
    return bScore - aScore;
  });
  const refBelief = sortedBeliefs[0].belief;
  worldModel.belief = { ...refBelief };

  // 1) Combined Dual-FOV Threat Wavefront
  const wave = computeCombinedVisionFrontiers(refBelief.x, refBelief.y);
  worldModel.frontiers = wave.frontiers;
  worldModel.unseenCells = wave.unseenCells;
  worldModel.containmentRatio = wave.containmentRatio;
  worldModel.leakCount = wave.leakCount;

  // 1B) Tactical Temperature Field + Thermal-Boundary Wide-Peek / Far-Wall Standoff Slots!
  computeTemperatureField(refBelief.x, refBelief.y, wave.frontiers, wave.unseenCells, refBelief.confidence ?? 0.8);
  worldModel.thermalPeekSlots = buildThermalPeekSlots(refBelief.x, refBelief.y, wave.frontiers);

  // 2) Active Firefight, Pinning Momentum & Silent-Hide Stalemate Pressure!
  const activeEngagers = informed.filter((s) => s.canSee || (simTime - s.lastSeenTime < 1.6 && s.task.type === 'HOLD_ANGLE'));
  worldModel.activeEngagers = activeEngagers;
  worldModel.engagerAngles = activeEngagers.map((s) => Math.atan2(s.y - refBelief.y, s.x - refBelief.x));

  const playerRecentFire = (simTime - player.lastFireTime) < 2.2;
  if (activeEngagers.length > 0 || playerRecentFire) {
    worldModel.stalemateSec = 0;
  } else {
    worldModel.stalemateSec = Math.min(20, worldModel.stalemateSec + elapsedWm);
  }
  const targetPin = activeEngagers.length > 0
    ? clamp(0.62 + (activeEngagers.length >= 2 ? 0.25 : 0) + (playerRecentFire ? 0.13 : 0), 0, 1)
    : Math.max(0, worldModel.enemyPinned - 0.18);
  worldModel.enemyPinned = targetPin;

  // Update per-engager combat load (drives whether a teammate wants to pair up as close RELIEF_STANDBY)
  for (const s of squad) {
    if (!s.alive) { s.duelLoad = 0; continue; }
    const ammoNeed = 1 - (s.mag / s.cfg.magSize);
    const hpLoss = 1 - (s.hp / s.maxHp);
    const soloBonus = (s.canSee && activeEngagers.length === 1) ? 0.25 : 0;
    s.duelLoad = s.canSee || (simTime - s.lastSeenTime < 2.0)
      ? clamp(0.22 + ammoNeed * 0.45 + s.suppression * 0.35 + hpLoss * 0.25 + soloBonus, 0, 1)
      : 0;
  }

  // 3) Continuous Squad Battlefield Advantage Score in [-1, +1]
  let readyPower = 0;
  for (const s of informed) {
    const hpR = clamp(s.hp / s.maxHp, 0, 1);
    const magR = clamp(s.mag / s.cfg.magSize, 0, 1);
    const calmR = 1 - clamp(s.suppression, 0, 1);
    readyPower += hpR * 0.58 + magR * 0.24 + calmR * 0.18;
  }
  const recentCasualty = (simTime - lastCasualtyTime) < 6.0;
  const playerThreat = 1.75 + (playerRecentFire ? 0.55 : 0) + (recentCasualty ? 0.55 : 0) - worldModel.enemyPinned * 0.35;
  worldModel.combatReadyPower = readyPower;
  worldModel.playerThreat = playerThreat;
  worldModel.advantageScore = clamp((readyPower - playerThreat) / 2.5, -1, 1);

  // 4) Pre-plan & publish Retreat Pockets on Shared Blackboard for every active firing holder!
  //    Standby teammates read this so they NEVER stand in a holder's retreat lane or trap them in a narrow corridor!
  for (const s of squad) {
    s.echelonPartnerId = null;
    if (s.alive && s.jamTimer <= 0 && (s.task.type === 'HOLD_ANGLE' || s.task.type === 'ADVANCE_SUPPRESS')) {
      s.retreatPlan = computeHolderRetreatPlan(s, refBelief.x, refBelief.y, worldModel.frontiers);
    } else {
      s.retreatPlan = null;
    }
  }

  // 5) Detect Echeloned Two-Cover Fireteams (纵深双掩体火力组):
  //    At most 1 tight same-sector (<=30 deg, <=220px) near+far pair so same-cover buddy fireteams still form freely!
  const hasStandbyBuddy = new Set(
    squad.filter((s) => s.alive && s.task.type === 'STANDBY' && s.task.partnerId).map((s) => s.task.partnerId)
  );
  const holdShooters = informed.filter((s) =>
    s.task.type === 'HOLD_ANGLE' && s.task.slot && !hasStandbyBuddy.has(s.id) && s.task.intent !== 'RELIEF_TAKEOVER'
  );
  const echelonCandidates = [];
  for (let i = 0; i < holdShooters.length; i++) {
    for (let j = i + 1; j < holdShooters.length; j++) {
      const a = holdShooters[i], b = holdShooters[j];
      const obsA = a.task.slot.obsId ?? nearestCoverObsId(a.x, a.y);
      const obsB = b.task.slot.obsId ?? nearestCoverObsId(b.x, b.y);
      if (obsA >= 0 && obsB >= 0 && obsA === obsB) continue; // Different covers!
      const dA = Math.hypot(a.x - refBelief.x, a.y - refBelief.y);
      const dB = Math.hypot(b.x - refBelief.x, b.y - refBelief.y);
      const depthGap = Math.abs(dA - dB);
      if (depthGap < 45) continue; // Distinct near + far depth!
      const pairDist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pairDist > 220) continue;
      const angA = Math.atan2(a.y - refBelief.y, a.x - refBelief.x);
      const angB = Math.atan2(b.y - refBelief.y, b.x - refBelief.x);
      const sectorRad = Math.abs(angleDiff(angA, angB));
      if (sectorRad > 0.52) continue; // Tight same angular sector (<= ~30 deg)!
      // Both can fire cleanly without shooting through each other
      if (pointBlocksFiringSegment(a.x, a.y, b.x, b.y, refBelief.x, refBelief.y, a.r + 10)) continue;
      if (pointBlocksFiringSegment(b.x, b.y, a.x, a.y, refBelief.x, refBelief.y, b.r + 10)) continue;
      const near = dA <= dB ? a : b;
      const far = dA <= dB ? b : a;
      echelonCandidates.push({ near, far, sectorRad, score: sectorRad * 100 + pairDist * 0.25 });
    }
  }
  echelonCandidates.sort((a, b) => a.score - b.score);
  const usedEchelon = new Set();
  worldModel.echelonPairs = [];
  for (const c of echelonCandidates) {
    if (worldModel.echelonPairs.length >= 1) break;
    if (usedEchelon.has(c.near.id) || usedEchelon.has(c.far.id)) continue;
    usedEchelon.add(c.near.id);
    usedEchelon.add(c.far.id);
    c.near.echelonPartnerId = c.far.id;
    c.far.echelonPartnerId = c.near.id;
    worldModel.echelonPairs.push({
      nearId: c.near.id, farId: c.far.id,
      sectorDeg: Math.round((c.sectorRad * 180) / Math.PI)
    });
  }
}

function captainAlive() {
  const cpt = squad.find((s) => s.role === 'CPT' && s.alive);
  return !!(cpt && cpt.jamTimer <= 0);
}

function markSquadContact(x, y) {
  if (!squadCombat.lastPos || Math.hypot(x - squadCombat.lastPos.x, y - squadCombat.lastPos.y) > 45) {
    worldModel.dirty = true;
    for (let i = 0; i < coverNodes.length; i++) {
      if (Math.hypot(coverNodes[i].x - x, coverNodes[i].y - y) <= 150) spotClearedAt[i] = -99;
    }
  }
  // Fresh contact invalidates stale "cleared" marks near the real contact spot
  if (worldModel.clearedSpots && worldModel.clearedSpots.length > 0) {
    for (let i = worldModel.clearedSpots.length - 1; i >= 0; i--) {
      if (Math.hypot(worldModel.clearedSpots[i].x - x, worldModel.clearedSpots[i].y - y) < 75) {
        worldModel.clearedSpots.splice(i, 1);
      }
    }
  }
  squadCombat.active = true;
  squadCombat.lastContactTime = simTime;
  squadCombat.lastPos = { x, y };
}

function stateColor(taskType) {
  switch (taskType) {
    case 'HOLD_ANGLE': return '#ef4444';       // Red: 架枪
    case 'ADVANCE_SPRINT': return '#22c55e';   // Green: 快推
    case 'ADVANCE_SUPPRESS': return '#f97316'; // Orange: 压推
    case 'STANDBY': return '#6366f1';          // Indigo: 待命
    case 'COVER_RELOAD': return '#eab308';     // Yellow: 掩体/换弹
    case 'SEARCH_CLEAR': return '#a855f7';     // Purple: 切角清点
    case 'JAMMED': return '#38bdf8';           // Sky: 致盲
    default: return '#94a3b8';                 // Slate: 巡逻
  }
}

const TASK_LABELS = {
  PATROL: '巡逻', HOLD_ANGLE: '架枪', ADVANCE_SPRINT: '快推',
  ADVANCE_SUPPRESS: '压推', STANDBY: '待命', COVER_RELOAD: '掩体',
  SEARCH_CLEAR: '清点', JAMMED: '致盲'
};

function say(bot, text, duration = 1.6) { bot.sayText = text; bot.sayTimer = duration; }

function think(bot, reason, conclusion) {
  if (!bot || !bot.thoughts) return;
  const key = `${reason}=>${conclusion}`;
  if (bot.lastThinkKey === key && simTime - bot.lastThinkTime < 2.0) return;
  bot.lastThinkKey = key;
  bot.lastThinkTime = simTime;
  const entry = { t: simTime, reason, conclusion };
  bot.thoughts.push(entry);
  if (bot.thoughts.length > 45) bot.thoughts.shift();
  if (onThink) onThink(bot, entry);
}

function updateHud() {}

function emitSignal(type, source, x, y, targetX, targetY, text, hops = 0, confidence = null) {
  const maxR = type === 'RADIO' ? 920 : (type === 'GUNSHOT' ? 680 : (type === 'ALLY_GUNFIRE' ? 640 : 340));
  const speed = type === 'RADIO' ? 980 : (type === 'GUNSHOT' ? 740 : (type === 'ALLY_GUNFIRE' ? 700 : 420));
  const conf = confidence ?? (type === 'RADIO' ? 0.88 : (type === 'SHOUT' ? 0.78 : (type === 'GUNSHOT' ? 0.74 : 0.52)));
  signals.push({ type, sourceId: source ? source.id : null, x, y, targetX, targetY, text, hops, confidence: conf, r: 8, maxR, speed, delivered: new Set(source ? [source.id] : []) });
}

function deliverSignal(sig, receiver) {
  if (!receiver.alive || receiver.jamTimer > 0) return;
  const dist = Math.hypot(receiver.x - sig.x, receiver.y - sig.y);
  const wallLayers = countCoverLayersBetween(sig.x, sig.y, receiver.x, receiver.y);

  // Realistic acoustics: walls mildly muffle sound per layer (smoke blocks vision, NOT sound!)
  if (sig.type === 'GUNSHOT' || sig.type === 'ALLY_GUNFIRE') {
    const atten = Math.pow(0.88, wallLayers);
    if (dist > sig.maxR * atten) return;
  } else if (sig.type === 'SHOUT') {
    const atten = Math.pow(0.84, wallLayers);
    if (dist > sig.maxR * atten) return;
  }

  const age = receiver.belief ? simTime - receiver.belief.time : Infinity;
  const hasFreshVisual = receiver.belief && receiver.belief.source === 'SEEN' && age < 1.2;

  if (sig.type === 'GUNSHOT' || sig.type === 'ALLY_GUNFIRE') {
    const isAllyFire = sig.type === 'ALLY_GUNFIRE';
    const newConf = clamp((isAllyFire ? 0.52 : 0.74) - (dist / 1200) - wallLayers * 0.06, 0.34, 0.74);
    // Perception Hygiene: noisy acoustic gunshots wake PATROL / stale (>4.5s) soldiers,
    // NEVER overwrite or disrupt an already-active combat / paired STANDBY buddy's steadier intel!
    const steadyStandbyBuddy = receiver.task.type === 'STANDBY' && !!receiver.task.partnerId && !!receiver.belief;
    const alreadyActiveCombat = receiver.belief && receiver.task.type !== 'PATROL' && age < 4.5;
    if (hasFreshVisual || steadyStandbyBuddy || alreadyActiveCombat || (receiver.belief && age < 3.0 && receiver.belief.confidence >= newConf)) return;

    const wasPatrol = receiver.task.type === 'PATROL';
    commLinks.push({ type: sig.type, x1: sig.x, y1: sig.y, x2: receiver.x, y2: receiver.y, alpha: 0.55 });
    if (!isAllyFire) markSquadContact(sig.targetX, sig.targetY);

    // Moderate acoustic bearing blur snapped to walkable space (no phantom points inside walls or across the map!)
    const blur = 22 + (dist / 680) * 48 + wallLayers * 14;
    const rawJx = clamp(sig.targetX + (Math.random() - 0.5) * blur * 2, WALL + 20, W - WALL - 20);
    const rawJy = clamp(sig.targetY + (Math.random() - 0.5) * blur * 2, WALL + 20, H - WALL - 20);
    const walkCell = nearestWalkableCell((rawJx / NAV_CELL) | 0, (rawJy / NAV_CELL) | 0);
    const jx = walkCell.c * NAV_CELL + NAV_CELL * 0.5;
    const jy = walkCell.r * NAV_CELL + NAV_CELL * 0.5;
    receiver.belief = { x: jx, y: jy, time: simTime, source: 'HEARD', confidence: newConf };
    worldModel.dirty = true;
    if (wasPatrol) coordinatorUrgent = true;
    const wallNote = wallLayers > 0 ? `(隔${wallLayers}墙衰减)` : '';
    think(receiver, isAllyFire ? `听到队友方向交火枪声${wallNote}` : `听到远处枪声${wallNote}`, `锁定大致方位(${Math.round(jx)},${Math.round(jy)})进入战备`);
    if (receiver.calloutCd <= 0) {
      receiver.calloutCd = 3.2;
      // Anti-laundering: CPT ONLY broadcasts RADIO on clear/close shots (newConf >= 0.60), preserving real confidence!
      if (receiver.role === 'CPT' && receiver.relayCd <= 0 && newConf >= 0.60) {
        receiver.relayCd = 2.8;
        say(receiver, '听见枪声·通联', 1.4);
        emitSignal('RADIO', receiver, receiver.x, receiver.y, jx, jy, 'HEARD', 0, newConf);
      } else {
        say(receiver, isAllyFire ? '队友交火!' : '听见枪声', 1.2);
        emitSignal('SHOUT', receiver, receiver.x, receiver.y, jx, jy, 'HEARD', 0, newConf);
      }
    }
  } else if (sig.type === 'SHOUT' || sig.type === 'RADIO') {
    const sigConf = sig.confidence ?? (sig.type === 'RADIO' ? 0.88 : 0.76);
    // Reject debunked/already-cleared spots unless this is fresh high-confidence visual contact!
    if (sigConf < 0.85 && isSpotCleared(sig.targetX, sig.targetY, simTime - 5.0)) return;
    if (sigConf >= 0.62) markSquadContact(sig.targetX, sig.targetY);
    const hasBetterIntel = hasFreshVisual ||
      (receiver.belief && age < 4.0 && receiver.belief.confidence > sigConf + 0.08) ||
      (receiver.belief && receiver.belief.source === 'RADIO' && age < 2.2 && sig.type === 'SHOUT' && receiver.belief.confidence >= sigConf);
    if (!hasBetterIntel) {
      const hadBelief = !!receiver.belief;
      const shift = hadBelief ? Math.hypot(sig.targetX - receiver.belief.x, sig.targetY - receiver.belief.y) : 999;
      commLinks.push({ type: sig.type, x1: sig.x, y1: sig.y, x2: receiver.x, y2: receiver.y, alpha: 0.7 });
      receiver.belief = { x: sig.targetX, y: sig.targetY, time: simTime, source: sig.type, confidence: sigConf };
      if (!hadBelief || shift > 55) {
        worldModel.dirty = true;
        if (!hadBelief) coordinatorUrgent = true;
        think(receiver, `收到${sig.type === 'RADIO' ? '电台' : '呼喊'}情报`, `更新记忆(${Math.round(sig.targetX)},${Math.round(sig.targetY)})`);
      }
      // Anti-laundering: CPT relays verified/clear SHOUT via RADIO preserving real confidence (never upgrades a 0.46 guess to 0.88!)
      if (receiver.role === 'CPT' && sig.type === 'SHOUT' && sigConf >= 0.62 && receiver.relayCd <= 0 && receiver.jamTimer <= 0) {
        receiver.relayCd = 2.6;
        say(receiver, '电台转发', 1.4);
        emitSignal('RADIO', receiver, receiver.x, receiver.y, sig.targetX, sig.targetY, 'CONTACT', 0, Math.min(0.88, sigConf + 0.06));
      } else if (sig.type === 'SHOUT' && (sig.hops || 0) < 2 && receiver.relayCd <= 0) {
        // Multi-hop voice relay: if any teammate behind still lacks fresh intel, pass the callout onward!
        const hasUninformedAlly = squad.some((o) => o !== receiver && o.alive && o.jamTimer <= 0 && (!o.belief || simTime - o.belief.time > 3.5));
        if (hasUninformedAlly) {
          receiver.relayCd = 2.6;
          say(receiver, '接敌传讯!', 1.2);
          emitSignal('SHOUT', receiver, receiver.x, receiver.y, sig.targetX, sig.targetY, 'RELAY', (sig.hops || 0) + 1, sigConf * 0.94);
          think(receiver, '后方仍有队友未获敌情', `向后接力呼喊(第${(sig.hops || 0) + 1}跳)`);
        } else if (receiver.sayTimer <= 0) {
          say(receiver, '收到', 1.0);
        }
      } else if (receiver.sayTimer <= 0 && (!hadBelief || shift > 55)) {
        say(receiver, '收到', 1.0);
      }
    }
  }
}

function updateSignals(dt) {
  for (let i = signals.length - 1; i >= 0; i--) {
    const s = signals[i];
    s.r += s.speed * dt;
    for (const m of squad) {
      if (!m.alive || s.delivered.has(m.id)) continue;
      if (Math.hypot(m.x - s.x, m.y - s.y) <= s.r) {
        s.delivered.add(m.id);
        deliverSignal(s, m);
      }
    }
    if (s.r >= s.maxR) signals.splice(i, 1);
  }
  for (let i = commLinks.length - 1; i >= 0; i--) {
    commLinks[i].alpha -= dt * 0.95;
    if (commLinks[i].alpha <= 0) commLinks.splice(i, 1);
  }
}

// =========================================================================
// SECTION: LAYER 1 — Marginal Utility Decision Engine + GOAP-lite Chaining
// =========================================================================
function assignTask(bot, type, opts = {}) {
  const keepIdle = (type === 'HOLD_ANGLE' && bot.task && bot.task.type === 'HOLD_ANGLE' && opts.preserveIdle);
  bot.task = {
    type,
    intent: opts.intent || type,
    slot: opts.slot || null,
    exitTarget: opts.exitTarget || null,
    frontierId: opts.frontierId ?? -1,
    partnerId: opts.partnerId || null,
    relievingFor: opts.relievingFor || null,
    relievingUntil: opts.relievingUntil || 0,
    swapPartnerId: opts.swapPartnerId || null,
    swapWaitUntil: opts.swapWaitUntil || 0,
    swapOrigin: opts.swapOrigin || null,
    nextIntent: opts.nextIntent || null,
    startedWithSight: !!opts.startedWithSight,
    startedAt: simTime,
    leaseUntil: simTime + (opts.leaseSec ?? tune.leaseSec),
    beliefAnchor: bot.belief ? { x: bot.belief.x, y: bot.belief.y } : null,
    pieStep: 0,
    pieTimer: 0.45,
    piePivot: opts.piePivot || null,
    pieWallSide: opts.pieWallSide || 1,
    pieStartAng: opts.pieStartAng || 0,
    pieRadius: opts.pieRadius || 68,
    reason: opts.reason || ''
  };
  if (!keepIdle) bot.idleHoldSec = 0;
  bot.stationary = false;
  bot.path = [];
  bot.pathGoal = null;
  bot._stuckRef = null;
}

function computeMinAngleSepDeg(ang, anglesList) {
  if (!anglesList || anglesList.length === 0) return 95;
  let minRad = Math.PI;
  for (const a of anglesList) {
    const d = Math.abs(angleDiff(ang, a));
    if (d < minRad) minRad = d;
  }
  return (minRad * 180) / Math.PI;
}

// =========================================================================
// EQS HARD FEASIBILITY FILTER: Clear Firing Lane (No Shooting Through Allies!)
// Disqualifies any firing slot whose line of fire passes through:
// 1) static walls, 2) any alive teammate's body, 3) any teammate's committed/relocating
//    slot or upcoming advance path, OR 4) steps inside another shooter's firing lane!
// =========================================================================
function hasClearFiringLane(bot, fromX, fromY, aimX, aimY, planState = null, ignoreAllyId = null) {
  // Standing firing height shoots cleanly OVER 1.48m low covers, still blocked by high covers!
  if (rayHitsCover3D(fromX, fromY, STAND_MUZZLE_H, aimX, aimY, getPlayerTargetH())) return false;

  // 1) Committed target slots & relocating/advancing intents on shared blackboard
  if (planState) {
    const claimed = planState.claimedSlots;
    for (let i = 0; i < claimed.length; i++) {
      const c = claimed[i];
      if (c.botId === bot.id || c.botId === ignoreAllyId) continue;
      if (pointBlocksFiringSegment(c.x, c.y, fromX, fromY, aimX, aimY, 24)) return false;
    }
    const advs = planState.advanceIntents;
    for (let i = 0; i < advs.length; i++) {
      const adv = advs[i];
      if (adv.id === bot.id || adv.id === ignoreAllyId) continue;
      if (pointBlocksFiringSegment(adv.destX, adv.destY, fromX, fromY, aimX, aimY, 26)) return false;
      if (adv.path) {
        const lim = Math.min(adv.path.length, 5);
        for (let k = 0; k < lim; k++) {
          if (pointBlocksFiringSegment(adv.path[k].x, adv.path[k].y, fromX, fromY, aimX, aimY, 22)) return false;
        }
      }
    }
    // Symmetric courtesy: do not claim a firing spot sitting inside an already-committed shooter's lane
    const lanes = planState.firingLanes;
    if (lanes) {
      for (let i = 0; i < lanes.length; i++) {
        const lane = lanes[i];
        if (lane.botId === bot.id || lane.botId === ignoreAllyId) continue;
        if (pointBlocksFiringSegment(fromX, fromY, lane.x1, lane.y1, lane.x2, lane.y2, 26)) return false;
      }
    }
  }

  // 2) Alive teammates' current positions, relocating destinations, and active fire lines
  for (let i = 0; i < squad.length; i++) {
    const o = squad[i];
    if (o === bot || !o.alive) continue;
    // During a 1-for-1 reload-relief swap, the departing reloader is actively vacating this exact firing corner!
    if (ignoreAllyId && o.id === ignoreAllyId && o.task.type === 'COVER_RELOAD') continue;
    if (pointBlocksFiringSegment(o.x, o.y, fromX, fromY, aimX, aimY, o.r + 11)) return false;
    // Relocating teammate's destination (even before they arrive!)
    if (o.task && o.task.slot && !o.stationary && o.task.type !== 'COVER_RELOAD') {
      if (pointBlocksFiringSegment(o.task.slot.x, o.task.slot.y, fromX, fromY, aimX, aimY, 24)) return false;
    }
    // Don't sit directly in front of another live shooter's barrel
    if ((o.task.type === 'HOLD_ANGLE' || o.task.type === 'ADVANCE_SUPPRESS') && o.aimDebug) {
      if (pointBlocksFiringSegment(fromX, fromY, o.x, o.y, o.aimDebug.x, o.aimDebug.y, 26)) return false;
    }
  }
  return true;
}

// Check if a slot was already claimed by a higher-priority teammate in planState or an anchored stationary shooter
function isSlotPreemptedInPlan(bot, x, y, radius, planState, ignoreAllyId = null) {
  if (planState && planState.claimedSlots) {
    for (let i = 0; i < planState.claimedSlots.length; i++) {
      const c = planState.claimedSlots[i];
      if (c.botId !== bot.id && c.botId !== ignoreAllyId && Math.hypot(c.x - x, c.y - y) < radius) return true;
    }
  }
  for (let i = 0; i < squad.length; i++) {
    const o = squad[i];
    if (o === bot || !o.alive || (ignoreAllyId && o.id === ignoreAllyId)) continue;
    if (o.task.type === 'HOLD_ANGLE' && o.stationary && o.task.slot && Math.hypot(o.task.slot.x - x, o.task.slot.y - y) < radius) {
      return true;
    }
  }
  return false;
}

// Unified cover+peek slot picker for SEAL_FRONTIER (O(1) Dijkstra thermal path exposure for EVERY candidate!)
function pickSealSlot(bot, threatX, threatY, frontier, frontiers, planState, thermalField = null) {
  const aimPt = frontier ? { x: frontier.aimX ?? frontier.x, y: frontier.aimY ?? frontier.y } : { x: threatX, y: threatY };
  let best = null, bestFinal = Infinity;

  const considerSlot = (cx, cy, sx, sy, obsId, safety, preVerified = false, retreatExp = null, isStandoff = false, isWidePeek = false, lanePreChecked = false, peekType = 'side', isLowCover = false) => {
    if (safety === 0) return;
    if (bot.armor && !bot.armor.canCrouch && isLowCover) return;
    const dThreat = Math.hypot(cx - threatX, cy - threatY);
    if (dThreat < 82) return;
    const retreatDist = Math.hypot(cx - sx, cy - sy);
    if (retreatDist > 52) return;
    if (isSlotClaimedByOther(bot, sx, sy, 32, planState.claimedSlots)) return;
    if (isSlotClaimedByOther(bot, cx, cy, 30, planState.claimedSlots)) return;
    if (!preVerified && retreatDist > 12 && !isStepClear(cx, cy, sx, sy, 9)) return;

    // HARD EQS CONSTRAINT: firing lane from slot -> aimPt MUST NOT pass through high walls, allies, or relocating allies!
    if (!lanePreChecked && !hasClearFiringLane(bot, cx, cy, aimPt.x, aimPt.y, planState)) return;

    const slotTemp = sampleCrouchTemp(sx, sy);
    const retExp = retreatExp ?? (retreatDist > 10 ? fastSegmentTemp(cx, cy, sx, sy).integral : 0);
    const smokePen = segHitsSmoke(cx, cy, aimPt.x, aimPt.y) ? 95 : 0;
    const dBot = Math.hypot(cx - bot.x, cy - bot.y);
    const farPenalty = dThreat > 280 ? (dThreat - 280) * 1.15 : 0;
    const tempCost = slotTemp * 115;
    const lowCoverPen = isLowCover ? 16 : 0; // Prefer high cover corners over crouch-only low cover
    const noTacPen = (bot.armor && !bot.armor.canTactical && isWidePeek) ? 28 : 0;
    const retreatCost = retreatDist * 0.45 + retExp * 22;
    const slotAng = Math.atan2(cy - threatY, cx - threatX);
    const crossfireDeg = computeMinAngleSepDeg(slotAng, planState.coveredAngles);
    const crossBonus = -Math.min(35, (crossfireDeg / 90) * 35);
    const baseSc = dBot * 0.30 + Math.abs(dThreat - 195) * 0.56 + farPenalty + tempCost + lowCoverPen + noTacPen + retreatCost + crossBonus + smokePen;

    let exp = 0, peak = slotTemp;
    if (dBot > 24) {
      if (thermalField) {
        const q = queryThermalField(thermalField, cx, cy, slotTemp);
        exp = q.exposure; peak = q.peak;
      } else {
        const m = measureRealPathExposure(bot.x, bot.y, cx, cy, bot);
        exp = m.exposure; peak = m.peak;
      }
    }
    const finalSc = baseSc + exp * 11.5 + peak * 22;
    if (finalSc < bestFinal) {
      bestFinal = finalSc;
      best = {
        slot: { x: cx, y: cy, shadowX: sx, shadowY: sy, obsId, isStandoff, isWidePeek, peekType, isLowCover },
        safety, slotTemp, dThreat, dBot, crossfireDeg, pathExposure: exp, peakTemp: peak
      };
    }
  };

  // Include current HOLD_ANGLE slot as zero-travel candidate ONLY if it still has a real 1-step cold retreat!
  if (bot.task.type === 'HOLD_ANGLE' && bot.task.slot) {
    const cs = bot.task.slot;
    const sh = findImmediateColdRetreat(cs.x, cs.y, threatX, threatY, 48, frontiers, bot);
    const sx = sh ? sh.x : (cs.shadowX ?? cs.x);
    const sy = sh ? sh.y : (cs.shadowY ?? cs.y);
    const saf = evaluateCoverSafety(sx, sy, threatX, threatY, frontiers, 'crouch');
    const obsId = cs.obsId ?? (sh?.obsId ?? -1);
    considerSlot(cs.x, cs.y, sx, sy, obsId, saf, !!sh, null, !!cs.isStandoff, !!cs.isWidePeek, false, cs.peekType || (isObsHigh(obsId) ? 'side' : 'low_over'), !isObsHigh(obsId));
  }

  // 1) Classic tight cover corners for high covers + in-place shoot-over slots for low covers
  const angleClear = new Uint8Array(angleNodes.length);
  for (let i = 0; i < angleNodes.length; i++) {
    const a = angleNodes[i];
    if (Math.hypot(a.x - threatX, a.y - threatY) >= 82 && hasClearFiringLane(bot, a.x, a.y, aimPt.x, aimPt.y, planState)) {
      angleClear[i] = 1;
    }
  }
  for (let ni = 0; ni < coverNodes.length; ni++) {
    const n = coverNodes[ni];
    const safety = getCoverNodeSafety(ni, threatX, threatY, frontiers, 'crouch');
    if (safety === 0) continue;
    if (!n.isHigh) {
      // Low cover: stand up in place to shoot over, crouch down to hide! (cheap distance check first)
      if (Math.hypot(n.x - threatX, n.y - threatY) >= 82 && !isSlotClaimedByOther(bot, n.x, n.y, 30, planState.claimedSlots)) {
        considerSlot(n.x, n.y, n.x, n.y, n.obsId, safety, true, 0, false, false, false, 'low_over', true);
      }
      continue;
    }
    const obsAngles = angleNodesByObs[n.obsId];
    if (!obsAngles) continue;
    let bestCorner = null, bestCornerD = 52.001;
    for (let ai = 0; ai < obsAngles.length; ai++) {
      const a = obsAngles[ai];
      if (!angleClear[a.idx]) continue;
      const dA = Math.hypot(a.x - n.x, a.y - n.y);
      if (dA < bestCornerD) { bestCornerD = dA; bestCorner = a; }
    }
    if (!bestCorner) continue;
    considerSlot(bestCorner.x, bestCorner.y, n.x, n.y, n.obsId, safety, false, null, false, false, true, 'side', false);
  }

  // 2) Thermal-boundary Wide-Peek, Far-Wall Standoff & Low-Cover Shoot-Over slots (pre-verified!)
  const tps = worldModel.thermalPeekSlots || [];
  for (let i = 0; i < tps.length; i++) {
    const tp = tps[i];
    considerSlot(tp.x, tp.y, tp.shadowX, tp.shadowY, tp.obsId, tp.safety, true, tp.retreatExp, tp.isStandoff, tp.isWidePeek, false, tp.peekType || 'side', !!tp.isLowCover);
  }

  return best;
}

// Unified flank / forward-push slot picker (cheap geometry filters FIRST + O(1) Dijkstra thermal path exposure!)
function pickFlankSlot(bot, threatX, threatY, frontiers, planState, thermalField = null) {
  const curDist = Math.hypot(bot.x - threatX, bot.y - threatY);
  const refAngles = planState.engagerAngles.length > 0 ? planState.engagerAngles : planState.coveredAngles;
  let best = null, bestFinal = -Infinity;

  const scoreFlank = (cx, cy, sx, sy, obsId, safety, directLosToBelief, matchedFrontier, retreatDist, retreatExp, isStandoff, isWidePeek, dThreat, dBot, distGain, crossfireDeg, peekType = 'side', isLowCover = false) => {
    if (bot.armor && !bot.armor.canCrouch && isLowCover) return;
    const slotTemp = sampleCrouchTemp(sx, sy);
    const retExp = retreatExp ?? (retreatDist > 10 ? fastSegmentTemp(cx, cy, sx, sy).integral : 0);
    const crossVal = Math.min(40, (crossfireDeg / 95) * 40);
    const losVal = directLosToBelief ? 28 : 8;
    const closeVal = clamp(distGain * 0.25, -10, 32);
    const coolVal = (1 - slotTemp) * 30;
    const lowPen = isLowCover ? 10 : 0;
    const noTacPen = (bot.armor && !bot.armor.canTactical && isWidePeek) ? 20 : 0;
    const retreatPen = retreatDist * 0.32 + retExp * 16;
    const travelPen = dBot * 0.14;
    const idealPen = Math.abs(dThreat - 145) * 0.12;
    const baseVal = crossVal + losVal + closeVal + coolVal - lowPen - noTacPen - retreatPen - travelPen - idealPen;

    let exp = 0, peak = slotTemp;
    if (thermalField) {
      const q = queryThermalField(thermalField, cx, cy, slotTemp);
      exp = q.exposure; peak = q.peak;
    } else {
      const m = measureRealPathExposure(bot.x, bot.y, cx, cy, bot);
      exp = m.exposure; peak = m.peak;
    }
    const finalVal = baseVal - exp * 9.5 - peak * 18;
    if (finalVal > bestFinal) {
      bestFinal = finalVal;
      best = {
        slot: { x: cx, y: cy, shadowX: sx, shadowY: sy, obsId, isStandoff, isWidePeek, peekType, isLowCover },
        targetFrontier: matchedFrontier,
        safety, slotTemp, dThreat, dBot, distGain, crossfireDeg, directLosToBelief,
        pathExposure: exp, peakTemp: peak
      };
    }
  };

  // 1) Classic tight cover corners (pre-evaluate each angleNode's firing lane ONCE!)
  const angBelief = new Uint8Array(angleNodes.length);
  const angFront = new Array(angleNodes.length).fill(null);
  for (let i = 0; i < angleNodes.length; i++) {
    const a = angleNodes[i];
    const dT = Math.hypot(a.x - threatX, a.y - threatY);
    if (dT < 78 || dT > 280) continue;
    if (Math.hypot(a.x - bot.x, a.y - bot.y) < 36) continue;
    if (hasClearFiringLane(bot, a.x, a.y, threatX, threatY, planState)) {
      angBelief[i] = 1;
      angFront[i] = frontiers[0] || null;
    } else {
      for (let fi = 0; fi < frontiers.length; fi++) {
        const f = frontiers[fi];
        const fx = f.aimX ?? f.x, fy = f.aimY ?? f.y;
        if (hasClearFiringLane(bot, a.x, a.y, fx, fy, planState)) { angFront[i] = f; break; }
      }
    }
  }
  for (let ni = 0; ni < coverNodes.length; ni++) {
    const n = coverNodes[ni];
    const safety = getCoverNodeSafety(ni, threatX, threatY, frontiers, 'crouch');
    if (safety === 0) continue;
    if (!n.isHigh) {
      const dThreat = Math.hypot(n.x - threatX, n.y - threatY);
      if (dThreat < 78 || dThreat > 280) continue;
      const dBot = Math.hypot(n.x - bot.x, n.y - bot.y);
      if (dBot < 36) continue;
      const slotAng = Math.atan2(n.y - threatY, n.x - threatX);
      const crossfireDeg = computeMinAngleSepDeg(slotAng, refAngles);
      const distGain = curDist - dThreat;
      if (distGain < 32 && !(crossfireDeg >= 40 && dThreat <= curDist + 35 && dThreat <= 245)) continue;
      if (isSlotClaimedByOther(bot, n.x, n.y, 34, planState.claimedSlots)) continue;
      const seesBelief = hasClearFiringLane(bot, n.x, n.y, threatX, threatY, planState);
      let seesF = null;
      if (!seesBelief) {
        for (let fi = 0; fi < frontiers.length; fi++) {
          const f = frontiers[fi];
          if (hasClearFiringLane(bot, n.x, n.y, f.aimX ?? f.x, f.aimY ?? f.y, planState)) { seesF = f; break; }
        }
      }
      if (!seesBelief && !seesF) continue;
      scoreFlank(n.x, n.y, n.x, n.y, n.obsId, safety, seesBelief, seesF || frontiers[0] || null, 0, 0, false, false, dThreat, dBot, distGain, crossfireDeg, 'low_over', true);
      continue;
    }
    const obsAngles = angleNodesByObs[n.obsId];
    if (!obsAngles) continue;
    let bestCorner = null, bestCornerD = 52.001, directLos = false, matchedF = null;
    for (let ai = 0; ai < obsAngles.length; ai++) {
      const a = obsAngles[ai];
      const sb = angBelief[a.idx] === 1;
      const sf = angFront[a.idx];
      if (!sb && !sf) continue;
      const dA = Math.hypot(a.x - n.x, a.y - n.y);
      if (dA > 52) continue;
      if ((sb && !directLos) || (sb === directLos && dA < bestCornerD)) {
        bestCorner = a; bestCornerD = dA; directLos = sb; matchedF = sf;
      }
    }
    if (!bestCorner) continue;
    const dThreat = Math.hypot(bestCorner.x - threatX, bestCorner.y - threatY);
    const dBot = Math.hypot(bestCorner.x - bot.x, bestCorner.y - bot.y);
    const slotAng = Math.atan2(bestCorner.y - threatY, bestCorner.x - threatX);
    const crossfireDeg = computeMinAngleSepDeg(slotAng, refAngles);
    const distGain = curDist - dThreat;
    if (distGain < 32 && !(crossfireDeg >= 40 && dThreat <= curDist + 35 && dThreat <= 245)) continue;
    if (isSlotClaimedByOther(bot, n.x, n.y, 34, planState.claimedSlots)) continue;
    if (isSlotClaimedByOther(bot, bestCorner.x, bestCorner.y, 34, planState.claimedSlots)) continue;
    if (bestCornerD > 12 && !isStepClear(bestCorner.x, bestCorner.y, n.x, n.y, 9)) continue;
    scoreFlank(bestCorner.x, bestCorner.y, n.x, n.y, n.obsId, safety, directLos, matchedF, bestCornerD, null, false, false, dThreat, dBot, distGain, crossfireDeg, 'side', false);
  }

  // 2) Thermal-boundary Wide-Peek, Far-Wall Standoff & Low-Cover slots
  const tps = worldModel.thermalPeekSlots || [];
  for (let i = 0; i < tps.length; i++) {
    const tp = tps[i];
    const dThreat = Math.hypot(tp.x - threatX, tp.y - threatY);
    if (dThreat < 78 || dThreat > 280) continue;
    const dBot = Math.hypot(tp.x - bot.x, tp.y - bot.y);
    if (dBot < 36) continue;
    const slotAng = Math.atan2(tp.y - threatY, tp.x - threatX);
    const crossfireDeg = computeMinAngleSepDeg(slotAng, refAngles);
    const distGain = curDist - dThreat;
    if (distGain < 32 && !(crossfireDeg >= 40 && dThreat <= curDist + 35 && dThreat <= 245)) continue;
    if (isSlotClaimedByOther(bot, tp.shadowX, tp.shadowY, 34, planState.claimedSlots)) continue;
    if (isSlotClaimedByOther(bot, tp.x, tp.y, 34, planState.claimedSlots)) continue;

    const seesBelief = hasClearFiringLane(bot, tp.x, tp.y, threatX, threatY, planState);
    let seesF = null;
    if (!seesBelief) {
      for (let fi = 0; fi < frontiers.length; fi++) {
        const f = frontiers[fi];
        const fx = f.aimX ?? f.x, fy = f.aimY ?? f.y;
        if (hasClearFiringLane(bot, tp.x, tp.y, fx, fy, planState)) { seesF = f; break; }
      }
    }
    if (!seesBelief && !seesF) continue;
    scoreFlank(tp.x, tp.y, tp.shadowX, tp.shadowY, tp.obsId, tp.safety, seesBelief, seesF || frontiers[0] || null, tp.retreatDist, tp.retreatExp, tp.isStandoff, tp.isWidePeek, dThreat, dBot, distGain, crossfireDeg, tp.peekType || 'side', !!tp.isLowCover);
  }

  return best;
}

// Measure perpendicular passing width of a corridor at (px, py) relative to unit travel axis (axisX, axisY)
function measureCorridorWidth(px, py, axisX, axisY) {
  const nx = -axisY, ny = axisX;
  const maxProbe = 60;
  const rL = raycastObstacles(px, py, px + nx * maxProbe, py + ny * maxProbe);
  const rR = raycastObstacles(px, py, px - nx * maxProbe, py - ny * maxProbe);
  const dL = rL.hit ? Math.hypot(rL.x - px, rL.y - py) : maxProbe;
  const dR = rR.hit ? Math.hypot(rR.x - px, rR.y - py) : maxProbe;
  return dL + dR;
}

// World Model / Blackboard helper: pre-plan where a holding shooter will withdraw when reloading/suppressed
function computeHolderRetreatPlan(h, threatX, threatY, frontiers) {
  const slot = h.task.slot;
  const prefObs = slot?.obsId ?? nearestCoverObsId(h.x, h.y);
  // 1) Prefer the holder's own unified shadow point if genuinely cold, safe & 1 unobstructed step away!
  if (slot && slot.shadowX !== undefined) {
    const dSh = Math.hypot(slot.shadowX - h.x, slot.shadowY - h.y);
    const saf = evaluateCoverSafety(slot.shadowX, slot.shadowY, threatX, threatY, frontiers, 'crouch');
    const shTemp = sampleCrouchTemp(slot.shadowX, slot.shadowY);
    if (saf >= 1 && shTemp <= 0.30 && dSh <= 54 && (dSh <= 12 || isStepClear(h.x, h.y, slot.shadowX, slot.shadowY, 9))) {
      return { x: slot.shadowX, y: slot.shadowY, obsId: prefObs, fromX: h.x, fromY: h.y, isLowCover: !isObsHigh(prefObs) };
    }
  }
  // 2) Immediate 1-step solid cold shadow (high cover preferred over low cover!)
  const imm = findImmediateColdRetreat(h.x, h.y, threatX, threatY, 54, frontiers, h);
  if (imm && (imm.dist >= 14 || !imm.isHigh)) {
    return { x: imm.x, y: imm.y, obsId: imm.obsId, fromX: h.x, fromY: h.y, isLowCover: !imm.isHigh };
  }
  // 3) Fallback: nearest cold coverNode (prefer high cover)
  let best = null, bestSc = Infinity;
  for (const n of coverNodes) {
    const d = Math.hypot(n.x - h.x, n.y - h.y);
    if (d < 18 || d > 115) continue;
    if (!raycastObstacles3D(threatX, threatY, PLAYER_STAND_EYE_H, n.x, n.y, CROUCH_HEAD_H).hit) continue;
    const saf = evaluateCoverSafety(n.x, n.y, threatX, threatY, frontiers, 'crouch');
    if (saf < 1) continue;
    const wallBlocked = raycastObstacles(h.x, h.y, n.x, n.y).hit;
    const highBonus = n.isHigh ? -26 : 16;
    const sc = d + sampleCrouchTemp(n.x, n.y) * 80 + (saf === 2 ? -36 : 22) + highBonus + (n.obsId === prefObs ? -24 : 18) + (wallBlocked ? 48 : 0);
    if (sc < bestSc) { bestSc = sc; best = n; }
  }
  return best ? { x: best.x, y: best.y, obsId: best.obsId, fromX: h.x, fromY: h.y, isLowCover: !best.isHigh } : null;
}

// Close support standby slot picker supporting two strict modes:
// - mode === 'buddy' (Style B Primary): strict 1-to-1 pairing with an UNPAIRED active shooter in a wide, off-retreat-axis pocket
//   + anti-pacing anchor (keeps current buddy pocket steady) + anti-clumping (>=54px from any other STANDBY!).
// - mode === 'fallback' (Style A Overflow): spreads overflow standby across DIFFERENT covers so 2-3 never crowd behind 1 wall!
function pickStandbySlot(bot, threatX, threatY, frontiers, planState = null, mode = 'buddy') {
  const holders = squad.filter((o) => o !== bot && o.alive && (o.task.type === 'HOLD_ANGLE' || o.task.type === 'ADVANCE_SUPPRESS'));
  // Active 2-man Buddy Pairing ONLY pairs with a HOLD_ANGLE firing anchor (not a moving ADVANCE_SUPPRESS runner!)
  const buddyHolders = squad.filter((o) =>
    o !== bot && o.alive && o.task.type === 'HOLD_ANGLE' &&
    !(planState && (planState.reliefCovered.get(o.id) || 0) >= 1)
  );
  if (mode === 'buddy' && buddyHolders.length === 0) return null;

  const hideStance = getSoldierHideStance(bot);
  const needHighOnly = hideStance === 'stand';
  const bodyHalfPx = getSoldierBodyHalfWidthPx(bot);
  const halfWidthPx = getSoldierCoverHalfWidthPx(bot);

  const searchNodes = (minSafety, strictCorridor) => {
    let best = null, bestScore = Infinity;

    const evalCandidate = (nx, ny, obsId, isCurrentAnchor = false, preSaf = -1) => {
      if (needHighOnly && !isObsHigh(obsId)) return;
      const saf = preSaf >= 0 ? preSaf : evaluateCoverSafetyBBox(nx, ny, threatX, threatY, frontiers, hideStance, halfWidthPx, bodyHalfPx);
      if (saf < minSafety) return;
      if (!isCurrentAnchor && isSlotClaimedByOther(bot, nx, ny, 30, planState?.claimedSlots)) return;
      const dThreat = Math.hypot(nx - threatX, ny - threatY);
      if (dThreat < 92) return;

      // Never stand inside any live or planned firing line
      const inLiveFire = holders.some((h) => h.aimDebug && pointBlocksFiringSegment(nx, ny, h.x, h.y, h.aimDebug.x, h.aimDebug.y, 28));
      if (inLiveFire) return;
      const inPlannedFire = planState?.firingLanes && planState.firingLanes.some((l) => l.botId !== bot.id && pointBlocksFiringSegment(nx, ny, l.x1, l.y1, l.x2, l.y2, 28));
      if (inPlannedFire) return;

      // ANTI-CLUMPING HARD FILTER: never pile 2-3 STANDBY soldiers behind the same wall!
      if (planState?.standbySlots) {
        for (const sb of planState.standbySlots) {
          if (sb.botId === bot.id) continue;
          if (Math.hypot(nx - sb.x, ny - sb.y) < 54) return;
        }
      }

      // HARD EQS FILTER: never sit inside ANY holder's reserved retreat pocket or retreat path!
      let blocksAnyRetreat = false;
      for (const h of holders) {
        const rp = h.retreatPlan;
        if (!rp) continue;
        if (Math.hypot(nx - rp.x, ny - rp.y) < 28 || distPointToSegment(nx, ny, h.x, h.y, rp.x, rp.y) < 22) {
          blocksAnyRetreat = true;
          break;
        }
      }
      if (blocksAnyRetreat && strictCorridor) return;

      const dBot = Math.hypot(nx - bot.x, ny - bot.y);
      const sameObsAsOtherStandby = planState?.standbyObsIds && planState.standbyObsIds.has(obsId);

      if (mode === 'buddy') {
        // Local-sector proximity rule: don't make a distant soldier detour >185px across the arena just to sit in standby!
        if (!isCurrentAnchor && dBot > 185) return;
        let partner = null, bestPartnerCost = Infinity;
        for (const h of buddyHolders) {
          const dx = nx - h.x, dy = ny - h.y;
          const dh = Math.hypot(dx, dy);
          const maxDh = isCurrentAnchor && bot.task.partnerId === h.id ? 126 : 112;
          if (dh > maxDh || dh < 44) continue;
          const hObs = h.task.slot?.obsId ?? nearestCoverObsId(h.x, h.y);
          const sameObs = obsId >= 0 && hObs >= 0 && obsId === hObs;
          const directHall = !rayHitsCover(h.x, h.y, nx, ny);
          // Reject cross-wall long-distance buddy staging (causes wall faceplanting & failed relief swaps!)
          if (!directHall && !sameObs && dh > 78) continue;

          const ax = dx / dh, ay = dy / dh;
          const midW = measureCorridorWidth((h.x + nx) * 0.5, (h.y + ny) * 0.5, ax, ay);
          const nodeW = measureCorridorWidth(nx, ny, ax, ay);
          const passW = Math.min(midW, nodeW);

          // Reject single-file narrow corridor pinning (two soldiers stuck front-to-back with nowhere to step aside!)
          if (strictCorridor && directHall && passW < 58) continue;

          // Prefer orthogonal / wide-clearance staging pocket right behind the SAME cover for instant 0.4s relief!
          let swapGeomCost = (sameObs ? -48 : 22) + (directHall ? -28 : 34) + (dh <= 72 ? -22 : 0);
          if (h.retreatPlan) {
            const rAng = Math.atan2(h.retreatPlan.y - h.y, h.retreatPlan.x - h.x);
            const sAng = Math.atan2(dy, dx);
            const sepRad = Math.abs(angleDiff(rAng, sAng));
            if (sepRad < 0.45 && passW < 70) swapGeomCost += 75;
            else if (sepRad >= 0.65 && passW >= 60) swapGeomCost -= 26;
          }
          if (passW >= 72) swapGeomCost -= 14;

          const hotBonus = (h.canSee || simTime - h.lastSeenTime < 2.8) ? 65 : 15;
          const loadBonus = (h.duelLoad || 0) * 85;
          const keepPartnerBonus = (bot.task.type === 'STANDBY' && bot.task.partnerId === h.id) ? 55 : 0;
          const cost = dh - 175 - hotBonus - loadBonus - keepPartnerBonus + swapGeomCost;
          if (cost < bestPartnerCost) { bestPartnerCost = cost; partner = h; }
        }
        if (!partner) return; // Buddy mode MUST pair cleanly with an unpaired active shooter!

        const anchorBonus = isCurrentAnchor ? -65 : 0;
        const obsSpreadPen = sameObsAsOtherStandby ? 95 : 0;
        const highCoverBonus = isObsHigh(obsId) ? -18 : 14;
        const tempPen = sampleCrouchTemp(nx, ny) * 65;
        const score = dBot * 0.50 + bestPartnerCost + tempPen + highCoverBonus + (saf === 1 ? 45 : 0) + anchorBonus + obsSpreadPen;
        if (score < bestScore) {
          bestScore = score;
          best = {
            slot: { x: nx, y: ny, shadowX: nx, shadowY: ny, obsId, isLowCover: !isObsHigh(obsId) },
            partner, dBot, dPartner: Math.hypot(nx - partner.x, ny - partner.y), mode: 'buddy'
          };
        }
      } else {
        // Fallback overflow mode: spread across DIFFERENT covers & prefer coldest safe high-cover pockets!
        const obsSpreadPen = sameObsAsOtherStandby ? 130 : 0;
        const anchorBonus = isCurrentAnchor ? -45 : 0;
        const highCoverBonus = isObsHigh(obsId) ? -22 : 16;
        const tempPen = sampleCrouchTemp(nx, ny) * 75;
        const score = dBot * 0.35 + Math.abs(dThreat - 210) * 0.45 + tempPen + highCoverBonus + (saf === 1 ? 45 : 0) + (blocksAnyRetreat ? 120 : 0) + obsSpreadPen + anchorBonus;
        if (score < bestScore) {
          bestScore = score;
          best = {
            slot: { x: nx, y: ny, shadowX: nx, shadowY: ny, obsId, isLowCover: !isObsHigh(obsId) },
            partner: null, dBot, dPartner: 999, mode: 'fallback'
          };
        }
      }
    };

    // Anti-pacing anchor: evaluate current STANDBY slot first so steady buddies don't pace back and forth behind a wall!
    if (bot.task.type === 'STANDBY' && bot.task.slot) {
      evalCandidate(bot.task.slot.x, bot.task.slot.y, bot.task.slot.obsId ?? nearestCoverObsId(bot.task.slot.x, bot.task.slot.y), true);
    }
    for (let ni = 0; ni < coverNodes.length; ni++) {
      const n = coverNodes[ni];
      evalCandidate(n.x, n.y, n.obsId, false, getCoverNodeSafety(ni, threatX, threatY, frontiers));
    }
    // For close buddy mode, also scan solid cold-shadow grid cells around each buddyHolder (discovers close same-cover & standoff staging pockets!)
    if (mode === 'buddy' && tempFieldThreat.valid && Math.abs(threatX - tempFieldThreat.x) + Math.abs(threatY - tempFieldThreat.y) < 4) {
      const visitedCell = new Set();
      for (const h of buddyHolders) {
        const hc = clamp((h.x / NAV_CELL) | 0, 0, NAV_COLS - 1);
        const hr = clamp((h.y / NAV_CELL) | 0, 0, NAV_ROWS - 1);
        const r0 = Math.max(0, hr - 5), r1 = Math.min(NAV_ROWS - 1, hr + 5);
        const c0 = Math.max(0, hc - 5), c1 = Math.min(NAV_COLS - 1, hc + 5);
        for (let nr = r0; nr <= r1; nr++) {
          const rowOff = nr * NAV_COLS;
          for (let nc = c0; nc <= c1; nc++) {
            const idx = rowOff + nc;
            if (visitedCell.has(idx) || navBlocked[idx] || crouchPenumbraGrid[idx] || crouchTempGrid[idx] > 0.30) continue;
            const cSaf = cellCrouchSafety[idx];
            if (cSaf < minSafety) continue;
            visitedCell.add(idx);
            const obsId = cellBeliefBlockObs[idx] >= 0 ? cellBeliefBlockObs[idx] : staticNearestObs[idx];
            evalCandidate(nc * NAV_CELL + NAV_CELL * 0.5, nr * NAV_CELL + NAV_CELL * 0.5, obsId, false, cSaf);
          }
        }
      }
    }
    return best;
  };

  if (mode === 'buddy') {
    // Strict corridor safety for active buddy pairing; if no clean wide pocket exists, return null -> fall back to Style A!
    return searchNodes(2, true) || searchNodes(1, true);
  }
  return searchNodes(2, true) || searchNodes(1, true) || searchNodes(1, false);
}

// Defensive regroup cover slot used naturally when advantageScore drops negative or soldier is low HP
function pickRegroupSlot(bot, threatX, threatY, frontiers, planState) {
  const allies = squad.filter((o) => o !== bot && o.alive && o.jamTimer <= 0);
  let best = null, bestScore = Infinity;
  for (let ni = 0; ni < coverNodes.length; ni++) {
    if (getCoverNodeSafety(ni, threatX, threatY, frontiers) < 2) continue;
    const n = coverNodes[ni];
    if (isSlotClaimedByOther(bot, n.x, n.y, 30, planState.claimedSlots)) continue;
    const dThreat = Math.hypot(n.x - threatX, n.y - threatY);
    if (dThreat < 145) continue;
    const dBot = Math.hypot(n.x - bot.x, n.y - bot.y);
    const allyD = allies.length > 0 ? Math.min(...allies.map((a) => Math.hypot(n.x - a.x, n.y - a.y))) : 120;
    const sc = dBot * 0.35 + Math.abs(dThreat - 235) * 0.45 + Math.abs(allyD - 85) * 0.5 + sampleTemp(n.x, n.y) * 85;
    if (sc < bestScore) {
      bestScore = sc;
      best = { slot: { x: n.x, y: n.y, shadowX: n.x, shadowY: n.y, obsId: n.obsId }, dBot, dThreat };
    }
  }
  return best;
}

// Decide Quick Advance vs Suppressive Advance using continuous weights:
// Archetype + Distance + Player Activity + Aggression
function chooseAdvanceStyle(bot, distToThreat) {
  let suppressScore = bot.cfg.suppressBias; // HVY +38, CPT +5, RFL -15, SCT -35
  const reasons = [];
  if (bot.cfg.suppressBias > 15) reasons.push(`${bot.cfg.label}重装`);
  else if (bot.cfg.suppressBias < -10) reasons.push(`${bot.cfg.label}轻装`);

  if (distToThreat < 200) { suppressScore += 30; reasons.push(`近距${Math.round(distToThreat)}px`); }
  else if (distToThreat > 290) { suppressScore -= 30; reasons.push(`远距${Math.round(distToThreat)}px`); }

  const playerActive = (simTime - player.lastFireTime) < 2.2;
  if (playerActive) { suppressScore += 28; reasons.push('敌活跃射击'); }
  else { suppressScore -= 25; reasons.push('敌安静'); }

  const useSuppress = suppressScore > 0 && bot.mag >= 4;
  return {
    type: useSuppress ? 'ADVANCE_SUPPRESS' : 'ADVANCE_SPRINT',
    reasonText: reasons.join('+')
  };
}

function formatTopFactors(factors) {
  return factors
    .filter((f) => Math.abs(f.delta) >= 4)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4)
    .map((f) => `${f.name}${f.delta >= 0 ? '+' : ''}${Math.round(f.delta)}`)
    .join(', ');
}

function saveDutyMemory(bot, opts = {}) {
  if (!bot || !bot.belief) return;
  const t = bot.task;
  const wasHolding = t && t.type === 'HOLD_ANGLE' && t.slot;
  const wasPushing = t && (t.type === 'ADVANCE_SPRINT' || t.type === 'ADVANCE_SUPPRESS') && t.slot;
  const rawSlot = opts.overrideSlot || (wasHolding || wasPushing ? t.slot : null);
  if (!rawSlot) return;
  // Always ensure a REAL behind-cover shadow coord (fixes hard-interrupt corner having exposed shadowX === x!)
  const slotCopy = { ...rawSlot };
  if (slotCopy.shadowX === undefined || !raycastObstacles3D(bot.belief.x, bot.belief.y, PLAYER_STAND_EYE_H, slotCopy.shadowX, slotCopy.shadowY, CROUCH_HEAD_H).hit) {
    const sh = bot.retreatPlan || findImmediateColdRetreat(slotCopy.x, slotCopy.y, bot.belief.x, bot.belief.y, 52, worldModel.frontiers, bot) || findNearestShadowSpot(bot, bot.belief.x, bot.belief.y, 90);
    if (sh) { slotCopy.shadowX = sh.x; slotCopy.shadowY = sh.y; if (slotCopy.obsId < 0) slotCopy.obsId = sh.obsId; }
  }
  bot.dutyMemory = {
    intent: opts.intent || (wasHolding ? (t.intent || 'SEAL_FRONTIER') : 'FLANK_PUSH'),
    slot: slotCopy,
    exitTarget: opts.overrideExit ? { ...opts.overrideExit } : (t.exitTarget ? { ...t.exitTarget } : { x: bot.belief.x, y: bot.belief.y }),
    frontierId: opts.frontierId ?? t.frontierId ?? -1,
    wasEngaging: !!(opts.wasEngaging ?? (bot.canSee || (simTime - bot.lastSeenTime < 2.8))),
    relievedBy: opts.relievedBy || null,
    savedAt: simTime,
    beliefAtSave: { x: bot.belief.x, y: bot.belief.y }
  };
}

function evaluateSoldierCandidates(s, frontiers, planState) {
  const bx = s.belief.x, by = s.belief.y;
  // Single-Source Heat-Aware Dijkstra ONCE per soldier -> O(1) exact thermal path exposure for ALL candidates!
  const thermalField = computeSoldierThermalField(s);
  const hpRatio = clamp(s.hp / s.maxHp, 0, 1);
  const magRatio = clamp(s.mag / s.cfg.magSize, 0, 1);
  const beliefAge = simTime - s.belief.time;
  const baseInertia = tune.leaseSec * 4.5; // Default 4.0s -> +18 commitment hysteresis
  const agg = tune.aggression;
  const advScore = worldModel.advantageScore;
  const pinned = worldModel.enemyPinned;
  const engagerCount = worldModel.activeEngagers.length;
  const otherEngaging = worldModel.activeEngagers.some((a) => a.id !== s.id);
  const dToPlayer = Math.hypot(s.x - player.x, s.y - player.y);
  const curDistToBelief = Math.hypot(s.x - bx, s.y - by);
  const engageAimX = s.canSee ? player.x : bx;
  const engageAimY = s.canSee ? player.y : by;
  const engageLaneClear = hasClearFiringLane(s, s.x, s.y, engageAimX, engageAimY, planState);
  const curTempSelf = sampleTemp(s.x, s.y);
  const immColdSelf = findImmediateColdRetreat(s.x, s.y, bx, by, 48, frontiers, s);
  const inSolidShadowSelf = s.stance === 'crouch'
    ? (sampleCrouchTemp(s.x, s.y) <= 0.28 && raycastObstacles3D(bx, by, PLAYER_STAND_EYE_H, s.x, s.y, CROUCH_HEAD_H).hit)
    : (curTempSelf <= 0.28 && raycastHighCoverObstacles(bx, by, s.x, s.y).hit);
  const inCoverSelf = inSolidShadowSelf || !!immColdSelf;
  const candidates = [];

  // ---- STABILITY / NON-HAZARD POSITION ASSESSMENT (Eliminates restless hyperactivity!) ----
  let holdStableNonHazard = false;
  let standbyStableNonHazard = false;
  if (s.task.type === 'HOLD_ANGLE' && s.task.slot) {
    const cs = s.task.slot;
    const shX = cs.shadowX ?? cs.x, shY = cs.shadowY ?? cs.y;
    const shSaf = evaluateCoverSafety(shX, shY, bx, by, frontiers, 'crouch');
    const shDist = Math.hypot(cs.x - shX, cs.y - shY);
    const slotRetreatOk = shSaf >= 1 && sampleCrouchTemp(shX, shY) <= 0.30 && shDist <= 52 && (shDist <= 12 || isStepClear(cs.x, cs.y, shX, shY, 9));
    const coverOk = slotRetreatOk || !!immColdSelf;
    const aimChk = s.canSee ? { x: player.x, y: player.y } : (s.task.exitTarget || { x: bx, y: by });
    const laneOk = hasClearFiringLane(s, cs.x, cs.y, aimChk.x, aimChk.y, planState);
    const beliefFarShift = s.task.beliefAnchor && Math.hypot(bx - s.task.beliefAnchor.x, by - s.task.beliefAnchor.y) > 80;
    const staleDeadBackline = !s.canSee && s.idleHoldSec > 4.2 && otherEngaging && curDistToBelief > 245 && raycastObstacles3D(cs.x, cs.y, STAND_MUZZLE_H, bx, by, PLAYER_STAND_TARGET_H).hit;
    holdStableNonHazard = coverOk && laneOk && s.suppression < 0.65 && !beliefFarShift && !staleDeadBackline;
  } else if (s.task.type === 'STANDBY' && s.task.slot && s.task.partnerId) {
    const partner = squad.find((p) => p.id === s.task.partnerId && p.alive && p.task.type === 'HOLD_ANGLE');
    const sbSaf = evaluateCoverSafety(s.task.slot.x, s.task.slot.y, bx, by, frontiers, 'crouch');
    if (partner && Math.hypot(s.task.slot.x - partner.x, s.task.slot.y - partner.y) <= 165 && sbSaf >= 1 && s.suppression < 0.65) {
      standbyStableNonHazard = true;
    }
  }

  // Count close-range anchored holders (<=215px): once close ring is secured, stop pointless advance-and-retreat churn!
  const closeHoldersCount = squad.filter((o) =>
    o !== s && o.alive && o.task.type === 'HOLD_ANGLE' && o.task.slot && Math.hypot(o.task.slot.x - bx, o.task.slot.y - by) <= 215
  ).length;

  // Longer dutyMemory retention (14s, 115px shift tolerance) so reloading shooters reliably return to their firing corner!
  if (s.dutyMemory && (simTime - s.dutyMemory.savedAt > 14.0 || Math.hypot(bx - s.dutyMemory.beliefAtSave.x, by - s.dutyMemory.beliefAtSave.y) > 115)) {
    s.dutyMemory = null;
  }

  // ---- 0A) RELIEF_TAKEOVER: Active Reload-Relief Commitment! ----
  //    Protects a buddy who just stepped out to take over a reloading partner's firing corner from being cancelled mid-swap!
  if (s.task.type === 'HOLD_ANGLE' && s.task.intent === 'RELIEF_TAKEOVER' && s.task.slot && simTime < (s.task.relievingUntil || 0)) {
    const rs = s.task.slot;
    const rAim = s.task.exitTarget || { x: bx, y: by };
    const rLaneOk = hasClearFiringLane(s, rs.x, rs.y, rAim.x, rAim.y, planState, s.task.relievingFor) ||
      hasClearFiringLane(s, rs.x, rs.y, bx, by, planState, s.task.relievingFor);
    if (rLaneOk && hpRatio >= 0.28 && s.suppression < 0.72) {
      const factors = [{ name: `顶替${s.task.relievingFor || '队友'}火力位`, delta: 132 }];
      let score = 132;
      if (s.canSee) { score += 12; factors.push({ name: '顶位接敌', delta: 12 }); }
      candidates.push({
        intent: 'RELIEF_TAKEOVER', label: '换防顶位', score, factors,
        taskType: 'HOLD_ANGLE', slot: rs, exitTarget: rAim,
        frontierId: s.task.frontierId ?? -1,
        relievingFor: s.task.relievingFor, relievingUntil: s.task.relievingUntil
      });
    }
  }

  // ---- 0B) RESUME_DUTY: Role Continuity after temporary COVER_RELOAD / suppression ----
  //    Prevents engaged shooters from forgetting their firing corner & wandering off after finishing a reload!
  let relievedDutyPartnerId = null;
  if (s.dutyMemory) {
    const dm = s.dutyMemory;
    const dmAim = dm.wasEngaging ? { x: bx, y: by } : (dm.exitTarget || { x: bx, y: by });
    const slotTaken = isSlotClaimedByOther(s, dm.slot.x, dm.slot.y, 28, planState.claimedSlots);
    if (slotTaken && dm.relievedBy) {
      relievedDutyPartnerId = dm.relievedBy;
    } else if (!slotTaken) {
      // Validate true 1-step solid cold cover & clear firing lane (rejects compromised hot-corridor slots!)
      const dmShX = dm.slot.shadowX ?? dm.slot.x, dmShY = dm.slot.shadowY ?? dm.slot.y;
      const dmSaf = evaluateCoverSafety(dmShX, dmShY, bx, by, frontiers, 'crouch');
      const dmShDist = Math.hypot(dm.slot.x - dmShX, dm.slot.y - dmShY);
      const dmShadowOk = dmSaf >= 1 && sampleCrouchTemp(dmShX, dmShY) <= 0.30 && dmShDist <= 52 && (dmShDist <= 12 || isStepClear(dm.slot.x, dm.slot.y, dmShX, dmShY, 9));
      const dmHasCover = dmShadowOk || !!findImmediateColdRetreat(dm.slot.x, dm.slot.y, bx, by, 48, frontiers, s);
      const dmLaneClear = hasClearFiringLane(s, dm.slot.x, dm.slot.y, dmAim.x, dmAim.y, planState);
      if (dmHasCover && dmLaneClear) {
        const factors = [];
        if (dm.intent === 'FLANK_PUSH') {
          let score = 68;
          score += 36; factors.push({ name: '换弹毕续推原位', delta: 36 });
          const advD = advScore * 18 * agg;
          score += advD; factors.push({ name: advScore >= 0 ? '战局优势' : '战局劣势', delta: advD });
          if (otherEngaging) { score += 18; factors.push({ name: '队友交火牵制', delta: 18 }); }
          if (hpRatio < 0.4) { score -= 35; factors.push({ name: '残血慎推', delta: -35 }); }
          const style = chooseAdvanceStyle(s, Math.hypot(s.x - bx, s.y - by));
          candidates.push({
            intent: 'RESUME_DUTY', label: '续推原位', score, factors,
            taskType: style.type, slot: dm.slot, exitTarget: dmAim, frontierId: dm.frontierId,
            consumesDuty: true, styleReason: style.reasonText
          });
        } else {
          let score = 74;
          const contBonus = dm.wasEngaging ? 48 : 34;
          score += contBonus;
          factors.push({ name: dm.wasEngaging ? '重返交火原位' : '延续原架枪位', delta: contBonus });
          if (magRatio >= 0.7) { score += 14; factors.push({ name: '满弹重返', delta: 14 }); }
          if (advScore < 0) { const d = Math.abs(advScore) * 16; score += d; factors.push({ name: '稳守原位', delta: d }); }
          if (hpRatio < 0.32) { score -= 32; factors.push({ name: '残血保守', delta: -32 }); }
          candidates.push({
            intent: 'RESUME_DUTY', label: dm.wasEngaging ? '重返交火位' : '重返原架位',
            score, factors, taskType: 'HOLD_ANGLE', slot: dm.slot,
            exitTarget: dmAim, frontierId: dm.frontierId, consumesDuty: true
          });
        }
      }
    }
  }

  // ---- 1) ENGAGE_HOLD: Live direct firefight from current cover / anchor ----
  // HARD EQS CONSTRAINT: if firing lane passes through an ally (or relocating ally), this firing spot is ILLEGAL!
  const sinceSeen = simTime - s.lastSeenTime;
  const recentFirefightAnchor = !s.canSee && sinceSeen < 3.2 && s.task.type === 'HOLD_ANGLE' &&
    (!s.task.beliefAnchor || Math.hypot(bx - s.task.beliefAnchor.x, by - s.task.beliefAnchor.y) < 65);
  const activeMidSwapTakeover = s.task.type === 'HOLD_ANGLE' && s.task.intent === 'RELIEF_TAKEOVER' &&
    !s.stationary && simTime < (s.task.relievingUntil || 0);
  if (!activeMidSwapTakeover && (s.canSee || recentFirefightAnchor) && engageLaneClear) {
    const factors = [];
    let score = 68;
    if (s.canSee) { score += 34; factors.push({ name: '目视交火', delta: 34 }); }
    else {
      const holdHot = Math.round(28 * (1 - sinceSeen / 3.2));
      score += holdHot;
      factors.push({ name: `热区续架(${sinceSeen.toFixed(1)}s)`, delta: holdHot });
    }

    // Validate existing slot before reusing it (NEVER drag a soldier down a hot corridor toward a compromised slot!)
    let validExistingSlot = null;
    if (s.task.type === 'HOLD_ANGLE' && s.task.slot) {
      const cs = s.task.slot;
      const shX = cs.shadowX ?? cs.x, shY = cs.shadowY ?? cs.y;
      const shDist = Math.hypot(cs.x - shX, cs.y - shY);
      const shOk = evaluateCoverSafety(shX, shY, bx, by, frontiers, 'crouch') >= 1 && sampleCrouchTemp(shX, shY) <= 0.30 &&
        shDist <= 52 && (shDist <= 12 || isStepClear(cs.x, cs.y, shX, shY, 9));
      const csImm = shOk ? null : findImmediateColdRetreat(cs.x, cs.y, bx, by, 48, frontiers, s);
      if (shOk || csImm) {
        validExistingSlot = shOk ? cs : { ...cs, shadowX: csImm.x, shadowY: csImm.y, obsId: csImm.obsId };
      }
    }
    const curSlot = validExistingSlot || {
      x: s.x, y: s.y,
      shadowX: immColdSelf ? immColdSelf.x : s.x,
      shadowY: immColdSelf ? immColdSelf.y : s.y,
      obsId: immColdSelf ? immColdSelf.obsId : nearestCoverObsId(s.x, s.y)
    };
    const dToCurSlot = Math.hypot(curSlot.x - s.x, curSlot.y - s.y);
    const hotExposedNoCover = !immColdSelf && curTempSelf >= 0.42;

    if (inCoverSelf) {
      score += 14;
      factors.push({ name: '近冷掩体', delta: 14 });
    } else if (hotExposedNoCover) {
      // Trapped in blazing corridor/open ground with NO 1-step cold cover -> penalize camping so soldier withdraws to wide-peek/standoff cover!
      score -= 38;
      factors.push({ name: `高温无近冷退位(${Math.round(curTempSelf * 100)}°)`, delta: -38 });
    }

    if (dToCurSlot > 24) {
      const moveSegExp = fastSegmentTemp(s.x, s.y, curSlot.x, curSlot.y).integral;
      if (moveSegExp > 1.6) {
        const corPen = -Math.min(36, moveSegExp * 12);
        score += corPen;
        factors.push({ name: '穿高温走廊', delta: corPen });
      }
    }

    if (s.canSee && dToPlayer > 340) {
      const farEng = -Math.min(28, (dToPlayer - 340) * 0.16);
      score += farEng;
      factors.push({ name: '过远射程', delta: farEng });
    }
    if (hpRatio < 0.35 && s.suppression > 0.35) { score -= 28; factors.push({ name: '残血受压', delta: -28 }); }
    if (s.task.type === 'HOLD_ANGLE' && !hotExposedNoCover) {
      score += baseInertia;
      factors.push({ name: '交火惯性', delta: baseInertia });
    }
    candidates.push({
      intent: 'ENGAGE_HOLD', label: '现位交火', score, factors,
      taskType: 'HOLD_ANGLE', slot: curSlot,
      exitTarget: frontiers[0] ? { x: frontiers[0].aimX, y: frontiers[0].aimY } : { x: bx, y: by },
      frontierId: frontiers[0]?.id ?? -1
    });
  }

  // ---- 2) SEAL_FRONTIER: Hold a combined-vision contact endpoint or plug an unwatched leak ----
  const sealTargets = frontiers.length > 0 ? frontiers : [{ id: -1, x: bx, y: by, aimX: bx, aimY: by, kind: 'LEAK', viewers: [] }];
  let bestSealCand = null;
  for (const f of sealTargets) {
    const picked = pickSealSlot(s, bx, by, f, frontiers, planState, thermalField);
    if (!picked) continue;
    const factors = [];
    const holdersOnF = planState.frontierHolders.get(f.id) || 0;
    let score = 16;

    // Marginal coverage utility (diminishing returns on already-covered frontiers!)
    if (holdersOnF === 0) {
      const covDelta = f.kind === 'LEAK' ? 56 : (f.kind === 'SIGHT_CONTACT' ? 46 : 38);
      score += covDelta;
      factors.push({ name: f.kind === 'LEAK' ? '堵漏风出口' : '架视线终点', delta: covDelta });
    } else if (holdersOnF === 1) {
      score += 14;
      factors.push({ name: '该前沿已有1人', delta: 14 });
    } else {
      score -= 22;
      factors.push({ name: '前沿过度堆叠', delta: -22 });
    }

    // Crossfire angular spread bonus
    const cfDelta = Math.min(16, (picked.crossfireDeg / 90) * 16);
    score += cfDelta;
    if (cfDelta >= 6) factors.push({ name: `架枪夹角${Math.round(picked.crossfireDeg)}°`, delta: cfDelta });

    // Continuous idle-hold decay: staring at an empty corner while allies fight naturally decays hold utility!
    const sameSlot = s.task.type === 'HOLD_ANGLE' && s.task.slot && Math.hypot(s.task.slot.x - picked.slot.x, s.task.slot.y - picked.slot.y) < 28;
    if (sameSlot && !s.canSee && s.idleHoldSec > 1.2) {
      const decayRate = otherEngaging ? (8.8 * agg) : 3.2;
      const decay = -Math.min(40, (s.idleHoldSec - 1.2) * decayRate);
      score += decay;
      factors.push({ name: `空架${s.idleHoldSec.toFixed(1)}s`, delta: decay });
    }

    // Battlefield disadvantage favors solid sealing/defense
    if (advScore < 0) {
      const defDelta = Math.abs(advScore) * 22;
      score += defDelta;
      factors.push({ name: '劣势稳守', delta: defDelta });
    }

    if (picked.safety === 2) { score += 8; factors.push({ name: '全遮蔽', delta: 8 }); }
    if (picked.dThreat > 280) {
      const farP = -(picked.dThreat - 280) * 0.14;
      score += farP;
      factors.push({ name: '过远窝点', delta: farP });
    }
    score -= picked.dBot * 0.04;

    // Role fit
    const roleFit = s.role === 'HVY' ? 8 : (s.role === 'CPT' ? 4 : (s.role === 'SCT' ? -6 : 0));
    score += roleFit;

    // Soft commitment inertia (decays smoothly as idleHoldSec grows while teammates duel!)
    if (sameSlot) {
      const effInertia = Math.max(3, baseInertia - (otherEngaging ? s.idleHoldSec * 4.2 : s.idleHoldSec * 1.4));
      score += effInertia;
      factors.push({ name: '架位惯性', delta: effInertia });
    }

    if (!bestSealCand || score > bestSealCand.score) {
      const sealLbl = f.kind === 'LEAK'
        ? '堵漏前沿'
        : (picked.slot.peekType === 'low_over'
          ? '矮掩体架枪'
          : (picked.slot.isStandoff ? '远掩体架枪' : (picked.slot.isWidePeek ? '大拉架枪' : '架视线终点')));
      bestSealCand = {
        intent: 'SEAL_FRONTIER', label: sealLbl,
        score, factors, taskType: 'HOLD_ANGLE', slot: picked.slot,
        slotTemp: picked.slotTemp, pathExposure: picked.pathExposure, peakTemp: picked.peakTemp,
        exitTarget: { x: f.aimX ?? f.x, y: f.aimY ?? f.y },
        frontierId: f.id
      };
    }
  }
  if (bestSealCand) candidates.push(bestSealCand);

  // ---- 3) FLANK_PUSH: Push closer / flank to create crossfire & help engaging teammates ----
  const advAimCheck = s.task.exitTarget || { x: bx, y: by };
  const advShX = s.task.slot ? (s.task.slot.shadowX ?? s.task.slot.x) : 0;
  const advShY = s.task.slot ? (s.task.slot.shadowY ?? s.task.slot.y) : 0;
  const advShDist = s.task.slot ? Math.hypot(s.task.slot.x - advShX, s.task.slot.y - advShY) : 999;
  const continuingAdvance = (s.task.type === 'ADVANCE_SPRINT' || s.task.type === 'ADVANCE_SUPPRESS') &&
    s.task.slot && s.task.beliefAnchor &&
    Math.hypot(bx - s.task.beliefAnchor.x, by - s.task.beliefAnchor.y) <= 68 &&
    evaluateCoverSafety(advShX, advShY, bx, by, frontiers, 'crouch') >= 1 &&
    sampleCrouchTemp(advShX, advShY) <= 0.30 &&
    advShDist <= 52 && (advShDist <= 12 || isStepClear(s.task.slot.x, s.task.slot.y, advShX, advShY, 9)) &&
    hasClearFiringLane(s, s.task.slot.x, s.task.slot.y, advAimCheck.x, advAimCheck.y, planState) &&
    (!s._stuckRef || s._stuckRef.count < 2);

  const flankPick = pickFlankSlot(s, bx, by, frontiers, planState, thermalField);
  if (flankPick || continuingAdvance) {
    const useExisting = continuingAdvance && (!flankPick || Math.hypot(flankPick.slot.x - s.task.slot.x, flankPick.slot.y - s.task.slot.y) < 55 || advScore > -0.35);
    const chosenSlot = useExisting ? s.task.slot : flankPick.slot;
    const chosenFrontier = useExisting ? null : flankPick.targetFrontier;
    const dThreat = Math.hypot(chosenSlot.x - bx, chosenSlot.y - by);
    const curDist = Math.hypot(s.x - bx, s.y - by);
    const crossDeg = useExisting
      ? computeMinAngleSepDeg(Math.atan2(chosenSlot.y - by, chosenSlot.x - bx), planState.engagerAngles.length ? planState.engagerAngles : planState.coveredAngles)
      : flankPick.crossfireDeg;
    const directLos = useExisting ? !raycastObstacles3D(chosenSlot.x, chosenSlot.y, STAND_MUZZLE_H, bx, by, PLAYER_STAND_TARGET_H).hit : flankPick.directLosToBelief;

    const factors = [];
    let score = 24;

    // Core battlefield driver: ally actively pinned in a firefight -> push & create crossfire to help!
    if (otherEngaging) {
      const allyDelta = (26 * pinned) * agg;
      score += allyDelta;
      factors.push({ name: '队友交火牵制', delta: allyDelta });
    }

    // Idle-hold urgency: if I've been staring at nothing while teammates fight, push urge climbs smoothly!
    if (s.idleHoldSec > 1.0 && (otherEngaging || worldModel.containmentRatio >= 0.5)) {
      const idleUrge = Math.min(28, (s.idleHoldSec - 1.0) * (otherEngaging ? 7.2 : 3.2)) * agg;
      score += idleUrge;
      factors.push({ name: `久架无事转推`, delta: idleUrge });
    }

    // Crossfire angle gain (high reward for pinching from a new angle!)
    const cfDelta = Math.min(26, (crossDeg / 90) * 26);
    score += cfDelta;
    if (cfDelta >= 8) factors.push({ name: `交叉角${Math.round(crossDeg)}°`, delta: cfDelta });

    // Squad advantage scales aggression smoothly (positive = push, negative = hold back!)
    const advDelta = advScore * 24 * agg;
    score += advDelta;
    factors.push({ name: advScore >= 0 ? '战局优势' : '战局劣势', delta: advDelta });

    // Containment readiness: safe to flank when main routes are covered
    if (worldModel.containmentRatio >= 0.5 || planState.frontierHolders.size > 0) {
      score += 11;
      factors.push({ name: '正面已架稳', delta: 11 });
    } else if (worldModel.leakCount >= 2 && engagerCount === 0) {
      score -= 10;
      factors.push({ name: '漏风未封', delta: -10 });
    }

    // Direct firing angle onto player behind cover + distance closure
    if (directLos) { score += 12; factors.push({ name: '新位直视敌侧', delta: 12 }); }
    const closeDelta = clamp((curDist - dThreat) * 0.11, -4, 16);
    if (closeDelta >= 5) { score += closeDelta; factors.push({ name: '拉近压迫', delta: closeDelta }); }

    // Role personality
    const roleFit = s.role === 'SCT' ? 14 : (s.role === 'RFL' ? 6 : (s.role === 'HVY' ? -4 : 2));
    score += roleFit;
    if (Math.abs(roleFit) >= 6) factors.push({ name: `${s.cfg.label}机动性格`, delta: roleFit });

    // Health / suppression / active mid-range duel & close-ring anchoring discipline!
    const staleSec = worldModel.stalemateSec || 0;
    if (s.canSee && inCoverSelf && dToPlayer <= 330 && engageLaneClear) {
      score -= 48;
      factors.push({ name: '近中距交火稳守', delta: -48 });
    }
    // Close-range already anchored: lock down churn DURING active firefights, but unlock when enemy hides silently!
    if (holdStableNonHazard && curDistToBelief <= 210 && (engagerCount > 0 || staleSec < 2.4)) {
      score -= 48;
      factors.push({ name: '近场枪位已站稳勿乱推', delta: -48 });
    }
    if (closeHoldersCount >= 2 && !useExisting && (engagerCount > 0 || staleSec < 2.4)) {
      const satPen = -26 * (closeHoldersCount - 1);
      score += satPen;
      factors.push({ name: `近场已有${closeHoldersCount}人站稳`, delta: satPen });
    }
    if (engagerCount === 0 && staleSec >= 2.2) {
      const stalePush = Math.min(34, (staleSec - 2.2) * 8.0) * agg;
      score += stalePush;
      factors.push({ name: `僵持压进(${staleSec.toFixed(1)}s)`, delta: stalePush });
    }
    if (hpRatio < 0.42) { score -= 32; factors.push({ name: '低血量慎推', delta: -32 }); }
    if (s.suppression > 0.4) { score -= 20; factors.push({ name: '受压制', delta: -20 }); }

    // Smooth diminishing return on too many simultaneous advancers (no hard quota wall!)
    if (planState.activeAdvancers >= 2) {
      const crowdPen = -16 * (planState.activeAdvancers - 1);
      score += crowdPen;
      factors.push({ name: `已有${planState.activeAdvancers}人推进`, delta: crowdPen });
    }

    // Momentum commitment while mid-advance
    if (useExisting) {
      score += 28;
      factors.push({ name: '推进惯性', delta: 28 });
    }

    const style = useExisting
      ? { type: s.task.type, reasonText: s.task.reason || '续推' }
      : chooseAdvanceStyle(s, curDist);
    const aimExit = useExisting
      ? s.task.exitTarget
      : (chosenFrontier ? { x: chosenFrontier.aimX ?? chosenFrontier.x, y: chosenFrontier.aimY ?? chosenFrontier.y } : { x: bx, y: by });

    candidates.push({
      intent: 'FLANK_PUSH',
      label: style.type === 'ADVANCE_SUPPRESS' ? '压推支援' : '侧翼快推',
      score, factors,
      taskType: style.type,
      slot: chosenSlot,
      slotTemp: useExisting ? sampleTemp(chosenSlot.shadowX ?? chosenSlot.x, chosenSlot.shadowY ?? chosenSlot.y) : flankPick.slotTemp,
      pathExposure: useExisting ? undefined : flankPick.pathExposure,
      peakTemp: useExisting ? undefined : flankPick.peakTemp,
      exitTarget: aimExit,
      frontierId: chosenFrontier?.id ?? -1,
      styleReason: style.reasonText
    });
  }

  // ---- 4) RELIEF_STANDBY (Style B Primary: Active 1-to-1 Buddy Fireteam Pairing -> Style A Fallback when full!) ----
  const canFormBuddyPair = planState.buddyPairs < 2;
  const buddyPick = canFormBuddyPair ? pickStandbySlot(s, bx, by, frontiers, planState, 'buddy') : null;
  if (buddyPick && buddyPick.partner) {
    const partner = buddyPick.partner;
    const partnerHot = partner.canSee || (simTime - partner.lastSeenTime < 2.8);
    const factors = [];
    let score = 32;

    // Style B Primary driver: proactively pair 1 relief buddy with an active firing anchor (max 1 buddy per shooter!)
    if (partnerHot) {
      score += 48;
      factors.push({ name: `组建${partner.id}交火二人组`, delta: 48 });
    } else {
      score += 24;
      factors.push({ name: `伴随${partner.id}架点组`, delta: 24 });
    }

    const loadDelta = (partner.duelLoad || 0) * 28;
    if (loadDelta >= 4) { score += loadDelta; factors.push({ name: `${partner.id}交火负荷`, delta: loadDelta }); }

    if (planState.buddyPairs === 0) {
      score += 18;
      factors.push({ name: '优先建立首支二人火组', delta: 18 });
    }

    if (relievedDutyPartnerId && partner.id === relievedDutyPartnerId) {
      score += 24;
      factors.push({ name: `换防续组${partner.id}`, delta: 24 });
    }
    if (magRatio < 0.55) { score += 14; factors.push({ name: '顺手战术换弹', delta: 14 }); }
    if (hpRatio < 0.6) { score += 10; factors.push({ name: '状态偏低伴随', delta: 10 }); }

    // Distance discipline: nearby soldier pairs up smoothly; far flankers naturally fall back to Style A flanking!
    const distPen = -buddyPick.dBot * 0.13;
    score += distPen;
    if (distPen <= -12) factors.push({ name: '距火组较远', delta: distPen });

    // Strong stability inertia for an established buddy pair (prevents restless switching / wall pacing!)
    if (s.task.type === 'STANDBY' && s.task.partnerId === partner.id) {
      score += baseInertia;
      factors.push({ name: '火组待命惯性', delta: baseInertia });
    }

    candidates.push({
      intent: 'RELIEF_STANDBY', label: `火组待命(${partner.id})`, score, factors,
      taskType: 'STANDBY', slot: buddyPick.slot,
      exitTarget: frontiers[0] ? { x: frontiers[0].aimX, y: frontiers[0].aimY } : { x: bx, y: by },
      partnerId: partner.id, isBuddyPair: true
    });
  } else if (candidates.length === 0) {
    // Pure Style A Overflow Fallback: ONLY when NO legal unobstructed firing/flank slot AND no buddy pair is available!
    const fbPick = pickStandbySlot(s, bx, by, frontiers, planState, 'fallback');
    if (fbPick) {
      candidates.push({
        intent: 'RELIEF_STANDBY', label: '分散待命',
        score: 36, factors: [{ name: '枪位饱和→分散掩体待命', delta: 36 }],
        taskType: 'STANDBY', slot: fbPick.slot,
        exitTarget: frontiers[0] ? { x: frontiers[0].aimX, y: frontiers[0].aimY } : { x: bx, y: by },
        partnerId: null, isBuddyPair: false
      });
    }
  }

  // ---- 5) REGROUP_COVER: Automatic defensive tightening under disadvantage or low HP ----
  if (advScore < -0.1 || hpRatio < 0.45 || s.suppression > 0.45) {
    const rgPick = pickRegroupSlot(s, bx, by, frontiers, planState);
    if (rgPick) {
      const factors = [];
      let score = 16;
      if (advScore < 0) { const d = Math.abs(advScore) * 44; score += d; factors.push({ name: '小队劣势收缩', delta: d }); }
      if (hpRatio < 0.45) { const d = (0.45 - hpRatio) * 80; score += d; factors.push({ name: '残血保命', delta: d }); }
      if (s.suppression > 0.35) { const d = s.suppression * 28; score += d; factors.push({ name: '高压制缩防', delta: d }); }
      candidates.push({
        intent: 'REGROUP_COVER', label: '劣势缩防', score, factors,
        taskType: 'STANDBY', slot: rgPick.slot,
        exitTarget: { x: bx, y: by }
      });
    }
  }

  // ---- 6) SEARCH_CLEAR: Dedicated CQB pie-slicing ONLY on UNCERTAIN, non-ally-covered spots! ----
  //    Strictly 1 point-man slices the hidden cover to flush the player out while teammates hold exits & cover!
  const staleNow = worldModel.stalemateSec || 0;
  if (engagerCount === 0 && planState.searchers === 0 && (s.belief.source === 'SEARCH' || staleNow >= 2.2 || beliefAge >= 3.0)) {
    // Only slice an UNCERTAIN point (NEVER slice where a teammate is already standing or looking!)
    const allyAtBelief = squad.some((o) => o !== s && o.alive && Math.hypot(o.x - bx, o.y - by) < 56);
    const beliefWatched = getPointViewers(bx, by, 0).seenIds.length > 0;
    const curSearchTgt = (s.task.type === 'SEARCH_CLEAR' && s.task.exitTarget &&
      !isSpotCleared(s.task.exitTarget.x, s.task.exitTarget.y, s.belief.time) &&
      !squad.some((o) => o !== s && o.alive && Math.hypot(o.x - s.task.exitTarget.x, o.y - s.task.exitTarget.y) < 56) &&
      getPointViewers(s.task.exitTarget.x, s.task.exitTarget.y, 0).seenIds.length === 0)
      ? s.task.exitTarget
      : null;
    const clearTgt = curSearchTgt || ((!allyAtBelief && !beliefWatched && !isSpotCleared(bx, by, s.belief.time))
      ? { x: bx, y: by }
      : pickNextUnclearSuspect(bx, by, s));

    if (clearTgt) {
      const factors = [];
      let score = 36;
      if (s.belief.source === 'SEARCH') {
        score += 26;
        factors.push({ name: '搜索未排空掩体', delta: 26 });
      }
      const staleDriver = Math.max(staleNow - 1.8, beliefAge - 2.4, 0);
      if (staleDriver > 0) {
        const staleD = Math.min(54, staleDriver * 11.5) * agg;
        score += staleD;
        factors.push({ name: `僵持切角清点(${Math.max(staleNow, beliefAge).toFixed(1)}s)`, delta: staleD });
      }
      const dClear = Math.hypot(clearTgt.x - s.x, clearTgt.y - s.y);
      const proxD = clamp((260 - dClear) * 0.14, -18, 28);
      score += proxD;
      if (Math.abs(proxD) >= 6) factors.push({ name: proxD >= 0 ? '就近前出清点' : '距清点区较远', delta: proxD });

      const roleClear = s.role === 'SCT' ? 12 : (s.role === 'RFL' ? 6 : (s.role === 'HVY' ? -10 : 0));
      score += roleClear;
      if (Math.abs(roleClear) >= 6) factors.push({ name: `${s.cfg.label}清点分工`, delta: roleClear });

      if (s.task.type === 'SEARCH_CLEAR') {
        score += 24;
        factors.push({ name: '清点惯性', delta: 24 });
      }
      candidates.push({
        intent: 'SEARCH_CLEAR', label: '切角清点', score, factors,
        taskType: 'SEARCH_CLEAR', slot: null, exitTarget: clearTgt
      });
    }
  }

  // ---- 7) MANDATORY KEEP_CURRENT CANDIDATE INJECTION (Eliminates MISSING_CUR_CAND!) ----
  // Guarantees the current (task, slot) is ALWAYS scored in candidates[] whenever physically legal,
  // so +14/+18 switch hysteresis is never bypassed just because pick*Slot sampled a neighbor cell!
  const matchesCurrentTaskSlot = (c) => {
    if (c.taskType !== s.task.type) return false;
    if (!s.task.slot && !c.slot) return true;
    return !!(s.task.slot && c.slot && Math.hypot(s.task.slot.x - c.slot.x, s.task.slot.y - c.slot.y) < 30);
  };
  if (s.task.type !== 'PATROL' && s.task.type !== 'COVER_RELOAD' && !candidates.some(matchesCurrentTaskSlot)) {
    const cs = s.task.slot;
    const ignoreRel = s.task.relievingFor || null;
    if (cs && !isSlotPreemptedInPlan(s, cs.x, cs.y, 28, planState, ignoreRel)) {
      const shX = cs.shadowX ?? cs.x, shY = cs.shadowY ?? cs.y;
      const shSaf = evaluateCoverSafety(shX, shY, bx, by, frontiers, 'crouch');
      const shTemp = sampleCrouchTemp(shX, shY);
      const shDist = Math.hypot(cs.x - shX, cs.y - shY);
      const shadowLegal = shSaf >= 1 && shTemp <= 0.36 && shDist <= 54 && (shDist <= 12 || isStepClear(cs.x, cs.y, shX, shY, 9));

      if (s.task.type === 'HOLD_ANGLE' && (shadowLegal || !!immColdSelf)) {
        const matchedF = frontiers.find((f) => f.id === s.task.frontierId) || frontiers[0] || null;
        const aimRef = s.canSee
          ? { x: player.x, y: player.y }
          : (matchedF ? { x: matchedF.aimX ?? matchedF.x, y: matchedF.aimY ?? matchedF.y } : (s.task.exitTarget || { x: bx, y: by }));
        const laneClear = hasClearFiringLane(s, cs.x, cs.y, aimRef.x, aimRef.y, planState, ignoreRel) ||
          hasClearFiringLane(s, cs.x, cs.y, bx, by, planState, ignoreRel);
        if (laneClear) {
          const factors = [];
          const fId = matchedF ? matchedF.id : (s.task.frontierId ?? -1);
          const holdersOnF = fId >= 0 ? (planState.frontierHolders.get(fId) || 0) : 0;
          let score = 16;
          if (holdersOnF === 0) {
            const covD = matchedF?.kind === 'LEAK' ? 56 : (matchedF?.kind === 'SIGHT_CONTACT' ? 46 : 38);
            score += covD; factors.push({ name: '保持当前封锁位', delta: covD });
          } else if (holdersOnF === 1) {
            score += 14; factors.push({ name: '协同架该前沿', delta: 14 });
          } else {
            score -= 22; factors.push({ name: '前沿堆叠', delta: -22 });
          }
          const slotAng = Math.atan2(cs.y - by, cs.x - bx);
          const cfDeg = computeMinAngleSepDeg(slotAng, planState.coveredAngles);
          const cfD = Math.min(16, (cfDeg / 90) * 16);
          score += cfD;
          if (!s.canSee && s.idleHoldSec > 1.2) {
            const decayRate = otherEngaging ? (8.8 * agg) : 3.2;
            const decay = -Math.min(40, (s.idleHoldSec - 1.2) * decayRate);
            score += decay; factors.push({ name: `空架${s.idleHoldSec.toFixed(1)}s`, delta: decay });
          }
          if (advScore < 0) score += Math.abs(advScore) * 22;
          if (shSaf === 2) score += 8;
          const dThreat = Math.hypot(cs.x - bx, cs.y - by);
          if (dThreat > 280) score -= (dThreat - 280) * 0.14;
          score -= Math.hypot(cs.x - s.x, cs.y - s.y) * 0.04;
          score += (s.role === 'HVY' ? 8 : (s.role === 'CPT' ? 4 : (s.role === 'SCT' ? -6 : 0)));
          const effInertia = Math.max(3, baseInertia - (otherEngaging ? s.idleHoldSec * 4.2 : s.idleHoldSec * 1.4));
          score += effInertia; factors.push({ name: '现位持续惯性', delta: effInertia });
          candidates.push({
            intent: s.task.intent || 'KEEP_CURRENT',
            label: '保持现架位',
            score, factors,
            taskType: 'HOLD_ANGLE',
            slot: cs, slotTemp: shTemp,
            exitTarget: aimRef,
            frontierId: fId,
            relievingFor: s.task.relievingFor || null,
            relievingUntil: s.task.relievingUntil || 0,
            isKeepCurrent: true
          });
        }
      } else if ((s.task.type === 'ADVANCE_SPRINT' || s.task.type === 'ADVANCE_SUPPRESS') && shadowLegal && (!s._stuckRef || s._stuckRef.count < 2)) {
        const aimRef = s.task.exitTarget || { x: bx, y: by };
        const laneClear = hasClearFiringLane(s, cs.x, cs.y, aimRef.x, aimRef.y, planState) ||
          hasClearFiringLane(s, cs.x, cs.y, bx, by, planState);
        if (laneClear) {
          const factors = [];
          let score = 24;
          if (otherEngaging) score += (26 * pinned) * agg;
          const crossDeg = computeMinAngleSepDeg(Math.atan2(cs.y - by, cs.x - bx), planState.engagerAngles.length ? planState.engagerAngles : planState.coveredAngles);
          score += Math.min(26, (crossDeg / 90) * 26);
          score += advScore * 24 * agg;
          if (worldModel.containmentRatio >= 0.5 || planState.frontierHolders.size > 0) score += 11;
          if (!raycastObstacles3D(cs.x, cs.y, STAND_MUZZLE_H, bx, by, PLAYER_STAND_TARGET_H).hit) score += 12;
          const dThreat = Math.hypot(cs.x - bx, cs.y - by);
          const closeD = clamp((curDistToBelief - dThreat) * 0.11, -4, 16);
          if (closeD >= 5) score += closeD;
          score += (s.role === 'SCT' ? 14 : (s.role === 'RFL' ? 6 : (s.role === 'HVY' ? -4 : 2)));
          if (hpRatio < 0.42) score -= 32;
          if (s.suppression > 0.4) score -= 20;
          if (planState.activeAdvancers >= 2) score -= 16 * (planState.activeAdvancers - 1);
          score += 28; factors.push({ name: '保持推进承诺', delta: 28 });
          candidates.push({
            intent: 'FLANK_PUSH',
            label: s.task.type === 'ADVANCE_SUPPRESS' ? '续行压推' : '续行快推',
            score, factors,
            taskType: s.task.type,
            slot: cs, slotTemp: shTemp,
            exitTarget: aimRef,
            frontierId: s.task.frontierId ?? -1,
            styleReason: s.task.reason || '保持推进',
            isKeepCurrent: true
          });
        }
      } else if (s.task.type === 'STANDBY' && shSaf >= 1 && shTemp <= 0.36) {
        const inLiveFire = squad.some((h) => h !== s && h.alive && (h.task.type === 'HOLD_ANGLE' || h.task.type === 'ADVANCE_SUPPRESS') &&
          h.aimDebug && pointBlocksFiringSegment(cs.x, cs.y, h.x, h.y, h.aimDebug.x, h.aimDebug.y, 26));
        const inPlannedFire = planState.firingLanes.some((l) => l.botId !== s.id && pointBlocksFiringSegment(cs.x, cs.y, l.x1, l.y1, l.x2, l.y2, 26));
        if (!inLiveFire && !inPlannedFire) {
          const partner = s.task.partnerId
            ? squad.find((p) => p.id === s.task.partnerId && p.alive && (p.task.type === 'HOLD_ANGLE' || p.task.type === 'COVER_RELOAD'))
            : null;
          const dPartnerCur = partner ? Math.hypot(cs.x - (partner.task.slot?.x ?? partner.x), cs.y - (partner.task.slot?.y ?? partner.y)) : 0;
          const partnerAvailable = partner && dPartnerCur >= 42 && Math.hypot(cs.x - partner.x, cs.y - partner.y) <= 165 &&
            (planState.reliefCovered.get(partner.id) || 0) < 1;
          const factors = [];
          if (partnerAvailable) {
            const pHot = partner.canSee || (simTime - partner.lastSeenTime < 2.8);
            let score = 32 + (pHot ? 48 : 24) + (partner.duelLoad || 0) * 28;
            if (planState.buddyPairs === 0) score += 18;
            if (magRatio < 0.55) score += 14;
            if (hpRatio < 0.6) score += 10;
            score -= Math.hypot(cs.x - s.x, cs.y - s.y) * 0.13;
            score += baseInertia;
            factors.push({ name: `保持${partner.id}火组待命`, delta: baseInertia });
            candidates.push({
              intent: 'RELIEF_STANDBY',
              label: `火组待命(${partner.id})`,
              score, factors,
              taskType: 'STANDBY',
              slot: cs, slotTemp: shTemp,
              exitTarget: s.task.exitTarget || { x: bx, y: by },
              partnerId: partner.id,
              isBuddyPair: true,
              isKeepCurrent: true
            });
          } else if (!s.task.partnerId) {
            let score = 36 + baseInertia * 0.75;
            factors.push({ name: '保持分散待命位', delta: Math.round(baseInertia * 0.75) });
            candidates.push({
              intent: s.task.intent === 'REGROUP_COVER' ? 'REGROUP_COVER' : 'RELIEF_STANDBY',
              label: s.task.intent === 'REGROUP_COVER' ? '保持缩防位' : '保持待命位',
              score, factors,
              taskType: 'STANDBY',
              slot: cs, slotTemp: shTemp,
              exitTarget: s.task.exitTarget || { x: bx, y: by },
              partnerId: null,
              isBuddyPair: false,
              isKeepCurrent: true
            });
          }
        }
      }
    }
  }

  // ---- GLOBAL TEMPERATURE MODEL: Thermal Relief + Physical Path-Exposure Cost + Steady Anchor ----
  // Compare effective cover-shadow temperature (NOT exposed peek muzzle!) vs target cover shadow temperature!
  const curTempSelf2 = s.stance === 'crouch' ? sampleCrouchTemp(s.x, s.y) : curTempSelf;
  const inSolidShadowSelf2 = curTempSelf2 <= 0.28 && (s.stance === 'crouch'
    ? raycastObstacles3D(bx, by, PLAYER_STAND_EYE_H, s.x, s.y, CROUCH_HEAD_H).hit
    : raycastHighCoverObstacles(bx, by, s.x, s.y).hit);
  const curTemp = curTempSelf2;
  const effectiveCurTemp = inSolidShadowSelf2
    ? curTemp
    : (immColdSelf ? Math.min(curTemp, immColdSelf.temp + 0.08) : curTemp);
  const stalemateFreePush = engagerCount === 0 && (worldModel.stalemateSec || 0) >= 2.6;
  for (const c of candidates) {
    if (!c.slot || c.intent === 'ENGAGE_HOLD' || c.intent === 'RELIEF_TAKEOVER') continue;
    const sTemp = c.slotTemp ?? sampleCrouchTemp(c.slot.shadowX ?? c.slot.x, c.slot.shadowY ?? c.slot.y);
    const moveDist = s.task.slot ? Math.hypot(c.slot.x - s.task.slot.x, c.slot.y - s.task.slot.y) : Math.hypot(c.slot.x - s.x, c.slot.y - s.y);

    // 1) Thermal Relief Bonus: ONLY fires when truly exposed (no 1-step cold cover) -> never yanks valid peeking shooters!
    if (effectiveCurTemp > 0.42 && (effectiveCurTemp - sTemp) > 0.22) {
      const reliefBonus = Math.min(38, (effectiveCurTemp - sTemp) * 46);
      c.score += reliefBonus;
      c.factors.push({ name: `避热进冷(${Math.round(effectiveCurTemp * 100)}°→${Math.round(sTemp * 100)}°)`, delta: reliefBonus });
    }

    // 2) Physical Path-Exposure Cost when relocating (>34px) from a safe position:
    //    Crossing hot firelines physically raises action temperature; moving along a cold shadowed corridor stays cheap!
    if (moveDist > 34 && c.intent !== 'RESUME_DUTY' && c.intent !== 'REGROUP_COVER') {
      let pExp = c.pathExposure, pPeak = c.peakTemp;
      if (pExp === undefined) {
        const q = queryThermalField(thermalField, c.slot.x, c.slot.y, sTemp);
        pExp = q.exposure; pPeak = q.peak;
      }
      const peakJump = Math.max(0, pPeak - effectiveCurTemp);
      const pathRiskPen = -Math.min(46, pExp * 9.5 + peakJump * 24);
      if (pathRiskPen <= -6) {
        c.score += pathRiskPen;
        c.factors.push({ name: `路径高温暴露(${Math.round(pPeak * 100)}°)`, delta: pathRiskPen });
      }
      // Gentle steady-post hysteresis when already in a cold, legal, non-hazard cover (relaxed during silent stalemate!)
      if ((holdStableNonHazard || standbyStableNonHazard) && effectiveCurTemp < 0.35 && !(stalemateFreePush && c.intent === 'FLANK_PUSH')) {
        const anchorPen = standbyStableNonHazard ? -28 : (curDistToBelief <= 220 ? -26 : -16);
        c.score += anchorPen;
        c.factors.push({ name: standbyStableNonHazard ? '稳守冷区待命位' : '冷掩体稳守惯性', delta: anchorPen });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

// =========================================================================
// SECTION: LAYER 1 <-> LAYER 2 — Execution Commitment & Tactical Coordinator
// =========================================================================
function commitPlanToBlackboard(s, plan, planState) {
  if (plan.slot) {
    planState.claimedSlots.push({ botId: s.id, x: plan.slot.x, y: plan.slot.y, obsId: plan.slot.obsId });
    const slotAng = Math.atan2(plan.slot.y - s.belief.y, plan.slot.x - s.belief.x);
    if (plan.taskType === 'HOLD_ANGLE' || plan.intent === 'FLANK_PUSH' || plan.taskType === 'ADVANCE_SPRINT' || plan.taskType === 'ADVANCE_SUPPRESS') {
      planState.coveredAngles.push(slotAng);
      const aimRef = plan.exitTarget || s.belief;
      planState.firingLanes.push({ botId: s.id, x1: plan.slot.x, y1: plan.slot.y, x2: aimRef.x, y2: aimRef.y });
    }
  }
  if (plan.taskType === 'HOLD_ANGLE' && (plan.frontierId ?? -1) >= 0) {
    planState.frontierHolders.set(plan.frontierId, (planState.frontierHolders.get(plan.frontierId) || 0) + 1);
  }
  if (plan.intent === 'FLANK_PUSH' || plan.taskType === 'ADVANCE_SPRINT' || plan.taskType === 'ADVANCE_SUPPRESS') {
    planState.activeAdvancers++;
    if (plan.slot && !planState.advanceIntents.some((a) => a.id === s.id)) {
      planState.advanceIntents.push({ id: s.id, destX: plan.slot.x, destY: plan.slot.y, path: s.path || [] });
    }
  }
  if (plan.taskType === 'STANDBY' && plan.slot) {
    planState.standbySlots.push({ botId: s.id, x: plan.slot.x, y: plan.slot.y, obsId: plan.slot.obsId });
    if (plan.slot.obsId >= 0) planState.standbyObsIds.add(plan.slot.obsId);
  }
  if ((plan.intent === 'RELIEF_STANDBY' || plan.taskType === 'STANDBY') && plan.partnerId) {
    planState.reliefCovered.set(plan.partnerId, (planState.reliefCovered.get(plan.partnerId) || 0) + 1);
    if (plan.isBuddyPair) planState.buddyPairs++;
  }
  if (plan.taskType === 'SEARCH_CLEAR') {
    planState.searchers++;
  }
}

// Layer 1 <-> Layer 2 Plan Commitment + Invalidation-Only Replan:
// Locks non-stationary moving tasks until arrival unless 1 of 4 explicit invalidation conditions triggers!
function isMovementCommitmentValid(s, frontiers, planState) {
  const t = s.task;
  if (!t || !t.slot || s.stationary) return false;
  if (t.type !== 'HOLD_ANGLE' && t.type !== 'ADVANCE_SPRINT' && t.type !== 'ADVANCE_SUPPRESS' && t.type !== 'STANDBY') return false;

  const cs = t.slot;
  const bx = s.belief.x, by = s.belief.y;
  const ignoreRel = t.relievingFor || null;

  // 1) Arrived at destination -> unlock normal 2Hz marginal-utility evaluation
  const waitingStagger = t.swapWaitUntil && simTime < t.swapWaitUntil;
  if (!waitingStagger && Math.hypot(s.x - cs.x, s.y - cs.y) <= 13) return false;

  // 4) Anomaly / congestion / timeout / heavy suppression fallback
  if ((s._stuckRef && s._stuckRef.count >= 2) || (simTime - t.startedAt > 4.5) || s.suppression >= 0.72) return false;

  // 3) Major battlefield change (belief shifted >95px or close-range visual encounter)
  if (t.beliefAnchor && Math.hypot(bx - t.beliefAnchor.x, by - t.beliefAnchor.y) > 95) return false;
  if (s.canSee) {
    const dPlayer = Math.hypot(s.x - player.x, s.y - player.y);
    const shX0 = cs.shadowX ?? cs.x, shY0 = cs.shadowY ?? cs.y;
    const keepTakeover = t.intent === 'RELIEF_TAKEOVER' && simTime < (t.relievingUntil || 0);
    const keepLongBound = (t.type === 'ADVANCE_SPRINT' || t.type === 'ADVANCE_SUPPRESS') && t.startedWithSight && dPlayer > 260;
    const keepShortGap = (t.type === 'STANDBY' || t.type === 'ADVANCE_SPRINT') &&
      Math.hypot(shX0 - s.x, shY0 - s.y) < 110 && (s.exposedSeeSec || 0) < 0.45 && dPlayer >= 95 &&
      rayHitsCover3D(player.x, player.y, PLAYER_STAND_EYE_H, shX0, shY0, CROUCH_HEAD_H) && sampleCrouchTemp(shX0, shY0) <= 0.32;
    if (!keepTakeover && !keepLongBound && !keepShortGap) return false;
  }

  // 2) Physical target invalidation (cover shadow compromised, firing lane blocked, slot preempted, or buddy lost)
  if (isSlotPreemptedInPlan(s, cs.x, cs.y, 28, planState, ignoreRel)) return false;
  const shX = cs.shadowX ?? cs.x, shY = cs.shadowY ?? cs.y;
  if (evaluateCoverSafety(shX, shY, bx, by, frontiers, 'crouch') === 0 || sampleCrouchTemp(shX, shY) > 0.36) return false;

  if (t.type === 'HOLD_ANGLE' || t.type === 'ADVANCE_SPRINT' || t.type === 'ADVANCE_SUPPRESS') {
    const aimChk = s.canSee ? { x: player.x, y: player.y } : (t.exitTarget || { x: bx, y: by });
    const laneOk = hasClearFiringLane(s, cs.x, cs.y, aimChk.x, aimChk.y, planState, ignoreRel) ||
      hasClearFiringLane(s, cs.x, cs.y, bx, by, planState, ignoreRel);
    if (!laneOk) return false;
  } else if (t.type === 'STANDBY') {
    const inLiveFire = squad.some((h) => h !== s && h.alive && (h.task.type === 'HOLD_ANGLE' || h.task.type === 'ADVANCE_SUPPRESS') &&
      h.aimDebug && pointBlocksFiringSegment(cs.x, cs.y, h.x, h.y, h.aimDebug.x, h.aimDebug.y, 26));
    const inPlannedFire = planState.firingLanes.some((l) => l.botId !== s.id && pointBlocksFiringSegment(cs.x, cs.y, l.x1, l.y1, l.x2, l.y2, 26));
    if (inLiveFire || inPlannedFire) return false;
    if (t.partnerId) {
      const partner = squad.find((p) => p.id === t.partnerId && p.alive && (p.task.type === 'HOLD_ANGLE' || p.task.type === 'COVER_RELOAD'));
      const dPartnerSlot = partner ? Math.hypot(cs.x - (partner.task.slot?.x ?? partner.x), cs.y - (partner.task.slot?.y ?? partner.y)) : 0;
      if (!partner || dPartnerSlot < 42 || Math.hypot(cs.x - partner.x, cs.y - partner.y) > 165 || (planState.reliefCovered.get(partner.id) || 0) >= 1) {
        return false;
      }
    }
  }
  return true;
}

function updateTacticalCoordinator() {
  // Calm 2Hz cadence during steady combat; ONLY break cadence on urgent wakeup (PATROL->combat or post-reload)!
  const elapsed = simTime - lastCoordinatorTick;
  if (!coordinatorUrgent && elapsed < 0.5) return;
  if (coordinatorUrgent && elapsed < 0.12) return;
  lastCoordinatorTick = simTime;
  coordinatorDirty = false;
  coordinatorUrgent = false;

  const informed = squad.filter((s) => s.alive && s.jamTimer <= 0 && s.belief && s.task.type !== 'COVER_RELOAD');
  if (informed.length === 0) return;

  // Mutable virtual plan state updated sequentially so every teammate computes TRUE marginal utility!
  const planState = {
    claimedSlots: [],
    firingLanes: [],
    standbySlots: [],
    standbyObsIds: new Set(),
    buddyPairs: 0,
    frontierHolders: new Map(),
    coveredAngles: [],
    engagerAngles: [...worldModel.engagerAngles],
    activeAdvancers: 0,
    reliefCovered: new Map(),
    searchers: 0,
    advanceIntents: []
  };

  // Pre-mark Echeloned Two-Cover Fireteams (纵深双掩体火力组):
  // Do NOT consume same-cover buddyPairs quota so other frontline anchors can still pair a close reload-relief buddy!
  for (const ep of worldModel.echelonPairs) {
    planState.reliefCovered.set(ep.nearId, 1);
    planState.reliefCovered.set(ep.farId, 1);
  }

  // Pre-seed advanceIntents from currently advancing soldiers for LOF anticipation
  for (const s of informed) {
    if ((s.task.type === 'ADVANCE_SPRINT' || s.task.type === 'ADVANCE_SUPPRESS') && s.task.slot) {
      planState.advanceIntents.push({ id: s.id, destX: s.task.slot.x, destY: s.task.slot.y, path: s.path || [] });
    }
  }

  // Evaluation priority order:
  // Tier 0: Relief takeover & stationary engaged shooters lock in first (so others see their angle & duel load!)
  // Tier 1: Execution-committed moving soldiers preserve destination & register corridors before idle peers
  // Tier 2: Returning shooters reclaiming their pre-reload firing corner (dutyMemory!) + steady anchored holders/buddies
  // Tier 3: Idle/patrol/other soldiers evaluate marginal utility (sealing remaining leaks or peeling off to flank!)
  const evalOrder = [...informed].sort((a, b) => {
    const tier = (x) => {
      if (x.task.intent === 'RELIEF_TAKEOVER' && simTime < (x.task.relievingUntil || 0)) return 0;
      if (x.canSee && x.stationary) return 0;
      if (!x.stationary && x.task.slot && x.task.type !== 'PATROL') return 1;
      if (x.canSee) return 1;
      if (x.dutyMemory && !x.dutyMemory.relievedBy && (simTime - x.dutyMemory.savedAt < 5.0)) return 2;
      if (x.task.type === 'HOLD_ANGLE' && x.stationary && x.idleHoldSec < 2.5) return 2;
      if (x.task.type === 'STANDBY' && x.task.partnerId && x.stationary) return 2;
      return 3;
    };
    const ta = tier(a), tb = tier(b);
    if (ta !== tb) return ta - tb;
    return Math.hypot(a.x - a.belief.x, a.y - a.belief.y) - Math.hypot(b.x - b.belief.x, b.y - b.belief.y);
  });

  for (const s of evalOrder) {
    // Respect Strict Comms: use shared worldModel frontiers if belief agrees (<90px), else local wavefront!
    const useSharedFrontiers = worldModel.belief && Math.hypot(s.belief.x - worldModel.belief.x, s.belief.y - worldModel.belief.y) < 90;
    const frontiers = useSharedFrontiers
      ? worldModel.frontiers
      : computeCombinedVisionFrontiers(s.belief.x, s.belief.y).frontiers;

    // Execution Commitment Lock: skip stateless replanning while soldier is legitimately in transit to a valid slot!
    if (isMovementCommitmentValid(s, frontiers, planState)) {
      if (s.task.frontierId >= 0 && s.task.type !== 'STANDBY') {
        const liveF = frontiers.find((f) => f.id === s.task.frontierId);
        if (liveF && s.task.slot) {
          const nAim = { x: liveF.aimX ?? liveF.x, y: liveF.aimY ?? liveF.y };
          if (hasClearFiringLane(s, s.task.slot.x, s.task.slot.y, nAim.x, nAim.y, planState, s.task.relievingFor)) {
            s.task.exitTarget = nAim;
          }
        }
      }
      commitPlanToBlackboard(s, {
        taskType: s.task.type,
        intent: s.task.intent,
        slot: s.task.slot,
        exitTarget: s.task.exitTarget,
        frontierId: s.task.frontierId,
        partnerId: s.task.partnerId,
        isBuddyPair: !!(s.task.type === 'STANDBY' && s.task.partnerId)
      }, planState);
      continue;
    }

    const candidates = evaluateSoldierCandidates(s, frontiers, planState);
    s.utilitySnapshot = candidates.slice(0, 3).map((c) => ({ intent: c.intent, label: c.label, score: c.score }));
    if (candidates.length === 0) continue;

    let best = candidates[0];
    let runnerUp = candidates[1];

    // Minimum Utility Margin (Switch Hysteresis): eliminates 1-point oscillation (e.g. 135 vs 134) while keeping real pivots crisp!
    const matchesCur = (c) => {
      if (c.taskType !== s.task.type) return false;
      if (!s.task.slot && !c.slot) return true;
      return !!(s.task.slot && c.slot && Math.hypot(s.task.slot.x - c.slot.x, s.task.slot.y - c.slot.y) < 30);
    };
    if (!matchesCur(best) && s.task.type !== 'PATROL' && s.suppression < 0.72) {
      const curCand = candidates.find(matchesCur);
      if (curCand) {
        const exemptUrgent = best.intent === 'RESUME_DUTY' || best.intent === 'RELIEF_TAKEOVER' || best.intent === 'SEARCH_CLEAR';
        const inLease = simTime < (s.task.leaseUntil || 0);
        const margin = exemptUrgent ? 6 : ((s.canSee && s.task.type === 'HOLD_ANGLE') || inLease ? 18 : 14);
        if (best.score - curCand.score < margin) {
          runnerUp = best;
          best = curCand;
        }
      }
    }

    // Record commitment into virtual planState for downstream teammates' marginal utility!
    commitPlanToBlackboard(s, best, planState);

    // Check if soldier is ALREADY executing the same task & slot (avoid path reset / jitter!)
    const sameTask = s.task.type === best.taskType;
    const sameSlot = (!s.task.slot && !best.slot) || (s.task.slot && best.slot && Math.hypot(s.task.slot.x - best.slot.x, s.task.slot.y - best.slot.y) < 30);
    if (sameTask && sameSlot) {
      if (s.task.type === 'SEARCH_CLEAR' && s.task.exitTarget && best.exitTarget &&
          Math.hypot(s.task.exitTarget.x - best.exitTarget.x, s.task.exitTarget.y - best.exitTarget.y) > 24) {
        s.task.piePivot = null; s.task.pieStep = 0; s.task.pieDone = false;
      }
      // Smoothly update live frontier aim point & partner binding without restarting movement
      if (best.exitTarget) s.task.exitTarget = best.exitTarget;
      s.task.frontierId = best.frontierId ?? s.task.frontierId;
      s.task.partnerId = best.partnerId ?? s.task.partnerId;
      s.task.intent = best.intent;
      continue;
    }

    // GOAP-lite Precondition Check: before flanking or clearing with nearly empty mag, tuck & reload first!
    const minMagNeeded = Math.max(3, Math.ceil(s.cfg.magSize * 0.35));
    if ((best.intent === 'FLANK_PUSH' || best.intent === 'SEARCH_CLEAR') && !s.canSee && s.reloadTimer <= 0 && s.mag < minMagNeeded) {
      if (best.intent === 'FLANK_PUSH' && best.slot) {
        saveDutyMemory(s, { intent: 'FLANK_PUSH', overrideSlot: best.slot, overrideExit: best.exitTarget, frontierId: best.frontierId, wasEngaging: false });
      }
      const tuck = findNearestShadowSpot(s, s.belief.x, s.belief.y, 130);
      s.reloadTimer = s.cfg.reloadTime;
      assignTask(s, 'COVER_RELOAD', { slot: tuck, leaseSec: s.cfg.reloadTime + 0.5, nextIntent: best.intent });
      say(s, '先换弹再推', 1.2);
      think(s, `前置条件:弹药不足(${s.mag}/${s.cfg.magSize})`, `先退掩体#${tuck?.obsId ?? '?'}换弹→再${best.label}`);
      continue;
    }

    // Clear consumed or superseded dutyMemory once soldier transitions back to active combat role
    if (best.consumesDuty || best.intent === 'ENGAGE_HOLD' || best.intent === 'FLANK_PUSH' || best.intent === 'RELIEF_STANDBY') {
      s.dutyMemory = null;
    }

    // Commit winning tactical intention!
    assignTask(s, best.taskType, {
      intent: best.intent,
      slot: best.slot,
      exitTarget: best.exitTarget,
      frontierId: best.frontierId,
      partnerId: best.partnerId,
      relievingFor: best.relievingFor || null,
      relievingUntil: best.relievingUntil || 0,
      startedWithSight: s.canSee && (best.taskType === 'ADVANCE_SPRINT' || best.taskType === 'ADVANCE_SUPPRESS'),
      leaseSec: best.intent === 'FLANK_PUSH' ? 5.5 : tune.leaseSec,
      reason: best.styleReason || best.label
    });
    const factorStr = formatTopFactors(best.factors);
    const vsStr = runnerUp ? ` (${Math.round(best.score)}分 > ${runnerUp.label}${Math.round(runnerUp.score)}分)` : ` (${Math.round(best.score)}分)`;
    const destStr = best.slot ? `→掩体#${best.slot.obsId}` : '';
    think(s, factorStr || '态势评估', `${best.label}${destStr}${vsStr}`);
  }
}

// =========================================================================
// SECTION: Combat, Weapons, Damage & Player Controls
// =========================================================================
function tryFireSoldier(e, aimX, aimY, spread, isSuppressive = false) {
  if (e.jamTimer > 0 || e.reloadTimer > 0 || e.fireCd > 0) return false;
  if (simTime < e.holdFireForAllyUntil) return false;
  // Direct target fire requires focus-cone alignment & human reaction delay
  if (!isSuppressive && (!e.inFocusCone || e.reactionTimer < tune.reactDelay)) return false;

  if (e.mag <= 0) {
    startReloadTask(e, '弹匣打空');
    return false;
  }
  const aimAng = Math.atan2(aimY - e.y, aimX - e.x);
  const mx = e.x + Math.cos(aimAng) * (e.r + 5);
  const my = e.y + Math.sin(aimAng) * (e.r + 5);
  // Hard wall check using height-aware raycast (standing shoots OVER low cover, blocked when crouching behind it!)
  const muzzleH = getSoldierMuzzleH(e);
  const targetH = isSuppressive ? PLAYER_STAND_TARGET_H : getPlayerTargetH();
  if (raycastObstacles3D(mx, my, muzzleH, aimX, aimY, targetH).hit) return false;
  if (!isSuppressive && segHitsSmoke(mx, my, aimX, aimY)) return false;
  // Friendly-fire discipline
  if (findAllyInLineOfFire(e, mx, my, aimX, aimY, 10)) return false;

  e.mag -= 1;
  const movingNow = Math.hypot(e.vx, e.vy) > 12;
  const noAds = !!(e.armor && !e.armor.canAds);
  const hipPenalty = noAds ? Math.max(spread, 0.14) : spread;
  const finalSpread = movingNow ? Math.max(hipPenalty, 0.25) : hipPenalty;
  const ang = aimAng + (Math.random() - 0.5) * finalSpread;
  onSoldierFire(e, ang, e.cfg.damage, isSuppressive || noAds, aimX, aimY);
  e.fireCd = (e.cfg.fireCd * (movingNow ? 1.2 : 1.0)) / Math.max(0.25, tune.fireRate);

  // Friendly gunfire emits acoustic sound waves ONLY on real visual engagement (never blind suppressive fire at empty spots!)
  if (!isSuppressive && e.canSee && (e.fireSoundCd || 0) <= 0) {
    e.fireSoundCd = 1.6;
    emitSignal('ALLY_GUNFIRE', e, mx, my, aimX, aimY, 'ALLY_FIRE', 0, 0.52);
  }

  if (e.mag <= 0) startReloadTask(e, '打空弹匣');
  return true;
}

// Build an off-channel lateral evasion arc so the retreating reloader peels off to the open normal side
// of relief's approach lane and glides into relief's vacated cold standby slot without crossing paths!
function buildSwapBypassPath(e, relief, vacatedSlot, tuck) {
  const rPath = (relief.path && relief.path.length > 0) ? relief.path : [{ x: vacatedSlot.x, y: vacatedSlot.y }];
  const lanePts = [{ x: relief.x, y: relief.y }, ...rPath];
  const segStart = lanePts[Math.max(0, lanePts.length - 2)];
  const segEnd = lanePts[lanePts.length - 1];
  const vx = segEnd.x - segStart.x, vy = segEnd.y - segStart.y;
  const vLen = Math.hypot(vx, vy) || 1;
  const ux = vx / vLen, uy = vy / vLen;
  const normals = [{ x: -uy, y: ux }, { x: uy, y: -ux }];

  // Trim first 18px from relief's origin (relief has already left origin by the time reloader nears tuck), keep all A* bends!
  const trimPts = lanePts.slice();
  if (trimPts.length >= 2) {
    const d0 = Math.hypot(trimPts[1].x - trimPts[0].x, trimPts[1].y - trimPts[0].y);
    if (d0 > 24) {
      const f = 18 / d0;
      trimPts[0] = { x: trimPts[0].x + (trimPts[1].x - trimPts[0].x) * f, y: trimPts[0].y + (trimPts[1].y - trimPts[0].y) * f };
    }
  }
  const minDistToLane = (px, py) => {
    let md = Infinity;
    for (let i = 0; i < trimPts.length - 1; i++) {
      const d = distPointToSegment(px, py, trimPts[i].x, trimPts[i].y, trimPts[i + 1].x, trimPts[i + 1].y);
      if (d < md) md = d;
    }
    return md;
  };
  const minSegToLane = (ax, ay, bx, by) => {
    let md = Infinity;
    for (let k = 1; k <= 4; k++) {
      const t = k * 0.2;
      const d = minDistToLane(ax + (bx - ax) * t, ay + (by - ay) * t);
      if (d < md) md = d;
    }
    return md;
  };
  const thirdAllyPenAt = (px, py) => {
    let pen = 0;
    for (let i = 0; i < squad.length; i++) {
      const o = squad[i];
      if (!o.alive || o === e || o === relief) continue;
      if (Math.hypot(px - o.x, py - o.y) < 32) pen += 28;
    }
    return pen;
  };

  const bodyClr = Math.max(9.5, e.r - 1.2);
  let bestPath = null, bestScore = -Infinity;

  for (let ni = 0; ni < 2; ni++) {
    const n = normals[ni];
    for (const lat of [46, 38, 32]) {
      for (const along1 of [0, -14, 12]) {
        const wp1 = {
          x: Math.round(e.x + ux * along1 + n.x * lat),
          y: Math.round(e.y + uy * along1 + n.y * lat)
        };
        if (!isPointClearOfObstacles(wp1.x, wp1.y, e.r + 1)) continue;
        if (!isSegmentWalkable(e.x, e.y, wp1.x, wp1.y, bodyClr)) continue;
        const dWp1Lane = minDistToLane(wp1.x, wp1.y);
        if (dWp1Lane < 28) continue;
        // Never take a first step that moves closer than 34px to relief's starting spot!
        if (distPointToSegment(relief.x, relief.y, e.x, e.y, wp1.x, wp1.y) < 34) continue;

        const pen1 = sampleTemp(wp1.x, wp1.y) * 40 + thirdAllyPenAt(wp1.x, wp1.y);

        // Option A: Full parallel trapezoid bypass [wp1, wp2, tuck] (along2 <= 0 wraps cleanly behind departing relief!)
        let foundTrapezoid = false;
        const lat2 = lat * 0.92;
        for (const along2 of [-4, -14, 4]) {
          const wp2 = {
            x: Math.round(tuck.x + ux * along2 + n.x * lat2),
            y: Math.round(tuck.y + uy * along2 + n.y * lat2)
          };
          if (!isPointClearOfObstacles(wp2.x, wp2.y, e.r + 1)) continue;
          if (!isSegmentWalkable(wp1.x, wp1.y, wp2.x, wp2.y, bodyClr)) continue;
          if (!isSegmentWalkable(wp2.x, wp2.y, tuck.x, tuck.y, bodyClr)) continue;
          const segClr = Math.min(dWp1Lane, minSegToLane(wp1.x, wp1.y, wp2.x, wp2.y));
          if (segClr < 28) continue;
          const sc = segClr * 3.5 + 22 - pen1 - sampleTemp(wp2.x, wp2.y) * 20 - thirdAllyPenAt(wp2.x, wp2.y);
          if (sc > bestScore) {
            bestScore = sc;
            bestPath = [wp1, wp2, { x: tuck.x, y: tuck.y }];
          }
          foundTrapezoid = true;
          break;
        }
        if (foundTrapezoid) continue;

        // Option B: 2-leg direct arc [wp1, tuck] if midpoint stays well outside relief's lane
        if (isSegmentWalkable(wp1.x, wp1.y, tuck.x, tuck.y, bodyClr)) {
          const midClr = minDistToLane((wp1.x + tuck.x) * 0.5, (wp1.y + tuck.y) * 0.5);
          if (midClr >= 27) {
            const sc = Math.min(dWp1Lane, midClr) * 3.1 - pen1;
            if (sc > bestScore) {
              bestScore = sc;
              bestPath = [wp1, { x: tuck.x, y: tuck.y }];
            }
          }
        } else {
          // Option C: L-corner cover wrap — peel off to wp1 first, then A* around cover into tuck
          const tail = findPath(wp1.x, wp1.y, tuck.x, tuck.y, e, 'soldier');
          let tailClr = dWp1Lane;
          for (let ti = 0; ti < tail.length - 1; ti++) {
            tailClr = Math.min(tailClr, minDistToLane(tail[ti].x, tail[ti].y));
          }
          if (tailClr >= 24) {
            const sc = tailClr * 2.7 - pen1;
            if (sc > bestScore) {
              bestScore = sc;
              bestPath = [wp1, ...tail];
            }
          }
        }
      }
    }
  }
  return bestPath || findPath(e.x, e.y, tuck.x, tuck.y, e, 'soldier');
}

// Two-Phase Collision-Free "1-for-1" Reload-Relief Swap Protocol:
// 1) Reloading shooter targets relief's vacated cold STANDBY slot (1-for-1 swap) via an off-channel lateral bypass arc at 1.2x speed.
// 2) STANDBY relief waits 0.22s (or until reloader clears gun corner >=22px), then takes the direct lane with absolute right-of-way!
function startReloadTask(e, reason) {
  if (e.reloadTimer > 0) return;
  const vacatedSlot = e.task.slot ? { ...e.task.slot } : null;
  const vacatedExit = e.task.exitTarget ? { ...e.task.exitTarget } : null;
  const vacatedFrontierId = e.task.frontierId ?? -1;
  const wasEngaging = e.canSee || (simTime - e.lastSeenTime < 2.4);
  e.reloadTimer = e.cfg.reloadTime;

  // Check if a nearby STANDBY teammate can seamlessly relieve this firing corner (close & reachable — no cross-wall detours!)
  const relief = vacatedSlot
    ? squad.filter((o) => {
      if (o === e || !o.alive || o.jamTimer > 0 || o.reloadTimer > 0 || o.task.type !== 'STANDBY') return false;
      const d = Math.hypot(o.x - vacatedSlot.x, o.y - vacatedSlot.y);
      const isMine = o.task.partnerId === e.id;
      if (d > (isMine ? 138 : 112)) return false;
      if (rayHitsCover(o.x, o.y, vacatedSlot.x, vacatedSlot.y) && d > 76) return false;
      // Reject swaps across a <54px single-file mousehole where two bodies physically cannot pass abreast
      const ax = (vacatedSlot.x - o.x) / (d || 1), ay = (vacatedSlot.y - o.y) / (d || 1);
      if (measureCorridorWidth((o.x + vacatedSlot.x) * 0.5, (o.y + vacatedSlot.y) * 0.5, ax, ay) < 54) return false;
      return true;
    }).sort((a, b) => {
      const aMine = a.task.partnerId === e.id ? -1000 : 0;
      const bMine = b.task.partnerId === e.id ? -1000 : 0;
      return (aMine + Math.hypot(a.x - vacatedSlot.x, a.y - vacatedSlot.y)) - (bMine + Math.hypot(b.x - vacatedSlot.x, b.y - vacatedSlot.y));
    })[0]
    : null;

  // Capture relief's actual vacated cold STANDBY position BEFORE reassigning relief -> enables true 1-for-1 slot exchange!
  const reliefVacatedStandby = relief
    ? ((relief.task.slot && Math.hypot(relief.x - relief.task.slot.x, relief.y - relief.task.slot.y) <= 20)
      ? {
          x: relief.task.slot.shadowX ?? relief.task.slot.x,
          y: relief.task.slot.shadowY ?? relief.task.slot.y,
          obsId: relief.task.slot.obsId ?? nearestCoverObsId(relief.x, relief.y)
        }
      : { x: relief.x, y: relief.y, obsId: nearestCoverObsId(relief.x, relief.y) })
    : null;

  // Preserve combat duty memory so if no relief (or relief moves off), soldier reclaims firing role after reload
  if (vacatedSlot) {
    saveDutyMemory(e, {
      intent: e.task.intent || 'SEAL_FRONTIER',
      overrideSlot: vacatedSlot,
      overrideExit: vacatedExit,
      frontierId: vacatedFrontierId,
      wasEngaging,
      relievedBy: relief ? relief.id : null
    });
  }

  // Select reload destination:
  // 1) If swapping with relief, prefer relief's just-vacated cold standby pocket (true 1-for-1 swap!)
  let tuck = null;
  if (relief && reliefVacatedStandby && vacatedSlot && e.belief) {
    const rv = reliefVacatedStandby;
    const rvFree = !squad.some((o) => o !== e && o !== relief && o.alive && Math.hypot(o.x - rv.x, o.y - rv.y) < 24);
    const rvWellSpaced = Math.hypot(rv.x - vacatedSlot.x, rv.y - vacatedSlot.y) >= 44;
    const rvSafe = evaluateCoverSafety(rv.x, rv.y, e.belief.x, e.belief.y, worldModel.frontiers, 'crouch') >= 1 &&
      sampleCrouchTemp(rv.x, rv.y) <= 0.35;
    if (rvFree && rvWellSpaced && rvSafe) {
      tuck = { x: rv.x, y: rv.y, shadowX: rv.x, shadowY: rv.y, obsId: rv.obsId, isLowCover: !isObsHigh(rv.obsId) };
    }
  }
  // 2) Fallback: blackboard retreatPlan (must NOT sit inside relief -> vacatedSlot corridor or too close to gun corner!)
  if (!tuck && e.retreatPlan && e.belief) {
    const rp = e.retreatPlan;
    const rpFree = !squad.some((o) => o !== e && o !== relief && o.alive && Math.hypot(o.x - rp.x, o.y - rp.y) < 24);
    const rpSafe = evaluateCoverSafety(rp.x, rp.y, e.belief.x, e.belief.y, worldModel.frontiers, 'crouch') >= 1;
    const rpClearOfRelief = !relief || !vacatedSlot ||
      (distPointToSegment(rp.x, rp.y, relief.x, relief.y, vacatedSlot.x, vacatedSlot.y) >= 36 &&
       Math.hypot(rp.x - vacatedSlot.x, rp.y - vacatedSlot.y) >= 44);
    if (rpFree && rpSafe && rpClearOfRelief) tuck = { x: rp.x, y: rp.y, shadowX: rp.x, shadowY: rp.y, obsId: rp.obsId, isLowCover: !isObsHigh(rp.obsId) };
  }
  // 3) Final fallback: nearest cold shadow spot (off relief's approach line if swapping)
  if (!tuck && e.belief) {
    if (relief && vacatedSlot) {
      let bestFb = null, bestFbSc = Infinity;
      for (const n of coverNodes) {
        const d = Math.hypot(n.x - e.x, n.y - e.y);
        if (d < 20 || d > 140) continue;
        if (evaluateCoverSafety(n.x, n.y, e.belief.x, e.belief.y, worldModel.frontiers, 'crouch') < 1) continue;
        if (distPointToSegment(n.x, n.y, relief.x, relief.y, vacatedSlot.x, vacatedSlot.y) < 36) continue;
        if (Math.hypot(n.x - vacatedSlot.x, n.y - vacatedSlot.y) < 44) continue;
        if (squad.some((o) => o !== e && o !== relief && o.alive && Math.hypot(o.x - n.x, o.y - n.y) < 24)) continue;
        const sc = d + sampleCrouchTemp(n.x, n.y) * 80 + (n.isHigh ? -20 : 14);
        if (sc < bestFbSc) { bestFbSc = sc; bestFb = { x: n.x, y: n.y, shadowX: n.x, shadowY: n.y, obsId: n.obsId, isLowCover: !n.isHigh }; }
      }
      tuck = bestFb;
    }
    if (!tuck) tuck = findNearestShadowSpot(e, e.belief.x, e.belief.y, 115);
  }

  if (relief && vacatedSlot) {
    say(e, '换弹，1换1顶上！', 1.4);
    say(relief, '错峰直上！', 1.4);
    // 1) Assign relief FIRST so its direct entry path is known before computing reloader's lateral bypass arc
    assignTask(relief, 'HOLD_ANGLE', {
      intent: 'RELIEF_TAKEOVER',
      slot: vacatedSlot,
      exitTarget: vacatedExit,
      frontierId: vacatedFrontierId,
      relievingFor: e.id,
      relievingUntil: simTime + 3.4,
      swapPartnerId: e.id,
      swapWaitUntil: simTime + 0.25,
      swapOrigin: { x: e.x, y: e.y },
      leaseSec: Math.max(tune.leaseSec, 4.0)
    });
    relief.path = findPath(relief.x, relief.y, vacatedSlot.x, vacatedSlot.y, relief, 'soldier');
    relief.pathGoal = { x: vacatedSlot.x, y: vacatedSlot.y };
    relief.pathCd = 0.9;

    // 2) Assign reloader immediately (dt=0, 1.2x speed) along off-channel lateral bypass into relief's old standby pocket
    assignTask(e, 'COVER_RELOAD', {
      slot: tuck,
      swapPartnerId: relief.id,
      leaseSec: e.cfg.reloadTime + 0.8
    });
    if (tuck) {
      e.path = buildSwapBypassPath(e, relief, vacatedSlot, tuck);
      e.pathGoal = { x: tuck.x, y: tuck.y };
      e.pathCd = 1.6;
    }
    think(e, `${reason}，与${relief.id}执行1换1互换`, `异侧绕开进场道→退至${relief.id}原待命位#${tuck?.obsId ?? '?'}换弹`);
    think(relief, `${e.id}换弹退让`, `错峰0.22s拥有优先路权→直道接替掩体#${vacatedSlot.obsId}枪位`);
  } else if (e.echelonPartnerId) {
    assignTask(e, 'COVER_RELOAD', { slot: tuck, leaseSec: e.cfg.reloadTime + 0.5 });
    const ep = squad.find((o) => o.id === e.echelonPartnerId && o.alive && o.jamTimer <= 0);
    if (ep) {
      ep.idleHoldSec = 0;
      say(e, '换弹掩护！', 1.4);
      say(ep, '纵深掩护！', 1.4);
      think(e, `${reason}，纵深火组${ep.id}掩护`, `退入预留退位掩体#${tuck?.obsId ?? '?'}换弹`);
      think(ep, `纵深火组${e.id}退后换弹`, '本掩体持续探头压制掩护');
    } else {
      say(e, '换弹', 1.4);
      think(e, reason, tuck ? `就地退入阴影掩体#${tuck.obsId}换弹` : '原地缩防换弹');
    }
  } else {
    assignTask(e, 'COVER_RELOAD', { slot: tuck, leaseSec: e.cfg.reloadTime + 0.5 });
    say(e, '换弹', 1.4);
    think(e, reason, tuck ? `就地退入阴影掩体#${tuck.obsId}换弹` : '原地缩防换弹');
  }
}

function estimateShotOrigin(e, shotFromAng) {
  const estDist = 175 + (Math.random() - 0.5) * 60;
  const estAng = shotFromAng + (Math.random() - 0.5) * 0.24;
  return {
    estX: clamp(e.x + Math.cos(estAng) * estDist, WALL + 20, W - WALL - 20),
    estY: clamp(e.y + Math.sin(estAng) * estDist, WALL + 20, H - WALL - 20)
  };
}

function notifySoldierHit(e, shotFromAng) {
  if (!e.alive) return;
  e.hitFlash = 0.12;
  e.lastHitTime = simTime;
  e.suppression = Math.min(1, e.suppression + 0.24);
  const { estX, estY } = estimateShotOrigin(e, shotFromAng);
  if (!e.canSee) e.belief = { x: estX, y: estY, time: simTime, source: 'HEARD', confidence: 0.72 };
  e.headAngle = lerpAngle(e.headAngle, shotFromAng, 0.8);
  if (e.calloutCd <= 0) {
    e.calloutCd = 2.4;
    say(e, '遇袭', 1.3);
    emitSignal(e.role === 'CPT' && e.jamTimer <= 0 ? 'RADIO' : 'SHOUT', e, e.x, e.y, estX, estY, 'HIT');
  }
}

function notifySoldierKilled(e, shotFromAng = e.headAngle) {
  if (!e.alive) return;
  const { estX, estY } = estimateShotOrigin(e, shotFromAng);
  e.hp = 0;
  e.alive = false;
  e.respawnTimer = Infinity;
  lastCasualtyTime = simTime;
  worldModel.dirty = true;
  emitSignal('SHOUT', e, e.x, e.y, estX, estY, e.role === 'CPT' ? 'CPT_DOWN' : 'DOWN');
  think(e, '生命归零', e.role === 'CPT' ? '阵亡(电台中断!)' : '阵亡等待复活');
  for (const ally of squad) if (ally.alive && ally.task.type === 'STANDBY') ally.task.leaseUntil = 0;
}

// =========================================================================
// SECTION: LAYER 2 — Atomic Task Execution & Hard Interrupts
// =========================================================================
function makeSoldier(id, roleKey, waypoints, flankSign, team, armorProfile = null) {
  const baseCfg = ROLES[roleKey];
  const start = waypoints[0];
  const soldier = {
    id, role: roleKey, team, baseCfg, cfg: { ...baseCfg }, effCfg: { ...baseCfg },
    armorProfile: armorProfile ? { ...armorProfile } : null,
    armor: getArmorCapabilities(armorProfile?.tier || 'ultraLight'),
    focusHalfRad: FOCUS_HALF_RAD, periphHalfRad: PERIPH_HALF_RAD,
    x: start.x, y: start.y, r: baseCfg.r, vx: 0, vy: 0,
    hp: baseCfg.hp, maxHp: baseCfg.hp,
    mag: baseCfg.magSize, reloadTimer: 0,
    suppression: 0,
    waypoints, wpIndex: 1 % waypoints.length,
    bodyAngle: SPAWN_FACING, headAngle: SPAWN_FACING, aimAngle: SPAWN_FACING,
    scanPhase: Math.random() * Math.PI * 2,
    flankSign,
    fireCd: 0.3, fireSoundCd: 0, calloutCd: 0, relayCd: 0, sayTimer: 0, sayText: '',
    crossLofCd: 0, holdFireForAllyUntil: 0,
    jamTimer: 0, reactionTimer: 0,
    canSee: false, inFocusCone: false, exposedSeeSec: 0, lastSeenTime: -99, lastHitTime: -99,
    belief: null,
    stationary: false,
    stance: 'stand', crouch: 0, kneelWeight: 0, peekLean: 0, peekSign: 0,
    isSprinting: false, stateTransitionTimer: 0, stateTransitionDur: 0, lastMotionMode: 'hold',
    bboxRecheckTimer: 0,
    idleHoldSec: 0, duelLoad: 0,
    moveYield: null, yieldPauseTimer: 0,
    retreatPlan: null, dutyMemory: null, echelonPartnerId: null,
    utilitySnapshot: [],
    path: [], pathGoal: null, pathCd: 0,
    task: { type: 'PATROL', intent: 'PATROL', slot: null, exitTarget: null, frontierId: -1, partnerId: null, nextIntent: null, startedAt: 0, leaseUntil: 0, beliefAnchor: null, pieStep: 0, pieTimer: 0.45 },
    aimDebug: null,
    hitFlash: 0, alive: true, respawnTimer: 0,
    thoughts: [], lastThinkKey: '', lastThinkTime: -99,
    spawnWaypoints: waypoints
  };
  refreshSoldierParams(soldier);
  return soldier;
}

function computePeekSignForSlot(e, slot) {
  if (!slot || slot.obsId == null || slot.obsId < 0 || slot.obsId >= coverObstacles.length) return e.flankSign || 1;
  const obs = coverObstacles[slot.obsId];
  if (!obs || !obs.isHigh) return 0;
  const ref = e.canSee ? player : (e.task.exitTarget || e.belief);
  if (!ref) return e.flankSign || 1;
  const ax = ref.x - e.x, ay = ref.y - e.y;
  const al = Math.hypot(ax, ay) || 1;
  const rx = -ay / al, ry = ax / al;
  const ox = obs.x + obs.w * 0.5 - e.x, oy = obs.y + obs.h * 0.5 - e.y;
  const side = ox * rx + oy * ry;
  return side >= 0 ? -1 : 1;
}

function updateSoldierStance(e, dt) {
  const t = e.task;
  const armor = e.armor || getArmorCapabilities('ultraLight');
  const w = armor.weightCoeff;
  const rate = Math.max(1, combatCfg.aiStanceTransitionRate) * w;
  let desired = 'stand';
  let crouchTarget = 0;
  let peekTarget = 0;

  if (!armor.canCrouch) {
    // Juggernaut: cannot crouch, cannot kneel, cannot side-peek
    desired = 'stand';
    crouchTarget = 0;
    peekTarget = 0;
  } else {
    const slot = t.slot;
    const isLowSlot = !!(slot && (slot.peekType === 'low_over' || slot.isLowCover));
    if (t.type === 'COVER_RELOAD') {
      const goal = slot ? { x: slot.shadowX ?? slot.x, y: slot.shadowY ?? slot.y } : null;
      const nearGoal = !goal || Math.hypot(e.x - goal.x, e.y - goal.y) <= 28;
      const idx = clamp((e.y / NAV_CELL) | 0, 0, NAV_ROWS - 1) * NAV_COLS + clamp((e.x / NAV_CELL) | 0, 0, NAV_COLS - 1);
      if (e.stationary || nearGoal || (e.reloadTimer > 0 && cellCoverType[idx] >= 1)) {
        desired = 'crouch';
        crouchTarget = 1;
      }
    } else if (t.type === 'STANDBY') {
      const goal = slot;
      if (e.stationary || (goal && Math.hypot(e.x - goal.x, e.y - goal.y) <= 22)) {
        desired = 'crouch';
        crouchTarget = 1;
      }
    } else if (t.type === 'HOLD_ANGLE') {
      if (e.reloadTimer > 0 || (e.suppression >= 0.52 && isLowSlot)) {
        desired = 'crouch';
        crouchTarget = 1;
      } else if (isLowSlot) {
        if (armor.canTactical) {
          // Low cover shoot-over: half-kneeling brace (0.45)
          desired = 'kneel';
          crouchTarget = 0.45;
        } else {
          // Super-heavy cannot perform tactical kneeling: stand to fire over low cover
          desired = 'stand';
          crouchTarget = 0;
        }
      } else if (slot && armor.canTactical) {
        // High cover side peek: FULL STANDING (no knee bend!), lean upper body around edge
        desired = 'stand';
        crouchTarget = 0;
        const dGoal = Math.hypot(e.x - slot.x, e.y - slot.y);
        if (e.stationary || dGoal <= 26) {
          e.peekSign = computePeekSignForSlot(e, slot);
          peekTarget = e.peekSign;
        }
      }
    }
  }

  e.stance = desired;
  e.crouch += (crouchTarget - e.crouch) * (1 - Math.exp(-rate * dt));
  if (Math.abs(e.crouch - crouchTarget) < 0.005) e.crouch = crouchTarget;
  const kneelTarget = desired === 'kneel' ? 1 : 0;
  e.kneelWeight = (e.kneelWeight || 0) + (kneelTarget - (e.kneelWeight || 0)) * (1 - Math.exp(-rate * dt));
  if (Math.abs(e.kneelWeight - kneelTarget) < 0.005) e.kneelWeight = kneelTarget;
  e.peekLean = (e.peekLean || 0) + (peekTarget - (e.peekLean || 0)) * (1 - Math.exp(-rate * dt));
  if (Math.abs(e.peekLean - peekTarget) < 0.005) e.peekLean = peekTarget;
}

function updateSoldier(e, dt) {
  if (!e.alive) {
    e.respawnTimer -= dt;
    if (e.respawnTimer <= 0) {
      const fresh = makeSoldier(e.id, e.role, e.spawnWaypoints, e.flankSign, e.team, e.armorProfile);
      fresh.thoughts = e.thoughts;
      Object.assign(e, fresh);
      worldModel.dirty = true;
      think(e, '复活重返战场', '恢复巡逻');
      updateHud();
    }
    return;
  }
  if (e.stateTransitionTimer > 0) e.stateTransitionTimer = Math.max(0, e.stateTransitionTimer - dt);
  const wCoeff = e.armor ? e.armor.weightCoeff : 1.0;
  const headRate = Math.max(1, combatCfg.aiTurnHeadRate) * wCoeff;
  const bodyRate = Math.max(1, combatCfg.aiTurnBodyRate) * wCoeff;
  const aimRate = Math.max(1, combatCfg.aiAimTrackRate) * wCoeff;
  const fHalfSelf = e.focusHalfRad ?? FOCUS_HALF_RAD;
  updateSoldierStance(e, dt);

  e.hitFlash = Math.max(0, e.hitFlash - dt);
  e.fireCd = Math.max(0, e.fireCd - dt);
  e.fireSoundCd = Math.max(0, (e.fireSoundCd || 0) - dt);
  e.calloutCd = Math.max(0, e.calloutCd - dt);
  e.relayCd = Math.max(0, e.relayCd - dt);
  e.sayTimer = Math.max(0, e.sayTimer - dt);
  e.crossLofCd = Math.max(0, e.crossLofCd - dt);
  e.suppression = Math.max(0, e.suppression - dt * 0.36);

  if (e.reloadTimer > 0) {
    e.reloadTimer -= dt;
    if (e.reloadTimer <= 0) { e.mag = e.cfg.magSize; say(e, '装弹毕', 1.0); }
  }

  // Flashbang / Jam Stun
  if (e.jamTimer > 0) {
    e.jamTimer = Math.max(0, e.jamTimer - dt);
    e.vx = 0; e.vy = 0; e.canSee = false; e.inFocusCone = false; e.exposedSeeSec = 0; e.reactionTimer = 0;
    e.aimDebug = null;
    return;
  }

  // ---- DUAL-LAYER PERCEPTION (170 deg Peripheral + 40 deg Focus, shared helper!) ----
  const toPlayerAng = Math.atan2(player.y - e.y, player.x - e.x);
  const sight = player.respawnTimer <= 0 ? canSoldierSeePlayer(e) : { seen: false, focus: false };
  e.canSee = sight.seen;
  e.inFocusCone = sight.focus;

  if (e.canSee) {
    e.exposedSeeSec = (e.exposedSeeSec || 0) + dt;
    e.lastSeenTime = simTime;
    e.idleHoldSec = 0;
    markSquadContact(player.x, player.y);
    // Peripheral sighting pulls head toward player at armor-weighted turn speed so focus cone locks cleanly!
    e.headAngle = lerpAngle(e.headAngle, toPlayerAng, Math.min(1, dt * headRate));
    if (e.inFocusCone) e.reactionTimer = Math.min(1.2, e.reactionTimer + dt);
    const hadNoRecent = !e.belief || (simTime - e.belief.time) > 2.2 || e.belief.source !== 'SEEN';
    e.belief = { x: player.x, y: player.y, time: simTime, source: 'SEEN', confidence: 1.0 };
    if (hadNoRecent) { worldModel.dirty = true; if (e.task.type === 'PATROL') coordinatorUrgent = true; }
    if (hadNoRecent && e.calloutCd <= 0) {
      e.calloutCd = 3.0;
      if (e.role === 'CPT') {
        say(e, '接敌通联', 1.6);
        emitSignal('RADIO', e, e.x, e.y, player.x, player.y, 'CONTACT', 0, 0.92);
        think(e, `目视发现玩家(${Math.round(player.x)},${Math.round(player.y)})`, '电台全队通联');
      } else {
        say(e, '发现目标', 1.5);
        emitSignal('SHOUT', e, e.x, e.y, player.x, player.y, 'CONTACT', 0, 0.86);
        think(e, `目视发现玩家(${Math.round(player.x)},${Math.round(player.y)})`, '向附近呼喊报点');
      }
    }
  } else {
    e.exposedSeeSec = 0;
    e.reactionTimer = Math.max(0, e.reactionTimer - dt * 1.0);
  }

  // Visual Ally-Behavior Awareness (Layer 0 Dual-FOV):
  // Only infer battle direction from an ally actively engaging/advancing (NEVER a sideways-scanning STANDBY buddy!),
  // and NEVER launder low-confidence visual inference into a squad-wide RADIO(0.88) broadcast!
  if (!e.canSee && (!e.belief || (e.task.type === 'PATROL' && simTime - e.belief.time > 4.5))) {
    for (const ally of squad) {
      if (ally === e || !ally.alive || !ally.belief) continue;
      const allyActive = ally.canSee || ally.task.type === 'HOLD_ANGLE' || ally.task.type === 'ADVANCE_SUPPRESS' || ally.task.type === 'ADVANCE_SPRINT';
      if (!allyActive) continue;
      if (!ally.aimDebug || (ally.aimDebug.kind !== 'TGT' && ally.aimDebug.kind !== 'PRED' && ally.aimDebug.kind !== 'PIE')) continue;
      if (!canSoldierSeePoint(e, ally.x, ally.y, 0, ally.stance === 'crouch' ? CROUCH_HEAD_H : STAND_HEAD_H).seen) continue;
      const refAng = Math.atan2(ally.aimDebug.y - ally.y, ally.aimDebug.x - ally.x);
      const rawX = clamp(ally.x + Math.cos(refAng) * 115, WALL + 20, W - WALL - 20);
      const rawY = clamp(ally.y + Math.sin(refAng) * 115, WALL + 20, H - WALL - 20);
      const wc = nearestWalkableCell((rawX / NAV_CELL) | 0, (rawY / NAV_CELL) | 0);
      const estX = wc.c * NAV_CELL + NAV_CELL * 0.5;
      const estY = wc.r * NAV_CELL + NAV_CELL * 0.5;
      if (isSpotCleared(estX, estY)) continue;
      e.belief = { x: estX, y: estY, time: simTime, source: 'ALLY_VISUAL', confidence: 0.46 };
      worldModel.dirty = true;
      if (e.task.type === 'PATROL') coordinatorUrgent = true;
      think(e, `目视队友${ally.id}正在${TASK_LABELS[ally.task.type] || '接敌'}`, `沿其瞄准方向低置信跟进(${Math.round(estX)},${Math.round(estY)})`);
      if (e.calloutCd <= 0) {
        e.calloutCd = 3.2;
        say(e, '见队友接敌', 1.2);
      }
      break;
    }
  }

  // Shared fallback ONLY when Strict Comms is toggled OFF
  if (!strictComms && !e.canSee && squadCombat.active && squadCombat.lastPos && captainAlive()) {
    if (!e.belief || simTime - e.belief.time > 6.0) {
      e.belief = { x: squadCombat.lastPos.x, y: squadCombat.lastPos.y, time: simTime - 1.5, source: 'RADIO', confidence: 0.7 };
    }
  }

  // Shared Cleared-Spot sync + Full-Range Visual Elimination (<=340px, INCLUDING SEARCH & low-conf guesses!):
  // If we clearly see a suspected spot is empty, mark it cleared globally and advance to the next uncertain cover shadow!
  if (!e.canSee && e.belief) {
    if (isSpotCleared(e.belief.x, e.belief.y, e.belief.time)) {
      const nxt = pickNextUnclearSuspect(e.belief.x, e.belief.y, e);
      e.belief = nxt ? { x: nxt.x, y: nxt.y, time: simTime, source: 'SEARCH', confidence: 0.48 } : null;
      worldModel.dirty = true;
    } else {
      const bAge = simTime - e.belief.time;
      const minAge = (e.belief.source === 'SEARCH' || (e.belief.confidence || 0.8) < 0.6) ? 0.65 : 1.8;
      const maxVisD = e.belief.source === 'SEARCH' ? 240 : 340;
      if (bAge > minAge) {
        const bDist = Math.hypot(e.belief.x - e.x, e.belief.y - e.y);
        const bAng = Math.atan2(e.belief.y - e.y, e.belief.x - e.x);
        if (bDist <= maxVisD && Math.abs(angleDiff(bAng, e.headAngle)) <= fHalfSelf * 1.45 && !rayHitsVision3D(e.x, e.y, getSoldierEyeH(e), e.belief.x, e.belief.y, PLAYER_CROUCH_TARGET_H)) {
          const oldX = e.belief.x, oldY = e.belief.y;
          const nxt = markSpotCleared(e, oldX, oldY, true);
          think(e, `目视确认推测点(${Math.round(oldX)},${Math.round(oldY)})无人`, nxt ? `全队排空→转搜(${Math.round(nxt.x)},${Math.round(nxt.y)})` : '周边已清空');
        }
      }
    }
  }

  // ---- UNIVERSAL HARD INTERRUPTS (Lazy cold-retreat evaluation: only runs when hit <0.6s or braking on sight!) ----
  if (!e.canSee && e.task.startedWithSight) e.task.startedWithSight = false;
  const distToPlayerNow = Math.hypot(player.x - e.x, player.y - e.y);
  const allowLongRangeBound = (e.task.type === 'ADVANCE_SPRINT' || e.task.type === 'ADVANCE_SUPPRESS') && e.task.startedWithSight && distToPlayerNow > 260;
  const standbyGrace = e.task.type === 'STANDBY' && (simTime - e.task.startedAt < 0.7) && distToPlayerNow > 135;
  // Short-gap crossing protection: let moving STANDBY / ADVANCE_SPRINT finish <110px dash into cold cover (<0.45s exposure)
  const curSlotShX = e.task.slot ? (e.task.slot.shadowX ?? e.task.slot.x) : 0;
  const curSlotShY = e.task.slot ? (e.task.slot.shadowY ?? e.task.slot.y) : 0;
  const shortGapDash = !e.stationary && !!e.task.slot &&
    (e.task.type === 'STANDBY' || e.task.type === 'ADVANCE_SPRINT') &&
    e.exposedSeeSec < 0.45 && e.suppression < 0.65 && distToPlayerNow >= 95 &&
    Math.hypot(curSlotShX - e.x, curSlotShY - e.y) < 110 &&
    rayHitsCover3D(player.x, player.y, PLAYER_STAND_EYE_H, curSlotShX, curSlotShY, CROUCH_HEAD_H) &&
    sampleCrouchTemp(curSlotShX, curSlotShY) <= 0.32;
  const needHitCoverCheck = e.task.type !== 'COVER_RELOAD' && e.suppression < 0.8 && (simTime - e.lastHitTime < 0.6);
  const needSightBrakeCheck = e.canSee && !allowLongRangeBound && !standbyGrace && !shortGapDash &&
    (e.task.type === 'ADVANCE_SPRINT' || e.task.type === 'ADVANCE_SUPPRESS' || e.task.type === 'SEARCH_CLEAR' || e.task.type === 'STANDBY');

  let immColdNow = null;
  let inCoverNow = false;
  if (needHitCoverCheck || needSightBrakeCheck) {
    const threatRefX = e.canSee ? player.x : (e.belief ? e.belief.x : player.x);
    const threatRefY = e.canSee ? player.y : (e.belief ? e.belief.y : player.y);
    const inSafeShadowNow = e.stance === 'crouch'
      ? (sampleCrouchTemp(e.x, e.y) <= 0.28 && rayHitsCover3D(threatRefX, threatRefY, PLAYER_STAND_EYE_H, e.x, e.y, CROUCH_HEAD_H))
      : (sampleTemp(e.x, e.y) <= 0.28 && rayHitsHighCover(threatRefX, threatRefY, e.x, e.y));
    immColdNow = findImmediateColdRetreat(e.x, e.y, threatRefX, threatRefY, 48, worldModel.frontiers, e);
    inCoverNow = inSafeShadowNow || !!immColdNow;
  }

  // 1) Heavy suppression or exposed hit -> immediate COVER_RELOAD (preserve active combat dutyMemory!)
  if (e.task.type !== 'COVER_RELOAD' && (e.suppression >= 0.8 || (needHitCoverCheck && !inCoverNow))) {
    saveDutyMemory(e);
    let tuck = null;
    if (e.retreatPlan && e.belief && evaluateCoverSafety(e.retreatPlan.x, e.retreatPlan.y, e.belief.x, e.belief.y, worldModel.frontiers, 'crouch') >= 1) {
      tuck = { x: e.retreatPlan.x, y: e.retreatPlan.y, obsId: e.retreatPlan.obsId, isLowCover: !isObsHigh(e.retreatPlan.obsId) };
    }
    if (!tuck && e.belief) tuck = findNearestShadowSpot(e, e.belief.x, e.belief.y, 110);
    assignTask(e, 'COVER_RELOAD', { slot: tuck, leaseSec: 1.6 });
    say(e, '受压撤回', 1.2);
    think(e, e.suppression >= 0.8 ? '受到强压制火力' : '高温区无近冷退位遇袭', tuck ? `一步退入冷掩体#${tuck.obsId}` : '寻找掩体');
  }

  // 2) HARD BREAKPOINT on sighting player during ADVANCE_SPRINT / ADVANCE_SUPPRESS / SEARCH_CLEAR / STANDBY:
  const firingLineBlockedByAlly = needSightBrakeCheck && !!findAllyInLineOfFire(e, e.x, e.y, player.x, player.y, 12);
  if (needSightBrakeCheck && e.task.type !== 'COVER_RELOAD') {
    if (inCoverNow) {
      // Respect EQS clear-firing-lane invariant: never emergency-brake into an illegal HOLD_ANGLE aiming through a teammate!
      if (!firingLineBlockedByAlly) {
        const sh = immColdNow || (e.belief ? findNearestShadowSpot(e, e.belief.x, e.belief.y, 90) : null);
        const actualObs = sh ? sh.obsId : nearestCoverObsId(e.x, e.y);
        const isLow = !isObsHigh(actualObs);
        assignTask(e, 'HOLD_ANGLE', {
          intent: 'ENGAGE_HOLD',
          slot: { x: e.x, y: e.y, shadowX: sh ? sh.x : e.x, shadowY: sh ? sh.y : e.y, obsId: actualObs, isLowCover: isLow, peekType: isLow ? 'low_over' : 'side' },
          leaseSec: tune.leaseSec
        });
        e.stationary = true;
        think(e, `任务中目视玩家真身(1步冷退位#${actualObs})`, '硬中断→立刻急停架枪对射');
      }
    } else {
      // Open ground / hot corridor sighting with NO immediate cold cover: hipfire player while retreating to nearest cold shadow!
      const tuck = findNearestShadowSpot(e, player.x, player.y, 140);
      assignTask(e, 'COVER_RELOAD', { slot: tuck, leaseSec: 1.5 });
      e.task.hipfireOnRetreat = true;
      think(e, `高温开阔/走廊遭遇玩家(无1步冷退位)`, '硬中断→边腰射压制玩家边退冷掩体');
    }
  }

  // ---- EXECUTE CURRENT ATOMIC TASK ----
  const t = e.task;

  if (t.type === 'PATROL') {
    const wp = e.waypoints[e.wpIndex];
    if (moveAlongPath(e, wp.x, wp.y, e.cfg.speed * 0.65, dt, false)) e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
    e.scanPhase += dt * 1.4;
    e.headAngle = lerpAngle(e.headAngle, e.bodyAngle + Math.sin(e.scanPhase) * 0.75, Math.min(1, dt * headRate * 0.6));
    e.aimAngle = lerpAngle(e.aimAngle, e.headAngle, Math.min(1, dt * aimRate * 0.65));
    const r = raycastObstacles3D(e.x, e.y, STAND_EYE_H, e.x + Math.cos(e.aimAngle) * 140, e.y + Math.sin(e.aimAngle) * 140, STAND_EYE_H);
    e.aimDebug = { x: r.x, y: r.y, kind: 'WATCH', label: '扫视' };
    return;
  }

  if (t.type === 'COVER_RELOAD') {
    // Ensure we ALWAYS have a real cover destination when retreating from open ground
    if (!t.slot && e.belief) {
      t.slot = findNearestShadowSpot(e, e.belief.x, e.belief.y, W * 1.5);
    }
    const goal = t.slot ? { x: t.slot.shadowX ?? t.slot.x, y: t.slot.shadowY ?? t.slot.y } : null;
    if (goal && Math.hypot(e.x - goal.x, e.y - goal.y) > 12) {
      e.stationary = false;
      const retreatScale = Math.max(0.3, combatCfg.aiCoverRetreatRate ?? 1.0);
      const wantSp = !t.hipfireOnRetreat && !e.canSee;
      const spd = (t.swapPartnerId ? e.cfg.speed * 1.2 : ((t.hipfireOnRetreat && e.canSee) ? e.cfg.speed * 0.68 : e.cfg.speed * combatCfg.aiSprintMult)) * retreatScale;
      moveAlongPath(e, goal.x, goal.y, spd, dt, wantSp);
    } else {
      e.stationary = true;
      stopSoldier(e, dt);
      // Periodic bounding-box re-check against AI belief while hiding (tuck deeper if suppression rises or belief shifts)
      e.bboxRecheckTimer = (e.bboxRecheckTimer || 0) - dt;
      if (e.bboxRecheckTimer <= 0 && e.belief && t.slot) {
        e.bboxRecheckTimer = 0.25;
        const hideSt = getSoldierHideStance(e);
        const bodyH = getSoldierBodyHalfWidthPx(e);
        const halfW = getSoldierCoverHalfWidthPx(e);
        if (!isBBoxHiddenFrom(e.x, e.y, e.belief.x, e.belief.y, PLAYER_STAND_EYE_H, hideSt, halfW, bodyH)) {
          const tuck = refineBBoxTuckSpot(e.x, e.y, t.slot.obsId, e.belief.x, e.belief.y, worldModel.frontiers, hideSt, halfW, bodyH, e);
          if (tuck && Math.hypot(tuck.x - e.x, tuck.y - e.y) > 6) {
            t.slot = { ...t.slot, x: tuck.x, y: tuck.y, shadowX: tuck.x, shadowY: tuck.y };
            e.stationary = false;
          }
        }
      }
    }
    if (e.belief) {
      const ang = Math.atan2((e.canSee ? player.y : e.belief.y) - e.y, (e.canSee ? player.x : e.belief.x) - e.x);
      e.aimAngle = lerpAngle(e.aimAngle, ang, Math.min(1, dt * aimRate));
      if (!e.canSee) e.headAngle = lerpAngle(e.headAngle, ang, Math.min(1, dt * headRate));
    }
    e.aimDebug = e.canSee ? { x: player.x, y: player.y, kind: 'TGT', label: '目标' } : (e.belief ? { x: e.belief.x, y: e.belief.y, kind: 'MEM', label: '记忆' } : null);
    if (t.hipfireOnRetreat && e.canSee) tryFireSoldier(e, player.x + player.vx * 0.1, player.y + player.vy * 0.1, 0.25, false);

    // Arrival-gated task completion: MUST actually reach cold cover target (or hit 3.5s anti-stuck cap) before exiting!
    const threatX = e.canSee ? player.x : (e.belief ? e.belief.x : player.x);
    const threatY = e.canSee ? player.y : (e.belief ? e.belief.y : player.y);
    const inSafeColdCover = sampleCrouchTemp(e.x, e.y) <= 0.28 && rayHitsCover3D(threatX, threatY, PLAYER_STAND_EYE_H, e.x, e.y, CROUCH_HEAD_H);
    const arrivedAtColdCover = e.stationary;
    const reloadMoveTimedOut = (simTime - t.startedAt >= 3.5) || (!!(e._stuckRef && e._stuckRef.count >= 2) && (simTime - t.startedAt >= 1.4));

    if (e.reloadTimer <= 0 && e.suppression < 0.35 && (simTime - t.startedAt > 0.45) && (arrivedAtColdCover || reloadMoveTimedOut)) {
      const swapPartner = t.swapPartnerId
        ? squad.find((p) => p.id === t.swapPartnerId && p.alive && p.task.type === 'HOLD_ANGLE')
        : null;
      if (swapPartner && swapPartner.task.swapPartnerId === e.id) swapPartner.task.swapPartnerId = null;

      const partnerGoalX = swapPartner ? (swapPartner.task.slot?.x ?? swapPartner.x) : 0;
      const partnerGoalY = swapPartner ? (swapPartner.task.slot?.y ?? swapPartner.y) : 0;
      const settleDistFromGun = (swapPartner && t.slot)
        ? Math.hypot((t.slot.shadowX ?? t.slot.x) - partnerGoalX, (t.slot.shadowY ?? t.slot.y) - partnerGoalY)
        : 0;
      if (swapPartner && t.slot && settleDistFromGun >= 42 && Math.hypot(e.x - swapPartner.x, e.y - swapPartner.y) <= 155 && !reloadMoveTimedOut) {
        // 1-for-1 Swap Completion: settle cleanly in place as STANDBY buddy for the relief shooter!
        const settleSlot = {
          x: t.slot.shadowX ?? t.slot.x,
          y: t.slot.shadowY ?? t.slot.y,
          shadowX: t.slot.shadowX ?? t.slot.x,
          shadowY: t.slot.shadowY ?? t.slot.y,
          obsId: t.slot.obsId ?? nearestCoverObsId(e.x, e.y)
        };
        assignTask(e, 'STANDBY', {
          intent: 'RELIEF_STANDBY',
          slot: settleSlot,
          partnerId: swapPartner.id,
          leaseSec: tune.leaseSec,
          reason: `火组待命(${swapPartner.id})`
        });
        e.stationary = Math.hypot(e.x - settleSlot.x, e.y - settleSlot.y) <= 16;
        e.dutyMemory = null;
        worldModel.dirty = true;
        think(e, '1换1退位换弹完成', `就地转为${swapPartner.id}的同掩体待命火组`);
      } else {
        t.swapPartnerId = null;
        t.leaseUntil = 0;
        t.type = 'STANDBY';
        if (!e.stationary && inSafeColdCover) {
          t.slot = { x: e.x, y: e.y, shadowX: e.x, shadowY: e.y, obsId: nearestCoverObsId(e.x, e.y) };
        }
        e.stationary = true;
        worldModel.dirty = true;
        coordinatorUrgent = true;
        think(e, '抵达冷掩体且换弹恢复完成', '触发态势重评');
      }
    }
    return;
  }

  if (t.type === 'HOLD_ANGLE') {
    const goal = t.slot;
    const dGoal = goal ? Math.hypot(e.x - goal.x, e.y - goal.y) : 0;
    if (goal && dGoal > (e.stationary ? 24 : 13)) {
      e.stationary = false;
      // Staggered 1-for-1 swap entry: wait 0.22s (or until departing reloader clears gun corner by >=22px)
      let holdStagger = false;
      if (t.swapWaitUntil && simTime < t.swapWaitUntil) {
        const reloader = t.relievingFor ? squad.find((o) => o.id === t.relievingFor && o.alive) : null;
        const refPt = t.swapOrigin || goal;
        if (reloader && Math.hypot(reloader.x - refPt.x, reloader.y - refPt.y) < 26) {
          holdStagger = true;
        } else {
          t.swapWaitUntil = 0;
        }
      }
      if (holdStagger) {
        stopSoldier(e, dt);
      } else {
        const takeoverBoost = (t.intent === 'RELIEF_TAKEOVER' && simTime < (t.relievingUntil || 0)) ? 1.08 : 1.0;
        moveAlongPath(e, goal.x, goal.y, e.cfg.speed * (e.canSee ? 0.72 : takeoverBoost), dt, false);
      }
    } else {
      e.stationary = true;
      stopSoldier(e, dt);
      if (t.swapPartnerId) {
        const sp = squad.find((o) => o.id === t.swapPartnerId && o.alive);
        if (!sp || sp.task.type !== 'COVER_RELOAD') t.swapPartnerId = null;
      }
      if (!e.canSee) e.idleHoldSec += dt;
    }
    const aimPt = e.canSee
      ? { x: player.x + player.vx * 0.15, y: player.y + player.vy * 0.15 }
      : (t.exitTarget && !raycastVision3D(e.x, e.y, getSoldierEyeH(e), t.exitTarget.x, t.exitTarget.y, PLAYER_STAND_TARGET_H).hit ? t.exitTarget : (e.belief || { x: e.x - 100, y: e.y }));
    const aimAng = Math.atan2(aimPt.y - e.y, aimPt.x - e.x);
    e.aimAngle = lerpAngle(e.aimAngle, aimAng, Math.min(1, dt * aimRate));
    if (e.stationary) e.bodyAngle = lerpAngle(e.bodyAngle, e.aimAngle, Math.min(1, dt * bodyRate));
    if (!e.canSee) e.headAngle = lerpAngle(e.headAngle, e.aimAngle, Math.min(1, dt * headRate));

    e.aimDebug = e.canSee
      ? { x: player.x, y: player.y, kind: 'TGT', label: '目标' }
      : (t.exitTarget ? { x: t.exitTarget.x, y: t.exitTarget.y, kind: 'PRED', label: '架前沿' } : { x: aimPt.x, y: aimPt.y, kind: 'MEM', label: '警戒' });

    if (e.canSee) {
      tryFireSoldier(e, aimPt.x, aimPt.y, e.stationary ? 0.07 : 0.25, false);
    }
    return;
  }

  if (t.type === 'ADVANCE_SPRINT' || t.type === 'ADVANCE_SUPPRESS') {
    const goal = t.slot;
    const isSupp = t.type === 'ADVANCE_SUPPRESS';
    const wantsSprint = !isSupp;
    const moveSpeed = isSupp ? e.cfg.speed * 0.64 : e.cfg.speed * (e.armor && e.armor.canSprint ? combatCfg.aiSprintMult : 1.0);
    const arrived = !goal || moveAlongPath(e, goal.x, goal.y, moveSpeed, dt, wantsSprint);

    const aimPt = (t.exitTarget && !raycastVision3D(e.x, e.y, getSoldierEyeH(e), t.exitTarget.x, t.exitTarget.y, PLAYER_STAND_TARGET_H).hit) ? t.exitTarget : (e.belief || goal);
    if (aimPt) {
      const ang = Math.atan2(aimPt.y - e.y, aimPt.x - e.x);
      e.aimAngle = lerpAngle(e.aimAngle, ang, Math.min(1, dt * aimRate));
      const neckRel = clamp(angleDiff(ang, e.bodyAngle), -1.35, 1.35);
      e.headAngle = lerpAngle(e.headAngle, e.bodyAngle + neckRel, Math.min(1, dt * headRate));
      e.aimDebug = isSupp
        ? { x: aimPt.x, y: aimPt.y, kind: 'PRED', label: '压推' }
        : { x: aimPt.x, y: aimPt.y, kind: 'WATCH', label: '快推' };
      // Suppressive advance: walking hipfire onto player's likely emergence frontier while closing in!
      if (isSupp && e.mag >= 3 && t.exitTarget) {
        tryFireSoldier(e, t.exitTarget.x, t.exitTarget.y, 0.24, true);
      }
    }

    if (arrived) {
      assignTask(e, 'HOLD_ANGLE', { slot: goal, exitTarget: t.exitTarget, frontierId: t.frontierId, leaseSec: tune.leaseSec });
      e.stationary = true;
      worldModel.dirty = true;
      think(e, '推进到达目标掩体', '立刻站定转入架枪');
    } else if (e._stuckRef && e._stuckRef.count >= 2) {
      // Congested: cleanly abort advance and settle in standby (prefer unpaired buddy pocket, else spread fallback)
      const sb = e.belief
        ? (pickStandbySlot(e, e.belief.x, e.belief.y, worldModel.frontiers, null, 'buddy') || pickStandbySlot(e, e.belief.x, e.belief.y, worldModel.frontiers, null, 'fallback'))
        : null;
      assignTask(e, 'STANDBY', { slot: sb ? sb.slot : null, partnerId: sb?.partner?.id || null, leaseSec: tune.leaseSec });
      think(e, '推进路线受阻拥堵', sb?.partner ? `放弃硬推→伴随${sb.partner.id}火组待命` : '放弃硬推→转入分散掩体待命');
    }
    return;
  }

  if (t.type === 'STANDBY') {
    const goal = t.slot;
    const dGoal = goal ? Math.hypot(e.x - goal.x, e.y - goal.y) : 0;
    if (goal && dGoal > (e.stationary ? 24 : 13)) {
      e.stationary = false;
      moveAlongPath(e, goal.x, goal.y, e.cfg.speed * 0.92, dt, false);
    } else {
      e.stationary = true;
      stopSoldier(e, dt);
      e.bboxRecheckTimer = (e.bboxRecheckTimer || 0) - dt;
      if (e.bboxRecheckTimer <= 0 && e.belief && t.slot) {
        e.bboxRecheckTimer = 0.28;
        const hideSt = getSoldierHideStance(e);
        const bodyH = getSoldierBodyHalfWidthPx(e);
        const halfW = getSoldierCoverHalfWidthPx(e);
        if (!isBBoxHiddenFrom(e.x, e.y, e.belief.x, e.belief.y, PLAYER_STAND_EYE_H, hideSt, halfW, bodyH)) {
          const tuck = refineBBoxTuckSpot(e.x, e.y, t.slot.obsId, e.belief.x, e.belief.y, worldModel.frontiers, hideSt, halfW, bodyH, e);
          if (tuck && Math.hypot(tuck.x - e.x, tuck.y - e.y) > 6) {
            t.slot = { ...t.slot, x: tuck.x, y: tuck.y, shadowX: tuck.x, shadowY: tuck.y };
            e.stationary = false;
          }
        }
      }
      if (e.mag < e.cfg.magSize * 0.65 && e.reloadTimer <= 0) {
        e.reloadTimer = e.cfg.reloadTime;
        say(e, '战术换弹', 1.1);
        think(e, '安全待命期间弹量偏低', '战术换弹补满');
      }
    }
    if (e.belief) {
      const baseAng = Math.atan2(e.belief.y - e.y, e.belief.x - e.x) + e.flankSign * 0.4;
      e.aimAngle = lerpAngle(e.aimAngle, baseAng, Math.min(1, dt * aimRate * 0.75));
      if (e.stationary) e.bodyAngle = lerpAngle(e.bodyAngle, e.aimAngle, Math.min(1, dt * bodyRate * 0.8));
      e.scanPhase += dt * 1.3;
      e.headAngle = lerpAngle(e.headAngle, e.aimAngle + Math.sin(e.scanPhase) * 0.4, Math.min(1, dt * headRate * 0.7));
    }
    const r = raycastObstacles3D(e.x, e.y, getSoldierEyeH(e), e.x + Math.cos(e.aimAngle) * 150, e.y + Math.sin(e.aimAngle) * 150, STAND_EYE_H);
    e.aimDebug = { x: r.x, y: r.y, kind: 'WATCH', label: '待命' };
    return;
  }

  // ---- OPTION B: DEDICATED CQB PIE-SLICING SEARCH TASK (ONLY on uncertain non-ally-covered shadow!) ----
  if (t.type === 'SEARCH_CLEAR' && (t.exitTarget || e.belief)) {
    const clearPt = t.exitTarget || e.belief;
    const distClear = Math.hypot(e.x - clearPt.x, e.y - clearPt.y);

    // If we now have unobstructed close view of clearPt (or arrived on top of it) and STILL don't see player -> CLEAR IT GLOBALLY!
    const clearDirectlyVisible = distClear < 210 && !rayHitsVision3D(e.x, e.y, getSoldierEyeH(e), clearPt.x, clearPt.y, PLAYER_CROUCH_TARGET_H);
    if (distClear < 34 || (clearDirectlyVisible && Math.abs(angleDiff(Math.atan2(clearPt.y - e.y, clearPt.x - e.x), e.headAngle)) <= fHalfSelf * 1.35)) {
      const nxt = markSpotCleared(e, clearPt.x, clearPt.y, true);
      t.piePivot = null; t.pieStep = 0; t.leaseUntil = 0;
      t.exitTarget = nxt || null;
      think(e, `清点确认(${Math.round(clearPt.x)},${Math.round(clearPt.y)})无人`, nxt ? `标记已排空→切向下一可疑区(${Math.round(nxt.x)},${Math.round(nxt.y)})` : '周边全部排空');
      if (!nxt) assignTask(e, 'PATROL');
      return;
    }

    const singleWall = countCoverLayersBetween(e.x, e.y, clearPt.x, clearPt.y) === 1;
    if (!t.pieDone && singleWall && distClear < 260) {
      // Initialize pie pivot once around the dividing wall corner
      if (!t.piePivot) {
        const rayW = raycastCoverObstacles(e.x, e.y, clearPt.x, clearPt.y);
        const obs = rayW.obs;
        if (obs && obs.kind === 'cover') {
          const corners = [{ x: obs.x, y: obs.y }, { x: obs.x + obs.w, y: obs.y }, { x: obs.x, y: obs.y + obs.h }, { x: obs.x + obs.w, y: obs.y + obs.h }];
          corners.sort((a, b) => (Math.hypot(a.x - e.x, a.y - e.y) + Math.hypot(a.x - clearPt.x, a.y - clearPt.y)) - (Math.hypot(b.x - e.x, b.y - e.y) + Math.hypot(b.x - clearPt.x, b.y - clearPt.y)));
          const piv = corners[0];
          const angToB = Math.atan2(clearPt.y - piv.y, clearPt.x - piv.x);
          const graze = angToB + Math.PI;
          const wallAng = Math.atan2(obs.y + obs.h * 0.5 - piv.y, obs.x + obs.w * 0.5 - piv.x);
          t.piePivot = piv;
          t.pieWallSide = Math.sign(angleDiff(wallAng, graze)) || 1;
          t.pieStartAng = graze + t.pieWallSide * 0.38;
          t.pieRadius = 68;
        }
      }
      if (t.piePivot) {
        const arcAng = t.pieStartAng - t.pieWallSide * (t.pieStep * 0.24);
        const backRay = raycastObstacles(t.piePivot.x + Math.cos(arcAng) * 14, t.piePivot.y + Math.sin(arcAng) * 14, t.piePivot.x + Math.cos(arcAng) * 95, t.piePivot.y + Math.sin(arcAng) * 95);
        const safeR = clamp(backRay.hit ? (14 + 81 * backRay.t - 22) : 68, 34, 68);
        t.pieRadius = safeR;
        const px = clamp(t.piePivot.x + Math.cos(arcAng) * safeR, WALL + 20, W - WALL - 20);
        const py = clamp(t.piePivot.y + Math.sin(arcAng) * safeR, WALL + 20, H - WALL - 20);
        const edgeAng = Math.atan2(t.piePivot.y - py, t.piePivot.x - px) - t.pieWallSide * 0.08;
        const pieAimX = t.piePivot.x + Math.cos(edgeAng) * 95;
        const pieAimY = t.piePivot.y + Math.sin(edgeAng) * 95;

        const reachedSlice = moveAlongPath(e, px, py, e.cfg.speed * 0.76, dt, false);
        const ang = Math.atan2(pieAimY - e.y, pieAimX - e.x);
        e.aimAngle = lerpAngle(e.aimAngle, ang, Math.min(1, dt * aimRate));
        e.headAngle = lerpAngle(e.headAngle, e.aimAngle, Math.min(1, dt * headRate));
        e.aimDebug = { x: pieAimX, y: pieAimY, kind: 'PIE', label: '切角' };

        if (reachedSlice) {
          t.pieTimer -= dt;
          if (t.pieTimer <= 0) {
            t.pieStep++;
            t.pieTimer = 0.38;
            if (t.pieStep > 4) {
              t.piePivot = null; t.pieStep = 0;
              // NEVER mark clearPt empty unless we actually gained unobstructed visual LOS onto clearPt!
              // If the wall still hides clearPt, step around the corner directly until we truly see behind it!
              if (!rayHitsVision3D(e.x, e.y, getSoldierEyeH(e), clearPt.x, clearPt.y, PLAYER_CROUCH_TARGET_H)) {
                const nxt = markSpotCleared(e, clearPt.x, clearPt.y, true);
                t.leaseUntil = 0; t.pieDone = false;
                t.exitTarget = nxt || null;
                think(e, '切角扫清完毕确认无人', nxt ? `标记已空→续搜(${Math.round(nxt.x)},${Math.round(nxt.y)})` : '周边全清');
              } else {
                t.pieDone = true;
                think(e, '切角尚未看穿掩体背面', '继续绕角贴近直视确认');
              }
            }
          }
        }
        return;
      }
    }
    // Otherwise cautiously advance toward the uncertain cover shadow while sweeping
    if (moveAlongPath(e, clearPt.x, clearPt.y, e.cfg.speed * 0.84, dt, false)) {
      const nxt = markSpotCleared(e, clearPt.x, clearPt.y, true);
      t.leaseUntil = 0;
      t.exitTarget = nxt || null;
    }
    e.scanPhase += dt * 1.8;
    const ang = Math.atan2(clearPt.y - e.y, clearPt.x - e.x);
    e.headAngle = lerpAngle(e.headAngle, ang + Math.sin(e.scanPhase) * 0.5, Math.min(1, dt * headRate * 0.8));
    e.aimAngle = lerpAngle(e.aimAngle, e.headAngle, Math.min(1, dt * aimRate * 0.8));
    e.aimDebug = { x: clearPt.x, y: clearPt.y, kind: 'SRCH', label: '清点' };
  }
}


function updateVisualElimination() {
  if (!squadCombat.active) return;
  if (squad.some((s) => s.alive && s.canSee)) return;
  for (const e of squad) {
    if (!e.alive || e.jamTimer > 0) continue;
    for (let i = 0; i < coverNodes.length; i++) {
      const n = coverNodes[i];
      if (Math.hypot(n.x - e.x, n.y - e.y) > PERIPH_RANGE) continue;
      if (Math.abs(angleDiff(Math.atan2(n.y - e.y, n.x - e.x), e.headAngle)) > (e.focusHalfRad ?? FOCUS_HALF_RAD) * 1.4) continue;
      if (!rayHitsVision3D(e.x, e.y, getSoldierEyeH(e), n.x, n.y, PLAYER_CROUCH_TARGET_H)) spotClearedAt[i] = simTime;
    }
  }
}

function updateSquadCombatTimeout() {
  if (!squadCombat.active) return;
  const anyBelief = squad.some((s) => s.alive && s.belief);
  const anySearching = squad.some((s) => s.alive && s.task.type === 'SEARCH_CLEAR');
  const timeoutLimit = anySearching ? 24.0 : 18.0;
  if (anyBelief && simTime - squadCombat.lastContactTime <= timeoutLimit) return;
  squadCombat.active = false;
  squadCombat.lastPos = null;
  worldModel.dirty = true;
  for (const s of squad) {
    if (!s.alive) continue;
    s.belief = null;
    s.dutyMemory = null;
    s.retreatPlan = null;
    s.utilitySnapshot = [];
    assignTask(s, 'PATROL');
    think(s, anyBelief ? `${Math.round(timeoutLimit)}s无接触信号` : '所有可疑区域已排空', '解除警报恢复巡逻');
  }
}


// =========================================================================
// SECTION: External Adapter API (3D Combat Bridge)
// =========================================================================
function toSafePx(x, z) {
  const p = toPx(x, z);
  if (isPointClearOfObstacles(p.x, p.y, 14)) return p;
  const c = nearestWalkableCell(clamp(Math.floor(p.x / NAV_CELL), 0, NAV_COLS - 1), clamp(Math.floor(p.y / NAV_CELL), 0, NAV_ROWS - 1));
  return { x: c.c * NAV_CELL + NAV_CELL * 0.5, y: c.r * NAV_CELL + NAV_CELL * 0.5 };
}

const spawnDefs = (opts.spawns || []).map((sp) => {
  const startPx = toSafePx(sp.x, sp.z);
  const wpPx = [startPx, ...(sp.waypoints || []).map(([wx, wz]) => toSafePx(wx, wz))];
  return { ...sp, wpPx };
});

function reset() {
  simTime = 0;
  lastCoordinatorTick = -99;
  lastWorldModelTick = -99;
  coordinatorDirty = true;
  coordinatorUrgent = false;
  lastCasualtyTime = -99;
  moveBlackboard.clear();
  tempGrid.fill(0.05);
  crouchTempGrid.fill(0.05);
  penumbraGrid.fill(0);
  crouchPenumbraGrid.fill(0);
  bulletHeatGrid.fill(0);
  cellBeliefBlockObs.fill(-1);
  cellSafetyGrid.fill(0);
  cellStandSafety.fill(0);
  cellCrouchSafety.fill(0);
  cellCoverType.fill(0);
  cellSeesAnyTarget.fill(0);
  tempFieldThreat.valid = false;
  tempMapDirty = true;
  lastPatrolTempRender = -99;
  lastPatrolPlayerX = -999;
  lastPatrolPlayerY = -999;
  worldModel = {
    dirty: true, belief: null, frontiers: [], unseenCells: [], thermalPeekSlots: [],
    clearedSpots: [], stalemateSec: 0,
    containmentRatio: 0, leakCount: 0, activeEngagers: [], engagerAngles: [], echelonPairs: [],
    enemyPinned: 0, advantageScore: 0, combatReadyPower: 0, playerThreat: 1.8
  };
  bullets = []; smokes = []; flashes = []; signals = []; commLinks = [];
  squadCombat = { active: false, lastContactTime: -99, lastPos: null };
  spotClearedAt.fill(-99);

  const pStart = toPx(0, 6);
  player = {
    x: pStart.x, y: pStart.y, r: 11.5, vx: 0, vy: 0,
    hp: 100, maxHp: 100, aimAngle: -Math.PI / 2,
    stance: 'stand', crouch: 0, eyeY: PLAYER_STAND_EYE_H,
    fireCd: 0, lastFireTime: -99, smokeCd: 0, flashCd: 0, hitFlash: 0, respawnTimer: 0
  };

  squad = spawnDefs.map((sp, i) => {
    const e = makeSoldier(sp.id, sp.role, sp.wpPx, sp.flankSign, sp.team);
    e.index = i;
    e.disabled = false;
    e.weaponLost = false;
    return e;
  });
  for (const s of squad) think(s, '开局待命', '沿巡逻点扫视警戒');
}

function updateSmokesAndFlashes(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    smokes[i].life += dt;
    if (smokes[i].life >= smokes[i].maxLife) { smokes.splice(i, 1); worldModel.dirty = true; }
  }
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    if (!f.detonated) {
      f.t += dt;
      const p = Math.min(1, f.t / f.dur);
      f.x = f.sx + (f.tx - f.sx) * p;
      f.y = f.sy + (f.ty - f.sy) * p;
      if (p >= 1) {
        f.detonated = true;
        worldModel.dirty = true;
        for (const e of squad) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - f.tx, e.y - f.ty) <= f.r && !raycastObstacles3D(e.x, e.y, getSoldierEyeH(e), f.tx, f.ty, 1.0).hit) {
            e.jamTimer = 3.2; e.reactionTimer = 0;
            say(e, '致盲断联', 1.8);
            think(e, '被闪光干扰弹命中', '致盲3.2s且通信中断');
          }
        }
      }
    } else {
      f.flashLife += dt;
      if (f.flashLife >= 0.45) flashes.splice(i, 1);
    }
  }
}

function addSmoke(x, y, r = 62, maxLife = 8.5) {
  smokes.push({
    x: clamp(x, WALL + 24, W - WALL - 24),
    y: clamp(y, WALL + 24, H - WALL - 24),
    r, life: 0, maxLife
  });
  worldModel.dirty = true;
}

function addFlash(sx, sy, tx, ty, r = 125, dur = 0.42) {
  flashes.push({
    x: sx, y: sy, sx, sy,
    tx: clamp(tx, WALL + 20, W - WALL - 20),
    ty: clamp(ty, WALL + 20, H - WALL - 20),
    t: 0, dur, r, detonated: false, flashLife: 0
  });
}

function applySoldierDamage(e, damage, shotFromAng) {
  if (!e || !e.alive) return false;
  e.hp -= damage;
  notifySoldierHit(e, shotFromAng);
  if (e.hp <= 0) {
    notifySoldierKilled(e, shotFromAng);
    return true;
  }
  return false;
}

function setStrictComms(flag) {
  strictComms = !!flag;
}

function step(dt) {
  simTime += dt;
  decayBulletHeat(dt);
  updateSmokesAndFlashes(dt);
  updateSquadCombatTimeout();
  updateSignals(dt);
  updateWorldModel();
  updateTacticalCoordinator();
  updateMovementBlackboard(dt);
  for (const e of squad) {
    if (e.weaponLost && e.alive) {
      e.mag = 0;
      e.reloadTimer = Math.max(e.reloadTimer, 0.5);
    }
    updateSoldier(e, dt);
  }
  resolveSoldierCollisions();
  updateVisualElimination();
}

function setPlayer({ x, z, vx = 0, vz = 0, aimAngle = -Math.PI / 2, down = false, hp = 100, crouch = 0, eyeY = null }) {
  const p = toPx(x, z);
  player.x = clamp(p.x, WALL + 12, W - WALL - 12);
  player.y = clamp(p.y, WALL + 12, H - WALL - 12);
  player.vx = vx * S;
  player.vy = vz * S;
  player.aimAngle = aimAngle;
  player.hp = hp;
  player.crouch = clamp(crouch, 0, 1);
  player.stance = player.crouch > 0.5 ? 'crouch' : 'stand';
  player.eyeY = eyeY != null ? eyeY : (PLAYER_STAND_EYE_H + (PLAYER_CROUCH_EYE_H - PLAYER_STAND_EYE_H) * player.crouch);
  player.respawnTimer = down ? 1 : 0;
}

function playerShot(x1, z1, x2, z2) {
  const p1 = toPx(x1, z1);
  const p2 = toPx(x2, z2);
  player.lastFireTime = simTime;
  emitSignal('GUNSHOT', null, p1.x, p1.y, player.x, player.y, 'GUNSHOT');
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const steps = Math.max(1, Math.ceil(len / 11));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    depositBulletHeat(p1.x + (p2.x - p1.x) * t, p1.y + (p2.y - p1.y) * t, 0.22);
  }
  for (const e of squad) {
    if (!e.alive || e.jamTimer > 0) continue;
    if (distPointToSegment(e.x, e.y, p1.x, p1.y, p2.x, p2.y) < 46) {
      e.suppression = Math.min(1, e.suppression + 0.14);
      if (!e.canSee) {
        const backAng = Math.atan2(player.y - e.y, player.x - e.x) + (Math.random() - 0.5) * 0.25;
        const estD = 175 + (Math.random() - 0.5) * 65;
        e.belief = {
          x: clamp(e.x + Math.cos(backAng) * estD, WALL + 20, W - WALL - 20),
          y: clamp(e.y + Math.sin(backAng) * estD, WALL + 20, H - WALL - 20),
          time: simTime, source: 'HEARD', confidence: 0.65
        };
      }
    }
  }
}

function hit(i, fromX, fromZ) {
  const e = squad[i];
  if (!e || !e.alive) return;
  const f = toPx(fromX, fromZ);
  notifySoldierHit(e, Math.atan2(f.y - e.y, f.x - e.x));
}

function kill(i) {
  const e = squad[i];
  if (!e || !e.alive) return;
  notifySoldierKilled(e);
}

function respawn(i, x, z) {
  const e = squad[i];
  if (!e) return;
  const fresh = makeSoldier(e.id, e.role, e.spawnWaypoints, e.flankSign, e.team, e.armorProfile);
  fresh.index = i;
  fresh.thoughts = e.thoughts;
  Object.assign(e, fresh);
  const p = toPx(x, z);
  e.x = p.x;
  e.y = p.y;
  resolveCircleObstacles(e);
  e.disabled = false;
  e.weaponLost = false;
  worldModel.dirty = true;
  coordinatorDirty = true;
  think(e, '复活重返战场', '恢复巡逻');
}

function setDisabled(i, on, x, z) {
  const e = squad[i];
  if (!e || !e.alive) return;
  const p = toPx(x, z);
  e.x = p.x;
  e.y = p.y;
  resolveCircleObstacles(e);
  if (on) {
    if (!e.disabled) {
      e.disabled = true;
      think(e, '被击倒/击晕', '失能等待起身');
      worldModel.dirty = true;
    }
    e.jamTimer = Math.max(e.jamTimer, 0.5);
  } else if (e.disabled) {
    e.disabled = false;
    e.jamTimer = 0;
    e.path = [];
    e.pathGoal = null;
    worldModel.dirty = true;
    coordinatorDirty = true;
  }
}

function setHp(i, ratio) {
  const e = squad[i];
  if (!e || !e.alive) return;
  e.hp = e.maxHp * clamp(ratio, 0, 1);
}

function setWeaponLost(i, flag) {
  const e = squad[i];
  if (!e) return;
  e.weaponLost = !!flag;
}

function label(i) {
  const e = squad[i];
  if (!e || !e.alive) return '';
  if (e.weaponLost) return '失去武器';
  if (e.disabled) return '';
  const base = e.reloadTimer > 0 ? '换弹' : (TASK_LABELS[e.task.type] || e.task.type);
  return e.sayTimer > 0 && e.sayText ? `${base} · ${e.sayText}` : base;
}

reset();

return {
  reset, step, setPlayer, playerShot, hit, kill, respawn, setDisabled, setHp, setWeaponLost, label,
  setCombatConfig, setUnitArmor, combatCfg,
  addSmoke, addFlash, applySoldierDamage, setStrictComms,
  get squad() { return squad; },
  get player() { return player; },
  get worldModel() { return worldModel; },
  get signals() { return signals; },
  get commLinks() { return commLinks; },
  get smokes() { return smokes; },
  get flashes() { return flashes; },
  get simTime() { return simTime; },
  get squadCombat() { return squadCombat; },
  get tempMapDirty() { return tempMapDirty; },
  set tempMapDirty(v) { tempMapDirty = !!v; },
  tempGrid, crouchTempGrid, penumbraGrid, crouchPenumbraGrid, cellCoverType,
  navBlocked, NAV_CELL, NAV_COLS, NAV_ROWS,
  coverNodes, coverNodeSafety, coverNodeStandSafety, coverNodeCrouchSafety, getCoverNodeSafety,
  sampleTemp, sampleCrouchTemp, evaluateCoverSafety,
  evaluateCoverSafetyBBox, isBBoxHiddenFrom, refineBBoxTuckSpot,
  getSoldierCoverHalfWidthPx, getSoldierBodyHalfWidthPx, getSoldierHideStance,
  raycastObstacles, raycastObstacles3D, raycastCoverObstacles3D, resolveCircleObstacles,
  computeCombinedVisionFrontiers, computeTemperatureField, depositBulletHeat, emitSignal,
  getSoldierEyeH, getSoldierMuzzleH, getPlayerTargetH,
  obstacles, W, H, S, WALL, toPx, toWorld, stateColor, TASK_LABELS, tune,
  FOCUS_HALF_RAD, PERIPH_HALF_RAD, FOCUS_RANGE, PERIPH_RANGE, ROLES, HEIGHTS
};
}
