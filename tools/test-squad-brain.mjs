import { performance } from 'node:perf_hooks';
import { blocks, bounds, clampPosition, SQUAD_ROSTER } from '../arena.js';
import { createSquadBrain } from '../squadBrain.js';

const ROSTER = SQUAD_ROSTER.map((r) => ({
  ...r,
  waypoints: [[r.x, r.z], ...r.way]
}));

let fireCount = 0;
const t0 = performance.now();
const brain = createSquadBrain({
  blocks,
  bounds,
  pxPerM: 24,
  spawns: ROSTER,
  onSoldierFire: () => { fireCount++; return true; }
});
const constructMs = performance.now() - t0;

// Player scripted route: (0,6) -> 5s (0,0) -> 10s (-6,-2) -> 20s (-6,-8) -> 30s (5,-3) -> 40s (5,-3)
const route = [
  { t: 0, x: 0, z: 6 },
  { t: 5, x: 0, z: 0 },
  { t: 10, x: -6, z: -2 },
  { t: 20, x: -6, z: -8 },
  { t: 30, x: 5, z: -3 },
  { t: 40, x: 5, z: -3 }
];

function sampleRoute(t) {
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1];
    if (t <= b.t) {
      const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
  }
  return { x: route[route.length - 1].x, z: route[route.length - 1].z };
}

const hitCounts = new Array(ROSTER.length).fill(0);
const respawnAt = new Array(ROSTER.length).fill(Infinity);
const taskTime = {};
const stanceTime = { stand: 0, crouch: 0 };
let insideBlockCount = 0;
const insideSamples = [];

const dtFrame = 1 / 60;
const totalFrames = 40 * 60;
let sumMs = 0;
let maxMs = 0;
let nextShot = 4.0;
let prevP = sampleRoute(0);

for (let f = 0; f < totalFrames; f++) {
  const simT = (f + 1) * dtFrame;
  const rawP = sampleRoute(simT);
  const p = clampPosition({ x: rawP.x, z: rawP.z }, 0.32);
  const vx = (p.x - prevP.x) / dtFrame;
  const vz = (p.z - prevP.z) / dtFrame;
  prevP = p;

  for (let i = 0; i < ROSTER.length; i++) {
    if (simT >= respawnAt[i]) {
      brain.respawn(i, ROSTER[i].x, ROSTER[i].z);
      hitCounts[i] = 0;
      respawnAt[i] = Infinity;
    }
  }

  brain.setPlayer({ x: p.x, z: p.z, vx, vz, aimAngle: -Math.PI / 2, down: false, hp: 100 });

  if (simT >= nextShot) {
    nextShot += 0.15;
    let nearest = null, bestD = Infinity;
    for (let i = 0; i < brain.squad.length; i++) {
      const e = brain.squad[i];
      if (!e.alive) continue;
      const w = brain.toWorld(e.x, e.y);
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < bestD) { bestD = d; nearest = { i, e, w }; }
    }
    if (nearest) {
      brain.playerShot(p.x, p.z, nearest.w.x, nearest.w.z);
      for (let i = 0; i < brain.squad.length; i++) {
        const e = brain.squad[i];
        if (!e.alive || !e.canSee) continue;
        if (Math.random() < 0.25) {
          hitCounts[i]++;
          brain.hit(i, p.x, p.z);
          if (hitCounts[i] >= 4) {
            brain.kill(i);
            respawnAt[i] = simT + 5;
          }
        }
      }
    }
  }

  const tf0 = performance.now();
  let rem = dtFrame;
  while (rem > 1e-6) {
    const sub = Math.min(0.02, rem);
    brain.step(sub);
    rem -= sub;
  }
  const fMs = performance.now() - tf0;
  sumMs += fMs;
  if (fMs > maxMs) maxMs = fMs;

  for (const e of brain.squad) {
    if (!e.alive) continue;
    const t = e.task.type;
    taskTime[t] = (taskTime[t] || 0) + dtFrame;
    stanceTime[e.stance] = (stanceTime[e.stance] || 0) + dtFrame;
    const w = brain.toWorld(e.x, e.y);
    for (const b of blocks) {
      if (Math.abs(w.x - b.x) < b.w / 2 && Math.abs(w.z - b.z) < b.d / 2) {
        insideBlockCount++;
        if (insideSamples.length < 5) {
          insideSamples.push(`${e.id}@t=${simT.toFixed(2)} (${w.x.toFixed(2)},${w.z.toFixed(2)}) in (${b.x},${b.z},${b.w}x${b.d})`);
        }
      }
    }
  }
}

