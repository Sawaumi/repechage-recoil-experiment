import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG, RECOIL_CURVE_MAX } from './config.js';
import { currentApproachFunc, getApproachParams, envelopeApproachY, sampleRecoilCurve } from './curves.js';
import { StackedTimedSpring, TimedSpring } from './springs.js';
import { initScene } from './scene.js';
import { initTargets } from './targets.js';
import { initArmorPanel } from './armorPanel.js';
import { initCombat } from './combat.js';
import { initRagdoll } from './ragdoll.js';
import { initDummyHud } from './dummyHud.js';
import { initDecals } from './decals.js';
import { preloadArmorDecals } from './armorTextures.js';
import { initViewmodel } from './viewmodel.js';
import { initEffects } from './effects.js';
import { initImpacts } from './impacts.js';
import { initTrails } from './trails.js';
import { initShells } from './shells.js';
import { initAudio } from './audio.js';
import { initFeedback } from './feedback.js';
import { initUi } from './ui.js';
import { initAim } from './aim.js';

const world = initScene();
const steel = initTargets(world);
const ragdoll = initRagdoll(world, steel);
const updateSigns = initArmorPanel(world, ragdoll);
const dummyHud = initDummyHud(ragdoll, world);
const decals = initDecals(ragdoll, world);
preloadArmorDecals();
const viewModel = initViewmodel(world);
const effects = initEffects(world, viewModel);
const impacts = initImpacts(world, effects);
const trails = initTrails(world, viewModel, impacts);
const shells = initShells(world, viewModel);
const { updateBarrelHeat, updateBolt } = viewModel.initHeat();
const springX = new StackedTimedSpring();
const springY = new StackedTimedSpring();
const springZ = new StackedTimedSpring();
const springRotX = new StackedTimedSpring();
const springRotY = new StackedTimedSpring();
const springRotZ = new StackedTimedSpring();
// 中心点偏移（准星跟随弹着点模式）：由 viewmodel 俯仰/滚转驱动的屏幕 NDC 偏移
const centerOffsetSpringX = new TimedSpring();
const centerOffsetSpringY = new TimedSpring();

const audio = initAudio(world, ragdoll);
const combat = initCombat(world, ragdoll, audio, impacts);

/* =====================================================================
   7. 状态
   ===================================================================== */
const keys = Object.create(null);
// ==== SECTION: Viewmodel 逼近/尾段状态与输入状态 ====
const velocity = new THREE.Vector2();   // x -> world x, y -> world z

let locked = false;
let firing = false;
let semiShotQueued = false;
let firePenaltyTimer = 0;   // 秒，开火移速惩罚剩余时间
let adsHeld = false;
let frameDX = 0;      // 本帧横向鼠标位移 (px, 右为正)
let frameDY = 0;      // 本帧纵向鼠标位移 (px, 上为正)

let adsT = 0;               // 0 = 腰射, 1 = 完全开镜
let fovPunch = 0;
let swayX = 0;
let swayY = 0;
let rotSwayX = 0;
let rotSwayY = 0;
let driftPitch = 0;   // 随机扰动累积（不回归，停火后回正）
let driftYaw = 0;
let driftRoll = 0;
let approachSignYaw = 1;   // 累计后座：最近一发的偏航方向
let approachSignRoll = 1;  // 累计后座：最近一发的滚转方向
let bobPhase = 0;
let sprintT = 0;           // 疾跑过渡权重 (0..1)
let sprintFireDelay = 0;   // 疾跑切开火/开镜起手延迟 (s)

let pendingPitch = 0;
let pendingYaw = 0;
let accumulatedPitch = 0;
let accumulatedYaw = 0;
let shotCount = 0;
let approachX = 0;             // 包络逼近的连发发数，停火后线性衰减
let approachDecayStartX = 0;   // 本次停火衰减的起始 x
let approachDecayElapsed = 0;  // 本次停火已衰减时间（秒）
let timeSinceLastShot = 999;
// 二段回正状态：快速段 + 缓慢段
let camTwoStageActive = false;
let camFastPitch = 0;
let camSlowPitch = 0;
let camFastYaw = 0;
let camSlowYaw = 0;
let camFastInitPitch = 0;
let camFastInitYaw = 0;
let camStageElapsed = 0;
let camSlowStarted = false;
let camSlowDelayTimer = -1;
// 枪模二段回正：每轴一个“包络尾段”状态。
// active = 已进入固定速度段；value = 当前尾段值；base = 上一轮尾段被新开火冻结的残值；
// peak = 本次连发该轴的包络峰值；sinceShot = 距最近一次 kick 的时间（秒）。
function makeViewmodelTail() {
  return { active: false, value: 0, base: 0, peak: 0, sinceShot: 0 };
}
const posTails = [makeViewmodelTail(), makeViewmodelTail(), makeViewmodelTail()];
const rotTails = [makeViewmodelTail(), makeViewmodelTail(), makeViewmodelTail()];
let fireTime = 0;          // 连续开火累计时间 (ms)，驱动后坐力曲线
let fireCooldown = 0;

const feedback = initFeedback();

/* =====================================================================
   8. 输入
   ===================================================================== */
const isCrouchHeld = () => !!(keys['ControlLeft'] || keys['KeyC']);
const isSprintHeld = () => !!(keys['ShiftLeft'] || keys['ShiftRight']);

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !e.target.closest('input,textarea,select,[contenteditable]')) {
    const next = combat.setMode(combat.mode === 'combat' ? 'dummy' : 'combat');
    feedback.showToast(next === 'dummy' ? '已切换至：假人模式（无掩体）' : '已切换至：实战模式（小队 AI）');
  }
  if (locked && e.code === 'KeyV' && !e.repeat) combat.toggle();
  if (locked && e.code === 'KeyM' && !e.repeat) combat.toggleMap();
  keys[e.code] = true;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'ControlLeft', 'ShiftLeft', 'ShiftRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  firing = false;
  semiShotQueued = false;
  adsHeld = false;
  sprintT = 0;
  sprintFireDelay = 0;
  frameDX = 0;
  frameDY = 0;
});

document.addEventListener('mousemove', (e) => {
  if (!locked) return;
  frameDX += e.movementX || 0;
  frameDY += -(e.movementY || 0);
});

document.addEventListener('mousedown', (e) => {
  if (!locked) return;
  if (e.button === 0) {
    firing = true;
    if (sprintT > 0.25) {
      sprintFireDelay = Math.max(sprintFireDelay, Math.max(0, CONFIG.move.sprintToFireDelayMs || 0) / 1000);
    }
    if (CONFIG.recoil.fireMode === 'semi') semiShotQueued = true;
  }
  if (e.button === 2) {
    if (CONFIG.aim.adsMode === 'toggle') adsHeld = !adsHeld;
    else adsHeld = true;
    if (adsHeld && sprintT > 0.25) {
      sprintFireDelay = Math.max(sprintFireDelay, Math.max(0, CONFIG.move.sprintToFireDelayMs || 0) / 1000);
    }
    e.preventDefault();
  }
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) firing = false;
  if (e.button === 2 && CONFIG.aim.adsMode === 'hold') adsHeld = false;
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------- Pointer Lock ---------------- */
function requestLock() {
  const el = world.renderer.domElement;
  if (document.pointerLockElement === el) return;
  audio.initAudio();
  try {
    const maybe = el.requestPointerLock({ unadjustedMovement: true });
    if (maybe && typeof maybe.catch === 'function') {
      maybe.catch(() => {
        try { el.requestPointerLock(); } catch (err) { /* ignore */ }
      });
    }
  } catch (err) {
    try { el.requestPointerLock(); } catch (e2) { /* ignore */ }
  }
}

world.renderer.domElement.addEventListener('click', () => {
  if (document.pointerLockElement !== world.renderer.domElement) requestLock();
});

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === world.renderer.domElement;
  feedback.hintEl.classList.toggle('hidden', locked);
  if (!locked) {
    firing = false;
    semiShotQueued = false;
    adsHeld = false;
    sprintT = 0;
    sprintFireDelay = 0;
    frameDX = 0;
    frameDY = 0;
    for (const k in keys) keys[k] = false;
  }
});

