import * as THREE from 'three';

/* =====================================================================
   1. 全局配置（唯一数据源）
   ===================================================================== */
// ==== SECTION: 配置默认值 DEFAULT_CONFIG / 预设 ====
const DEFAULT_CONFIG = {
  move: {
    walkSpeed: 6.5, // m/s
    crouchSpeed: 3.2, // m/s
    adsSpeedMult: 0.65, // 开镜移速倍率
    firingMovePenalty: 30, // 开火时移速惩罚（减少的百分比，0-100）
    firingMovePenaltyDuration: 250, // 开火惩罚持续时间（ms）
    accel: 65, // 起步加速度
    friction: 11, // 地面摩擦力（高摩擦保证急停干脆）
    standHeight: 1.83, // 站立相机高度
    crouchHeight: 1.1, // 下蹲相机高度
    crouchLerpSpeed: 14, // 下蹲过渡速度（旧配置兼容）
    crouchDownSpeed: 14, // 下蹲过渡速度 (1/s)
    crouchUpSpeed: 9.5, // 起身过渡速度 (1/s)
    standUpAccelMult: 0.65, // 起身过渡期移动加速度倍率
    sprintSpeed: 9.2, // 疾跑移速 (m/s)
    sprintAccel: 22, // 走→疾跑加速度 (m/s²)
    sprintTransitionSpeed: 8.5, // 疾跑收枪/起手过渡速度 (1/s)
    sprintToFireDelayMs: 140, // 疾跑切开火/开镜起手延迟 (ms)
    sprintBobAmpMult: 2.2, // 疾跑枪模摆动幅度倍率
    sprintBobFreqMult: 1.45, // 疾跑枪模摆动频率倍率
    strafeTiltMax: 0, // 左右平移相机 Z 轴倾斜弧度 (~1.15°)
    strafeTiltSpeed: 10
  },
  aim: {
    hipSensitivity: 0.0011, // 基础鼠标灵敏度 (rad/px)
    hipFov: 95,
    adsFov: 45,
    adsLerpSpeed: 10, // 开镜速度（基准）
    adsRaiseSpeedMult: 1, // 开镜（抬枪）速度倍率
    adsLowerSpeedMult: 1, // 关镜（收枪）速度倍率
    adsFastSpeedMult: 2.518, // 快速段速度倍率
    adsSlowSpeedMult: 0.696, // 慢速段速度倍率
    adsSegmentPos: 0.7, // 快速段结束位置（0-1，开镜/关镜对称）
    adsMode: "toggle", // 开镜模式：hold = 按住右键，toggle = 按一下切换
    holoFollowsBullet: true, // false = 子弹追全息准星；true = 开镜时全息准星追弹着点（腰射不变）
    holoBulletFollow: 1, // 全息准星跟随权重：默认模式=子弹追瞄点；跟随模式=准星追弹着点 (0 = 枪身, 1 = 完全跟随)
    impactFollowScreen: 1, // 弹着点跟随屏幕中心权重：0 = 枪身枪管, 1 = 屏幕中心
    centerOffsetPitchRatio: 0.382, // 中心点偏移：俯仰比例（viewmodel 俯仰 → 弹着点 NDC）
    centerOffsetRollRatio: 0.009, // 中心点偏移：滚转比例（viewmodel 滚转 → 弹着点 NDC）
    centerOffsetPitchAttackTime: 30, // 中心点偏移：俯仰启动时长 (ms)
    centerOffsetRollAttackTime: 30, // 中心点偏移：滚转启动时长 (ms)
    centerOffsetReturnTime: 217, // 中心点偏移回归时长 (ms)
    hipBulletFollow: 0, // 腰射时子弹跟随枪体指向的权重 (0 = 纯屏幕中心, 1 = 100% 跟随)
    spreadHorizontal: 0.976, // 水平散布角（椭圆锥半角，度；0 = 无散布）
    spreadVertical: 0.803, // 垂直散布角（椭圆锥半角，度；0 = 无散布）
    spreadAdsMult: 0.126, // 开镜固定散布倍率
    spreadApproachA: 7.813, // 腰射散布指数逼近：增长系数 a
    spreadApproachB: 0.01, // 腰射散布指数逼近：起始倍率 b
    spreadApproachC: 1.236, // 腰射散布指数逼近：增长幅度 c
    holoRingDist: 60, // 全息外圈成像距离 (m)，调整时按比例缩放保持视觉大小
    holoRingSize: 1.6, // 外圈大小倍率
    holoRingThickness: 12, // 外圈厚度（贴图线宽）
    holoDotSize: 0.8, // 红点大小倍率
    holoCrossMode: "outward", // 十字位置：center = 中点在环上；outward = 从环向外；inward = 从环向内
    holoCrossLength: 38, // 十字线段总长度（贴图像素单位）
    holoCrossThickness: 12, // 十字厚度
    useModelReticle: false, // true = 使用 GLB 自带镜片与分化；false = 使用页面可调分化
    showImpactPoint: false, // 显示实际落点指示器（准星上的红点）
    showCenterCross: false // 显示屏幕中心空心十字
  },
  recoil: {
    enabled: true, // 总开关：视角后坐
    rpm: 600, // 射速 (发/分钟)
    fireMode: "auto", // 开火模式：auto = 按住连发，semi = 每次点击一发
    firstShotMult: 1, // 首发射击后坐力倍率
    verticalKick: 0.005, // 单发垂直上跳 (rad)
    verticalRandom: 0.00015, // 垂直随机量 (rad，叠加在 verticalKick 上)
    horizontalRange: 0, // 单发水平随机偏移幅度 (rad)
    horizontalFixed: -0.007, // 固定水平后坐 (rad，带符号)
    kickSnappiness: 25, // 后坐力注入速度（越大越脆）
    recoveryDelay: 160, // 停火后开始回正的延迟 (ms)
    recoverySpeed: 11.5, // 单段自动回正速度
    twoStageRecovery: true, // 启用视角二段回正
    recoveryFastRatio: 0.81, // 快速段比例 (0..1)
    recoveryFastSpeed: 14, // 快速段回正速度 (1/s)
    recoverySlowSpeed: 3.8, // 缓慢段回正速度 (1/s)
    slowStartMode: "fastTimer", // 慢速段起点：fastEnd / fastTimer / fastRatio
    slowStartTimer: 260, // fastTimer 模式：快速段计时 (ms)
    slowStartRatio: 0.7, // fastRatio 模式：快速段完成比例 (0..1)
    slowDelay: 0, // 慢速段独立延迟 (ms)
    crouchMult: 0.8, // 下蹲后坐力倍率
    adsMult: 0.8, // 开镜后坐力倍率
    smoothingEnabled: false, // 跟枪减抖总开关（false = 关闭机制）
    smoothingThreshold: 4, // 鼠标横向移动 px/帧 超过此值时触发跟枪减抖
    smoothingMult: 1, // 触发跟枪减抖时的水平后坐力倍率
    curveStep: 50, // 每次开火增加的开火时间 (ms)
    curveDecay: 2000, // 不开火时每秒减少的开火时间 (ms/s)
    vertCurve: [ // 垂直后坐倍率曲线（开火时间 ms → 倍率，标准值 ±1）
      { t: 0, v: 1.858629 },
      { t: 241.504876, v: 1.308168 },
      { t: 441.747581, v: 1.6641 },
      { t: 601.941746, v: 0.748846 },
      { t: 785.497559, v: 1.05393 },
      { t: 999.0897781073149, v: 1.3081675384004239 }
    ],
    horizCurve: [ // 水平后坐倍率曲线
      { t: 0, v: -0.293527 },
      { t: 71.29857610415456, v: -0.12249445511122925 },
      { t: 174.75730726278036, v: 0.7326670501191739 },
      { t: 331.61409321295497, v: 0.6309721348649364 },
      { t: 508.49514970996034, v: -0.039290088718220595 },
      { t: 605.2791240196425, v: -0.7835114042637707 },
      { t: 685.3762062069657, v: -0.020799539856991345 },
      { t: 868.9320195529148, v: 0.2842852059057206 },
      { t: 992.4150212583714, v: -0.12249445511122925 }
    ]
  },
  viewmodel: {
    recoilEnabled: true, // 总开关：枪模后坐
    accumulateRecoil: true, // 累计枪模后坐：包络不变，包络逼近改为累计偏移
    viewmodelPosX: -0.13, // 腰射枪模位置偏移 X (m)
    viewmodelPosY: 0.044, // 腰射枪模位置偏移 Y (m)
    viewmodelPosZ: 0.174, // 腰射枪模位置偏移 Z (m)
    viewmodelAdsPosX: 0, // 开镜枪模位置偏移 X (m)
    viewmodelAdsPosY: 0, // 开镜枪模位置偏移 Y (m)
    viewmodelAdsPosZ: 0.13, // 开镜枪模位置偏移 Z (m)
    visualRotPitch: 0, // 枪模纯视觉俯仰旋转 (°)，不影响腰射/弹道朝向
    visualRotYaw: 0, // 枪模纯视觉偏航旋转 (°)，不影响腰射/弹道朝向
    visualRotRoll: 0, // 枪模纯视觉滚转旋转 (°)，不影响腰射/弹道朝向
    visualRotAdsReset: true, // 开镜时纯视觉旋转平滑归零
    showHands: true, // 显示第一人称双手（左手握垂直握把，右手握扳机握把）
    handScale: 1.35, // 手掌与手指缩放倍率
    armScale: 1.25, // 手臂粗细缩放倍率
    leftArmOriginX: -0.55, // 左臂起始点 X (m)
    leftArmOriginY: -0.1, // 左臂起始点 Y (m)
    leftArmOriginZ: 0.58, // 左臂起始点 Z (m)
    leftHandOffsetX: -0.004, // 左手位置偏移 X (m)
    leftHandOffsetY: 0.01, // 左手位置偏移 Y (m)
    leftHandOffsetZ: -0.122, // 左手位置偏移 Z (m)
    rightArmOriginX: 0.29, // 右臂起始点 X (m)
    rightArmOriginY: -0.03, // 右臂起始点 Y (m)
    rightArmOriginZ: 0.42, // 右臂起始点 Z (m)
    rightHandOffsetX: 0, // 右手位置偏移 X (m)
    rightHandOffsetY: 0, // 右手位置偏移 Y (m)
    rightHandOffsetZ: 0, // 右手位置偏移 Z (m)
    kickX: 0, // 枪身后座位移 X (m)
    kickY: 0, // 枪身后座位移 Y (m)
    kickZ: 0.0432, // 枪身后座位移 Z (m)
    viewmodelKickXMult: 0.067, // 位移 X 独立倍率
    viewmodelKickYMult: 0.067, // 位移 Y 独立倍率
    viewmodelKickZMult: 0.4, // 位移 Z 独立倍率
    randomKickX: 0.0004, // 位移随机范围 X (m/发，±)
    randomKickY: 0.0017, // 位移随机范围 Y (m/发，±)
    randomKickZ: 0.0036, // 位移随机范围 Z (m/发，±)
    kickPitch: 0.11, // 枪体俯仰后座 (rad，向上)
    kickYaw: 0.0162, // 枪体偏航后座 (rad，随机左右)
    kickRoll: 0.0263, // 枪体滚转后座 (rad，随机左右)
    viewmodelRecoilMult: 0.1, // 其余后坐力倍率（旋转与随机漂移）
    randomPitch: 0.0025, // 俯仰随机扰动范围 (rad/发，累积不回归)
    randomYaw: 0.0012, // 偏航随机扰动范围 (rad/发)
    randomRoll: 0.0017, // 滚转随机扰动范围 (rad/发)
    kickTime: 70, // 旋转后座上升（到达峰值）用时 (ms)
    returnTime: 220, // 旋转后座回归零位用时 (ms)
    kickTimePos: 40, // 位移后座上升（到达峰值）用时 (ms)
    returnTimePos: 290, // 位移后座回归零位用时 (ms)
    envelopeRetargetRatio: 1, // 开火时旧包络终点移到新包络时长的比例 (0-3，>1 = 向前延长)
    envelopeRetargetPos: true, // 位移：开火时重绘旧包络终点
    envelopeRetargetRot: true, // 旋转：开火时重绘旧包络终点
    envelopeApproachPos: true, // 位移：启用包络逼近
    envelopeApproachRot: true, // 旋转：启用包络逼近
    envelopeApproachFuncPos: "指数逼近", // 位移逼近函数
    envelopeApproachFuncRot: "指数逼近", // 旋转逼近函数
    envelopeApproachPosF1A: 1, // 位移 倒数逼近 增长系数 a
    envelopeApproachPosF1B: 0, // 位移 倒数逼近 起始倍率 b
    envelopeApproachPosF1C: 1, // 位移 倒数逼近 增长幅度 c
    envelopeApproachPosF2A: 4.785, // 位移 指数逼近 增长系数 a
    envelopeApproachPosF2B: 0.328, // 位移 指数逼近 起始倍率 b
    envelopeApproachPosF2C: 1.648, // 位移 指数逼近 增长幅度 c
    envelopeApproachRotF1A: 10, // 旋转 倒数逼近 增长系数 a
    envelopeApproachRotF1B: 0.2, // 旋转 倒数逼近 起始倍率 b
    envelopeApproachRotF1C: 5, // 旋转 倒数逼近 增长幅度 c
    envelopeApproachRotF2A: 5.405, // 旋转 指数逼近 增长系数 a
    envelopeApproachRotF2B: 0.238, // 旋转 指数逼近 起始倍率 b
    envelopeApproachRotF2C: 1.107, // 旋转 指数逼近 增长幅度 c
    envelopeApproachDecayTime: 400, // 停火后 x 线性降到 0 的用时 (ms)
    approachTwoStage: false, // 包络逼近 x 二段回正（关闭 = 按 decayTime 线性）
    approachFastRatio: 0.3, // 快速段结束时的剩余比例（相对本次衰减起始 x）
    approachFastSpeedMult: 3, // 快速段速度倍率（相对 decayTime 基准）
    approachSlowSpeedMult: 0.5, // 慢速段速度倍率（相对 decayTime 基准）
    recenterDelay: 0, // 停火后开始单段 drift 回正的延迟 (ms)
    twoStageRecovery: false, // 启用枪模二段回正（总开关）
    twoStageRecoveryPos: false, // 位移二段回正（受总开关约束）
    twoStageRecoveryRot: false, // 旋转二段回正（受总开关约束）
    vmPosTailMode: "fastTimer", // 位移尾段起点：fastEnd / fastTimer / fastRatio
    vmPosTailTimer: 90, // 位移 fastTimer 计时 (ms)
    vmPosTailRatio: 0.844, // 位移 fastRatio：当前值 / 本发峰值
    vmPosTailSpeed: 0.2, // 位移尾段固定速度 (m/s)
    vmRotTailMode: "fastTimer", // 旋转尾段起点：fastEnd / fastTimer / fastRatio
    vmRotTailTimer: 60, // 旋转 fastTimer 计时 (ms)
    vmRotTailRatio: 0.195, // 旋转 fastRatio：当前值 / 本发峰值
    vmRotTailSpeed: 1.06, // 旋转尾段固定速度 (rad/s)
    adsKickScale: 0.46, // ADS 时枪模扰动保留比例（瞄具回中，仅留微小扰动）
    swayAmount: 0.0002, // 甩枪惯性幅度
    swayRotAmount: 0.0006, // 甩枪时枪模的偏转角幅度（带动机瞄在画面内偏转）
    swayMax: 0.04, // 甩枪最大偏移
    bobFreq: 10, // 步频晃动频率
    bobAmp: 0.003, // 步频晃动幅度
    bobLength: 1.15, // 步频长度（周期倍率，越大摆动越慢）
    pivotPitchX: 0, // 俯仰（X 轴）旋转中心 ΔX（m，0 = 护木轴）
    pivotPitchY: -0.035, // 俯仰（X 轴）旋转中心 ΔY（m）
    pivotPitchZ: 0.47, // 俯仰（X 轴）旋转中心 ΔZ（m）
    pivotYawX: 0, // 偏航（Y 轴）旋转中心 ΔX（m）
    pivotYawY: 0.04, // 偏航（Y 轴）旋转中心 ΔY（m）
    pivotYawZ: 0.3, // 偏航（Y 轴）旋转中心 ΔZ（m）
    pivotRollX: 0, // 滚转（Z 轴）旋转中心 ΔX（m）
    pivotRollY: 0.055, // 滚转（Z 轴）旋转中心 ΔY（m）
    pivotRollZ: -0.095, // 滚转（Z 轴）旋转中心 ΔZ（m）
    showPivot: false, // 显示三个后坐力旋转中心（开启时枪体半透明）
    sightHeight: 0.068, // 瞄准镜基准高度（枪模局部 y；原生镜片中心 0.0605）
    sightOffsetY: 0, // 瞄准镜 Y 偏移 (m)
    sightOffsetZ: -0.018, // 瞄准镜 Z 偏移 (m)
    viewmodelFov: 68, // 独立枪模 FOV（不受世界相机 FOV 影响）
    fovPunch: 0.5, // 开火瞬间 FOV 扩张度数
    barrelHeatColorLow: "#130401", // 枪管初热颜色（暗红）
    barrelHeatColorMid: "#3c0801", // 枪管中热颜色（红）
    barrelHeatColorHigh: "#85050b", // 枪管高热颜色（亮橙）
    barrelHeatIntensity: 1.15, // 枪管红热自发光强度
    barrelHeatPerShot: 0.015, // 每发开火升温速率
    barrelHeatCoolRate: 0.3, // 枪管降温速率倍率
    barrelHeatCenter: 0.04, // 枪管升温中心位置 (0=护木后段, 1=枪管前端)
    barrelHeatGrad: 0.7, // 枪管位置渐变硬度 (0=整体同时渐变, 越大中心与边缘反差越硬)
    brakeHeatColorLow: "#180401", // 止退器初热颜色（暗红）
    brakeHeatColorMid: "#440a03", // 止退器中热颜色（红）
    brakeHeatColorHigh: "#800000", // 止退器高热颜色（亮橙）
    brakeHeatIntensity: 1.15, // 止退器红热自发光强度
    brakeHeatPerShot: 0.015, // 止退器每发升温速率
    brakeHeatCoolRate: 0.25, // 止退器降温速率倍率
    brakeHeatCenter: 1, // 止退器升温中心位置 (0=后端, 1=前端)
    brakeHeatGrad: 0.05 // 止退器位置渐变硬度 (0=整体同时无硬性过渡渐变, 越大越集中/硬)
  },
  audio: {
    soundPack: "snake_556", // 音效包：snake_556 (Snake 5.56 方案A) / sonniss_hk416 (Pole Position HK416)
    shotEnabled: true, // 枪声总开关
    shotVolume: 1, // 枪声总音量倍率 0-1
    mainShotEnabled: true, // 主枪声层开关
    mainShotVolume: 0.65, // 主枪声层音量倍率 0-2
    mainShotLowShelfDb: 3.5, // 主枪声低频架式增益 (dB)
    mainShotDelayMs: 0, // 主枪声层延迟 (ms)
    tailEnabled: true, // 自然空间尾音层开关
    tailVolume: 0.85, // 自然尾音层音量倍率 0-2
    tailDelayMs: 0, // 自然尾音层延迟 (ms)
    subPunchEnabled: true, // 低频胸腔冲击层开关
    subPunchVolume: 0.6, // 低频冲击层音量倍率 0-2
    subPunchDelayMs: 45, // 低频冲击层延迟 (ms)
    boltFoleyEnabled: true, // 枪机运转 Foley 层开关
    boltFoleyVolume: 0.9, // 枪机 Foley 音量倍率 0-2
    boltFoleyDelayMs: 14, // 枪机 Foley 延迟 (ms)
    hitEnabled: true, // 普通命中音开关
    hitVolume: 0.3, // 普通命中音音量倍率 0-1.5
    headshotEnabled: true, // 爆头音开关
    headshotVolume: 0.5, // 爆头音音量倍率 0-1.5
    surfaceImpactEnabled: true, // 表面材质弹着音开关
    surfaceImpactVolume: 1, // 材质弹着总音量倍率 0-2
    impactMetalVolume: 0.8, // 钢靶金属弹着总音量 0-2
    impactMetalVol1: 1, // 钢靶音效 #1 音量 0-2
    impactMetalVol2: 1, // 钢靶音效 #2 音量 0-2
    impactMetalVol3: 1, // 钢靶音效 #3 音量 0-2
    impactMetalVol4: 1, // 钢靶音效 #4 音量 0-2
    impactMetalRing: 0.75, // 钢板共鸣/程序化混合强度 0-2
    impactArmorPlateVolume: 1, // 假人护甲插板/头甲表面音量 0-2
    impactConcreteVolume: 0.45, // 墙面/地面混凝土弹着总音量 0-2
    impactConcreteVol1: 0.95, // 混凝土音效 #1 音量 0-2
    impactConcreteVol2: 0.8, // 混凝土音效 #2 音量 0-2
    impactConcreteVol3: 0, // 混凝土音效 #3 音量 0-2
    ricochetVolume: 0.55, // 大角度跳弹音效音量 0-2
    impactDistanceDelay: true, // 弹着声速延迟开关
    hitComboPitch: true, // 连中音高递增开关
    killConfirmEnabled: false, // 击杀确认音开关
    killConfirmVolume: 0.6, // 击杀确认音量 0-1.5
    stunSoundEnabled: true, // 假人击晕音开关
    stunSoundVolume: 0.75, // 假人击晕音量 0-1.5
    armorSoundEnabled: true, // 护甲命中音开关
    armorSoundVolume: 0.25, // 护甲命中音量 0-1.5
    armorBreakSoundEnabled: true, // 破甲音开关
    armorBreakSoundVolume: 0.5, // 破甲音量 0-1.5
    hitDuckingEnabled: true, // 命中时枪声微避让开关
    hitDuckingAmount: 0.26 // 命中枪声微避让深度 0-0.6
  },
  impact: {
    particlesEnabled: true, // 受击粒子开关
    particleScale: 1.25, // 受击粒子强度倍率 0.2-2.5
    impactSparkScale: 0.5, // 火花数量倍率（金属基准，默认减半 0.5；非凯夫拉其他护甲为金属一半）
    particleDirLerp: 1, // 粒子迸发方向混合：0=纯法线，1=纯子弹入射反射角
    tracerEnabled: true, // 子弹曳光开关
    tracerInstant: false, // 曳光瞬间渲染开关 (false=按速度飞行, true=像 trail 一样瞬间渲染全段)
    tracerEveryN: 5, // 每 N 发出现曳光 1-5
    tracerSpeed: 890, // 曳光飞行速度 (m/s)
    tracerLength: 24, // 曳光长度 (m)
    tracerWidth: 0.024, // 曳光基准宽度 (m)
    tracerDistScale: 1.8, // 远距宽度补偿倍率
    tracerOpacity: 1, // 曳光不透明度 0.1-1.0
    tracerColor: "#da1010", // 曳光颜色
    tracerBrightness: 5.6, // 曳光亮度倍率 0.1-10.0
    tracerHaloMult: 2.2, // 曳光外层红晕宽度倍率 1.0-6.0
    tracerFadeMs: 0, // 命中后余晖衰减时长 (ms)
    bloomEnabled: true, // 后处理泛光开关
    bloomStrength: 0.55, // 泛光强度
    bloomRadius: 1.2, // 泛光半径
    bloomThreshold: 1.4, // 泛光阈值 (仅 HDR 自发光溢出)
    trailEnabled: true, // 全部子弹尾迹开关（独立于曳光）
    trailInstant: false, // 尾迹瞬间渲染开关 (true=瞬间全段, false=按速度飞行)
    trailSpeed: 720, // 尾迹飞行速度 (m/s)
    trailWidth: 0.012, // 尾迹基准宽度 (m)
    trailOpacity: 0.25, // 尾迹不透明度 0.05-1.0
    trailFadeMs: 600, // 尾迹消散时长 (ms)
    bulletEnabled: true, // 非曳光弹体条带开关（仅在非曳光发时生效）
    bulletInstant: false, // 弹体瞬间渲染开关
    bulletSpeed: 860, // 弹体飞行速度 (m/s)
    bulletLength: 10, // 弹体条带长度 (m, 0=无限长度)
    bulletWidth: 0.014, // 弹体基准宽度 (m)
    bulletDistScale: 1.6, // 弹体远距宽度补偿倍率
    bulletOpacity: 1, // 弹体不透明度 0.05-1.0
    bulletBrightness: 1.4, // 弹体亮度倍率 0.1-10.0
    bulletFadeMs: 0, // 弹体命中余晖 (ms)
    ricochetEnabled: true, // 大角度入射跳弹开关
    ricochetMinAngle: 60, // 跳弹最小入射角 (°)，与法线夹角 >= 此值触发跳弹
    targetBodyWidth: 0.85, // 靶子躯干宽度倍率
    targetBodyHeight: 0.8, // 靶子躯干高度倍率
    targetHeadSize: 0.85, // 靶子头部尺寸倍率
    movingTargetSlowMult: 0.6, // 移动靶命中后减速倍率 (0=刹停, 1=不减速)
    movingTargetSlowMs: 200, // 移动靶命中后 lingering 减速持续时长 (ms)
    decalGlowEnabled: true, // 弹孔命中余晖圆点开关
    decalGlowFloor: false, // 地面命中余晖开关
    decalGlowWall: false, // 墙面命中余晖开关
    decalGlowTarget: true, // 钢靶躯干命中余晖开关
    decalGlowHead: true, // 钢靶头部命中余晖开关
    decalGlowDurationMs: 1480, // 弹孔命中余晖时长 (ms)
    decalHeatStep: 0.3, // 连续命中同一点单发升温步长 (0.05-1.0)
    bloodSplatterEnabled: false, // 场景残留血渍开关（墙面/地面/掩体）
    decalGlowSize: 0.55, // 弹孔命中余晖圆点尺寸倍率
    decalGlowIntensity: 5, // 弹孔命中余晖亮度倍率
    decalGlowColorStart: "#e63a0f", // 弹孔命中余晖初始热色
    decalGlowColorEnd: "#b30000", // 弹孔命中余晖衰减余温色
    decalFloorSize: 0.15, // 地面弹孔基准尺寸 (m)
    decalFloorOpacity: 1, // 地面弹孔不透明度
    decalFloorCrack: 1, // 地面弹孔裂纹强度
    decalWallSize: 0.14, // 墙面弹孔基准尺寸 (m)
    decalWallOpacity: 1, // 墙面弹孔不透明度
    decalWallCrack: 1, // 墙面弹孔裂纹强度
    decalTargetSize: 0.11, // 钢靶躯干命中点基准尺寸 (m)
    decalTargetOpacity: 1, // 钢靶躯干命中点不透明度
    decalTargetScorch: 0.95, // 钢靶躯干周围炭黑强度
    decalTargetScorchRadius: 1.2, // 钢靶躯干周围炭黑扩散半径
    visorCaliberMm: 6, // 面罩弹痕视觉口径 (mm)
    decalHeadSize: 0.11, // 钢靶头部命中点基准尺寸 (m)
    decalHeadOpacity: 1, // 钢靶头部命中点不透明度
    decalHeadScorch: 1.15, // 钢靶头部周围炭黑强度
    decalHeadScorchRadius: 1, // 钢靶头部周围炭黑扩散半径
    hitmarkerEnabled: true, // 动态 Hitmarker 开关
    hitmarkerScale: 1, // Hitmarker 尺寸倍率 0.6-1.8
    hitmarkerKick: 1, // Hitmarker 弹射力度 0-2.0
    targetCombatEnabled: true, // 靶标血量与击倒开关
    targetInfiniteHp: true, // 钢靶无限血量（不倒下，仅受击倾倒回正）
    targetMaxHp: 100, // 靶标血量 30-300
    targetArmorPlates: 0, // 靶标护甲片数 0-3 (每片50)
    targetBodyDamage: 30, // 躯干单发伤害 10-100
    targetHeadMult: 1.7, // 爆头伤害倍率 1.0-3.0
    targetRespawnMs: 1500, // 靶标倒地复位时间 (ms)
    targetFlinchScale: 1, // 受击物理晃动幅度 0-2.5
    targetRightingStiffness: 180, // 钢靶回正刚度 40-400
    targetRightingDamping: 22, // 钢靶回正阻尼 4-60
    killPulseEnabled: true, // 击杀瞬间微脉冲开关
    killFovPulse: 0.45, // 击杀 FOV 脉冲 (°)
    showKillFeed: true // 极简靶场 TTK/击杀提示开关
  },
  dummy: {
    showSteelTargets: true, // 显示现有钢靶
    dummyShowBars: true, // 显示假人头顶双血条
    dummyShowHitboxes: false, // 显示略大于肢体的胶囊碰撞箱线框（调试用）
    dummyScale: 1, // 假人整体尺寸倍率 (0.5-2.0)
    dummyMaxHp: 160, // 核心生命
    dummyHeadHp: 50,
    dummyHeadOverkillThreshold: 0, // 头部碎裂起始过量伤害 (HP)
    dummyHeadOverkillRange: 15, // 碎裂概率从 0 到 100% 所需的额外伤害 (HP)
    dummyNeckHp: 35,
    dummyTorsoHp: 110, // 上躯干破坏阈值
    dummyPelvisHp: 100, // 下躯干破坏阈值
    dummyArmHp: 110,
    dummyHandHp: 60,
    dummyLegHp: 90,
    dummyFootHp: 60,
    dummyVitalTransfer: 1,
    dummyBodyTransfer: 1,
    dummyArmTransfer: 0.3,
    dummyLegTransfer: 0.4,
    dummyArmTransferCap: 40, // 单侧上肢核心传导上限 (HP)
    dummyLegTransferCap: 60, // 单侧下肢核心传导上限 (HP)
    dummyBleedDps: 3.5,
    dummyNeckBleedDps: 95, // 颈部破坏致命流血速率 (HP/s)
    dummyPenBaseMult: 1, // 击穿基础甲伤倍率（等级差 1）
    dummyPenMaxMult: 2, // 击穿最大甲伤倍率上限
    dummyPenMaxDiff: 3, // 击穿最大有效等级差
    dummyPartialRange: 1.5, // 部分击穿范围（从 pen 向下延伸的等效甲级跨度）
    dummyPartialBaseFleshRatio: 0.2, // 部分击穿满耐久透传肉伤比例
    dummyPartialArmorMult: 1, // 部分击穿护甲伤害倍率 (0-2)
    dummyBlockFullRange: 1, // 有效未击穿等级范围（范围内全额护甲伤害，可浮点）
    dummyBlockFalloffRange: 2, // 有效未击穿衰减范围（超出有效范围后线性衰减至 0，可浮点）
    dummyMaxStamina: 100, // 假人最大体力值
    dummyBaseDamage: 60, // 假人基础生命伤害
    dummyBaseStaminaDamage: 20, // 假人基础体力伤害
    dummyArmorDurabilityEnabled: true, // 启用部位护甲耐久与破甲
    dummyArmorDurability: {
      "lv1": {
        "helmet": 35,
        "visor": 30,
        "mask": 30,
        "neck": 30,
        "upperBody": 130,
        "lowerBody": 120,
        "upperArm": 20,
        "elbow": 15,
        "lowerArm": 20,
        "glove": 30,
        "upperLeg": 25,
        "knee": 10,
        "lowerLeg": 30,
        "boot": 20
      },
      "lv2": {
        "helmet": 65,
        "visor": 80,
        "mask": 50,
        "neck": 50,
        "upperBody": 140,
        "lowerBody": 130,
        "upperArm": 40,
        "elbow": 40,
        "lowerArm": 40,
        "glove": 55,
        "upperLeg": 65,
        "knee": 50,
        "lowerLeg": 55,
        "boot": 50
      },
      "lv3": {
        "helmet": 155,
        "visor": 100,
        "mask": 95,
        "neck": 95,
        "upperBody": 175,
        "lowerBody": 160,
        "upperArm": 70,
        "elbow": 40,
        "lowerArm": 50,
        "glove": 50,
        "upperLeg": 55,
        "knee": 35,
        "lowerLeg": 45,
        "boot": 40
      },
      "lv4": {
        "helmet": 155,
        "visor": 145,
        "mask": 70,
        "neck": 80,
        "upperBody": 180,
        "lowerBody": 165,
        "upperArm": 55,
        "elbow": 40,
        "lowerArm": 60,
        "glove": 70,
        "upperLeg": 55,
        "knee": 55,
        "lowerLeg": 50,
        "boot": 40
      },
      "lv5": {
        "helmet": 230,
        "visor": 180,
        "mask": 200,
        "neck": 355,
        "upperBody": 480,
        "lowerBody": 455,
        "upperArm": 380,
        "elbow": 290,
        "lowerArm": 325,
        "glove": 265,
        "upperLeg": 375,
        "knee": 290,
        "lowerLeg": 340,
        "boot": 280
      }
    },
    dummyHitSpeed: 1.6, // 受击初速度倍率
    dummyHitTravel: 0.22, // 单位速度对应的姿态位移 (m)
    dummyHitRecoveryMs: 850, // 受击位移回正时间 (ms)
    dummyPlateOnlyStamina: 0.25, // 仅中甲片的体力伤害倍率
    dummyAngleFull: 5, // 最大倍率对应入射角（度）
    dummyAngleGrazing: 60, // 最小倍率对应入射角（度）
    dummyAngleMax: 1.15, // 垂直入射体力和冲量倍率
    dummyAngleMin: 0.1, // 掠射体力和冲量倍率
    dummyPenAngleFull: 2, // 最大穿甲对应入射角（度）
    dummyPenAngleGrazing: 70, // 最小穿甲对应入射角（度）
    dummyPenMax: 2, // 垂直入射穿甲等级 (0-8)
    dummyPenMin: 0.8, // 掠射穿甲等级 (0-8)
    dummyArmorDmgAngleFull: 5, // 最大穿甲伤害对应入射角（度）
    dummyArmorDmgAngleGrazing: 80, // 最小穿甲伤害对应入射角（度）
    dummyArmorDmgMax: 56, // 垂直入射穿甲伤害
    dummyArmorDmgMin: 16, // 掠射穿甲伤害
    dummyImpulseScale: 0.9, // 全局受击冲量基准倍率
    dummyWholeBodyKnockbackMult: 0.95, // 整体冲量转化倍率（已接收冲量转化为全身位置击退）
    dummyImpHead: 1, // 头部冲量接收倍率
    dummyImpNeck: 1.2, // 脖子冲量接收倍率
    dummyImpUpperBody: 3, // 上半身冲量接收倍率
    dummyImpLowerBody: 2.3, // 下半身冲量接收倍率
    dummyImpUpperLimb: 0.8, // 上肢冲量接收倍率
    dummyImpLowerLimb: 1.6, // 下肢冲量接收倍率
    dummyMultHeadStam: 1.2, // 头部体力伤害倍率
    dummyMultNeckStam: 1.2, // 脖子体力伤害倍率
    dummyMultUpperBodyStam: 0.8, // 上半身体力伤害倍率
    dummyMultLowerBodyStam: 1.2, // 下半身体力伤害倍率
    dummyMultUpperLimbStam: 0.45, // 上肢体力伤害倍率
    dummyMultLowerLimbStam: 1.6, // 下肢体力伤害倍率
    dummyArmor1StamRed: 0.4, // 1级甲体力减伤比例 (0-1)
    dummyArmor2StamRed: 0.65, // 2级甲体力减伤比例 (0-1)
    dummyArmor3StamRed: 0.85, // 3级甲体力减伤比例 (0-1)
    dummyArmor4StamRed: 0.92, // 4级甲体力减伤比例 (0-1)
    dummyArmor5StamRed: 0.99, // 5级甲体力减伤比例 (0-1)
    dummyPidKp: 180, // Active Ragdoll PID 刚度 Kp
    dummyPidKi: 10, // Active Ragdoll PID 积分 Ki
    dummyPidKd: 21, // Active Ragdoll PID 阻尼 Kd
    dummyStrongAssist: true, // 多方向修正与撑停
    dummyPoolThreshold: 0.7, // 连击迈步阈值 (m/s)
    dummyPoolDrainMs: 370, // 停击后冲量池排空时间 (ms)
    dummyKnockdownSpeed: 2.35, // 强辅助击倒速度阈值 (m/s)
    dummyKdHead: 1.35, // 头部冲量击倒倍率
    dummyKdNeck: 1.35, // 颈部冲量击倒倍率
    dummyKdUpperBody: 1, // 胸部冲量击倒倍率
    dummyKdLowerBody: 1.35, // 腹部冲量击倒倍率
    dummyKdUpperLimb: 0.45, // 上肢冲量击倒倍率
    dummyKdLowerLimb: 1.75, // 下肢冲量击倒倍率
    dummyRiseMs: 800, // 倒地后起身时长 (ms)
    dummyPredictTime: 0.47, // 重心预测时间 (s)
    dummyStepMargin: 0.12, // 迈步触发余量 (m)
    dummyStepLimit: 2, // 单次失衡步数上限
    dummyStableSpeed: 0.28, // 站稳速度阈值 (m/s)
    dummyLiftLimit: 0.95, // 骨盆辅助力上限（体重比例）
    dummyBraceUpperStamRed: 0.75, // 抗冲击姿势下上半身受击体力减伤比例 (0-0.95)
    dummyBalanceDebug: false, // 显示主动平衡
    dummyPelvisSpring: 310, // 骨盆归位弹簧刚度
    dummyPelvisDamp: 61, // 骨盆归位阻尼
    dummyStunBoost: 0.4, // 击晕附加速度 (m/s)
    dummyStunReleaseMs: 1333, // 击晕关节卸力时长
    dummyStunPositionMs: 2036, // 相对位置回正
    dummyStunDampingMs: 2469, // 相对平动阻尼
    dummyStunGravityMs: 251, // 重力补偿
    dummyStunUprightMs: 2058, // 骨盆相对躯干回正
    dummyDeathBoost: 0.8, // 普通击杀附加速度 (m/s)
    dummyDeathReleaseMs: 1549, // 普通击杀关节卸力时长
    dummyDeathPositionMs: 2171,
    dummyDeathDampingMs: 1360,
    dummyDeathGravityMs: 116,
    dummyDeathUprightMs: 1250,
    dummyHeadKillBoost: 0.45, // 头颈击杀附加速度 (m/s)
    dummyHeadReleaseMs: 1820,
    dummyHeadPositionMs: 1116,
    dummyHeadDampingMs: 1739,
    dummyHeadGravityMs: 332,
    dummyHeadUprightMs: 1193,
    dummyBleedBoost: 0.25, // 流血击杀附加速度 (m/s)
    dummyBleedReleaseMs: 2848,
    dummyBleedPositionMs: 2523,
    dummyBleedDampingMs: 2983,
    dummyBleedGravityMs: 2117,
    dummyBleedUprightMs: 2549,
    dummyBraceOnStun: false,
    dummyBraceOnDeath: true,
    dummyHeadBraceChance: 1,
    dummyBleedBraceChance: 0,
    dummyDeathBraceChance: 0.05,
    dummyStunBraceChance: 0.05,
    dummyBraceDirection: "auto", // auto / forward / backward / random
    dummyBraceStrength: 0.15, // 膝髋及腰部绷紧强度
    dummyBraceMs: 950, // 绷紧时长，含末段放松
    dummyBraceSpeed: 0.4, // 倾倒起始速度 (m/s)
    dummyJointDamping: 1, // 关节内部旋转阻尼倍率 (0.2-2.5)
    dummyRagdollMaxSpin: 9, // 布娃娃最大角速度上限 (rad/s)
    dummyStunBaseMs: 1800, // 首次击晕基础时长 (ms)
    dummyStunMinMs: 450, // 连续击晕最短时长 (ms)
    dummyStunChainDecay: 0.35, // 连续击晕指数衰减系数
    dummyStunExtMs: 250, // 晕中命中单次延长基础值 (ms)
    dummyStunHitDecay: 0.45, // 晕中命中延长指数衰减系数
    dummyStaminaRegenDelayMs: 1600, // 脱战体力恢复延迟 (ms)
    dummyStaminaRegenRate: 125 // 体力恢复速率 (/s)
  },
  combat: {
    armorWeightUltraLight: 1, // 超轻甲重量系数
    armorWeightLight: 0.9, // 轻甲重量系数
    armorWeightMedium: 0.78, // 中甲重量系数
    armorWeightHeavy: 0.6, // 重甲重量系数（不可疾跑，可蹲/开镜/战术动作）
    armorWeightSuperHeavy: 0.48, // 超重甲重量系数（不可疾跑/战术动作，可蹲/开镜）
    armorWeightJuggernaut: 0.38, // 推土机重量系数（仅站立腰射，不可疾跑/蹲/开镜/战术动作）
    basePeriphFovDeg: 170, // 基础余光视野 (度)
    baseFocusFovDeg: 40, // 基础聚焦视野 (度)
    heavyHelmetPeriphLossDeg: 35, // 3级+头盔带面罩余光减少 (度)
    heavyShieldPeriphFovDeg: 60, // 铁壳头/推土机余光视野 (度)
    heavyShieldFocusFovDeg: 20, // 铁壳头/推土机聚焦视野 (度)
    aiBaseSpeed: 4.5, // 敌人基础移速 (m/s)
    aiSprintMult: 1.8, // 敌人疾跑移速倍率
    aiWalkAccel: 6.5, // 敌人步行加速度 (m/s²)
    aiSprintAccel: 13, // 敌人疾跑加速度 (m/s²)
    aiDecel: 13, // 敌人制动减速度 (m/s²)
    aiStanceTransitionRate: 4.5, // 敌人姿态蹲起过渡速度 (1/s)
    aiAdsRaiseRate: 5.5, // 敌人抬枪开镜速度 (1/s)
    aiAdsLowerRate: 7, // 敌人收枪关镜速度 (1/s)
    aiStateStartDelaySec: 0.32, // 敌人切换状态/转身起手时长 (s)
    aiCoverRetreatRate: 0.8, // 敌人躲回掩体速度倍率
    aiTurnHeadRate: 11, // 敌人转头角速度 (1/s)
    aiTurnBodyRate: 7.5, // 敌人转身角速度 (1/s)
    aiAimTrackRate: 10, // 敌人瞄准跟枪角速度 (1/s)
    aiReactDelaySec: 0.24, // 敌人发现目标反应延迟 (s，不随重量变化)
    aiBodyHalfWidth: 0.26, // 敌人躲掩体包围盒半宽 (m，不含枪管)
    aiCoverMarginAggressive: 0.04, // 低受压(激进)掩体安全余量 (m)
    aiCoverMarginConservative: 0.28, // 高受压(保守)掩体安全余量 (m)
    roleModifiersEnabled: true, // 是否启用小队角色属性分化
    roleCptSpeedMult: 0.88, // 队长 CPT 移速倍率
    roleCptFireCd: 0.52, // 队长 CPT 射击间隔 (s)
    roleCptReloadTime: 1.7, // 队长 CPT 换弹时长 (s)
    roleCptSuppressBias: 13, // 队长 CPT 压制倾向
    roleSctSpeedMult: 1.1, // 侦察 SCT 移速倍率
    roleSctFireCd: 0.98, // 侦察 SCT 射击间隔 (s)
    roleSctReloadTime: 1.4, // 侦察 SCT 换弹时长 (s)
    roleSctSuppressBias: -35, // 侦察 SCT 压制倾向
    roleRflSpeedMult: 0.82, // 步枪手 RFL 移速倍率
    roleRflFireCd: 0.54, // 步枪手 RFL 射击间隔 (s)
    roleRflReloadTime: 2.2, // 步枪手 RFL 换弹时长 (s)
    roleRflSuppressBias: 20, // 步枪手 RFL 压制倾向
    roleHvySpeedMult: 0.58, // 重火力 HVY 移速倍率
    roleHvyFireCd: 0.88, // 重火力 HVY 射击间隔 (s)
    roleHvyReloadTime: 2.8, // 重火力 HVY 换弹时长 (s)
    roleHvySuppressBias: 60 // 重火力 HVY 压制倾向
  },
  ui: {
    deliveryMode: true, // 交付模式：隐藏调试 UI 与调参面板（仅保留本开关）
    dummyHudStyle: "minimal", // 假人 UI 风格: 'minimal' | 'card' | 'legacy'
    panelSide: "left", // 调参面板位置: 'right' | 'left'
    debugCorner: "bottom-left" // Debug 信息位置: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'
  }
};
/* ---------------- 手感预设 ---------------- */
const PRESET_LABELS = ['AK (CS)', 'AR (COD)', 'AR (JE)', 'SMG (TTF2)', 'SMG (DL)', 'SG (DL)'];
// DEFAULT_CONFIG 以该预设为完整基准，其余预设只存相对差异
const BASE_PRESET = 'AR (JE)';
const DEFAULT_PRESET = BASE_PRESET;
const LEGACY_SEED_PRESET = BASE_PRESET;
const PRESET_STORAGE_KEY = 'repechage.presets.v1';

