import { GUI } from 'lil-gui';
import { activePreset, PRESET_LABELS, CONFIG, saveConfig, PRESETS, selectPreset, deepAssign,
  FACTORY_PRESETS, mergeSavedConfig, DEFAULT_PRESET, DEFAULT_CONFIG,
  RECOIL_CURVE_MAX, CURVE_V_MAX, CURVE_V_MIN } from './config.js';
import { syncApproachViews, APPROACH_FUNCS, approachViewPos, approachViewRot,
  writeApproachParams, currentApproachFunc, approachParamPrefix, sampleRecoilCurve } from './curves.js';

export function initUi({
  feedback, viewModel, steel, ragdoll, decals, combat,
  applyRecoilEnabled, applyViewmodelRecoilEnabled
}) {
  let curveCanvases = null;        // 曲线编辑器画布引用
  const importModalEl = document.getElementById('import-modal');
  const importTextEl = document.getElementById('im-text');
  /* =====================================================================
     9. 调参面板
     ===================================================================== */
  // ==== SECTION: 调参面板 lil-gui 构建 ====
  const gui = new GUI({ title: '手感调参面板 (ESC解锁调节)', width: 320 });
  gui.domElement.style.maxHeight = '100vh';
  gui.domElement.style.overflowY = 'auto';

  // 阻止按下/点击冒泡到画布或 document。
  // 注意：绝对不能拦截 mouseup —— lil-gui 靠 window 上的 mouseup 结束拖拽，
  // 一旦被 stopPropagation 截断，滑块就会一直黏在鼠标上。
  ['pointerdown', 'mousedown', 'click', 'contextmenu', 'wheel']
    .forEach((ev) => {
      gui.domElement.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    });

  function applyDeliveryMode() {
    document.body.classList.toggle('delivery-mode', !!CONFIG.ui?.deliveryMode);
    document.body.dataset.dummyHud = CONFIG.ui?.dummyHudStyle || 'minimal';
  }

  const deliveryCtrl = gui.add(CONFIG.ui, 'deliveryMode')
    .name('交付模式 (Delivery)')
    .onChange(applyDeliveryMode);
  const deliveryExitBtn = document.getElementById('delivery-exit');
  if (deliveryExitBtn) {
    deliveryExitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      CONFIG.ui.deliveryMode = false;
      deliveryCtrl.updateDisplay();
      applyDeliveryMode();
      saveConfig();
    });
  }
  applyDeliveryMode();

  const presetState = { preset: activePreset };
  gui.add(presetState, 'preset', PRESET_LABELS)
    .name('手感预设 (Preset)')
    .onChange(switchPreset);

  function applyPanelSide() {
    const side = CONFIG.ui?.panelSide === 'left' ? 'left' : 'right';
    if (side === 'left') {
      gui.domElement.style.right = 'auto';
      gui.domElement.style.left = '15px';
    } else {
      gui.domElement.style.left = 'auto';
      gui.domElement.style.right = '15px';
    }
  }

  function applyDebugCorner() {
    const corner = CONFIG.ui?.debugCorner || 'bottom-left';
    const s = feedback.approachDebugEl.style;
    s.left = 'auto';
    s.right = 'auto';
    s.top = 'auto';
    s.bottom = 'auto';
    if (corner === 'bottom-right') {
      s.right = '16px';
      s.bottom = '78px';
    } else if (corner === 'top-left') {
      s.left = '16px';
      s.top = '16px';
    } else if (corner === 'top-right') {
      s.right = '16px';
      s.top = '16px';
    } else {
      s.left = '16px';
      s.bottom = '78px';
    }
  }

  const fUi = gui.addFolder('UI (界面与调试)');
  if (combat) {
    const modeState = { rangeMode: combat.mode };
    const modeCtrl = fUi.add(modeState, 'rangeMode', { '实战模式 (combat)': 'combat', '假人模式 (dummy)': 'dummy' })
      .name('场景模式 (Mode)')
      .onChange((v) => {
        combat.setMode(v);
        feedback.showToast(v === 'dummy' ? '已切换至：假人模式（无掩体）' : '已切换至：实战模式（小队 AI）');
      });
    combat.onModeChange((m) => {
      if (modeState.rangeMode !== m) {
        modeState.rangeMode = m;
        modeCtrl.updateDisplay();
      }
    });
  }
  fUi.add(CONFIG.ui, 'dummyHudStyle', { '极简地面+居中 (minimal)': 'minimal', '头顶卡片 (card)': 'card', '旧版16格 (legacy)': 'legacy' })
    .name('假人 UI 风格').onChange(applyDeliveryMode);
  fUi.add(CONFIG.ui, 'panelSide', ['right', 'left']).name('面板位置 (Panel Side)').onChange(applyPanelSide);
  fUi.add(CONFIG.ui, 'debugCorner', ['bottom-left', 'bottom-right', 'top-left', 'top-right']).name('Debug 位置 (Debug Corner)').onChange(applyDebugCorner);
  applyPanelSide();
  applyDebugCorner();

  const fRecoil = gui.addFolder('Recoil (压枪博弈)');
  const recoilEnabledController = fRecoil.add(CONFIG.recoil, 'enabled').name('启用视角后坐');
  const rpmController = fRecoil.add(CONFIG.recoil, 'rpm', 0.1, 1200, 0.05).name('射速 (RPM)');
  fRecoil.add(CONFIG.recoil, 'fireMode', ['auto', 'semi']).name('开火模式 (auto / semi)');
  fRecoil.add(CONFIG.recoil, 'firstShotMult', 1.0, 3.0, 0.05).name('首发射击倍率');
  fRecoil.add(CONFIG.recoil, 'verticalKick', 0.005, 0.1, 0.0001).name('垂直后坐力');
  fRecoil.add(CONFIG.recoil, 'verticalRandom', 0.0, 0.02, 0.00005).name('垂直随机量');
  fRecoil.add(CONFIG.recoil, 'horizontalRange', 0.0, 0.04, 0.001).name('水平随机抖动');
  fRecoil.add(CONFIG.recoil, 'horizontalFixed', -0.02, 0.02, 0.001).name('固定水平后坐');
  fRecoil.add(CONFIG.recoil, 'kickSnappiness', 5.0, 60.0, 1.0).name('注入脆度');
  fRecoil.add(CONFIG.recoil, 'recoveryDelay', 0, 400, 10).name('回正延迟 (ms)');
  fRecoil.add(CONFIG.recoil, 'recoverySpeed', 1.0, 25.0, 0.5).name('回正速度');
  const fCamTwoStage = fRecoil.addFolder('视角二段回正');
  fCamTwoStage.add(CONFIG.recoil, 'twoStageRecovery').name('启用视角二段回正');
  fCamTwoStage.add(CONFIG.recoil, 'recoveryFastRatio', 0.0, 1.0, 0.001).name('快速段比例');
  fCamTwoStage.add(CONFIG.recoil, 'recoveryFastSpeed', 0.5, 80.0, 0.5).name('快速段速度');
  fCamTwoStage.add(CONFIG.recoil, 'recoverySlowSpeed', 0.2, 20.0, 0.1).name('缓慢段速度');
  fCamTwoStage.add(CONFIG.recoil, 'slowStartMode', ['fastEnd', 'fastTimer', 'fastRatio']).name('慢速段起点');
  fCamTwoStage.add(CONFIG.recoil, 'slowStartTimer', 0, 1000, 10).name('快速段计时 (ms)');
  fCamTwoStage.add(CONFIG.recoil, 'slowStartRatio', 0.0, 1.0, 0.001).name('快速段完成比例');
  fCamTwoStage.add(CONFIG.recoil, 'slowDelay', 0, 1000, 10).name('慢速段独立延迟 (ms)');
  fCamTwoStage.open();
  fRecoil.add(CONFIG.recoil, 'crouchMult', 0.3, 1.0, 0.02).name('下蹲减后坐倍率');
  fRecoil.add(CONFIG.recoil, 'adsMult', 0.3, 1.0, 0.02).name('开镜减后坐倍率');
  fRecoil.add(CONFIG.recoil, 'smoothingEnabled').name('启用跟枪减抖');
  fRecoil.add(CONFIG.recoil, 'smoothingThreshold', 0.0, 15.0, 0.5).name('跟枪减抖阈值');
  fRecoil.add(CONFIG.recoil, 'smoothingMult', 0.2, 1.0, 0.05).name('跟枪减抖倍率');
  fRecoil.add(CONFIG.recoil, 'curveStep', 0, 400, 10).name('开火时间增量 (ms)');
  fRecoil.add(CONFIG.recoil, 'curveDecay', 0, 5000, 50).name('开火时间衰减 (ms/s)');
  fRecoil.open();

  const fCurve = gui.addFolder('Curve (后坐力曲线)');
  fCurve.open();
  setupCurveEditor(fCurve);

  const fViewmodel = gui.addFolder('Viewmodel (枪模弹簧与反馈)');
  const vmRecoilEnabledController = fViewmodel.add(CONFIG.viewmodel, 'recoilEnabled').name('启用枪模后坐');
  fViewmodel.addColor(CONFIG.viewmodel, 'barrelHeatColorLow').name('枪管初热颜色 (暗红)');
  fViewmodel.addColor(CONFIG.viewmodel, 'barrelHeatColorMid').name('枪管中热颜色 (红)');
  fViewmodel.addColor(CONFIG.viewmodel, 'barrelHeatColorHigh').name('枪管高热颜色 (亮橙)');
  fViewmodel.add(CONFIG.viewmodel, 'barrelHeatIntensity', 0.0, 3.0, 0.05).name('枪管红热强度');
  fViewmodel.add(CONFIG.viewmodel, 'barrelHeatPerShot', 0.005, 0.2, 0.005).name('每发升温速率');
  fViewmodel.add(CONFIG.viewmodel, 'barrelHeatCoolRate', 0.1, 5.0, 0.05).name('枪管降温速率');
  fViewmodel.add(CONFIG.viewmodel, 'barrelHeatCenter', 0.0, 1.0, 0.01).name('枪管升温中心位置');
  fViewmodel.add(CONFIG.viewmodel, 'barrelHeatGrad', 0.0, 2.0, 0.05).name('枪管位置渐变硬度');
  const fBrakeHeat = fViewmodel.addFolder('枪口止退器发热');
  fBrakeHeat.addColor(CONFIG.viewmodel, 'brakeHeatColorLow').name('止退器初热颜色');
  fBrakeHeat.addColor(CONFIG.viewmodel, 'brakeHeatColorMid').name('止退器中热颜色');
  fBrakeHeat.addColor(CONFIG.viewmodel, 'brakeHeatColorHigh').name('止退器高热颜色');
  fBrakeHeat.add(CONFIG.viewmodel, 'brakeHeatIntensity', 0.0, 3.0, 0.05).name('止退器红热强度');
  fBrakeHeat.add(CONFIG.viewmodel, 'brakeHeatPerShot', 0.005, 0.2, 0.005).name('每发升温速率');
  fBrakeHeat.add(CONFIG.viewmodel, 'brakeHeatCoolRate', 0.1, 5.0, 0.05).name('止退器降温速率');
  fBrakeHeat.add(CONFIG.viewmodel, 'brakeHeatCenter', 0.0, 1.0, 0.01).name('止退器升温中心');
  fBrakeHeat.add(CONFIG.viewmodel, 'brakeHeatGrad', 0.0, 2.0, 0.05).name('止退器渐变硬度');
  fBrakeHeat.close();
  fViewmodel.add(CONFIG.viewmodel, 'accumulateRecoil').name('累计枪模后坐');
  const fVmPos = fViewmodel.addFolder('Viewmodel 位置 (腰射)');
  fVmPos.add(CONFIG.viewmodel, 'viewmodelPosX', -0.5, 0.5, 0.001).name('腰射位置 X (m)');
  fVmPos.add(CONFIG.viewmodel, 'viewmodelPosY', -0.5, 0.5, 0.001).name('腰射位置 Y (m)');
  fVmPos.add(CONFIG.viewmodel, 'viewmodelPosZ', -0.5, 0.5, 0.001).name('腰射位置 Z (m)');
  fVmPos.open();
  const fVmAdsPos = fViewmodel.addFolder('Viewmodel 位置 (开镜)');
  fVmAdsPos.add(CONFIG.viewmodel, 'viewmodelAdsPosX', -0.5, 0.5, 0.001).name('开镜位置 X (m)');
  fVmAdsPos.add(CONFIG.viewmodel, 'viewmodelAdsPosY', -0.5, 0.5, 0.001).name('开镜位置 Y (m)');
  fVmAdsPos.add(CONFIG.viewmodel, 'viewmodelAdsPosZ', -0.5, 0.5, 0.001).name('开镜位置 Z (m)');
  fVmAdsPos.open();
  const fVmVisRot = fViewmodel.addFolder('Viewmodel 视觉旋转 (仅视觉)');
  fVmVisRot.add(CONFIG.viewmodel, 'visualRotPitch', -45, 45, 0.1).name('俯仰 Pitch (°)');
  fVmVisRot.add(CONFIG.viewmodel, 'visualRotYaw', -45, 45, 0.1).name('偏航 Yaw (°)');
  fVmVisRot.add(CONFIG.viewmodel, 'visualRotRoll', -45, 45, 0.1).name('滚转 Roll (°)');
  fVmVisRot.add(CONFIG.viewmodel, 'visualRotAdsReset').name('开镜时归零');
  fVmVisRot.open();
  const fVmHands = fViewmodel.addFolder('第一人称双手与手臂');
  fVmHands.add(CONFIG.viewmodel, 'showHands').name('显示第一人称双手');
  fVmHands.add(CONFIG.viewmodel, 'handScale', 0.5, 2.0, 0.05).name('手掌大小倍率');
  fVmHands.add(CONFIG.viewmodel, 'armScale', 0.5, 2.0, 0.05).name('手臂粗细倍率');
  fVmHands.add(CONFIG.viewmodel, 'leftArmOriginX', -0.8, 0.2, 0.01).name('左臂起点 X (m)');
  fVmHands.add(CONFIG.viewmodel, 'leftArmOriginY', -0.6, 0.2, 0.01).name('左臂起点 Y (m)');
  fVmHands.add(CONFIG.viewmodel, 'leftArmOriginZ', -0.3, 0.8, 0.01).name('左臂起点 Z (m)');
  fVmHands.add(CONFIG.viewmodel, 'leftHandOffsetX', -0.15, 0.15, 0.002).name('左手位置 X (m)');
  fVmHands.add(CONFIG.viewmodel, 'leftHandOffsetY', -0.15, 0.15, 0.002).name('左手位置 Y (m)');
  fVmHands.add(CONFIG.viewmodel, 'leftHandOffsetZ', -0.15, 0.15, 0.002).name('左手位置 Z (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightArmOriginX', -0.2, 0.8, 0.01).name('右臂起点 X (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightArmOriginY', -0.6, 0.2, 0.01).name('右臂起点 Y (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightArmOriginZ', -0.2, 0.9, 0.01).name('右臂起点 Z (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightHandOffsetX', -0.15, 0.15, 0.002).name('右手位置 X (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightHandOffsetY', -0.15, 0.15, 0.002).name('右手位置 Y (m)');
  fVmHands.add(CONFIG.viewmodel, 'rightHandOffsetZ', -0.15, 0.15, 0.002).name('右手位置 Z (m)');
  fVmHands.close();
  const fVmKick = fViewmodel.addFolder('后座位移三轴');
  fVmKick.add(CONFIG.viewmodel, 'kickX', -0.15, 0.15, 0.0001).name('位移 X (m)');
  fVmKick.add(CONFIG.viewmodel, 'viewmodelKickXMult', 0, 2, 0.001).name('X 倍率');
  fVmKick.add(CONFIG.viewmodel, 'randomKickX', 0, 0.05, 0.0001).name('随机 X (±m)');
  fVmKick.add(CONFIG.viewmodel, 'kickY', -0.15, 0.15, 0.0001).name('位移 Y (m)');
  fVmKick.add(CONFIG.viewmodel, 'viewmodelKickYMult', 0, 2, 0.001).name('Y 倍率');
  fVmKick.add(CONFIG.viewmodel, 'randomKickY', 0, 0.05, 0.0001).name('随机 Y (±m)');
  fVmKick.add(CONFIG.viewmodel, 'kickZ', 0.0, 0.15, 0.0001).name('位移 Z (m)');
  fVmKick.add(CONFIG.viewmodel, 'viewmodelKickZMult', 0, 2, 0.001).name('Z 倍率');
  fVmKick.add(CONFIG.viewmodel, 'randomKickZ', 0, 0.05, 0.0001).name('随机 Z (±m)');
  fVmKick.add(CONFIG.viewmodel, 'kickTimePos', 20, 300, 10).name('位移上升时间 (ms)');
  fVmKick.add(CONFIG.viewmodel, 'returnTimePos', 20, 400, 10).name('位移回归时间 (ms)');
  fVmKick.open();
  fViewmodel.add(CONFIG.viewmodel, 'kickPitch', 0.0, 0.3, 0.0001).name('枪体俯仰后座');
  fViewmodel.add(CONFIG.viewmodel, 'kickYaw', 0.0, 0.15, 0.0001).name('枪体偏航后座');
  fViewmodel.add(CONFIG.viewmodel, 'kickRoll', 0.0, 0.15, 0.0001).name('枪体滚转后座');
  fViewmodel.add(CONFIG.viewmodel, 'viewmodelRecoilMult', 0, 2, 0.001).name('其余倍率');
  fViewmodel.add(CONFIG.viewmodel, 'randomPitch', 0.0, 0.03, 0.0001).name('俯仰随机范围');
  fViewmodel.add(CONFIG.viewmodel, 'randomYaw', 0.0, 0.03, 0.0001).name('偏航随机范围');
  fViewmodel.add(CONFIG.viewmodel, 'randomRoll', 0.0, 0.04, 0.0001).name('滚转随机范围');
  fViewmodel.add(CONFIG.viewmodel, 'kickTime', 20, 300, 10).name('旋转上升时间 (ms)');
  fViewmodel.add(CONFIG.viewmodel, 'returnTime', 20, 400, 10).name('旋转回归时间 (ms)');
  syncApproachViews();
  const fEnvelope = fViewmodel.addFolder('包络叠加 / 逼近');
  fEnvelope.add(CONFIG.viewmodel, 'envelopeRetargetRatio', 0, 3, 0.01).name('旧包络终点比例 (新包络时长)');
  fEnvelope.add(CONFIG.viewmodel, 'envelopeRetargetPos').name('重绘旧包络终点 (位移)');
  fEnvelope.add(CONFIG.viewmodel, 'envelopeRetargetRot').name('重绘旧包络终点 (旋转)');
  fEnvelope.add(CONFIG.viewmodel, 'envelopeApproachPos').name('包络逼近 (位移)');
  const fEnvelopePos = fEnvelope.addFolder('位移逼近参数');
  const posFuncC = fEnvelopePos.add(CONFIG.viewmodel, 'envelopeApproachFuncPos', APPROACH_FUNCS).name('逼近函数');
  const posAC = fEnvelopePos.add(approachViewPos, 'a', 0, 42, 0.001).name('增长系数 a');
  const posBC = fEnvelopePos.add(approachViewPos, 'b', 0, 10, 0.001).name('起始倍率 b');
  const posCC = fEnvelopePos.add(approachViewPos, 'c', 0, 10, 0.001).name('增长幅度 c');
  fEnvelopePos.open();
  fEnvelope.add(CONFIG.viewmodel, 'envelopeApproachRot').name('包络逼近 (旋转)');
  const fEnvelopeRot = fEnvelope.addFolder('旋转逼近参数');
  const rotFuncC = fEnvelopeRot.add(CONFIG.viewmodel, 'envelopeApproachFuncRot', APPROACH_FUNCS).name('逼近函数');
  const rotAC = fEnvelopeRot.add(approachViewRot, 'a', 0, 42, 0.001).name('增长系数 a');
  const rotBC = fEnvelopeRot.add(approachViewRot, 'b', 0, 10, 0.001).name('起始倍率 b');
  const rotCC = fEnvelopeRot.add(approachViewRot, 'c', 0, 10, 0.001).name('增长幅度 c');
  fEnvelopeRot.open();
  fEnvelope.add(CONFIG.viewmodel, 'envelopeApproachDecayTime', 0, 2000, 10).name('逼近衰减时间 (ms)');
  fEnvelope.add(CONFIG.viewmodel, 'approachTwoStage').name('逼近 x 二段回正');
  fEnvelope.add(CONFIG.viewmodel, 'approachFastRatio', 0, 1, 0.001).name('快速段结束剩余比例');
  fEnvelope.add(CONFIG.viewmodel, 'approachFastSpeedMult', 0.01, 10, 0.001).name('快速段速度倍率');
  fEnvelope.add(CONFIG.viewmodel, 'approachSlowSpeedMult', 0.01, 10, 0.001).name('慢速段速度倍率');
  fEnvelope.open();
  fViewmodel.add(CONFIG.viewmodel, 'recenterDelay', 0, 2000, 50).name('单段 drift 回正延迟 (ms)');
  const fVmTwoStage = fViewmodel.addFolder('枪模二段回正');
  fVmTwoStage.add(CONFIG.viewmodel, 'twoStageRecovery').name('启用枪模二段回正 (总开关)');
  fVmTwoStage.add(CONFIG.viewmodel, 'twoStageRecoveryPos').name('位移二段回正');
  fVmTwoStage.add(CONFIG.viewmodel, 'twoStageRecoveryRot').name('旋转二段回正');
  const fVmTailPos = fVmTwoStage.addFolder('位移尾段');
  fVmTailPos.add(CONFIG.viewmodel, 'vmPosTailMode', ['fastEnd', 'fastTimer', 'fastRatio']).name('起点判据');
  fVmTailPos.add(CONFIG.viewmodel, 'vmPosTailTimer', 0, 1000, 10).name('fastTimer 计时 (ms)');
  fVmTailPos.add(CONFIG.viewmodel, 'vmPosTailRatio', 0.0, 1.0, 0.001).name('fastRatio 比例');
  fVmTailPos.add(CONFIG.viewmodel, 'vmPosTailSpeed', 0.01, 10, 0.01).name('固定速度 (m/s)');
  fVmTailPos.open();
  const fVmTailRot = fVmTwoStage.addFolder('旋转尾段');
  fVmTailRot.add(CONFIG.viewmodel, 'vmRotTailMode', ['fastEnd', 'fastTimer', 'fastRatio']).name('起点判据');
  fVmTailRot.add(CONFIG.viewmodel, 'vmRotTailTimer', 0, 1000, 10).name('fastTimer 计时 (ms)');
  fVmTailRot.add(CONFIG.viewmodel, 'vmRotTailRatio', 0.0, 1.0, 0.001).name('fastRatio 比例');
  fVmTailRot.add(CONFIG.viewmodel, 'vmRotTailSpeed', 0.01, 10, 0.01).name('固定速度 (rad/s)');
  fVmTailRot.open();
  fVmTwoStage.open();
  fViewmodel.add(CONFIG.viewmodel, 'adsKickScale', 0.0, 1.0, 0.01).name('开镜扰动保留');
  fViewmodel.add(CONFIG.viewmodel, 'swayAmount', 0.0, 0.005, 0.0002).name('甩枪惯性');
  fViewmodel.add(CONFIG.viewmodel, 'swayRotAmount', 0.0, 0.008, 0.0002).name('甩枪偏转幅度');
  fViewmodel.add(CONFIG.viewmodel, 'bobAmp', 0.0, 0.03, 0.001).name('步频晃动幅度');
  fViewmodel.add(CONFIG.viewmodel, 'bobLength', 0.2, 3.0, 0.05).name('步频长度 (倍率)');
  const fSightPos = fViewmodel.addFolder('瞄准镜位置');
  const sightOffsetYC = fSightPos.add(CONFIG.viewmodel, 'sightOffsetY', -0.1, 0.1, 0.001).name('瞄准镜 Y 偏移 (m)');
  const sightOffsetZC = fSightPos.add(CONFIG.viewmodel, 'sightOffsetZ', -0.1, 0.1, 0.001).name('瞄准镜 Z 偏移 (m)');
  fSightPos.open();
  const sightHeightController = fViewmodel.add(CONFIG.viewmodel, 'sightHeight', viewModel.sightY, 0.28, 0.001).name('瞄准镜高度 (基准)');
  fViewmodel.add(CONFIG.viewmodel, 'viewmodelFov', 30, 120, 1).name('Viewmodel FOV');
  fViewmodel.add(CONFIG.viewmodel, 'fovPunch', 0.0, 3.0, 0.1).name('开火FOV扩张');

  const fPivot = fViewmodel.addFolder('后坐力旋转中心 (Pivot Δ)');
  const fPivotPitch = fPivot.addFolder('俯仰 Pivot (X 轴)');
  fPivotPitch.add(CONFIG.viewmodel, 'pivotPitchX', -1, 1, 0.005).name('ΔX (m)');
  fPivotPitch.add(CONFIG.viewmodel, 'pivotPitchY', -1, 1, 0.005).name('ΔY (m)');
  fPivotPitch.add(CONFIG.viewmodel, 'pivotPitchZ', -1, 1, 0.005).name('ΔZ (m)');
  const fPivotYaw = fPivot.addFolder('偏航 Pivot (Y 轴)');
  fPivotYaw.add(CONFIG.viewmodel, 'pivotYawX', -1, 1, 0.005).name('ΔX (m)');
  fPivotYaw.add(CONFIG.viewmodel, 'pivotYawY', -1, 1, 0.005).name('ΔY (m)');
  fPivotYaw.add(CONFIG.viewmodel, 'pivotYawZ', -1, 1, 0.005).name('ΔZ (m)');
  const fPivotRoll = fPivot.addFolder('滚转 Pivot (Z 轴)');
  fPivotRoll.add(CONFIG.viewmodel, 'pivotRollX', -1, 1, 0.005).name('ΔX (m)');
  fPivotRoll.add(CONFIG.viewmodel, 'pivotRollY', -1, 1, 0.005).name('ΔY (m)');
  fPivotRoll.add(CONFIG.viewmodel, 'pivotRollZ', -1, 1, 0.005).name('ΔZ (m)');
  const pivotIndicatorController = fPivot.add(CONFIG.viewmodel, 'showPivot').name('显示旋转中心 (枪体半透明)');
  fPivot.close();
  fViewmodel.open();

  const fMove = gui.addFolder('Move (移动与身法)');
  fMove.add(CONFIG.move, 'walkSpeed', 3.0, 12.0, 0.5).name('站立移速');
  fMove.add(CONFIG.move, 'sprintSpeed', 4.5, 16.0, 0.2).name('疾跑移速 (Shift)');
  fMove.add(CONFIG.move, 'standHeight', 1.2, 2.2, 0.01).name('玩家高度 (m)');
  fMove.add(CONFIG.move, 'crouchSpeed', 1.5, 6.0, 0.2).name('下蹲移速');
  fMove.add(CONFIG.move, 'adsSpeedMult', 0.3, 1.0, 0.05).name('开镜移速倍率');
  fMove.add(CONFIG.move, 'firingMovePenalty', 0, 100, 5).name('开火移速惩罚 (%)');
  fMove.add(CONFIG.move, 'firingMovePenaltyDuration', 0, 2000, 50).name('开火惩罚持续 (ms)');
  fMove.add(CONFIG.move, 'accel', 20, 120, 5).name('起步加速度');
  fMove.add(CONFIG.move, 'sprintAccel', 5, 80, 1).name('走→疾跑加速度');
  fMove.add(CONFIG.move, 'friction', 2.0, 20.0, 0.5).name('地面摩擦力');
  fMove.add(CONFIG.move, 'crouchDownSpeed', 2, 30, 0.5).name('下蹲过渡速度');
  fMove.add(CONFIG.move, 'crouchUpSpeed', 2, 30, 0.5).name('起身过渡速度');
  fMove.add(CONFIG.move, 'standUpAccelMult', 0.2, 1.2, 0.05).name('起身加速倍率');
  fMove.add(CONFIG.move, 'sprintTransitionSpeed', 2, 20, 0.5).name('疾跑动作过渡速度');
  fMove.add(CONFIG.move, 'sprintToFireDelayMs', 0, 500, 10).name('跑射起手延迟 (ms)');
  fMove.add(CONFIG.move, 'sprintBobAmpMult', 0.5, 4.0, 0.1).name('疾跑摆动幅度倍率');
  fMove.add(CONFIG.move, 'sprintBobFreqMult', 0.5, 3.0, 0.05).name('疾跑摆动频率倍率');
  fMove.add(CONFIG.move, 'strafeTiltMax', 0.0, 0.06, 0.002).name('平移微倾幅度');
  fMove.close();

  const fAim = gui.addFolder('Aim (瞄准与视角)');
  fAim.add(CONFIG.aim, 'hipSensitivity', 0.0005, 0.006, 0.0001).name('鼠标灵敏度');
  fAim.add(CONFIG.aim, 'hipFov', 60, 110, 1).name('腰射 FOV');
  fAim.add(CONFIG.aim, 'adsFov', 30, 75, 1).name('开镜 FOV');
  fAim.add(CONFIG.aim, 'adsLerpSpeed', 5.0, 30.0, 1.0).name('开镜速度 (基准)');
  const fAdsMotion = fAim.addFolder('开镜二段动画');
  fAdsMotion.add(CONFIG.aim, 'adsRaiseSpeedMult', 0, 5, 0.001).name('开镜速度倍率');
  fAdsMotion.add(CONFIG.aim, 'adsLowerSpeedMult', 0, 5, 0.001).name('关镜速度倍率');
  fAdsMotion.add(CONFIG.aim, 'adsFastSpeedMult', 0, 5, 0.001).name('快速段速度倍率');
  fAdsMotion.add(CONFIG.aim, 'adsSlowSpeedMult', 0, 5, 0.001).name('慢速段速度倍率');
  fAdsMotion.add(CONFIG.aim, 'adsSegmentPos', 0.05, 0.95, 0.001).name('分段位置');
  fAdsMotion.open();
  fAim.add(CONFIG.aim, 'adsMode', ['hold', 'toggle']).name('开镜模式 (hold / toggle)');
  fAim.add(CONFIG.aim, 'holoFollowsBullet').name('全息准星跟随弹着点');
  fAim.add(CONFIG.aim, 'holoBulletFollow', 0.0, 1.0, 0.05).name('全息准星跟随权重');
  fAim.add(CONFIG.aim, 'impactFollowScreen', 0.0, 1.0, 0.05).name('弹着点跟随屏幕中心权重');
  const fCenterOffset = fAim.addFolder('中心点偏移 (准星跟随弹着点)');
  fCenterOffset.add(CONFIG.aim, 'centerOffsetPitchRatio', 0, 1, 0.001).name('俯仰比例');
  fCenterOffset.add(CONFIG.aim, 'centerOffsetRollRatio', 0, 1, 0.001).name('滚转比例');
  fCenterOffset.add(CONFIG.aim, 'centerOffsetPitchAttackTime', 10, 500, 1).name('俯仰启动时长 (ms)');
  fCenterOffset.add(CONFIG.aim, 'centerOffsetRollAttackTime', 10, 500, 1).name('滚转启动时长 (ms)');
  fCenterOffset.add(CONFIG.aim, 'centerOffsetReturnTime', 20, 1000, 1).name('回归时长 (ms)');
  fCenterOffset.open();
  fAim.add(CONFIG.aim, 'hipBulletFollow', 0.0, 1.0, 0.05).name('腰射跟随权重');
  const fSpread = fAim.addFolder('随机散布');
  fSpread.add(CONFIG.aim, 'spreadHorizontal', 0, 10, 0.001).name('水平散布角 (°)');
  fSpread.add(CONFIG.aim, 'spreadVertical', 0, 10, 0.001).name('垂直散布角 (°)');
  fSpread.add(CONFIG.aim, 'spreadAdsMult', 0, 2, 0.001).name('开镜散布倍率');
  fSpread.add(CONFIG.aim, 'spreadApproachA', 0, 10, 0.001).name('腰射逼近 a');
  fSpread.add(CONFIG.aim, 'spreadApproachB', 0, 10, 0.001).name('腰射逼近 b');
  fSpread.add(CONFIG.aim, 'spreadApproachC', 0, 10, 0.001).name('腰射逼近 c');
  fSpread.open();
  fAim.add(CONFIG.aim, 'holoRingDist', 5, 60, 1).name('外圈成像距离')
    .onChange(viewModel.applyHoloRingDist);
  const reticleModeController = fAim.add(CONFIG.aim, 'useModelReticle').name('使用模型自带分化');
  const fHoloStyle = fAim.addFolder('全息准星样式');
  const holoRingSizeC = fHoloStyle.add(CONFIG.aim, 'holoRingSize', 0.5, 3.0, 0.01).name('外圈大小');
  const holoRingThickC = fHoloStyle.add(CONFIG.aim, 'holoRingThickness', 2, 20, 1).name('外圈厚度');
  const holoDotSizeC = fHoloStyle.add(CONFIG.aim, 'holoDotSize', 0.3, 3.0, 0.01).name('红点大小');
  const holoCrossModeC = fHoloStyle.add(CONFIG.aim, 'holoCrossMode', {
    '中点 (环上)': 'center',
    '向外 (不进入内部)': 'outward',
    '向内 (不进入外部)': 'inward'
  }).name('十字位置');
  const holoCrossLengthC = fHoloStyle.add(CONFIG.aim, 'holoCrossLength', 0, 1000, 1).name('十字长度');
  const holoCrossThickC = fHoloStyle.add(CONFIG.aim, 'holoCrossThickness', 1, 64, 1).name('十字厚度');
  fHoloStyle.open();
  fAim.add(CONFIG.aim, 'showImpactPoint').name('显示实际落点');
  fAim.add(CONFIG.aim, 'showCenterCross').name('显示中心空心十字');
  fAim.close();

  const fAudio = gui.addFolder('Audio (音效)');
  fAudio.add(CONFIG.audio, 'soundPack', {
    'Sonniss HK416 (Pole Position)': 'sonniss_hk416',
    'Snake 5.56 (方案A)': 'snake_556'
  }).name('音效包');
  fAudio.add(CONFIG.audio, 'shotEnabled').name('枪声开关');
  fAudio.add(CONFIG.audio, 'shotVolume', 0, 1, 0.05).name('枪声音量');
  fAudio.add(CONFIG.audio, 'mainShotEnabled').name('主枪声层开关');
  fAudio.add(CONFIG.audio, 'mainShotVolume', 0, 2, 0.05).name('主枪声层音量');
  fAudio.add(CONFIG.audio, 'mainShotLowShelfDb', 0, 12, 0.5).name('主枪声低频增益 (dB)');
  fAudio.add(CONFIG.audio, 'mainShotDelayMs', 0, 120, 1).name('主枪声延迟 (ms)');
  fAudio.add(CONFIG.audio, 'tailEnabled').name('自然尾音层开关');
  fAudio.add(CONFIG.audio, 'tailVolume', 0, 2, 0.05).name('自然尾音层音量');
  fAudio.add(CONFIG.audio, 'tailDelayMs', 0, 120, 1).name('自然尾音延迟 (ms)');
  fAudio.add(CONFIG.audio, 'subPunchEnabled').name('低频冲击层开关');
  fAudio.add(CONFIG.audio, 'subPunchVolume', 0, 2, 0.05).name('低频冲击层音量');
  fAudio.add(CONFIG.audio, 'subPunchDelayMs', 0, 120, 1).name('低频冲击延迟 (ms)');
  fAudio.add(CONFIG.audio, 'boltFoleyEnabled').name('枪机 Foley 开关');
  fAudio.add(CONFIG.audio, 'boltFoleyVolume', 0, 2, 0.05).name('枪机 Foley 音量');
  fAudio.add(CONFIG.audio, 'boltFoleyDelayMs', 0, 120, 1).name('枪机 Foley 延迟 (ms)');
  fAudio.add(CONFIG.audio, 'hitEnabled').name('命中音开关');
  fAudio.add(CONFIG.audio, 'hitVolume', 0, 1.5, 0.05).name('命中音量');
  fAudio.add(CONFIG.audio, 'headshotEnabled').name('爆头音开关');
  fAudio.add(CONFIG.audio, 'headshotVolume', 0, 1.5, 0.05).name('爆头音量');
  fAudio.add(CONFIG.audio, 'armorSoundEnabled').name('护甲命中音开关');
  fAudio.add(CONFIG.audio, 'armorSoundVolume', 0, 1.5, 0.05).name('护甲命中音量');
  fAudio.add(CONFIG.audio, 'armorBreakSoundEnabled').name('破甲音开关');
  fAudio.add(CONFIG.audio, 'armorBreakSoundVolume', 0, 1.5, 0.05).name('破甲音量');
  fAudio.add(CONFIG.audio, 'killConfirmEnabled').name('击杀确认音开关');
  fAudio.add(CONFIG.audio, 'killConfirmVolume', 0, 1.5, 0.05).name('击杀确认音量');
  fAudio.add(CONFIG.audio, 'stunSoundEnabled').name('假人击晕音开关');
  fAudio.add(CONFIG.audio, 'stunSoundVolume', 0, 1.5, 0.05).name('假人击晕音量');
  fAudio.add(CONFIG.audio, 'hitDuckingEnabled').name('命中枪声微避让');
  fAudio.add(CONFIG.audio, 'hitDuckingAmount', 0, 0.6, 0.02).name('微避让深度');
  fAudio.add(CONFIG.audio, 'surfaceImpactEnabled').name('材质弹着音开关');
  fAudio.add(CONFIG.audio, 'surfaceImpactVolume', 0, 2, 0.05).name('材质弹着总音量');
  fAudio.add(CONFIG.audio, 'impactDistanceDelay').name('弹着声速延迟');
  fAudio.add(CONFIG.audio, 'hitComboPitch').name('连中音高递增');
  const fImpactAudio = fAudio.addFolder('弹着材质与单音效音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalVolume', 0, 2, 0.05).name('钢靶总音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalVol1', 0, 2, 0.05).name('钢靶音效 #1 音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalVol2', 0, 2, 0.05).name('钢靶音效 #2 音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalVol3', 0, 2, 0.05).name('钢靶音效 #3 音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalVol4', 0, 2, 0.05).name('钢靶音效 #4 音量');
  fImpactAudio.add(CONFIG.audio, 'impactMetalRing', 0, 2, 0.05).name('钢板共鸣混合强度');
  fImpactAudio.add(CONFIG.audio, 'impactArmorPlateVolume', 0, 2, 0.05).name('假人护甲插板音量');
  fImpactAudio.add(CONFIG.audio, 'impactConcreteVolume', 0, 2, 0.05).name('混凝土总音量');
  fImpactAudio.add(CONFIG.audio, 'impactConcreteVol1', 0, 2, 0.05).name('混凝土音效 #1 音量');
  fImpactAudio.add(CONFIG.audio, 'impactConcreteVol2', 0, 2, 0.05).name('混凝土音效 #2 音量');
  fImpactAudio.add(CONFIG.audio, 'impactConcreteVol3', 0, 2, 0.05).name('混凝土音效 #3 音量');
  fImpactAudio.add(CONFIG.audio, 'ricochetVolume', 0, 2, 0.05).name('跳弹音效音量');
  fImpactAudio.close();
  fAudio.close();

  const fImpact = gui.addFolder('Impact (打击反馈)');
  fImpact.add(CONFIG.impact, 'particlesEnabled').name('受击粒子开关');
  fImpact.add(CONFIG.impact, 'particleScale', 0.2, 2.5, 0.05).name('受击粒子强度');
  fImpact.add(CONFIG.impact, 'impactSparkScale', 0, 2.0, 0.05).name('火花数量倍率 (金属基准)');
  fImpact.add(CONFIG.impact, 'particleDirLerp', 0, 1, 0.05).name('粒子方向混合 (0法线/1反射)');
  fImpact.add(CONFIG.impact, 'tracerEnabled').name('子弹曳光开关');
  fImpact.add(CONFIG.impact, 'tracerInstant').name('曳光瞬间渲染');
  fImpact.add(CONFIG.impact, 'tracerEveryN', 1, 5, 1).name('每 N 发曳光');
  fImpact.add(CONFIG.impact, 'tracerSpeed', 40, 1600, 10).name('曳光速度 (m/s)');
  fImpact.add(CONFIG.impact, 'tracerLength', 0, 300, 1).name('曳光长度 (m, 0=无限)');
  fImpact.add(CONFIG.impact, 'tracerWidth', 0.008, 0.08, 0.002).name('曳光宽度 (m)');
  fImpact.add(CONFIG.impact, 'tracerDistScale', 0, 3, 0.1).name('远距宽度补偿');
  fImpact.add(CONFIG.impact, 'tracerOpacity', 0.1, 1.0, 0.05).name('曳光不透明度');
  fImpact.addColor(CONFIG.impact, 'tracerColor').name('曳光颜色');
  fImpact.add(CONFIG.impact, 'tracerBrightness', 0.1, 10.0, 0.1).name('曳光亮度倍率');
  fImpact.add(CONFIG.impact, 'tracerHaloMult', 1.0, 6.0, 0.1).name('曳光外晕宽度倍率');
  fImpact.add(CONFIG.impact, 'tracerFadeMs', 0, 600, 5).name('命中余晖 (ms)');
  const fBloom = fImpact.addFolder('后处理泛光 (Bloom)');
  fBloom.add(CONFIG.impact, 'bloomEnabled').name('启用泛光');
  fBloom.add(CONFIG.impact, 'bloomStrength', 0.0, 2.0, 0.05).name('泛光强度');
  fBloom.add(CONFIG.impact, 'bloomRadius', 0.0, 1.5, 0.05).name('泛光半径');
  fBloom.add(CONFIG.impact, 'bloomThreshold', 0.5, 2.5, 0.05).name('泛光阈值');
  fBloom.close();
  fImpact.add(CONFIG.impact, 'trailEnabled').name('子弹尾迹开关');
  fImpact.add(CONFIG.impact, 'trailInstant').name('尾迹瞬间渲染');
  fImpact.add(CONFIG.impact, 'trailSpeed', 40, 1600, 10).name('尾迹速度 (m/s)');
  fImpact.add(CONFIG.impact, 'trailWidth', 0.004, 0.05, 0.002).name('尾迹宽度 (m)');
  fImpact.add(CONFIG.impact, 'trailOpacity', 0.05, 1.0, 0.05).name('尾迹不透明度');
  fImpact.add(CONFIG.impact, 'trailFadeMs', 50, 600, 10).name('尾迹消散 (ms)');
  const fBulletEffect = fImpact.addFolder('非曳光弹体效果 (Bullet)');
  fBulletEffect.add(CONFIG.impact, 'bulletEnabled').name('非曳光弹体开关');
  fBulletEffect.add(CONFIG.impact, 'bulletInstant').name('弹体瞬间渲染');
  fBulletEffect.add(CONFIG.impact, 'bulletSpeed', 40, 1600, 10).name('弹体速度 (m/s)');
  fBulletEffect.add(CONFIG.impact, 'bulletLength', 0, 300, 1).name('弹体长度 (m, 0=无限)');
  fBulletEffect.add(CONFIG.impact, 'bulletWidth', 0.004, 0.08, 0.002).name('弹体宽度 (m)');
  fBulletEffect.add(CONFIG.impact, 'bulletDistScale', 0, 3, 0.1).name('远距宽度补偿');
  fBulletEffect.add(CONFIG.impact, 'bulletOpacity', 0.05, 1.0, 0.05).name('弹体不透明度');
  fBulletEffect.add(CONFIG.impact, 'bulletBrightness', 0.1, 10.0, 0.1).name('弹体亮度倍率');
  fBulletEffect.add(CONFIG.impact, 'bulletFadeMs', 0, 600, 5).name('弹体余晖 (ms)');
  fBulletEffect.close();
  fImpact.add(CONFIG.impact, 'ricochetEnabled').name('大角度跳弹开关');
  fImpact.add(CONFIG.impact, 'ricochetMinAngle', 30, 85, 1).name('跳弹最小入射角 (°)');
  const fTargets = fImpact.addFolder('靶标尺寸与移动靶减速');
  fTargets.add(CONFIG.impact, 'targetBodyWidth', 0.4, 2.5, 0.05).name('靶身宽度倍率');
  fTargets.add(CONFIG.impact, 'targetBodyHeight', 0.4, 2.5, 0.05).name('靶身高度倍率');
  fTargets.add(CONFIG.impact, 'targetHeadSize', 0.4, 2.5, 0.05).name('头部尺寸倍率');
  fTargets.add(CONFIG.impact, 'movingTargetSlowMult', 0, 1, 0.05).name('移动靶命中减速倍率');
  fTargets.add(CONFIG.impact, 'movingTargetSlowMs', 100, 3000, 50).name('减速持续时长 (ms)');
  fTargets.close();
  const fCodHit = fImpact.addFolder('COD 命中反馈与靶标状态');
  fCodHit.add(CONFIG.impact, 'hitmarkerEnabled').name('动态 Hitmarker 开关');
  fCodHit.add(CONFIG.impact, 'hitmarkerScale', 0.6, 1.8, 0.05).name('Hitmarker 尺寸倍率');
  fCodHit.add(CONFIG.impact, 'hitmarkerKick', 0, 2.0, 0.05).name('Hitmarker 弹射力度');
  fCodHit.add(CONFIG.impact, 'targetCombatEnabled').name('靶标血量与击倒').onChange(steel.resetAllTargetsCombat);
  fCodHit.add(CONFIG.impact, 'targetInfiniteHp').name('钢靶无限血量（不倒下）').onChange(steel.resetAllTargetsCombat);
  fCodHit.add(CONFIG.impact, 'targetMaxHp', 30, 300, 10).name('靶标血量').onChange(steel.resetAllTargetsCombat);
  fCodHit.add(CONFIG.impact, 'targetArmorPlates', 0, 3, 1).name('靶标护甲片数 (50/片)').onChange(steel.resetAllTargetsCombat);
  fCodHit.add(CONFIG.impact, 'targetBodyDamage', 10, 100, 5).name('躯干单发伤害');
  fCodHit.add(CONFIG.impact, 'targetHeadMult', 1.0, 3.0, 0.1).name('爆头伤害倍率');
  fCodHit.add(CONFIG.impact, 'targetRespawnMs', 400, 4000, 100).name('倒地复位时间 (ms)');
  fCodHit.add(CONFIG.impact, 'targetFlinchScale', 0, 2.5, 0.05).name('受击物理晃动幅度');
  fCodHit.add(CONFIG.impact, 'targetRightingStiffness', 40, 400, 5).name('钢靶回正刚度');
  fCodHit.add(CONFIG.impact, 'targetRightingDamping', 4, 60, 1).name('钢靶回正阻尼');
  fCodHit.add(CONFIG.impact, 'killPulseEnabled').name('击杀瞬间微脉冲');
  fCodHit.add(CONFIG.impact, 'killFovPulse', 0, 1.5, 0.05).name('击杀 FOV 脉冲 (°)');
  fCodHit.add(CONFIG.impact, 'showKillFeed').name('靶场 TTK/击杀提示');
  fCodHit.close();
  const fDummy = gui.addFolder('Dummy (主动人偶)');
  fDummy.add(CONFIG.dummy, 'showSteelTargets').name('显示现有钢靶').onChange(steel.setSteelTargetsVisible);
  fDummy.add(CONFIG.dummy, 'dummyShowBars').name('显示头顶血条与分块状态');
  fDummy.add(CONFIG.dummy, 'dummyShowHitboxes').name('显示分区碰撞箱').onChange(ragdoll.applyDummyHitboxVisuals);
  fDummy.add(CONFIG.dummy, 'dummyScale', 0.5, 2.0, 0.05).name('假人尺寸倍率').onChange(ragdoll.applyDummyScale);
  const fDummyMult = fDummy.addFolder('部位体力倍率 (Zone Stam Mult)');
  fDummyMult.add(CONFIG.dummy, 'dummyMultHeadStam', 0.2, 4.0, 0.05).name('头部体力倍率');
  fDummyMult.add(CONFIG.dummy, 'dummyMultNeckStam', 0.2, 4.0, 0.05).name('脖子体力倍率');
  fDummyMult.add(CONFIG.dummy, 'dummyMultUpperBodyStam', 0.2, 4.0, 0.05).name('上半身体力倍率');
  fDummyMult.add(CONFIG.dummy, 'dummyMultLowerBodyStam', 0.2, 4.0, 0.05).name('下半身体力倍率');
  fDummyMult.add(CONFIG.dummy, 'dummyMultUpperLimbStam', 0.2, 4.0, 0.05).name('上肢体力倍率');
  fDummyMult.add(CONFIG.dummy, 'dummyMultLowerLimbStam', 0.2, 4.0, 0.05).name('下肢体力倍率');
  fDummyMult.close();
  const fDummyArmorRed = fDummy.addFolder('护甲耐久与穿甲结算 (Armor & Pen)');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyArmorDurabilityEnabled').name('启用护甲耐久与破甲').onChange(ragdoll.resetAllDummies);
  const armorSlotLabels = {
    helmet: '头盔', visor: '面罩', mask: '面具', neck: '护颈',
    upperBody: '上躯干', lowerBody: '下躯干',
    upperArm: '上臂', elbow: '护肘', lowerArm: '小臂', glove: '手套',
    upperLeg: '大腿', knee: '护膝', lowerLeg: '小腿', boot: '鞋甲'
  };
  for (let lv = 1; lv <= 5; lv++) {
    const fLv = fDummyArmorRed.addFolder(`${lv}级护甲 (Lv${lv})`);
    fLv.add(CONFIG.dummy, `dummyArmor${lv}StamRed`, 0, 1, 0.01).name('体力减伤');
    const durMap = CONFIG.dummy.dummyArmorDurability['lv' + lv];
    for (const [slot, label] of Object.entries(armorSlotLabels)) {
      fLv.add(durMap, slot, 5, 800, 5).name(label + '耐久').onChange(ragdoll.resetAllDummies);
    }
    fLv.close();
  }
  const penBaseCtrl = fDummyArmorRed.add(CONFIG.dummy, 'dummyPenBaseMult', 0, 5, 0.05).name('击穿基础甲伤倍率 (差1)');
  const penMaxCtrl = fDummyArmorRed.add(CONFIG.dummy, 'dummyPenMaxMult', 0, 5, 0.05).name('击穿最大甲伤倍率上限');
  penBaseCtrl.onChange(v => { if (CONFIG.dummy.dummyPenMaxMult < v) { CONFIG.dummy.dummyPenMaxMult = v; penMaxCtrl.updateDisplay(); } });
  penMaxCtrl.onChange(v => { if (CONFIG.dummy.dummyPenBaseMult > v) { CONFIG.dummy.dummyPenBaseMult = v; penBaseCtrl.updateDisplay(); } });
  fDummyArmorRed.add(CONFIG.dummy, 'dummyPenMaxDiff', 1, 8, 1).name('击穿最大有效等级差');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyPartialRange', 0, 4, 0.1).name('部分击穿范围');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyPartialBaseFleshRatio', 0, 1, 0.05).name('同级满耐久肉伤比例');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyPartialArmorMult', 0, 2, 0.05).name('同级甲伤倍率');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyBlockFullRange', 0, 5, 0.1).name('有效未击穿等级范围');
  fDummyArmorRed.add(CONFIG.dummy, 'dummyBlockFalloffRange', 0, 5, 0.1).name('有效未击穿衰减范围');
  fDummyArmorRed.close();
  const fDummyImp = fDummy.addFolder('冲量与击退 (Impulse & KB)');
  fDummyImp.add(CONFIG.dummy, 'dummyHitSpeed', 0.25, 3, 0.05).name('受击初速度倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyHitTravel', 0, 0.6, 0.01).name('受击位移幅度 (m)');
  fDummyImp.add(CONFIG.dummy, 'dummyHitRecoveryMs', 100, 3000, 25).name('受击回正时间 (ms)');
  const incidence = fDummy.addFolder('入射角与擦甲 (体力 / 冲量 / 穿甲)');
  incidence.add(CONFIG.dummy, 'dummyPlateOnlyStamina', 0, 1, .01).name('仅中甲片体力倍率');
  incidence.add(CONFIG.dummy, 'dummyAngleFull', 0, 90, 1).name('体力/冲量最大角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyAngleGrazing', 0, 90, 1).name('体力/冲量最小角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyAngleMax', 0, 2, .01).name('体力/冲量最大倍率');
  incidence.add(CONFIG.dummy, 'dummyAngleMin', 0, 2, .01).name('体力/冲量最小倍率');
  incidence.add(CONFIG.dummy, 'dummyPenAngleFull', 0, 90, 1).name('穿甲最大角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyPenAngleGrazing', 0, 90, 1).name('穿甲最小角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyPenMax', 0, 8, 0.1).name('穿甲最大等级 (垂直)');
  incidence.add(CONFIG.dummy, 'dummyPenMin', 0, 8, 0.1).name('穿甲最小等级 (掠射)');
  incidence.add(CONFIG.dummy, 'dummyArmorDmgAngleFull', 0, 90, 1).name('甲伤最大角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyArmorDmgAngleGrazing', 0, 90, 1).name('甲伤最小角度 (°)');
  incidence.add(CONFIG.dummy, 'dummyArmorDmgMax', 0, 100, 1).name('穿甲伤害最大 (垂直)');
  incidence.add(CONFIG.dummy, 'dummyArmorDmgMin', 0, 100, 1).name('穿甲伤害最小 (掠射)');
  incidence.close();
  fDummyImp.add(CONFIG.dummy, 'dummyImpulseScale', 0, 3.0, 0.05).name('全局冲量基准倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyWholeBodyKnockbackMult', 0, 2.0, 0.05).name('全身附加冲量倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpHead', 0, 3.0, 0.05).name('头部冲量接收倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpNeck', 0, 3.0, 0.05).name('脖子冲量接收倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpUpperBody', 0, 3.0, 0.05).name('上半身冲量接收倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpLowerBody', 0, 3.0, 0.05).name('下半身冲量接收倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpUpperLimb', 0, 3.0, 0.05).name('上肢冲量接收倍率');
  fDummyImp.add(CONFIG.dummy, 'dummyImpLowerLimb', 0, 3.0, 0.05).name('下肢冲量接收倍率');
  fDummyImp.close();
  fDummy.add(CONFIG.dummy, 'dummyMaxHp', 30, 300, 10).name('核心生命值').onChange(ragdoll.resetAllDummies);
  fDummy.add(CONFIG.dummy, 'dummyMaxStamina', 30, 300, 10).name('最大体力值').onChange(ragdoll.resetAllDummies);
  const fBlocks = fDummy.addFolder('分块生命与核心传导');
  for (const [key, label] of Object.entries({
    dummyTorsoHp: '上躯干破坏', dummyPelvisHp: '下躯干破坏',
    dummyHeadHp: '头部（致死）', dummyNeckHp: '颈部（致死流血）', dummyArmHp: '大臂 / 小臂',
    dummyHandHp: '手', dummyLegHp: '大腿 / 小腿', dummyFootHp: '脚'
  })) fBlocks.add(CONFIG.dummy, key, 1, 200, 1).name(label + ' HP').onFinishChange(ragdoll.resetAllDummies);
  for (const [key, label] of Object.entries({
    dummyVitalTransfer: '头颈', dummyBodyTransfer: '躯干', dummyArmTransfer: '上肢', dummyLegTransfer: '下肢'
  })) fBlocks.add(CONFIG.dummy, key, 0, 1, 0.05).name(label + '核心传导率');
  fBlocks.add(CONFIG.dummy, 'dummyArmTransferCap', 0, 150, 1).name('上肢传导上限 (HP)');
  fBlocks.add(CONFIG.dummy, 'dummyLegTransferCap', 0, 150, 1).name('下肢传导上限 (HP)');
  fBlocks.add(CONFIG.dummy, 'dummyHeadOverkillThreshold', 0, 200, 1).name('头部碎裂起始过伤 (HP)');
  fBlocks.add(CONFIG.dummy, 'dummyHeadOverkillRange', 1, 200, 1).name('碎裂概率爬升区间 (HP)');
  fBlocks.add(CONFIG.dummy, 'dummyBleedDps', 0, 20, 0.5).name('每处流血 HP/s');
  fBlocks.add(CONFIG.dummy, 'dummyNeckBleedDps', 10, 200, 5).name('颈部致死流血 HP/s');
  fBlocks.close();
  fDummy.add(CONFIG.dummy, 'dummyBaseDamage', 5, 100, 1).name('基础生命伤害');
  fDummy.add(CONFIG.dummy, 'dummyBaseStaminaDamage', 5, 100, 1).name('基础体力伤害');
  fDummy.add(CONFIG.dummy, 'dummyPidKp', 20, 400, 5).name('PID 刚度 Kp');
  fDummy.add(CONFIG.dummy, 'dummyPidKi', 0, 50, 1).name('PID 积分 Ki');
  fDummy.add(CONFIG.dummy, 'dummyPidKd', 2, 80, 1).name('PID 阻尼 Kd');
  const fBalance = fDummy.addFolder('主动平衡');
  fBalance.add(CONFIG.dummy, 'dummyStrongAssist').name('强辅助 · 多方向撑停');
  fBalance.add(CONFIG.dummy, 'dummyPoolThreshold', 0.2, 4, 0.05).name('受击迈步阈值 (m/s)');
  fBalance.add(CONFIG.dummy, 'dummyPoolDrainMs', 80, 800, 10).name('冲量池排空 (ms)');
  fBalance.add(CONFIG.dummy, 'dummyKnockdownSpeed', 0.5, 5, 0.05).name('冲量击倒阈值 (m/s)');
  const fKdMult = fBalance.addFolder('冲量击倒部位倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdHead', 0, 3.0, 0.05).name('头部击倒倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdNeck', 0, 3.0, 0.05).name('颈部击倒倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdUpperBody', 0, 3.0, 0.05).name('胸部击倒倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdLowerBody', 0, 3.0, 0.05).name('腹部击倒倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdUpperLimb', 0, 3.0, 0.05).name('上肢击倒倍率');
  fKdMult.add(CONFIG.dummy, 'dummyKdLowerLimb', 0, 3.0, 0.05).name('下肢击倒倍率');
  fKdMult.close();
  fBalance.add(CONFIG.dummy, 'dummyRiseMs', 800, 2600, 50).name('倒地后起身 (ms)');
  fBalance.add(CONFIG.dummy, 'dummyPredictTime', 0.1, 0.65, 0.01).name('重心预测时间 (s)');
  fBalance.add(CONFIG.dummy, 'dummyStepMargin', 0, 0.15, 0.005).name('弱辅助迈步余量 (m)');
  fBalance.add(CONFIG.dummy, 'dummyStepLimit', 1, 6, 1).name('步数上限');
  fBalance.add(CONFIG.dummy, 'dummyStableSpeed', 0.03, 0.35, 0.01).name('站稳速度 (m/s)');
  fBalance.add(CONFIG.dummy, 'dummyLiftLimit', 0, 0.95, 0.01).name('弱辅助上限 / 体重');
  fBalance.add(CONFIG.dummy, 'dummyBraceUpperStamRed', 0, 0.95, 0.05).name('抗冲击上半身体力减伤');
  fBalance.add(CONFIG.dummy, 'dummyBalanceDebug').name('显示平衡调试');
  fDummy.add(CONFIG.dummy, 'dummyPelvisSpring', 50, 800, 10).name('骨盆归位刚度');
  fDummy.add(CONFIG.dummy, 'dummyPelvisDamp', 5, 100, 1).name('骨盆归位阻尼');
  const fFall = fDummy.addFolder('倒地与失力');
  fFall.add(CONFIG.dummy, 'dummyJointDamping', 0.2, 2.5, 0.05).name('关节内部旋转阻尼');
  fFall.add(CONFIG.dummy, 'dummyRagdollMaxSpin', 3, 20, 0.5).name('布娃娃最大角速度 (rad/s)');
  const fBrace = fFall.addFolder('腿部绷紧与直倒');
  fBrace.add(CONFIG.dummy, 'dummyBraceOnStun').name('击晕时绷紧');
  fBrace.add(CONFIG.dummy, 'dummyBraceOnDeath').name('死亡时绷紧');
  for (const { prefix, label } of Object.values(ragdoll.dummyFallProfiles)) {
    fBrace.add(CONFIG.dummy, prefix + 'BraceChance', 0, 1, 0.05).name(label + '概率');
  }
  fBrace.add(CONFIG.dummy, 'dummyBraceDirection', {
    '跟随受击': 'auto', '向前': 'forward', '向后': 'backward', '随机前后': 'random'
  }).name('倾倒方向');
  fBrace.add(CONFIG.dummy, 'dummyBraceStrength', 0, 2, 0.05).name('绷紧强度');
  fBrace.add(CONFIG.dummy, 'dummyBraceMs', 0, 2000, 10).name('绷紧时长 (ms)');
  fBrace.add(CONFIG.dummy, 'dummyBraceSpeed', 0, 3, 0.05).name('倾倒初速度 (m/s)');
  for (const profile of Object.values(ragdoll.dummyFallProfiles)) {
    const folder = fFall.addFolder(profile.label);
    folder.add(CONFIG.dummy, profile.boost, 0, 3, 0.05).name('附加速度 (m/s)');
    for (const [key, label] of Object.entries(ragdoll.releaseChannels)) {
      folder.add(CONFIG.dummy, profile.prefix + key + 'Ms', 0, 3000, 1).name(label + '关闭 (ms)');
    }
    folder.close();
  }
  fFall.close();
  fDummy.add(CONFIG.dummy, 'dummyStunBaseMs', 400, 4000, 100).name('首次击晕时长 (ms)');
  fDummy.add(CONFIG.dummy, 'dummyStunMinMs', 150, 1500, 50).name('连续击晕最短 (ms)');
  fDummy.add(CONFIG.dummy, 'dummyStunChainDecay', 0, 1.0, 0.05).name('连续击晕衰减 k_chain');
  fDummy.add(CONFIG.dummy, 'dummyStunExtMs', 0, 1500, 50).name('晕中延长基础 (ms)');
  fDummy.add(CONFIG.dummy, 'dummyStunHitDecay', 0, 1.5, 0.05).name('晕中延长衰减 k_hit');
  fDummy.add(CONFIG.dummy, 'dummyStaminaRegenDelayMs', 300, 5000, 100).name('体力恢复延迟 (ms)');
  fDummy.add(CONFIG.dummy, 'dummyStaminaRegenRate', 10, 200, 5).name('体力恢复速率 (/s)');
  fDummy.add({ reset: ragdoll.resetAllDummies }, 'reset').name('立即重置全部假人');
  fDummy.close();

  const fCombat = gui.addFolder('Combat AI (实战 AI 与护甲重量)');
  const fCombatArmor = fCombat.addFolder('护甲重量系数 (查表 · TODO 单件累加)');
  fCombatArmor.add(CONFIG.combat, 'armorWeightUltraLight', 0.2, 1.3, 0.02).name('超轻甲');
  fCombatArmor.add(CONFIG.combat, 'armorWeightLight', 0.2, 1.3, 0.02).name('轻甲');
  fCombatArmor.add(CONFIG.combat, 'armorWeightMedium', 0.2, 1.3, 0.02).name('中甲');
  fCombatArmor.add(CONFIG.combat, 'armorWeightHeavy', 0.2, 1.3, 0.02).name('重甲 (禁疾跑/可蹲镜战术)');
  fCombatArmor.add(CONFIG.combat, 'armorWeightSuperHeavy', 0.2, 1.3, 0.02).name('超重甲 (禁疾跑战术/可蹲镜)');
  fCombatArmor.add(CONFIG.combat, 'armorWeightJuggernaut', 0.2, 1.3, 0.02).name('推土机 (仅站立腰射)');
  fCombatArmor.close();

  const fCombatFov = fCombat.addFolder('头盔视野惩罚 (FOV)');
  fCombatFov.add(CONFIG.combat, 'basePeriphFovDeg', 40, 260, 5).name('基础余光视野 (°)');
  fCombatFov.add(CONFIG.combat, 'baseFocusFovDeg', 10, 120, 2).name('基础聚焦视野 (°)');
  fCombatFov.add(CONFIG.combat, 'heavyHelmetPeriphLossDeg', 0, 100, 5).name('3级+面罩余光减少 (°)');
  fCombatFov.add(CONFIG.combat, 'heavyShieldPeriphFovDeg', 20, 180, 5).name('铁壳头/推土机余光 (°)');
  fCombatFov.add(CONFIG.combat, 'heavyShieldFocusFovDeg', 10, 90, 2).name('铁壳头/推土机聚焦 (°)');
  fCombatFov.close();

  const fCombatMove = fCombat.addFolder('敌人移动与动作过渡');
  fCombatMove.add(CONFIG.combat, 'aiBaseSpeed', 1.5, 9.0, 0.1).name('基础移速 (m/s)');
  fCombatMove.add(CONFIG.combat, 'aiSprintMult', 1.0, 1.8, 0.02).name('疾跑移速倍率');
  fCombatMove.add(CONFIG.combat, 'aiWalkAccel', 2, 40, 0.5).name('步行加速度 (m/s²)');
  fCombatMove.add(CONFIG.combat, 'aiSprintAccel', 2, 40, 0.5).name('疾跑加速度 (m/s²)');
  fCombatMove.add(CONFIG.combat, 'aiDecel', 2, 50, 0.5).name('制动减速度 (m/s²)');
  fCombatMove.add(CONFIG.combat, 'aiStanceTransitionRate', 1, 20, 0.5).name('蹲起/姿态过渡速度');
  fCombatMove.add(CONFIG.combat, 'aiAdsRaiseRate', 1, 20, 0.5).name('抬枪开镜速度');
  fCombatMove.add(CONFIG.combat, 'aiAdsLowerRate', 1, 20, 0.5).name('收枪关镜速度');
  fCombatMove.add(CONFIG.combat, 'aiStateStartDelaySec', 0, 1.0, 0.02).name('状态切换起手时长 (s)');
  fCombatMove.add(CONFIG.combat, 'aiCoverRetreatRate', 0.3, 2.0, 0.05).name('躲回掩体速度倍率');
  fCombatMove.add(CONFIG.combat, 'aiTurnHeadRate', 1, 25, 0.5).name('转头角速度');
  fCombatMove.add(CONFIG.combat, 'aiTurnBodyRate', 1, 25, 0.5).name('转身角速度');
  fCombatMove.add(CONFIG.combat, 'aiAimTrackRate', 1, 25, 0.5).name('瞄准跟枪角速度');
  fCombatMove.add(CONFIG.combat, 'aiReactDelaySec', 0, 1.0, 0.02).name('反应延迟 (s · 不随重量)');
  fCombatMove.close();

  const fCombatCover = fCombat.addFolder('掩体包围盒与受压激进度');
  fCombatCover.add(CONFIG.combat, 'aiBodyHalfWidth', 0.14, 0.60, 0.02).name('身体包围盒半宽 (m)');
  fCombatCover.add(CONFIG.combat, 'aiCoverMarginAggressive', 0, 0.5, 0.02).name('低受压激进余量 (m)');
  fCombatCover.add(CONFIG.combat, 'aiCoverMarginConservative', 0, 0.9, 0.02).name('高受压保守余量 (m)');
  fCombatCover.close();

  const fCombatRoles = fCombat.addFolder('小队角色属性 (可开关)');
  fCombatRoles.add(CONFIG.combat, 'roleModifiersEnabled').name('启用角色属性分化');
  fCombatRoles.add(CONFIG.combat, 'roleCptSpeedMult', 0.5, 1.5, 0.02).name('CPT 移速倍率');
  fCombatRoles.add(CONFIG.combat, 'roleCptFireCd', 0.1, 1.5, 0.02).name('CPT 射击间隔 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleCptReloadTime', 0.5, 4.0, 0.1).name('CPT 换弹时长 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleCptSuppressBias', -60, 60, 1).name('CPT 压制倾向');
  fCombatRoles.add(CONFIG.combat, 'roleSctSpeedMult', 0.5, 1.5, 0.02).name('SCT 移速倍率');
  fCombatRoles.add(CONFIG.combat, 'roleSctFireCd', 0.1, 1.5, 0.02).name('SCT 射击间隔 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleSctReloadTime', 0.5, 4.0, 0.1).name('SCT 换弹时长 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleSctSuppressBias', -60, 60, 1).name('SCT 压制倾向');
  fCombatRoles.add(CONFIG.combat, 'roleRflSpeedMult', 0.5, 1.5, 0.02).name('RFL 移速倍率');
  fCombatRoles.add(CONFIG.combat, 'roleRflFireCd', 0.1, 1.5, 0.02).name('RFL 射击间隔 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleRflReloadTime', 0.5, 4.0, 0.1).name('RFL 换弹时长 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleRflSuppressBias', -60, 60, 1).name('RFL 压制倾向');
  fCombatRoles.add(CONFIG.combat, 'roleHvySpeedMult', 0.5, 1.5, 0.02).name('HVY 移速倍率');
  fCombatRoles.add(CONFIG.combat, 'roleHvyFireCd', 0.1, 1.5, 0.02).name('HVY 射击间隔 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleHvyReloadTime', 0.5, 4.0, 0.1).name('HVY 换弹时长 (s)');
  fCombatRoles.add(CONFIG.combat, 'roleHvySuppressBias', -60, 60, 1).name('HVY 压制倾向');
  fCombatRoles.close();
  fCombat.close();
  const fDecal = fImpact.addFolder('弹孔与命中余晖 (Decal)');
  fDecal.add(CONFIG.impact, 'decalGlowEnabled').name('命中余晖圆点开关');
  fDecal.add(CONFIG.impact, 'bloodSplatterEnabled').name('场景血迹残留开关').onChange((v) => {
    if (!v) decals.clearBloodSplatter();
  });
  fDecal.add(CONFIG.impact, 'decalGlowFloor').name('地面命中余晖');
  fDecal.add(CONFIG.impact, 'decalGlowWall').name('墙面命中余晖');
  fDecal.add(CONFIG.impact, 'decalGlowTarget').name('钢靶躯干命中余晖');
  fDecal.add(CONFIG.impact, 'decalGlowHead').name('钢靶头部命中余晖');
  fDecal.add(CONFIG.impact, 'decalGlowDurationMs', 0, 3000, 10).name('余晖时长 (ms)');
  fDecal.add(CONFIG.impact, 'decalHeatStep', 0.05, 1.0, 0.05).name('连续命中升温步长');
  fDecal.add(CONFIG.impact, 'decalGlowSize', 0.1, 1.5, 0.05).name('余晖圆点尺寸');
  fDecal.add(CONFIG.impact, 'decalGlowIntensity', 0.1, 5.0, 0.1).name('余晖亮度倍率');
  fDecal.addColor(CONFIG.impact, 'decalGlowColorStart').name('余晖初始热色');
  fDecal.addColor(CONFIG.impact, 'decalGlowColorEnd').name('余晖衰减末色');
  fDecal.add(CONFIG.impact, 'decalFloorSize', 0.04, 0.4, 0.01).name('地面弹孔尺寸 (m)');
  fDecal.add(CONFIG.impact, 'decalFloorOpacity', 0.1, 1.0, 0.05).name('地面弹孔不透明度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalFloorCrack', 0, 2.0, 0.05).name('地面裂纹强度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalWallSize', 0.04, 0.4, 0.01).name('墙面弹孔尺寸 (m)');
  fDecal.add(CONFIG.impact, 'decalWallOpacity', 0.1, 1.0, 0.05).name('墙面弹孔不透明度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalWallCrack', 0, 2.0, 0.05).name('墙面裂纹强度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalTargetSize', 0.04, 0.4, 0.01).name('钢靶躯干尺寸 (m)');
  fDecal.add(CONFIG.impact, 'decalTargetOpacity', 0.1, 1.0, 0.05).name('钢靶躯干不透明度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalTargetScorch', 0, 2.0, 0.05).name('钢靶躯干炭黑强度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalTargetScorchRadius', 0.4, 2.0, 0.05).name('钢靶躯干炭黑半径').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'visorCaliberMm', 3, 15, .5).name('面罩弹痕口径 (mm)');
  fDecal.add(CONFIG.impact, 'decalHeadSize', 0.04, 0.4, 0.01).name('钢靶头部尺寸 (m)');
  fDecal.add(CONFIG.impact, 'decalHeadOpacity', 0.1, 1.0, 0.05).name('钢靶头部不透明度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalHeadScorch', 0, 2.0, 0.05).name('钢靶头部炭黑强度').onChange(decals.refreshDecalTextures);
  fDecal.add(CONFIG.impact, 'decalHeadScorchRadius', 0.4, 2.0, 0.05).name('钢靶头部炭黑半径').onChange(decals.refreshDecalTextures);
  fDecal.close();
  fImpact.close();

  // ==== SECTION: 预设切换 / 导入导出 / 面板按钮 ====
  function refreshGui() {
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }

  function switchPreset(label) {
    if (!PRESETS[label] || label === activePreset) return;
    // 切换前先把当前面板改动存回原预设
    PRESETS[activePreset] = structuredClone(CONFIG);
    selectPreset(label);
    presetState.preset = label;
    deepAssign(CONFIG, structuredClone(PRESETS[label]));
    syncApproachViews();
    applyRecoilEnabled();
    applyViewmodelRecoilEnabled();
    refreshGui();
    viewModel.applyHoloRingDist();
    viewModel.applySightHeight();
    viewModel.applyHoloStyle();
    viewModel.applyReticleMode();
    viewModel.applyPivotIndicator();
    steel.setSteelTargetsVisible(CONFIG.dummy ? CONFIG.dummy.showSteelTargets : true);
    applyDeliveryMode();
    ragdoll.applyDummyHitboxVisuals();
    ragdoll.applyDummyScale();
    ragdoll.resetAllDummies();
    redrawCurves();
    saveConfig();
    feedback.showToast(`已切换预设：${label}`);
  }

  async function copyText(text, okMessage) {
    try {
      await navigator.clipboard.writeText(text);
      feedback.showToast(okMessage);
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); feedback.showToast(okMessage); }
      catch (e) { feedback.showToast('复制失败，请检查浏览器权限'); }
      ta.remove();
    }
  }

  async function readClipboardText() {
    try {
      return await navigator.clipboard.readText();
    } catch (e) {
      return '';
    }
  }

  function openImportDialog(prefill) {
    importTextEl.value = prefill || '';
    importModalEl.classList.remove('hidden');
    setTimeout(() => importTextEl.focus(), 0);
  }

  function closeImportDialog() {
    importModalEl.classList.add('hidden');
  }

  function parseImportedBundle(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      throw new Error('JSON 解析失败');
    }
    if (!data || typeof data !== 'object' ||
        !data.presets || typeof data.presets !== 'object' ||
        Array.isArray(data.presets)) {
      throw new Error('缺少 presets 字段');
    }

    const next = {};
    let known = 0;
    for (const label of PRESET_LABELS) {
      next[label] = structuredClone(FACTORY_PRESETS[label]);
      const saved = data.presets[label];
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        mergeSavedConfig(next[label], saved);
        known++;
      }
    }
    if (!known) throw new Error('没有可识别的预设');

    return {
      presets: next,
      active: PRESET_LABELS.includes(data.active) ? data.active : DEFAULT_PRESET
    };
  }

  function applyImportedBundle(raw) {
    let bundle;
    try {
      bundle = parseImportedBundle(raw);
    } catch (e) {
      feedback.showToast('导入失败：' + e.message);
      return false;
    }

    selectPreset(bundle.active, bundle.presets);
    presetState.preset = activePreset;
    deepAssign(CONFIG, structuredClone(PRESETS[activePreset]));
    syncApproachViews();
    applyRecoilEnabled();
    applyViewmodelRecoilEnabled();
    refreshGui();
    viewModel.applyHoloRingDist();
    viewModel.applySightHeight();
    viewModel.applyHoloStyle();
    viewModel.applyReticleMode();
    viewModel.applyPivotIndicator();
    steel.setSteelTargetsVisible(CONFIG.dummy ? CONFIG.dummy.showSteelTargets : true);
    applyDeliveryMode();
    ragdoll.applyDummyHitboxVisuals();
    ragdoll.applyDummyScale();
    ragdoll.resetAllDummies();
    redrawCurves();
    saveConfig();
    feedback.showToast(`已导入全部预设（当前：${activePreset}）`);
    return true;
  }

  const actions = {
    reset() {
      // 只重置当前预设到它的出厂值
      const factory = FACTORY_PRESETS[activePreset] || DEFAULT_CONFIG;
      deepAssign(CONFIG, structuredClone(factory));
      syncApproachViews();
      applyRecoilEnabled();
      applyViewmodelRecoilEnabled();
      refreshGui();
      viewModel.applyHoloRingDist();
      viewModel.applySightHeight();
      viewModel.applyHoloStyle();
      viewModel.applyReticleMode();
      viewModel.applyPivotIndicator();
      applyDeliveryMode();
      ragdoll.applyDummyHitboxVisuals();
      ragdoll.applyDummyScale();
      ragdoll.resetAllDummies();
      redrawCurves();
      saveConfig();
      feedback.showToast(`已重置预设：${activePreset}`);
    },
    copy() {
      copyText(JSON.stringify(CONFIG, null, 2), '当前预设 JSON 已复制到剪贴板');
    },
    exportAll() {
      // 导出全部预设，便于换浏览器 / 换设备后交回代码
      PRESETS[activePreset] = structuredClone(CONFIG);
      const payload = {
        kind: 'repechage-presets',
        version: 1,
        exportedAt: new Date().toISOString(),
        active: activePreset,
        presets: PRESETS
      };
      copyText(JSON.stringify(payload, null, 2), '全部预设 JSON 已复制到剪贴板');
    },
    async syncDefaults() {
      // 一键把当前浏览器内 6 套预设同步写回 config.js 与 guidelines/defaults.md（仅本地 dev-server 可用）
      PRESETS[activePreset] = structuredClone(CONFIG);
      const payload = {
        kind: 'repechage-presets',
        version: 1,
        exportedAt: new Date().toISOString(),
        active: activePreset,
        presets: PRESETS
      };
      try {
        const res = await fetch('/api/sync-defaults', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.status === 404 || res.status === 405 || res.status === 501) {
          actions.downloadAll();
          feedback.showToast('当前服务不支持直接写入，已改为下载 JSON，请双击 sync-defaults.bat 或用 host.bat 启动');
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          feedback.showToast(`同步失败：${data.error || res.statusText || '未知错误'}`);
          return;
        }
        // 同步更新内存中的出厂基准，避免未刷新前点「重置当前预设」仍回到旧值
        for (const label of Object.keys(PRESETS)) {
          if (FACTORY_PRESETS[label]) {
            deepAssign(FACTORY_PRESETS[label], structuredClone(PRESETS[label]));
          } else {
            FACTORY_PRESETS[label] = structuredClone(PRESETS[label]);
          }
        }
        if (PRESETS[DEFAULT_PRESET]) {
          deepAssign(DEFAULT_CONFIG, structuredClone(PRESETS[DEFAULT_PRESET]));
        }
        saveConfig();
        feedback.showToast(
          data.changed
            ? `已一键同步到源码默认值 (config.js & defaults.md，当前 ${payload.active})`
            : '源码默认值已是最新（已同步内存出厂基准）'
        );
      } catch {
        actions.downloadAll();
        feedback.showToast('未连接本地同步接口，已改为下载 JSON，请双击 sync-defaults.bat 或用 host.bat 启动');
      }
    },
    downloadAll() {
      // 直接下载全部预设 JSON，供 tools/sync-defaults.mjs 自动读取
      PRESETS[activePreset] = structuredClone(CONFIG);
      const payload = {
        kind: 'repechage-presets',
        version: 1,
        exportedAt: new Date().toISOString(),
        active: activePreset,
        presets: PRESETS
      };
      const stamp = payload.exportedAt.replace(/[:.]/g, '-');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `repechage-presets-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      feedback.showToast(`已请求下载全部预设（当前 ${payload.active}）· ${link.download}`);
    },
    async importAll() {
      // 优先从剪贴板一键导入；失败 / 为空时打开粘贴框
      const clip = (await readClipboardText()).trim();
      if (clip) {
        if (applyImportedBundle(clip)) return;
        openImportDialog(clip);
        return;
      }
      openImportDialog('');
    }
  };

  gui.add(actions, 'reset').name('重置当前预设 (Reset Preset)');
  gui.add(actions, 'copy').name('复制当前参数 (Copy Config JSON)');
  gui.add(actions, 'exportAll').name('导出全部预设 (Export All Presets)');
  const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
  if (isLocalHost) {
    gui.add(actions, 'syncDefaults').name('一键同步到源码默认 (Sync Defaults)');
  }
  gui.add(actions, 'downloadAll').name('下载全部预设 (Download All Presets)');
  gui.add(actions, 'importAll').name('导入全部预设 (Import All Presets)');

  function setupGuiSearch(rootGui) {
    const wrap = document.createElement('div');
    wrap.className = 'gui-search-wrap';
    wrap.innerHTML =
      '<input class="gui-search-input" type="text" placeholder="搜索参数 (中文名 / 变量名)..." />' +
      '<button class="gui-search-clear" type="button" title="清空">×</button>' +
      '<div class="gui-search-results"></div>';

    const childrenEl = rootGui.domElement.querySelector('.children');
    if (childrenEl) rootGui.domElement.insertBefore(wrap, childrenEl);
    else rootGui.domElement.appendChild(wrap);

    const input = wrap.querySelector('.gui-search-input');
    const clearBtn = wrap.querySelector('.gui-search-clear');
    const resultsEl = wrap.querySelector('.gui-search-results');

    ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'click'].forEach((ev) => {
      wrap.addEventListener(ev, (e) => e.stopPropagation());
    });

    function fuzzyScore(text, query) {
      const t = text.toLowerCase();
      const q = query.toLowerCase();
      const idx = t.indexOf(q);
      if (idx !== -1) return 1000 - idx;
      let qi = 0;
      let score = 0;
      let streak = 0;
      for (let i = 0; i < t.length && qi < q.length; i++) {
        if (t[i] === q[qi]) {
          qi++;
          streak++;
          score += 10 + streak * 2;
        } else {
          streak = 0;
        }
      }
      return qi === q.length ? score : -1;
    }

    function getFolderPath(ctrl) {
      const parts = [];
      let p = ctrl.parent;
      while (p && p !== rootGui) {
        if (p._title) parts.unshift(p._title);
        p = p.parent;
      }
      return parts.join(' > ');
    }

    function locateController(ctrl) {
      let p = ctrl.parent;
      while (p && p !== rootGui) {
        p.open();
        p = p.parent;
      }
      ctrl.domElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ctrl.domElement.classList.remove('gui-search-hit');
      void ctrl.domElement.offsetWidth;
      ctrl.domElement.classList.add('gui-search-hit');
      setTimeout(() => ctrl.domElement.classList.remove('gui-search-hit'), 1700);
      resultsEl.style.display = 'none';
    }

    function renderResults() {
      const q = input.value.trim();
      clearBtn.style.display = q ? 'inline-block' : 'none';
      if (!q) {
        resultsEl.style.display = 'none';
        resultsEl.innerHTML = '';
        return;
      }
      const ctrls = rootGui.controllersRecursive();
      const matches = [];
      for (const c of ctrls) {
        const name = String(c._name || '');
        const prop = String(c.property || '');
        const s1 = fuzzyScore(name, q);
        const s2 = fuzzyScore(prop, q);
        const score = Math.max(s1, s2);
        if (score >= 0) {
          matches.push({ ctrl: c, name, prop, path: getFolderPath(c), score });
        }
      }
      matches.sort((a, b) => b.score - a.score);
      const top = matches.slice(0, 20);
      resultsEl.innerHTML = '';
      if (top.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'gui-search-empty';
        empty.textContent = '无匹配参数';
        resultsEl.appendChild(empty);
      } else {
        top.forEach((m, i) => {
          const item = document.createElement('div');
          item.className = 'gui-search-item' + (i === 0 ? ' active' : '');
          const nameEl = document.createElement('div');
          nameEl.className = 'gs-name';
          nameEl.textContent = m.name;
          const metaEl = document.createElement('div');
          metaEl.className = 'gs-meta';
          metaEl.textContent = m.path ? `${m.prop} · ${m.path}` : m.prop;
          item.appendChild(nameEl);
          item.appendChild(metaEl);
          item.addEventListener('click', () => locateController(m.ctrl));
          resultsEl.appendChild(item);
        });
      }
      resultsEl.style.display = 'block';
    }

    input.addEventListener('input', renderResults);
    input.addEventListener('focus', () => {
      if (input.value.trim()) renderResults();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = resultsEl.querySelector('.gui-search-item');
        if (first) first.click();
      } else if (e.key === 'Escape') {
        resultsEl.style.display = 'none';
        input.blur();
      }
    });
    clearBtn.addEventListener('click', () => {
      input.value = '';
      renderResults();
      input.focus();
    });
    document.addEventListener('pointerdown', (e) => {
      if (!wrap.contains(e.target)) resultsEl.style.display = 'none';
    });
  }

  setupGuiSearch(gui);

  document.getElementById('im-read').addEventListener('click', async () => {
    const text = (await readClipboardText()).trim();
    if (text) importTextEl.value = text;
    else feedback.showToast('剪贴板为空或读取被拒绝');
  });
  document.getElementById('im-cancel').addEventListener('click', closeImportDialog);
  document.getElementById('im-apply').addEventListener('click', () => {
    if (applyImportedBundle(importTextEl.value)) closeImportDialog();
  });
  importModalEl.addEventListener('pointerdown', (e) => {
    if (e.target === importModalEl) closeImportDialog();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !importModalEl.classList.contains('hidden')) {
      closeImportDialog();
    }
  });

  // 任意调参控件变化时实时写回当前预设并持久化，同时保留控件已注册的 onChange 回调
  gui.controllersRecursive().forEach((c) => {
    if (typeof c.property === 'string' && c.property !== 'preset' && typeof c.object?.[c.property] !== 'function') {
      const prevOnChange = c._onChange;
      c.onChange((v) => {
        if (typeof prevOnChange === 'function') prevOnChange.call(c, v);
        saveConfig();
      });
    }
  });

  // 射速允许用数字框输入，但强制限制在 0.1 ~ 1200
  rpmController.onChange((v) => {
    const n = Number(v);
    const clamped = Number.isFinite(n) ? Math.min(1200, Math.max(0.1, n)) : 0.1;
    if (clamped !== n) {
      CONFIG.recoil.rpm = clamped;
      rpmController.updateDisplay();
    }
    saveConfig();
  });

  pivotIndicatorController.onChange(() => {
    viewModel.applyPivotIndicator();
    saveConfig();
  });
  sightHeightController.onChange(() => {
    viewModel.applySightHeight();
    saveConfig();
  });
  sightOffsetYC.onChange(() => {
    viewModel.applySightHeight();
    saveConfig();
  });
  sightOffsetZC.onChange(() => {
    viewModel.applySightHeight();
    saveConfig();
  });
  reticleModeController.onChange(() => {
    viewModel.applyReticleMode();
    saveConfig();
  });
  recoilEnabledController.onChange(() => {
    applyRecoilEnabled();
    saveConfig();
  });
  vmRecoilEnabledController.onChange(() => {
    applyViewmodelRecoilEnabled();
    saveConfig();
  });
  [posFuncC, rotFuncC].forEach((c) => {
    c.onChange(() => {
      syncApproachViews();
      refreshGui();
      saveConfig();
    });
  });
  [posAC, posBC, posCC].forEach((c) => {
    c.onChange(() => {
      writeApproachParams('pos', currentApproachFunc('pos'), approachViewPos);
      saveConfig();
    });
  });
  [rotAC, rotBC, rotCC].forEach((c) => {
    c.onChange(() => {
      writeApproachParams('rot', currentApproachFunc('rot'), approachViewRot);
      saveConfig();
    });
  });
  [
    holoRingSizeC, holoRingThickC, holoDotSizeC,
    holoCrossModeC, holoCrossLengthC, holoCrossThickC
  ].forEach((c) => {
    c.onChange(() => {
      viewModel.applyHoloStyle();
      saveConfig();
    });
  });
  viewModel.applyPivotIndicator();

  /* ---------------- 控件悬浮代码名 ---------------- */
  function codeNameForController(c) {
    const prop = c.property;
    if (typeof prop !== 'string' || !prop) return null;
    if (c.object === CONFIG.move) return `CONFIG.move.${prop}`;
    if (c.object === CONFIG.aim) return `CONFIG.aim.${prop}`;
    if (c.object === CONFIG.recoil) return `CONFIG.recoil.${prop}`;
    if (c.object === CONFIG.viewmodel) return `CONFIG.viewmodel.${prop}`;
    if (c.object === CONFIG.audio) return `CONFIG.audio.${prop}`;
    if (c.object === CONFIG.impact) return `CONFIG.impact.${prop}`;
    if (c.object === approachViewPos) {
      return `CONFIG.viewmodel.${approachParamPrefix('pos', currentApproachFunc('pos'))}${prop.toUpperCase()}`;
    }
    if (c.object === approachViewRot) {
      return `CONFIG.viewmodel.${approachParamPrefix('rot', currentApproachFunc('rot'))}${prop.toUpperCase()}`;
    }
    if (c.object === presetState) return `presetState.${prop}`;
    if (c.object === actions) return `actions.${prop}`;
    return null;
  }

  function setupCodeNameTooltips() {
    const tip = document.getElementById('code-name-tip');
    if (!tip) return;
    const hide = () => tip.classList.remove('show');
    const show = (controller, event) => {
      const name = codeNameForController(controller);
      if (!name) {
        hide();
        return;
      }
      tip.textContent = name;
      tip.classList.add('show');
      const w = tip.offsetWidth;
      const h = tip.offsetHeight;
      let x = event.clientX - w - 14;
      if (x < 8) x = event.clientX + 14;
      let y = event.clientY + 12;
      if (y + h > window.innerHeight - 8) y = event.clientY - h - 12;
      tip.style.left = Math.max(8, x) + 'px';
      tip.style.top = Math.max(8, y) + 'px';
    };
    gui.controllersRecursive().forEach((controller) => {
      if (!controller.domElement) return;
      controller.domElement.addEventListener('mouseenter', (event) => show(controller, event));
      controller.domElement.addEventListener('mousemove', (event) => {
        if (tip.classList.contains('show')) show(controller, event);
      });
      controller.domElement.addEventListener('mouseleave', hide);
    });
  }
  setupCodeNameTooltips();

  /* ---------------- 后坐力曲线编辑器（关键帧） ---------------- */
  function setupCurveEditor(folder) {
    const wrap = document.createElement('div');
    wrap.className = 'curve-editor';

    const canvases = {};
    [
      ['vertCurve', '垂直后坐倍率', '#ffb35c'],
      ['horizCurve', '水平后坐倍率', '#6fd3ff']
    ].forEach(([key, label, color]) => {
      const block = document.createElement('div');
      block.className = 'curve-block';

      const title = document.createElement('div');
      title.className = 'curve-title';
      title.textContent = label;

      const canvas = document.createElement('canvas');
      canvas.className = 'curve-canvas';
      canvas.width = 288;
      canvas.height = 118;

      const hint = document.createElement('div');
      hint.className = 'curve-hint';
      hint.textContent = '左键添加/拖动关键帧 · 右键删除';

      block.append(title, canvas, hint);
      wrap.appendChild(block);
      canvases[key] = canvas;
      bindCurveCanvas(canvas, key, color);
    });

    (folder.$children || folder.domElement).appendChild(wrap);
    curveCanvases = canvases;
    redrawCurves();
  }

  function bindCurveCanvas(canvas, key, color) {
    let dragging = null;
    const W = canvas.width;
    const H = canvas.height;

    const local = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (W / Math.max(1, r.width)),
        y: (e.clientY - r.top) * (H / Math.max(1, r.height))
      };
    };
    const clampT = (x) => Math.min(RECOIL_CURVE_MAX, Math.max(0, x / W * RECOIL_CURVE_MAX));
    const vRange = CURVE_V_MAX - CURVE_V_MIN;
    const clampV = (y) => Math.min(CURVE_V_MAX, Math.max(CURVE_V_MIN, CURVE_V_MAX - (y / H) * vRange));
    const px = (t) => t / RECOIL_CURVE_MAX * W;
    const py = (v) => (CURVE_V_MAX - v) / vRange * H;

    const pointAt = (x, y) => {
      let found = null;
      let best = 10;
      for (const p of CONFIG.recoil[key]) {
        const dist = Math.hypot(px(p.t) - x, py(p.v) - y);
        if (dist <= best) { best = dist; found = p; }
      }
      return found;
    };

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const { x, y } = local(e);
      const pts = CONFIG.recoil[key];
      let p = pointAt(x, y);
      if (!p) {
        p = { t: clampT(x), v: clampV(y) };
        pts.push(p);
        pts.sort((a, b) => a.t - b.t);
      }
      dragging = p;
      redrawCurves();
      saveConfig();
    });

    canvas.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const { x, y } = local(e);
      dragging.t = clampT(x);
      dragging.v = clampV(y);
      CONFIG.recoil[key].sort((a, b) => a.t - b.t);
      redrawCurves();
      saveConfig();
    });

    const stopDrag = () => { dragging = null; };
    canvas.addEventListener('mouseup', stopDrag);
    canvas.addEventListener('mouseleave', stopDrag);

    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const { x, y } = local(e);
      const pts = CONFIG.recoil[key];
      if (pts.length <= 1) return;
      const p = pointAt(x, y);
      if (!p) return;
      const idx = pts.indexOf(p);
      if (idx >= 0) pts.splice(idx, 1);
      if (!pts.length) pts.push({ t: 0, v: 1 });
      redrawCurves();
      saveConfig();
    });
  }

  function redrawCurves() {
    if (!curveCanvases) return;
    drawCurveCanvas(curveCanvases.vertCurve, 'vertCurve', '#ffb35c');
    drawCurveCanvas(curveCanvases.horizCurve, 'horizCurve', '#6fd3ff');
  }

  function drawCurveCanvas(canvas, key, color) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const vRange = CURVE_V_MAX - CURVE_V_MIN;
    const yOf = (v) => (CURVE_V_MAX - v) / vRange * H;
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(6, 12, 20, 0.55)';
    ctx.fillRect(0, 0, W, H);

    // 网格：横轴 250ms，纵轴 1.0
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(140, 180, 220, 0.12)';
    for (let t = 0; t <= RECOIL_CURVE_MAX; t += 250) {
      const x = t / RECOIL_CURVE_MAX * W;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let v = CURVE_V_MIN; v <= CURVE_V_MAX; v += 1) {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // 0 基准
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath(); ctx.moveTo(0, yOf(0)); ctx.lineTo(W, yOf(0)); ctx.stroke();

    // +1 / -1 两条标定线
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.beginPath(); ctx.moveTo(0, yOf(1)); ctx.lineTo(W, yOf(1)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, yOf(-1)); ctx.lineTo(W, yOf(-1)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(230, 240, 250, 0.55)';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('+1', W - 4, yOf(1) - 3);
    ctx.fillText('-1', W - 4, yOf(-1) + 10);

    const pts = CONFIG.recoil[key];
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x++) {
      const t = x / W * RECOIL_CURVE_MAX;
      const v = sampleRecoilCurve(pts, t);
      const y = yOf(v);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    for (const p of pts) {
      const x = p.t / RECOIL_CURVE_MAX * W;
      const y = yOf(p.v);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0b1118';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
}