const avgMs = sumMs / totalFrames;
const usedTasks = Object.keys(taskTime);

console.log(`constructMs: ${constructMs.toFixed(2)} ms`);
console.log(`frameAvgMs:  ${avgMs.toFixed(3)} ms`);
console.log(`frameMaxMs:  ${maxMs.toFixed(3)} ms`);
console.log(`fireCount:   ${fireCount}`);
console.log(`usedTasks:   ${usedTasks.length} (${usedTasks.join(', ')})`);
console.log('taskTime (s):');
for (const [k, v] of Object.entries(taskTime).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k.padEnd(18)} ${v.toFixed(2)}s`);
}
console.log(`insideBlockCount: ${insideBlockCount}`);
if (insideSamples.length) console.log('  samples:', insideSamples);
console.log(`stanceTime:  stand=${stanceTime.stand.toFixed(2)}s  crouch=${stanceTime.crouch.toFixed(2)}s`);

// Deterministic 2.5D high/low cover assertions
const pStandLowA = brain.toPx(0, 6);
const pStandLowB = brain.toPx(0, -10);
const losOverLow = !brain.raycastCoverObstacles3D(pStandLowA.x, pStandLowA.y, brain.HEIGHTS.PLAYER_STAND_EYE_H, pStandLowB.x, pStandLowB.y, brain.HEIGHTS.STAND_HEAD_H).hit;

const pHighA = brain.toPx(-4, -10);
const pHighB = brain.toPx(-4, -18);
const losThroughHigh = brain.raycastCoverObstacles3D(pHighA.x, pHighA.y, brain.HEIGHTS.PLAYER_STAND_EYE_H, pHighB.x, pHighB.y, brain.HEIGHTS.STAND_HEAD_H).hit;

const pThreatLow = brain.toPx(0, -2);
const pHugLow = brain.toPx(0, -8.3);
const pFarBehindLow = brain.toPx(0, -16);
const crouchHugSafe = brain.evaluateCoverSafety(pHugLow.x, pHugLow.y, pThreatLow.x, pThreatLow.y, [], 'crouch') >= 1;
const standHugExposed = brain.evaluateCoverSafety(pHugLow.x, pHugLow.y, pThreatLow.x, pThreatLow.y, [], 'stand') === 0;
const crouchFarExposed = brain.evaluateCoverSafety(pFarBehindLow.x, pFarBehindLow.y, pThreatLow.x, pThreatLow.y, [], 'crouch') === 0;

brain.computeTemperatureField(pThreatLow.x, pThreatLow.y, [], [], 0.9);
const tempBehindLowStand = brain.sampleTemp(pHugLow.x, pHugLow.y);
const tempBehindLowCrouch = brain.sampleCrouchTemp(pHugLow.x, pHugLow.y);
const tempBehindHighStand = brain.sampleTemp(pHighB.x, pHighB.y);
// Compare low cover vs high cover directly from pHighA
brain.computeTemperatureField(pHighA.x, pHighA.y, [], [], 0.9);
const tempHighShadow = brain.sampleTemp(pHighB.x, pHighB.y);
const lowHotterThanHighStand = tempBehindLowStand > tempHighShadow + 0.25;
const crouchCoolerThanStandBehindLow = tempBehindLowCrouch < tempBehindLowStand - 0.2;

console.log(`coverTemps: lowStand=${tempBehindLowStand.toFixed(2)} lowCrouch=${tempBehindLowCrouch.toFixed(2)} highStand=${tempHighShadow.toFixed(2)}`);

const checks = [
  ['usedTasks >= 3', usedTasks.length >= 3],
  ['fireCount > 0', fireCount > 0],
  ['insideBlockCount === 0', insideBlockCount === 0],
  ['constructMs < 600', constructMs < 600],
  ['avgMs <= 1.5', avgMs <= 1.5],
  ['maxMs <= 30', maxMs <= 30],
  ['losOverLow === true', losOverLow],
  ['losThroughHigh === true', losThroughHigh],
  ['crouchHugSafe === true', crouchHugSafe],
  ['standHugExposed === true', standHugExposed],
  ['crouchFarExposed === true', crouchFarExposed],
  ['lowHotterThanHighStand === true', lowHotterThanHighStand],
  ['crouchCoolerThanStandBehindLow === true', crouchCoolerThanStandBehindLow],
  ['bothStancesUsed', stanceTime.stand > 1 && stanceTime.crouch > 1]
];
let failed = false;
for (const [name, ok] of checks) {
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}`);
  if (!ok) failed = true;
}
if (failed) process.exit(1);