function buildFactoryPresets() {
  const make = (overrides) => {
    const preset = structuredClone(DEFAULT_CONFIG);
    deepAssign(preset, overrides);
    return preset;
  };

  return {
    // AK (CS): overrides relative to AR (JE)
    'AK (CS)': make(
      {
        "move": {
          "walkSpeed": 5.9,
          "crouchSpeed": 2.7,
          "adsSpeedMult": 0.6,
          "accel": 55,
          "friction": 12,
          "standHeight": 1.8,
          "crouchUpSpeed": 14,
          "strafeTiltMax": 0.018
        },
        "aim": {
          "hipSensitivity": 0.001,
          "hipFov": 100,
          "adsFov": 50,
          "adsLerpSpeed": 9,
          "adsFastSpeedMult": 2,
          "adsSlowSpeedMult": 0.8,
          "adsMode": "hold",
          "holoFollowsBullet": false,
          "centerOffsetPitchRatio": 1,
          "centerOffsetRollRatio": 1,
          "centerOffsetReturnTime": 160,
          "hipBulletFollow": 0.9,
          "spreadHorizontal": 0,
          "spreadVertical": 0,
          "spreadAdsMult": 0.25,
          "spreadApproachA": 1,
          "spreadApproachB": 0,
          "spreadApproachC": 1,
          "holoRingSize": 1.4,
          "holoRingThickness": 14,
          "holoDotSize": 1.5,
          "holoCrossMode": "center",
          "holoCrossLength": 56,
          "useModelReticle": true,
          "showImpactPoint": true,
          "showCenterCross": true
        },
        "recoil": {
          "firstShotMult": 2.1,
          "verticalKick": 0.013,
          "verticalRandom": 0.003,
          "horizontalRange": 0.006,
          "horizontalFixed": 0.002,
          "kickSnappiness": 14,
          "recoveryDelay": 120,
          "recoverySpeed": 9.5,
          "recoveryFastRatio": 0.7,
          "recoveryFastSpeed": 24,
          "recoverySlowSpeed": 3.5,
          "slowStartMode": "fastEnd",
          "slowStartTimer": 120,
          "slowDelay": 100,
          "adsMult": 0.9,
          "curveStep": 60,
          "curveDecay": 1800,
          "vertCurve": [
            {
              "t": 0,
              "v": 1.9
            },
            {
              "t": 180,
              "v": 1.25
            },
            {
              "t": 400,
              "v": 1.1
            },
            {
              "t": 650,
              "v": 0.9
            },
            {
              "t": 1000,
              "v": 0.75
            }
          ],
          "horizCurve": [
            {
              "t": 0,
              "v": -0.2
            },
            {
              "t": 150,
              "v": 0.6
            },
            {
              "t": 320,
              "v": 1.1
            },
            {
              "t": 520,
              "v": 0.4
            },
            {
              "t": 800,
              "v": 0.15
            }
          ]
        },
        "viewmodel": {
          "accumulateRecoil": false,
          "viewmodelPosX": 0,
          "viewmodelPosY": 0,
          "viewmodelPosZ": 0,
          "viewmodelAdsPosZ": 0,
          "handScale": 1,
          "armScale": 1,
          "leftArmOriginX": -0.34,
          "leftArmOriginY": -0.22,
          "leftArmOriginZ": 0.14,
          "leftHandOffsetX": 0,
          "leftHandOffsetY": 0,
          "leftHandOffsetZ": 0,
          "rightArmOriginX": 0.16,
          "rightArmOriginY": -0.22,
          "kickZ": 0.07,
          "viewmodelKickXMult": 1,
          "viewmodelKickYMult": 1,
          "viewmodelKickZMult": 1,
          "randomKickX": 0,
          "randomKickY": 0,
          "randomKickZ": 0,
          "kickPitch": 0.09,
          "kickYaw": 0.03,
          "kickRoll": 0.045,
          "viewmodelRecoilMult": 1,
          "randomPitch": 0.004,
          "randomYaw": 0.004,
          "randomRoll": 0.003,
          "kickTime": 35,
          "returnTime": 190,
          "kickTimePos": 35,
          "returnTimePos": 190,
          "envelopeRetargetRatio": 0.5,
          "envelopeApproachPos": false,
          "envelopeApproachRot": false,
          "envelopeApproachFuncPos": "倒数逼近",
          "envelopeApproachFuncRot": "倒数逼近",
          "envelopeApproachPosF2A": 1,
          "envelopeApproachPosF2B": 0,
          "envelopeApproachPosF2C": 1,
          "envelopeApproachRotF1A": 1,
          "envelopeApproachRotF1B": 0,
          "envelopeApproachRotF1C": 1,
          "envelopeApproachRotF2A": 1,
          "envelopeApproachRotF2B": 0,
          "envelopeApproachRotF2C": 1,
          "recenterDelay": 350,
          "twoStageRecovery": true,
          "twoStageRecoveryPos": true,
          "twoStageRecoveryRot": true,
          "vmPosTailMode": "fastEnd",
          "vmPosTailTimer": 120,
          "vmPosTailRatio": 0.7,
          "vmPosTailSpeed": 0.5,
          "vmRotTailMode": "fastEnd",
          "vmRotTailTimer": 120,
          "vmRotTailRatio": 0.7,
          "vmRotTailSpeed": 1,
          "adsKickScale": 0.12,
          "swayAmount": 0.002,
          "swayRotAmount": 0.0025,
          "bobAmp": 0.012,
          "bobLength": 1,
          "pivotPitchY": 0,
          "pivotPitchZ": 0,
          "pivotYawY": 0,
          "pivotYawZ": 0,
          "pivotRollY": 0,
          "pivotRollZ": 0,
          "sightHeight": 0.07,
          "sightOffsetZ": 0,
          "viewmodelFov": 90,
          "fovPunch": 0.8,
          "barrelHeatColorLow": "#3d0600",
          "barrelHeatColorMid": "#c81e04",
          "barrelHeatColorHigh": "#ff7b1c",
          "barrelHeatIntensity": 1,
          "barrelHeatPerShot": 0.045,
          "barrelHeatCoolRate": 1,
          "barrelHeatCenter": 0.48,
          "barrelHeatGrad": 0.75,
          "brakeHeatColorLow": "#4a0800",
          "brakeHeatColorMid": "#e02805",
          "brakeHeatColorHigh": "#ff9a2e",
          "brakeHeatPerShot": 0.06,
          "brakeHeatCoolRate": 1.25,
          "brakeHeatCenter": 0.5,
          "brakeHeatGrad": 0
        },
        "audio": {
          "soundPack": "sonniss_hk416",
          "mainShotVolume": 1,
          "mainShotLowShelfDb": 5.5,
          "tailVolume": 1,
          "subPunchVolume": 1,
          "subPunchDelayMs": 0,
          "boltFoleyVolume": 1,
          "boltFoleyDelayMs": 24,
          "hitVolume": 1,
          "headshotEnabled": false,
          "headshotVolume": 1,
          "surfaceImpactVolume": 0.85,
          "impactMetalVolume": 1,
          "impactMetalRing": 0.65,
          "impactConcreteVolume": 1,
          "impactConcreteVol1": 1,
          "impactConcreteVol2": 1,
          "impactConcreteVol3": 1,
          "ricochetVolume": 1,
          "killConfirmVolume": 0.9,
          "stunSoundVolume": 0.85,
          "armorSoundVolume": 0.85,
          "armorBreakSoundVolume": 0.85
        },
        "impact": {
          "particleScale": 1,
          "particleDirLerp": 0.45,
          "tracerEveryN": 1,
          "tracerSpeed": 200,
          "tracerLength": 7,
          "tracerWidth": 0.028,
          "tracerDistScale": 1.2,
          "tracerOpacity": 0.95,
          "tracerColor": "#ff4040",
          "tracerBrightness": 1,
          "tracerHaloMult": 2.8,
          "tracerFadeMs": 35,
          "bloomStrength": 0.45,
          "bloomRadius": 0.55,
          "bloomThreshold": 0.95,
          "trailInstant": true,
          "trailSpeed": 600,
          "trailWidth": 0.014,
          "trailOpacity": 0.35,
          "trailFadeMs": 220,
          "bulletSpeed": 800,
          "bulletLength": 8,
          "bulletWidth": 0.016,
          "bulletDistScale": 1,
          "bulletOpacity": 0.85,
          "bulletBrightness": 1.5,
          "bulletFadeMs": 45,
          "targetBodyWidth": 1,
          "targetBodyHeight": 1,
          "targetHeadSize": 1,
          "movingTargetSlowMult": 0.25,
          "movingTargetSlowMs": 650,
          "decalGlowFloor": true,
          "decalGlowWall": true,
          "decalGlowDurationMs": 450,
          "decalGlowIntensity": 1.6,
          "decalGlowColorStart": "#fff0a8",
          "decalGlowColorEnd": "#ff3800",
          "decalWallSize": 0.16,
          "decalTargetScorch": 1,
          "decalTargetScorchRadius": 1,
          "decalHeadSize": 0.1,
          "targetInfiniteHp": false
        },
        "dummy": {
          "dummyMaxHp": 100,
          "dummyHeadOverkillThreshold": 10,
          "dummyHeadOverkillRange": 75,
          "dummyNeckHp": 40,
          "dummyTorsoHp": 45,
          "dummyPelvisHp": 35,
          "dummyArmHp": 45,
          "dummyHandHp": 25,
          "dummyLegHp": 60,
          "dummyFootHp": 30,
          "dummyArmTransfer": 0.4,
          "dummyLegTransfer": 0.5,
          "dummyArmTransferCap": 25,
          "dummyLegTransferCap": 40,
          "dummyBleedDps": 3,
          "dummyNeckBleedDps": 65,
          "dummyPartialRange": 1,
          "dummyBaseDamage": 30,
          "dummyBaseStaminaDamage": 28,
          "dummyArmorDurability": {
            "lv1": {
              "helmet": 30,
              "upperBody": 75,
              "lowerBody": 65,
              "upperArm": 55,
              "elbow": 55,
              "lowerArm": 55,
              "glove": 55,
              "upperLeg": 55,
              "knee": 55,
              "lowerLeg": 55,
              "boot": 55
            },
            "lv2": {
              "helmet": 50,
              "visor": 50,
              "upperBody": 125,
              "lowerBody": 105,
              "upperArm": 90,
              "elbow": 90,
              "lowerArm": 90,
              "glove": 90,
              "upperLeg": 90,
              "knee": 90,
              "lowerLeg": 90,
              "boot": 90
            },
            "lv3": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv4": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv5": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280
            }
          },
          "dummyAngleFull": 0,
          "dummyAngleGrazing": 80,
          "dummyAngleMax": 1,
          "dummyAngleMin": 0.25,
          "dummyPenAngleFull": 0,
          "dummyPenAngleGrazing": 80,
          "dummyPenMax": 1,
          "dummyPenMin": 0,
          "dummyArmorDmgAngleFull": 0,
          "dummyArmorDmgMax": 25,
          "dummyArmorDmgMin": 5,
          "dummyImpulseScale": 1,
          "dummyWholeBodyKnockbackMult": 0.35,
          "dummyImpHead": 1.35,
          "dummyImpUpperBody": 1,
          "dummyImpLowerBody": 0.9,
          "dummyImpUpperLimb": 0.75,
          "dummyImpLowerLimb": 1.15,
          "dummyMultHeadStam": 1.5,
          "dummyMultNeckStam": 1.35,
          "dummyMultUpperBodyStam": 0.65,
          "dummyMultLowerBodyStam": 0.85,
          "dummyMultUpperLimbStam": 0.85,
          "dummyMultLowerLimbStam": 1.8,
          "dummyArmor1StamRed": 0.05,
          "dummyArmor2StamRed": 0.15,
          "dummyArmor3StamRed": 0.35,
          "dummyArmor4StamRed": 0.85,
          "dummyArmor5StamRed": 0.85,
          "dummyPidKi": 12,
          "dummyPidKd": 24,
          "dummyPoolThreshold": 1.45,
          "dummyPoolDrainMs": 300,
          "dummyKnockdownSpeed": 2.1,
          "dummyRiseMs": 1400,
          "dummyPredictTime": 0.32,
          "dummyStepMargin": 0.045,
          "dummyStepLimit": 6,
          "dummyStableSpeed": 0.12,
          "dummyLiftLimit": 0.78,
          "dummyPelvisSpring": 320,
          "dummyPelvisDamp": 36,
          "dummyStunReleaseMs": 420,
          "dummyStunPositionMs": 0,
          "dummyStunDampingMs": 0,
          "dummyStunGravityMs": 0,
          "dummyStunUprightMs": 0,
          "dummyDeathBoost": 0.65,
          "dummyDeathReleaseMs": 600,
          "dummyDeathPositionMs": 0,
          "dummyDeathDampingMs": 0,
          "dummyDeathGravityMs": 0,
          "dummyDeathUprightMs": 0,
          "dummyHeadKillBoost": 1.1,
          "dummyHeadReleaseMs": 216,
          "dummyHeadPositionMs": 0,
          "dummyHeadDampingMs": 0,
          "dummyHeadGravityMs": 0,
          "dummyHeadUprightMs": 0,
          "dummyBleedReleaseMs": 1050,
          "dummyBleedPositionMs": 0,
          "dummyBleedDampingMs": 0,
          "dummyBleedGravityMs": 0,
          "dummyBleedUprightMs": 0,
          "dummyBraceOnStun": true,
          "dummyBleedBraceChance": 1,
          "dummyDeathBraceChance": 1,
          "dummyStunBraceChance": 1,
          "dummyBraceStrength": 1,
          "dummyBraceMs": 900,
          "dummyBraceSpeed": 1.1,
          "dummyStunExtMs": 600,
          "dummyStaminaRegenDelayMs": 1800,
          "dummyStaminaRegenRate": 65
        },
        "combat": {
          "armorWeightLight": 0.92,
          "armorWeightMedium": 0.82,
          "armorWeightHeavy": 0.68,
          "armorWeightSuperHeavy": 0.55,
          "armorWeightJuggernaut": 0.42,
          "aiBaseSpeed": 4.4,
          "aiSprintMult": 1.22,
          "aiWalkAccel": 14,
          "aiSprintAccel": 7.5,
          "aiDecel": 18,
          "aiStanceTransitionRate": 6.5,
          "aiAdsRaiseRate": 7,
          "aiAdsLowerRate": 9,
          "aiStateStartDelaySec": 0.22,
          "aiCoverRetreatRate": 1,
          "aiBodyHalfWidth": 0.28,
          "aiCoverMarginConservative": 0.36,
          "roleCptSpeedMult": 0.94,
          "roleCptFireCd": 0.62,
          "roleCptSuppressBias": 5,
          "roleSctSpeedMult": 1.18,
          "roleSctFireCd": 0.54,
          "roleRflSpeedMult": 1.02,
          "roleRflFireCd": 0.58,
          "roleRflReloadTime": 1.6,
          "roleRflSuppressBias": -15,
          "roleHvySpeedMult": 0.8,
          "roleHvyFireCd": 0.26,
          "roleHvyReloadTime": 2.4,
          "roleHvySuppressBias": 38
        },
        "ui": {
          "panelSide": "right"
        }
      }
    ),
    // AR (COD): overrides relative to AR (JE)
    'AR (COD)': make(
      {
        "move": {
          "standHeight": 1.7,
          "crouchUpSpeed": 14,
          "strafeTiltMax": 0.02
        },
        "aim": {
          "hipFov": 105,
          "adsFastSpeedMult": 2,
          "adsSlowSpeedMult": 0.8,
          "holoFollowsBullet": false,
          "centerOffsetPitchRatio": 1,
          "centerOffsetRollRatio": 1,
          "centerOffsetReturnTime": 160,
          "hipBulletFollow": 1,
          "spreadHorizontal": 0,
          "spreadVertical": 0,
          "spreadAdsMult": 0.25,
          "spreadApproachA": 1,
          "spreadApproachB": 0,
          "spreadApproachC": 1,
          "holoRingSize": 1.4,
          "holoRingThickness": 14,
          "holoDotSize": 1.5,
          "holoCrossMode": "center",
          "holoCrossLength": 56,
          "useModelReticle": true,
          "showImpactPoint": true,
          "showCenterCross": true
        },
        "recoil": {
          "rpm": 850,
          "firstShotMult": 1.85,
          "verticalKick": 0.008,
          "verticalRandom": 0.004,
          "horizontalRange": 0.002,
          "horizontalFixed": -0.004,
          "kickSnappiness": 9,
          "recoveryDelay": 140,
          "recoveryFastRatio": 0.7,
          "recoveryFastSpeed": 24,
          "recoverySlowSpeed": 3.5,
          "slowStartMode": "fastEnd",
          "slowStartTimer": 120,
          "slowDelay": 100,
          "crouchMult": 1,
          "adsMult": 1,
          "curveStep": 30,
          "vertCurve": [
            {
              "t": 0,
              "v": 1.8586291297007416
            },
            {
              "t": 621.9660161420015,
              "v": 0.39291330111228806
            },
            {
              "t": 785.4975589411198,
              "v": 1.0539302502648304
            },
            {
              "t": 999.0897781073149,
              "v": 0.697998046875
            }
          ],
          "horizCurve": [
            {
              "t": 0,
              "v": -0.2935273768538136
            },
            {
              "t": 87.98546822651358,
              "v": -0.0901375463453391
            },
            {
              "t": 131.37138774464697,
              "v": 1.4861336400953389
            },
            {
              "t": 238.16749732774457,
              "v": 1.3335912672139831
            },
            {
              "t": 251.51701102563177,
              "v": 0.011557368908898358
            },
            {
              "t": 331.61409321295497,
              "v": -0.0901375463453391
            },
            {
              "t": 358.3131206087293,
              "v": -1.2596290717690675
            },
            {
              "t": 438.41020279605254,
              "v": -1.3613239870233045
            },
            {
              "t": 455.09709491841147,
              "v": -0.19183246159957656
            }
          ]
        },
        "viewmodel": {
          "accumulateRecoil": false,
          "viewmodelPosX": 0,
          "viewmodelPosY": 0,
          "viewmodelPosZ": 0,
          "viewmodelAdsPosZ": 0,
          "handScale": 1,
          "armScale": 1,
          "leftArmOriginX": -0.34,
          "leftArmOriginY": -0.22,
          "leftArmOriginZ": 0.14,
          "leftHandOffsetX": 0,
          "leftHandOffsetY": 0,
          "leftHandOffsetZ": 0,
          "rightArmOriginX": 0.16,
          "rightArmOriginY": -0.22,
          "kickZ": 0.055,
          "viewmodelKickXMult": 1,
          "viewmodelKickYMult": 1,
          "viewmodelKickZMult": 1,
          "randomKickX": 0,
          "randomKickY": 0,
          "randomKickZ": 0,
          "kickPitch": 0.06,
          "kickYaw": 0.02,
          "kickRoll": 0.03,
          "viewmodelRecoilMult": 1,
          "randomPitch": 0.003,
          "randomYaw": 0.003,
          "randomRoll": 0.002,
          "kickTime": 30,
          "returnTime": 160,
          "kickTimePos": 30,
          "returnTimePos": 160,
          "envelopeRetargetRatio": 0.5,
          "envelopeApproachPos": false,
          "envelopeApproachRot": false,
          "envelopeApproachFuncPos": "倒数逼近",
          "envelopeApproachFuncRot": "倒数逼近",
          "envelopeApproachPosF2A": 1,
          "envelopeApproachPosF2B": 0,
          "envelopeApproachPosF2C": 1,
          "envelopeApproachRotF1A": 1,
          "envelopeApproachRotF1B": 0,
          "envelopeApproachRotF1C": 1,
          "envelopeApproachRotF2A": 1,
          "envelopeApproachRotF2B": 0,
          "envelopeApproachRotF2C": 1,
          "recenterDelay": 300,
          "twoStageRecovery": true,
          "twoStageRecoveryPos": true,
          "twoStageRecoveryRot": true,
          "vmPosTailMode": "fastEnd",
          "vmPosTailTimer": 120,
          "vmPosTailRatio": 0.7,
          "vmPosTailSpeed": 0.5,
          "vmRotTailMode": "fastEnd",
          "vmRotTailTimer": 120,
          "vmRotTailRatio": 0.7,
          "vmRotTailSpeed": 1,
          "adsKickScale": 0.08,
          "swayAmount": 0.0024,
          "swayRotAmount": 0.003,
          "bobAmp": 0.011,
          "bobLength": 1,
          "pivotPitchY": 0,
          "pivotPitchZ": 0,
          "pivotYawY": 0,
          "pivotYawZ": 0,
          "pivotRollY": 0,
          "pivotRollZ": 0,
          "sightHeight": 0.07,
          "sightOffsetZ": 0,
          "viewmodelFov": 90,
          "fovPunch": 0.6,
          "barrelHeatColorLow": "#3d0600",
          "barrelHeatColorMid": "#c81e04",
          "barrelHeatColorHigh": "#ff7b1c",
          "barrelHeatIntensity": 1,
          "barrelHeatPerShot": 0.045,
          "barrelHeatCoolRate": 1,
          "barrelHeatCenter": 0.48,
          "barrelHeatGrad": 0.75,
          "brakeHeatColorLow": "#4a0800",
          "brakeHeatColorMid": "#e02805",
          "brakeHeatColorHigh": "#ff9a2e",
          "brakeHeatPerShot": 0.06,
          "brakeHeatCoolRate": 1.25,
          "brakeHeatCenter": 0.5,
          "brakeHeatGrad": 0
        },
        "audio": {
          "soundPack": "sonniss_hk416",
          "mainShotVolume": 1,
          "mainShotLowShelfDb": 5.5,
          "tailVolume": 1,
          "subPunchVolume": 1,
          "subPunchDelayMs": 0,
          "boltFoleyVolume": 1,
          "boltFoleyDelayMs": 24,
          "hitVolume": 1,
          "headshotEnabled": false,
          "headshotVolume": 1,
          "surfaceImpactVolume": 0.85,
          "impactMetalVolume": 1,
          "impactMetalRing": 0.65,
          "impactConcreteVolume": 1,
          "impactConcreteVol1": 1,
          "impactConcreteVol2": 1,
          "impactConcreteVol3": 1,
          "ricochetVolume": 1,
          "killConfirmVolume": 0.9,
          "stunSoundVolume": 0.85,
          "armorSoundVolume": 0.85,
          "armorBreakSoundVolume": 0.85
        },
        "impact": {
          "particleScale": 1,
          "particleDirLerp": 0.45,
          "tracerEveryN": 1,
          "tracerSpeed": 200,
          "tracerLength": 7,
          "tracerWidth": 0.028,
          "tracerDistScale": 1.2,
          "tracerOpacity": 0.95,
          "tracerColor": "#ff4040",
          "tracerBrightness": 1,
          "tracerHaloMult": 2.8,
          "tracerFadeMs": 35,
          "bloomStrength": 0.45,
          "bloomRadius": 0.55,
          "bloomThreshold": 0.95,
          "trailInstant": true,
          "trailSpeed": 600,
          "trailWidth": 0.014,
          "trailOpacity": 0.35,
          "trailFadeMs": 220,
          "bulletSpeed": 800,
          "bulletLength": 8,
          "bulletWidth": 0.016,
          "bulletDistScale": 1,
          "bulletOpacity": 0.85,
          "bulletBrightness": 1.5,
          "bulletFadeMs": 45,
          "targetBodyWidth": 1,
          "targetBodyHeight": 1,
          "targetHeadSize": 1,
          "movingTargetSlowMult": 0.25,
          "movingTargetSlowMs": 650,
          "decalGlowFloor": true,
          "decalGlowWall": true,
          "decalGlowDurationMs": 450,
          "decalGlowIntensity": 1.6,
          "decalGlowColorStart": "#fff0a8",
          "decalGlowColorEnd": "#ff3800",
          "decalWallSize": 0.16,
          "decalTargetScorch": 1,
          "decalTargetScorchRadius": 1,
          "decalHeadSize": 0.1,
          "targetInfiniteHp": false
        },
        "dummy": {
          "dummyMaxHp": 100,
          "dummyHeadOverkillThreshold": 10,
          "dummyHeadOverkillRange": 75,
          "dummyNeckHp": 40,
          "dummyTorsoHp": 45,
          "dummyPelvisHp": 35,
          "dummyArmHp": 45,
          "dummyHandHp": 25,
          "dummyLegHp": 60,
          "dummyFootHp": 30,
          "dummyArmTransfer": 0.4,
          "dummyLegTransfer": 0.5,
          "dummyArmTransferCap": 25,
          "dummyLegTransferCap": 40,
          "dummyBleedDps": 3,
          "dummyNeckBleedDps": 65,
          "dummyPartialRange": 1,
          "dummyBaseDamage": 30,
          "dummyBaseStaminaDamage": 28,
          "dummyArmorDurability": {
            "lv1": {
              "helmet": 30,
              "upperBody": 75,
              "lowerBody": 65,
              "upperArm": 55,
              "elbow": 55,
              "lowerArm": 55,
              "glove": 55,
              "upperLeg": 55,
              "knee": 55,
              "lowerLeg": 55,
              "boot": 55
            },
            "lv2": {
              "helmet": 50,
              "visor": 50,
              "upperBody": 125,
              "lowerBody": 105,
              "upperArm": 90,
              "elbow": 90,
              "lowerArm": 90,
              "glove": 90,
              "upperLeg": 90,
              "knee": 90,
              "lowerLeg": 90,
              "boot": 90
            },
            "lv3": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv4": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv5": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280
            }
          },
          "dummyAngleFull": 0,
          "dummyAngleGrazing": 80,
          "dummyAngleMax": 1,
          "dummyAngleMin": 0.25,
          "dummyPenAngleFull": 0,
          "dummyPenAngleGrazing": 80,
          "dummyPenMax": 1,
          "dummyPenMin": 0,
          "dummyArmorDmgAngleFull": 0,
          "dummyArmorDmgMax": 25,
          "dummyArmorDmgMin": 5,
          "dummyImpulseScale": 1,
          "dummyWholeBodyKnockbackMult": 0.35,
          "dummyImpHead": 1.35,
          "dummyImpUpperBody": 1,
          "dummyImpLowerBody": 0.9,
          "dummyImpUpperLimb": 0.75,
          "dummyImpLowerLimb": 1.15,
          "dummyMultHeadStam": 1.5,
          "dummyMultNeckStam": 1.35,
          "dummyMultUpperBodyStam": 0.65,
          "dummyMultLowerBodyStam": 0.85,
          "dummyMultUpperLimbStam": 0.85,
          "dummyMultLowerLimbStam": 1.8,
          "dummyArmor1StamRed": 0.05,
          "dummyArmor2StamRed": 0.15,
          "dummyArmor3StamRed": 0.35,
          "dummyArmor4StamRed": 0.85,
          "dummyArmor5StamRed": 0.85,
          "dummyPidKi": 12,
          "dummyPidKd": 24,
          "dummyPoolThreshold": 1.45,
          "dummyPoolDrainMs": 300,
          "dummyKnockdownSpeed": 2.1,
          "dummyRiseMs": 1400,
          "dummyPredictTime": 0.32,
          "dummyStepMargin": 0.045,
          "dummyStepLimit": 6,
          "dummyStableSpeed": 0.12,
          "dummyLiftLimit": 0.78,
          "dummyPelvisSpring": 320,
          "dummyPelvisDamp": 36,
          "dummyStunReleaseMs": 420,
          "dummyStunPositionMs": 0,
          "dummyStunDampingMs": 0,
          "dummyStunGravityMs": 0,
          "dummyStunUprightMs": 0,
          "dummyDeathBoost": 0.65,
          "dummyDeathReleaseMs": 600,
          "dummyDeathPositionMs": 0,
          "dummyDeathDampingMs": 0,
          "dummyDeathGravityMs": 0,
          "dummyDeathUprightMs": 0,
          "dummyHeadKillBoost": 1.1,
          "dummyHeadReleaseMs": 216,
          "dummyHeadPositionMs": 0,
          "dummyHeadDampingMs": 0,
          "dummyHeadGravityMs": 0,
          "dummyHeadUprightMs": 0,
          "dummyBleedReleaseMs": 1050,
          "dummyBleedPositionMs": 0,
          "dummyBleedDampingMs": 0,
          "dummyBleedGravityMs": 0,
          "dummyBleedUprightMs": 0,
          "dummyBraceOnStun": true,
          "dummyBleedBraceChance": 1,
          "dummyDeathBraceChance": 1,
          "dummyStunBraceChance": 1,
          "dummyBraceStrength": 1,
          "dummyBraceMs": 900,
          "dummyBraceSpeed": 1.1,
          "dummyStunExtMs": 600,
          "dummyStaminaRegenDelayMs": 1800,
          "dummyStaminaRegenRate": 65
        },
        "combat": {
          "armorWeightLight": 0.92,
          "armorWeightMedium": 0.82,
          "armorWeightHeavy": 0.68,
          "armorWeightSuperHeavy": 0.55,
          "armorWeightJuggernaut": 0.42,
          "aiBaseSpeed": 4.4,
          "aiSprintMult": 1.22,
          "aiWalkAccel": 14,
          "aiSprintAccel": 7.5,
          "aiDecel": 18,
          "aiStanceTransitionRate": 6.5,
          "aiAdsRaiseRate": 7,
          "aiAdsLowerRate": 9,
          "aiStateStartDelaySec": 0.22,
          "aiCoverRetreatRate": 1,
          "aiBodyHalfWidth": 0.28,
          "aiCoverMarginConservative": 0.36,
          "roleCptSpeedMult": 0.94,
          "roleCptFireCd": 0.62,
          "roleCptSuppressBias": 5,
          "roleSctSpeedMult": 1.18,
          "roleSctFireCd": 0.54,
          "roleRflSpeedMult": 1.02,
          "roleRflFireCd": 0.58,
          "roleRflReloadTime": 1.6,
          "roleRflSuppressBias": -15,
          "roleHvySpeedMult": 0.8,
          "roleHvyFireCd": 0.26,
          "roleHvyReloadTime": 2.4,
          "roleHvySuppressBias": 38
        },
        "ui": {
          "panelSide": "right"
        }
      }
    ),
    // SMG (TTF2): overrides relative to AR (JE)
    'SMG (TTF2)': make(
      {
        "move": {
          "walkSpeed": 9,
          "crouchSpeed": 3.6,
          "adsSpeedMult": 0.75,
          "accel": 80,
          "friction": 10,
          "standHeight": 1.7,
          "crouchUpSpeed": 14,
          "strafeTiltMax": 0.025
        },
        "aim": {
          "hipSensitivity": 0.0014,
          "hipFov": 110,
          "adsFov": 56,
          "adsLerpSpeed": 13,
          "adsFastSpeedMult": 2,
          "adsSlowSpeedMult": 0.8,
          "adsMode": "hold",
          "holoFollowsBullet": false,
          "centerOffsetPitchRatio": 1,
          "centerOffsetRollRatio": 1,
          "centerOffsetReturnTime": 160,
          "hipBulletFollow": 1,
          "spreadHorizontal": 0,
          "spreadVertical": 0,
          "spreadAdsMult": 0.25,
          "spreadApproachA": 1,
          "spreadApproachB": 0,
          "spreadApproachC": 1,
          "holoRingSize": 1.4,
          "holoRingThickness": 14,
          "holoDotSize": 1.5,
          "holoCrossMode": "center",
          "holoCrossLength": 56,
          "useModelReticle": true,
          "showImpactPoint": true,
          "showCenterCross": true
        },
        "recoil": {
          "rpm": 1080,
          "firstShotMult": 1.3,
          "verticalKick": 0.011,
          "verticalRandom": 0,
          "horizontalRange": 0.003,
          "horizontalFixed": 0.002,
          "kickSnappiness": 12,
          "recoveryDelay": 60,
          "recoverySpeed": 14,
          "recoveryFastRatio": 0.7,
          "recoveryFastSpeed": 24,
          "recoverySlowSpeed": 3.5,
          "slowStartMode": "fastEnd",
          "slowStartTimer": 120,
          "slowDelay": 100,
          "adsMult": 0.9,
          "smoothingEnabled": true,
          "smoothingThreshold": 11,
          "smoothingMult": 0.7,
          "curveStep": 35,
          "curveDecay": 2600,
          "vertCurve": [
            {
              "t": 0,
              "v": 1.2
            },
            {
              "t": 121.35925247123157,
              "v": 1.4098624536546611
            },
            {
              "t": 400,
              "v": 1
            },
            {
              "t": 700,
              "v": 0.8
            },
            {
              "t": 1000,
              "v": 0.7
            }
          ],
          "horizCurve": [
            {
              "t": 0,
              "v": -0.2
            },
            {
              "t": 84.64808980204177,
              "v": 0.3166421146716103
            },
            {
              "t": 300,
              "v": 0.8
            },
            {
              "t": 500,
              "v": 0.3
            }
          ]
        },
        "viewmodel": {
          "accumulateRecoil": false,
          "viewmodelPosX": 0,
          "viewmodelPosY": 0,
          "viewmodelPosZ": 0,
          "viewmodelAdsPosZ": 0,
          "handScale": 1,
          "armScale": 1,
          "leftArmOriginX": -0.34,
          "leftArmOriginY": -0.22,
          "leftArmOriginZ": 0.14,
          "leftHandOffsetX": 0,
          "leftHandOffsetY": 0,
          "leftHandOffsetZ": 0,
          "rightArmOriginX": 0.16,
          "rightArmOriginY": -0.22,
          "kickZ": 0.04,
          "viewmodelKickXMult": 1,
          "viewmodelKickYMult": 1,
          "viewmodelKickZMult": 1,
          "randomKickX": 0,
          "randomKickY": 0,
          "randomKickZ": 0,
          "kickPitch": 0.04,
          "kickYaw": 0.025,
          "kickRoll": 0.035,
          "viewmodelRecoilMult": 1,
          "randomPitch": 0.003,
          "randomYaw": 0.004,
          "randomRoll": 0.003,
          "kickTime": 24,
          "returnTime": 130,
          "kickTimePos": 24,
          "returnTimePos": 130,
          "envelopeRetargetRatio": 0.5,
          "envelopeApproachPos": false,
          "envelopeApproachRot": false,
          "envelopeApproachFuncPos": "倒数逼近",
          "envelopeApproachFuncRot": "倒数逼近",
          "envelopeApproachPosF2A": 1,
          "envelopeApproachPosF2B": 0,
          "envelopeApproachPosF2C": 1,
          "envelopeApproachRotF1A": 1,
          "envelopeApproachRotF1B": 0,
          "envelopeApproachRotF1C": 1,
          "envelopeApproachRotF2A": 1,
          "envelopeApproachRotF2B": 0,
          "envelopeApproachRotF2C": 1,
          "recenterDelay": 260,
          "twoStageRecovery": true,
          "twoStageRecoveryPos": true,
          "twoStageRecoveryRot": true,
          "vmPosTailMode": "fastEnd",
          "vmPosTailTimer": 120,
          "vmPosTailRatio": 0.7,
          "vmPosTailSpeed": 0.5,
          "vmRotTailMode": "fastEnd",
          "vmRotTailTimer": 120,
          "vmRotTailRatio": 0.7,
          "vmRotTailSpeed": 1,
          "adsKickScale": 0.06,
          "swayAmount": 0.003,
          "swayRotAmount": 0.0035,
          "bobAmp": 0.014,
          "bobLength": 1,
          "pivotPitchY": 0,
          "pivotPitchZ": 0,
          "pivotYawY": 0,
          "pivotYawZ": 0,
          "pivotRollY": 0,
          "pivotRollZ": 0,
          "sightHeight": 0.07,
          "sightOffsetZ": 0,
          "viewmodelFov": 90,
          "barrelHeatColorLow": "#3d0600",
          "barrelHeatColorMid": "#c81e04",
          "barrelHeatColorHigh": "#ff7b1c",
          "barrelHeatIntensity": 1,
          "barrelHeatPerShot": 0.045,
          "barrelHeatCoolRate": 1,
          "barrelHeatCenter": 0.48,
          "barrelHeatGrad": 0.75,
          "brakeHeatColorLow": "#4a0800",
          "brakeHeatColorMid": "#e02805",
          "brakeHeatColorHigh": "#ff9a2e",
          "brakeHeatPerShot": 0.06,
          "brakeHeatCoolRate": 1.25,
          "brakeHeatCenter": 0.5,
          "brakeHeatGrad": 0
        },
        "audio": {
          "soundPack": "sonniss_hk416",
          "mainShotVolume": 1,
          "mainShotLowShelfDb": 5.5,
          "tailVolume": 1,
          "subPunchVolume": 1,
          "subPunchDelayMs": 0,
          "boltFoleyVolume": 1,
          "boltFoleyDelayMs": 24,
          "hitVolume": 1,
          "headshotEnabled": false,
          "headshotVolume": 1,
          "surfaceImpactVolume": 0.85,
          "impactMetalVolume": 1,
          "impactMetalRing": 0.65,
          "impactConcreteVolume": 1,
          "impactConcreteVol1": 1,
          "impactConcreteVol2": 1,
          "impactConcreteVol3": 1,
          "ricochetVolume": 1,
          "killConfirmVolume": 0.9,
          "stunSoundVolume": 0.85,
          "armorSoundVolume": 0.85,
          "armorBreakSoundVolume": 0.85
        },
        "impact": {
          "particleScale": 1,
          "particleDirLerp": 0.45,
          "tracerEveryN": 1,
          "tracerSpeed": 200,
          "tracerLength": 7,
          "tracerWidth": 0.028,
          "tracerDistScale": 1.2,
          "tracerOpacity": 0.95,
          "tracerColor": "#ff4040",
          "tracerBrightness": 1,
          "tracerHaloMult": 2.8,
          "tracerFadeMs": 35,
          "bloomStrength": 0.45,
          "bloomRadius": 0.55,
          "bloomThreshold": 0.95,
          "trailInstant": true,
          "trailSpeed": 600,
          "trailWidth": 0.014,
          "trailOpacity": 0.35,
          "trailFadeMs": 220,
          "bulletSpeed": 800,
          "bulletLength": 8,
          "bulletWidth": 0.016,
          "bulletDistScale": 1,
          "bulletOpacity": 0.85,
          "bulletBrightness": 1.5,
          "bulletFadeMs": 45,
          "targetBodyWidth": 1,
          "targetBodyHeight": 1,
          "targetHeadSize": 1,
          "movingTargetSlowMult": 0.25,
          "movingTargetSlowMs": 650,
          "decalGlowFloor": true,
          "decalGlowWall": true,
          "decalGlowDurationMs": 450,
          "decalGlowIntensity": 1.6,
          "decalGlowColorStart": "#fff0a8",
          "decalGlowColorEnd": "#ff3800",
          "decalWallSize": 0.16,
          "decalTargetScorch": 1,
          "decalTargetScorchRadius": 1,
          "decalHeadSize": 0.1,
          "targetInfiniteHp": false
        },
        "dummy": {
          "dummyMaxHp": 100,
          "dummyHeadOverkillThreshold": 10,
          "dummyHeadOverkillRange": 75,
          "dummyNeckHp": 40,
          "dummyTorsoHp": 45,
          "dummyPelvisHp": 35,
          "dummyArmHp": 45,
          "dummyHandHp": 25,
          "dummyLegHp": 60,
          "dummyFootHp": 30,
          "dummyArmTransfer": 0.4,
          "dummyLegTransfer": 0.5,
          "dummyArmTransferCap": 25,
          "dummyLegTransferCap": 40,
          "dummyBleedDps": 3,
          "dummyNeckBleedDps": 65,
          "dummyPartialRange": 1,
          "dummyBaseDamage": 30,
          "dummyBaseStaminaDamage": 28,
          "dummyArmorDurability": {
            "lv1": {
              "helmet": 30,
              "upperBody": 75,
              "lowerBody": 65,
              "upperArm": 55,
              "elbow": 55,
              "lowerArm": 55,
              "glove": 55,
              "upperLeg": 55,
              "knee": 55,
              "lowerLeg": 55,
              "boot": 55
            },
            "lv2": {
              "helmet": 50,
              "visor": 50,
              "upperBody": 125,
              "lowerBody": 105,
              "upperArm": 90,
              "elbow": 90,
              "lowerArm": 90,
              "glove": 90,
              "upperLeg": 90,
              "knee": 90,
              "lowerLeg": 90,
              "boot": 90
            },
            "lv3": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv4": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv5": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280
            }
          },
          "dummyAngleFull": 0,
          "dummyAngleGrazing": 80,
          "dummyAngleMax": 1,
          "dummyAngleMin": 0.25,
          "dummyPenAngleFull": 0,
          "dummyPenAngleGrazing": 80,
          "dummyPenMax": 1,
          "dummyPenMin": 0,
          "dummyArmorDmgAngleFull": 0,
          "dummyArmorDmgMax": 25,
          "dummyArmorDmgMin": 5,
          "dummyImpulseScale": 1,
          "dummyWholeBodyKnockbackMult": 0.35,
          "dummyImpHead": 1.35,
          "dummyImpUpperBody": 1,
          "dummyImpLowerBody": 0.9,
          "dummyImpUpperLimb": 0.75,
          "dummyImpLowerLimb": 1.15,
          "dummyMultHeadStam": 1.5,
          "dummyMultNeckStam": 1.35,
          "dummyMultUpperBodyStam": 0.65,
          "dummyMultLowerBodyStam": 0.85,
          "dummyMultUpperLimbStam": 0.85,
          "dummyMultLowerLimbStam": 1.8,
          "dummyArmor1StamRed": 0.05,
          "dummyArmor2StamRed": 0.15,
          "dummyArmor3StamRed": 0.35,
          "dummyArmor4StamRed": 0.85,
          "dummyArmor5StamRed": 0.85,
          "dummyPidKi": 12,
          "dummyPidKd": 24,
          "dummyPoolThreshold": 1.45,
          "dummyPoolDrainMs": 300,
          "dummyKnockdownSpeed": 2.1,
          "dummyRiseMs": 1400,
          "dummyPredictTime": 0.32,
          "dummyStepMargin": 0.045,
          "dummyStepLimit": 6,
          "dummyStableSpeed": 0.12,
          "dummyLiftLimit": 0.78,
          "dummyPelvisSpring": 320,
          "dummyPelvisDamp": 36,
          "dummyStunReleaseMs": 420,
          "dummyStunPositionMs": 0,
          "dummyStunDampingMs": 0,
          "dummyStunGravityMs": 0,
          "dummyStunUprightMs": 0,
          "dummyDeathBoost": 0.65,
          "dummyDeathReleaseMs": 600,
          "dummyDeathPositionMs": 0,
          "dummyDeathDampingMs": 0,
          "dummyDeathGravityMs": 0,
          "dummyDeathUprightMs": 0,
          "dummyHeadKillBoost": 1.1,
          "dummyHeadReleaseMs": 216,
          "dummyHeadPositionMs": 0,
          "dummyHeadDampingMs": 0,
          "dummyHeadGravityMs": 0,
          "dummyHeadUprightMs": 0,
          "dummyBleedReleaseMs": 1050,
          "dummyBleedPositionMs": 0,
          "dummyBleedDampingMs": 0,
          "dummyBleedGravityMs": 0,
          "dummyBleedUprightMs": 0,
          "dummyBraceOnStun": true,
          "dummyBleedBraceChance": 1,
          "dummyDeathBraceChance": 1,
          "dummyStunBraceChance": 1,
          "dummyBraceStrength": 1,
          "dummyBraceMs": 900,
          "dummyBraceSpeed": 1.1,
          "dummyStunExtMs": 600,
          "dummyStaminaRegenDelayMs": 1800,
          "dummyStaminaRegenRate": 65
        },
        "combat": {
          "armorWeightLight": 0.92,
          "armorWeightMedium": 0.82,
          "armorWeightHeavy": 0.68,
          "armorWeightSuperHeavy": 0.55,
          "armorWeightJuggernaut": 0.42,
          "aiBaseSpeed": 4.4,
          "aiSprintMult": 1.22,
          "aiWalkAccel": 14,
          "aiSprintAccel": 7.5,
          "aiDecel": 18,
          "aiStanceTransitionRate": 6.5,
          "aiAdsRaiseRate": 7,
          "aiAdsLowerRate": 9,
          "aiStateStartDelaySec": 0.22,
          "aiCoverRetreatRate": 1,
          "aiBodyHalfWidth": 0.28,
          "aiCoverMarginConservative": 0.36,
          "roleCptSpeedMult": 0.94,
          "roleCptFireCd": 0.62,
          "roleCptSuppressBias": 5,
          "roleSctSpeedMult": 1.18,
          "roleSctFireCd": 0.54,
          "roleRflSpeedMult": 1.02,
          "roleRflFireCd": 0.58,
          "roleRflReloadTime": 1.6,
          "roleRflSuppressBias": -15,
          "roleHvySpeedMult": 0.8,
          "roleHvyFireCd": 0.26,
          "roleHvyReloadTime": 2.4,
          "roleHvySuppressBias": 38
        },
        "ui": {
          "panelSide": "right"
        }
      }
    ),
    // SMG (DL): overrides relative to AR (JE)
    'SMG (DL)': make(
      {
        "move": {
          "walkSpeed": 7,
          "crouchSpeed": 3.4,
          "adsSpeedMult": 1,
          "accel": 95,
          "friction": 10.5,
          "standHeight": 1.68,
          "crouchUpSpeed": 14,
          "strafeTiltMax": 0.02
        },
        "aim": {
          "hipSensitivity": 0.0012,
          "hipFov": 90,
          "adsFov": 60,
          "adsLerpSpeed": 11,
          "adsFastSpeedMult": 2,
          "adsSlowSpeedMult": 0.8,
          "adsMode": "hold",
          "holoFollowsBullet": false,
          "centerOffsetPitchRatio": 1,
          "centerOffsetRollRatio": 1,
          "centerOffsetReturnTime": 160,
          "hipBulletFollow": 0.15,
          "spreadHorizontal": 0,
          "spreadVertical": 0,
          "spreadAdsMult": 0.25,
          "spreadApproachA": 1,
          "spreadApproachB": 0,
          "spreadApproachC": 1,
          "holoRingSize": 1.4,
          "holoRingThickness": 14,
          "holoDotSize": 1.5,
          "holoCrossMode": "center",
          "holoCrossLength": 56,
          "useModelReticle": true,
          "showImpactPoint": true,
          "showCenterCross": true
        },
        "recoil": {
          "rpm": 570,
          "verticalKick": 0.007,
          "verticalRandom": 0.002,
          "horizontalRange": 0.003,
          "horizontalFixed": 0,
          "kickSnappiness": 8,
          "recoveryDelay": 140,
          "recoverySpeed": 15,
          "recoveryFastRatio": 0.7,
          "recoveryFastSpeed": 24,
          "recoverySlowSpeed": 3.5,
          "slowStartMode": "fastEnd",
          "slowStartTimer": 120,
          "slowDelay": 100,
          "crouchMult": 0.9,
          "adsMult": 1,
          "curveStep": 45,
          "curveDecay": 2200,
          "vertCurve": [
            {
              "t": 785.497559,
              "v": 1.05393
            }
          ],
          "horizCurve": [
            {
              "t": 518.507285,
              "v": 0.1641
            }
          ]
        },
        "viewmodel": {
          "accumulateRecoil": false,
          "viewmodelPosX": 0,
          "viewmodelPosY": 0,
          "viewmodelPosZ": 0,
          "viewmodelAdsPosZ": 0,
          "handScale": 1,
          "armScale": 1,
          "leftArmOriginX": -0.34,
          "leftArmOriginY": -0.22,
          "leftArmOriginZ": 0.14,
          "leftHandOffsetX": 0,
          "leftHandOffsetY": 0,
          "leftHandOffsetZ": 0,
          "rightArmOriginX": 0.16,
          "rightArmOriginY": -0.22,
          "kickZ": 0.06,
          "viewmodelKickXMult": 1,
          "viewmodelKickYMult": 1,
          "viewmodelKickZMult": 1,
          "randomKickX": 0,
          "randomKickY": 0,
          "randomKickZ": 0,
          "kickPitch": 0.055,
          "kickYaw": 0.03,
          "kickRoll": 0.045,
          "viewmodelRecoilMult": 1,
          "randomPitch": 0.004,
          "randomYaw": 0.004,
          "randomRoll": 0.003,
          "kickTime": 28,
          "returnTime": 150,
          "kickTimePos": 28,
          "returnTimePos": 150,
          "envelopeRetargetRatio": 0.5,
          "envelopeApproachPos": false,
          "envelopeApproachRot": false,
          "envelopeApproachFuncPos": "倒数逼近",
          "envelopeApproachFuncRot": "倒数逼近",
          "envelopeApproachPosF2A": 1,
          "envelopeApproachPosF2B": 0,
          "envelopeApproachPosF2C": 1,
          "envelopeApproachRotF1A": 1,
          "envelopeApproachRotF1B": 0,
          "envelopeApproachRotF1C": 1,
          "envelopeApproachRotF2A": 1,
          "envelopeApproachRotF2B": 0,
          "envelopeApproachRotF2C": 1,
          "recenterDelay": 300,
          "twoStageRecovery": true,
          "twoStageRecoveryPos": true,
          "twoStageRecoveryRot": true,
          "vmPosTailMode": "fastEnd",
          "vmPosTailTimer": 120,
          "vmPosTailRatio": 0.7,
          "vmPosTailSpeed": 0.5,
          "vmRotTailMode": "fastEnd",
          "vmRotTailTimer": 120,
          "vmRotTailRatio": 0.7,
          "vmRotTailSpeed": 1,
          "adsKickScale": 0.1,
          "swayAmount": 0.0026,
          "swayRotAmount": 0.0032,
          "bobAmp": 0.012,
          "bobLength": 1,
          "pivotPitchY": 0,
          "pivotPitchZ": 0,
          "pivotYawY": 0,
          "pivotYawZ": 0,
          "pivotRollY": 0,
          "pivotRollZ": 0,
          "sightHeight": 0.07,
          "sightOffsetZ": 0,
          "viewmodelFov": 90,
          "fovPunch": 0.65,
          "barrelHeatColorLow": "#3d0600",
          "barrelHeatColorMid": "#c81e04",
          "barrelHeatColorHigh": "#ff7b1c",
          "barrelHeatIntensity": 1,
          "barrelHeatPerShot": 0.045,
          "barrelHeatCoolRate": 1,
          "barrelHeatCenter": 0.48,
          "barrelHeatGrad": 0.75,
          "brakeHeatColorLow": "#4a0800",
          "brakeHeatColorMid": "#e02805",
          "brakeHeatColorHigh": "#ff9a2e",
          "brakeHeatPerShot": 0.06,
          "brakeHeatCoolRate": 1.25,
          "brakeHeatCenter": 0.5,
          "brakeHeatGrad": 0
        },
        "audio": {
          "soundPack": "sonniss_hk416",
          "mainShotVolume": 1,
          "mainShotLowShelfDb": 5.5,
          "tailVolume": 1,
          "subPunchVolume": 1,
          "subPunchDelayMs": 0,
          "boltFoleyVolume": 1,
          "boltFoleyDelayMs": 24,
          "hitVolume": 1,
          "headshotEnabled": false,
          "headshotVolume": 1,
          "surfaceImpactVolume": 0.85,
          "impactMetalVolume": 1,
          "impactMetalRing": 0.65,
          "impactConcreteVolume": 1,
          "impactConcreteVol1": 1,
          "impactConcreteVol2": 1,
          "impactConcreteVol3": 1,
          "ricochetVolume": 1,
          "killConfirmVolume": 0.9,
          "stunSoundVolume": 0.85,
          "armorSoundVolume": 0.85,
          "armorBreakSoundVolume": 0.85
        },
        "impact": {
          "particleScale": 1,
          "particleDirLerp": 0.45,
          "tracerEveryN": 1,
          "tracerSpeed": 200,
          "tracerLength": 7,
          "tracerWidth": 0.028,
          "tracerDistScale": 1.2,
          "tracerOpacity": 0.95,
          "tracerColor": "#ff4040",
          "tracerBrightness": 1,
          "tracerHaloMult": 2.8,
          "tracerFadeMs": 35,
          "bloomStrength": 0.45,
          "bloomRadius": 0.55,
          "bloomThreshold": 0.95,
          "trailInstant": true,
          "trailSpeed": 600,
          "trailWidth": 0.014,
          "trailOpacity": 0.35,
          "trailFadeMs": 220,
          "bulletSpeed": 800,
          "bulletLength": 8,
          "bulletWidth": 0.016,
          "bulletDistScale": 1,
          "bulletOpacity": 0.85,
          "bulletBrightness": 1.5,
          "bulletFadeMs": 45,
          "targetBodyWidth": 1,
          "targetBodyHeight": 1,
          "targetHeadSize": 1,
          "movingTargetSlowMult": 0.25,
          "movingTargetSlowMs": 650,
          "decalGlowFloor": true,
          "decalGlowWall": true,
          "decalGlowDurationMs": 450,
          "decalGlowIntensity": 1.6,
          "decalGlowColorStart": "#fff0a8",
          "decalGlowColorEnd": "#ff3800",
          "decalWallSize": 0.16,
          "decalTargetScorch": 1,
          "decalTargetScorchRadius": 1,
          "decalHeadSize": 0.1,
          "targetInfiniteHp": false
        },
        "dummy": {
          "dummyMaxHp": 100,
          "dummyHeadOverkillThreshold": 10,
          "dummyHeadOverkillRange": 75,
          "dummyNeckHp": 40,
          "dummyTorsoHp": 45,
          "dummyPelvisHp": 35,
          "dummyArmHp": 45,
          "dummyHandHp": 25,
          "dummyLegHp": 60,
          "dummyFootHp": 30,
          "dummyArmTransfer": 0.4,
          "dummyLegTransfer": 0.5,
          "dummyArmTransferCap": 25,
          "dummyLegTransferCap": 40,
          "dummyBleedDps": 3,
          "dummyNeckBleedDps": 65,
          "dummyPartialRange": 1,
          "dummyBaseDamage": 30,
          "dummyBaseStaminaDamage": 28,
          "dummyArmorDurability": {
            "lv1": {
              "helmet": 30,
              "upperBody": 75,
              "lowerBody": 65,
              "upperArm": 55,
              "elbow": 55,
              "lowerArm": 55,
              "glove": 55,
              "upperLeg": 55,
              "knee": 55,
              "lowerLeg": 55,
              "boot": 55
            },
            "lv2": {
              "helmet": 50,
              "visor": 50,
              "upperBody": 125,
              "lowerBody": 105,
              "upperArm": 90,
              "elbow": 90,
              "lowerArm": 90,
              "glove": 90,
              "upperLeg": 90,
              "knee": 90,
              "lowerLeg": 90,
              "boot": 90
            },
            "lv3": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv4": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv5": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280
            }
          },
          "dummyAngleFull": 0,
          "dummyAngleGrazing": 80,
          "dummyAngleMax": 1,
          "dummyAngleMin": 0.25,
          "dummyPenAngleFull": 0,
          "dummyPenAngleGrazing": 80,
          "dummyPenMax": 1,
          "dummyPenMin": 0,
          "dummyArmorDmgAngleFull": 0,
          "dummyArmorDmgMax": 25,
          "dummyArmorDmgMin": 5,
          "dummyImpulseScale": 1,
          "dummyWholeBodyKnockbackMult": 0.35,
          "dummyImpHead": 1.35,
          "dummyImpUpperBody": 1,
          "dummyImpLowerBody": 0.9,
          "dummyImpUpperLimb": 0.75,
          "dummyImpLowerLimb": 1.15,
          "dummyMultHeadStam": 1.5,
          "dummyMultNeckStam": 1.35,
          "dummyMultUpperBodyStam": 0.65,
          "dummyMultLowerBodyStam": 0.85,
          "dummyMultUpperLimbStam": 0.85,
          "dummyMultLowerLimbStam": 1.8,
          "dummyArmor1StamRed": 0.05,
          "dummyArmor2StamRed": 0.15,
          "dummyArmor3StamRed": 0.35,
          "dummyArmor4StamRed": 0.85,
          "dummyArmor5StamRed": 0.85,
          "dummyPidKi": 12,
          "dummyPidKd": 24,
          "dummyPoolThreshold": 1.45,
          "dummyPoolDrainMs": 300,
          "dummyKnockdownSpeed": 2.1,
          "dummyRiseMs": 1400,
          "dummyPredictTime": 0.32,
          "dummyStepMargin": 0.045,
          "dummyStepLimit": 6,
          "dummyStableSpeed": 0.12,
          "dummyLiftLimit": 0.78,
          "dummyPelvisSpring": 320,
          "dummyPelvisDamp": 36,
          "dummyStunReleaseMs": 420,
          "dummyStunPositionMs": 0,
          "dummyStunDampingMs": 0,
          "dummyStunGravityMs": 0,
          "dummyStunUprightMs": 0,
          "dummyDeathBoost": 0.65,
          "dummyDeathReleaseMs": 600,
          "dummyDeathPositionMs": 0,
          "dummyDeathDampingMs": 0,
          "dummyDeathGravityMs": 0,
          "dummyDeathUprightMs": 0,
          "dummyHeadKillBoost": 1.1,
          "dummyHeadReleaseMs": 216,
          "dummyHeadPositionMs": 0,
          "dummyHeadDampingMs": 0,
          "dummyHeadGravityMs": 0,
          "dummyHeadUprightMs": 0,
          "dummyBleedReleaseMs": 1050,
          "dummyBleedPositionMs": 0,
          "dummyBleedDampingMs": 0,
          "dummyBleedGravityMs": 0,
          "dummyBleedUprightMs": 0,
          "dummyBraceOnStun": true,
          "dummyBleedBraceChance": 1,
          "dummyDeathBraceChance": 1,
          "dummyStunBraceChance": 1,
          "dummyBraceStrength": 1,
          "dummyBraceMs": 900,
          "dummyBraceSpeed": 1.1,
          "dummyStunExtMs": 600,
          "dummyStaminaRegenDelayMs": 1800,
          "dummyStaminaRegenRate": 65
        },
        "combat": {
          "armorWeightLight": 0.92,
          "armorWeightMedium": 0.82,
          "armorWeightHeavy": 0.68,
          "armorWeightSuperHeavy": 0.55,
          "armorWeightJuggernaut": 0.42,
          "aiBaseSpeed": 4.4,
          "aiSprintMult": 1.22,
          "aiWalkAccel": 14,
          "aiSprintAccel": 7.5,
          "aiDecel": 18,
          "aiStanceTransitionRate": 6.5,
          "aiAdsRaiseRate": 7,
          "aiAdsLowerRate": 9,
          "aiStateStartDelaySec": 0.22,
          "aiCoverRetreatRate": 1,
          "aiBodyHalfWidth": 0.28,
          "aiCoverMarginConservative": 0.36,
          "roleCptSpeedMult": 0.94,
          "roleCptFireCd": 0.62,
          "roleCptSuppressBias": 5,
          "roleSctSpeedMult": 1.18,
          "roleSctFireCd": 0.54,
          "roleRflSpeedMult": 1.02,
          "roleRflFireCd": 0.58,
          "roleRflReloadTime": 1.6,
          "roleRflSuppressBias": -15,
          "roleHvySpeedMult": 0.8,
          "roleHvyFireCd": 0.26,
          "roleHvyReloadTime": 2.4,
          "roleHvySuppressBias": 38
        },
        "ui": {
          "panelSide": "right"
        }
      }
    ),
    // SG (DL): overrides relative to AR (JE)
    'SG (DL)': make(
      {
        "move": {
          "walkSpeed": 6,
          "crouchSpeed": 2.4,
          "accel": 60,
          "standHeight": 2.2,
          "crouchUpSpeed": 14,
          "strafeTiltMax": 0.024
        },
        "aim": {
          "hipSensitivity": 0.0012,
          "hipFov": 90,
          "adsFov": 75,
          "adsLerpSpeed": 30,
          "adsFastSpeedMult": 2,
          "adsSlowSpeedMult": 0.8,
          "adsMode": "hold",
          "holoFollowsBullet": false,
          "centerOffsetPitchRatio": 1,
          "centerOffsetRollRatio": 1,
          "centerOffsetReturnTime": 160,
          "hipBulletFollow": 1,
          "spreadHorizontal": 0,
          "spreadVertical": 0,
          "spreadAdsMult": 0.25,
          "spreadApproachA": 1,
          "spreadApproachB": 0,
          "spreadApproachC": 1,
          "holoRingSize": 1.4,
          "holoRingThickness": 14,
          "holoDotSize": 1.5,
          "holoCrossMode": "center",
          "holoCrossLength": 56,
          "useModelReticle": true,
          "showImpactPoint": true,
          "showCenterCross": true
        },
        "recoil": {
          "rpm": 95.4,
          "verticalKick": 0.06,
          "verticalRandom": 0.01,
          "horizontalRange": 0.04,
          "horizontalFixed": 0,
          "kickSnappiness": 52,
          "recoveryDelay": 320,
          "recoverySpeed": 4,
          "recoveryFastRatio": 0.7,
          "recoveryFastSpeed": 24,
          "recoverySlowSpeed": 3.5,
          "slowStartMode": "fastEnd",
          "slowStartTimer": 120,
          "slowDelay": 100,
          "crouchMult": 1,
          "adsMult": 1,
          "curveStep": 100,
          "curveDecay": 1200,
          "vertCurve": [
            {
              "t": 0,
              "v": 2.2
            },
            {
              "t": 100,
              "v": 1.6
            },
            {
              "t": 300,
              "v": 1.2
            },
            {
              "t": 600,
              "v": 1
            },
            {
              "t": 1000,
              "v": 0.8
            }
          ],
          "horizCurve": [
            {
              "t": 0,
              "v": 0.4
            },
            {
              "t": 150,
              "v": -0.3
            },
            {
              "t": 350,
              "v": 0.5
            },
            {
              "t": 600,
              "v": 0.2
            },
            {
              "t": 1000,
              "v": 0.1
            }
          ]
        },
        "viewmodel": {
          "accumulateRecoil": false,
          "viewmodelPosX": 0,
          "viewmodelPosY": 0,
          "viewmodelPosZ": 0,
          "viewmodelAdsPosZ": 0,
          "handScale": 1,
          "armScale": 1,
          "leftArmOriginX": -0.34,
          "leftArmOriginY": -0.22,
          "leftArmOriginZ": 0.14,
          "leftHandOffsetX": 0,
          "leftHandOffsetY": 0,
          "leftHandOffsetZ": 0,
          "rightArmOriginX": 0.16,
          "rightArmOriginY": -0.22,
          "kickZ": 0.055,
          "viewmodelKickXMult": 1,
          "viewmodelKickYMult": 1,
          "viewmodelKickZMult": 1,
          "randomKickX": 0,
          "randomKickY": 0,
          "randomKickZ": 0,
          "kickPitch": 0.16,
          "kickYaw": 0.06,
          "kickRoll": 0.1,
          "viewmodelRecoilMult": 1,
          "randomPitch": 0.001,
          "randomYaw": 0.001,
          "randomRoll": 0.001,
          "kickTime": 30,
          "returnTime": 260,
          "kickTimePos": 30,
          "returnTimePos": 260,
          "envelopeRetargetRatio": 0.5,
          "envelopeApproachPos": false,
          "envelopeApproachRot": false,
          "envelopeApproachFuncPos": "倒数逼近",
          "envelopeApproachFuncRot": "倒数逼近",
          "envelopeApproachPosF2A": 1,
          "envelopeApproachPosF2B": 0,
          "envelopeApproachPosF2C": 1,
          "envelopeApproachRotF1A": 1,
          "envelopeApproachRotF1B": 0,
          "envelopeApproachRotF1C": 1,
          "envelopeApproachRotF2A": 1,
          "envelopeApproachRotF2B": 0,
          "envelopeApproachRotF2C": 1,
          "recenterDelay": 300,
          "twoStageRecovery": true,
          "twoStageRecoveryPos": true,
          "twoStageRecoveryRot": true,
          "vmPosTailMode": "fastEnd",
          "vmPosTailTimer": 120,
          "vmPosTailRatio": 0.7,
          "vmPosTailSpeed": 0.5,
          "vmRotTailMode": "fastEnd",
          "vmRotTailTimer": 120,
          "vmRotTailRatio": 0.7,
          "vmRotTailSpeed": 1,
          "adsKickScale": 0.05,
          "swayAmount": 0.003,
          "swayRotAmount": 0.0004,
          "bobAmp": 0.023,
          "bobLength": 1,
          "pivotPitchY": 0,
          "pivotPitchZ": 0,
          "pivotYawY": 0,
          "pivotYawZ": 0,
          "pivotRollY": 0,
          "pivotRollZ": 0,
          "sightHeight": 0.07,
          "sightOffsetZ": 0,
          "viewmodelFov": 90,
          "fovPunch": 1.7,
          "barrelHeatColorLow": "#3d0600",
          "barrelHeatColorMid": "#c81e04",
          "barrelHeatColorHigh": "#ff7b1c",
          "barrelHeatIntensity": 1,
          "barrelHeatPerShot": 0.045,
          "barrelHeatCoolRate": 1,
          "barrelHeatCenter": 0.48,
          "barrelHeatGrad": 0.75,
          "brakeHeatColorLow": "#4a0800",
          "brakeHeatColorMid": "#e02805",
          "brakeHeatColorHigh": "#ff9a2e",
          "brakeHeatPerShot": 0.06,
          "brakeHeatCoolRate": 1.25,
          "brakeHeatCenter": 0.5,
          "brakeHeatGrad": 0
        },
        "audio": {
          "soundPack": "sonniss_hk416",
          "mainShotVolume": 1,
          "mainShotLowShelfDb": 5.5,
          "tailVolume": 1,
          "subPunchVolume": 1,
          "subPunchDelayMs": 0,
          "boltFoleyVolume": 1,
          "boltFoleyDelayMs": 24,
          "hitVolume": 1,
          "headshotEnabled": false,
          "headshotVolume": 1,
          "surfaceImpactVolume": 0.85,
          "impactMetalVolume": 1,
          "impactMetalRing": 0.65,
          "impactConcreteVolume": 1,
          "impactConcreteVol1": 1,
          "impactConcreteVol2": 1,
          "impactConcreteVol3": 1,
          "ricochetVolume": 1,
          "killConfirmVolume": 0.9,
          "stunSoundVolume": 0.85,
          "armorSoundVolume": 0.85,
          "armorBreakSoundVolume": 0.85
        },
        "impact": {
          "particleScale": 1,
          "particleDirLerp": 0.45,
          "tracerEveryN": 1,
          "tracerSpeed": 200,
          "tracerLength": 7,
          "tracerWidth": 0.028,
          "tracerDistScale": 1.2,
          "tracerOpacity": 0.95,
          "tracerColor": "#ff4040",
          "tracerBrightness": 1,
          "tracerHaloMult": 2.8,
          "tracerFadeMs": 35,
          "bloomStrength": 0.45,
          "bloomRadius": 0.55,
          "bloomThreshold": 0.95,
          "trailInstant": true,
          "trailSpeed": 600,
          "trailWidth": 0.014,
          "trailOpacity": 0.35,
          "trailFadeMs": 220,
          "bulletSpeed": 800,
          "bulletLength": 8,
          "bulletWidth": 0.016,
          "bulletDistScale": 1,
          "bulletOpacity": 0.85,
          "bulletBrightness": 1.5,
          "bulletFadeMs": 45,
          "targetBodyWidth": 1,
          "targetBodyHeight": 1,
          "targetHeadSize": 1,
          "movingTargetSlowMult": 0.25,
          "movingTargetSlowMs": 650,
          "decalGlowFloor": true,
          "decalGlowWall": true,
          "decalGlowDurationMs": 450,
          "decalGlowIntensity": 1.6,
          "decalGlowColorStart": "#fff0a8",
          "decalGlowColorEnd": "#ff3800",
          "decalWallSize": 0.16,
          "decalTargetScorch": 1,
          "decalTargetScorchRadius": 1,
          "decalHeadSize": 0.1,
          "targetInfiniteHp": false
        },
        "dummy": {
          "dummyMaxHp": 100,
          "dummyHeadOverkillThreshold": 10,
          "dummyHeadOverkillRange": 75,
          "dummyNeckHp": 40,
          "dummyTorsoHp": 45,
          "dummyPelvisHp": 35,
          "dummyArmHp": 45,
          "dummyHandHp": 25,
          "dummyLegHp": 60,
          "dummyFootHp": 30,
          "dummyArmTransfer": 0.4,
          "dummyLegTransfer": 0.5,
          "dummyArmTransferCap": 25,
          "dummyLegTransferCap": 40,
          "dummyBleedDps": 3,
          "dummyNeckBleedDps": 65,
          "dummyPartialRange": 1,
          "dummyBaseDamage": 30,
          "dummyBaseStaminaDamage": 28,
          "dummyArmorDurability": {
            "lv1": {
              "helmet": 30,
              "upperBody": 75,
              "lowerBody": 65,
              "upperArm": 55,
              "elbow": 55,
              "lowerArm": 55,
              "glove": 55,
              "upperLeg": 55,
              "knee": 55,
              "lowerLeg": 55,
              "boot": 55
            },
            "lv2": {
              "helmet": 50,
              "visor": 50,
              "upperBody": 125,
              "lowerBody": 105,
              "upperArm": 90,
              "elbow": 90,
              "lowerArm": 90,
              "glove": 90,
              "upperLeg": 90,
              "knee": 90,
              "lowerLeg": 90,
              "boot": 90
            },
            "lv3": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv4": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280,
              "boot": 280
            },
            "lv5": {
              "helmet": 160,
              "visor": 160,
              "mask": 160,
              "neck": 160,
              "upperBody": 400,
              "lowerBody": 340,
              "upperArm": 280,
              "elbow": 280,
              "lowerArm": 280,
              "glove": 280,
              "upperLeg": 280,
              "knee": 280,
              "lowerLeg": 280
            }
          },
          "dummyAngleFull": 0,
          "dummyAngleGrazing": 80,
          "dummyAngleMax": 1,
          "dummyAngleMin": 0.25,
          "dummyPenAngleFull": 0,
          "dummyPenAngleGrazing": 80,
          "dummyPenMax": 1,
          "dummyPenMin": 0,
          "dummyArmorDmgAngleFull": 0,
          "dummyArmorDmgMax": 25,
          "dummyArmorDmgMin": 5,
          "dummyImpulseScale": 1,
          "dummyWholeBodyKnockbackMult": 0.35,
          "dummyImpHead": 1.35,
          "dummyImpUpperBody": 1,
          "dummyImpLowerBody": 0.9,
          "dummyImpUpperLimb": 0.75,
          "dummyImpLowerLimb": 1.15,
          "dummyMultHeadStam": 1.5,
          "dummyMultNeckStam": 1.35,
          "dummyMultUpperBodyStam": 0.65,
          "dummyMultLowerBodyStam": 0.85,
          "dummyMultUpperLimbStam": 0.85,
          "dummyMultLowerLimbStam": 1.8,
          "dummyArmor1StamRed": 0.05,
          "dummyArmor2StamRed": 0.15,
          "dummyArmor3StamRed": 0.35,
          "dummyArmor4StamRed": 0.85,
          "dummyArmor5StamRed": 0.85,
          "dummyPidKi": 12,
          "dummyPidKd": 24,
          "dummyPoolThreshold": 1.45,
          "dummyPoolDrainMs": 300,
          "dummyKnockdownSpeed": 2.1,
          "dummyRiseMs": 1400,
          "dummyPredictTime": 0.32,
          "dummyStepMargin": 0.045,
          "dummyStepLimit": 6,
          "dummyStableSpeed": 0.12,
          "dummyLiftLimit": 0.78,
          "dummyPelvisSpring": 320,
          "dummyPelvisDamp": 36,
          "dummyStunReleaseMs": 420,
          "dummyStunPositionMs": 0,
          "dummyStunDampingMs": 0,
          "dummyStunGravityMs": 0,
          "dummyStunUprightMs": 0,
          "dummyDeathBoost": 0.65,
          "dummyDeathReleaseMs": 600,
          "dummyDeathPositionMs": 0,
          "dummyDeathDampingMs": 0,
          "dummyDeathGravityMs": 0,
          "dummyDeathUprightMs": 0,
          "dummyHeadKillBoost": 1.1,
          "dummyHeadReleaseMs": 216,
          "dummyHeadPositionMs": 0,
          "dummyHeadDampingMs": 0,
          "dummyHeadGravityMs": 0,
          "dummyHeadUprightMs": 0,
          "dummyBleedReleaseMs": 1050,
          "dummyBleedPositionMs": 0,
          "dummyBleedDampingMs": 0,
          "dummyBleedGravityMs": 0,
          "dummyBleedUprightMs": 0,
          "dummyBraceOnStun": true,
          "dummyBleedBraceChance": 1,
          "dummyDeathBraceChance": 1,
          "dummyStunBraceChance": 1,
          "dummyBraceStrength": 1,
          "dummyBraceMs": 900,
          "dummyBraceSpeed": 1.1,
          "dummyStunExtMs": 600,
          "dummyStaminaRegenDelayMs": 1800,
          "dummyStaminaRegenRate": 65
        },
        "combat": {
          "armorWeightLight": 0.92,
          "armorWeightMedium": 0.82,
          "armorWeightHeavy": 0.68,
          "armorWeightSuperHeavy": 0.55,
          "armorWeightJuggernaut": 0.42,
          "aiBaseSpeed": 4.4,
          "aiSprintMult": 1.22,
          "aiWalkAccel": 14,
          "aiSprintAccel": 7.5,
          "aiDecel": 18,
          "aiStanceTransitionRate": 6.5,
          "aiAdsRaiseRate": 7,
          "aiAdsLowerRate": 9,
          "aiStateStartDelaySec": 0.22,
          "aiCoverRetreatRate": 1,
          "aiBodyHalfWidth": 0.28,
          "aiCoverMarginConservative": 0.36,
          "roleCptSpeedMult": 0.94,
          "roleCptFireCd": 0.62,
          "roleCptSuppressBias": 5,
          "roleSctSpeedMult": 1.18,
          "roleSctFireCd": 0.54,
          "roleRflSpeedMult": 1.02,
          "roleRflFireCd": 0.58,
          "roleRflReloadTime": 1.6,
          "roleRflSuppressBias": -15,
          "roleHvySpeedMult": 0.8,
          "roleHvyFireCd": 0.26,
          "roleHvyReloadTime": 2.4,
          "roleHvySuppressBias": 38
        },
        "ui": {
          "panelSide": "right"
        }
      }
    ),
    // AR (JE) factory = DEFAULT_CONFIG
    'AR (JE)': structuredClone(DEFAULT_CONFIG)
  };
}

