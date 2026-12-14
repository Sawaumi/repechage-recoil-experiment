import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initTrails(world, viewModel, impacts) {
  /* ---------------- 子弹曳光系统（世界空间渐变加色光带） ---------------- */
  const trailUp = new THREE.Vector3(0, 1, 0);
  const tracerPool = [];
  let tracerShotCounter = 0;
  const _trMuzzleWorld = new THREE.Vector3();
  const _trNdc = new THREE.Vector3();
  const _trRayStart = new THREE.Vector3();
  const _trStart = new THREE.Vector3();
  const _trEnd = new THREE.Vector3();
  const _trCurStart = new THREE.Vector3();
  const _trCurEnd = new THREE.Vector3();
  const _trMid = new THREE.Vector3();
  const _trAxis = new THREE.Vector3();
  const _trView = new THREE.Vector3();
  const _trRight = new THREE.Vector3();
  const _trNorm = new THREE.Vector3();
  const _trBasis = new THREE.Matrix4();
  const _trCamPos = new THREE.Vector3();

  function makeTracerTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');

    // 横向：深红自发光外晕 -> 亮红 -> 炽热红白核心（在黑夜场景下高对比度自发光）
    // 横向：纯白亮度渐变，由材质 tracerColor 统一着色，支持任意调色
    const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    hGrad.addColorStop(0.12, 'rgba(255,255,255,0.68)');
    hGrad.addColorStop(0.30, 'rgba(255,255,255,0.95)');
    hGrad.addColorStop(0.42, 'rgba(255,255,255,1.0)');
    hGrad.addColorStop(0.58, 'rgba(255,255,255,1.0)');
    hGrad.addColorStop(0.70, 'rgba(255,255,255,0.95)');
    hGrad.addColorStop(0.88, 'rgba(255,255,255,0.68)');
    hGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 64, 128);

    // 纵向遮罩（y=0 为弹头前端，y=128 为尾迹）
    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    vGrad.addColorStop(0.05, 'rgba(255,255,255,1.0)');
    vGrad.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    vGrad.addColorStop(0.75, 'rgba(255,255,255,0.42)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 64, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const tracerTexture = makeTracerTexture();

  function makeTracerHaloTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');

    const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    hGrad.addColorStop(0.25, 'rgba(255,255,255,0.52)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
    hGrad.addColorStop(0.75, 'rgba(255,255,255,0.52)');
    hGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 64, 128);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    vGrad.addColorStop(0.06, 'rgba(255,255,255,1.0)');
    vGrad.addColorStop(0.5, 'rgba(255,255,255,0.82)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 64, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const tracerHaloTexture = makeTracerHaloTexture();

  (function initTracers() {
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tracerTexture,
        color: 0xff4040,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.layers.set(world.TRACER_LAYER);
      world.scene.add(mesh);

      const haloMat = new THREE.MeshBasicMaterial({
        map: tracerHaloTexture,
        color: 0xff2018,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const haloMesh = new THREE.Mesh(geo, haloMat);
      haloMesh.visible = false;
      haloMesh.renderOrder = 2;
      haloMesh.layers.set(world.TRACER_LAYER);
      world.scene.add(haloMesh);

      tracerPool.push({
        mesh,
        haloMesh,
        active: false,
        justSpawned: false,
        age: 0,
        delay: 0,
        instant: false,
        followMuzzle: true,
        speed: 200,
        length: 7,
        initialLead: 0.45,
        totalDist: 10,
        fadeSec: 0.035,
        opacity0: 0.95,
        brightness: 1.0,
        haloMult: 2.8,
        width: 0.028,
        distScale: 1.2,
        start: new THREE.Vector3(),
        end: new THREE.Vector3()
      });
    }
  })();

  function getMuzzleTracerStart(out, camPos) {
    world.camera.updateMatrixWorld(true);
    world.viewmodelCamera.updateMatrixWorld(true);
    viewModel.gun.updateMatrixWorld(true);
    _trMuzzleWorld.copy(viewModel.MUZZLE_LOCAL).applyMatrix4(viewModel.gun.matrixWorld);
    const muzzleDepth = Math.max(0.35, _trMuzzleWorld.distanceTo(camPos));
    _trNdc.copy(_trMuzzleWorld).project(world.viewmodelCamera);
    _trNdc.z = 0.5;
    _trNdc.unproject(world.camera);
    _trAxis.subVectors(_trNdc, camPos);
    if (_trAxis.lengthSq() > 1e-6) _trAxis.normalize();
    else world.camera.getWorldDirection(_trAxis);
    out.copy(camPos).addScaledVector(_trAxis, muzzleDepth);
    return out;
  }

  function resolveMuzzleStart(out, rayOrigin, rayDir, hitPoint) {
    getMuzzleTracerStart(out, rayOrigin);
    const hitDist = rayOrigin.distanceTo(hitPoint);
    if (hitDist < 0.08) return false;
    const startDistFromCam = rayOrigin.distanceTo(out);
    if (startDistFromCam >= hitDist * 0.85) {
      _trAxis.subVectors(out, rayOrigin);
      if (_trAxis.lengthSq() > 1e-6) _trAxis.normalize();
      else _trAxis.copy(rayDir).normalize();
      out.copy(rayOrigin).addScaledVector(_trAxis, Math.min(startDistFromCam, hitDist * 0.35));
    }
    return out.distanceTo(hitPoint) >= 0.05;
  }

  function spawnTracer(rayOrigin, rayDir, hitPoint, adsT) {
    if (!CONFIG.impact.tracerEnabled) return null;
    tracerShotCounter++;
    const everyN = Math.max(1, Math.round(CONFIG.impact.tracerEveryN ?? 1));
    if ((tracerShotCounter - 1) % everyN !== 0) return null;

    if (!resolveMuzzleStart(_trStart, rayOrigin, rayDir, hitPoint)) return null;
    _trEnd.copy(hitPoint);
    const totalDist = _trStart.distanceTo(_trEnd);

    const tr = impacts.acquirePoolItem(tracerPool);
    tr.active = true;
    tr.justSpawned = true;
    tr.age = 0;
    tr.delay = 0;
    tr.instant = !!CONFIG.impact.tracerInstant;
    tr.followMuzzle = true;
    tr.speed = THREE.MathUtils.clamp(CONFIG.impact.tracerSpeed ?? 200, 40, 1600);
    const rawCfgLen = Number(CONFIG.impact.tracerLength ?? 7);
    const infiniteLength = rawCfgLen <= 0;
    const cfgLen = infiniteLength ? Infinity : THREE.MathUtils.clamp(rawCfgLen, 0.5, 300);
    tr.infiniteLength = infiniteLength;
    // 长度=0 时为无限长度（与尾迹一致，尾端锚定起点，前端飞抵落点后整体淡出）
    tr.length = (tr.instant || infiniteLength) ? totalDist : cfgLen;
    tr.initialLead = tr.instant
      ? totalDist
      : (infiniteLength ? Math.min(totalDist * 0.35, 0.65) : Math.min(totalDist * 0.45, Math.min(tr.length, Math.max(0.55, tr.length * 0.25))));
    tr.totalDist = totalDist;
    const rawFadeSec = THREE.MathUtils.clamp((CONFIG.impact.tracerFadeMs ?? 35) / 1000, 0, 0.6);
    tr.fadeSec = (tr.instant || infiniteLength) ? Math.max(0.055, rawFadeSec) : rawFadeSec;
    tr.opacity0 = THREE.MathUtils.clamp(CONFIG.impact.tracerOpacity ?? 0.95, 0.05, 1.0);
    tr.colorHex = CONFIG.impact.tracerColor || '#ff4040';
    tr.brightness = THREE.MathUtils.clamp(CONFIG.impact.tracerBrightness ?? 1.0, 0.1, 10.0);
    tr.haloMult = THREE.MathUtils.clamp(CONFIG.impact.tracerHaloMult ?? 2.8, 1.0, 6.0);
    tr.mesh.material.color.set(tr.colorHex).multiplyScalar(tr.brightness);
    tr.haloMesh.material.color.set(tr.colorHex).multiplyScalar(tr.brightness);
    tr.width = THREE.MathUtils.clamp(CONFIG.impact.tracerWidth ?? 0.028, 0.006, 0.1) * THREE.MathUtils.lerp(1.0, 0.82, adsT);
    tr.distScale = THREE.MathUtils.clamp(CONFIG.impact.tracerDistScale ?? 1.2, 0, 3);
    tr.start.copy(_trStart);
    tr.end.copy(_trEnd);
    tr.mesh.visible = true;
    tr.haloMesh.visible = true;
    updateSingleTracer(tr, _trCamPos.copy(rayOrigin));

    return {
      arrivalSec: tr.instant ? 0 : Math.max(0, (totalDist - tr.initialLead) / tr.speed),
      instant: tr.instant,
      infiniteLength,
      speed: tr.speed,
      cfgLen,
      width: tr.width,
      distScale: tr.distScale,
      opacity0: tr.opacity0,
      colorHex: tr.colorHex,
      brightness: tr.brightness,
      haloMult: tr.haloMult,
      fadeSec: tr.fadeSec
    };
  }

  function spawnRicochetTracer(startPoint, endPoint, parentTracer, camPos) {
    if (!parentTracer) return;
    const totalDist = startPoint.distanceTo(endPoint);
    if (totalDist < 0.25) return;

    const tr = impacts.acquirePoolItem(tracerPool);
    tr.active = true;
    tr.age = 0;
    tr.delay = parentTracer.instant ? 0 : parentTracer.arrivalSec;
    tr.justSpawned = tr.delay <= 0;
    tr.instant = !!parentTracer.instant;
    tr.infiniteLength = !!parentTracer.infiniteLength;
    tr.followMuzzle = false;
    tr.speed = parentTracer.speed;
    tr.length = (tr.instant || tr.infiniteLength) ? totalDist : parentTracer.cfgLen;
    tr.initialLead = tr.instant
      ? totalDist
      : (tr.infiniteLength ? Math.min(totalDist * 0.35, 0.65) : Math.min(totalDist * 0.25, Math.min(tr.length, 0.35)));
    tr.totalDist = totalDist;
    tr.fadeSec = parentTracer.fadeSec;
    tr.opacity0 = parentTracer.opacity0;
    tr.colorHex = parentTracer.colorHex || '#ff4040';
    tr.brightness = parentTracer.brightness ?? 1.0;
    tr.haloMult = parentTracer.haloMult ?? 2.8;
    tr.mesh.material.color.set(tr.colorHex).multiplyScalar(tr.brightness);
    tr.haloMesh.material.color.set(tr.colorHex).multiplyScalar(tr.brightness);
    tr.width = parentTracer.width;
    tr.distScale = parentTracer.distScale;
    tr.start.copy(startPoint);
    tr.end.copy(endPoint);
    if (tr.delay > 0) {
      tr.mesh.visible = false;
      tr.haloMesh.visible = false;
    } else {
      tr.mesh.visible = true;
      tr.haloMesh.visible = true;
      updateSingleTracer(tr, _trCamPos.copy(camPos));
    }
  }

  function updateSingleTracer(tr, camPos) {
    if (tr.instant) {
      const t = tr.age / Math.max(0.01, tr.fadeSec);
      if (t >= 1) {
        tr.active = false;
        tr.mesh.visible = false;
        tr.haloMesh.visible = false;
        return;
      }
      _trAxis.subVectors(tr.end, tr.start);
      const segLen = _trAxis.length();
      if (segLen < 0.03) {
        tr.active = false;
        tr.mesh.visible = false;
        tr.haloMesh.visible = false;
        return;
      }
      _trAxis.multiplyScalar(1 / segLen);
      _trMid.addVectors(tr.start, tr.end).multiplyScalar(0.5);
      _trView.subVectors(camPos, _trMid);
      const camDist = _trView.length();
      if (camDist > 1e-6) _trView.multiplyScalar(1 / camDist);
      else _trView.set(0, 0, 1);
      _trRight.crossVectors(_trAxis, _trView);
      if (_trRight.lengthSq() < 1e-6) _trRight.crossVectors(_trAxis, trailUp);
      if (_trRight.lengthSq() < 1e-6) _trRight.set(1, 0, 0);
      else _trRight.normalize();
      _trNorm.crossVectors(_trRight, _trAxis).normalize();
      _trBasis.makeBasis(_trRight, _trAxis, _trNorm);

      const worldWidth = tr.width + camDist * 0.0028 * tr.distScale;
      const fadeFactor = Math.max(0, 1 - t);
      const curW = worldWidth * (0.65 + 0.35 * fadeFactor);
      const vis = fadeFactor > 0.01;
      tr.mesh.position.copy(_trMid);
      tr.mesh.quaternion.setFromRotationMatrix(_trBasis);
      tr.mesh.scale.set(curW, segLen, 1);
      tr.mesh.material.opacity = Math.min(1, tr.opacity0 * fadeFactor * fadeFactor);
      tr.mesh.visible = vis;
      tr.haloMesh.position.copy(_trMid);
      tr.haloMesh.quaternion.copy(tr.mesh.quaternion);
      tr.haloMesh.scale.set(curW * (tr.haloMult || 2.8), segLen, 1);
      tr.haloMesh.material.opacity = Math.min(1, tr.opacity0 * 0.52 * fadeFactor * fadeFactor);
      tr.haloMesh.visible = vis;
      return;
    }
    const rawHead = tr.initialLead + tr.age * tr.speed;
    const headDist = Math.min(tr.totalDist, rawHead);
    const rawTail = tr.infiniteLength ? 0 : (rawHead - tr.length);
    const tailDist = tr.infiniteLength ? 0 : Math.min(tr.totalDist, Math.max(0, rawTail));

    const postHitDist = Math.max(0, rawHead - tr.totalDist);
    const postHitSec = postHitDist / tr.speed;

    // 无限长度模式下，前端抵达落点且余晖结束 -> 回收；常规模式下尾部进入落点且余晖结束 -> 回收
    if (tr.infiniteLength) {
      if (postHitSec >= tr.fadeSec) {
        tr.active = false;
        tr.mesh.visible = false;
        tr.haloMesh.visible = false;
        return;
      }
    } else if (tailDist >= tr.totalDist - 0.02) {
      if (tr.fadeSec <= 0 || postHitSec >= tr.fadeSec) {
        tr.active = false;
        tr.mesh.visible = false;
        tr.haloMesh.visible = false;
        return;
      }
    }

    // 若开启余晖且尾部已追上落点，保留末端一小段余晖平滑淡出；无限长度始终从起点延伸
    const drawTailDist = tr.infiniteLength ? 0 : Math.min(tailDist, Math.max(0, tr.totalDist - 0.35));
    const headT = headDist / tr.totalDist;
    const tailT = (tr.infiniteLength ? 0 : (tailDist >= tr.totalDist - 0.02 ? drawTailDist : tailDist)) / tr.totalDist;

    if (headT <= tailT + 0.001) {
      tr.mesh.visible = false;
      tr.haloMesh.visible = false;
      return;
    }

    _trCurStart.lerpVectors(tr.start, tr.end, tailT);
    _trCurEnd.lerpVectors(tr.start, tr.end, headT);
    _trAxis.subVectors(_trCurEnd, _trCurStart);
    const segLen = _trAxis.length();
    if (segLen < 0.03) {
      tr.mesh.visible = false;
      tr.haloMesh.visible = false;
      return;
    }
    _trAxis.multiplyScalar(1 / segLen);
    _trMid.addVectors(_trCurStart, _trCurEnd).multiplyScalar(0.5);

    _trView.subVectors(camPos, _trMid);
    const camDist = _trView.length();
    if (camDist > 1e-6) _trView.multiplyScalar(1 / camDist);
    else _trView.set(0, 0, 1);
    _trRight.crossVectors(_trAxis, _trView);
    if (_trRight.lengthSq() < 1e-6) _trRight.crossVectors(_trAxis, trailUp);
    if (_trRight.lengthSq() < 1e-6) _trRight.set(1, 0, 0);
    else _trRight.normalize();
    _trNorm.crossVectors(_trRight, _trAxis).normalize();
    _trBasis.makeBasis(_trRight, _trAxis, _trNorm);

    // 远距透视宽度补偿，确保 20-90m 依然醒目清晰
    const worldWidth = tr.width + camDist * 0.0028 * tr.distScale;

    let fadeFactor = 1;
    if (postHitSec > 0 && tr.fadeSec > 0) {
      fadeFactor = Math.max(0, 1 - postHitSec / tr.fadeSec);
    } else if (tailDist >= tr.totalDist - 0.02) {
      fadeFactor = 0;
    }

    const curW = worldWidth * (0.65 + 0.35 * fadeFactor);
    const vis = fadeFactor > 0.01;
    tr.mesh.position.copy(_trMid);
    tr.mesh.quaternion.setFromRotationMatrix(_trBasis);
    tr.mesh.scale.set(curW, segLen, 1);
    tr.mesh.material.opacity = Math.min(1, tr.opacity0 * fadeFactor * fadeFactor);
    tr.mesh.visible = vis;
    tr.haloMesh.position.copy(_trMid);
    tr.haloMesh.quaternion.copy(tr.mesh.quaternion);
    tr.haloMesh.scale.set(curW * (tr.haloMult || 2.8), segLen, 1);
    tr.haloMesh.material.opacity = Math.min(1, tr.opacity0 * 0.52 * fadeFactor * fadeFactor);
    tr.haloMesh.visible = vis;
  }

  function updateTracers(dt) {
    world.camera.getWorldPosition(_trCamPos);
    for (const tr of tracerPool) {
      if (!tr.active) continue;
      if (tr.justSpawned) {
        tr.justSpawned = false;
      } else if (tr.delay > 0) {
        tr.delay -= dt;
        if (tr.delay > 0) continue;
        tr.age = -tr.delay;
        tr.delay = 0;
      } else {
        tr.age += dt;
      }
      // 起点在开火瞬间锁定为当时世界空间枪口位置，不随后续枪口/视角移动而拖拽
      updateSingleTracer(tr, _trCamPos);
    }
  }

  /* ---------------- 全部子弹 Bullet Trail（独立于曳光） ---------------- */
  const bulletTrailPool = [];

  function makeBulletTrailTexture() {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 128;
    const ctx = c.getContext('2d');

    // 横向：柔和灰白空气扰动/硝烟尾迹
    const hGrad = ctx.createLinearGradient(0, 0, 32, 0);
    hGrad.addColorStop(0.0, 'rgba(220,228,238,0.0)');
    hGrad.addColorStop(0.3, 'rgba(220,228,238,0.42)');
    hGrad.addColorStop(0.5, 'rgba(245,248,255,0.85)');
    hGrad.addColorStop(0.7, 'rgba(220,228,238,0.42)');
    hGrad.addColorStop(1.0, 'rgba(220,228,238,0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 32, 128);

    // 纵向：枪口端略淡，沿弹道渐消
    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0.15)');
    vGrad.addColorStop(0.12, 'rgba(255,255,255,0.95)');
    vGrad.addColorStop(0.85, 'rgba(255,255,255,0.65)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 32, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const bulletTrailTexture = makeBulletTrailTexture();

  (function initBulletTrails() {
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: bulletTrailTexture,
        color: 0xdbe6f4,
        transparent: true,
        opacity: 0,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      world.scene.add(mesh);
      bulletTrailPool.push({
        mesh,
        active: false,
        justSpawned: false,
        age: 0,
        delay: 0,
        instant: true,
        speed: 600,
        initialLead: 0.45,
        totalDist: 10,
        fadeSec: 0.22,
        opacity0: 0.35,
        width: 0.014,
        start: new THREE.Vector3(),
        end: new THREE.Vector3()
      });
    }
  })();

  function spawnBulletTrailSegment(startPoint, endPoint, delaySec = 0) {
    if (!CONFIG.impact.trailEnabled) return null;
    const totalDist = startPoint.distanceTo(endPoint);
    if (totalDist < 0.05) return null;

    const bt = impacts.acquirePoolItem(bulletTrailPool);
    bt.active = true;
    bt.age = 0;
    bt.delay = Math.max(0, delaySec);
    bt.justSpawned = bt.delay <= 0;
    bt.instant = CONFIG.impact.trailInstant !== false;
    bt.speed = THREE.MathUtils.clamp(CONFIG.impact.trailSpeed ?? 600, 40, 1600);
    bt.totalDist = totalDist;
    bt.initialLead = bt.instant ? totalDist : Math.min(totalDist * 0.35, 0.65);
    bt.fadeSec = THREE.MathUtils.clamp((CONFIG.impact.trailFadeMs ?? 220) / 1000, 0.03, 1.5);
    bt.opacity0 = THREE.MathUtils.clamp(CONFIG.impact.trailOpacity ?? 0.35, 0.02, 1.0);
    bt.width = THREE.MathUtils.clamp(CONFIG.impact.trailWidth ?? 0.014, 0.003, 0.06);
    bt.start.copy(startPoint);
    bt.end.copy(endPoint);

    if (bt.delay > 0) {
      bt.mesh.visible = false;
    } else {
      bt.mesh.visible = true;
      world.camera.getWorldPosition(_trCamPos);
      updateSingleBulletTrail(bt, _trCamPos);
    }

    return {
      arrivalSec: bt.instant ? 0 : Math.max(0, (totalDist - bt.initialLead) / bt.speed)
    };
  }

  function spawnBulletTrail(rayOrigin, rayDir, hitPoint) {
    if (!CONFIG.impact.trailEnabled) return null;
    if (!resolveMuzzleStart(_trStart, rayOrigin, rayDir, hitPoint)) return null;
    _trEnd.copy(hitPoint);
    return spawnBulletTrailSegment(_trStart, _trEnd, 0);
  }

  function updateSingleBulletTrail(bt, camPos) {
    const flightSec = bt.instant ? 0 : Math.max(0, (bt.totalDist - bt.initialLead) / bt.speed);
    const postHitSec = Math.max(0, bt.age - flightSec);
    const t = postHitSec / bt.fadeSec;
    if (t >= 1) {
      bt.active = false;
      bt.mesh.visible = false;
      return;
    }

    const headDist = bt.instant
      ? bt.totalDist
      : Math.min(bt.totalDist, bt.initialLead + bt.age * bt.speed);
    const headT = THREE.MathUtils.clamp(headDist / bt.totalDist, 0, 1);

    _trCurEnd.lerpVectors(bt.start, bt.end, headT);
    _trAxis.subVectors(_trCurEnd, bt.start);
    const segLen = _trAxis.length();
    if (segLen < 1e-4) {
      bt.mesh.visible = false;
      return;
    }
    _trAxis.divideScalar(segLen);

    _trMid.addVectors(bt.start, _trCurEnd).multiplyScalar(0.5);
    _trView.subVectors(camPos, _trMid);
    const viewDist = _trView.length();
    if (viewDist > 1e-5) _trView.divideScalar(viewDist);
    else _trView.set(0, 0, 1);

    _trRight.crossVectors(_trView, _trAxis);
    if (_trRight.lengthSq() < 1e-6) {
      _trRight.set(1, 0, 0).cross(_trAxis);
      if (_trRight.lengthSq() < 1e-6) _trRight.set(0, 1, 0).cross(_trAxis);
    }
    _trRight.normalize();
    _trNorm.crossVectors(_trRight, _trAxis).normalize();

    const fade = 1 - t;
    const distComp = 1 + viewDist * 0.015;
    const w = bt.width * distComp * (1 + t * 0.6);

    _trBasis.makeBasis(_trRight, _trAxis, _trNorm);
    bt.mesh.position.copy(_trMid);
    bt.mesh.quaternion.setFromRotationMatrix(_trBasis);
    bt.mesh.scale.set(w, segLen, 1);
    bt.mesh.material.opacity = bt.opacity0 * fade * fade;
    bt.mesh.visible = true;
  }

  function updateBulletTrails(dt) {
    world.camera.getWorldPosition(_trCamPos);
    for (const bt of bulletTrailPool) {
      if (!bt.active) continue;
      if (bt.justSpawned) {
        bt.justSpawned = false;
      } else if (bt.delay > 0) {
        bt.delay -= dt;
        if (bt.delay > 0) continue;
        bt.age = -bt.delay;
        bt.delay = 0;
      } else {
        bt.age += dt;
      }
      updateSingleBulletTrail(bt, _trCamPos);
    }
  }

  /* ---------------- 独立非曳光弹体条带（仅在非曳光发时生效） ---------------- */
  const bulletPool = [];

  function makeBulletStreakTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');

    // 横向：暖白/淡金金属弹头前进条带（与红色曳光、灰白尾迹区分）
    const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0.0, 'rgba(255,210,140,0.0)');
    hGrad.addColorStop(0.22, 'rgba(255,222,165,0.65)');
    hGrad.addColorStop(0.42, 'rgba(255,248,232,1.0)');
    hGrad.addColorStop(0.58, 'rgba(255,248,232,1.0)');
    hGrad.addColorStop(0.78, 'rgba(255,222,165,0.65)');
    hGrad.addColorStop(1.0, 'rgba(255,210,140,0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 64, 128);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    vGrad.addColorStop(0.06, 'rgba(255,255,255,1.0)');
    vGrad.addColorStop(0.4, 'rgba(255,255,255,0.88)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 64, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const bulletStreakTexture = makeBulletStreakTexture();

  (function initBullets() {
    const geo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: bulletStreakTexture,
        color: 0xffe8c2,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      world.scene.add(mesh);
      bulletPool.push({
        mesh,
        active: false,
        justSpawned: false,
        age: 0,
        delay: 0,
        instant: false,
        infiniteLength: false,
        speed: 800,
        length: 8,
        initialLead: 0.45,
        totalDist: 10,
        fadeSec: 0.045,
        opacity0: 0.85,
        brightness: 1.5,
        width: 0.016,
        distScale: 1.0,
        start: new THREE.Vector3(),
        end: new THREE.Vector3()
      });
    }
  })();

  function spawnBullet(rayOrigin, rayDir, hitPoint, adsT) {
    if (!CONFIG.impact.bulletEnabled) return null;
    if (!resolveMuzzleStart(_trStart, rayOrigin, rayDir, hitPoint)) return null;
    _trEnd.copy(hitPoint);
    const totalDist = _trStart.distanceTo(_trEnd);

    const b = impacts.acquirePoolItem(bulletPool);
    b.active = true;
    b.justSpawned = true;
    b.age = 0;
    b.delay = 0;
    b.instant = !!CONFIG.impact.bulletInstant;
    b.speed = THREE.MathUtils.clamp(CONFIG.impact.bulletSpeed ?? 800, 40, 1600);
    const rawCfgLen = Number(CONFIG.impact.bulletLength ?? 8);
    const infiniteLength = rawCfgLen <= 0;
    const cfgLen = infiniteLength ? Infinity : THREE.MathUtils.clamp(rawCfgLen, 0.5, 300);
    b.infiniteLength = infiniteLength;
    b.length = (b.instant || infiniteLength) ? totalDist : cfgLen;
    b.initialLead = b.instant
      ? totalDist
      : (infiniteLength ? Math.min(totalDist * 0.35, 0.65) : Math.min(totalDist * 0.45, Math.min(b.length, Math.max(0.55, b.length * 0.25))));
    b.totalDist = totalDist;
    const rawFadeSec = THREE.MathUtils.clamp((CONFIG.impact.bulletFadeMs ?? 45) / 1000, 0, 0.6);
    b.fadeSec = (b.instant || infiniteLength) ? Math.max(0.055, rawFadeSec) : rawFadeSec;
    b.opacity0 = THREE.MathUtils.clamp(CONFIG.impact.bulletOpacity ?? 0.85, 0.05, 1.0);
    b.brightness = THREE.MathUtils.clamp(CONFIG.impact.bulletBrightness ?? 1.5, 0.1, 10.0);
    b.mesh.material.color.setHex(0xffe8c2).multiplyScalar(b.brightness);
    b.width = THREE.MathUtils.clamp(CONFIG.impact.bulletWidth ?? 0.016, 0.004, 0.1) * THREE.MathUtils.lerp(1.0, 0.82, adsT);
    b.distScale = THREE.MathUtils.clamp(CONFIG.impact.bulletDistScale ?? 1.0, 0, 3);
    b.start.copy(_trStart);
    b.end.copy(_trEnd);
    b.mesh.visible = true;
    updateSingleBullet(b, _trCamPos.copy(rayOrigin));

    return {
      arrivalSec: b.instant ? 0 : Math.max(0, (totalDist - b.initialLead) / b.speed),
      instant: b.instant,
      infiniteLength,
      speed: b.speed,
      cfgLen,
      width: b.width,
      distScale: b.distScale,
      opacity0: b.opacity0,
      brightness: b.brightness,
      fadeSec: b.fadeSec
    };
  }

  function spawnRicochetBullet(startPoint, endPoint, parentBullet, camPos) {
    if (!parentBullet) return;
    const totalDist = startPoint.distanceTo(endPoint);
    if (totalDist < 0.25) return;

    const b = impacts.acquirePoolItem(bulletPool);
    b.active = true;
    b.age = 0;
    b.delay = parentBullet.instant ? 0 : parentBullet.arrivalSec;
    b.justSpawned = b.delay <= 0;
    b.instant = !!parentBullet.instant;
    b.infiniteLength = !!parentBullet.infiniteLength;
    b.speed = parentBullet.speed;
    b.length = (b.instant || b.infiniteLength) ? totalDist : parentBullet.cfgLen;
    b.initialLead = b.instant
      ? totalDist
      : (b.infiniteLength ? Math.min(totalDist * 0.35, 0.65) : Math.min(totalDist * 0.25, Math.min(b.length, 0.35)));
    b.totalDist = totalDist;
    b.fadeSec = parentBullet.fadeSec;
    b.opacity0 = parentBullet.opacity0;
    b.brightness = parentBullet.brightness ?? 1.5;
    b.mesh.material.color.setHex(0xffe8c2).multiplyScalar(b.brightness);
    b.width = parentBullet.width;
    b.distScale = parentBullet.distScale;
    b.start.copy(startPoint);
    b.end.copy(endPoint);
    if (b.delay > 0) {
      b.mesh.visible = false;
    } else {
      b.mesh.visible = true;
      updateSingleBullet(b, _trCamPos.copy(camPos));
    }
  }

  function updateSingleBullet(b, camPos) {
    let tailT = 0;
    let headT = 1;
    let fadeFactor = 1;

    if (b.instant) {
      const t = b.age / Math.max(0.01, b.fadeSec);
      if (t >= 1) {
        b.active = false;
        b.mesh.visible = false;
        return;
      }
      fadeFactor = Math.max(0, 1 - t);
    } else {
      const rawHead = b.initialLead + b.age * b.speed;
      const headDist = Math.min(b.totalDist, rawHead);
      const rawTail = b.infiniteLength ? 0 : (rawHead - b.length);
      const tailDist = b.infiniteLength ? 0 : Math.min(b.totalDist, Math.max(0, rawTail));
      const postHitSec = Math.max(0, rawHead - b.totalDist) / b.speed;

      if (b.infiniteLength) {
        if (postHitSec >= b.fadeSec) {
          b.active = false;
          b.mesh.visible = false;
          return;
        }
      } else if (tailDist >= b.totalDist - 0.02) {
        if (b.fadeSec <= 0 || postHitSec >= b.fadeSec) {
          b.active = false;
          b.mesh.visible = false;
          return;
        }
      }

      const drawTailDist = b.infiniteLength ? 0 : Math.min(tailDist, Math.max(0, b.totalDist - 0.35));
      headT = headDist / b.totalDist;
      tailT = (b.infiniteLength ? 0 : (tailDist >= b.totalDist - 0.02 ? drawTailDist : tailDist)) / b.totalDist;
      if (postHitSec > 0 && b.fadeSec > 0) fadeFactor = Math.max(0, 1 - postHitSec / b.fadeSec);
      else if (!b.infiniteLength && tailDist >= b.totalDist - 0.02) fadeFactor = 0;
    }

    if (headT <= tailT + 0.001) {
      b.mesh.visible = false;
      return;
    }

    _trCurStart.lerpVectors(b.start, b.end, tailT);
    _trCurEnd.lerpVectors(b.start, b.end, headT);
    _trAxis.subVectors(_trCurEnd, _trCurStart);
    const segLen = _trAxis.length();
    if (segLen < 0.03) {
      b.mesh.visible = false;
      return;
    }
    _trAxis.multiplyScalar(1 / segLen);
    _trMid.addVectors(_trCurStart, _trCurEnd).multiplyScalar(0.5);

    _trView.subVectors(camPos, _trMid);
    const camDist = _trView.length();
    if (camDist > 1e-6) _trView.multiplyScalar(1 / camDist);
    else _trView.set(0, 0, 1);
    _trRight.crossVectors(_trAxis, _trView);
    if (_trRight.lengthSq() < 1e-6) _trRight.crossVectors(_trAxis, trailUp);
    if (_trRight.lengthSq() < 1e-6) _trRight.set(1, 0, 0);
    else _trRight.normalize();
    _trNorm.crossVectors(_trRight, _trAxis).normalize();
    _trBasis.makeBasis(_trRight, _trAxis, _trNorm);

    const worldWidth = b.width + camDist * 0.0022 * b.distScale;
    b.mesh.position.copy(_trMid);
    b.mesh.quaternion.setFromRotationMatrix(_trBasis);
    b.mesh.scale.set(worldWidth * (0.65 + 0.35 * fadeFactor), segLen, 1);
    b.mesh.material.opacity = Math.min(1, b.opacity0 * fadeFactor * fadeFactor);
    b.mesh.visible = fadeFactor > 0.01;
  }

  function updateBullets(dt) {
    world.camera.getWorldPosition(_trCamPos);
    for (const b of bulletPool) {
      if (!b.active) continue;
      if (b.justSpawned) {
        b.justSpawned = false;
      } else if (b.delay > 0) {
        b.delay -= dt;
        if (b.delay > 0) continue;
        b.age = -b.delay;
        b.delay = 0;
      } else {
        b.age += dt;
      }
      updateSingleBullet(b, _trCamPos);
    }
  }

  return {
    spawnTracer, spawnBullet, spawnBulletTrail, spawnBulletTrailSegment,
    spawnRicochetTracer, spawnRicochetBullet, updateTracers, updateBullets,
    updateBulletTrails
  };
}