document.addEventListener('pointerlockerror', () => {
  feedback.showToast('Pointer Lock 被拒绝，请检查浏览器权限');
});

const modeToggleBtn = document.getElementById('mode-toggle');
if (modeToggleBtn) {
  modeToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const next = combat.setMode(combat.mode === 'combat' ? 'dummy' : 'combat');
    feedback.showToast(next === 'dummy' ? '已切换至：假人模式（无掩体）' : '已切换至：实战模式（小队 AI）');
  });
}

initUi({
  feedback, viewModel, steel, ragdoll, decals, combat,
  applyRecoilEnabled, applyViewmodelRecoilEnabled
});
const aimSystem = initAim({
  viewModel, world, trails, decals, impacts, audio, ragdoll, feedback, steel,
  centerOffsetSpringX, centerOffsetSpringY,
  aimState: {
    get adsT() { return adsT; },
    get approachX() { return approachX; }
  },
  punchFov(pulse) { fovPunch = Math.max(fovPunch, pulse); }
});

let lastApproachDebugText = '';
function updateApproachDebug() {
  const posOn = !!CONFIG.viewmodel.envelopeApproachPos;
  const rotOn = !!CONFIG.viewmodel.envelopeApproachRot;
  if (!posOn && !rotOn) {
    if (feedback.approachDebugEl.style.display !== 'none') feedback.approachDebugEl.style.display = 'none';
    lastApproachDebugText = '';
    return;
  }

  const x = Math.max(0, approachX);
  const lines = [`X  ${x.toFixed(2)}`];
  if (posOn) {
    const func = currentApproachFunc('pos');
    const p = getApproachParams('pos', func);
    const y = envelopeApproachY(p.a, p.b, p.c, x, func);
    lines.push(`Y 位移  ${y.toFixed(3)}`);
  }
  if (rotOn) {
    const func = currentApproachFunc('rot');
    const p = getApproachParams('rot', func);
    const y = envelopeApproachY(p.a, p.b, p.c, x, func);
    lines.push(`Y 旋转  ${y.toFixed(3)}`);
  }
  const text = lines.join('\n');
  if (text !== lastApproachDebugText) {
    feedback.approachDebugEl.textContent = text;
    lastApproachDebugText = text;
  }
  if (feedback.approachDebugEl.style.display !== 'block') feedback.approachDebugEl.style.display = 'block';
}

