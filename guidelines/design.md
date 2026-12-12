# design.md — 当前实现设计（唯一事实）

> **维护规则**：本文件是项目的唯一设计事实。任何行为、参数、默认值或交互改动，都必须先更新本文件，再推送。
> 依据：`index.html` 当前实现（2026-12-06）。`guidelines/fps.md`、`README.md`、`handoff.final.md` 暂不作为规范维护。

---

## 1. 运行与交付约束

- 单文件应用：HTML / CSS / `<script type="module">` 全部在 `index.html`；无构建步骤、无包管理器、无测试套件。本地静态资源包括根目录 `gun.glb`（M4 + EOTech 枪模）与 `audio/` 目录下的 5.56mm 步枪干湿分离实录、42ms 枪机 Foley 及弹壳落地音效（`m4_556_dry.wav`、`m4_556_tail.wav`、`m4_bolt_fast_01..02.wav`、`m4_shell_drop_01..03.wav` 等，来源见 `audio/CREDITS.md`）。
- 依赖通过 importmap 从 unpkg 加载，运行时需要联网：
  - `three@0.160.0`（含 `three/addons/` 的 `GLTFLoader`）
  - `lil-gui@0.19.2`
- 本地验证用任意静态服务器（如 `python -m http.server`）打开，不用 `file://`。
- 部署：GitHub Pages 从 `main` 根目录构建，push 即上线；未经要求不推送。
- 公开仓库：不提交密钥、token 或个人凭据。

---

## 2. 默认值系统

- `DEFAULT_CONFIG` 是 **AR (JE)** 预设的出厂默认值；`FACTORY_PRESETS` 是六个手感预设的出厂值（其余五个以 `DEFAULT_CONFIG` 为底，覆盖各自差异，见 2.3）。
- `CONFIG = structuredClone(DEFAULT_CONFIG)` 是**当前预设**的运行时配置；渲染、物理、弹道全部直接读写 `CONFIG`。
- 调参面板顶部有预设下拉：`AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)`，**开屏默认 `AR (JE)`**。
- 切换预设：先把当前 `CONFIG` 快照存回原预设，再把目标预设深拷贝进 `CONFIG`，刷新全部控制器、全息外圈距离与曲线编辑器；切换本身也立即保存。
- 调参面板直接读写 `CONFIG`；任一控件或曲线变化都会实时存回当前预设（内存），本地开发同时写入 `localStorage`。
- **本地持久化（仅本地开发）**：`localhost` / `127.0.0.1` / `::1` 下，任一控件变化即写入 `localStorage`，下次启动恢复各预设参数；但**开屏固定选中 `DEFAULT_PRESET`（AR (JE)）**，不恢复上次选中项。
- **线上 Pages**：不读取也不写入 `localStorage`，并会清除已有 key；刷新后始终回到开屏默认 `AR (JE)` 与其余出厂预设。
- 发布默认值：推荐在本地页面点 **Export All Presets**，再运行 `node tools/sync-defaults.mjs`（默认读剪贴板），自动把浏览器预设写回 `DEFAULT_CONFIG` / `FACTORY_PRESETS`，并同步本文件 2.1 / 2.3；也可以手动把 **Copy Config JSON** 的结果写回 `DEFAULT_CONFIG`。本地存储只影响当前浏览器的本地开发会话。
- 同步脚本：`tools/sync-defaults.mjs` 默认读取 Downloads 中最新的 `repechage-presets-*.json`，找不到时读剪贴板；支持 `--file` / `--stdin` / `--downloads` / `--clipboard` 输入、`--dry-run` 预览、`--check` 只检查不写入；首次运行可能重排 `buildFactoryPresets` 与本文件 2.3 表格，之后重复运行幂等。
- **Reset Preset**：只把**当前预设**恢复为其出厂值；本地开发时同时覆盖写入本地存储。
- 面板底部按钮：`Reset Preset`、`Copy Config JSON`、`Export All Presets`、`Download All Presets`、`Import All Presets`（导入 `{ version, active, presets }` 完整 JSON，覆盖六个预设并应用其中的 `active`；剪贴板失败时回退到 textarea + `execCommand`）。`Download All Presets` 直接下载 `repechage-presets-<timestamp>.json`，供同步脚本自动检测。

### 2.1 默认配置

AR (JE) 的出厂默认（`DEFAULT_CONFIG`）：

```json
{
  "move": {
    "walkSpeed": 6.5,
    "crouchSpeed": 3.2,
    "adsSpeedMult": 0.65,
    "firingMovePenalty": 30,
    "firingMovePenaltyDuration": 250,
    "accel": 65,
    "friction": 11,
    "standHeight": 1.83,
    "crouchHeight": 1.1,
    "crouchLerpSpeed": 14,
    "strafeTiltMax": 0,
    "strafeTiltSpeed": 10
  },
  "aim": {
    "hipSensitivity": 0.0011,
    "hipFov": 95,
    "adsFov": 54,
    "adsLerpSpeed": 10,
    "adsRaiseSpeedMult": 1,
    "adsLowerSpeedMult": 1,
    "adsFastSpeedMult": 2.518,
    "adsSlowSpeedMult": 0.696,
    "adsSegmentPos": 0.7,
    "adsMode": "toggle",
    "holoFollowsBullet": true,
    "holoBulletFollow": 1,
    "impactFollowScreen": 1,
    "centerOffsetPitchRatio": 0.382,
    "centerOffsetRollRatio": 0.009,
    "centerOffsetPitchAttackTime": 30,
    "centerOffsetRollAttackTime": 30,
    "centerOffsetReturnTime": 217,
    "hipBulletFollow": 0,
    "spreadHorizontal": 0.976,
    "spreadVertical": 0.803,
    "spreadAdsMult": 0.126,
    "spreadApproachA": 7.813,
    "spreadApproachB": 0.01,
    "spreadApproachC": 1.236,
    "holoRingDist": 60,
    "holoRingSize": 1.6,
    "holoRingThickness": 12,
    "holoDotSize": 0.8,
    "holoCrossMode": "outward",
    "holoCrossLength": 38,
    "holoCrossThickness": 12,
    "useModelReticle": false,
    "showImpactPoint": false,
    "showCenterCross": false
  },
  "recoil": {
    "enabled": true,
    "rpm": 600,
    "fireMode": "auto",
    "firstShotMult": 1,
    "verticalKick": 0.0089,
    "verticalRandom": 0.0003,
    "horizontalRange": 0,
    "horizontalFixed": -0.013,
    "kickSnappiness": 25,
    "recoveryDelay": 160,
    "recoverySpeed": 11.5,
    "twoStageRecovery": true,
    "recoveryFastRatio": 0.81,
    "recoveryFastSpeed": 14,
    "recoverySlowSpeed": 3.8,
    "slowStartMode": "fastTimer",
    "slowStartTimer": 260,
    "slowStartRatio": 0.7,
    "slowDelay": 0,
    "crouchMult": 0.8,
    "adsMult": 0.8,
    "smoothingEnabled": false,
    "smoothingThreshold": 4,
    "smoothingMult": 1,
    "curveStep": 50,
    "curveDecay": 2000,
    "vertCurve": [
      {
        "t": 0,
        "v": 1.858629
      },
      {
        "t": 241.504876,
        "v": 1.308168
      },
      {
        "t": 441.747581,
        "v": 1.6641
      },
      {
        "t": 601.941746,
        "v": 0.748846
      },
      {
        "t": 785.497559,
        "v": 1.05393
      },
      {
        "t": 999.0897781073149,
        "v": 1.3081675384004239
      }
    ],
    "horizCurve": [
      {
        "t": 0,
        "v": -0.293527
      },
      {
        "t": 71.29857610415456,
        "v": -0.12249445511122925
      },
      {
        "t": 174.75730726278036,
        "v": 0.7326670501191739
      },
      {
        "t": 331.61409321295497,
        "v": 0.6309721348649364
      },
      {
        "t": 508.49514970996034,
        "v": -0.039290088718220595
      },
      {
        "t": 605.2791240196425,
        "v": -0.7835114042637707
      },
      {
        "t": 685.3762062069657,
        "v": -0.020799539856991345
      },
      {
        "t": 868.9320195529148,
        "v": 0.2842852059057206
      },
      {
        "t": 992.4150212583714,
        "v": -0.12249445511122925
      }
    ]
  },
  "viewmodel": {
    "recoilEnabled": true,
    "accumulateRecoil": true,
    "viewmodelPosX": -0.13,
    "viewmodelPosY": 0.044,
    "viewmodelPosZ": 0.174,
    "viewmodelAdsPosX": 0,
    "viewmodelAdsPosY": 0,
    "viewmodelAdsPosZ": 0.13,
    "visualRotPitch": 0,
    "visualRotYaw": 0,
    "visualRotRoll": 0,
    "visualRotAdsReset": true,
    "showHands": true,
    "handScale": 1.35,
    "armScale": 1.25,
    "leftArmOriginX": -0.32,
    "leftArmOriginY": -0.1,
    "leftArmOriginZ": 0.58,
    "leftHandOffsetX": -0.004,
    "leftHandOffsetY": 0.01,
    "leftHandOffsetZ": -0.122,
    "rightArmOriginX": 0.29,
    "rightArmOriginY": -0.03,
    "rightArmOriginZ": 0.42,
    "rightHandOffsetX": 0,
    "rightHandOffsetY": 0,
    "rightHandOffsetZ": 0,
    "kickX": 0,
    "kickY": 0,
    "kickZ": 0.0432,
    "viewmodelKickXMult": 0.067,
    "viewmodelKickYMult": 0.067,
    "viewmodelKickZMult": 0.4,
    "randomKickX": 0.0004,
    "randomKickY": 0.0017,
    "randomKickZ": 0.0036,
    "kickPitch": 0.11,
    "kickYaw": 0.0162,
    "kickRoll": 0.0263,
    "viewmodelRecoilMult": 0.1,
    "randomPitch": 0.0025,
    "randomYaw": 0.0012,
    "randomRoll": 0.0017,
    "kickTime": 70,
    "returnTime": 220,
    "kickTimePos": 40,
    "returnTimePos": 290,
    "envelopeRetargetRatio": 1,
    "envelopeRetargetPos": true,
    "envelopeRetargetRot": true,
    "envelopeApproachPos": true,
    "envelopeApproachRot": true,
    "envelopeApproachFuncPos": "指数逼近",
    "envelopeApproachFuncRot": "指数逼近",
    "envelopeApproachPosF1A": 1,
    "envelopeApproachPosF1B": 0,
    "envelopeApproachPosF1C": 1,
    "envelopeApproachPosF2A": 4.785,
    "envelopeApproachPosF2B": 0.328,
    "envelopeApproachPosF2C": 1.648,
    "envelopeApproachRotF1A": 10,
    "envelopeApproachRotF1B": 0.2,
    "envelopeApproachRotF1C": 5,
    "envelopeApproachRotF2A": 5.405,
    "envelopeApproachRotF2B": 0.238,
    "envelopeApproachRotF2C": 1.107,
    "envelopeApproachDecayTime": 400,
    "approachTwoStage": false,
    "approachFastRatio": 0.3,
    "approachFastSpeedMult": 3,
    "approachSlowSpeedMult": 0.5,
    "recenterDelay": 0,
    "twoStageRecovery": false,
    "twoStageRecoveryPos": false,
    "twoStageRecoveryRot": false,
    "vmPosTailMode": "fastTimer",
    "vmPosTailTimer": 90,
    "vmPosTailRatio": 0.844,
    "vmPosTailSpeed": 0.2,
    "vmRotTailMode": "fastTimer",
    "vmRotTailTimer": 60,
    "vmRotTailRatio": 0.195,
    "vmRotTailSpeed": 1.06,
    "adsKickScale": 0.46,
    "swayAmount": 0.0002,
    "swayRotAmount": 0.0006,
    "swayMax": 0.04,
    "bobFreq": 10,
    "bobAmp": 0.003,
    "bobLength": 1.15,
    "pivotPitchX": 0,
    "pivotPitchY": -0.035,
    "pivotPitchZ": 0.47,
    "pivotYawX": 0,
    "pivotYawY": 0.04,
    "pivotYawZ": 0.3,
    "pivotRollX": 0,
    "pivotRollY": 0.055,
    "pivotRollZ": -0.095,
    "showPivot": false,
    "sightHeight": 0.068,
    "sightOffsetY": 0,
    "sightOffsetZ": -0.018,
    "viewmodelFov": 68,
    "fovPunch": 0.5,
    "barrelHeatColorLow": "#130401",
    "barrelHeatColorMid": "#3c0801",
    "barrelHeatColorHigh": "#85050b",
    "barrelHeatIntensity": 1.15,
    "barrelHeatPerShot": 0.015,
    "barrelHeatCoolRate": 0.3,
    "barrelHeatCenter": 0.04,
    "barrelHeatGrad": 0.7,
    "brakeHeatColorLow": "#180401",
    "brakeHeatColorMid": "#440a03",
    "brakeHeatColorHigh": "#800000",
    "brakeHeatIntensity": 1.15,
    "brakeHeatPerShot": 0.015,
    "brakeHeatCoolRate": 0.25,
    "brakeHeatCenter": 1,
    "brakeHeatGrad": 0.05
  },
  "audio": {
    "soundPack": "snake_556",
    "shotEnabled": true,
    "shotVolume": 1,
    "mainShotEnabled": true,
    "mainShotVolume": 0.35,
    "mainShotLowShelfDb": 5.5,
    "mainShotDelayMs": 0,
    "tailEnabled": true,
    "tailVolume": 0.7,
    "tailDelayMs": 14,
    "subPunchEnabled": true,
    "subPunchVolume": 0.3,
    "subPunchDelayMs": 45,
    "boltFoleyEnabled": true,
    "boltFoleyVolume": 1,
    "boltFoleyDelayMs": 14,
    "hitEnabled": true,
    "hitVolume": 0.85,
    "headshotEnabled": true,
    "headshotVolume": 1,
    "surfaceImpactEnabled": true,
    "surfaceImpactVolume": 1,
    "impactMetalVolume": 2,
    "impactMetalVol1": 1,
    "impactMetalVol2": 1,
    "impactMetalVol3": 1,
    "impactMetalVol4": 1,
    "impactMetalRing": 0.65,
    "impactArmorPlateVolume": 1,
    "impactConcreteVolume": 0.45,
    "impactConcreteVol1": 1,
    "impactConcreteVol2": 0.8,
    "impactConcreteVol3": 0,
    "ricochetVolume": 0.5,
    "impactDistanceDelay": true,
    "hitComboPitch": true,
    "killConfirmEnabled": true,
    "killConfirmVolume": 0.95,
    "stunSoundEnabled": true,
    "stunSoundVolume": 0.85,
    "armorSoundEnabled": true,
    "armorSoundVolume": 0.9,
    "hitDuckingEnabled": true,
    "hitDuckingAmount": 0.3
  },
  "impact": {
    "particlesEnabled": true,
    "particleScale": 1.25,
    "particleDirLerp": 1,
    "tracerEnabled": true,
    "tracerInstant": false,
    "tracerEveryN": 5,
    "tracerSpeed": 890,
    "tracerLength": 24,
    "tracerWidth": 0.024,
    "tracerDistScale": 1.8,
    "tracerOpacity": 1,
    "tracerColor": "#da1010",
    "tracerBrightness": 5.6,
    "tracerHaloMult": 2.2,
    "tracerFadeMs": 0,
    "bloomEnabled": true,
    "bloomStrength": 0.55,
    "bloomRadius": 1.2,
    "bloomThreshold": 1.4,
    "trailEnabled": true,
    "trailInstant": false,
    "trailSpeed": 720,
    "trailWidth": 0.012,
    "trailOpacity": 0.25,
    "trailFadeMs": 600,
    "bulletEnabled": true,
    "bulletInstant": false,
    "bulletSpeed": 860,
    "bulletLength": 10,
    "bulletWidth": 0.014,
    "bulletDistScale": 1.6,
    "bulletOpacity": 1,
    "bulletBrightness": 1.4,
    "bulletFadeMs": 0,
    "ricochetEnabled": true,
    "ricochetMinAngle": 60,
    "targetBodyWidth": 0.85,
    "targetBodyHeight": 0.8,
    "targetHeadSize": 0.85,
    "movingTargetSlowMult": 0.6,
    "movingTargetSlowMs": 200,
    "decalGlowEnabled": true,
    "decalGlowFloor": false,
    "decalGlowWall": false,
    "decalGlowTarget": true,
    "decalGlowHead": true,
    "decalGlowDurationMs": 1480,
    "decalGlowSize": 0.55,
    "decalGlowIntensity": 5,
    "decalGlowColorStart": "#e63a0f",
    "decalGlowColorEnd": "#b30000",
    "decalFloorSize": 0.15,
    "decalFloorOpacity": 1,
    "decalFloorCrack": 1,
    "decalWallSize": 0.14,
    "decalWallOpacity": 1,
    "decalWallCrack": 1,
    "decalTargetSize": 0.11,
    "decalTargetOpacity": 1,
    "decalTargetScorch": 0.95,
    "decalTargetScorchRadius": 1.2,
    "decalHeadSize": 0.11,
    "decalHeadOpacity": 1,
    "decalHeadScorch": 1.15,
    "decalHeadScorchRadius": 1,
    "hitmarkerEnabled": true,
    "hitmarkerScale": 1,
    "hitmarkerKick": 1,
    "targetCombatEnabled": true,
    "targetInfiniteHp": true,
    "targetMaxHp": 100,
    "targetArmorPlates": 0,
    "targetBodyDamage": 30,
    "targetHeadMult": 1.7,
    "targetRespawnMs": 1500,
    "targetFlinchScale": 1,
    "targetRightingStiffness": 180,
    "targetRightingDamping": 22,
    "killPulseEnabled": true,
    "killFovPulse": 0.45,
    "showKillFeed": true
  },
  "dummy": {
    "showSteelTargets": true,
    "dummyShowBars": true,
    "dummyUseGlbModel": false,
    "dummyShowHitboxes": false,
    "dummyScale": 1.2,
    "dummy1Preset": "半甲靶",
    "dummy2Preset": "中甲靶",
    "dummy3Preset": "重甲靶",
    "dummyLoadouts": {
      "无甲靶": {
        "maxHp": 100,
        "maxStamina": 100,
        "armorHead": 0,
        "armorNeck": 0,
        "armorUpperBody": 0,
        "armorLowerBody": 0,
        "armorUpperLimb": 0,
        "armorLowerLimb": 0
      },
      "半甲靶": {
        "maxHp": 100,
        "maxStamina": 100,
        "armorHead": 0,
        "armorNeck": 0,
        "armorUpperBody": 1,
        "armorLowerBody": 0,
        "armorUpperLimb": 0,
        "armorLowerLimb": 0
      },
      "轻甲靶": {
        "maxHp": 100,
        "maxStamina": 100,
        "armorHead": 1,
        "armorNeck": 0,
        "armorUpperBody": 1,
        "armorLowerBody": 0,
        "armorUpperLimb": 0,
        "armorLowerLimb": 0
      },
      "中甲靶": {
        "maxHp": 100,
        "maxStamina": 100,
        "armorHead": 2,
        "armorNeck": 1,
        "armorUpperBody": 2,
        "armorLowerBody": 1,
        "armorUpperLimb": 0,
        "armorLowerLimb": 0
      },
      "重甲靶": {
        "maxHp": 120,
        "maxStamina": 120,
        "armorHead": 2,
        "armorNeck": 2,
        "armorUpperBody": 3,
        "armorLowerBody": 2,
        "armorUpperLimb": 2,
        "armorLowerLimb": 1
      },
      "超重甲靶": {
        "maxHp": 140,
        "maxStamina": 140,
        "armorHead": 3,
        "armorNeck": 3,
        "armorUpperBody": 3,
        "armorLowerBody": 3,
        "armorUpperLimb": 3,
        "armorLowerLimb": 2
      }
    },
    "dummyMaxHp": 100,
    "dummyMaxStamina": 100,
    "dummyBaseDamage": 35,
    "dummyBaseStaminaDamage": 28,
    "dummyWeaponPen": 1,
    "dummyArmorDamage": 25,
    "dummyArmorDurabilityEnabled": true,
    "dummyArmor1Durability": 75,
    "dummyArmor2Durability": 125,
    "dummyArmor3Durability": 260,
    "dummyImpulseScale": 0.9,
    "dummyWholeBodyKnockbackMult": 0.95,
    "dummyImpHead": 1,
    "dummyImpNeck": 1.2,
    "dummyImpUpperBody": 3,
    "dummyImpLowerBody": 2.3,
    "dummyImpUpperLimb": 0.8,
    "dummyImpLowerLimb": 1.6,
    "dummyArmorHead": 0,
    "dummyArmorNeck": 0,
    "dummyArmorUpperBody": 1,
    "dummyArmorLowerBody": 0,
    "dummyArmorUpperLimb": 0,
    "dummyArmorLowerLimb": 0,
    "dummyMultHeadHp": 3,
    "dummyMultHeadStam": 1.4,
    "dummyMultNeckHp": 3.3,
    "dummyMultNeckStam": 1.4,
    "dummyMultUpperBodyHp": 1,
    "dummyMultUpperBodyStam": 1,
    "dummyMultLowerBodyHp": 1.15,
    "dummyMultLowerBodyStam": 1,
    "dummyMultUpperLimbHp": 0.55,
    "dummyMultUpperLimbStam": 0.55,
    "dummyMultLowerLimbHp": 0.6,
    "dummyMultLowerLimbStam": 1.65,
    "dummyArmor1HpRed": 0.55,
    "dummyArmor1StamRed": 0.1,
    "dummyArmor2HpRed": 0.72,
    "dummyArmor2StamRed": 0.15,
    "dummyArmor3HpRed": 0.85,
    "dummyArmor3StamRed": 0.25,
    "dummyPidKp": 180,
    "dummyPidKi": 10,
    "dummyPidKd": 21,
    "dummyPelvisSpring": 310,
    "dummyPelvisDamp": 61,
    "dummyStunBaseMs": 2400,
    "dummyStunMinMs": 450,
    "dummyStunChainDecay": 0.35,
    "dummyStunExtMs": 250,
    "dummyStunHitDecay": 0.45,
    "dummyStaminaRegenDelayMs": 1600,
    "dummyStaminaRegenRate": 125
  },
  "ui": {
    "panelSide": "left",
    "debugCorner": "bottom-left"
  }
}
```