const FACTORY_PRESETS = buildFactoryPresets();
let PRESETS = {};
let activePreset = DEFAULT_PRESET;

const CONFIG = structuredClone(DEFAULT_CONFIG);

/* ---------------- 后坐力曲线常量 ---------------- */
const RECOIL_CURVE_MAX = 1000;   // 横轴：开火时间上限 (ms)
const CURVE_V_MAX = 3;           // 纵轴：倍率上限
const CURVE_V_MIN = -3;          // 纵轴：倍率下限
/* ---------------- 本地存储（仅本地开发启用） ---------------- */
const STORAGE_KEY = 'repechage.config.v1';
// 只有本地开发服务器才读写 localStorage；线上 Pages 忽略并清除，刷新始终回到 DEFAULT_CONFIG
const PERSIST_CONFIG = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);

function mergeSavedConfig(target, source) {
  // 旧预设的护甲开关和音量同时控制破甲，独立设置优先。
  if ('armorBreakSoundEnabled' in target) {
    source = {
      armorBreakSoundEnabled: source.armorSoundEnabled,
      armorBreakSoundVolume: source.armorSoundVolume,
      ...source
    };
  }
  // 旧预设的共用概率只填补未单独设置的分组。
  if ('dummyStunBraceChance' in target && Number.isFinite(source.dummyBraceChance)) {
    const chance = THREE.MathUtils.clamp(source.dummyBraceChance, 0, 1);
    source = {
      dummyHeadBraceChance: chance, dummyBleedBraceChance: chance,
      dummyDeathBraceChance: chance, dummyStunBraceChance: chance, ...source
    };
  }
  // 旧七类死因配置合并到三组，头颈沿用头部，普通沿用上躯干。
  if ('dummyHeadReleaseMs' in target && 'dummyCustomDeathTimes' in source && !('dummyHeadReleaseMs' in source)) {
    const base = source.dummyDeathReleaseMs ?? 600;
    const custom = source.dummyCustomDeathTimes;
    source = {
      ...source,
      dummyHeadReleaseMs: custom ? source.dummyDeathHeadMs : Math.round(base * 0.36),
      dummyBleedReleaseMs: custom ? source.dummyDeathBleedMs : Math.round(base * 1.75),
      dummyDeathReleaseMs: custom ? source.dummyDeathTorsoMs : base
    };
    for (const channel of ['Position', 'Damping', 'Gravity', 'Upright']) {
      const value = source['dummyDeath' + channel + 'Ms'];
      source['dummyHead' + channel + 'Ms'] = source['dummyBleed' + channel + 'Ms'] = value;
    }
  }
  // 旧预设若只有 crouchLerpSpeed 而没有拆分上下蹲速度，则用其回退。
  if ('move' in target && source.move && Number.isFinite(source.move.crouchLerpSpeed)) {
    const legacy = source.move.crouchLerpSpeed;
    source = {
      ...source,
      move: {
        crouchDownSpeed: legacy,
        crouchUpSpeed: legacy,
        ...source.move
      }
    };
  }
  for (const key of Object.keys(target)) {
    if (!(key in source)) continue;
    const cur = target[key];
    const saved = source[key];
    if (key === 'vertCurve' || key === 'horizCurve') {
      if (Array.isArray(saved)) {
        const cleaned = saved
          .filter((p) => p && Number.isFinite(p.t) && Number.isFinite(p.v))
          .map((p) => ({
            t: Math.min(RECOIL_CURVE_MAX, Math.max(0, p.t)),
            v: Math.min(CURVE_V_MAX, Math.max(CURVE_V_MIN, p.v))
          }))
          .sort((a, b) => a.t - b.t);
        if (cleaned.length) target[key] = cleaned;
      }
      continue;
    }
    if (cur && typeof cur === 'object' && !Array.isArray(cur)) {
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        mergeSavedConfig(cur, saved);
      }
    } else if (typeof saved === typeof cur) {
      if (typeof saved === 'number') {
        if (Number.isFinite(saved)) target[key] = saved;
      } else if (key === 'adsMode') {
        if (saved === 'hold' || saved === 'toggle') target[key] = saved;
      } else if (key === 'fireMode') {
        if (saved === 'auto' || saved === 'semi') target[key] = saved;
      } else if (key === 'slowStartMode' || key === 'recenterSlowStartMode' ||
                 key === 'vmPosTailMode' || key === 'vmRotTailMode') {
        if (saved === 'fastEnd' || saved === 'fastTimer' || saved === 'fastRatio') target[key] = saved;
      } else if (key === 'soundPack') {
        if (saved === 'sonniss_hk416' || saved === 'snake_556') target[key] = saved;
      } else {
        target[key] = saved;
      }
    }
  }
}