// ==== SECTION: 开火 fireShot / 后坐开关 / 枪模尾段 ====
function fireShot() {
  // 短停后重新开火：把上一轮相机后坐烘焙成新基准，清空旧二段回正状态。
  // 之后停火触发的二段回正只覆盖本次连发，不再和上一轮叠加。
  if (CONFIG.recoil.twoStageRecovery &&
      timeSinceLastShot * 1000 > CONFIG.recoil.recoveryDelay) {
    accumulatedPitch = 0;
    accumulatedYaw = 0;
    pendingPitch = 0;
    pendingYaw = 0;
    camTwoStageActive = false;
    camFastPitch = 0;
    camSlowPitch = 0;
    camFastYaw = 0;
    camSlowYaw = 0;
    camFastInitPitch = 0;
    camFastInitYaw = 0;
    camStageElapsed = 0;
    camSlowStarted = false;
    camSlowDelayTimer = -1;
  }
  const vmRecoilOn = CONFIG.viewmodel.recoilEnabled !== false;
  shotCount++;
  // 逼近 x 常态运行：不受枪模后坐 / 包络逼近开关影响，供后坐逼近与散布共用
  approachX += 1;
  approachDecayStartX = 0;
  approachDecayElapsed = 0;
  // 开火移速惩罚：每次开火只刷新持续时间，不叠加
  firePenaltyTimer = Math.max(0, CONFIG.move.firingMovePenaltyDuration || 0) / 1000;

  const mult = (shotCount === 1 ? CONFIG.recoil.firstShotMult : 1.0) *
    (isCrouchHeld() ? CONFIG.recoil.crouchMult : 1.0) *
    (adsHeld ? CONFIG.recoil.adsMult : 1.0);

  // 跟枪减抖：移动视角时同时压低垂直后坐力与水平散布；关闭时保持原始后坐力
  const smoothingActive = CONFIG.recoil.smoothingEnabled &&
    Math.abs(frameDX) > CONFIG.recoil.smoothingThreshold;
  const smoothMult = smoothingActive ? CONFIG.recoil.smoothingMult : 1.0;

  // 连续开火时间曲线：倍率标准值 1
  const curveVert = sampleRecoilCurve(CONFIG.recoil.vertCurve, fireTime);
  const curveHoriz = sampleRecoilCurve(CONFIG.recoil.horizCurve, fireTime);

  const shotPitch = (CONFIG.recoil.verticalKick +
    (Math.random() * 2 - 1) * CONFIG.recoil.verticalRandom) * mult * smoothMult * curveVert;
  const shotYaw = (CONFIG.recoil.horizontalFixed +
    (Math.random() * 2 - 1) * CONFIG.recoil.horizontalRange) * mult * smoothMult * curveHoriz;

  if (CONFIG.recoil.enabled) {
    pendingPitch += shotPitch;
    pendingYaw += shotYaw;
    fireTime = Math.min(RECOIL_CURVE_MAX, fireTime + CONFIG.recoil.curveStep);
  }

  timeSinceLastShot = 0;

  // 枪模后坐力全局倍率（0-2）
  const vmRecoil = Math.max(0, CONFIG.viewmodel.viewmodelRecoilMult ?? 1);

  // 随机扰动：每发累加，不随弹簧回归；停火后由 recenterDelay 触发回正
  if (vmRecoilOn) {
    driftPitch += (Math.random() * 2 - 1) * CONFIG.viewmodel.randomPitch * vmRecoil;
    driftYaw += (Math.random() * 2 - 1) * CONFIG.viewmodel.randomYaw * vmRecoil;
    driftRoll += (Math.random() * 2 - 1) * CONFIG.viewmodel.randomRoll * vmRecoil;
  }

  // 枪体位移：X/Y/Z 各自独立倍率，不受“其余倍率”影响
  const kickXMult = Math.max(0, CONFIG.viewmodel.viewmodelKickXMult ?? 1);
  const kickYMult = Math.max(0, CONFIG.viewmodel.viewmodelKickYMult ?? 1);
  const kickZMult = Math.max(0, CONFIG.viewmodel.viewmodelKickZMult ?? 1);
  const x = Math.max(1, approachX);
  const accumulateRecoil = !!CONFIG.viewmodel.accumulateRecoil;
  const posFunc = currentApproachFunc('pos');
  const rotFunc = currentApproachFunc('rot');
  const posApproachParams = getApproachParams('pos', posFunc);
  const rotApproachParams = getApproachParams('rot', rotFunc);
  const approachPosRaw = CONFIG.viewmodel.envelopeApproachPos
    ? envelopeApproachY(posApproachParams.a, posApproachParams.b, posApproachParams.c, x, posFunc)
    : 1;
  const approachRotRaw = CONFIG.viewmodel.envelopeApproachRot
    ? envelopeApproachY(rotApproachParams.a, rotApproachParams.b, rotApproachParams.c, x, rotFunc)
    : 1;
  // 累计后座模式：每发包络保持基础值，包络逼近只改变整体累计偏移（见 update）。
  const approachPos = accumulateRecoil ? 1 : approachPosRaw;
  const approachRot = accumulateRecoil ? 1 : approachRotRaw;
  const posAttack = CONFIG.viewmodel.kickTimePos;
  const posRelease = CONFIG.viewmodel.returnTimePos * approachPos;
  const rotAttack = CONFIG.viewmodel.kickTime;
  const rotRelease = CONFIG.viewmodel.returnTime * approachRot;
  const retargetPos = CONFIG.viewmodel.envelopeRetargetPos !== false;
  const retargetRot = CONFIG.viewmodel.envelopeRetargetRot !== false;
  // 位移随机量：每发在 (-r, r) 内均匀取值，直接并入本次 kick 金额。
  // 通过 StackedTimedSpring.kick 与现有包络叠加，不重置当前位移/包络，避免跳变。
  const kickRandomX = (Math.random() * 2 - 1) * Math.max(0, CONFIG.viewmodel.randomKickX || 0);
  const kickRandomY = (Math.random() * 2 - 1) * Math.max(0, CONFIG.viewmodel.randomKickY || 0);
  const kickRandomZ = (Math.random() * 2 - 1) * Math.max(0, CONFIG.viewmodel.randomKickZ || 0);
  const posAmounts = vmRecoilOn ? [
    CONFIG.viewmodel.kickX * kickXMult * approachPos + kickRandomX,
    CONFIG.viewmodel.kickY * kickYMult * approachPos + kickRandomY,
    CONFIG.viewmodel.kickZ * kickZMult * approachPos + kickRandomZ
  ] : [0, 0, 0];
  const yawSign = Math.random() < 0.5 ? -1 : 1;
  const rollSign = Math.random() < 0.5 ? -1 : 1;
  approachSignYaw = yawSign;
  approachSignRoll = rollSign;
  const rotAmounts = vmRecoilOn ? [
    CONFIG.viewmodel.kickPitch * vmRecoil * approachRot,
    yawSign * CONFIG.viewmodel.kickYaw * vmRecoil * approachRot,
    rollSign * CONFIG.viewmodel.kickRoll * vmRecoil * approachRot
  ] : [0, 0, 0];
  const rotDriftNow = [driftPitch, driftYaw, driftRoll];
  const useTwoStagePos = !!CONFIG.viewmodel.twoStageRecovery && CONFIG.viewmodel.twoStageRecoveryPos !== false;
  const useTwoStageRot = !!CONFIG.viewmodel.twoStageRecovery && CONFIG.viewmodel.twoStageRecoveryRot !== false;

  for (let i = 0; i < 3; i++) {
    const tail = posTails[i];
    if (tail.active) {
      tail.base = useTwoStagePos ? tail.value : 0;
      tail.active = false;
      tail.value = 0;
    }
    tail.sinceShot = 0;
    tail.peak = Math.abs(posAmounts[i]) > 1e-9
      ? Math.abs(posAmounts[i])
      : Math.abs(tail.base);
  }
  for (let i = 0; i < 3; i++) {
    const tail = rotTails[i];
    if (tail.active) {
      tail.base = useTwoStageRot ? tail.value : 0;
      tail.active = false;
      tail.value = 0;
    }
    tail.sinceShot = 0;
    tail.peak = Math.abs(rotAmounts[i]) > 1e-9
      ? Math.abs(rotAmounts[i])
      : Math.abs(tail.base) + Math.abs(rotDriftNow[i]);
  }

  springX.kick(posAmounts[0], posAttack, posRelease, retargetPos);
  springY.kick(posAmounts[1], posAttack, posRelease, retargetPos);
  springZ.kick(posAmounts[2], posAttack, posRelease, retargetPos);

  // 枪体旋转：俯仰 / 偏航 / 滚转，受“其余倍率”影响
  springRotX.kick(rotAmounts[0], rotAttack, rotRelease, retargetRot);
  springRotY.kick(rotAmounts[1], rotAttack, rotRelease, retargetRot);
  springRotZ.kick(rotAmounts[2], rotAttack, rotRelease, retargetRot);
  fovPunch = vmRecoilOn ? CONFIG.viewmodel.fovPunch : 0;

  // 中心点偏移：每次开火用本次 viewmodel 后坐峰值方向更新目标
  const offsetPitch = (springRotX.target + driftPitch) * CONFIG.aim.centerOffsetPitchRatio;
  const offsetRoll = (springRotZ.target + driftRoll) * CONFIG.aim.centerOffsetRollRatio;
  centerOffsetSpringY.kick(offsetPitch);
  centerOffsetSpringX.kick(offsetRoll);

  // 枪口火光、火星、抛壳、枪机往复与积热
  viewModel.startFlash(adsT);
  shells.pendingShells.push(0.012);
  effects.spawnMuzzleSparks();
  effects.spawnFireSmoke();

  combat.noise();
  audio.playShotSound();
  aimSystem.hitscan();
}

/* =====================================================================
   12. 主循环
   ===================================================================== */
const HALF_PI_LIMIT = Math.PI / 2 - 0.05;

function applyRecoilEnabled() {
  if (CONFIG.recoil.enabled) {
    shotCount = 0;
    fireTime = 0;
    return;
  }
  // 关闭视角后坐：立即移除当前相机后坐偏移，并清空所有回正状态
  world.pitchObject.rotation.x -= accumulatedPitch;
  world.yawObject.rotation.y -= accumulatedYaw;
  world.pitchObject.rotation.x = THREE.MathUtils.clamp(world.pitchObject.rotation.x, -HALF_PI_LIMIT, HALF_PI_LIMIT);
  accumulatedPitch = 0;
  accumulatedYaw = 0;
  pendingPitch = 0;
  pendingYaw = 0;
  shotCount = 0;
  fireTime = 0;
  camTwoStageActive = false;
  camFastPitch = 0;
  camSlowPitch = 0;
  camFastYaw = 0;
  camSlowYaw = 0;
  camFastInitPitch = 0;
  camFastInitYaw = 0;
  camStageElapsed = 0;
  camSlowStarted = false;
  camSlowDelayTimer = -1;
}

function applyViewmodelRecoilEnabled() {
  if (CONFIG.viewmodel.recoilEnabled) return;
  // 关闭枪模后坐：清空六个弹簧、drift、二段尾段与 FOV punch
  for (const spring of [springX, springY, springZ, springRotX, springRotY, springRotZ]) {
    spring.envelopes.length = 0;
    spring.value = 0;
    spring.velocity = 0;
    spring.target = 0;
  }
  driftPitch = 0;
  driftYaw = 0;
  driftRoll = 0;
  for (const tail of [...posTails, ...rotTails]) {
    tail.active = false;
    tail.value = 0;
    tail.base = 0;
    tail.peak = 0;
    tail.sinceShot = 0;
  }
  fovPunch = 0;
}