### 2.2 本地存储（仅本地开发）

- 启用条件：`location.hostname` 为 `localhost` / `127.0.0.1` / `::1`；其他 host（含 GitHub Pages）直接跳过读写，并清除已有 key。
- 主 KEY：`repechage.presets.v1`，内容为：

```json
{
  "version": 1,
  "active": "AR (JE)",
  "presets": {
    "AK (CS)": { "...": "完整 CONFIG" },
    "AR (COD)": { "...": "完整 CONFIG" },
    "AR (JE)": { "...": "完整 CONFIG" },
    "SMG (TTF2)": { "...": "完整 CONFIG" },
    "SMG (DL)": { "...": "完整 CONFIG" },
    "SG (DL)": { "...": "完整 CONFIG" }
  }
}
```

- 旧 KEY `repechage.config.v1`（上一版单配置）仅用于迁移：启动时先按旧规则合并进 `CONFIG`，再把它作为 `AR (JE)` 的初始值；首次保存预设后删除旧 key。
- 启动顺序：`CONFIG = structuredClone(DEFAULT_CONFIG)` → 读取旧 key 合并 → 建立六个出厂预设（旧 `CONFIG` 作为 `AR (JE)` 种子）→ 若存在 `repechage.presets.v1`，逐预设合并 → **无论存储里的 `active` 是什么，当前选中固定为 `DEFAULT_PRESET`（AR (JE)）**，并把该预设深拷贝进 `CONFIG`。
- 合并规则（逐预设）：
  - 只接受 `DEFAULT_CONFIG` 中已存在的键，未知键忽略；
  - 类型必须与默认值一致（number / boolean / string）；
  - number 必须是有限值；
  - `adsMode` 只接受 `hold` / `toggle`；
  - `slowStartMode` / `vmPosTailMode` / `vmRotTailMode` 只接受 `fastEnd` / `fastTimer` / `fastRatio`；
  - `soundPack` 只接受 `sonniss_hk416` / `snake_556`；
  - `vertCurve` / `horizCurve` 逐点校验并按新范围钳制；
  - 缺少的预设键回退出厂值；解析失败、存储不可用（隐私模式等）时静默回退。
- 保存时机：本地开发下，所有值控件（滑块 / 复选框 / 下拉）、曲线拖拽/增删与预设切换都会立即：
  1. 把当前 `CONFIG` 快照存回 `PRESETS[active]`；
  2. 写入完整 `{ version, active, presets }`；
  3. 删除旧 `repechage.config.v1`。
- `Reset Preset` 也会写入。
- 线上部署不持久化，因此刷新/重新访问都会使用本次上传的默认参数与出厂预设。

### 2.3 手感预设

- 预设顺序：`AK (CS)`、`AR (COD)`、`AR (JE)`、`SMG (TTF2)`、`SMG (DL)`、`SG (DL)`；开屏默认 `AR (JE)`。
- `AR (JE)` 的出厂值就是 2.1 节的 `DEFAULT_CONFIG`；其余预设以它为底，覆盖下表字段，未列出的字段继承 AR (JE)。
- `AR (COD)` 作为相对 JE 的差异预设保留。
- 下表中的曲线为完整替换（不是叠加）。

**AK (CS)** — 慢射速、强首发、明显后坐，偏 CS 的步法与节奏：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 5.9`、`crouchSpeed 2.7`、`adsSpeedMult 0.6`、`accel 55`、`friction 12`、`standHeight 1.8`、`strafeTiltMax 0.018` |
| aim | `hipSensitivity 0.001`、`hipFov 100`、`adsFov 50`、`adsLerpSpeed 9`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 0.9`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `firstShotMult 2.1`、`verticalKick 0.013`、`verticalRandom 0.003`、`horizontalRange 0.006`、`horizontalFixed 0.002`、`kickSnappiness 14`、`recoveryDelay 120`、`recoverySpeed 9.5`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`adsMult 0.9`、`curveStep 60`、`curveDecay 1800`、`vertCurve [{0,1.9},{180,1.25},{400,1.1},{650,0.9},{1000,0.75}]`、`horizCurve [{0,-0.2},{150,0.6},{320,1.1},{520,0.4},{800,0.15}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.07`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.09`、`kickYaw 0.03`、`kickRoll 0.045`、`viewmodelRecoilMult 1`、`randomPitch 0.004`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 35`、`returnTime 190`、`kickTimePos 35`、`returnTimePos 190`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 350`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.12`、`swayAmount 0.002`、`swayRotAmount 0.0025`、`bobAmp 0.012`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.8`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`tailVolume 1`、`tailDelayMs 0`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyDelayMs 24`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactConcreteVolume 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyScale 1`、`dummy1Preset 无甲靶`、`dummy2Preset 中甲靶`、`dummy3Preset 重甲靶`、`dummyMaxHp 100`、`dummyMaxStamina 100`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadHp 1.5`、`dummyMultHeadStam 1.5`、`dummyMultNeckHp 1.25`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyHp 1`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyHp 0.9`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbHp 0.65`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbHp 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1HpRed 0.2`、`dummyArmor1StamRed 0.05`、`dummyArmor2HpRed 0.35`、`dummyArmor2StamRed 0.15`、`dummyArmor3HpRed 0.65`、`dummyArmor3StamRed 0.35`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| ui | `panelSide right` |

**AR (COD)** — 以 AR (JE) 为基准的 COD 风格 AR 变体：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `standHeight 1.7`、`strafeTiltMax 0.02` |
| aim | `hipFov 105`、`adsFov 45`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 850`、`firstShotMult 1.85`、`verticalKick 0.008`、`verticalRandom 0.004`、`horizontalRange 0.002`、`horizontalFixed -0.004`、`kickSnappiness 9`、`recoveryDelay 140`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 1`、`adsMult 1`、`curveStep 30`、`vertCurve [{0,1.8586291297007416},{621.9660161420015,0.39291330111228806},{785.4975589411198,1.0539302502648304},{999.0897781073149,0.697998046875}]`、`horizCurve [{0,-0.2935273768538136},{87.98546822651358,-0.0901375463453391},{131.37138774464697,1.4861336400953389},{238.16749732774457,1.3335912672139831},{251.51701102563177,0.011557368908898358},{331.61409321295497,-0.0901375463453391},{358.3131206087293,-1.2596290717690675},{438.41020279605254,-1.3613239870233045},{455.09709491841147,-0.19183246159957656}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.055`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.06`、`kickYaw 0.02`、`kickRoll 0.03`、`viewmodelRecoilMult 1`、`randomPitch 0.003`、`randomYaw 0.003`、`randomRoll 0.002`、`kickTime 30`、`returnTime 160`、`kickTimePos 30`、`returnTimePos 160`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.08`、`swayAmount 0.0024`、`swayRotAmount 0.003`、`bobAmp 0.011`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.6`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`tailVolume 1`、`tailDelayMs 0`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyDelayMs 24`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactConcreteVolume 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyScale 1`、`dummy1Preset 无甲靶`、`dummy2Preset 中甲靶`、`dummy3Preset 重甲靶`、`dummyMaxHp 100`、`dummyMaxStamina 100`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadHp 1.5`、`dummyMultHeadStam 1.5`、`dummyMultNeckHp 1.25`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyHp 1`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyHp 0.9`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbHp 0.65`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbHp 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1HpRed 0.2`、`dummyArmor1StamRed 0.05`、`dummyArmor2HpRed 0.35`、`dummyArmor2StamRed 0.15`、`dummyArmor3HpRed 0.65`、`dummyArmor3StamRed 0.35`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| ui | `panelSide right` |

