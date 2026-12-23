# defaults.md — 出厂默认值与预设覆盖表（机器生成）

> 本文件由 `node tools/sync-defaults.mjs` 自动改写，**勿手改**；仅在改动默认值或预设时阅读。行为规范见 `design.md`。

---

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
    "crouchDownSpeed": 14,
    "crouchUpSpeed": 9.5,
    "standUpAccelMult": 0.65,
    "sprintSpeed": 9.2,
    "sprintAccel": 22,
    "sprintTransitionSpeed": 8.5,
    "sprintToFireDelayMs": 140,
    "sprintBobAmpMult": 2.2,
    "sprintBobFreqMult": 1.45,
    "strafeTiltMax": 0,
    "strafeTiltSpeed": 10
  },
  "aim": {
    "hipSensitivity": 0.0011,
    "hipFov": 95,
    "adsFov": 45,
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
    "verticalKick": 0.005,
    "verticalRandom": 0.00015,
    "horizontalRange": 0,
    "horizontalFixed": -0.007,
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
    "leftArmOriginX": -0.55,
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
    "mainShotVolume": 0.65,
    "mainShotLowShelfDb": 3.5,
    "mainShotDelayMs": 0,
    "tailEnabled": true,
    "tailVolume": 0.85,
    "tailDelayMs": 0,
    "subPunchEnabled": true,
    "subPunchVolume": 0.6,
    "subPunchDelayMs": 45,
    "boltFoleyEnabled": true,
    "boltFoleyVolume": 0.9,
    "boltFoleyDelayMs": 14,
    "hitEnabled": true,
    "hitVolume": 0.3,
    "headshotEnabled": true,
    "headshotVolume": 0.5,
    "surfaceImpactEnabled": true,
    "surfaceImpactVolume": 1,
    "impactMetalVolume": 0.8,
    "impactMetalVol1": 1,
    "impactMetalVol2": 1,
    "impactMetalVol3": 1,
    "impactMetalVol4": 1,
    "impactMetalRing": 0.75,
    "impactArmorPlateVolume": 1,
    "impactConcreteVolume": 0.45,
    "impactConcreteVol1": 0.95,
    "impactConcreteVol2": 0.8,
    "impactConcreteVol3": 0,
    "ricochetVolume": 0.55,
    "impactDistanceDelay": true,
    "hitComboPitch": true,
    "killConfirmEnabled": false,
    "killConfirmVolume": 0.6,
    "stunSoundEnabled": true,
    "stunSoundVolume": 0.75,
    "armorSoundEnabled": true,
    "armorSoundVolume": 0.25,
    "armorBreakSoundEnabled": true,
    "armorBreakSoundVolume": 0.5,
    "hitDuckingEnabled": true,
    "hitDuckingAmount": 0.26
  },
  "impact": {
    "particlesEnabled": true,
    "particleScale": 1.25,
    "impactSparkScale": 0.5,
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
    "decalHeatStep": 0.3,
    "bloodSplatterEnabled": false,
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
    "visorCaliberMm": 6,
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
    "dummyShowHitboxes": false,
    "dummyScale": 1,
    "dummyMaxHp": 160,
    "dummyHeadHp": 50,
    "dummyHeadOverkillThreshold": 0,
    "dummyHeadOverkillRange": 15,
    "dummyNeckHp": 35,
    "dummyTorsoHp": 110,
    "dummyPelvisHp": 100,
    "dummyArmHp": 110,
    "dummyHandHp": 60,
    "dummyLegHp": 90,
    "dummyFootHp": 60,
    "dummyVitalTransfer": 1,
    "dummyBodyTransfer": 1,
    "dummyArmTransfer": 0.3,
    "dummyLegTransfer": 0.4,
    "dummyArmTransferCap": 40,
    "dummyLegTransferCap": 60,
    "dummyBleedDps": 3.5,
    "dummyNeckBleedDps": 95,
    "dummyPenBaseMult": 1,
    "dummyPenMaxMult": 2,
    "dummyPenMaxDiff": 3,
    "dummyPartialRange": 1.5,
    "dummyPartialBaseFleshRatio": 0.2,
    "dummyPartialArmorMult": 1,
    "dummyBlockFullRange": 1,
    "dummyBlockFalloffRange": 2,
    "dummyMaxStamina": 100,
    "dummyBaseDamage": 60,
    "dummyBaseStaminaDamage": 20,
    "dummyArmorDurabilityEnabled": true,
    "dummyArmorDurability": {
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
    "dummyHitSpeed": 1.6,
    "dummyHitTravel": 0.22,
    "dummyHitRecoveryMs": 850,
    "dummyPlateOnlyStamina": 0.25,
    "dummyAngleFull": 5,
    "dummyAngleGrazing": 60,
    "dummyAngleMax": 1.15,
    "dummyAngleMin": 0.1,
    "dummyPenAngleFull": 2,
    "dummyPenAngleGrazing": 70,
    "dummyPenMax": 2,
    "dummyPenMin": 0.8,
    "dummyArmorDmgAngleFull": 5,
    "dummyArmorDmgAngleGrazing": 80,
    "dummyArmorDmgMax": 56,
    "dummyArmorDmgMin": 16,
    "dummyImpulseScale": 0.9,
    "dummyWholeBodyKnockbackMult": 0.95,
    "dummyImpHead": 1,
    "dummyImpNeck": 1.2,
    "dummyImpUpperBody": 3,
    "dummyImpLowerBody": 2.3,
    "dummyImpUpperLimb": 0.8,
    "dummyImpLowerLimb": 1.6,
    "dummyMultHeadStam": 1.2,
    "dummyMultNeckStam": 1.2,
    "dummyMultUpperBodyStam": 0.8,
    "dummyMultLowerBodyStam": 1.2,
    "dummyMultUpperLimbStam": 0.45,
    "dummyMultLowerLimbStam": 1.6,
    "dummyArmor1StamRed": 0.4,
    "dummyArmor2StamRed": 0.65,
    "dummyArmor3StamRed": 0.85,
    "dummyArmor4StamRed": 0.92,
    "dummyArmor5StamRed": 0.99,
    "dummyPidKp": 180,
    "dummyPidKi": 10,
    "dummyPidKd": 21,
    "dummyStrongAssist": true,
    "dummyPoolThreshold": 0.7,
    "dummyPoolDrainMs": 370,
    "dummyKnockdownSpeed": 2.35,
    "dummyKdHead": 1.35,
    "dummyKdNeck": 1.35,
    "dummyKdUpperBody": 1,
    "dummyKdLowerBody": 1.35,
    "dummyKdUpperLimb": 0.45,
    "dummyKdLowerLimb": 1.75,
    "dummyRiseMs": 800,
    "dummyPredictTime": 0.47,
    "dummyStepMargin": 0.12,
    "dummyStepLimit": 2,
    "dummyStableSpeed": 0.28,
    "dummyLiftLimit": 0.95,
    "dummyBraceUpperStamRed": 0.75,
    "dummyBalanceDebug": false,
    "dummyPelvisSpring": 310,
    "dummyPelvisDamp": 61,
    "dummyStunBoost": 0.4,
    "dummyStunReleaseMs": 1333,
    "dummyStunPositionMs": 2036,
    "dummyStunDampingMs": 2469,
    "dummyStunGravityMs": 251,
    "dummyStunUprightMs": 2058,
    "dummyDeathBoost": 0.8,
    "dummyDeathReleaseMs": 1549,
    "dummyDeathPositionMs": 2171,
    "dummyDeathDampingMs": 1360,
    "dummyDeathGravityMs": 116,
    "dummyDeathUprightMs": 1250,
    "dummyHeadKillBoost": 0.45,
    "dummyHeadReleaseMs": 1820,
    "dummyHeadPositionMs": 1116,
    "dummyHeadDampingMs": 1739,
    "dummyHeadGravityMs": 332,
    "dummyHeadUprightMs": 1193,
    "dummyBleedBoost": 0.25,
    "dummyBleedReleaseMs": 2848,
    "dummyBleedPositionMs": 2523,
    "dummyBleedDampingMs": 2983,
    "dummyBleedGravityMs": 2117,
    "dummyBleedUprightMs": 2549,
    "dummyBraceOnStun": false,
    "dummyBraceOnDeath": true,
    "dummyHeadBraceChance": 1,
    "dummyBleedBraceChance": 0,
    "dummyDeathBraceChance": 0.05,
    "dummyStunBraceChance": 0.05,
    "dummyBraceDirection": "auto",
    "dummyBraceStrength": 0.15,
    "dummyBraceMs": 950,
    "dummyBraceSpeed": 0.4,
    "dummyJointDamping": 1,
    "dummyRagdollMaxSpin": 9,
    "dummyStunBaseMs": 1800,
    "dummyStunMinMs": 450,
    "dummyStunChainDecay": 0.35,
    "dummyStunExtMs": 250,
    "dummyStunHitDecay": 0.45,
    "dummyStaminaRegenDelayMs": 1600,
    "dummyStaminaRegenRate": 125
  },
  "combat": {
    "armorWeightUltraLight": 1,
    "armorWeightLight": 0.9,
    "armorWeightMedium": 0.78,
    "armorWeightHeavy": 0.6,
    "armorWeightSuperHeavy": 0.48,
    "armorWeightJuggernaut": 0.38,
    "basePeriphFovDeg": 170,
    "baseFocusFovDeg": 40,
    "heavyHelmetPeriphLossDeg": 35,
    "heavyShieldPeriphFovDeg": 60,
    "heavyShieldFocusFovDeg": 20,
    "aiBaseSpeed": 4.5,
    "aiSprintMult": 1.8,
    "aiWalkAccel": 6.5,
    "aiSprintAccel": 13,
    "aiDecel": 13,
    "aiStanceTransitionRate": 4.5,
    "aiAdsRaiseRate": 5.5,
    "aiAdsLowerRate": 7,
    "aiStateStartDelaySec": 0.32,
    "aiCoverRetreatRate": 0.8,
    "aiTurnHeadRate": 11,
    "aiTurnBodyRate": 7.5,
    "aiAimTrackRate": 10,
    "aiReactDelaySec": 0.24,
    "aiBodyHalfWidth": 0.26,
    "aiCoverMarginAggressive": 0.04,
    "aiCoverMarginConservative": 0.28,
    "roleModifiersEnabled": true,
    "roleCptSpeedMult": 0.88,
    "roleCptFireCd": 0.52,
    "roleCptReloadTime": 1.7,
    "roleCptSuppressBias": 13,
    "roleSctSpeedMult": 1.1,
    "roleSctFireCd": 0.98,
    "roleSctReloadTime": 1.4,
    "roleSctSuppressBias": -35,
    "roleRflSpeedMult": 0.82,
    "roleRflFireCd": 0.54,
    "roleRflReloadTime": 2.2,
    "roleRflSuppressBias": 20,
    "roleHvySpeedMult": 0.58,
    "roleHvyFireCd": 0.88,
    "roleHvyReloadTime": 2.8,
    "roleHvySuppressBias": 60
  },
  "ui": {
    "deliveryMode": true,
    "dummyHudStyle": "minimal",
    "panelSide": "left",
    "debugCorner": "bottom-left"
  }
}
```

### 2.3 手感预设

- 预设顺序：`AK (CS)`、`AR (COD)`、`AR (JE)`、`SMG (TTF2)`、`SMG (DL)`、`SG (DL)`；开屏默认 `AR (JE)`。
- `AR (JE)` 的出厂值就是 2.1 节的 `DEFAULT_CONFIG`；其余预设以它为底，覆盖下表字段，未列出的字段继承 AR (JE)。
- `AR (COD)` 作为相对 JE 的差异预设保留。
- 下表中的曲线为完整替换（不是叠加）。

**AK (CS)** — 慢射速、强首发、明显后坐，偏 CS 的步法与节奏：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 5.9`、`crouchSpeed 2.7`、`adsSpeedMult 0.6`、`accel 55`、`friction 12`、`standHeight 1.8`、`crouchUpSpeed 14`、`strafeTiltMax 0.018` |
| aim | `hipSensitivity 0.001`、`hipFov 100`、`adsFov 50`、`adsLerpSpeed 9`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 0.9`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `firstShotMult 2.1`、`verticalKick 0.013`、`verticalRandom 0.003`、`horizontalRange 0.006`、`horizontalFixed 0.002`、`kickSnappiness 14`、`recoveryDelay 120`、`recoverySpeed 9.5`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`adsMult 0.9`、`curveStep 60`、`curveDecay 1800`、`vertCurve [{0,1.9},{180,1.25},{400,1.1},{650,0.9},{1000,0.75}]`、`horizCurve [{0,-0.2},{150,0.6},{320,1.1},{520,0.4},{800,0.15}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.07`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.09`、`kickYaw 0.03`、`kickRoll 0.045`、`viewmodelRecoilMult 1`、`randomPitch 0.004`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 35`、`returnTime 190`、`kickTimePos 35`、`returnTimePos 190`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 350`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.12`、`swayAmount 0.002`、`swayRotAmount 0.0025`、`bobAmp 0.012`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.8`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`mainShotLowShelfDb 5.5`、`tailVolume 1`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyVolume 1`、`boltFoleyDelayMs 24`、`hitVolume 1`、`headshotEnabled false`、`headshotVolume 1`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactMetalRing 0.65`、`impactConcreteVolume 1`、`impactConcreteVol1 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1`、`killConfirmVolume 0.9`、`stunSoundVolume 0.85`、`armorSoundVolume 0.85`、`armorBreakSoundVolume 0.85` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyMaxHp 100`、`dummyHeadOverkillThreshold 10`、`dummyHeadOverkillRange 75`、`dummyNeckHp 40`、`dummyTorsoHp 45`、`dummyPelvisHp 35`、`dummyArmHp 45`、`dummyHandHp 25`、`dummyLegHp 60`、`dummyFootHp 30`、`dummyArmTransfer 0.4`、`dummyLegTransfer 0.5`、`dummyArmTransferCap 25`、`dummyLegTransferCap 40`、`dummyBleedDps 3`、`dummyNeckBleedDps 65`、`dummyPartialRange 1`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyArmorDurability {"lv1":{"helmet":30,"upperBody":75,"lowerBody":65,"upperArm":55,"elbow":55,"lowerArm":55,"glove":55,"upperLeg":55,"knee":55,"lowerLeg":55,"boot":55},"lv2":{"helmet":50,"visor":50,"upperBody":125,"lowerBody":105,"upperArm":90,"elbow":90,"lowerArm":90,"glove":90,"upperLeg":90,"knee":90,"lowerLeg":90,"boot":90},"lv3":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv4":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv5":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280}}`、`dummyAngleFull 0`、`dummyAngleGrazing 80`、`dummyAngleMax 1`、`dummyAngleMin 0.25`、`dummyPenAngleFull 0`、`dummyPenAngleGrazing 80`、`dummyPenMax 1`、`dummyPenMin 0`、`dummyArmorDmgAngleFull 0`、`dummyArmorDmgMax 25`、`dummyArmorDmgMin 5`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadStam 1.5`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1StamRed 0.05`、`dummyArmor2StamRed 0.15`、`dummyArmor3StamRed 0.35`、`dummyArmor4StamRed 0.85`、`dummyArmor5StamRed 0.85`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPoolThreshold 1.45`、`dummyPoolDrainMs 300`、`dummyKnockdownSpeed 2.1`、`dummyRiseMs 1400`、`dummyPredictTime 0.32`、`dummyStepMargin 0.045`、`dummyStepLimit 6`、`dummyStableSpeed 0.12`、`dummyLiftLimit 0.78`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunReleaseMs 420`、`dummyStunPositionMs 0`、`dummyStunDampingMs 0`、`dummyStunGravityMs 0`、`dummyStunUprightMs 0`、`dummyDeathBoost 0.65`、`dummyDeathReleaseMs 600`、`dummyDeathPositionMs 0`、`dummyDeathDampingMs 0`、`dummyDeathGravityMs 0`、`dummyDeathUprightMs 0`、`dummyHeadKillBoost 1.1`、`dummyHeadReleaseMs 216`、`dummyHeadPositionMs 0`、`dummyHeadDampingMs 0`、`dummyHeadGravityMs 0`、`dummyHeadUprightMs 0`、`dummyBleedReleaseMs 1050`、`dummyBleedPositionMs 0`、`dummyBleedDampingMs 0`、`dummyBleedGravityMs 0`、`dummyBleedUprightMs 0`、`dummyBraceOnStun true`、`dummyBleedBraceChance 1`、`dummyDeathBraceChance 1`、`dummyStunBraceChance 1`、`dummyBraceStrength 1`、`dummyBraceMs 900`、`dummyBraceSpeed 1.1`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| combat | `armorWeightLight 0.92`、`armorWeightMedium 0.82`、`armorWeightHeavy 0.68`、`armorWeightSuperHeavy 0.55`、`armorWeightJuggernaut 0.42`、`aiBaseSpeed 4.4`、`aiSprintMult 1.22`、`aiWalkAccel 14`、`aiSprintAccel 7.5`、`aiDecel 18`、`aiStanceTransitionRate 6.5`、`aiAdsRaiseRate 7`、`aiAdsLowerRate 9`、`aiStateStartDelaySec 0.22`、`aiCoverRetreatRate 1`、`aiBodyHalfWidth 0.28`、`aiCoverMarginConservative 0.36`、`roleCptSpeedMult 0.94`、`roleCptFireCd 0.62`、`roleCptSuppressBias 5`、`roleSctSpeedMult 1.18`、`roleSctFireCd 0.54`、`roleRflSpeedMult 1.02`、`roleRflFireCd 0.58`、`roleRflReloadTime 1.6`、`roleRflSuppressBias -15`、`roleHvySpeedMult 0.8`、`roleHvyFireCd 0.26`、`roleHvyReloadTime 2.4`、`roleHvySuppressBias 38` |
| ui | `panelSide right` |

**AR (COD)** — 以 AR (JE) 为基准的 COD 风格 AR 变体：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `standHeight 1.7`、`crouchUpSpeed 14`、`strafeTiltMax 0.02` |
| aim | `hipFov 105`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 850`、`firstShotMult 1.85`、`verticalKick 0.008`、`verticalRandom 0.004`、`horizontalRange 0.002`、`horizontalFixed -0.004`、`kickSnappiness 9`、`recoveryDelay 140`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 1`、`adsMult 1`、`curveStep 30`、`vertCurve [{0,1.8586291297007416},{621.9660161420015,0.39291330111228806},{785.4975589411198,1.0539302502648304},{999.0897781073149,0.697998046875}]`、`horizCurve [{0,-0.2935273768538136},{87.98546822651358,-0.0901375463453391},{131.37138774464697,1.4861336400953389},{238.16749732774457,1.3335912672139831},{251.51701102563177,0.011557368908898358},{331.61409321295497,-0.0901375463453391},{358.3131206087293,-1.2596290717690675},{438.41020279605254,-1.3613239870233045},{455.09709491841147,-0.19183246159957656}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.055`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.06`、`kickYaw 0.02`、`kickRoll 0.03`、`viewmodelRecoilMult 1`、`randomPitch 0.003`、`randomYaw 0.003`、`randomRoll 0.002`、`kickTime 30`、`returnTime 160`、`kickTimePos 30`、`returnTimePos 160`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.08`、`swayAmount 0.0024`、`swayRotAmount 0.003`、`bobAmp 0.011`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.6`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`mainShotLowShelfDb 5.5`、`tailVolume 1`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyVolume 1`、`boltFoleyDelayMs 24`、`hitVolume 1`、`headshotEnabled false`、`headshotVolume 1`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactMetalRing 0.65`、`impactConcreteVolume 1`、`impactConcreteVol1 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1`、`killConfirmVolume 0.9`、`stunSoundVolume 0.85`、`armorSoundVolume 0.85`、`armorBreakSoundVolume 0.85` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyMaxHp 100`、`dummyHeadOverkillThreshold 10`、`dummyHeadOverkillRange 75`、`dummyNeckHp 40`、`dummyTorsoHp 45`、`dummyPelvisHp 35`、`dummyArmHp 45`、`dummyHandHp 25`、`dummyLegHp 60`、`dummyFootHp 30`、`dummyArmTransfer 0.4`、`dummyLegTransfer 0.5`、`dummyArmTransferCap 25`、`dummyLegTransferCap 40`、`dummyBleedDps 3`、`dummyNeckBleedDps 65`、`dummyPartialRange 1`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyArmorDurability {"lv1":{"helmet":30,"upperBody":75,"lowerBody":65,"upperArm":55,"elbow":55,"lowerArm":55,"glove":55,"upperLeg":55,"knee":55,"lowerLeg":55,"boot":55},"lv2":{"helmet":50,"visor":50,"upperBody":125,"lowerBody":105,"upperArm":90,"elbow":90,"lowerArm":90,"glove":90,"upperLeg":90,"knee":90,"lowerLeg":90,"boot":90},"lv3":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv4":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv5":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280}}`、`dummyAngleFull 0`、`dummyAngleGrazing 80`、`dummyAngleMax 1`、`dummyAngleMin 0.25`、`dummyPenAngleFull 0`、`dummyPenAngleGrazing 80`、`dummyPenMax 1`、`dummyPenMin 0`、`dummyArmorDmgAngleFull 0`、`dummyArmorDmgMax 25`、`dummyArmorDmgMin 5`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadStam 1.5`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1StamRed 0.05`、`dummyArmor2StamRed 0.15`、`dummyArmor3StamRed 0.35`、`dummyArmor4StamRed 0.85`、`dummyArmor5StamRed 0.85`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPoolThreshold 1.45`、`dummyPoolDrainMs 300`、`dummyKnockdownSpeed 2.1`、`dummyRiseMs 1400`、`dummyPredictTime 0.32`、`dummyStepMargin 0.045`、`dummyStepLimit 6`、`dummyStableSpeed 0.12`、`dummyLiftLimit 0.78`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunReleaseMs 420`、`dummyStunPositionMs 0`、`dummyStunDampingMs 0`、`dummyStunGravityMs 0`、`dummyStunUprightMs 0`、`dummyDeathBoost 0.65`、`dummyDeathReleaseMs 600`、`dummyDeathPositionMs 0`、`dummyDeathDampingMs 0`、`dummyDeathGravityMs 0`、`dummyDeathUprightMs 0`、`dummyHeadKillBoost 1.1`、`dummyHeadReleaseMs 216`、`dummyHeadPositionMs 0`、`dummyHeadDampingMs 0`、`dummyHeadGravityMs 0`、`dummyHeadUprightMs 0`、`dummyBleedReleaseMs 1050`、`dummyBleedPositionMs 0`、`dummyBleedDampingMs 0`、`dummyBleedGravityMs 0`、`dummyBleedUprightMs 0`、`dummyBraceOnStun true`、`dummyBleedBraceChance 1`、`dummyDeathBraceChance 1`、`dummyStunBraceChance 1`、`dummyBraceStrength 1`、`dummyBraceMs 900`、`dummyBraceSpeed 1.1`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| combat | `armorWeightLight 0.92`、`armorWeightMedium 0.82`、`armorWeightHeavy 0.68`、`armorWeightSuperHeavy 0.55`、`armorWeightJuggernaut 0.42`、`aiBaseSpeed 4.4`、`aiSprintMult 1.22`、`aiWalkAccel 14`、`aiSprintAccel 7.5`、`aiDecel 18`、`aiStanceTransitionRate 6.5`、`aiAdsRaiseRate 7`、`aiAdsLowerRate 9`、`aiStateStartDelaySec 0.22`、`aiCoverRetreatRate 1`、`aiBodyHalfWidth 0.28`、`aiCoverMarginConservative 0.36`、`roleCptSpeedMult 0.94`、`roleCptFireCd 0.62`、`roleCptSuppressBias 5`、`roleSctSpeedMult 1.18`、`roleSctFireCd 0.54`、`roleRflSpeedMult 1.02`、`roleRflFireCd 0.58`、`roleRflReloadTime 1.6`、`roleRflSuppressBias -15`、`roleHvySpeedMult 0.8`、`roleHvyFireCd 0.26`、`roleHvyReloadTime 2.4`、`roleHvySuppressBias 38` |
| ui | `panelSide right` |

**SMG (TTF2)** — 高射速、低单发后坐、高机动，开启跟枪减抖：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 9`、`crouchSpeed 3.6`、`adsSpeedMult 0.75`、`accel 80`、`friction 10`、`standHeight 1.7`、`crouchUpSpeed 14`、`strafeTiltMax 0.025` |
| aim | `hipSensitivity 0.0014`、`hipFov 110`、`adsFov 56`、`adsLerpSpeed 13`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 1080`、`firstShotMult 1.3`、`verticalKick 0.011`、`verticalRandom 0`、`horizontalRange 0.003`、`horizontalFixed 0.002`、`kickSnappiness 12`、`recoveryDelay 60`、`recoverySpeed 14`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`adsMult 0.9`、`smoothingEnabled true`、`smoothingThreshold 11`、`smoothingMult 0.7`、`curveStep 35`、`curveDecay 2600`、`vertCurve [{0,1.2},{121.35925247123157,1.4098624536546611},{400,1},{700,0.8},{1000,0.7}]`、`horizCurve [{0,-0.2},{84.64808980204177,0.3166421146716103},{300,0.8},{500,0.3}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.04`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.04`、`kickYaw 0.025`、`kickRoll 0.035`、`viewmodelRecoilMult 1`、`randomPitch 0.003`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 24`、`returnTime 130`、`kickTimePos 24`、`returnTimePos 130`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 260`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.06`、`swayAmount 0.003`、`swayRotAmount 0.0035`、`bobAmp 0.014`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`mainShotLowShelfDb 5.5`、`tailVolume 1`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyVolume 1`、`boltFoleyDelayMs 24`、`hitVolume 1`、`headshotEnabled false`、`headshotVolume 1`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactMetalRing 0.65`、`impactConcreteVolume 1`、`impactConcreteVol1 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1`、`killConfirmVolume 0.9`、`stunSoundVolume 0.85`、`armorSoundVolume 0.85`、`armorBreakSoundVolume 0.85` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyMaxHp 100`、`dummyHeadOverkillThreshold 10`、`dummyHeadOverkillRange 75`、`dummyNeckHp 40`、`dummyTorsoHp 45`、`dummyPelvisHp 35`、`dummyArmHp 45`、`dummyHandHp 25`、`dummyLegHp 60`、`dummyFootHp 30`、`dummyArmTransfer 0.4`、`dummyLegTransfer 0.5`、`dummyArmTransferCap 25`、`dummyLegTransferCap 40`、`dummyBleedDps 3`、`dummyNeckBleedDps 65`、`dummyPartialRange 1`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyArmorDurability {"lv1":{"helmet":30,"upperBody":75,"lowerBody":65,"upperArm":55,"elbow":55,"lowerArm":55,"glove":55,"upperLeg":55,"knee":55,"lowerLeg":55,"boot":55},"lv2":{"helmet":50,"visor":50,"upperBody":125,"lowerBody":105,"upperArm":90,"elbow":90,"lowerArm":90,"glove":90,"upperLeg":90,"knee":90,"lowerLeg":90,"boot":90},"lv3":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv4":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv5":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280}}`、`dummyAngleFull 0`、`dummyAngleGrazing 80`、`dummyAngleMax 1`、`dummyAngleMin 0.25`、`dummyPenAngleFull 0`、`dummyPenAngleGrazing 80`、`dummyPenMax 1`、`dummyPenMin 0`、`dummyArmorDmgAngleFull 0`、`dummyArmorDmgMax 25`、`dummyArmorDmgMin 5`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadStam 1.5`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1StamRed 0.05`、`dummyArmor2StamRed 0.15`、`dummyArmor3StamRed 0.35`、`dummyArmor4StamRed 0.85`、`dummyArmor5StamRed 0.85`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPoolThreshold 1.45`、`dummyPoolDrainMs 300`、`dummyKnockdownSpeed 2.1`、`dummyRiseMs 1400`、`dummyPredictTime 0.32`、`dummyStepMargin 0.045`、`dummyStepLimit 6`、`dummyStableSpeed 0.12`、`dummyLiftLimit 0.78`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunReleaseMs 420`、`dummyStunPositionMs 0`、`dummyStunDampingMs 0`、`dummyStunGravityMs 0`、`dummyStunUprightMs 0`、`dummyDeathBoost 0.65`、`dummyDeathReleaseMs 600`、`dummyDeathPositionMs 0`、`dummyDeathDampingMs 0`、`dummyDeathGravityMs 0`、`dummyDeathUprightMs 0`、`dummyHeadKillBoost 1.1`、`dummyHeadReleaseMs 216`、`dummyHeadPositionMs 0`、`dummyHeadDampingMs 0`、`dummyHeadGravityMs 0`、`dummyHeadUprightMs 0`、`dummyBleedReleaseMs 1050`、`dummyBleedPositionMs 0`、`dummyBleedDampingMs 0`、`dummyBleedGravityMs 0`、`dummyBleedUprightMs 0`、`dummyBraceOnStun true`、`dummyBleedBraceChance 1`、`dummyDeathBraceChance 1`、`dummyStunBraceChance 1`、`dummyBraceStrength 1`、`dummyBraceMs 900`、`dummyBraceSpeed 1.1`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| combat | `armorWeightLight 0.92`、`armorWeightMedium 0.82`、`armorWeightHeavy 0.68`、`armorWeightSuperHeavy 0.55`、`armorWeightJuggernaut 0.42`、`aiBaseSpeed 4.4`、`aiSprintMult 1.22`、`aiWalkAccel 14`、`aiSprintAccel 7.5`、`aiDecel 18`、`aiStanceTransitionRate 6.5`、`aiAdsRaiseRate 7`、`aiAdsLowerRate 9`、`aiStateStartDelaySec 0.22`、`aiCoverRetreatRate 1`、`aiBodyHalfWidth 0.28`、`aiCoverMarginConservative 0.36`、`roleCptSpeedMult 0.94`、`roleCptFireCd 0.62`、`roleCptSuppressBias 5`、`roleSctSpeedMult 1.18`、`roleSctFireCd 0.54`、`roleRflSpeedMult 1.02`、`roleRflFireCd 0.58`、`roleRflReloadTime 1.6`、`roleRflSuppressBias -15`、`roleHvySpeedMult 0.8`、`roleHvyFireCd 0.26`、`roleHvyReloadTime 2.4`、`roleHvySuppressBias 38` |
| ui | `panelSide right` |

**SMG (DL)** — 中高射速、枪模晃动更强：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 7`、`crouchSpeed 3.4`、`adsSpeedMult 1`、`accel 95`、`friction 10.5`、`standHeight 1.68`、`crouchUpSpeed 14`、`strafeTiltMax 0.02` |
| aim | `hipSensitivity 0.0012`、`hipFov 90`、`adsFov 60`、`adsLerpSpeed 11`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 0.15`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 570`、`verticalKick 0.007`、`verticalRandom 0.002`、`horizontalRange 0.003`、`horizontalFixed 0`、`kickSnappiness 8`、`recoveryDelay 140`、`recoverySpeed 15`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 0.9`、`adsMult 1`、`curveStep 45`、`curveDecay 2200`、`vertCurve [{785.497559,1.05393}]`、`horizCurve [{518.507285,0.1641}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.06`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.055`、`kickYaw 0.03`、`kickRoll 0.045`、`viewmodelRecoilMult 1`、`randomPitch 0.004`、`randomYaw 0.004`、`randomRoll 0.003`、`kickTime 28`、`returnTime 150`、`kickTimePos 28`、`returnTimePos 150`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.1`、`swayAmount 0.0026`、`swayRotAmount 0.0032`、`bobAmp 0.012`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 0.65`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`mainShotLowShelfDb 5.5`、`tailVolume 1`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyVolume 1`、`boltFoleyDelayMs 24`、`hitVolume 1`、`headshotEnabled false`、`headshotVolume 1`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactMetalRing 0.65`、`impactConcreteVolume 1`、`impactConcreteVol1 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1`、`killConfirmVolume 0.9`、`stunSoundVolume 0.85`、`armorSoundVolume 0.85`、`armorBreakSoundVolume 0.85` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyMaxHp 100`、`dummyHeadOverkillThreshold 10`、`dummyHeadOverkillRange 75`、`dummyNeckHp 40`、`dummyTorsoHp 45`、`dummyPelvisHp 35`、`dummyArmHp 45`、`dummyHandHp 25`、`dummyLegHp 60`、`dummyFootHp 30`、`dummyArmTransfer 0.4`、`dummyLegTransfer 0.5`、`dummyArmTransferCap 25`、`dummyLegTransferCap 40`、`dummyBleedDps 3`、`dummyNeckBleedDps 65`、`dummyPartialRange 1`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyArmorDurability {"lv1":{"helmet":30,"upperBody":75,"lowerBody":65,"upperArm":55,"elbow":55,"lowerArm":55,"glove":55,"upperLeg":55,"knee":55,"lowerLeg":55,"boot":55},"lv2":{"helmet":50,"visor":50,"upperBody":125,"lowerBody":105,"upperArm":90,"elbow":90,"lowerArm":90,"glove":90,"upperLeg":90,"knee":90,"lowerLeg":90,"boot":90},"lv3":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv4":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv5":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280}}`、`dummyAngleFull 0`、`dummyAngleGrazing 80`、`dummyAngleMax 1`、`dummyAngleMin 0.25`、`dummyPenAngleFull 0`、`dummyPenAngleGrazing 80`、`dummyPenMax 1`、`dummyPenMin 0`、`dummyArmorDmgAngleFull 0`、`dummyArmorDmgMax 25`、`dummyArmorDmgMin 5`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadStam 1.5`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1StamRed 0.05`、`dummyArmor2StamRed 0.15`、`dummyArmor3StamRed 0.35`、`dummyArmor4StamRed 0.85`、`dummyArmor5StamRed 0.85`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPoolThreshold 1.45`、`dummyPoolDrainMs 300`、`dummyKnockdownSpeed 2.1`、`dummyRiseMs 1400`、`dummyPredictTime 0.32`、`dummyStepMargin 0.045`、`dummyStepLimit 6`、`dummyStableSpeed 0.12`、`dummyLiftLimit 0.78`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunReleaseMs 420`、`dummyStunPositionMs 0`、`dummyStunDampingMs 0`、`dummyStunGravityMs 0`、`dummyStunUprightMs 0`、`dummyDeathBoost 0.65`、`dummyDeathReleaseMs 600`、`dummyDeathPositionMs 0`、`dummyDeathDampingMs 0`、`dummyDeathGravityMs 0`、`dummyDeathUprightMs 0`、`dummyHeadKillBoost 1.1`、`dummyHeadReleaseMs 216`、`dummyHeadPositionMs 0`、`dummyHeadDampingMs 0`、`dummyHeadGravityMs 0`、`dummyHeadUprightMs 0`、`dummyBleedReleaseMs 1050`、`dummyBleedPositionMs 0`、`dummyBleedDampingMs 0`、`dummyBleedGravityMs 0`、`dummyBleedUprightMs 0`、`dummyBraceOnStun true`、`dummyBleedBraceChance 1`、`dummyDeathBraceChance 1`、`dummyStunBraceChance 1`、`dummyBraceStrength 1`、`dummyBraceMs 900`、`dummyBraceSpeed 1.1`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| combat | `armorWeightLight 0.92`、`armorWeightMedium 0.82`、`armorWeightHeavy 0.68`、`armorWeightSuperHeavy 0.55`、`armorWeightJuggernaut 0.42`、`aiBaseSpeed 4.4`、`aiSprintMult 1.22`、`aiWalkAccel 14`、`aiSprintAccel 7.5`、`aiDecel 18`、`aiStanceTransitionRate 6.5`、`aiAdsRaiseRate 7`、`aiAdsLowerRate 9`、`aiStateStartDelaySec 0.22`、`aiCoverRetreatRate 1`、`aiBodyHalfWidth 0.28`、`aiCoverMarginConservative 0.36`、`roleCptSpeedMult 0.94`、`roleCptFireCd 0.62`、`roleCptSuppressBias 5`、`roleSctSpeedMult 1.18`、`roleSctFireCd 0.54`、`roleRflSpeedMult 1.02`、`roleRflFireCd 0.58`、`roleRflReloadTime 1.6`、`roleRflSuppressBias -15`、`roleHvySpeedMult 0.8`、`roleHvyFireCd 0.26`、`roleHvyReloadTime 2.4`、`roleHvySuppressBias 38` |
| ui | `panelSide right` |

**SG (DL)** — 低射速、重单发后坐、强枪模冲击的霰弹枪：

| 模块 | 覆盖值 |
| :--- | :--- |
| move | `walkSpeed 6`、`crouchSpeed 2.4`、`accel 60`、`standHeight 2.2`、`crouchUpSpeed 14`、`strafeTiltMax 0.024` |
| aim | `hipSensitivity 0.0012`、`hipFov 90`、`adsFov 75`、`adsLerpSpeed 30`、`adsFastSpeedMult 2`、`adsSlowSpeedMult 0.8`、`adsMode hold`、`holoFollowsBullet false`、`centerOffsetPitchRatio 1`、`centerOffsetRollRatio 1`、`centerOffsetReturnTime 160`、`hipBulletFollow 1`、`spreadHorizontal 0`、`spreadVertical 0`、`spreadAdsMult 0.25`、`spreadApproachA 1`、`spreadApproachB 0`、`spreadApproachC 1`、`holoRingSize 1.4`、`holoRingThickness 14`、`holoDotSize 1.5`、`holoCrossMode center`、`holoCrossLength 56`、`useModelReticle true`、`showImpactPoint true`、`showCenterCross true` |
| recoil | `rpm 95.4`、`verticalKick 0.06`、`verticalRandom 0.01`、`horizontalRange 0.04`、`horizontalFixed 0`、`kickSnappiness 52`、`recoveryDelay 320`、`recoverySpeed 4`、`recoveryFastRatio 0.7`、`recoveryFastSpeed 24`、`recoverySlowSpeed 3.5`、`slowStartMode fastEnd`、`slowStartTimer 120`、`slowDelay 100`、`crouchMult 1`、`adsMult 1`、`curveStep 100`、`curveDecay 1200`、`vertCurve [{0,2.2},{100,1.6},{300,1.2},{600,1},{1000,0.8}]`、`horizCurve [{0,0.4},{150,-0.3},{350,0.5},{600,0.2},{1000,0.1}]` |
| viewmodel | `accumulateRecoil false`、`viewmodelPosX 0`、`viewmodelPosY 0`、`viewmodelPosZ 0`、`viewmodelAdsPosZ 0`、`handScale 1`、`armScale 1`、`leftArmOriginX -0.34`、`leftArmOriginY -0.22`、`leftArmOriginZ 0.14`、`leftHandOffsetX 0`、`leftHandOffsetY 0`、`leftHandOffsetZ 0`、`rightArmOriginX 0.16`、`rightArmOriginY -0.22`、`kickZ 0.055`、`viewmodelKickXMult 1`、`viewmodelKickYMult 1`、`viewmodelKickZMult 1`、`randomKickX 0`、`randomKickY 0`、`randomKickZ 0`、`kickPitch 0.16`、`kickYaw 0.06`、`kickRoll 0.1`、`viewmodelRecoilMult 1`、`randomPitch 0.001`、`randomYaw 0.001`、`randomRoll 0.001`、`kickTime 30`、`returnTime 260`、`kickTimePos 30`、`returnTimePos 260`、`envelopeRetargetRatio 0.5`、`envelopeApproachPos false`、`envelopeApproachRot false`、`envelopeApproachFuncPos 倒数逼近`、`envelopeApproachFuncRot 倒数逼近`、`envelopeApproachPosF2A 1`、`envelopeApproachPosF2B 0`、`envelopeApproachPosF2C 1`、`envelopeApproachRotF1A 1`、`envelopeApproachRotF1B 0`、`envelopeApproachRotF1C 1`、`envelopeApproachRotF2A 1`、`envelopeApproachRotF2B 0`、`envelopeApproachRotF2C 1`、`recenterDelay 300`、`twoStageRecovery true`、`twoStageRecoveryPos true`、`twoStageRecoveryRot true`、`vmPosTailMode fastEnd`、`vmPosTailTimer 120`、`vmPosTailRatio 0.7`、`vmPosTailSpeed 0.5`、`vmRotTailMode fastEnd`、`vmRotTailTimer 120`、`vmRotTailRatio 0.7`、`vmRotTailSpeed 1`、`adsKickScale 0.05`、`swayAmount 0.003`、`swayRotAmount 0.0004`、`bobAmp 0.023`、`bobLength 1`、`pivotPitchY 0`、`pivotPitchZ 0`、`pivotYawY 0`、`pivotYawZ 0`、`pivotRollY 0`、`pivotRollZ 0`、`sightHeight 0.07`、`sightOffsetZ 0`、`viewmodelFov 90`、`fovPunch 1.7`、`barrelHeatColorLow #3d0600`、`barrelHeatColorMid #c81e04`、`barrelHeatColorHigh #ff7b1c`、`barrelHeatIntensity 1`、`barrelHeatPerShot 0.045`、`barrelHeatCoolRate 1`、`barrelHeatCenter 0.48`、`barrelHeatGrad 0.75`、`brakeHeatColorLow #4a0800`、`brakeHeatColorMid #e02805`、`brakeHeatColorHigh #ff9a2e`、`brakeHeatPerShot 0.06`、`brakeHeatCoolRate 1.25`、`brakeHeatCenter 0.5`、`brakeHeatGrad 0` |
| audio | `soundPack sonniss_hk416`、`mainShotVolume 1`、`mainShotLowShelfDb 5.5`、`tailVolume 1`、`subPunchVolume 1`、`subPunchDelayMs 0`、`boltFoleyVolume 1`、`boltFoleyDelayMs 24`、`hitVolume 1`、`headshotEnabled false`、`headshotVolume 1`、`surfaceImpactVolume 0.85`、`impactMetalVolume 1`、`impactMetalRing 0.65`、`impactConcreteVolume 1`、`impactConcreteVol1 1`、`impactConcreteVol2 1`、`impactConcreteVol3 1`、`ricochetVolume 1`、`killConfirmVolume 0.9`、`stunSoundVolume 0.85`、`armorSoundVolume 0.85`、`armorBreakSoundVolume 0.85` |
| impact | `particleScale 1`、`particleDirLerp 0.45`、`tracerEveryN 1`、`tracerSpeed 200`、`tracerLength 7`、`tracerWidth 0.028`、`tracerDistScale 1.2`、`tracerOpacity 0.95`、`tracerColor #ff4040`、`tracerBrightness 1`、`tracerHaloMult 2.8`、`tracerFadeMs 35`、`bloomStrength 0.45`、`bloomRadius 0.55`、`bloomThreshold 0.95`、`trailInstant true`、`trailSpeed 600`、`trailWidth 0.014`、`trailOpacity 0.35`、`trailFadeMs 220`、`bulletSpeed 800`、`bulletLength 8`、`bulletWidth 0.016`、`bulletDistScale 1`、`bulletOpacity 0.85`、`bulletBrightness 1.5`、`bulletFadeMs 45`、`targetBodyWidth 1`、`targetBodyHeight 1`、`targetHeadSize 1`、`movingTargetSlowMult 0.25`、`movingTargetSlowMs 650`、`decalGlowFloor true`、`decalGlowWall true`、`decalGlowDurationMs 450`、`decalGlowIntensity 1.6`、`decalGlowColorStart #fff0a8`、`decalGlowColorEnd #ff3800`、`decalWallSize 0.16`、`decalTargetScorch 1`、`decalTargetScorchRadius 1`、`decalHeadSize 0.1`、`targetInfiniteHp false` |
| dummy | `dummyMaxHp 100`、`dummyHeadOverkillThreshold 10`、`dummyHeadOverkillRange 75`、`dummyNeckHp 40`、`dummyTorsoHp 45`、`dummyPelvisHp 35`、`dummyArmHp 45`、`dummyHandHp 25`、`dummyLegHp 60`、`dummyFootHp 30`、`dummyArmTransfer 0.4`、`dummyLegTransfer 0.5`、`dummyArmTransferCap 25`、`dummyLegTransferCap 40`、`dummyBleedDps 3`、`dummyNeckBleedDps 65`、`dummyPartialRange 1`、`dummyBaseDamage 30`、`dummyBaseStaminaDamage 28`、`dummyArmorDurability {"lv1":{"helmet":30,"upperBody":75,"lowerBody":65,"upperArm":55,"elbow":55,"lowerArm":55,"glove":55,"upperLeg":55,"knee":55,"lowerLeg":55,"boot":55},"lv2":{"helmet":50,"visor":50,"upperBody":125,"lowerBody":105,"upperArm":90,"elbow":90,"lowerArm":90,"glove":90,"upperLeg":90,"knee":90,"lowerLeg":90,"boot":90},"lv3":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv4":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280,"boot":280},"lv5":{"helmet":160,"visor":160,"mask":160,"neck":160,"upperBody":400,"lowerBody":340,"upperArm":280,"elbow":280,"lowerArm":280,"glove":280,"upperLeg":280,"knee":280,"lowerLeg":280}}`、`dummyAngleFull 0`、`dummyAngleGrazing 80`、`dummyAngleMax 1`、`dummyAngleMin 0.25`、`dummyPenAngleFull 0`、`dummyPenAngleGrazing 80`、`dummyPenMax 1`、`dummyPenMin 0`、`dummyArmorDmgAngleFull 0`、`dummyArmorDmgMax 25`、`dummyArmorDmgMin 5`、`dummyImpulseScale 1`、`dummyWholeBodyKnockbackMult 0.35`、`dummyImpHead 1.35`、`dummyImpUpperBody 1`、`dummyImpLowerBody 0.9`、`dummyImpUpperLimb 0.75`、`dummyImpLowerLimb 1.15`、`dummyMultHeadStam 1.5`、`dummyMultNeckStam 1.35`、`dummyMultUpperBodyStam 0.65`、`dummyMultLowerBodyStam 0.85`、`dummyMultUpperLimbStam 0.85`、`dummyMultLowerLimbStam 1.8`、`dummyArmor1StamRed 0.05`、`dummyArmor2StamRed 0.15`、`dummyArmor3StamRed 0.35`、`dummyArmor4StamRed 0.85`、`dummyArmor5StamRed 0.85`、`dummyPidKi 12`、`dummyPidKd 24`、`dummyPoolThreshold 1.45`、`dummyPoolDrainMs 300`、`dummyKnockdownSpeed 2.1`、`dummyRiseMs 1400`、`dummyPredictTime 0.32`、`dummyStepMargin 0.045`、`dummyStepLimit 6`、`dummyStableSpeed 0.12`、`dummyLiftLimit 0.78`、`dummyPelvisSpring 320`、`dummyPelvisDamp 36`、`dummyStunReleaseMs 420`、`dummyStunPositionMs 0`、`dummyStunDampingMs 0`、`dummyStunGravityMs 0`、`dummyStunUprightMs 0`、`dummyDeathBoost 0.65`、`dummyDeathReleaseMs 600`、`dummyDeathPositionMs 0`、`dummyDeathDampingMs 0`、`dummyDeathGravityMs 0`、`dummyDeathUprightMs 0`、`dummyHeadKillBoost 1.1`、`dummyHeadReleaseMs 216`、`dummyHeadPositionMs 0`、`dummyHeadDampingMs 0`、`dummyHeadGravityMs 0`、`dummyHeadUprightMs 0`、`dummyBleedReleaseMs 1050`、`dummyBleedPositionMs 0`、`dummyBleedDampingMs 0`、`dummyBleedGravityMs 0`、`dummyBleedUprightMs 0`、`dummyBraceOnStun true`、`dummyBleedBraceChance 1`、`dummyDeathBraceChance 1`、`dummyStunBraceChance 1`、`dummyBraceStrength 1`、`dummyBraceMs 900`、`dummyBraceSpeed 1.1`、`dummyStunExtMs 600`、`dummyStaminaRegenDelayMs 1800`、`dummyStaminaRegenRate 65` |
| combat | `armorWeightLight 0.92`、`armorWeightMedium 0.82`、`armorWeightHeavy 0.68`、`armorWeightSuperHeavy 0.55`、`armorWeightJuggernaut 0.42`、`aiBaseSpeed 4.4`、`aiSprintMult 1.22`、`aiWalkAccel 14`、`aiSprintAccel 7.5`、`aiDecel 18`、`aiStanceTransitionRate 6.5`、`aiAdsRaiseRate 7`、`aiAdsLowerRate 9`、`aiStateStartDelaySec 0.22`、`aiCoverRetreatRate 1`、`aiBodyHalfWidth 0.28`、`aiCoverMarginConservative 0.36`、`roleCptSpeedMult 0.94`、`roleCptFireCd 0.62`、`roleCptSuppressBias 5`、`roleSctSpeedMult 1.18`、`roleSctFireCd 0.54`、`roleRflSpeedMult 1.02`、`roleRflFireCd 0.58`、`roleRflReloadTime 1.6`、`roleRflSuppressBias -15`、`roleHvySpeedMult 0.8`、`roleHvyFireCd 0.26`、`roleHvyReloadTime 2.4`、`roleHvySuppressBias 38` |
| ui | `panelSide right` |

- 位移与旋转计时拆分后，各预设的 `kickTimePos` / `returnTimePos` 以 2.3 表列出的覆盖值为准；未列出的字段继承 AR (JE)。
- 切换预设会保留每个预设各自的调参（内存 + 本地存储）；`Reset Preset` 只重置当前预设。
- 线上不持久化，切换仅对当前会话有效。