function updateViewmodelTails(dt) {
  const useTwoStagePos = !!CONFIG.viewmodel.twoStageRecovery && CONFIG.viewmodel.twoStageRecoveryPos !== false;
  const useTwoStageRot = !!CONFIG.viewmodel.twoStageRecovery && CONFIG.viewmodel.twoStageRecoveryRot !== false;
  const posSprings = [springX, springY, springZ];
  const rotSprings = [springRotX, springRotY, springRotZ];
  const rotDrifts = [driftPitch, driftYaw, driftRoll];
  const posAttack = Math.max(0.001, (CONFIG.viewmodel.kickTimePos ?? 30) / 1000);
  const rotAttack = Math.max(0.001, (CONFIG.viewmodel.kickTime ?? 30) / 1000);
  const posSpeed = Math.max(0.0001, CONFIG.viewmodel.vmPosTailSpeed ?? 0.5);
  const rotSpeed = Math.max(0.0001, CONFIG.viewmodel.vmRotTailSpeed ?? 1.0);

  for (let i = 0; i < 3; i++) {
    const tail = posTails[i];
    const spring = posSprings[i];
    if (tail.active) {
      const step = posSpeed * dt;
      if (Math.abs(tail.value) <= step) {
        tail.value = 0;
        tail.active = false;
      } else {
        tail.value -= Math.sign(tail.value) * step;
      }
      spring.envelopes.length = 0;
      spring.value = tail.value;
      tail.base = 0;
      continue;
    }

    tail.sinceShot += dt;
    if (useTwoStagePos && !firing && tail.peak > 1e-9 && tail.sinceShot >= posAttack) {
      const ratio = Math.abs(spring.value) / tail.peak;
      const mode = CONFIG.viewmodel.vmPosTailMode;
      let start = false;
      if (mode === 'fastTimer') {
        start = tail.sinceShot >= Math.max(0, CONFIG.viewmodel.vmPosTailTimer ?? 120) / 1000;
      } else if (mode === 'fastRatio') {
        start = ratio <= THREE.MathUtils.clamp(CONFIG.viewmodel.vmPosTailRatio ?? 0.7, 0, 1);
      } else {
        start = ratio <= 0.01;
      }
      if (start) {
        tail.value = tail.base + spring.value;
        tail.base = 0;
        spring.envelopes.length = 0;
        tail.active = Math.abs(tail.value) > 1e-9;
        if (!tail.active) tail.value = 0;
        spring.value = tail.value;
        continue;
      }
    }
    spring.value += tail.base;
  }

  for (let i = 0; i < 3; i++) {
    const tail = rotTails[i];
    const spring = rotSprings[i];
    if (tail.active) {
      const step = rotSpeed * dt;
      if (Math.abs(tail.value) <= step) {
        tail.value = 0;
        tail.active = false;
      } else {
        tail.value -= Math.sign(tail.value) * step;
      }
      spring.envelopes.length = 0;
      spring.value = tail.value;
      rotDrifts[i] = 0;
      tail.base = 0;
      continue;
    }

    tail.sinceShot += dt;
    if (useTwoStageRot && !firing && tail.peak > 1e-9 && tail.sinceShot >= rotAttack) {
      const ratio = Math.abs(spring.value) / tail.peak;
      const mode = CONFIG.viewmodel.vmRotTailMode;
      let start = false;
      if (mode === 'fastTimer') {
        start = tail.sinceShot >= Math.max(0, CONFIG.viewmodel.vmRotTailTimer ?? 120) / 1000;
      } else if (mode === 'fastRatio') {
        start = ratio <= THREE.MathUtils.clamp(CONFIG.viewmodel.vmRotTailRatio ?? 0.7, 0, 1);
      } else {
        start = ratio <= 0.01;
      }
      if (start) {
        tail.value = tail.base + spring.value + rotDrifts[i];
        tail.base = 0;
        spring.envelopes.length = 0;
        rotDrifts[i] = 0;
        tail.active = Math.abs(tail.value) > 1e-9;
        if (!tail.active) tail.value = 0;
        spring.value = tail.value;
        continue;
      }
    }
    spring.value += tail.base;
  }

  driftPitch = rotDrifts[0];
  driftYaw = rotDrifts[1];
  driftRoll = rotDrifts[2];
}