// 仅迁移旧本地快照的两个开关，保留音量与其他调参。
function migrateHitAudio(audio) {
  audio.headshotEnabled = DEFAULT_CONFIG.audio.headshotEnabled;
  audio.killConfirmEnabled = DEFAULT_CONFIG.audio.killConfirmEnabled;
}

function loadSavedConfig(target) {
  if (!PERSIST_CONFIG) {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PRESET_STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
    return;
  }
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return;
  }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object') {
      mergeSavedConfig(target, saved);
      migrateHitAudio(target.audio);
      if (target.dummy.dummyScale === 1.2) target.dummy.dummyScale = 1;
    }
  } catch (e) {
    /* 存储损坏时忽略，使用默认值 */
  }
}

function saveConfig() {
  // 先更新内存中的当前预设，保证线上（不持久化）切换预设也不丢改动
  PRESETS[activePreset] = structuredClone(CONFIG);
  if (!PERSIST_CONFIG) return;
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify({
      version: 1,
      spatialHeadshots: true,
      humanRig: true,
      active: activePreset,
      presets: PRESETS
    }));
    // 旧的单配置 key 已完成迁移，避免下次启动覆盖预设
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    /* 隐私模式 / 存储不可用时静默失败 */
  }
}

function initPresets() {
  PRESETS = {};
  for (const label of PRESET_LABELS) {
    PRESETS[label] = structuredClone(FACTORY_PRESETS[label]);
  }
  // 本地旧版单配置（或本次启动的 CONFIG）作为开屏默认预设（AR (JE)）的初始值，保留用户已有手感
  PRESETS[LEGACY_SEED_PRESET] = structuredClone(CONFIG);

  if (PERSIST_CONFIG) {
    let raw = null;
    try {
      raw = localStorage.getItem(PRESET_STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
    if (raw) {
      try {
        const saved = JSON.parse(raw);
        if (saved && saved.presets && typeof saved.presets === 'object') {
          for (const label of PRESET_LABELS) {
            const preset = saved.presets[label];
            if (preset && typeof preset === 'object' && !Array.isArray(preset)) {
              mergeSavedConfig(PRESETS[label], preset);
              if (!saved.humanRig && label === DEFAULT_PRESET && preset.dummy?.dummyScale === 1.2) {
                PRESETS[label].dummy.dummyScale = 1;
              }
              if (!saved.spatialHeadshots) migrateHitAudio(PRESETS[label].audio);
            }
          }
        }
      } catch (e) {
        /* 损坏时使用出厂值 */
      }
    }
  }

  // 开屏固定使用 DEFAULT_PRESET（AR (JE)）；各预设参数仍保存，但不恢复上次选中项
  activePreset = DEFAULT_PRESET;
  deepAssign(CONFIG, structuredClone(PRESETS[activePreset]));
}

loadSavedConfig(CONFIG);
initPresets();

function deepAssign(target, source) {
  for (const key of Object.keys(source)) {
    const sv = source[key];
    if (sv && typeof sv === 'object' && !Array.isArray(sv) &&
        target[key] && typeof target[key] === 'object') {
      deepAssign(target[key], sv);
    } else {
      target[key] = sv;
    }
  }
}

function selectPreset(label, presets = PRESETS) {
  PRESETS = presets;
  activePreset = label;
}

export { CONFIG, DEFAULT_CONFIG, activePreset, PRESET_LABELS, saveConfig, PRESETS,
  selectPreset, deepAssign, FACTORY_PRESETS, mergeSavedConfig, DEFAULT_PRESET,
  RECOIL_CURVE_MAX, CURVE_V_MAX, CURVE_V_MIN };