**SMG (TTF2)** — 高射速、低单发后坐、高机动，开启跟枪减抖：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 9`、`crouchSpeed 3.6`、`adsSpeedMult 0.75`、`accel 80`、`friction 10`、`standHeight 1.7`、`strafeTiltMax 0.025` |
| aim | `hipSensitivity 0.0014`、`hipFov 110`、`adsFov 56`、`adsLerpSpeed 13`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 1080`、`firstShotMult 1.3`、`verticalKick 0.011`、`verticalRandom 0`、`horizontalRange 0.003`、`horizontalFixed 0.002`、`kickSnappiness 12`、`recoveryDelay 60`、`recoverySpeed 14`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`adsMult 0.9`、`smoothingEnabled true`、`smoothingThreshold 11`、`smoothingMult 0.7`、`curveStep 35`、`curveDecay 2600`、`vertCurve [{0,1.2},{121.35925247123157,1.4098624536546611},{400,1},{700,0.8},{1000,0.7}]`、`horizCurve [{0,-0.2},{84.64808980204177,0.3166421146716103},{300,0.8},{500,0.3}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.04`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.04`、`kickYaw 0.025`、`kickRoll 0.035`、`viewmodelRecoilMult 1`、`randomPitch 0.003`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 24`、`returnTime 130`、`kickTimePos 24`、`returnTimePos 130`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 260`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.06`、`swayAmount 0.003`、`swayRotAmount 0.0035`、`bobAmp 0.014`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`tailVolume 1`、`tailDelayMs 0`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyDelayMs 24`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactConcreteVolume 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyScale 1`、`dummy1Preset 无甲靶`、`dummy2Preset 中甲靶`、`dummy3Preset 重甲靶`、`dummyMaxHp 100`、`dummyMaxStamina 100`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadHp 1.5`、`dummyMultHeadStam 1.5`、`dummyMultNeckHp 1.25`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyHp 1`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyHp 0.9`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbHp 0.65`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbHp 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1HpRed 0.2`、`dummyArmor1StamRed 0.05`、`dummyArmor2HpRed 0.35`、`dummyArmor2StamRed 0.15`、`dummyArmor3HpRed 0.65`、`dummyArmor3StamRed 0.35`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| ui | `panelSide right` |

**SMG (DL)** — 中高射速、枪模晃动更强：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 7`、`crouchSpeed 3.4`、`adsSpeedMult 1`、`accel 95`、`friction 10.5`、`standHeight 1.68`、`strafeTiltMax 0.02` |
| aim | `hipSensitivity 0.0012`、`hipFov 90`、`adsFov 60`、`adsLerpSpeed 11`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 0.15`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 570`、`verticalKick 0.007`、`verticalRandom 0.002`、`horizontalRange 0.003`、`horizontalFixed 0`、`kickSnappiness 8`、`recoveryDelay 140`、`recoverySpeed 15`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 0.9`、`adsMult 1`、`curveStep 45`、`curveDecay 2200`、`vertCurve [{785.497559,1.05393}]`、`horizCurve [{518.507285,0.1641}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.06`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.055`、`kickYaw 0.03`、`kickRoll 0.045`、`viewmodelRecoilMult 1`、`randomPitch 0.004`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 28`、`returnTime 150`、`kickTimePos 28`、`returnTimePos 150`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.1`、`swayAmount 0.0026`、`swayRotAmount 0.0032`、`bobAmp 0.012`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.65`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`tailVolume 1`、`tailDelayMs 0`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyDelayMs 24`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactConcreteVolume 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyScale 1`、`dummy1Preset 无甲靶`、`dummy2Preset 中甲靶`、`dummy3Preset 重甲靶`、`dummyMaxHp 100`、`dummyMaxStamina 100`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadHp 1.5`、`dummyMultHeadStam 1.5`、`dummyMultNeckHp 1.25`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyHp 1`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyHp 0.9`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbHp 0.65`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbHp 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1HpRed 0.2`、`dummyArmor1StamRed 0.05`、`dummyArmor2HpRed 0.35`、`dummyArmor2StamRed 0.15`、`dummyArmor3HpRed 0.65`、`dummyArmor3StamRed 0.35`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| ui | `panelSide right` |

**SG (DL)** — 低射速、重单发后坐、强枪模冲击的霰弹枪：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 6`、`crouchSpeed 2.4`、`accel 60`、`standHeight 2.2`、`strafeTiltMax 0.024` |
| aim | `hipSensitivity 0.0012`、`hipFov 90`、`adsFov 75`、`adsLerpSpeed 30`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 95.4`、`verticalKick 0.06`、`verticalRandom 0.01`、`horizontalRange 0.04`、`horizontalFixed 0`、`kickSnappiness 52`、`recoveryDelay 320`、`recoverySpeed 4`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 1`、`adsMult 1`、`curveStep 100`、`curveDecay 1200`、`vertCurve [{0,2.2},{100,1.6},{300,1.2},{600,1},{1000,0.8}]`、`horizCurve [{0,0.4},{150,-0.3},{350,0.5},{600,0.2},{1000,0.1}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.055`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.16`、`kickYaw 0.06`、`kickRoll 0.1`、`viewmodelRecoilMult 1`、`randomPitch 0.001`、`randomYaw 0.001`、`randomRoll 0.001`、`kickTime 30`、`returnTime 260`、`kickTimePos 30`、`returnTimePos 260`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.05`、`swayAmount 0.003`、`swayRotAmount 0.0004`、`bobAmp 0.023`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 1.7`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`tailVolume 1`、`tailDelayMs 0`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyDelayMs 24`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactConcreteVolume 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyScale 1`、`dummy1Preset 无甲靶`、`dummy2Preset 中甲靶`、`dummy3Preset 重甲靶`、`dummyMaxHp 100`、`dummyMaxStamina 100`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadHp 1.5`、`dummyMultHeadStam 1.5`、`dummyMultNeckHp 1.25`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyHp 1`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyHp 0.9`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbHp 0.65`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbHp 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1HpRed 0.2`、`dummyArmor1StamRed 0.05`、`dummyArmor2HpRed 0.35`、`dummyArmor2StamRed 0.15`、`dummyArmor3HpRed 0.65`、`dummyArmor3StamRed 0.35`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| ui | `panelSide right` |

- 位移与旋转计时拆分后，各预设的 `kickTimePos` / `returnTimePos` 以 2.3 表列出的覆盖值为准；未列出的字段继承 AR (JE)。
- 切换预设会保留每个预设各自的调参（内存 + 本地存储）；`Reset Preset` 只重置当前预设。
- 线上不持久化，切换仅对当前会话有效。

---

## 3. 渲染与相机层级

- `THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' })`；`pixelRatio = min(devicePixelRatio, 2)`；ACES Filmic，`exposure = 1.05`；`autoClear = false`，手动分两 pass 渲染。
- 世界相机：`PerspectiveCamera(hipFov, aspect, 0.02, 200)`。
- 枪模相机：`PerspectiveCamera(viewmodelFov, aspect, 0.02, 200)`，与主相机同位置/朝向，但使用独立 FOV；只渲染 `VIEWMODEL_LAYER`（layer 1）。
- 层级：

```text
scene
└─ yawObject          水平旋转 + 玩家世界坐标
   └─ pitchObject     俯仰
      ├─ camera       世界相机（layer 0，rotation.z 平移微倾、fov）
      │  └─ viewmodelRoot   枪模根节点（整体旋转扰动，layer 1）
      │     └─ gun            枪模根（位置 / 旋转 / 计时弹簧；内含 gun.glb）
      └─ viewmodelCamera   枪模相机（layer 1，viewmodelFov）
```

- 世界对象与灯光默认 layer 0；枪模所有子节点 layer 1，灯光同时启用 layer 1；枪口光额外保留 layer 0 照亮环境。
- 渲染顺序：
  1. `renderer.clear()`；
  2. `renderer.render(scene, camera)` 渲染世界（layer 0）；
  3. 暂时把 `scene.background` 设为 `null`，`renderer.clear(false, true, true)` 清深度/模板；
  4. `renderer.render(scene, viewmodelCamera)` 渲染枪模（layer 1），独立 FOV 叠在世界之上；
  5. 恢复 `scene.background`。
- 全息准星的屏幕位置使用 `viewmodelCamera` 投影；实际弹着点仍由世界相机射线计算，再换算到枪模相机的 NDC。
- 玩家出生：`(0, standHeight, 6)`。
- 主循环：`requestAnimationFrame`，`dt = min((now - lastTime) / 1000, 0.05)`；先 `update(dt)`，再按上面的两 pass 渲染。

---

## 4. 输入

- Pointer Lock：点击画布调用 `requestPointerLock({ unadjustedMovement: true })`，失败降级为无参调用；点击调参面板不触发。
- 按键：`W/A/S/D` 移动，`ControlLeft` / `KeyC` 按住下蹲，鼠标左键按住开火，右键开镜（`contextmenu` 已屏蔽）。
- 鼠标增量：`frameDX = Σ movementX`，`frameDY = -Σ movementY`（向上为正），每帧末清零。
- ESC 解锁后清空开火 / 开镜 / 按键 / 帧增量；`blur` 同样清空。
- 开镜模式由 `CONFIG.aim.adsMode` 决定：
  - `hold`：右键按下开镜，松开收起；
  - `toggle`：右键按下翻转 `adsHeld`，松开不改变；
  - 解锁鼠标 / 失焦时强制退出开镜。

灵敏度：

```text
zoomScale = tan(fov/2) / tan(hipFov/2)
sens      = hipSensitivity * zoomScale
dYaw      = -frameDX * sens
dPitch    =  frameDY * sens
```

俯仰限制：`±(π/2 - 0.05)`。

---

## 5. 移动（Source 风格）

- 水平速度 `velocity (vx, vz)`：
  1. 摩擦：`drop = speed * friction * dt`，`newSpeed = max(0, speed - drop)`；
  2. 输入：`accel * dt` 沿 `wishDir` 累加（W/S 前后、A/D 左右，按 yaw 变换）；
  3. 限速：`maxSpeed = (crouching ? crouchSpeed : walkSpeed) * (adsHeld ? adsSpeedMult : 1) * (firePenaltyTimer > 0 ? 1 - firingMovePenalty/100 : 1)`；
     - 每次 `fireShot()` 把 `firePenaltyTimer` 设为 `firingMovePenaltyDuration / 1000` 秒，**只刷新、不叠加**；
     - 每帧 `firePenaltyTimer = max(0, firePenaltyTimer - dt)`；计时结束后退出惩罚，与是否仍按住左键无关；
     - `firingMovePenalty` 为 0–100 的百分比，`firingMovePenaltyDuration` 为 0–2000ms；
  4. 位移：`pos += velocity * dt`。
- 无活动范围限制（已移除空气墙），玩家可以走出地板。
- 下蹲高度：`yawObject.position.y` 向 `standHeight` / `crouchHeight` 指数插值，速率 `crouchLerpSpeed`。
- 平移微倾：`camera.rotation.z` 向 `(A - D) * strafeTiltMax` 指数插值，速率 `strafeTiltSpeed`。

---

## 6. 后坐力（注入式）

状态：`pendingPitch`、`pendingYaw`、`accumulatedPitch`、`accumulatedYaw`、`shotCount`、`timeSinceLastShot`、`fireCooldown`、`fireMode`、`semiShotQueued`。

- `recoil.enabled` 是视角后坐总开关。关闭时不注入 `pendingPitch/Yaw`、不执行自动回正；从开切到关时立即从相机扣掉当前 `accumulatedPitch/Yaw`，并清空 pending 与二段回正状态。鼠标视角本身不受影响。

开火节奏：`fireCooldown = 60 / rpm`；`auto` 时按住左键、冷却结束即触发 `fireShot()`；`semi` 时每次按下左键排队一发，冷却结束后触发并清除队列。

单发倍率：

```text
mult = (shotCount === 1 ? firstShotMult : 1) * (crouching ? crouchMult : 1) * (adsHeld ? adsMult : 1)
```

跟枪减抖（移动视角时同时压低后坐力与散布；关闭时完全恢复原始值）：

```text
smoothMult = (smoothingEnabled && |frameDX| > smoothingThreshold) ? smoothingMult : 1
curveVert  = curve(fireTime, vertCurve)     // 关键帧 + 单调三次 Hermite 插值
curveHoriz = curve(fireTime, horizCurve)
shotPitch  = (verticalKick + (random*2-1) * verticalRandom) * mult * smoothMult * curveVert
shotYaw    = (horizontalFixed + (random*2-1) * horizontalRange) * mult * smoothMult * curveHoriz
pendingPitch += shotPitch
pendingYaw   += shotYaw
fireTime      = min(1000, fireTime + curveStep)
```

- 垂直后坐 = 固定 `verticalKick` + 随机 `verticalRandom`。
- 水平后坐 = 固定带符号 `horizontalFixed` + 随机 `horizontalRange`。
- 后坐力曲线：横轴为连续开火时间 `fireTime`（ms），纵轴为倍率（标准值 1）。
  - 每开一枪 `fireTime += curveStep`，上限 1000ms；
  - 未开火时 `fireTime = max(0, fireTime - curveDecay * dt)`（`curveDecay` 单位 ms/s，面板最大 5000）；
  - 垂直 / 水平各是一条关键帧曲线（`CONFIG.recoil.vertCurve` / `horizCurve`），在面板 Curve 文件夹内用 Canvas 直接增删 / 拖动关键帧；
  - 曲线纵轴范围 -3 到 +3，标准值 ±1；编辑器画有 +1 / -1 两条标定线；
  - 关键帧之间使用单调三次 Hermite 插值；倍率 <1 减后坐、>1 加后坐、负值反向。

- 开火模式 `CONFIG.recoil.fireMode`：
  - `auto`：按住左键，冷却结束就继续开火；
  - `semi`：鼠标左键按下时只排队一发，按住不会连发；`semiShotQueued` 在发射后清除。

每帧顺序：

1. 玩家鼠标输入写入 `yawObject.rotation.y` / `pitchObject.rotation.x`；鼠标反向移动时抵扣对应轴的后坐（`accumulatedPitch` / `accumulatedYaw`），不越过零位。
2. 注入：`alpha = 1 - exp(-kickSnappiness * dt)`，`step = pending * alpha` 加到相机与 `accumulatedPitch` / `accumulatedYaw`，并从 pending 扣除。
3. 回正：仅由 `timeSinceLastShot * 1000 > recoveryDelay`（`recoveryDelay` 单位 ms）启动，**不再检查是否按住左键**；启动后 `shotCount = 0`，`accumulatedPitch` 与 `accumulatedYaw` 同步扣除。
   - 单段（`twoStageRecovery = false`）：按 `recoverySpeed` 指数衰减。
   - 二段（`twoStageRecovery = true`）：回正开始时把当前 `accumulatedPitch/Yaw` 按 `recoveryFastRatio` 拆成快速池与缓慢池。
     - 快速池从默认 `recoveryDelay` 后立即以 `recoveryFastSpeed` 指数衰减。
     - 缓慢池在慢速段起点前保持不动；起点由 `slowStartMode` 选择：
       - `fastEnd`：快速池剩余 ≤ 1%；
       - `fastTimer`：快速段开始后经过 `slowStartTimer` ms；
       - `fastRatio`：快速池完成 `slowStartRatio` 比例。
     - 起点满足后再等待 `slowDelay` ms，缓慢池才开始以 `recoverySlowSpeed` 指数衰减。
     - 新注入的后坐力按同样比例加入两池；鼠标压枪抵扣时两池与快速池初始参考值按比例同步缩放。
     - 二段回正期间若继续射击（`firing = true`），立即取消快速/慢速段状态；停火并经过默认 `recoveryDelay` 后重新拆分。
      - 若重新开火前的停顿已超过 `recoveryDelay`，本次开火会把当前相机后坐烘焙成新基准：`accumulatedPitch/Yaw`、`pendingPitch/Yaw`、快速/缓慢池和二段状态全部清零。之后停火触发的二段回正只覆盖新连发的后坐，不再与上一轮叠加；回正目标是本轮累计后坐归零，而不是最初开火位置。
4. 俯仰再次 clamp。

---

## 7. 枪模与全息瞄具

- 枪模根：`gun`（`viewmodelRoot` 子节点）。运行时用 `GLTFLoader` 加载根目录 `gun.glb`（`M4_Carbine_Root`，M4 + XPS2/EOTech，1:1 真实尺度，枪口朝 -Z）；GLB 自带瞄具外壳、蓝色镜片 `HoloGlassLens` 与固定分化贴图 `HoloReticle`，机身采用纯色 PBR 材质（压缩版约 565 KB，按材质合并为 4 个部件组，仅保留全息分划与外观标识 3 张贴图，节点名保持不变）。
- GLB 加载不阻塞启动：模块不再顶层 `await`。场景、HUD、指针锁定、调参面板与主循环先启动；`gun.glb` 完成后回调 `setupGunModel()`，再挂到 `gun`、设置 viewmodel layer / 瞄具节点 / 材质 / 展示枪。加载中状态栏显示 `枪模加载 X%`，失败时显示 `枪模加载失败` 并继续运行（无枪模仍可查看靶场与调参）。
- 腰射：`hipPos = (0.22, -0.145, -0.45)`，`hipRot = (0, 0, -0.012)`（位置可以不对齐屏幕中心，但枪身正对前方，只保留轻微侧倾）。
- 开镜：`adsPos = (0, -sightHeight, -0.32)`，旋转线性插值到 0。
- 镜窗中心高度：`sightHeight` 基准默认 `0.07`；GLB 镜片中心原生 y 为 `0.0605`，可调范围 `0.0605–0.28`。`adsPos.y = -sightHeight` 使开镜时镜窗中心投影到屏幕中心。
- GLB 枪口 `MUZZLE_LOCAL = (0, 0, -0.503)`；抛壳窗 `EJECT_PORT_LOCAL = (0.0162, 0.003, -0.012)`。火光、枪口光与烟雾都使用这两个局部位置。
- EOTech 瞄具组 `EOTech_HoloSight` 整体随 `sightHeight` / `sightOffsetY` / `sightOffsetZ` 移动：组位移为 `(0, 总高度 - 0.0605, sightOffsetZ)`，`总高度 = sightHeight + sightOffsetY`；`adsPos.y = -总高度` 保持开镜对准。
- 抬高瞄具时，导轨与瞄具之间的 `sightSupport` 自动伸长并随 Z 偏移移动；原生高度时隐藏。
- `viewmodelPosX/Y/Z` 为腰射位置偏移（m），按 `(1 - adsT)` 加到 `base` 上；开镜时归零。
- `viewmodelAdsPosX/Y/Z` 为开镜位置偏移（m），按 `adsT` 加到 `base` 上；默认 0。两者独立，互不影响。

开镜过渡（二段）：

```text
adsTarget = adsHeld ? 1 : 0
raising   = adsTarget > adsT
segPos    = clamp(adsSegmentPos, 0.001, 0.999)
inFast    = raising ? adsT < segPos : adsT > 1 - segPos
rate      = (adsLerpSpeed / 3)
          * (raising ? adsRaiseSpeedMult : adsLowerSpeedMult)
          * (inFast ? adsFastSpeedMult : adsSlowSpeedMult)
adsT     += raising ? +rate·dt : -rate·dt      // clamp 到 [0, 1]
```

- `adsLerpSpeed` 是基准速度；除以 3 得到进度速度（等效时间常数 `T = 3 / adsLerpSpeed`，与原先指数过渡的 95% 到达时间一致）。开镜 / 关镜分别乘 `adsRaiseSpeedMult` / `adsLowerSpeedMult`，再按当前所在段乘快速 / 慢速倍率。
- 抬枪时先以快速段推进到 `adsSegmentPos`（默认 0.7，即 70%），之后切换到慢速段对准瞄具；收镜对称：先快速收回 70%，最后 30% 慢速回到腰射位置。
- `adsT` 同步驱动 FOV、枪模位置 / 旋转、sway / bob 衰减与散布倍率。
- 进度按线性速率推进并直接 clamp 到 0 / 1，因此一定会到达端点；分段点处位置连续、速率跳变。

- 页面可调分化保存在 `holoOverlayGroup`（均在 `gun` 局部）：

| 部件 | 位置 / 尺寸 |
| :--- | :--- |
| 模板窗口 `holoGlass` | `(0, 总高度, 0.046 + sightOffsetZ)`，`0.034 × 0.026`，`colorWrite: false`、`depthWrite: false`、`stencilRef: 1` |
| 外圈 `holoRing` | `(0, 总高度, -holoRingDist)`，`0.42 × 0.42` |
| 十字 `holoCross` | `holoRing` 子节点，4 段 `PlaneGeometry`，按 `holoCrossMode` 相对圆环半径 `112/256` 布置 |
| 中心点 `holoDot` | 基准 `(0, 总高度, -60)`，`1.68 × 1.68` |

- `useModelReticle` 复选框切换两套分化：`true`（默认）= 显示 GLB 的 `HoloReticle`、隐藏页面分化；`false` = 隐藏 GLB 分化、显示页面分化。两套都保留，便于对照。
- `holoRing` 画粗圆环；十字是 `holoCross` 的四段独立平面（外圈子节点），长度不受贴图边界裁剪、可任意加长。样式可调：`holoRingSize`（外圈大小，默认 1.4）、`holoRingThickness`（外圈线宽，默认 14）、`holoDotSize`（红点大小倍率，默认 1.5）、`holoCrossMode`（十字位置，默认 `center`）、`holoCrossLength`（十字线段总长度，贴图 px，默认 56）、`holoCrossThickness`（十字厚度，贴图 px，默认 12）。`holoCrossMode` 三种取值：`center` = 线段中点在圆环上，向内外各延伸一半；`outward` = 从圆环向外延伸整段长度，不进入圆环内部；`inward` = 从圆环向内延伸整段长度，不超出圆环外部。贴图 px 与局部长度换算为 `0.42 / 256`。外圈与十字 `renderOrder = 2`、`depthTest: false`、`toneMapped: false`、`fog: false`、`EqualStencilFunc`，只在模板窗口内显示。
- 页面分化与枪体任何偏移/旋转一起移动；外圈距离滑块 `holoRingDist` 改变 `holoRing.position.z = -dist` 并 `scale = dist / 15`，保持视觉大小。
- `holoDot` 的基准位置是 `HOLO_DOT_BASE = (0, sightY, -60)`；默认模式下固定在此处，作为弹道参考点。
- 开启 `holoFollowsBullet` 且开镜时，页面分化的红点与外圈作为一个整体，按 `holoBulletFollow` 的权重移动到真实弹着点投影（0 = 停在枪身基准，1 = 完全跟随弹着点）；两者在各自的成像平面上投影到同一 NDC，因此红点始终位于外圈中心。腰射时整体回到基准位置。GLB 自带分化为固定贴图，不参与跟随；需要跟随效果时把 `useModelReticle` 设为 `false`。

枪模位置 / 旋转：

```text
kickScale = lerp(1, adsKickScale, adsT)
kick      = ((springRotX + driftPitch), (springRotY + driftYaw), (springRotZ + driftRoll)) * kickScale
springPos = (springX, springY, springZ) * kickScale
base      = lerp(hipPos, adsPos, adsT)
baseRot   = lerp(hipRot, 0, adsT)

GUN_PIVOT = (0, 0, -0.18)              // 护木基准旋转轴（非扳机手）
P_PITCH   = GUN_PIVOT + (pivotPitchX, pivotPitchY, pivotPitchZ)
P_YAW     = GUN_PIVOT + (pivotYawX, pivotYawY, pivotYawZ)
P_ROLL    = GUN_PIVOT + (pivotRollX, pivotRollY, pivotRollZ)

gun.rotation = baseRot + kick
pivotOffset  = rotateAround(
                 rotateAround(
                   rotateAround((0,0,0), Z, kickZ, P_ROLL),
                   Y, kickY, P_YAW),
                 X, kickX, P_PITCH)
gun.position = base + (swayX, swayY, 0) + (bobX, bobY, 0)
             + springPos + pivotOffset
```

- `adsKickScale` 默认 0.15：开镜开火时同时缩放旋转 kick 与三轴位移（`springX/Y/Z`），只保留该比例的净扰动，使红点保持在屏幕中心附近；腰射完整保留。sway / bob 使用各自独立的 ADS 衰减，不受此参数影响。
- 三个旋转轴分别围绕自己的 Pivot 旋转：X 俯仰、Y 偏航、Z 滚转。`pivotPitch* / pivotYaw* / pivotRoll*` 是相对护木基准轴的三维偏移（m），默认 0。
- `rotateAround(p, axis, angle, pivot) = pivot + R_axis(angle) * (p - pivot)`；位移按 Z → Y → X 顺序累积，与 Euler XYZ 的旋转矩阵顺序一致。
- 旋转中心指示器：`showPivot` 复选框开启时，分别在 `P_PITCH`（红）、`P_YAW`（绿）、`P_ROLL`（蓝）处显示球体 + 三向圆环（`depthTest:false`、`renderOrder:999`），同时把枪体 `MeshStandardMaterial` 临时设为 `transparent:true`、`opacity:0.22`、`depthWrite:false`；关闭时恢复材质原值。红点、全息与加色火光材质不参与半透明处理。
- `springZ` 始终完整，用于后坐位移。

甩枪（位置）：目标 `clamp(-frameDX * swayAmount, ±swayMax) * (1 - 0.75 * adsT)`，`frameDY` 同理用于 Y；指数平滑速率 14。

甩枪（旋转）：`viewmodelRoot.rotation` 目标
`clamp(-frameDY * swayRotAmount, ±swayRotAmount * 8) * (1 - 0.65 * adsT)`（Y 轴用 `frameDX`），同一指数平滑；ADS 时衰减至 0.35x。

步频：

```text
moveRatio = min(hSpeed / walkSpeed, 1.3)
bobLength = max(0.05, bobLength)                     // 默认 1；越大周期越长、摆动越慢
phase += dt * bobFreq * (0.55 + 0.45 * moveRatio) / bobLength   // moveRatio > 0.04
bobScale = bobAmp * moveRatio * (1 - 0.85 * adsT)
bobX = cos(phase) * bobScale
bobY = |sin(phase)| * bobScale
```

- `bobLength`（步频长度）为周期倍率：1 = 原始速度，>1 周期变长/更慢，<1 周期变短/更快；不影响 `bobAmp` 幅度。

---

## 8. Viewmodel 后座与随机扰动

六个独立弹簧：位移 `springX/Y/Z` 与旋转 `springRotX/Y/Z`，使用可叠加的 `StackedTimedSpring`；中心点偏移仍使用单次 `TimedSpring`。

- `viewmodel.recoilEnabled` 是枪模后坐总开关。关闭时清空六个弹簧、drift、二段尾段与 `fovPunch`；`fireShot` 不再追加 kick / drift，但仍会增加逼近 x（x 常态运行，供包络逼近与散布共用）。sway / bob 属于移动反馈，不受该开关影响。

- 每次开火向对应轴追加一条独立包络；同一轴上的所有活动包络逐点相加，因此连续射击可以叠加并超过单发极值。
- 开火时，若 `envelopeRetargetPos`（位移）/ `envelopeRetargetRot`（旋转）开启，所有仍活动的旧包络都会被重绘：取旧包络当前值作为新起点，丢弃它原来的斜率，在 `envelopeRetargetRatio × (attack + release)` 秒后的时间点回到 0；抵达该时间点后旧包络移除。`envelopeRetargetRatio` 默认 0.5，可调 0–3；大于 1 时旧包络终点在新包络结束之后（向前延长）。关闭对应开关后，旧包络按原斜率继续。
- 本次开火的新包络仍按正常规则追加：上升阶段（临界阻尼）`ω = SPRING_SETTLE / T`，`T = kickTime / 1000`（位移使用 `kickTimePos`）；`x(t) = amount·(1 - (1 + ωt)·e^(-ωt))`，在对应计时内到达约 99.3% 的单发包络峰值。
- 回归阶段（临界阻尼）：`T = returnTime / 1000`（位移使用 `returnTimePos`），从上升段末端的值与速度继续衰减到 0；每条新包络在 `attack + release` 后移除，全部移除后该轴归零。
- 包络逼近：位移 / 旋转分别由 `envelopeApproachPos` / `envelopeApproachRot` 开关，并各自选择函数 `envelopeApproachFuncPos` / `envelopeApproachFuncRot`：
  - 倒数逼近：`y = c + b - c·a/(x + a)`。
  - 指数逼近：`y = c + b - c·e^(-x/a)`。
- `a` 为增长系数，`b` 为起始倍率（x=0），`c` 为增长幅度，`c+b` 为最大倍率。`a` 可调 0–42，`b` / `c` 可调 0–10，步长均为 0.001；`a=0` 时直接取最大值 `c+b`。位移 / 旋转 × 函数 1 / 函数 2 各自独立保存 a/b/c，切换函数不会覆盖另一套参数。
- `x` 为当前连发发数，每次开火 +1；停火后按 `envelopeApproachDecayTime`（ms）线性降到 0。`y` 乘本次 kick 值与回归时间，上升时间不变。开启任一逼近开关时，HUD 显示当前 `x` 与对应轴的 `y`。
- 逼近 x 常态运行：无论 `envelopeApproachPos` / `envelopeApproachRot` 是否开启、`viewmodel.recoilEnabled` 是否关闭，`fireShot` 都会让 x +1，停火后照常衰减；因此散布等其它使用 x 的功能不受这些开关影响。
- 逼近 x 二段回正（`approachTwoStage`，默认关闭）：开启后停火衰减改为快速段 + 慢速段。以本次衰减起始 x 与 `envelopeApproachDecayTime` 换算基准速度 `v0 = 起始 x / (decayTime/1000)`；x 先以 `v0 × approachFastSpeedMult` 下降，直到剩余 ≤ `approachFastRatio × 起始 x`，再以 `v0 × approachSlowSpeedMult` 降到 0。默认 0.3 / 3 / 0.5 时总耗时约 `0.83 × decayTime`。关闭时保持 `envelopeApproachDecayTime` 线性衰减。
- 累计枪模后座（`accumulateRecoil`，默认关闭）：开启后每发 kick 包络的金额与回归时间保持基础值（不再乘 `approachPos` / `approachRot`），包络逼近改为整体基准偏移：
  - 基准偏移 = 基础 kick × `(y(x) - b)`；`y` 使用对应轴的逼近函数与 a/b/c，`b` 为起始倍率，因此 x=0 时偏移为 0。
  - 该偏移同时加到枪模位移与旋转；每发包络的起点 / 终点因此落在当前累计位置上，而包络本身的起伏形状不变。
  - 偏航 / 滚转的累计方向取最近一发的随机方向；位移与旋转基准都乘 `adsKickScale`，并分别受 `envelopeApproachPos` / `envelopeApproachRot` 开关约束。
  - 停火后基准随 `approachX` 一起衰减；关闭该开关时基准立即归零。
- 包络合成使用带符号加法：负向 kick 直接与当前包络相减，不会先归零再跳变，因此负向偏航 / 滚转会反向平滑过渡。
- 每次开火：
  1. **三轴位移**：`springX.kick(kickX * viewmodelKickXMult × approachPos + rand(-randomKickX, randomKickX))`、`springY` / `springZ` 同理；三个倍率互相独立，且**不受** `viewmodelRecoilMult` 影响。随机量在乘完轴倍率与 `approachPos` 后相加，单发范围严格为 `(-randomKick*, +randomKick*)`。
  2. **旋转**：`springRotX/Y/Z` 分别追加 `kickPitch / ±kickYaw / ±kickRoll × viewmodelRecoilMult × approachRot` 的包络。
  3. **随机扰动**：累积 `driftPitch/Yaw/Roll += ±randomPitch/Yaw/Roll × viewmodelRecoilMult`，不随弹簧回归。
- 位移随机量通过同一个 `StackedTimedSpring.kick` 叠加到现有包络上，不重置当前弹簧值或包络，因此连续射击时不会先归零再起跳；关闭 `viewmodel.recoilEnabled` 时不产生随机位移。
- `viewmodelRecoilMult` 面板名称改为“其余倍率”（0–2，步长 0.001），只作用于旋转与随机扰动，默认 1.0。
- 枪体位置 = `base + sway + bob + (springX, springY, springZ) × adsKickScale + pivotOffset`。
- 枪体旋转 = `(旋转弹簧值 + drift) × adsKickScale`；ADS 时随机扰动、旋转后座与三轴位移一起按 `adsKickScale` 缩小。
- 枪模二段回正：位移三轴与旋转三轴各自独立，一段使用该轴的默认 `StackedTimedSpring` 包络；满足起点判据后，二段从当前总值按固定速度线性降到 0，并清空该轴包络。二段只在 `firing = false` 时评估；开火期间一段正常叠加，不会被二段冻结成 `base` 再继续叠新后坐。总开关 `twoStageRecovery` 控制整体，`twoStageRecoveryPos` / `twoStageRecoveryRot` 可分别关闭位移 / 旋转二段；关闭某轴时该轴回到单段包络行为。
  - 起点判据：`fastEnd` = `|spring| ≤ 1% × 本发峰值`；`fastTimer` = 距最近一次 kick 的时长 ≥ 计时；`fastRatio` = `|spring| ≤ ratio × 本发峰值`。ratio 的分母是本发该轴 kick 的包络峰值。
  - 位移组使用 `vmPosTailMode / vmPosTailTimer / vmPosTailRatio / vmPosTailSpeed`（m/s）；旋转组使用 `vmRotTailMode / vmRotTailTimer / vmRotTailRatio / vmRotTailSpeed`（rad/s）。
  - 旋转二段的总值 = `springRotX/Y/Z + driftPitch/Yaw/Roll`；触发后两者合并为同一个线性尾段，drift 归零。位移二段总值 = `springX/Y/Z`。
  - 新开火时若该轴尾段仍在进行，当前尾段值冻结为 `base`，尾段取消；新包络叠加在 `base` 上，之后再次触发二段时 `base` 一并进入线性尾段。
- 单段 fallback（`twoStageRecovery = false`，或对应轴的 `twoStageRecoveryPos` / `twoStageRecoveryRot` 关闭）：位移只走默认包络；旋转 drift 在 `recenterDelay` 后按 `returnTime` 的时标指数回正。
- 位移三轴 `springX/Y/Z` 使用 `kickTimePos` / `returnTimePos`；旋转三轴 `springRotX/Y/Z` 使用 `kickTime` / `returnTime`。二段固定速度独立于这些时间。

每次开火（`fireShot`）：

```text
springZ.kick(kickZ)
springRotX.kick(kickPitch)
springRotY.kick(±kickYaw)
springRotZ.kick(±kickRoll)
driftPitch += ±randomPitch
driftYaw   += ±randomYaw
driftRoll  += ±randomRoll
```

- `±` 为随机方向。
- 后座回归只作用于弹簧，不影响随机扰动；随机扰动累积成枪口在准星范围内的随机扩散。关闭二段时由 `recenterDelay` 触发单段回正；开启二段时 drift 并入旋转尾段总值。

---

## 9. Hitscan / 命中反馈

- `raycaster.far = 120`。
- 开火 / 每帧预测时先 `camera.updateMatrixWorld(true)`、`gun.updateMatrixWorld(true)`，确保相机与枪模矩阵可用。

弹道方向（预测命中点使用其中的中心射线；真实开火再叠加随机散布），由 `holoFollowsBullet` 选择两种模式：

**默认模式（`holoFollowsBullet = false`，子弹追全息准星）：**

```text
hipBase      = 枪管 -Z 方向投影到世界相机的 NDC
adsBase      = (0,0)
base         = lerp(hipBase, adsBase, adsT)
followWeight = lerp(hipBulletFollow, holoBulletFollow, adsT)
rayTarget    = lerp(base, holoDot 世界相机 NDC, followWeight)
raycaster.setFromCamera(rayTarget, camera)
```

- 腰射基准是枪管方向，开镜基准是屏幕中心；`hipBulletFollow` / `holoBulletFollow` 再决定是否追全息红点。
- `hipBulletFollow = 0` 时腰射完全按枪管方向；`= 1` 时完全追全息点。
- 腰射的枪管基准只取枪管方向、从相机出射，不取枪口位置，避免近距离把弹道整体推到枪口造成视差。
- 弹道用的全息点 NDC 使用世界相机投影，与枪管方向共用同一个相机。
- **随机散布**（`spreadHorizontal` / `spreadVertical`，单位度，0–10，步进 0.001）：在 `updateAimRay()` 得到中心射线后，仅对真实开火叠加偏移，使实际弹着点以预测落点为中心分布。
  - 有效半角 = 基础散布角 × 当前散布倍率，并最终 clamp 到 0–10°。腰射倍率 = 指数逼近 `y = c + b - c·e^(-x/a)`，`x` 为包络逼近的 x，a/b/c 为 `spreadApproachA/B/C`（0–10，步进 0.001）；开镜倍率为固定 `spreadAdsMult`（0–2，步进 0.001）。
  - 开关镜过程中：`mult = lerp(腰射倍率, spreadAdsMult, adsT)`，即按 `adsT` 线性插值到对应倍率。
  - 椭圆锥：以预测方向为锥心，屏幕水平 / 垂直方向为椭圆两轴，半角分别为两个基础参数 × 当前倍率。
  - 采样：每轴取标准正态（Box-Muller），σ = 半角 / 2，即标称半角为 ±2σ；样本落在椭圆 `(h/半角H)² + (v/半角V)² > 1` 外时拒绝重采样（最多 32 次，仍失败则回中心）。
  - 轴向角偏移换算到射线方向：`dir + right·tan(h) + up·tan(v)` 后归一化；`right` / `up` 取相机世界矩阵的 X / Y 轴。
  - 两个基础参数都为 0 或当前倍率为 0 时不改变射线；HUD 预测点与全息准星使用未散布的中心射线，因此预测点始终是散布椭圆的中心；命中判定使用散布后的真实射线。

**`holoFollowsBullet = true`（全息准星追子弹落点，仅开镜生效）：**

```text
腰射：raycaster.setFromCamera(lerp(枪管方向 NDC, holoDot 世界相机 NDC, hipBulletFollow), camera)
开镜弹着点：
  centerOffset = (rollOffset, pitchOffset)   // NDC，仅准星跟随弹着点模式使用
  rollOffset  = centerOffsetRollRatio  * (springRotZ.target + driftRoll)
  pitchOffset = centerOffsetPitchRatio * (springRotX.target + driftPitch)
  gunRay    = 枪口 MUZZLE_LOCAL (0, 0, -0.503) + 枪管 -Z 方向
  screenRay = 相机 + (屏幕中心 + centerOffset) 方向
  adsRay    = lerpRay(gunRay, screenRay, impactFollowScreen)
最终射线 = lerpRay(腰射射线, adsRay, adsT)
```

- 腰射弹道与默认模式完全一致，基准是枪管方向，仍使用 `hipBulletFollow`。
- 开镜弹着点由 `impactFollowScreen` 控制：0 = 完全依照枪身枪管，1 = 完全跟随屏幕中心。
- 全息准星整体（红点 + 外圈）由 `holoBulletFollow` 控制是否跟随弹着点：0 = 停在枪身基准，1 = 完全跟随弹着点；开镜过渡仍由 `adsT` 平滑。
- 中心点偏移：每次开火时用本次 viewmodel 后坐峰值方向（`springRotX.target + driftPitch`、`springRotZ.target + driftRoll`）更新目标；俯仰映射到 NDC 的 y，滚转映射到 x。两个独立 `TimedSpring` 分别使用 `centerOffsetPitchAttackTime` / `centerOffsetRollAttackTime` 启动，并共用 `centerOffsetReturnTime` 回归。
- 红点与外圈共用同一 NDC，红点始终位于外圈中心。
- `impactFollowScreen = 1` 且 `holoBulletFollow = 1` 且偏移为 0 时，准星与弹着点都在屏幕中心。
- 命中第一个 `collidables` 物体：
  - 弹孔 Decal：沿法线偏移 `0.004m`，对象池 90 个（`PlaneGeometry(1, 1)`，程序化 128×128 Canvas 透明纹理，`polygonOffset` 防闪烁，随机 Z 旋转与 `0.85–1.18×` 随机缩放），按命中表面 `userData.surface` 区分 4 种表现且各材质尺寸/不透明度/细节均可调：
    - 地面（`floor`）：深黑弹坑 + 浅灰碎屑与粉尘晕 + 放射水泥裂纹（`decalFloorSize` / `decalFloorOpacity` / `decalFloorCrack`）；
    - 墙体（`wall`）：深炭黑弹孔 + 剥落阴影环 + 锯齿碎裂裂纹（`decalWallSize` / `decalWallOpacity` / `decalWallCrack`）；
    - 钢靶躯干（`target`）：无裂纹深黑金属凹坑 + 周围泛炭黑烟熏晕（`decalTargetSize` / `decalTargetOpacity` / `decalTargetScorch` / `decalTargetScorchRadius`）；
    - 钢靶头部（`targetHead`）：无裂纹深黑金属凹坑 + 周围泛炭黑烟熏晕（`decalHeadSize` / `decalHeadOpacity` / `decalHeadScorch` / `decalHeadScorchRadius`）；
    - 命中余晖圆点：所有材质（含钢靶躯干与头部）的弹孔中心均叠加独立余晖圆点（`AdditiveBlending` + `toneMapped: false`），在 `decalGlowDurationMs` 时长内由初始热色 `decalGlowColorStart` 渐变至余温末色 `decalGlowColorEnd` 并衰减收缩，支持总开关、分材质开关（`decalGlowFloor` / `decalGlowWall` / `decalGlowTarget` / `decalGlowHead`）、时长、尺寸与亮度调节；
    - 命中静态/移动靶标时通过 `hit.object.attach()` 附着到靶标网格，弹孔与余晖圆点随移动靶同步移动。
  - 靶标命中：钢靶与假人部位受击闪白；Hitmarker（`#hitmarker`）为单层 4 线 X（见第 12 节），由 `hitmarkerEnabled` / `hitmarkerScale` / `hitmarkerKick` 控制开关、尺寸与弹簧外扩力度，钢靶在 Hitmarker 上按 1 级甲显示（不改变其音效判定）；
  - 命中音效：2D HUD 命中提示音（`playHitSound`）仅在命中假人靶（`ud.isDummy`，含跳弹二次命中）时触发，钢靶仅保留视觉 Hitmarker 与 3D 世界空间表面弹着音；表面弹着音（`playSurfaceImpactSound`）与跳弹音（`playRicochetSound`）通过 `AudioListener`（每帧同步相机位置与朝向）+ `PannerNode`（HRTF 3D 点声源 + 距离反比衰减 + 空气高频吸收低通 + 可选声速延迟）直接锚定在 3D 命中点世界坐标播放（不在玩家处播放）；钢靶（躯干/头部通用）轮播 4 份钢板命中实录 `audio/impact_metal_01..04.wav`，墙面与地面轮播 3 份 Sonniss GDC 混凝土/岩石弹着实录 `audio/impact_concrete_01..03.wav`。
  - 受击粒子（`CONFIG.impact.particlesEnabled`）：命中时按 `userData.surface` 在世界空间（layer 0）生成对应粒子爆发，受 `particleScale` 缩放；法线自动对齐至子弹入射侧，按入射角做同角镜面反射 `R = I - 2(I·N)N`，再在 `N → R` 平面内按 `particleDirLerp`（`0` = 纯法线，`1` = 纯同角反射）做等角插值合成主迸发轴，并对穿透受击平面的粒子速度分量反射回表面上方以防斜射时粒子钻入墙体/地面：
    - 地面 / 墙体（`floor` / `wall`）：沿合成方向锥形迸发 6–10 粒灰暗水泥碎屑 + 2–3 粒微弱跳弹火星 + 2–3 团扩散粉尘云（复用 `smokeTextures`）+ 短促接触闪光（`24ms`）；
    - 钢靶躯干（`target`）：沿合成方向溅射 8–12 粒亮橙/金黄火星 + 1 团轻烟 + 暖金接触闪光（`35ms`）；
    - 钢靶头部（`targetHead`）：高密度 12–18 粒白金/橘红火星爆发 + 1 团轻烟 + 醒目白橘接触闪光（`48ms`）。
  - 子弹曳光（`CONFIG.impact.tracerEnabled`）：每 `tracerEveryN` 发在世界空间生成一条面向相机的高对比度双层红色自发光光带（对象池 24 条，内层宽白热核心 + 外层 `tracerHaloMult` 倍宽红晕，`AdditiveBlending` + `toneMapped: false`，支持 `tracerBrightness` 0.1–10x 倍率）；配合独立 `TRACER_LAYER`（`bloomComposer` 仅在纯黑底上渲染曳光并跑 `UnrealBloomPass`，再以加色混合叠回主画面），泛光仅对曳光弹生效，天空、射灯、靶标高亮与枪口炎均不产生泛光；起点在开火瞬间锁定为当时枪口在世界相机中的投影位置（与后续枪口/视角移动完全解耦），全程以恒定物理速度 `tracerSpeed`（m/s）沿弹道飞向落点（或 `90m` 远端），拖尾长度为 `tracerLength`（m，0=无限长度），命中后保留 `tracerFadeMs` 余晖；宽度结合 `tracerWidth` 与随距离补偿项 `tracerDistScale`，保证近距干脆利落、远距依然清晰可视。
  - 子弹尾迹（`CONFIG.impact.trailEnabled`）：独立于曳光，每次开火必生成一条覆盖枪口到命中点的柔和灰白空气扰动尾迹（对象池 24 条，`NormalBlending`，随 `trailFadeMs` 渐隐）。
  - 非曳光弹体效果（`CONFIG.impact.bulletEnabled`）：仅在当前发不是曳光弹（`tracerEnabled` 关闭或 `tracerEveryN` 间隔的非曳光发）时生效，生成暖白/淡金金属前进条带（对象池 24 条，`AdditiveBlending` + `toneMapped: false`），支持独立的瞬时/飞行模式、速度（`40–1600`）、长度（`0=无限`）、宽度、亮度（`0.1–10x`）与余晖（`0–600ms`），跳弹二段同步继承。
  - 大角度跳弹（`CONFIG.impact.ricochetEnabled`）：当入射角（与表面法线夹角）`>= ricochetMinAngle`（默认 `60°`）时触发对称镜面跳弹 `R = I - 2(I·N)N`，播放专属空间化跳弹啸叫音效 `playRicochetSound()`，沿反射方向发射二次射线并生成第二条 `bulletTrail` 尾迹；若该发子弹本身带有曳光，则在首段曳光抵达反弹点时无缝衔接第二段跳弹曳光（完全沿用速度、长度、宽度、不透明度与余晖属性，且起点固定在反弹点不跟随枪口）；二次命中目标或墙面时同步触发弹孔、受击粒子、表面弹着音与靶标命中反馈。

### 9.1 实际预测命中点（HUD）

- DOM：`#impact`，7px 亮红圆点 + 发光描边。
- 每帧在更新末尾调用 `updateAimRay()`：使用未叠加随机散布的中心射线（默认模式为相机 + 加权 NDC；`holoFollowsBullet` 开启时开镜为「枪身枪管 ↔ 屏幕中心」按 `impactFollowScreen` 混合后的射线），取第一个命中的世界坐标，`project(camera)` 后换算成 CSS 像素，写入 `transform`。真实开火会在同一中心射线上叠加散布，因此实际弹孔围绕该预测点分布。
- 无命中时 `opacity = 0`；有命中时 `opacity = 1`。
- 开关 `CONFIG.aim.showImpactPoint`（默认 true）：关闭时 `opacity = 0` 且不再做投影射线。
- 开启 `holoFollowsBullet` 时，`holoDot` 与 `holoRing` 一起移动到同一条射线的真实命中点投影，红点保持在外圈中心，并与 `#impact` 在开镜时重合。

---

## 10. 场景

- 天空与傍晚半亮光照：等距柱状渐变傍晚天空盒（`#182440 → #2d3f63 → #946652 → #14171e`）作为 `scene.background`，并通过 `PMREMGenerator` 生成 `scene.environment` 环境反射贴图，使高金属度枪模与场景随天空光照响应。
- 雾：`Fog(0x262c3b, 35, 115)`。
- 灯光：傍晚半球光 `0x8aa4d6 / 0x2b2420` 强度 0.95；傍晚低角度暖色方向光 `0xffb478` 强度 1.35（位置 `(14,7,-12)`）；暮色冷补光 `0x6d8cc4` 强度 0.55（位置 `(-10,8,10)`）；靶区上方（`z = -10 / -20 / -28`）设置 3 盏 `SpotLight` 射灯照亮静态靶与移动靶区域；所有自然光与射灯均开启 `VIEWMODEL_LAYER`，确保枪模实时接收场景光照更新。
- 地面：30×30 网格地板 + `z = -24` 延伸段 30×18；Canvas 生成深灰网格纹理（底色 `#272c33`）。
- 墙面（白色调）：后墙 `0xe8e8e8`、两侧 `0xe3e3e3`、前墙 `0xdedede`；高度 6m。
- 侧墙灯带：`0x2f5f84` 细长发光条。
- 距离标线：`z = -10 / -20 / -30`，地面蓝线 + 两侧 `10 m / 20 m / 30 m` 标牌。
- 靶标 5 个静态：`(-8,-10)`、`(8,-10)`、`(-4,-20)`、`(4,-20)`、`(0,-30)`；整体 `group.scale = 1.5`（150% 大小）；躯干 `0.62 × 1.15 × 0.22`（`y = 0.78`），头部 `0.27³`（`y = 1.62`），`userData = { isTarget, isHead }`。钢靶受击与击倒均严格沿**实际子弹入射方向**产生双轴倾倒（前/后/左/右/斜向），并由可调回正刚度与回正阻尼（`targetRightingDamping`）驱动复位；面板提供 `targetInfiniteHp` 开关可将钢靶设为无限血量（仅受击倾倒回弹、永不倒地）。
- 移动靶 4 个（两排）：z = -15 与 z = -25，每排 baseX = ±5，左右正弦往复，振幅 3.5m；z=-15 排速度 1.1、反相，z=-25 排速度 1.0、反相。每帧 `x = baseX + sin(t * speed + phase) * amplitude` 并 `group.updateMatrixWorld(true)`，保证移动中命中判定使用当前世界矩阵。
- 布娃娃假人靶子（3 个）：位于 `(-3.6, 0, -11)`、`(3.6, 0, -11)`、`(0, 0, -18)`，与现有钢靶共存（面板提供 `showSteelTargets` 开关），整体尺寸支持通过 `dummyScale`（`0.5–2.0`）实时缩放（同步缩放刚体、关节枢轴、可视网格、Xbot 与 16 个胶囊碰撞箱并保持靴底贴地）。通过 `importmap` 引入 `cannon-es@0.20.0`，每个假人由 11 块刚体（`pelvis` / `torso` / `head` / `upperArmL/R` / `lowerArmL/R` / `upperLegL/R` / `lowerLegL/R`）与 `PointToPointConstraint` 球铰关节构成，默认呈**双手一前一后错开拳击防守站姿**，支持面板 `dummyUseGlbModel` 开关在**自建程序化战术关节假人**与**全 11 骨骼物理驱动的 `Xbot.glb`** 之间实时切换。
  - **关节旋转限位与肢体自碰撞**：`preStep` 阶段对 10 组人体关节施加基于相对局部欧拉角与惯量归一化的解剖学限位力矩，同时开启非相邻肢体刚体间的 `cannon-es` 自碰撞（`collisionFilterMask = 3` + 关节 `collideConnected = false`），使进入布娃娃倒地时姿态自然且不自穿模。
  - **全骨骼跟随胶囊碰撞箱（含脖子、手、脚，消除头/颈/胸重叠）**：覆盖头、脖子、上半身、下半身、左右大臂/小臂/手、左右大腿/小腿/脚共 16 个略大于肢体的 `THREE.CapsuleGeometry` 碰撞箱注册进 `collidables`；程序化模式下绑定对应刚体局部空间并收紧 `head` 下缘与 `torso` 上缘以完整暴露独立 `neck` 碰撞箱，`Xbot.glb` 模式下 `torso` 锚定 `mixamorigSpine1 → mixamorigSpine2`、每帧直接读取真实骨骼起止点世界坐标与方向同步，确保头、脖子、大臂、小臂、手、脚零错位且互不遮挡；面板提供 `dummyShowHitboxes` 线框显隐开关。
  - **6 部位倍率、穿甲与可击碎护甲耐久、随机装备刷新及末端冲量转化**：
    - 部位细分为 `head` / `neck` / `upperBody` / `lowerBody` / `upperLimb` / `lowerLimb`，各自支持独立 HP/体力伤害倍率、独立 `0/1/2/3` 级护甲（不叠加额外 3D 护甲建模，仅改变对应部位材质颜色，并保留受击闪烁高光）与独立受击冲量接收倍率；
    - **分级减伤 + 穿甲对抗 + 按部位独立护甲耐久破甲**：1/2/3 级护甲拥有可调基准耐久（默认 `75 / 125 / 260`，按部位乘以系数：头/颈 `0.40`、胸 `1.0`、腹 `0.85`、四肢 `0.70`）与 `dummyArmorDurabilityEnabled` 开关；武器通过 `dummyWeaponPen`（穿甲等级）与 `dummyArmorDamage`（基础破甲耐久伤害）与部位护甲等级对抗——击穿时大幅削弱 HP 减伤并加快磨甲，未击穿时保留全额 HP 减伤且耐力钝伤减伤远低于 HP 减伤；护甲耐久归零瞬间按残余耐久比例线性分摊本发溢出直伤、触发 `isArmorBreak` 破甲音效与 HUD 提示、该部位褪回 0 级无甲材质且头顶对应护甲圆点按耐久衰减至熄灭；
    - **6 档标准化靶子与死亡随机刷新**：内置 `无甲靶` / `半甲靶` / `轻甲靶` / `中甲靶` / `重甲靶` / `超重甲靶`（100–140 HP / Stamina）及「面板当前配置」，默认场上 3 个假人为「左近半甲 / 右近中甲 / 中远重甲」；假人死亡倒地复位时（非「面板当前配置」下）从全部装备预设中随机抽取一种重新刷新，并支持面板命名保存自定义预设；
    - **钝伤驱动冲量与末端冲量转化**：物理受击冲量由钝伤动能项（与耐力减伤联动、与 HP 减伤解耦）驱动，避免高甲靶受击纹丝不动；命中末端部位（`head` / `neck` / `upperLimb` / `lowerLimb`）时将大部分冲量（头 `75%`、颈 `65%`、四肢 `60%`）连同 `dummyWholeBodyKnockbackMult` 转化并直接作用于 `torso` 质心，既防止脖子/四肢产生夸张弹簧甩动，又给全身带来扎实大冲击反馈。常态下由 `preStep` 精确惯量归一化 Active Ragdoll PID 维持拳击防守直立站姿，击晕/死亡关闭 PID 进入纯布娃娃倒地。
- 枪口火光与光源：M4 A2 鸟笼消焰器多瓣交叉星芒（正视 2 层星芒 + 3 片轴向火舌面，程序化 Canvas 纹理，`AdditiveBlending`，`toneMapped: false`），每发随机旋转/缩放/纹理变体并在开镜时略微缩放（`1.0 → 0.72`），持续 `36ms` 非线性衰减（星芒 `k^1.8`、轴向火舌 `k^1.9`）；`muzzleLight` 前移并抬高至 `(0, 0.018, -0.535)`，衰减期色温由白黄 `0xffe4ad` 过渡至深橙 `0xff6a1a`，强度 `k^2` 衰减并带每发随机微抖（`0.85–1.15×`）；每次开火同步喷出 5–7 颗带重力与速度朝向的枪口火星（20 个对象池，挂 `viewmodelRoot`，仅 viewmodel layer）。
- 地图中央静态展示：`(0, 1.16, -9.5)` 放置 GLB 枪模 clone（旋转 `Y = π/2`，浅灰材质），下方 `(0, 0.5, -9.5)` 为 `0.30 × 1.00 × 0.30` 展示台；隐藏镜片、全息分化、`userData.isVfx` 特效网格（含火光、热辉等）、Sprite 与旋转中心，不参与碰撞。
- 三层解耦烟雾：64 个 `THREE.Sprite` 对象池改挂 `viewmodelRoot`（脱离 `gun` 后坐力抖动，仅 viewmodel layer），使用 3 张程序化 128×128 絮状云团贴图与缓速旋转；分为枪口冲击烟（每发 2 团、高初速强空气阻力）、抛壳窗热烟（每发 1 团）、以及由 `barrelHeat` 驱动的停火/连发枪口与抛壳窗袅袅余烟。
- 抛壳、枪机往复与连发积热：
  - **5.56×45mm 抛壳**：48 个缩颈黄铜弹壳对象池挂于世界空间（`scene`，`layer 0`），开火约 `12ms` 后从抛壳窗 `EJECT_PORT_LOCAL` 世界坐标向右上方抛出并继承玩家水平移动速度；每帧通过 `Raycaster` 对 `collidables`（地板、四面墙体、静态/移动靶标）做扫掠碰撞检测，按表面法线反弹并衰减速度与角速度，落地稳定后侧躺休眠于地面，总寿命 `10s`（末尾 `0.4s` 缩小淡出），碰撞时触发弹壳落地音效。
  - **枪机往复与防尘盖**：优先查找 GLB `BoltCarrier` 节点，若当前 `gun.glb` 未拆分则在抛壳窗处自动挂载程序化暗色抛壳窗凹槽、往复枪机片与铰链防尘盖；首发射击弹开防尘盖，每发驱动约 `46ms` 的枪机后坐抽动与复进动画。
  - **连发积热（`barrelHeat` / `brakeHeat` 0–1，枪管与止退器独立计算）**：
    - **枪管发热（`z = -0.100 ~ -0.540`）**：由 `barrelHeatPerShot` / `barrelHeatCoolRate` / `barrelHeatCenter` / `barrelHeatGrad`（位置渐变硬度，`0–2.0`，默认 `0.75`）/ `barrelHeatIntensity` 与 `barrelHeatColorLow/Mid/High` 控制。
    - **枪口止退器发热（`z = -0.540 ~ -0.599`）**：独立状态 `brakeHeat` 与独立参数 `brakeHeatPerShot` / `brakeHeatCoolRate` / `brakeHeatCenter` / `brakeHeatGrad`（位置渐变硬度，`0–2.0`，默认 `0.0` 即整体同时平滑渐变，无硬性过渡）/ `brakeHeatIntensity` 与 `brakeHeatColorLow/Mid/High`，带止退器开槽遮罩，升温与散热节奏可独立于枪管调节。
    - 两者任一超过 `0.20` 后在枪管及止退器上方持续生成 6 个轻量上升热浪扭曲微光 Sprite（挂 `viewmodelRoot`），并同步增强枪口余烟频率与浓度。

---

## 11. 音效（干湿分离 5.56mm 步枪开火 + 低频胸腔冲击 + 42ms 单复音枪机 Foley）

页面启动时非阻塞预取 `audio/m4_556_dry.wav`（来自 *Snake's Authentic Gun Sounds* 的原版 5.56mm 步枪纯干声实录，44.1kHz 16-bit 立体声，1.00s）、`audio/m4_556_tail.wav`（由原包干/湿双版本差值提取的纯净自然空间尾音，1.91s）、`audio/m4_bolt_fast_01..02.wav`（来自 CC0 实录库 *The Free Firearm Sound Library* 的 42ms 零前摇 AR-15/M4 枪机金属瞬态）与 `audio/m4_shell_drop_01..03.wav`（来自 *Sonniss GDC 2020* `SculpTunes` 的 3 条弹壳落地弹跳实录，出处见 `audio/CREDITS.md`）；首次点击锁鼠标时初始化 `AudioContext` 并异步解码；主增益 0.5，经 `DynamicsCompressor`（threshold -14，ratio 6）。若主枪声采样尚未解码完成或加载失败，自动静默回退到程序化 Web Audio 枪声合成，不阻塞启动、不报错。

- **开火音效（四层干湿分离，总控 `shotEnabled` / `shotVolume`，且支持逐层独立开关、音量与延迟 A/B 调试）**：
  - **主枪声干声轨（`audio/m4_556_dry.wav`）**：受 `mainShotEnabled` / `mainShotVolume` / `mainShotLowShelfDb` / `mainShotDelayMs`（默认 `0ms`）控制；跳过前 6ms 环境底噪前置段（`start(t + delay, 0.006)`），经 `165Hz` `lowshelf` 低频架式均衡（默认 `+5.5dB`，设为 `0` 即无 EQ 原声）；连发时新枪声到来会在 `45ms` 内平滑收掉前序干声尾段，避免高射速堆叠浑浊；
  - **自然空间尾音轨（`audio/m4_556_tail.wav`）**：受 `tailEnabled` / `tailVolume` / `tailDelayMs`（默认 `0ms`）控制；连发时自动执行**尾音动态避让（Tail Ducking）**——新开火立即将前序活跃尾音压低至 `12%` 并在下一发时平滑淡出停止，彻底消除连发尾音堆叠糊感，而单点或停火瞬间最后一发完整释放 `1.91s` 自然回音；
  - **低频胸腔冲击层（Sub-Bass Punch）**：受 `subPunchEnabled` / `subPunchVolume` / `subPunchDelayMs`（默认 `0ms`）控制；紧致低频瞬态（正弦波 `115Hz → 44Hz` / 42ms，经 `180Hz` 低通，2ms 起音、90ms 指数衰减），补足 `<120Hz` 低频冲击且 800+ RPM 连发干净利落；
  - **42ms 单复音枪机 Foley 层（`audio/m4_bolt_fast_01..02.wav`）**：受 `boltFoleyEnabled` / `boltFoleyVolume` / `boltFoleyDelayMs`（默认 `14ms`）控制；零前摇 42ms 极短金属撞击瞬态（`14ms + 42ms = 56ms`，轻松跟上 800–1080 RPM），严格**单复音截断（Monophonic Voice Steal）**——下一发触发时 6ms 内平滑截断上一发残余机械声，经 `420Hz` 高通并微偏右侧抛壳窗声像（`pan = +0.14`）。
- **弹壳落地音效（`audio/m4_shell_drop_01..03.wav`）**：在世界空间弹壳与地板/墙体/靶标发生有效碰撞（法向速度 `> 0.35 m/s`，单壳最多触发 3 次且间隔 `> 70ms`）时触发（受 `shotEnabled` / `shotVolume` 控制），轮播 3 条实录采样并提高播速至 `1.08–1.22×` 以贴合 5.56mm 轻量黄铜清脆音色，按撞击法向速度缩放音量，经 `650Hz` 高通与相对相机的世界空间左右声像（`pan ∈ [-0.85, +0.85]`）输出；最大并发 6 个声部（超出时截断最早声部）；若采样尚未解码完成则静默回退至极短程序化双音金属碰撞声。
- **2D HUD 命中反馈音（`playHitSound`，仅假人触发，实录采样 + Web Audio DSP 混合）**：页面同步预取并解码 8 条 44.1kHz 单声道短瞬态实录采样（`audio/hit_body_01..02.wav`、`audio/hit_head_01..02.wav`、`audio/hit_armor_01..02.wav`、`audio/hit_armor_break.wav`、`audio/hit_kill.wav`，出自 Sonniss GDC，见 `audio/CREDITS.md`），未就绪时自动回退到同声学结构的多层 Web Audio 合成：
  - **触发范围与混音避让**：钢靶不触发 `playHitSound`（仅播 3D 世界材质弹着音）；假人命中时通过 `shotBusGain` 在 `3ms` 内按 `hitDuckingAmount` 真实压低全部枪声层（主干声 / 尾音 / 低频冲击 / 枪机 Foley）并在 `52ms` 内回弹，弹壳与 3D 表面弹着不受避让；连发新命中会在 `6ms` 内快速截断上一发主命中声部；
  - **普通命中 / 护甲分级 / 爆头与有甲爆头**：无甲命中叠加实录肉感拍击 + `290Hz → 105Hz` 紧凑肉感底托 + `1850Hz` 确认音头；护甲命中按 `armorLevel`（1/2/3 级）对播速、低通截止与低频板体冲击做轻脆 → 扎实 → 低沉厚重分级；爆头采用脆裂瞬态 + 阻尼高频点状共鸣（`2150Hz → 1620Hz`）+ `460Hz → 155Hz` 冲击底托，若目标同时带甲（`isHead && isArmor`）则叠加紧致头盔/护甲脆击瞬态；开启 `hitComboPitch` 时，`0.65s` 内连中最多 8 层逐发提升 `+2.5%` 音高，且仅作用于中高频确认与脆裂层，低频底托保持固定音高不发薄；
  - **独立非截断错峰确认层**：破甲（`isArmorBreak`，错峰 `15ms`、`hit_armor_break.wav` 碎裂爆发）、击杀确认（`isKill`，错峰 `16ms`、`hit_kill.wav` + `95Hz → 38Hz` 低频落槌 + 干脆收尾瞬态）与假人击晕（`justStunned`，错峰 `18ms`、`215Hz → 72Hz` 暗哑失衡闷击 + `550Hz` 低通冲击，击杀时覆盖击晕）直连 `masterGain`，不被连发截断。
- **表面材质弹着音（`surfaceImpactEnabled`）**：命中 `collidables` 时按命中表面与假人护甲等级区分声学路径，支持 3D HRTF 空间定位、空气高频吸收、距离衰减与可选声速延迟（`impactDistanceDelay`，按 `distance / 343` 秒，上限 `180ms`）；最大并发 8 个活跃声部，**满额采用 Voice Stealing**（12ms 平滑淡出截断最早声部，全自动连发永不哑火）；短时间（`0.22s` 窗口内）连续命中金属时，动态压低前序活跃金属声部尾音并收紧程序化共鸣衰减时长（`0.26s → 0.11s`），保证单点有余韵、扫射颗粒分明：
  - **钢靶（`target` / `targetHead` 共用同一套 AR500 钢靶混合音色，不做躯干/头部区分）**：
    - 轮播 4 条紧致裁剪的免版税 AR500 钢靶实录（`audio/impact_metal_01..04.wav`，44.1kHz 单声道 0.42–0.50s，出处见 `audio/CREDITS.md`）作为主体骨架，叠加极短程序化高频拍击瞬态（`4.8–6.2kHz` 噪声脉冲）与 3 个非谐波钢板共鸣模态（`1180Hz` / `1890Hz` / `3120Hz`，带 `±3.5%` 抖动，混比由 `impactMetalRing` 控制）；
    - 在输出前串联温和 `2600Hz` 陷波（`-3dB`）错位避让 2D `playHitSound` 核心确认频段；大角度跳弹同时触发时自动收敛正面钝击能量（`×0.58`）；采样未解码前静默回退至程序化 AR500 合成。
  - **假人有甲部位（1–3 级身体/四肢护甲、1–2 级头甲）**：低中频防弹插板闷响（`210Hz → 72Hz` 陶瓷/凯夫拉吸能闷击 + `1100–1600Hz` 硬板拍击 + `3200Hz` 极短微裂纹瞬态，无金属铃声），受 `impactArmorPlateVolume` 控制。
  - **假人 3 级头甲（仅最高级重甲头盔）**：复用干脆金属采样，经 `520Hz` 高通 + 播速提升至 `1.28–1.38×` + `0.24s` 紧凑门控，叠加头盔高频共振模态（`1920Hz` / `3260Hz`），塑造紧凑厚实的防弹头盔金属“铛”声以突出重甲防护（受 `impactArmorPlateVolume` 控制）。
  - **地面 / 墙体（`floor` / `wall`）**：轮播 `audio/impact_concrete_01..03.wav`（采样未解码前静默回退至带通噪声瞬态）。
  - **大角度跳弹（`playRicochetSound`）**：入射角 `>= ricochetMinAngle` 时触发；金属表面（钢靶 / 3 级头甲）强化 `4800Hz` 锐利金属刮擦瞬态并抬高跳弹啸叫（`3400–4500Hz` 起音）与高频反弹泛音（`5600Hz → 2300Hz`），与普通墙面/地面跳弹拉开差异。
- **独立开关与音量（`CONFIG.audio`）**：
  - `shotEnabled` / `shotVolume`：枪声总开关与总音量；
  - `mainShotEnabled` / `mainShotVolume` / `mainShotLowShelfDb` / `mainShotDelayMs`：主枪声干声层开关、音量倍率、低频架式增益（dB）与延迟（ms）；
  - `tailEnabled` / `tailVolume` / `tailDelayMs`：自然尾音层开关、音量倍率与延迟（ms）；
  - `subPunchEnabled` / `subPunchVolume` / `subPunchDelayMs`：低频胸腔冲击层开关、音量倍率与延迟（ms）；
  - `boltFoleyEnabled` / `boltFoleyVolume` / `boltFoleyDelayMs`：枪机运转 Foley 层开关、音量倍率与延迟（ms）；
  - `hitEnabled` / `hitVolume`：普通命中音开关与音量（`0–1.5`）；
  - `headshotEnabled` / `headshotVolume`：爆头音开关与音量（`0–1.5`）；
  - `armorSoundEnabled` / `armorSoundVolume`：护甲/破甲音开关与音量（`0–1.5`）；
  - `killConfirmEnabled` / `killConfirmVolume`：击杀确认音开关与音量（`0–1.5`）；
  - `stunSoundEnabled` / `stunSoundVolume`：假人击晕音开关与音量（`0–1.5`）；
  - `hitDuckingEnabled` / `hitDuckingAmount`：命中时枪声总线微避让开关与避让深度（`0–0.6`）；
  - `surfaceImpactEnabled` / `surfaceImpactVolume`：表面材质弹着音开关与总音量（`0–2`）；子分组「弹着材质与单音效音量」提供钢靶音量与单采样音量（`impactMetalVolume` / `impactMetalVol1..4`）、钢板共鸣混合强度（`impactMetalRing`）、假人护甲插板/头甲音量（`impactArmorPlateVolume`）、混凝土音量与单采样音量（`impactConcreteVolume` / `impactConcreteVol1..3`）及跳弹音量（`ricochetVolume`），最终增益按「总音量 × 材质音量 × 单音效音量」叠加；
  - `impactDistanceDelay` / `hitComboPitch`：弹着声速延迟开关与连中音高递增开关；
  - 开关关闭或音量为 0 时直接不创建对应层音频节点。

---

## 12. HUD

- 动态十字准星：4 条短线，间距
  `gap = 5 + min(accumulatedPitch, 0.5) * 220 + min(hSpeed, 12) * 0.9`（px）；
  开镜时 `opacity = 1 - adsT` 淡出。
- Hitmarker（`#hitmarker`）：单层 4 线 X（无外圈双层 X 与彩色发光滤镜，仅保留轻度深色描边投影 `drop-shadow(0 0 1.5px rgba(0, 0, 0, .95))`），颜色与弹簧外扩动画正交解耦：
  - **颜色**（优先级：击杀 > 3 级甲 > 1/2 级甲 > 无防护）：击杀金色 `#ffd24a`、3 级高额减伤护甲蓝色 `#4fd1ff`、1/2 级护甲（含钢靶 Hitmarker 显示）白色 `#ffffff`、无防护部位（0 级甲）红色 `#ff3b3b`。
  - **弹簧动画档位**（优先级：击杀 > 爆头 > 无防护 > 护甲；保留 `hmState` 二阶弹簧外扩与 `hitmarkerScale` / `hitmarkerKick`）：
    - 护甲收敛档（非击杀、非爆头的 1/2/3 级甲）：1/2 级初速 `65` / 3 级初速 `55`、`restSpread = 4.2`、臂长 `5.6`、线宽 `1.9`、时长 `115ms`；
    - 无防护标准档（0 级甲躯干/四肢）：初速 `105`、`restSpread = 4.8`、臂长 `6.6`、线宽 `2.2`、时长 `130ms`；
    - 爆头夸张档（非击杀爆头，沿用防护等级配色）：初速 `160`、`restSpread = 5.8`、臂长 `8.4`、线宽 `2.6`、时长 `175ms`；
    - 击杀最夸张档（任意击杀，金色）：初速 `215`、`restSpread = 6.8`、臂长 `10.2`、线宽 `3.0`、时长 `260ms`。
  - `#armor-break-badge`（破甲盾牌角标）、`#kill-vignette`（击杀红边）与 `#kill-banner`（TTK/击杀横幅，受 `showKillFeed` 控制）保持独立保留。
- 屏幕中心空心十字：`#center-cross`，30×30 SVG 加号轮廓（`fill:none`、描边），固定在视口中心，不随 ADS 淡出；开关 `CONFIG.aim.showCenterCross`（默认 true），关闭时 `display:none`。
- 预测命中点：见 9.1，开关 `showImpactPoint`。
- 左下状态：`STAND / CROUCH` 与 `HIP / ADS`；第二行末尾的 `#load-status` 显示 `枪模加载 X%`，完成后清空，失败时显示 `枪模加载失败`。
- 包络逼近调试：`#debug-approach` 位于左下状态上方；任一 `envelopeApproachPos` / `envelopeApproachRot` 开启时显示当前 `X` 与对应轴的 `Y`（按该轴当前选择的逼近函数与 a/b/c 计算），关闭时隐藏。
- 未锁定时显示操作提示；`toast` 用于重置 / 复制反馈。

---

## 13. 调参面板（lil-gui）

`new GUI({ title: '手感调参面板 (ESC解锁调节)', width: 320 })`；`maxHeight: 100vh`、纵向滚动；对 `pointerdown / mousedown / click / contextmenu / wheel` 阻止冒泡（**不拦截 mouseup**，否则滑块会黏住）。

七个文件夹，共 **146 个滑块 + 30 个复选框 + 10 个下拉 + 1 个曲线编辑器**：

- 悬浮任意控件时，在鼠标旁显示该控件对应的代码路径（如 `CONFIG.viewmodel.kickZ`）；位移 / 旋转逼近的 a/b/c 显示当前所选函数实际写入的键（如 `CONFIG.viewmodel.envelopeApproachPosF1A`）。
- 面板顶部内置搜索栏，支持按中文显示名与英文变量名模糊匹配，点击结果或按 Enter 自动展开所属文件夹、滚动定位并高亮目标控件。

### UI（界面与调试）

| 参数 | 名称 | 取值 |
| :--- | :--- | :--- |
| `panelSide` | 面板位置 (Panel Side) | `right` / `left` |
| `debugCorner` | Debug 位置 (Debug Corner) | `bottom-left` / `bottom-right` / `top-left` / `top-right` |

### 预设（顶部，文件夹外）

| 参数 | 名称 | 取值 |
| :--- | :--- | :--- |
| `preset` | 手感预设 (Preset) | `AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)` |

- 下拉切换立即保存当前预设并加载目标预设（见 2.3）。
- `Reset Preset` 恢复当前预设的出厂值；`Copy Config JSON` 复制当前预设的 `CONFIG`；`Export All Presets` 复制 `{ version, active, presets }` 全部预设；`Download All Presets` 直接下载同样结构的 `repechage-presets-<timestamp>.json`；`Import All Presets` 优先读取剪贴板，失败时打开粘贴框，校验后覆盖六个预设并应用 `active`。

### Recoil（默认展开）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `enabled` | 启用视角后坐 | — | — | 复选框 |
| `rpm` | 射速 (RPM) | 0.1 | 1200 | 0.05 |
| `fireMode` | 开火模式 (auto / semi) | — | — | 下拉 |
| `firstShotMult` | 首发射击倍率 | 1.0 | 3.0 | 0.05 |
| `verticalKick` | 垂直后坐力 | 0.005 | 0.1 | 0.0001 |
| `verticalRandom` | 垂直随机量 | 0.0 | 0.02 | 0.00005 |
| `horizontalRange` | 水平随机抖动 | 0.0 | 0.04 | 0.001 |
| `horizontalFixed` | 固定水平后坐 | -0.02 | 0.02 | 0.001 |
| `kickSnappiness` | 注入脆度 | 5.0 | 60.0 | 1.0 |
| `recoveryDelay` | 回正延迟 (ms) | 0 | 400 | 10 |
| `recoverySpeed` | 回正速度 | 1.0 | 25.0 | 0.5 |
| `twoStageRecovery` | 启用视角二段回正 | — | — | 复选框 |
| `recoveryFastRatio` | 视角二段快速比例 | 0.0 | 1.0 | 0.001 |
| `recoveryFastSpeed` | 视角二段快速速度 | 0.5 | 80.0 | 0.5 |
| `recoverySlowSpeed` | 视角二段缓慢速度 | 0.2 | 20.0 | 0.1 |
| `slowStartMode` | 慢速段起点 (fastEnd / fastTimer / fastRatio) | — | — | 下拉 |
| `slowStartTimer` | 快速段计时 (ms) | 0 | 1000 | 10 |
| `slowStartRatio` | 快速段完成比例 | 0.0 | 1.0 | 0.001 |
| `slowDelay` | 慢速段独立延迟 (ms) | 0 | 1000 | 10 |
| `crouchMult` | 下蹲减后坐倍率 | 0.3 | 1.0 | 0.02 |
| `adsMult` | 开镜减后坐倍率 | 0.3 | 1.0 | 0.02 |
| `smoothingEnabled` | 启用跟枪减抖 | — | — | 复选框 |
| `smoothingThreshold` | 跟枪减抖阈值 | 0.0 | 15.0 | 0.5 |
| `smoothingMult` | 跟枪减抖倍率 | 0.2 | 1.0 | 0.05 |
| `curveStep` | 开火时间增量 (ms) | 0 | 400 | 10 |
| `curveDecay` | 开火时间衰减 (ms/s) | 0 | 5000 | 50 |

### Curve（后坐力曲线，自定义编辑器）

- 面板内嵌两个 Canvas：上为垂直、下为水平，横轴 0–1000ms，纵轴 -3–+3，画有 `+1` / `-1` 两条标定线和 0 基准线。
- 左键空白处添加关键帧；左键拖动移动；右键删除（至少保留 1 个）。
- 关键帧保存在 `CONFIG.recoil.vertCurve` / `horizCurve`（`[{ t, v }]`），拖动/增删后实时写入 localStorage。
- 采样使用单调三次 Hermite 插值（关键帧之间平滑且不过冲）；倍率可为负，负值反向后坐。
- 编辑器不是滑块，不占用滑块计数。

### Viewmodel（默认展开）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `recoilEnabled` | 启用枪模后坐 | — | — | 复选框 |
| `accumulateRecoil` | 累计枪模后坐 | — | — | 复选框 |
| `viewmodelPosX` | 腰射位置 X (m) | -0.5 | 0.5 | 0.001 |
| `viewmodelPosY` | 腰射位置 Y (m) | -0.5 | 0.5 | 0.001 |
| `viewmodelPosZ` | 腰射位置 Z (m) | -0.5 | 0.5 | 0.001 |
| `viewmodelAdsPosX` | 开镜位置 X (m) | -0.5 | 0.5 | 0.001 |
| `viewmodelAdsPosY` | 开镜位置 Y (m) | -0.5 | 0.5 | 0.001 |
| `viewmodelAdsPosZ` | 开镜位置 Z (m) | -0.5 | 0.5 | 0.001 |
| `visualRotPitch` | 视觉旋转 俯仰 Pitch (°) | -45 | 45 | 0.1 |
| `visualRotYaw` | 视觉旋转 偏航 Yaw (°) | -45 | 45 | 0.1 |
| `visualRotRoll` | 视觉旋转 滚转 Roll (°) | -45 | 45 | 0.1 |
| `visualRotAdsReset` | 视觉旋转 开镜时归零 | — | — | 复选框 |
| `showHands` | 显示第一人称双手 | — | — | 复选框 |
| `handScale` | 手掌大小倍率 | 0.5 | 2.0 | 0.05 |
| `armScale` | 手臂粗细倍率 | 0.5 | 2.0 | 0.05 |
| `leftArmOriginX` / `Y` / `Z` | 左臂起点 X / Y / Z (m) | -0.8~0.2 / -0.6~0.2 / -0.3~0.8 | — | 0.01 |
| `leftHandOffsetX` / `Y` / `Z` | 左手位置 X / Y / Z (m) | -0.15 | 0.15 | 0.002 |
| `rightArmOriginX` / `Y` / `Z` | 右臂起点 X / Y / Z (m) | -0.2~0.8 / -0.6~0.2 / -0.2~0.9 | — | 0.01 |
| `rightHandOffsetX` / `Y` / `Z` | 右手位置 X / Y / Z (m) | -0.15 | 0.15 | 0.002 |
| `kickX` | 位移 X (m) | -0.15 | 0.15 | 0.0001 |
| `kickY` | 位移 Y (m) | -0.15 | 0.15 | 0.0001 |
| `kickZ` | 位移 Z (m) | 0.0 | 0.15 | 0.0001 |
| `viewmodelKickXMult` | 位移 X 独立倍率 | 0 | 2 | 0.001 |
| `viewmodelKickYMult` | 位移 Y 独立倍率 | 0 | 2 | 0.001 |
| `viewmodelKickZMult` | 位移 Z 独立倍率 | 0 | 2 | 0.001 |
| `randomKickX` | 位移随机范围 X (±m/发) | 0 | 0.05 | 0.0001 |
| `randomKickY` | 位移随机范围 Y (±m/发) | 0 | 0.05 | 0.0001 |
| `randomKickZ` | 位移随机范围 Z (±m/发) | 0 | 0.05 | 0.0001 |
| `kickPitch` | 枪体俯仰后座 | 0.0 | 0.3 | 0.0001 |
| `kickYaw` | 枪体偏航后座 | 0.0 | 0.15 | 0.0001 |
| `kickRoll` | 枪体滚转后座 | 0.0 | 0.15 | 0.0001 |
| `viewmodelRecoilMult` | 其余倍率（旋转与随机） | 0 | 2 | 0.001 |
| `randomPitch` | 俯仰随机范围 | 0.0 | 0.03 | 0.0001 |
| `randomYaw` | 偏航随机范围 | 0.0 | 0.03 | 0.0001 |
| `randomRoll` | 滚转随机范围 | 0.0 | 0.04 | 0.0001 |
| `kickTime` | 旋转上升时间 (ms) | 20 | 300 | 10 |
| `returnTime` | 旋转回归时间 (ms) | 20 | 400 | 10 |
| `kickTimePos` | 位移上升时间 (ms) | 20 | 300 | 10 |
| `returnTimePos` | 位移回归时间 (ms) | 20 | 400 | 10 |
| `envelopeRetargetRatio` | 旧包络终点比例 (新包络时长) | 0 | 3 | 0.01 |
| `envelopeRetargetPos` | 重绘旧包络终点 (位移) | — | — | 复选框 |
| `envelopeRetargetRot` | 重绘旧包络终点 (旋转) | — | — | 复选框 |
| `envelopeApproachPos` | 包络逼近 (位移) | — | — | 复选框 |
| `envelopeApproachFuncPos` | 逼近函数 (位移) | — | — | 下拉 |
| `envelopeApproachPosA` | 增长系数 a (位移) | 0 | 42 | 0.001 |
| `envelopeApproachPosB` | 起始倍率 b (位移) | 0 | 10 | 0.001 |
| `envelopeApproachPosC` | 增长幅度 c (位移) | 0 | 10 | 0.001 |
| `envelopeApproachRot` | 包络逼近 (旋转) | — | — | 复选框 |
| `envelopeApproachFuncRot` | 逼近函数 (旋转) | — | — | 下拉 |
| `envelopeApproachRotA` | 增长系数 a (旋转) | 0 | 42 | 0.001 |
| `envelopeApproachRotB` | 起始倍率 b (旋转) | 0 | 10 | 0.001 |
| `envelopeApproachRotC` | 增长幅度 c (旋转) | 0 | 10 | 0.001 |
| `envelopeApproachDecayTime` | 逼近衰减时间 (ms) | 0 | 2000 | 10 |
| `approachTwoStage` | 逼近 x 二段回正 | — | — | 复选框 |
| `approachFastRatio` | 快速段结束剩余比例 | 0 | 1 | 0.001 |
| `approachFastSpeedMult` | 快速段速度倍率 | 0.01 | 10 | 0.001 |
| `approachSlowSpeedMult` | 慢速段速度倍率 | 0.01 | 10 | 0.001 |
| `recenterDelay` | 单段 drift 回正延迟 (ms) | 0 | 2000 | 50 |
| `twoStageRecovery` | 启用枪模二段回正 (总开关) | — | — | 复选框 |
| `twoStageRecoveryPos` | 位移二段回正 | — | — | 复选框 |
| `twoStageRecoveryRot` | 旋转二段回正 | — | — | 复选框 |
| `vmPosTailMode` | 位移尾段起点 (fastEnd / fastTimer / fastRatio) | — | — | 下拉 |
| `vmPosTailTimer` | 位移 fastTimer 计时 (ms) | 0 | 1000 | 10 |
| `vmPosTailRatio` | 位移 fastRatio 比例 | 0.0 | 1.0 | 0.001 |
| `vmPosTailSpeed` | 位移尾段固定速度 (m/s) | 0.01 | 10 | 0.01 |
| `vmRotTailMode` | 旋转尾段起点 (fastEnd / fastTimer / fastRatio) | — | — | 下拉 |
| `vmRotTailTimer` | 旋转 fastTimer 计时 (ms) | 0 | 1000 | 10 |
| `vmRotTailRatio` | 旋转 fastRatio 比例 | 0.0 | 1.0 | 0.001 |
| `vmRotTailSpeed` | 旋转尾段固定速度 (rad/s) | 0.01 | 10 | 0.01 |
| `adsKickScale` | 开镜扰动保留 | 0.0 | 1.0 | 0.01 |
| `swayAmount` | 甩枪惯性 | 0.0 | 0.005 | 0.0002 |
| `swayRotAmount` | 甩枪偏转幅度 | 0.0 | 0.008 | 0.0002 |
| `bobAmp` | 步频晃动幅度 | 0.0 | 0.03 | 0.001 |
| `bobLength` | 步频长度 (倍率) | 0.2 | 3.0 | 0.05 |
| `pivotPitchX` | 俯仰 Pivot ΔX (m) | -1 | 1 | 0.005 |
| `pivotPitchY` | 俯仰 Pivot ΔY (m) | -1 | 1 | 0.005 |
| `pivotPitchZ` | 俯仰 Pivot ΔZ (m) | -1 | 1 | 0.005 |
| `pivotYawX` | 偏航 Pivot ΔX (m) | -1 | 1 | 0.005 |
| `pivotYawY` | 偏航 Pivot ΔY (m) | -1 | 1 | 0.005 |
| `pivotYawZ` | 偏航 Pivot ΔZ (m) | -1 | 1 | 0.005 |
| `pivotRollX` | 滚转 Pivot ΔX (m) | -1 | 1 | 0.005 |
| `pivotRollY` | 滚转 Pivot ΔY (m) | -1 | 1 | 0.005 |
| `pivotRollZ` | 滚转 Pivot ΔZ (m) | -1 | 1 | 0.005 |
| `showPivot` | 显示旋转中心（枪体半透明） | — | — | 复选框 |
| `sightHeight` | 瞄准镜高度 (基准) | 0.0605 | 0.28 | 0.001 |
| `sightOffsetY` | 瞄准镜 Y 偏移 (m) | -0.1 | 0.1 | 0.001 |
| `sightOffsetZ` | 瞄准镜 Z 偏移 (m) | -0.1 | 0.1 | 0.001 |
| `viewmodelFov` | Viewmodel FOV | 30 | 120 | 1 |
| `fovPunch` | 开火FOV扩张 | 0.0 | 3.0 | 0.1 |

### Move（默认折叠）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `walkSpeed` | 站立移速 | 3.0 | 12.0 | 0.5 |
| `standHeight` | 玩家高度 (m) | 1.2 | 2.2 | 0.01 |
| `crouchSpeed` | 下蹲移速 | 1.5 | 6.0 | 0.2 |
| `adsSpeedMult` | 开镜移速倍率 | 0.3 | 1.0 | 0.05 |
| `firingMovePenalty` | 开火移速惩罚 (%) | 0 | 100 | 5 |
| `firingMovePenaltyDuration` | 开火惩罚持续 (ms) | 0 | 2000 | 50 |
| `accel` | 起步加速度 | 20 | 120 | 5 |
| `friction` | 地面摩擦力 | 2.0 | 20.0 | 0.5 |
| `strafeTiltMax` | 平移微倾幅度 | 0.0 | 0.06 | 0.002 |

### Aim（默认折叠）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `hipSensitivity` | 鼠标灵敏度 | 0.0005 | 0.006 | 0.0001 |
| `hipFov` | 腰射 FOV | 60 | 110 | 1 |
| `adsFov` | 开镜 FOV | 30 | 75 | 1 |
| `adsLerpSpeed` | 开镜速度 (基准) | 5.0 | 30.0 | 1.0 |
| `adsRaiseSpeedMult` | 开镜速度倍率 | 0 | 5 | 0.001 |
| `adsLowerSpeedMult` | 关镜速度倍率 | 0 | 5 | 0.001 |
| `adsFastSpeedMult` | 快速段速度倍率 | 0 | 5 | 0.001 |
| `adsSlowSpeedMult` | 慢速段速度倍率 | 0 | 5 | 0.001 |
| `adsSegmentPos` | 分段位置 | 0.05 | 0.95 | 0.001 |
| `adsMode` | 开镜模式 (hold / toggle) | — | — | 下拉 |
| `holoFollowsBullet` | 全息准星跟随弹着点 | — | — | 复选框 |
| `holoBulletFollow` | 全息准星跟随权重 | 0.0 | 1.0 | 0.05 |
| `impactFollowScreen` | 弹着点跟随屏幕中心权重 | 0.0 | 1.0 | 0.05 |
| `centerOffsetPitchRatio` | 中心点偏移俯仰比例 | 0 | 1 | 0.001 |
| `centerOffsetRollRatio` | 中心点偏移滚转比例 | 0 | 1 | 0.001 |
| `centerOffsetPitchAttackTime` | 俯仰启动时长 (ms) | 10 | 500 | 1 |
| `centerOffsetRollAttackTime` | 滚转启动时长 (ms) | 10 | 500 | 1 |
| `centerOffsetReturnTime` | 中心点偏移回归时长 (ms) | 20 | 1000 | 1 |
| `hipBulletFollow` | 腰射跟随权重 | 0.0 | 1.0 | 0.05 |
| `spreadHorizontal` | 水平散布角 (°) | 0 | 10 | 0.001 |
| `spreadVertical` | 垂直散布角 (°) | 0 | 10 | 0.001 |
| `spreadAdsMult` | 开镜散布倍率 | 0 | 2 | 0.001 |
| `spreadApproachA` | 腰射散布逼近 a | 0 | 10 | 0.001 |
| `spreadApproachB` | 腰射散布逼近 b | 0 | 10 | 0.001 |
| `spreadApproachC` | 腰射散布逼近 c | 0 | 10 | 0.001 |
| `holoRingDist` | 外圈成像距离 | 5 | 60 | 1 |
| `holoRingSize` | 外圈大小 | 0.5 | 3.0 | 0.01 |
| `holoRingThickness` | 外圈厚度 | 2 | 20 | 1 |
| `holoDotSize` | 红点大小 | 0.3 | 3.0 | 0.01 |
| `holoCrossMode` | 十字位置 (center / outward / inward) | — | — | 下拉 |
| `holoCrossLength` | 十字长度 | 0 | 1000 | 1 |
| `holoCrossThickness` | 十字厚度 | 1 | 64 | 1 |
| `useModelReticle` | 使用模型自带分化 | — | — | 复选框 |
| `showImpactPoint` | 显示实际落点 | — | — | 复选框 |
| `showCenterCross` | 显示中心空心十字 | — | — | 复选框 |

### Audio（默认折叠）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `soundPack` | 音效包 (Sonniss HK416 / Snake 5.56) | — | — | 下拉 |
| `shotEnabled` | 枪声开关 | — | — | 复选框 |
| `shotVolume` | 枪声音量 | 0 | 1 | 0.05 |
| `mainShotEnabled` | 主枪声层开关 | — | — | 复选框 |
| `mainShotVolume` | 主枪声层音量 | 0 | 2 | 0.05 |
| `mainShotLowShelfDb` | 主枪声低频增益 (dB) | 0 | 12 | 0.5 |
| `mainShotDelayMs` | 主枪声延迟 (ms) | 0 | 120 | 1 |
| `tailEnabled` | 自然尾音层开关 | — | — | 复选框 |
| `tailVolume` | 自然尾音层音量 | 0 | 2 | 0.05 |
| `tailDelayMs` | 自然尾音延迟 (ms) | 0 | 120 | 1 |
| `subPunchEnabled` | 低频冲击层开关 | — | — | 复选框 |
| `subPunchVolume` | 低频冲击层音量 | 0 | 2 | 0.05 |
| `subPunchDelayMs` | 低频冲击延迟 (ms) | 0 | 120 | 1 |
| `boltFoleyEnabled` | 枪机 Foley 开关 | — | — | 复选框 |
| `boltFoleyVolume` | 枪机 Foley 音量 | 0 | 2 | 0.05 |
| `boltFoleyDelayMs` | 枪机 Foley 延迟 (ms) | 0 | 120 | 1 |
| `hitEnabled` | 命中音开关 | — | — | 复选框 |
| `hitVolume` | 命中音量 | 0 | 1.5 | 0.05 |
| `headshotEnabled` | 爆头音开关 | — | — | 复选框 |
| `headshotVolume` | 爆头音量 | 0 | 1.5 | 0.05 |
| `armorSoundEnabled` | 护甲/破甲音开关 | — | — | 复选框 |
| `armorSoundVolume` | 护甲/破甲音量 | 0 | 1.5 | 0.05 |
| `killConfirmEnabled` | 击杀确认音开关 | — | — | 复选框 |
| `killConfirmVolume` | 击杀确认音量 | 0 | 1.5 | 0.05 |
| `stunSoundEnabled` | 假人击晕音开关 | — | — | 复选框 |
| `stunSoundVolume` | 假人击晕音量 | 0 | 1.5 | 0.05 |
| `hitDuckingEnabled` | 命中枪声微避让 | — | — | 复选框 |
| `hitDuckingAmount` | 微避让深度 | 0 | 0.6 | 0.02 |
| `surfaceImpactEnabled` | 材质弹着音开关 | — | — | 复选框 |
| `surfaceImpactVolume` | 材质弹着总音量 | 0 | 2 | 0.05 |
| `impactMetalVolume` | 钢靶总音量 | 0 | 2 | 0.05 |
| `impactMetalVol1`–`4` | 钢靶音效 #1–#4 音量 | 0 | 2 | 0.05 |
| `impactMetalRing` | 钢板共鸣混合强度 | 0 | 2 | 0.05 |
| `impactArmorPlateVolume` | 假人护甲插板音量 | 0 | 2 | 0.05 |
| `impactConcreteVolume` | 混凝土总音量 | 0 | 2 | 0.05 |
| `impactConcreteVol1`–`3` | 混凝土音效 #1–#3 音量 | 0 | 2 | 0.05 |
| `ricochetVolume` | 跳弹音效音量 | 0 | 2 | 0.05 |
| `impactDistanceDelay` | 弹着声速延迟 | — | — | 复选框 |
| `hitComboPitch` | 连中音高递增 | — | — | 复选框 |

### Impact（默认折叠）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `particlesEnabled` | 受击粒子开关 | — | — | 复选框 |
| `particleScale` | 受击粒子强度 | 0.2 | 2.5 | 0.05 |
| `particleDirLerp` | 粒子方向混合 (0法线/1反射) | 0 | 1 | 0.05 |
| `tracerEnabled` | 子弹曳光开关 | — | — | 复选框 |
| `tracerInstant` | 曳光瞬间渲染 | — | — | 复选框 |
| `tracerEveryN` | 每 N 发曳光 | 1 | 5 | 1 |
| `tracerSpeed` | 曳光速度 (m/s) | 40 | 1600 | 10 |
| `tracerLength` | 曳光长度 (m, 0=无限) | 0 | 300 | 1 |
| `tracerWidth` | 曳光宽度 (m) | 0.008 | 0.08 | 0.002 |
| `tracerDistScale` | 远距宽度补偿 | 0 | 3 | 0.1 |
| `tracerOpacity` | 曳光不透明度 | 0.1 | 1.0 | 0.05 |
| `tracerColor` | 曳光颜色 | — | — | 颜色选择 |
| `tracerBrightness` | 曳光亮度倍率 | 0.1 | 10.0 | 0.1 |
| `tracerHaloMult` | 曳光外晕宽度倍率 | 1.0 | 6.0 | 0.1 |
| `tracerFadeMs` | 命中余晖 (ms) | 0 | 600 | 5 |
| `bloomEnabled` | 启用泛光 | — | — | 复选框 |
| `bloomStrength` | 泛光强度 | 0.0 | 2.0 | 0.05 |
| `bloomRadius` | 泛光半径 | 0.0 | 1.5 | 0.05 |
| `bloomThreshold` | 泛光阈值 | 0.5 | 2.5 | 0.05 |
| `trailEnabled` | 子弹尾迹开关 | — | — | 复选框 |
| `trailInstant` | 尾迹瞬间渲染 | — | — | 复选框 |
| `trailSpeed` | 尾迹速度 (m/s) | 40 | 1600 | 10 |
| `trailWidth` | 尾迹宽度 (m) | 0.004 | 0.05 | 0.002 |
| `trailOpacity` | 尾迹不透明度 | 0.05 | 1.0 | 0.05 |
| `trailFadeMs` | 尾迹消散 (ms) | 50 | 600 | 10 |
| `bulletEnabled` | 非曳光弹体开关 | — | — | 复选框 |
| `bulletInstant` | 弹体瞬间渲染 | — | — | 复选框 |
| `bulletSpeed` | 弹体速度 (m/s) | 40 | 1600 | 10 |
| `bulletLength` | 弹体长度 (m, 0=无限) | 0 | 300 | 1 |
| `bulletWidth` | 弹体宽度 (m) | 0.004 | 0.08 | 0.002 |
| `bulletDistScale` | 弹体远距宽度补偿 | 0 | 3 | 0.1 |
| `bulletOpacity` | 弹体不透明度 | 0.05 | 1.0 | 0.05 |
| `bulletBrightness` | 弹体亮度倍率 | 0.1 | 10.0 | 0.1 |
| `bulletFadeMs` | 弹体余晖 (ms) | 0 | 600 | 5 |
| `ricochetEnabled` | 大角度跳弹开关 | — | — | 复选框 |
| `ricochetMinAngle` | 跳弹最小入射角 (°) | 30 | 85 | 1 |
| `targetBodyWidth` | 靶身宽度倍率 | 0.4 | 2.5 | 0.05 |
| `targetBodyHeight` | 靶身高度倍率 | 0.4 | 2.5 | 0.05 |
| `targetHeadSize` | 头部尺寸倍率 | 0.4 | 2.5 | 0.05 |
| `movingTargetSlowMult` | 移动靶命中减速倍率 | 0 | 1 | 0.05 |
| `movingTargetSlowMs` | 减速持续时长 (ms) | 100 | 3000 | 50 |

- `holoFollowsBullet` 未勾选：子弹按权重追全息红点（原逻辑）。
- `holoFollowsBullet` 勾选：腰射保持原逻辑；开镜弹着点由 `impactFollowScreen` 在枪身枪管（0）与屏幕中心（1）之间混合；`holoBulletFollow` 控制全息准星整体跟随弹着点的权重（0 = 枪身基准，1 = 完全跟随）。

### Dummy（默认折叠）

| 参数 | 名称 | min | max | step |
| :--- | :--- | :---: | :---: | :---: |
| `showSteelTargets` | 显示现有钢靶 | — | — | 复选框 |
| `dummyShowBars` | 显示头顶双血条 | — | — | 复选框 |
| `dummyUseGlbModel` | 使用 Xbot GLB 模型 | — | — | 复选框 |
| `dummyShowHitboxes` | 显示胶囊碰撞箱 | — | — | 复选框 |
| `dummyScale` | 假人尺寸倍率 | 0.5 | 2.0 | 0.05 |
| `dummy1Preset` / `2` / `3` | 假人 1/2/3 预设 | — | — | 下拉 |
| `dummyArmorHead`..`LowerLimb` | 6 部位护甲等级 | 0 | 3 | 1 |
| `dummyMult*Hp` / `Stam` | 6 部位 HP/体力倍率 | 0.2 | 4.0 | 0.05 |
| `dummyArmorDurabilityEnabled` | 启用护甲耐久与破甲 | — | — | 复选框 |
| `dummyArmor1/2/3Durability` | 1/2/3 级甲基准耐久 | 20 | 400 | 5 |
| `dummyArmor1/2/3HpRed` | 1/2/3 级甲生命减伤 | 0 | 0.95 | 0.05 |
| `dummyArmor1/2/3StamRed` | 1/2/3 级甲体力减伤 | 0 | 0.95 | 0.05 |
| `dummyImpulseScale` | 全局冲量基准倍率 | 0 | 3.0 | 0.05 |
| `dummyWholeBodyKnockbackMult` | 冲量转上半身比例 | 0 | 2.0 | 0.05 |
| `dummyImpHead`..`LowerLimb` | 6 部位冲量接收倍率 | 0 | 3.0 | 0.05 |
| `dummyMaxHp` / `dummyMaxStamina` | 最大生命 / 体力值 | 30 | 300 | 10 |
| `dummyBaseDamage` / `dummyBaseStaminaDamage` | 基础生命 / 体力伤害 | 5 | 100 | 1 |
| `dummyWeaponPen` | 武器穿甲等级 | 0 | 3.5 | 0.1 |
| `dummyArmorDamage` | 武器破甲耐久伤害 | 5 | 100 | 1 |
| `dummyPidKp` / `Ki` / `Kd` | PID 刚度 / 积分 / 阻尼 | 20/0/2 | 400/50/80 | 5/1/1 |
| `dummyPelvisSpring` / `Damp` | 骨盆归位刚度 / 阻尼 | 50/5 | 800/100 | 10/1 |
| `dummyStunBaseMs` / `MinMs` | 首次 / 最短击晕 (ms) | 400/150 | 4000/1500 | 100/50 |
| `dummyStunChainDecay` / `HitDecay` | 连续 / 晕中衰减 | 0 | 1.0 / 1.5 | 0.05 |
| `dummyStunExtMs` | 晕中延长基础 (ms) | 0 | 1500 | 50 |
| `dummyStaminaRegenDelayMs` | 体力恢复延迟 (ms) | 300 | 5000 | 100 |
| `dummyStaminaRegenRate` | 体力恢复速率 (/s) | 10 | 200 | 5 |

---

## 14. 已知取舍

- 默认模式下腰射基准是枪管方向、开镜基准是屏幕中心，再按 `hipBulletFollow` / `holoBulletFollow` 追全息红点；不是完全物理弹道。腰射的枪管基准只取方向，射线起点仍是相机。
- 腰射切到枪管方向后，全息点与枪管仍有瞄具高度差（`sightY = 0.0605`）；`hipBulletFollow = 1` 时仍会略偏向全息点，设为 0 才完全按枪管方向。
- 开启 `holoFollowsBullet` 后，开镜弹着点由 `impactFollowScreen` 在枪身枪管与屏幕中心之间混合；全息准星整体再按 `holoBulletFollow` 跟随该弹着点。默认两者都为 1，因此准星与弹着点都在屏幕中心；红点保持在外圈中心，腰射仍保持默认的加权混合。
- 全息分化与枪模共用 `gun` 变换，枪体任何旋转/位移都会带动瞄点与预测命中点；开镜时以护木为旋转轴反解并补偿 kick，净扰动只保留 `adsKickScale`。
- GLB 自带分化是固定在镜片上的贴图，不参与 `holoFollowsBullet` 的弹着点跟随；需要跟随效果时关闭 `useModelReticle`，使用页面可调分化。
- 开镜二段通过分段线性进度实现，位置连续但速率在分段点跳变；`adsSegmentPos` 同时用于开镜与关镜（关镜的切换点为 `1 - adsSegmentPos`）。散布倍率按 `adsT` 线性插值，因此同样继承该二段动画的进度。
- `kickTime` / `returnTime` 控制旋转三轴，`kickTimePos` / `returnTimePos` 控制位移三轴，单位均为 ms；回归只作用于后座弹簧，随机扰动累积不回归。`twoStageRecovery = false` 或 `twoStageRecoveryRot = false` 时，drift 在 `recenterDelay` 后以 `returnTime` 的时标单段回正；开启旋转二段时 drift 并入旋转尾段总值。
- 累计后座是“基准偏移”而不是逐发求和：偏移幅度由 `(y(x) - b)` 决定，最大约 `c × 基础 kick`；偏航 / 滚转方向取最近一发的随机方向。这样既能体现连发累计，也不会无限走偏。
- 枪模二段回正是每轴总值：一段为默认包络，满足起点判据后二段按固定线性速度到 0；位移速度 m/s、旋转速度 rad/s。旋转总值包含 spring + drift，二段触发时两者合并。新开火打断尾段时，旧尾段值冻结为 `base`，新包络叠加在 `base` 上，下一次二段再一起线性回 0。`twoStageRecoveryPos` / `twoStageRecoveryRot` 分别控制位移 / 旋转是否进入二段。
- 六轴后座包络为线性叠加，不设单发上限；旧包络重绘由位移 / 旋转开关分别控制，开火时旧包络会在 `envelopeRetargetRatio × 新包络时长` 处归零。包络逼近的 `x` 常态运行（不受逼近开关与枪模后坐开关影响），停火后默认按 `envelopeApproachDecayTime` 线性衰减，开启 `approachTwoStage` 时改为快速段 + 慢速段；因此连发节奏会影响下一发的幅度、回归时长与散布倍率。
- 负向 kick 使用带符号减法合成，与当前包络直接相加，不会先归零再跳变。
- `recoil.enabled = false` 会立即移除当前相机后坐偏移；`viewmodel.recoilEnabled = false` 会清空枪模 spring / drift / 尾段，但保留 sway / bob。
- 视角后坐的短停重开采用“烘焙”策略：停顿超过 `recoveryDelay` 后重新开火，当前相机位置成为新基准，旧后坐不再继续回正；新一轮二段回正只处理本次连发。枪模二段回正不受此影响。
- 垂直后坐包含固定 + 随机两部分；水平后坐包含固定（带符号）+ 随机两部分。
- 项目没有自动化测试；手感与视觉验收由用户人工完成。

---

## 15. 推送前维护清单

推送前逐项确认，并更新本文件：

1. 行为 / 参数 / 默认值是否与第 2.1 节一致；
2. 面板滑块数量与范围是否与第 13 节一致（当前 146 滑块 + 30 复选框 + 10 下拉 + 曲线编辑器），六个预设是否与 2.3 节一致；
3. 新增或删除的交互、HUD、场景元素是否写入对应章节；
4. 预设列表、localStorage key、迁移/合并规则与保存时机是否与第 2.2 / 2.3 节一致；
5. `AGENTS.md` 的验证项是否仍成立（控制台无报错、canvas 正常、滑块齐全、预设可切换、交互符合本文件）。