// ==== SECTION: 主循环 update(dt) ====
function update(dt) {
  steel.applyTargetDimensions();
  steel.updateMovingTargets(dt);
  steel.updateTargets(dt, audio.playTargetFallSound);
  if (combat.update(dt, locked) || combat.down) {
    velocity.set(0,0);
    firing = semiShotQueued = adsHeld = false;
    sprintT = 0;
    sprintFireDelay = 0;
    for (const k in keys) keys[k] = false;
    frameDX = frameDY = 0;
  }
  ragdoll.updateDummies(dt, feedback.showKillBanner, audio.playHitSound);
  feedback.updateHitmarker(dt);
  const crouching = isCrouchHeld();

  /* ---- 12.1 鼠标视角输入 ---- */
  const zoomScale = Math.tan(THREE.MathUtils.degToRad(world.camera.fov * 0.5)) /
    Math.tan(THREE.MathUtils.degToRad(CONFIG.aim.hipFov * 0.5));
  const sens = CONFIG.aim.hipSensitivity * zoomScale;

  const dYaw = -frameDX * sens;
  const dPitch = frameDY * sens;   // 向上为正

  if (dYaw !== 0) world.yawObject.rotation.y += dYaw;
  if (dPitch !== 0) world.pitchObject.rotation.x += dPitch;

  // 压枪抵消：鼠标反向移动时抵扣对应轴的后坐，不越过零位
  if (dPitch !== 0 && accumulatedPitch !== 0 && Math.sign(dPitch) !== Math.sign(accumulatedPitch)) {
    const prev = accumulatedPitch;
    const nextPitch = prev + dPitch;
    accumulatedPitch = Math.sign(nextPitch) === Math.sign(prev) ? nextPitch : 0;
    if (camTwoStageActive && prev !== 0) {
      const scale = accumulatedPitch / prev;
      camFastPitch *= scale;
      camSlowPitch *= scale;
      camFastInitPitch *= scale;
    }
  }
  if (dYaw !== 0 && accumulatedYaw !== 0 && Math.sign(dYaw) !== Math.sign(accumulatedYaw)) {
    const prev = accumulatedYaw;
    const nextYaw = prev + dYaw;
    accumulatedYaw = Math.sign(nextYaw) === Math.sign(prev) ? nextYaw : 0;
    if (camTwoStageActive && prev !== 0) {
      const scale = accumulatedYaw / prev;
      camFastYaw *= scale;
      camSlowYaw *= scale;
      camFastInitYaw *= scale;
    }
  }

  /* ---- 12.2 开火节奏 ---- */
  timeSinceLastShot += dt;
  if (fireCooldown > 0) fireCooldown = Math.max(0, fireCooldown - dt);
  if (sprintFireDelay > 0) sprintFireDelay = Math.max(0, sprintFireDelay - dt);
  const semiMode = CONFIG.recoil.fireMode === 'semi';
  if (!semiMode) semiShotQueued = false;
  const wantFire = semiMode ? semiShotQueued : firing;
  if (wantFire && fireCooldown <= 0 && sprintFireDelay <= 0) {
    fireShot();
    fireCooldown = 60 / CONFIG.recoil.rpm;
    if (semiMode) semiShotQueued = false;
  }
  if (!firing && fireTime > 0) {
    fireTime = Math.max(0, fireTime - CONFIG.recoil.curveDecay * dt);
  }

  // 包络逼近 x：常态运行，与逼近开关 / 枪模后坐开关解耦。
  // 默认按 envelopeApproachDecayTime 线性降到 0；开启二段时先快速段后慢速段。
  if (!firing && approachX > 0) {
    if (approachDecayStartX <= 0) {
      approachDecayStartX = approachX;
      approachDecayElapsed = 0;
    }
    if (CONFIG.viewmodel.approachTwoStage) {
      const fastRatio = THREE.MathUtils.clamp(CONFIG.viewmodel.approachFastRatio ?? 0.3, 0, 1);
      const fastThreshold = approachDecayStartX * fastRatio;
      const decaySec = Math.max(0.001, (CONFIG.viewmodel.envelopeApproachDecayTime ?? 400) / 1000);
      const baseSpeed = approachDecayStartX / decaySec;
      const fastSpeed = baseSpeed * Math.max(0.0001, CONFIG.viewmodel.approachFastSpeedMult ?? 3);
      const slowSpeed = baseSpeed * Math.max(0.0001, CONFIG.viewmodel.approachSlowSpeedMult ?? 0.5);
      const speed = approachX > fastThreshold ? fastSpeed : slowSpeed;
      approachX = Math.max(0, approachX - speed * dt);
    } else {
      const decaySec = Math.max(0.001, (CONFIG.viewmodel.envelopeApproachDecayTime ?? 400) / 1000);
      approachDecayElapsed += dt;
      const t = Math.min(1, approachDecayElapsed / decaySec);
      approachX = approachDecayStartX * (1 - t);
    }
    if (approachX <= 1e-9) {
      approachX = 0;
      approachDecayStartX = 0;
      approachDecayElapsed = 0;
    }
  } else if (firing) {
    approachDecayStartX = 0;
    approachDecayElapsed = 0;
  }
  updateApproachDebug();

  // 关闭旋转二段时，随机 drift 仍用单段指数回正。
  // 开启旋转二段时，drift 会并入旋转尾段总值，由 updateViewmodelTails 处理。
  const useTwoStageRot = !!CONFIG.viewmodel.twoStageRecovery && CONFIG.viewmodel.twoStageRecoveryRot !== false;
  if (!useTwoStageRot &&
      timeSinceLastShot * 1000 > CONFIG.viewmodel.recenterDelay) {
    const recenterRate = 7 / Math.max(0.02, CONFIG.viewmodel.returnTime / 1000);
    const recenterAlpha = 1 - Math.exp(-recenterRate * dt);
    driftPitch -= driftPitch * recenterAlpha;
    driftYaw -= driftYaw * recenterAlpha;
    driftRoll -= driftRoll * recenterAlpha;
    if (Math.abs(driftPitch) < 1e-5) driftPitch = 0;
    if (Math.abs(driftYaw) < 1e-5) driftYaw = 0;
    if (Math.abs(driftRoll) < 1e-5) driftRoll = 0;
  }

  /* ---- 12.3 后坐力注入 ---- */
  if (CONFIG.recoil.enabled) {
    const injectAlpha = 1 - Math.exp(-CONFIG.recoil.kickSnappiness * dt);
    if (Math.abs(pendingPitch) > 1e-5 || Math.abs(pendingYaw) > 1e-5) {
      const stepP = pendingPitch * injectAlpha;
      const stepY = pendingYaw * injectAlpha;
      world.pitchObject.rotation.x += stepP;
      world.yawObject.rotation.y += stepY;
      accumulatedPitch += stepP;
      accumulatedYaw += stepY;
      if (camTwoStageActive) {
        const ratio = THREE.MathUtils.clamp(CONFIG.recoil.recoveryFastRatio, 0, 1);
        camFastPitch += stepP * ratio;
        camSlowPitch += stepP * (1 - ratio);
        camFastYaw += stepY * ratio;
        camSlowYaw += stepY * (1 - ratio);
        camFastInitPitch += stepP * ratio;
        camFastInitYaw += stepY * ratio;
      }
      pendingPitch -= stepP;
      pendingYaw -= stepY;
    }
  }

  /* ---- 12.4 自动回正（垂直 + 水平） ---- */
  if (CONFIG.recoil.enabled && timeSinceLastShot * 1000 > CONFIG.recoil.recoveryDelay) {
    shotCount = 0;
    if (CONFIG.recoil.twoStageRecovery && firing) {
      camTwoStageActive = false;
    } else if (CONFIG.recoil.twoStageRecovery) {
      if (!camTwoStageActive) {
        camTwoStageActive = true;
        const ratio = THREE.MathUtils.clamp(CONFIG.recoil.recoveryFastRatio, 0, 1);
        camFastPitch = accumulatedPitch * ratio;
        camSlowPitch = accumulatedPitch * (1 - ratio);
        camFastYaw = accumulatedYaw * ratio;
        camSlowYaw = accumulatedYaw * (1 - ratio);
        camFastInitPitch = camFastPitch;
        camFastInitYaw = camFastYaw;
        camStageElapsed = 0;
        camSlowStarted = false;
        camSlowDelayTimer = -1;
      }

      // 快速段：从默认回正延迟开始，立即指数衰减
      const kf = Math.exp(-Math.max(0, CONFIG.recoil.recoveryFastSpeed) * dt);
      camFastPitch *= kf;
      camFastYaw *= kf;

      // 快速段整体完成度（取各轴中最低者，确保所有轴都达到条件）
      let progress = 1;
      if (Math.abs(camFastInitPitch) > 1e-9) {
        progress = Math.min(progress, 1 - Math.abs(camFastPitch / camFastInitPitch));
      }
      if (Math.abs(camFastInitYaw) > 1e-9) {
        progress = Math.min(progress, 1 - Math.abs(camFastYaw / camFastInitYaw));
      }
      progress = THREE.MathUtils.clamp(progress, 0, 1);

      // 慢速段起点：快速段结束 / 快速段计时 / 快速段完成比例，再叠加慢速段独立延迟
      camStageElapsed += dt;
      if (!camSlowStarted) {
        let startCond = false;
        if (CONFIG.recoil.slowStartMode === 'fastTimer') {
          startCond = camStageElapsed >= Math.max(0, CONFIG.recoil.slowStartTimer) / 1000;
        } else if (CONFIG.recoil.slowStartMode === 'fastRatio') {
          startCond = progress >= THREE.MathUtils.clamp(CONFIG.recoil.slowStartRatio, 0, 1);
        } else {
          // fastEnd：快速段剩余 <= 1%
          startCond = progress >= 0.99;
        }
        if (startCond) {
          if (camSlowDelayTimer < 0) {
            camSlowDelayTimer = Math.max(0, CONFIG.recoil.slowDelay) / 1000;
          }
          camSlowDelayTimer -= dt;
          if (camSlowDelayTimer <= 0) camSlowStarted = true;
        } else {
          camSlowDelayTimer = -1;
        }
      }

      // 缓慢段：未到起点前保持不动，到点后指数衰减
      if (camSlowStarted) {
        const ks = Math.exp(-Math.max(0, CONFIG.recoil.recoverySlowSpeed) * dt);
        camSlowPitch *= ks;
        camSlowYaw *= ks;
      }

      const newPitch = camFastPitch + camSlowPitch;
      const newYaw = camFastYaw + camSlowYaw;
      const stepP = accumulatedPitch - newPitch;
      const stepY = accumulatedYaw - newYaw;
      world.pitchObject.rotation.x -= stepP;
      world.yawObject.rotation.y -= stepY;
      accumulatedPitch = newPitch;
      accumulatedYaw = newYaw;
      if (Math.abs(accumulatedPitch) < 1e-6) accumulatedPitch = 0;
      if (Math.abs(accumulatedYaw) < 1e-6) accumulatedYaw = 0;
    } else {
      camTwoStageActive = false;
      const recoverAlpha = 1 - Math.exp(-CONFIG.recoil.recoverySpeed * dt);
      if (Math.abs(accumulatedPitch) > 1e-5) {
        const recoverStep = accumulatedPitch * recoverAlpha;
        world.pitchObject.rotation.x -= recoverStep;
        accumulatedPitch -= recoverStep;
        if (Math.abs(accumulatedPitch) < 1e-6) accumulatedPitch = 0;
      }
      if (Math.abs(accumulatedYaw) > 1e-5) {
        const recoverStepY = accumulatedYaw * recoverAlpha;
        world.yawObject.rotation.y -= recoverStepY;
        accumulatedYaw -= recoverStepY;
        if (Math.abs(accumulatedYaw) < 1e-6) accumulatedYaw = 0;
      }
    }
  } else {
    camTwoStageActive = false;
  }

  world.pitchObject.rotation.x = THREE.MathUtils.clamp(world.pitchObject.rotation.x, -HALF_PI_LIMIT, HALF_PI_LIMIT);

  /* ---- 12.5 移动（Source 风格 + 疾跑/蹲起加速度过渡） ---- */
  firePenaltyTimer = Math.max(0, firePenaltyTimer - dt);
  const fwdInput = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  const sideInput = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  const wantsSprint = isSprintHeld() && fwdInput > 0 && !crouching && !adsHeld && !firing && firePenaltyTimer <= 0;
  const standSpan = Math.max(0.05, CONFIG.move.standHeight - CONFIG.move.crouchHeight);
  const standBlend = THREE.MathUtils.clamp((world.yawObject.position.y - CONFIG.move.crouchHeight) / standSpan, 0, 1);
  const standUpAccelScale = (!crouching && standBlend < 0.98)
    ? THREE.MathUtils.lerp(Math.max(0.1, CONFIG.move.standUpAccelMult ?? 0.65), 1, standBlend)
    : 1;
  const firePenalty = Math.min(100, Math.max(0, CONFIG.move.firingMovePenalty || 0)) / 100;
  const baseMaxSpeed = crouching
    ? CONFIG.move.crouchSpeed
    : (wantsSprint ? (CONFIG.move.sprintSpeed ?? 9.2) : THREE.MathUtils.lerp(CONFIG.move.crouchSpeed, CONFIG.move.walkSpeed, standBlend));
  const maxSpeed = baseMaxSpeed *
    (adsHeld ? CONFIG.move.adsSpeedMult : 1.0) *
    (firePenaltyTimer > 0 ? 1 - firePenalty : 1.0);

  let speed = velocity.length();
  if (speed > 0.001) {
    const drop = speed * CONFIG.move.friction * dt;
    const newSpeed = Math.max(0, speed - drop);
    velocity.multiplyScalar(newSpeed / speed);
  } else {
    velocity.set(0, 0);
  }

  if (fwdInput !== 0 || sideInput !== 0) {
    const yaw = world.yawObject.rotation.y;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // forward = (-sin, -cos) ; right = (cos, -sin)
    let wx = fwdInput * -sin + sideInput * cos;
    let wz = fwdInput * -cos + sideInput * -sin;
    const len = Math.hypot(wx, wz);
    if (len > 1e-6) {
      wx /= len;
      wz /= len;
      const useSprintAccel = wantsSprint && speed >= CONFIG.move.walkSpeed * 0.92;
      const accelRate = useSprintAccel
        ? Math.max(1, CONFIG.move.sprintAccel ?? 22)
        : CONFIG.move.accel * standUpAccelScale;
      velocity.x += wx * accelRate * dt;
      velocity.y += wz * accelRate * dt;
    }
  }

  speed = velocity.length();
  if (speed > maxSpeed) {
    // 从疾跑退出时平滑减速到步行上限，避免瞬间截断。
    if (!wantsSprint && speed > CONFIG.move.walkSpeed * 1.02) {
      const targetSpd = THREE.MathUtils.lerp(speed, maxSpeed, 1 - Math.exp(-10 * dt));
      velocity.multiplyScalar(targetSpd / speed);
    } else {
      velocity.multiplyScalar(maxSpeed / speed);
    }
  }

  world.yawObject.position.x += velocity.x * dt;
  world.yawObject.position.z += velocity.y * dt;
  combat.constrainPlayer();

  /* ---- 12.6 下蹲/起身高度（独立速率） ---- */
  const targetHeight = crouching ? CONFIG.move.crouchHeight : CONFIG.move.standHeight;
  const crouchRate = crouching
    ? (CONFIG.move.crouchDownSpeed ?? CONFIG.move.crouchLerpSpeed)
    : (CONFIG.move.crouchUpSpeed ?? CONFIG.move.crouchLerpSpeed);
  const crouchAlpha = 1 - Math.exp(-Math.max(1, crouchRate) * dt);
  world.yawObject.position.y += (targetHeight - world.yawObject.position.y) * crouchAlpha;

  /* ---- 12.7 平移微倾（A = +1, D = -1） ---- */
  const strafeInput = (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0);
  const tiltTarget = strafeInput * CONFIG.move.strafeTiltMax;
  const tiltAlpha = 1 - Math.exp(-CONFIG.move.strafeTiltSpeed * dt);
  world.camera.rotation.z += (tiltTarget - world.camera.rotation.z) * tiltAlpha;

  /* ---- 12.8 开镜过渡 / FOV ---- */
  // 二段开镜：快速段推进到 adsSegmentPos，随后以较慢速度对准；
  // 收镜对称：快速收回 70%，最后 30% 慢速回到腰射位置。
  // 以 adsLerpSpeed 为基准换算成进度速度（等效时间常数 T = 3 / adsLerpSpeed）。
  const adsTarget = adsHeld ? 1 : 0;
  const adsRaising = adsTarget > adsT;
  const adsSegPos = THREE.MathUtils.clamp(CONFIG.aim.adsSegmentPos ?? 0.7, 0.001, 0.999);
  const adsInFast = adsRaising ? adsT < adsSegPos : adsT > 1 - adsSegPos;
  const adsDirMult = adsRaising
    ? (CONFIG.aim.adsRaiseSpeedMult ?? 1)
    : (CONFIG.aim.adsLowerSpeedMult ?? 1);
  const adsSegMult = adsInFast
    ? (CONFIG.aim.adsFastSpeedMult ?? 1)
    : (CONFIG.aim.adsSlowSpeedMult ?? 1);
  const adsRate = (CONFIG.aim.adsLerpSpeed / 3) * Math.max(0, adsDirMult) * Math.max(0, adsSegMult);
  const adsStep = adsRate * dt;
  if (adsRaising) {
    adsT = Math.min(adsTarget, adsT + adsStep);
  } else if (adsTarget < adsT) {
    adsT = Math.max(adsTarget, adsT - adsStep);
  }
  adsT = THREE.MathUtils.clamp(adsT, 0, 1);

  fovPunch *= Math.exp(-18 * dt);
  if (fovPunch < 0.0005) fovPunch = 0;

  const targetFov = THREE.MathUtils.lerp(CONFIG.aim.hipFov, CONFIG.aim.adsFov, adsT) + fovPunch;
  if (Math.abs(world.camera.fov - targetFov) > 1e-4) {
    world.camera.fov = targetFov;
    world.camera.updateProjectionMatrix();
  }
  world.updateViewmodelCamera();
  audio.updateAudioListener();
  viewModel.syncSightHeight();

  /* ---- 12.9 枪模弹簧 / 甩枪 / 步频 ---- */
  springX.update(dt, CONFIG.viewmodel.kickTimePos, CONFIG.viewmodel.returnTimePos);
  springY.update(dt, CONFIG.viewmodel.kickTimePos, CONFIG.viewmodel.returnTimePos);
  springZ.update(dt, CONFIG.viewmodel.kickTimePos, CONFIG.viewmodel.returnTimePos);
  springRotX.update(dt);
  springRotY.update(dt);
  springRotZ.update(dt);
  updateViewmodelTails(dt);
  centerOffsetSpringX.update(dt, CONFIG.aim.centerOffsetRollAttackTime, CONFIG.aim.centerOffsetReturnTime);
  centerOffsetSpringY.update(dt, CONFIG.aim.centerOffsetPitchAttackTime, CONFIG.aim.centerOffsetReturnTime);

  const swayScale = 1 - 0.75 * adsT; // ADS 时衰减至 0.25x
  const swayTargetX = THREE.MathUtils.clamp(
    -frameDX * CONFIG.viewmodel.swayAmount,
    -CONFIG.viewmodel.swayMax, CONFIG.viewmodel.swayMax
  ) * swayScale;
  const swayTargetY = THREE.MathUtils.clamp(
    -frameDY * CONFIG.viewmodel.swayAmount,
    -CONFIG.viewmodel.swayMax, CONFIG.viewmodel.swayMax
  ) * swayScale;
  const swayAlpha = 1 - Math.exp(-14 * dt);
  swayX += (swayTargetX - swayX) * swayAlpha;
  swayY += (swayTargetY - swayY) * swayAlpha;

  // 甩枪旋转扰动：枪模与机瞄一起偏转，枪体偏移时瞄准线在画面内滑动
  const rotSwayScale = 1 - 0.65 * adsT; // ADS 时衰减至 0.35x
  const rotSwayMax = CONFIG.viewmodel.swayRotAmount * 8;
  const rotSwayTargetX = THREE.MathUtils.clamp(
    -frameDY * CONFIG.viewmodel.swayRotAmount, -rotSwayMax, rotSwayMax
  ) * rotSwayScale;
  const rotSwayTargetY = THREE.MathUtils.clamp(
    -frameDX * CONFIG.viewmodel.swayRotAmount, -rotSwayMax, rotSwayMax
  ) * rotSwayScale;
  rotSwayX += (rotSwayTargetX - rotSwayX) * swayAlpha;
  rotSwayY += (rotSwayTargetY - rotSwayY) * swayAlpha;
  world.viewmodelRoot.rotation.set(rotSwayX, rotSwayY, 0);

  const hSpeed = velocity.length();
  const sprintTarget = (wantsSprint && hSpeed > CONFIG.move.walkSpeed * 0.65) ? 1 : 0;
  const sprintRate = Math.max(1, CONFIG.move.sprintTransitionSpeed ?? 8.5);
  sprintT += (sprintTarget - sprintT) * (1 - Math.exp(-sprintRate * dt));
  if (Math.abs(sprintT - sprintTarget) < 0.004) sprintT = sprintTarget;
  const moveRatio = Math.min(hSpeed / Math.max(0.001, CONFIG.move.walkSpeed), 1.6);
  const bobLength = Math.max(0.05, CONFIG.viewmodel.bobLength || 1);
  const bobFreqMult = THREE.MathUtils.lerp(1, Math.max(0.5, CONFIG.move.sprintBobFreqMult ?? 1.45), sprintT);
  const bobAmpMult = THREE.MathUtils.lerp(1, Math.max(0.5, CONFIG.move.sprintBobAmpMult ?? 2.2), sprintT);
  if (moveRatio > 0.04) {
    bobPhase += dt * CONFIG.viewmodel.bobFreq * bobFreqMult * (0.55 + 0.45 * moveRatio) / bobLength;
  }
  const bobScale = CONFIG.viewmodel.bobAmp * bobAmpMult * moveRatio * (1 - 0.85 * adsT);
  const bobX = Math.cos(bobPhase) * bobScale;
  const bobY = Math.abs(Math.sin(bobPhase)) * bobScale;

  const vmPosX = CONFIG.viewmodel.viewmodelPosX || 0;
  const vmPosY = CONFIG.viewmodel.viewmodelPosY || 0;
  const vmPosZ = CONFIG.viewmodel.viewmodelPosZ || 0;
  const vmAdsPosX = CONFIG.viewmodel.viewmodelAdsPosX || 0;
  const vmAdsPosY = CONFIG.viewmodel.viewmodelAdsPosY || 0;
  const vmAdsPosZ = CONFIG.viewmodel.viewmodelAdsPosZ || 0;
  const vmPosScale = 1 - adsT; // 腰射偏移在开镜时归零
  const baseX = THREE.MathUtils.lerp(viewModel.hipPos.x, viewModel.adsPos.x, adsT) + vmPosX * vmPosScale + vmAdsPosX * adsT;
  const baseY = THREE.MathUtils.lerp(viewModel.hipPos.y, viewModel.adsPos.y, adsT) + vmPosY * vmPosScale + vmAdsPosY * adsT;
  const baseZ = THREE.MathUtils.lerp(viewModel.hipPos.z, viewModel.adsPos.z, adsT) + vmPosZ * vmPosScale + vmAdsPosZ * adsT;

  // 开镜时反解并补偿枪模扰动：net kick = spring * kickScale（仅留微小扰动）。
  // 三个旋转轴各自围绕自己的 Pivot 旋转：X 俯仰、Y 偏航、Z 滚转。
  const kickScale = THREE.MathUtils.lerp(1, CONFIG.viewmodel.adsKickScale, adsT);

  // 累计后座：包络本身保持基础值，包络逼近只把整体基准偏移到 y(x)-b。
  // 包络起点/终点因此在世界空间里落在当前累计位置上，而每发的起伏形状不变。
  let accPosX = 0;
  let accPosY = 0;
  let accPosZ = 0;
  let accRotX = 0;
  let accRotY = 0;
  let accRotZ = 0;
  if (CONFIG.viewmodel.accumulateRecoil && CONFIG.viewmodel.recoilEnabled !== false && approachX > 0) {
    const accX = Math.max(0, approachX);
    const posFunc = currentApproachFunc('pos');
    const rotFunc = currentApproachFunc('rot');
    const posParams = getApproachParams('pos', posFunc);
    const rotParams = getApproachParams('rot', rotFunc);
    const posMult = CONFIG.viewmodel.envelopeApproachPos
      ? Math.max(0, envelopeApproachY(posParams.a, posParams.b, posParams.c, accX, posFunc) - posParams.b)
      : 0;
    const rotMult = CONFIG.viewmodel.envelopeApproachRot
      ? Math.max(0, envelopeApproachY(rotParams.a, rotParams.b, rotParams.c, accX, rotFunc) - rotParams.b)
      : 0;
    const vmRecoilMult = Math.max(0, CONFIG.viewmodel.viewmodelRecoilMult ?? 1);
    const kickXMult = Math.max(0, CONFIG.viewmodel.viewmodelKickXMult ?? 1);
    const kickYMult = Math.max(0, CONFIG.viewmodel.viewmodelKickYMult ?? 1);
    const kickZMult = Math.max(0, CONFIG.viewmodel.viewmodelKickZMult ?? 1);
    accPosX = CONFIG.viewmodel.kickX * kickXMult * posMult * kickScale;
    accPosY = CONFIG.viewmodel.kickY * kickYMult * posMult * kickScale;
    accPosZ = CONFIG.viewmodel.kickZ * kickZMult * posMult * kickScale;
    accRotX = CONFIG.viewmodel.kickPitch * vmRecoilMult * rotMult * kickScale;
    accRotY = approachSignYaw * CONFIG.viewmodel.kickYaw * vmRecoilMult * rotMult * kickScale;
    accRotZ = approachSignRoll * CONFIG.viewmodel.kickRoll * vmRecoilMult * rotMult * kickScale;
  }

  const kickX = (springRotX.value + driftPitch) * kickScale + accRotX;
  const kickY = (springRotY.value + driftYaw) * kickScale + accRotY;
  const kickZ = (springRotZ.value + driftRoll) * kickScale + accRotZ;

  const sprintPose = sprintT * (1 - adsT);
  const sprintPosX = -0.055 * sprintPose;
  const sprintPosY = -0.048 * sprintPose;
  const sprintPosZ = 0.03 * sprintPose;
  const sprintRotX = -0.18 * sprintPose;
  const sprintRotY = 0.36 * sprintPose;
  const sprintRotZ = 0.22 * sprintPose + Math.cos(bobPhase) * 0.04 * sprintPose;

  viewModel.applyPose(
    baseX + swayX + bobX + springX.value * kickScale + accPosX + sprintPosX,
    baseY + swayY + bobY + springY.value * kickScale + accPosY + sprintPosY,
    baseZ + springZ.value * kickScale + accPosZ + sprintPosZ,
    kickX + sprintRotX, kickY + sprintRotY, kickZ + sprintRotZ, adsT
  );

  /* ---- 12.10 枪口火光、火星、抛壳、枪机、积热与烟雾 ---- */
  viewModel.updateFlash(dt);
  updateBolt(dt);
  updateBarrelHeat(dt);
  effects.updateSparks(dt);
  shells.updateShells(dt, velocity, audio.playShellDropSound);
  effects.updateSmoke(dt);
  impacts.updateImpactVfx(dt);
  decals.updateHoleGlows(dt);
  trails.updateTracers(dt);
  trails.updateBullets(dt);
  trails.updateBulletTrails(dt);

  /* ---- 12.11 靶标闪白恢复 ---- */
  feedback.updateTargetFlash();

  /* ---- 12.12 HUD ---- */
  const gap = 5 +
    Math.min(accumulatedPitch, 0.5) * 220 +
    Math.min(hSpeed, 12) * 0.9;
  feedback.crosshairEl.style.setProperty('--gap', gap.toFixed(1) + 'px');
  feedback.crosshairEl.style.opacity = String(1 - adsT);
  feedback.centerCrossEl.style.display = CONFIG.aim.showCenterCross ? 'block' : 'none';

  feedback.stanceEl.textContent = crouching ? 'CROUCH' : (sprintT > 0.35 ? 'SPRINT' : 'STAND');
  feedback.aimstateEl.textContent = adsHeld ? 'ADS' : 'HIP';

  /* ---- 12.13 清空本帧鼠标增量 ---- */
  frameDX = 0;
  frameDY = 0;

  /* ---- 12.14 全息准星跟随弹着点（仅开镜） ---- */
  aimSystem.updateHoloReticle();

  /* ---- 12.15 实际预测命中点 ---- */
  aimSystem.updateImpactMarker();
  dummyHud.updateDummyBars();
  updateSigns();
}

