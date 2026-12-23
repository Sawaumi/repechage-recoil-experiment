import * as THREE from 'three';
import { CONFIG } from './config.js';
import { envelopeApproachY, APPROACH_FUNCS } from './curves.js';

export function initAim({
  viewModel, world, trails, decals, impacts, audio, ragdoll, feedback, steel,
  aimState, centerOffsetSpringX, centerOffsetSpringY, punchFov
}) {
  /* =====================================================================
     10. Hitscan / 命中反馈
     ===================================================================== */
  // ==== SECTION: 瞄准射线 / 散布 / Hitscan / 全息跟随 ====
  const missEnd = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  raycaster.far = 120;
  const centerOffsetNDC = new THREE.Vector2(0, 0); // 屏幕中心 + viewmodel 驱动偏移
  const rayTarget = new THREE.Vector2(0, 0);   // 实际射线 NDC（开镜跟随机瞄）
  const hipNDC = new THREE.Vector2(0, 0);
  const muzzleNDC = new THREE.Vector2(0, 0);
  const holoBaseWorld = new THREE.Vector3();
  const aimProj = new THREE.Vector3();
  const muzzleDirWorld = new THREE.Vector3();
  const muzzlePointWorld = new THREE.Vector3();
  const cameraWorldPos = new THREE.Vector3();
  const hipRayOrigin = new THREE.Vector3();
  const hipRayDir = new THREE.Vector3();
  const gunRayOrigin = new THREE.Vector3();
  const gunRayDir = new THREE.Vector3();
  const screenRayOrigin = new THREE.Vector3();
  const screenRayDir = new THREE.Vector3();
  const adsRayOrigin = new THREE.Vector3();
  const adsRayDir = new THREE.Vector3();

  // 全息红点的基准投影（始终使用未位移的基准点，避免“准星跟随弹着点”时产生反馈）
  // 准星由 viewmodelCamera 渲染，因此用它的投影计算屏幕位置。
  function holoBaseNDC() {
    holoBaseWorld.copy(viewModel.HOLO_DOT_BASE).applyMatrix4(viewModel.gun.matrixWorld);
    return aimProj.copy(holoBaseWorld).project(world.viewmodelCamera);
  }

  // 弹道用的全息点投影：弹道在世界相机空间计算，和枪口方向共用同一个相机。
  function holoBaseWorldNDC() {
    holoBaseWorld.copy(viewModel.HOLO_DOT_BASE).applyMatrix4(viewModel.gun.matrixWorld);
    return aimProj.copy(holoBaseWorld).project(world.camera);
  }

  // 枪管方向的屏幕 NDC：取枪管 -Z 方向，投影到世界相机。
  // 只取方向、不取枪口原点，避免近距离把弹道整体推到枪口位置。
  function muzzleDirectionNDC() {
    world.camera.getWorldPosition(cameraWorldPos);
    muzzleDirWorld.set(0, 0, -1).transformDirection(viewModel.gun.matrixWorld);
    muzzlePointWorld.copy(cameraWorldPos).addScaledVector(muzzleDirWorld, 10);
    muzzlePointWorld.project(world.camera);
    return muzzleNDC.set(muzzlePointWorld.x, muzzlePointWorld.y);
  }

  function computeAimNDC() {
    // 腰射基准 = 枪管方向，开镜基准 = 屏幕中心；两者随 aimState.adsT 过渡。
    // 弹道再按 hipBulletFollow → holoBulletFollow 的权重追全息点。
    const followWeight = THREE.MathUtils.lerp(
      CONFIG.aim.hipBulletFollow,
      CONFIG.aim.holoBulletFollow,
      aimState.adsT
    );
    const base = muzzleDirectionNDC();
    const baseX = THREE.MathUtils.lerp(base.x, 0, aimState.adsT);
    const baseY = THREE.MathUtils.lerp(base.y, 0, aimState.adsT);
    rayTarget.set(baseX, baseY);
    if (viewModel.holoDot && followWeight > 0.01) {
      const ndc = holoBaseWorldNDC();
      rayTarget.set(
        THREE.MathUtils.lerp(baseX, ndc.x, followWeight),
        THREE.MathUtils.lerp(baseY, ndc.y, followWeight)
      );
    }
    return rayTarget;
  }

  function computeHipAimNDC() {
    // 腰射：hipBulletFollow = 0 → 枪管方向；= 1 → 全息点方向。
    const followWeight = CONFIG.aim.hipBulletFollow;
    const base = muzzleDirectionNDC();
    hipNDC.copy(base);
    if (viewModel.holoDot && followWeight > 0.01) {
      const ndc = holoBaseWorldNDC();
      hipNDC.set(
        THREE.MathUtils.lerp(base.x, ndc.x, followWeight),
        THREE.MathUtils.lerp(base.y, ndc.y, followWeight)
      );
    }
    return hipNDC;
  }

  // 统一设置弹道射线：
  // - 腰射基准为枪管方向，再按 hipBulletFollow 追全息点；开镜基准为屏幕中心。
  // - holoFollowsBullet：开镜弹着点在「枪身枪管」与「屏幕中心」之间按
  //   impactFollowScreen 混合，再随 aimState.adsT 与腰射射线平滑过渡。
  function updateAimRay() {
    // 一次性更新玩家 → 世界相机 / 枪模相机 / 枪模的完整层级
    world.yawObject.updateMatrixWorld(true);

    if (!CONFIG.aim.holoFollowsBullet) {
      raycaster.setFromCamera(computeAimNDC(), world.camera);
      return;
    }

    // 腰射射线
    raycaster.setFromCamera(computeHipAimNDC(), world.camera);
    if (aimState.adsT <= 0.001) return;
    hipRayOrigin.copy(raycaster.ray.origin);
    hipRayDir.copy(raycaster.ray.direction);

    // 枪身枪管射线：枪口 + 枪管朝向
    gunRayOrigin.copy(viewModel.MUZZLE_LOCAL).applyMatrix4(viewModel.gun.matrixWorld);
    gunRayDir.set(0, 0, -1).transformDirection(viewModel.gun.matrixWorld);

    // 屏幕中心 + 中心点偏移射线（仅准星跟随弹着点模式使用）
    centerOffsetNDC.set(centerOffsetSpringX.value, centerOffsetSpringY.value);
    raycaster.setFromCamera(centerOffsetNDC, world.camera);
    screenRayOrigin.copy(raycaster.ray.origin);
    screenRayDir.copy(raycaster.ray.direction);

    // 开镜弹着点：0 = 枪身枪管，1 = 屏幕中心
    const impactWeight = THREE.MathUtils.clamp(CONFIG.aim.impactFollowScreen, 0, 1);
    adsRayOrigin.lerpVectors(gunRayOrigin, screenRayOrigin, impactWeight);
    adsRayDir.copy(gunRayDir).lerp(screenRayDir, impactWeight).normalize();

    // 最终射线：腰射 ↔ 开镜弹着点
    raycaster.ray.origin.lerpVectors(hipRayOrigin, adsRayOrigin, aimState.adsT);
    raycaster.ray.direction.copy(hipRayDir).lerp(adsRayDir, aimState.adsT).normalize();
  }

  // 椭圆锥内截断正态散布：以预测落点为锥心，屏幕水平 / 垂直为椭圆轴。
  // 参数是椭圆锥半角（度），每轴 σ = 半角 / 2；超出 ±2σ 椭圆边界的样本拒绝重采样。
  // 仅真实开火使用；预测点、全息准星与 HUD 仍使用未散布的中心射线。
  let spreadGaussSpare = null;
  function gaussianSample() {
    if (spreadGaussSpare !== null) {
      const v = spreadGaussSpare;
      spreadGaussSpare = null;
      return v;
    }
    const u1 = Math.max(1e-12, Math.random());
    const u2 = Math.random();
    const mag = Math.sqrt(-2 * Math.log(u1));
    const ang = 2 * Math.PI * u2;
    spreadGaussSpare = mag * Math.sin(ang);
    return mag * Math.cos(ang);
  }

  const spreadRight = new THREE.Vector3();
  const spreadUp = new THREE.Vector3();
  const spreadDir = new THREE.Vector3();

  // 腰射散布倍率：以逼近 x 为自变量，固定使用指数逼近函数 y = c + b - c·e^(-x/a)
  function spreadApproachMultiplier(x) {
    return envelopeApproachY(
      CONFIG.aim.spreadApproachA ?? 1,
      CONFIG.aim.spreadApproachB ?? 0,
      CONFIG.aim.spreadApproachC ?? 1,
      Math.max(0, x),
      APPROACH_FUNCS[1]
    );
  }

  function applySpreadToRay() {
    const baseH = THREE.MathUtils.clamp(CONFIG.aim.spreadHorizontal || 0, 0, 10);
    const baseV = THREE.MathUtils.clamp(CONFIG.aim.spreadVertical || 0, 0, 10);
    if (baseH <= 0 && baseV <= 0) return;

    // 腰射倍率跟随逼近 x；开镜为固定倍率；开关镜过程中按 aimState.adsT 线性插值。
    const hipMult = spreadApproachMultiplier(aimState.approachX);
    const adsMult = Math.max(0, CONFIG.aim.spreadAdsMult || 0);
    const mult = THREE.MathUtils.lerp(hipMult, adsMult, aimState.adsT);
    const halfH = THREE.MathUtils.clamp(baseH * mult, 0, 10);
    const halfV = THREE.MathUtils.clamp(baseV * mult, 0, 10);
    if (halfH <= 0 && halfV <= 0) return;

    let offsetH = 0;
    let offsetV = 0;
    let accepted = false;
    for (let i = 0; i < 32; i++) {
      offsetH = halfH > 0 ? gaussianSample() * halfH * 0.5 : 0;
      offsetV = halfV > 0 ? gaussianSample() * halfV * 0.5 : 0;
      const nx = halfH > 0 ? offsetH / halfH : 0;
      const ny = halfV > 0 ? offsetV / halfV : 0;
      if (nx * nx + ny * ny <= 1) {
        accepted = true;
        break;
      }
    }
    if (!accepted) return;

    spreadRight.setFromMatrixColumn(world.camera.matrixWorld, 0).normalize();
    spreadUp.setFromMatrixColumn(world.camera.matrixWorld, 1).normalize();
    spreadDir.copy(raycaster.ray.direction)
      .addScaledVector(spreadRight, Math.tan(THREE.MathUtils.degToRad(offsetH)))
      .addScaledVector(spreadUp, Math.tan(THREE.MathUtils.degToRad(offsetV)))
      .normalize();
    raycaster.ray.direction.copy(spreadDir);
  }

  const ricochetRaycaster = new THREE.Raycaster();
  const _ricDir = new THREE.Vector3();
  const _ricOrigin = new THREE.Vector3();
  const _ricEnd = new THREE.Vector3();

  function dispatchDummyVisuals(hitRes, rayDir) {
    if (!hitRes) return;
    // 1. 表面弹痕与非凯夫拉护甲金属局部余热（甲片本体贴花已在 resolvePlates 中按击穿/未击穿完成投影）
    for (const ev of hitRes.plateEvents || []) {
      if (ev.materialGroup && ev.materialGroup !== 'MAT_KEVLAR') {
        const baseSize = THREE.MathUtils.clamp(
          ev.plate.id === 'head' ? (CONFIG.impact.decalHeadSize ?? 0.10) : (CONFIG.impact.decalTargetSize ?? 0.11),
          0.04, 0.4
        );
        decals.spawnMetalHeat(ev.plate, ev.hitObj, ev.point, ev.normal, baseSize, true);
      }
    }
    const fe = hitRes.fleshEvent;
    if (fe) {
      if (fe.hitObj) decals.spawnFleshDecal(fe.point, fe.normal, fe.hitObj);
      const splatIntensity = (fe.isHeadShatter || fe.isLimbBreak) ? 1.85 : (fe.isHead ? 1.3 : 1.0);
      decals.spawnBloodSplatter(fe.point, rayDir, splatIntensity);
    }

    // 2. 瞬时命中与破甲/破坏特效（独立于 Decal 系统）
    for (const ev of hitRes.plateEvents || []) {
      impacts.spawnArmorImpactVfx(ev.point, ev.normal, rayDir, ev.materialGroup, ev.hitState, ev.plate.id === 'head');
      if (ev.broken) impacts.spawnArmorBreakVfx(ev.point, ev.normal, rayDir, ev.materialGroup);
    }
    if (fe) {
      impacts.spawnBloodVfx(fe.point, fe.normal, rayDir, fe);
    }
  }

  function hitscan() {
    updateAimRay();
    applySpreadToRay();
    const hits = raycaster.intersectObjects(world.collidables, false);
    if (!hits.length) {
      missEnd.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 90);
      const missTracer = trails.spawnTracer(raycaster.ray.origin, raycaster.ray.direction, missEnd, aimState.adsT);
      if (!missTracer) trails.spawnBullet(raycaster.ray.origin, raycaster.ray.direction, missEnd, aimState.adsT);
      trails.spawnBulletTrail(raycaster.ray.origin, raycaster.ray.direction, missEnd);
      return;
    }

    const hit = hits[0];
    const normal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      : new THREE.Vector3(0, 1, 0);
    if (normal.dot(raycaster.ray.direction) > 0) normal.negate();

    const tracerInfo = trails.spawnTracer(raycaster.ray.origin, raycaster.ray.direction, hit.point, aimState.adsT);
    const bulletInfo = !tracerInfo ? trails.spawnBullet(raycaster.ray.origin, raycaster.ray.direction, hit.point, aimState.adsT) : null;
    const trailInfo = trails.spawnBulletTrail(raycaster.ray.origin, raycaster.ray.direction, hit.point);

    const ud = hit.object.userData;
    const surface = (ud && ud.surface) || 'wall';

    // 计算入射角（与表面法线的夹角）：大角度入射触发对称跳弹
    const cosInc = THREE.MathUtils.clamp(-raycaster.ray.direction.dot(normal), 0, 1);
    const incidentDeg = THREE.MathUtils.radToDeg(Math.acos(cosInc));
    const minRicAngle = THREE.MathUtils.clamp(CONFIG.impact.ricochetMinAngle ?? 60, 30, 85);
    const isRicochet = !!CONFIG.impact.ricochetEnabled && incidentDeg >= minRicAngle;

    // 非假人目标立即走环境/钢靶弹孔与粒子；假人需先结算护甲与素体伤害，再分派双系统
    if (!ud?.isDummy) {
      decals.spawnHole(hit.point, normal, hit.object, hit.face);
      impacts.spawnImpactVfx(hit.point, normal, raycaster.ray.direction, surface);
    }

    const audioKind = audio.resolveImpactAudioKind(ud, surface);
    audio.playSurfaceImpactSound(surface, hit.point, hit.distance, { audioKind, isRicochet });
    if (isRicochet) {
      audio.playRicochetSound(hit.point, hit.distance, {
        isMetal: audioKind === 'steel' || audioKind === 'armorHelmet'
      });
    }

    if (ud && ud.isTarget) {
      const isHead = !!ud.isHead;
      let hitRes;
      if (ud.isDummy) {
        hitRes = ragdoll.applyDummyHit(ud.dummyEntry, ud.blockId, ud.cannonBody, hit.point, raycaster.ray.direction, ud.partRef, false, hits, isRicochet);
        dispatchDummyVisuals(hitRes, raycaster.ray.direction);
      } else {
        if (ud.movingTarget) steel.triggerMovingTargetSlow(ud.movingTarget);
        hitRes = steel.onTargetHit(ud.targetEntry, isHead, hit.point, raycaster.ray.direction);
      }
      if (!hitRes.ignoreFeedback) {
        feedback.showHitmarker(hitRes);
        if (ud.isDummy) audio.playHitSound(hitRes, hit.point, hit.distance);
        if (hitRes.isKill) {
          feedback.triggerKillPulse(punchFov);
          const tag = isHead ? 'HEADSHOT KILL' : 'ELIMINATED';
          feedback.showKillBanner(`<span class="kb-tag">${tag}</span> · ${hitRes.ttkMs}ms · ${hitRes.hits} HITS`, false);
        } else if (hitRes.isArmorBreak) {
          feedback.showKillBanner(`<span class="kb-tag">ARMOR BREAK</span>`, true);
        } else if (hitRes.justStunned) {
          feedback.showKillBanner(`<span class="kb-tag">STUNNED</span>`, false, true);
        } else if (hitRes.hitBanner && (CONFIG.ui?.dummyHudStyle || 'minimal') === 'minimal') {
          feedback.showKillBanner(hitRes.hitBanner.html, false, false, hitRes.hitBanner.bars);
        }
      }
    }

    if (isRicochet) {
      _ricDir.copy(raycaster.ray.direction).reflect(normal).normalize();
      _ricOrigin.copy(hit.point).addScaledVector(normal, 0.02);
      ricochetRaycaster.set(_ricOrigin, _ricDir);
      const ricHits = ricochetRaycaster.intersectObjects(world.collidables, false);

      if (ricHits.length) {
        const ricHit = ricHits[0];
        _ricEnd.copy(ricHit.point);
        trails.spawnBulletTrailSegment(hit.point, _ricEnd, trailInfo ? trailInfo.arrivalSec : 0);
        if (tracerInfo) {
          trails.spawnRicochetTracer(hit.point, _ricEnd, tracerInfo, raycaster.ray.origin);
        } else if (bulletInfo) {
          trails.spawnRicochetBullet(hit.point, _ricEnd, bulletInfo, raycaster.ray.origin);
        }

        const ricNormal = ricHit.face
          ? ricHit.face.normal.clone().transformDirection(ricHit.object.matrixWorld)
          : new THREE.Vector3(0, 1, 0);
        if (ricNormal.dot(_ricDir) > 0) ricNormal.negate();

        const ricUd = ricHit.object.userData;
        const ricSurface = (ricUd && ricUd.surface) || 'wall';
        if (!ricUd?.isDummy) {
          decals.spawnHole(ricHit.point, ricNormal, ricHit.object, ricHit.face);
          impacts.spawnImpactVfx(ricHit.point, ricNormal, _ricDir, ricSurface);
        }
        const ricAudioKind = audio.resolveImpactAudioKind(ricUd, ricSurface);
        audio.playSurfaceImpactSound(ricSurface, ricHit.point, hit.distance + ricHit.distance, {
          audioKind: ricAudioKind
        });

        if (ricUd && ricUd.isTarget) {
          const isHead = !!ricUd.isHead;
          let ricRes;
          if (ricUd.isDummy) {
            ricRes = ragdoll.applyDummyHit(ricUd.dummyEntry, ricUd.blockId, ricUd.cannonBody, ricHit.point, _ricDir, ricUd.partRef, true, ricHits);
            dispatchDummyVisuals(ricRes, _ricDir);
          } else {
            if (ricUd.movingTarget) steel.triggerMovingTargetSlow(ricUd.movingTarget);
            ricRes = steel.onTargetHit(ricUd.targetEntry, isHead, ricHit.point, _ricDir, steel.ricochetDamageScale);
          }
          if (!ricRes.ignoreFeedback) {
            feedback.showHitmarker(ricRes);
            if (ricUd.isDummy) audio.playHitSound(ricRes, ricHit.point, ricHit.point.distanceTo(raycaster.ray.origin));
            if (ricRes.isKill) {
              feedback.triggerKillPulse(punchFov);
              const tag = isHead ? 'RICOCHET HEADSHOT' : 'RICOCHET KILL';
              feedback.showKillBanner(`<span class="kb-tag">${tag}</span> · ${ricRes.ttkMs}ms · ${ricRes.hits} HITS`, false);
            } else if (ricRes.isArmorBreak) {
              feedback.showKillBanner(`<span class="kb-tag">ARMOR BREAK</span>`, true);
            } else if (ricRes.justStunned) {
              feedback.showKillBanner(`<span class="kb-tag">STUNNED</span>`, false, true);
            } else if (ricRes.hitBanner && (CONFIG.ui?.dummyHudStyle || 'minimal') === 'minimal') {
              feedback.showKillBanner(ricRes.hitBanner.html, false, false, ricRes.hitBanner.bars);
            }
          }
        } else if (!ud?.isTarget && (CONFIG.ui?.dummyHudStyle || 'minimal') === 'minimal') {
          feedback.showKillBanner(`<span class="hd-ricochet">跳弹</span>`, false, false, []);
        }
      } else {
        if (!ud?.isTarget && (CONFIG.ui?.dummyHudStyle || 'minimal') === 'minimal') {
          feedback.showKillBanner(`<span class="hd-ricochet">跳弹</span>`, false, false, []);
        }
        _ricEnd.copy(_ricOrigin).addScaledVector(_ricDir, 90);
        trails.spawnBulletTrailSegment(hit.point, _ricEnd, trailInfo ? trailInfo.arrivalSec : 0);
        if (tracerInfo) {
          trails.spawnRicochetTracer(hit.point, _ricEnd, tracerInfo, raycaster.ray.origin);
        } else if (bulletInfo) {
          trails.spawnRicochetBullet(hit.point, _ricEnd, bulletInfo, raycaster.ray.origin);
        }
      }
    }
  }

  // 实际预测命中点：与开火完全相同的射线，每帧投影到 HUD
  function updateImpactMarker() {
    if (!CONFIG.aim.showImpactPoint) {
      feedback.impactEl.style.opacity = '0';
      return;
    }
    updateAimRay();
    const hits = raycaster.intersectObjects(world.collidables, false);
    if (!hits.length) {
      feedback.impactEl.style.opacity = '0';
      return;
    }
    const p = hits[0].point.clone().project(world.camera);
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    feedback.impactEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    feedback.impactEl.style.opacity = '1';
  }

  /* ---- 全息准星跟随弹着点（仅开镜） ---- */
  const holoRaycaster = new THREE.Raycaster();
  const holoBaseNDCVec = new THREE.Vector2();
  const holoImpactNDC = new THREE.Vector2();
  const holoReticleNDC = new THREE.Vector2();
  const holoTargetVec = new THREE.Vector3();
  const holoRayOriginLocal = new THREE.Vector3();
  const holoRayDirLocal = new THREE.Vector3();
  const holoGunInverse = new THREE.Matrix4();
  const holoDotDisplaced = new THREE.Vector3();
  const holoRingDisplaced = new THREE.Vector3();

  // 求 gun 局部 z = zPlane 平面上、投影到指定 NDC 的点
  function ndcToGunLocalAtZ(ndc, zPlane, out) {
    holoRaycaster.setFromCamera(ndc, world.viewmodelCamera);
    holoGunInverse.copy(viewModel.gun.matrixWorld).invert();
    holoRayOriginLocal.copy(holoRaycaster.ray.origin).applyMatrix4(holoGunInverse);
    holoRayDirLocal.copy(holoRaycaster.ray.direction).transformDirection(holoGunInverse);

    const denom = holoRayDirLocal.z;
    if (Math.abs(denom) <= 1e-6) return false;
    const t = (zPlane - holoRayOriginLocal.z) / denom;
    if (t <= 0) return false;
    out.copy(holoRayOriginLocal).addScaledVector(holoRayDirLocal, t);
    return true;
  }

  function updateHoloReticle() {
    if (!viewModel.holoDot || !viewModel.holoRing) return;
    const ringZ = -CONFIG.aim.holoRingDist;

    if (!CONFIG.aim.holoFollowsBullet || aimState.adsT <= 0.001) {
      viewModel.holoDot.position.copy(viewModel.HOLO_DOT_BASE);
      viewModel.holoRing.position.set(0, viewModel.sightYTotal(), ringZ);
      return;
    }

    // 用当前帧的完整层级更新，保证准星落点与画面一致
    world.yawObject.updateMatrixWorld(true);

    // 基准准星 NDC（红点/外圈的静止位置）
    const baseNdc = holoBaseNDC();
    holoBaseNDCVec.set(baseNdc.x, baseNdc.y);

    // 用与开火完全相同的射线求真实弹着点；弹着点随目标距离产生视差，
    // 必须投影真实命中点，不能用枪口射线的远端近似。
    updateAimRay();
    const hits = raycaster.intersectObjects(world.collidables, false);
    if (hits.length) {
      holoTargetVec.copy(hits[0].point);
    } else {
      holoTargetVec.copy(raycaster.ray.origin)
        .addScaledVector(raycaster.ray.direction, raycaster.far);
    }
    holoTargetVec.project(world.camera);
    holoImpactNDC.set(holoTargetVec.x, holoTargetVec.y);

    // 红点与外圈使用同一个 NDC：aimState.adsT 控制开镜过渡，holoBulletFollow 控制
    // 准星跟随弹着点的权重（0 = 枪身基准，1 = 完全跟随弹着点）。
    // 两者共用同一 NDC，保证红点始终位于外圈中心。
    const reticleFollow = THREE.MathUtils.clamp(aimState.adsT * CONFIG.aim.holoBulletFollow, 0, 1);
    holoReticleNDC.lerpVectors(holoBaseNDCVec, holoImpactNDC, reticleFollow);

    if (ndcToGunLocalAtZ(holoReticleNDC, viewModel.HOLO_DOT_BASE.z, holoDotDisplaced)) {
      viewModel.holoDot.position.copy(holoDotDisplaced);
    } else {
      viewModel.holoDot.position.copy(viewModel.HOLO_DOT_BASE);
    }

    if (ndcToGunLocalAtZ(holoReticleNDC, ringZ, holoRingDisplaced)) {
      viewModel.holoRing.position.set(holoRingDisplaced.x, holoRingDisplaced.y, ringZ);
    } else {
      viewModel.holoRing.position.set(0, viewModel.sightYTotal(), ringZ);
    }
  }

  return {
    hitscan, updateHoloReticle, updateImpactMarker
  };
}