const bloomRT = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * world.renderer.getPixelRatio())),
  Math.max(1, Math.floor(window.innerHeight * world.renderer.getPixelRatio())),
  { type: THREE.HalfFloatType, stencilBuffer: true }
);
const tracerBloomRT = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * world.renderer.getPixelRatio())),
  Math.max(1, Math.floor(window.innerHeight * world.renderer.getPixelRatio())),
  { type: THREE.HalfFloatType }
);
const bloomComposer = new EffectComposer(world.renderer, tracerBloomRT);
bloomComposer.renderToScreen = false;
const tracerOnlyRenderPass = {
  enabled: true,
  needsSwap: true,
  clear: true,
  renderToScreen: false,
  setSize() {},
  render(rend, writeBuffer) {
    const bg = world.scene.background;
    const fog = world.scene.fog;
    world.scene.background = null;
    world.scene.fog = null;
    world.camera.layers.set(world.TRACER_LAYER);
    rend.setRenderTarget(writeBuffer);
    rend.setClearColor(0x000000, 1);
    rend.clear(true, true, false);
    rend.render(world.scene, world.camera);
    world.camera.layers.enable(0);
    world.camera.layers.enable(world.TRACER_LAYER);
    world.scene.background = bg;
    world.scene.fog = fog;
  }
};
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  CONFIG.impact.bloomStrength ?? 0.45,
  CONFIG.impact.bloomRadius ?? 0.55,
  CONFIG.impact.bloomThreshold ?? 0.95
);
bloomComposer.addPass(tracerOnlyRenderPass);
bloomComposer.addPass(bloomPass);

const composer = new EffectComposer(world.renderer, bloomRT);
const worldRenderPass = new RenderPass(world.scene, world.camera);
const bloomCompositeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const bloomCompositeMat = new THREE.ShaderMaterial({
  uniforms: { tBloom: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tBloom;
    varying vec2 vUv;
    void main() {
      gl_FragColor = texture2D(tBloom, vUv);
    }
  `,
  blending: THREE.AdditiveBlending,
  depthTest: false,
  depthWrite: false,
  transparent: true
});
const bloomCompositeScene = new THREE.Scene();
bloomCompositeScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bloomCompositeMat));
const tracerBloomCompositePass = {
  enabled: true,
  needsSwap: false,
  clear: false,
  renderToScreen: false,
  setSize() {},
  render(rend, _writeBuffer, readBuffer) {
    bloomCompositeMat.uniforms.tBloom.value = bloomComposer.readBuffer.texture;
    rend.setRenderTarget(this.renderToScreen ? null : readBuffer);
    rend.render(bloomCompositeScene, bloomCompositeCam);
  }
};
const viewmodelRenderPass = {
  enabled: true,
  needsSwap: false,
  clear: false,
  renderToScreen: false,
  setSize() {},
  render(rend, _writeBuffer, readBuffer) {
    const bg = world.scene.background;
    world.scene.background = null;
    rend.setRenderTarget(this.renderToScreen ? null : readBuffer);
    rend.clear(false, true, true);
    rend.render(world.scene, world.viewmodelCamera);
    world.scene.background = bg;
  }
};
const outputPass = new OutputPass();
composer.addPass(worldRenderPass);
composer.addPass(tracerBloomCompositePass);
composer.addPass(viewmodelRenderPass);
composer.addPass(outputPass);

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  update(dt);

  if (CONFIG.impact.bloomEnabled) {
    bloomPass.strength = CONFIG.impact.bloomStrength ?? 0.45;
    bloomPass.radius = CONFIG.impact.bloomRadius ?? 0.55;
    bloomPass.threshold = CONFIG.impact.bloomThreshold ?? 0.95;
    bloomComposer.render();
    composer.render();
    return;
  }

  // Pass 1：世界（layer 0 + 曳光）
  world.renderer.clear();
  world.renderer.render(world.scene, world.camera);

  // Pass 2：枪模（layer 1），独立 FOV；清深度/模板，不覆盖世界颜色
  const background = world.scene.background;
  world.scene.background = null;
  world.renderer.clear(false, true, true);
  world.renderer.render(world.scene, world.viewmodelCamera);
  world.scene.background = background;
}

window.addEventListener('resize', () => {
  world.camera.aspect = window.innerWidth / window.innerHeight;
  world.camera.updateProjectionMatrix();
  world.viewmodelCamera.aspect = world.camera.aspect;
  world.viewmodelCamera.updateProjectionMatrix();
  world.renderer.setSize(window.innerWidth, window.innerHeight);
  bloomComposer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

world.scene.updateMatrixWorld(true);
requestAnimationFrame(animate);
