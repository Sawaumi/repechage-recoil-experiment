import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { CONFIG } from './config.js';
import { gradedPlate } from './plateDamage.js';

export function initDecals(ragdoll, world) {
  // ==== SECTION: 环境弹孔程序化贴图（地面 / 墙体 / 钢靶） ====
  function makeDecalTexture(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64, cy = 64;

    if (kind === 'floor') {
      const dust = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
      dust.addColorStop(0, 'rgba(18, 20, 24, 0.92)');
      dust.addColorStop(0.26, 'rgba(148, 156, 166, 0.56)');
      dust.addColorStop(0.60, 'rgba(128, 136, 148, 0.24)');
      dust.addColorStop(1, 'rgba(120, 128, 138, 0)');
      ctx.fillStyle = dust;
      ctx.fillRect(0, 0, 128, 128);

      const floorCrack = THREE.MathUtils.clamp(CONFIG.impact.decalFloorCrack ?? 1, 0, 2);
      if (floorCrack > 0.01) {
        ctx.strokeStyle = `rgba(12, 14, 18, ${Math.min(1, 0.78 * floorCrack).toFixed(3)})`;
        ctx.lineWidth = 1.2 + 0.4 * floorCrack;
        const rays = 7;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * Math.PI * 2 + (i % 2) * 0.24;
          const len = 26 + ((i * 11) % 24);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
          const midA = a + ((i % 2 ? 1 : -1) * 0.14);
          ctx.lineTo(cx + Math.cos(midA) * (len * 0.55), cy + Math.sin(midA) * (len * 0.55));
          ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          ctx.stroke();
        }
      }

      ctx.fillStyle = 'rgba(195, 202, 212, 0.72)';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.3;
        const r = 13 + ((i * 7) % 20);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.3 + (i % 3) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(8, 9, 12, 0.96)';
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'wall') {
      const chip = ctx.createRadialGradient(cx, cy, 6, cx, cy, 56);
      chip.addColorStop(0, 'rgba(16, 18, 20, 0.95)');
      chip.addColorStop(0.28, 'rgba(64, 67, 72, 0.75)');
      chip.addColorStop(0.54, 'rgba(116, 118, 122, 0.34)');
      chip.addColorStop(1, 'rgba(120, 120, 120, 0)');
      ctx.fillStyle = chip;
      ctx.fillRect(0, 0, 128, 128);

      ctx.fillStyle = 'rgba(78, 80, 84, 0.72)';
      ctx.beginPath();
      const segs = 14;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const r = 16 + ((i * 7) % 9);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      const wallCrack = THREE.MathUtils.clamp(CONFIG.impact.decalWallCrack ?? 1, 0, 2);
      if (wallCrack > 0.01) {
        ctx.strokeStyle = `rgba(42, 44, 48, ${Math.min(1, 0.68 * wallCrack).toFixed(3)})`;
        ctx.lineWidth = 1.1 + 0.3 * wallCrack;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.18;
          const len = 30 + ((i * 9) % 22);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
          ctx.lineTo(cx + Math.cos(a + 0.12) * (len * 0.58), cy + Math.sin(a + 0.12) * (len * 0.58));
          ctx.lineTo(cx + Math.cos(a - 0.06) * len, cy + Math.sin(a - 0.06) * len);
          ctx.stroke();
        }
      }

      ctx.fillStyle = 'rgba(10, 11, 13, 0.98)';
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const isHead = kind === 'targetHead';
      const scorch = THREE.MathUtils.clamp(
        isHead ? (CONFIG.impact.decalHeadScorch ?? 1.15) : (CONFIG.impact.decalTargetScorch ?? 1),
        0, 2
      );
      const radiusMult = THREE.MathUtils.clamp(
        isHead ? (CONFIG.impact.decalHeadScorchRadius ?? 1) : (CONFIG.impact.decalTargetScorchRadius ?? 1),
        0.4, 2
      );
      const outerR = THREE.MathUtils.clamp(48 * radiusMult, 20, 62);
      if (scorch > 0.01) {
        const soot = ctx.createRadialGradient(cx, cy, 6, cx, cy, outerR);
        soot.addColorStop(0.0, `rgba(8, 8, 10, ${Math.min(1, 0.94 * scorch).toFixed(3)})`);
        soot.addColorStop(0.32, `rgba(14, 14, 16, ${Math.min(0.95, 0.78 * scorch).toFixed(3)})`);
        soot.addColorStop(0.66, `rgba(18, 18, 20, ${Math.min(0.85, 0.38 * scorch).toFixed(3)})`);
        soot.addColorStop(1.0, 'rgba(12, 12, 14, 0)');
        ctx.fillStyle = soot;
        ctx.fillRect(0, 0, 128, 128);
      }

      const pit = ctx.createRadialGradient(cx, cy, 2, cx, cy, 13.5);
      pit.addColorStop(0.0, 'rgba(4, 5, 7, 0.98)');
      pit.addColorStop(0.68, 'rgba(14, 15, 18, 0.96)');
      pit.addColorStop(0.88, 'rgba(54, 56, 60, 0.65)');
      pit.addColorStop(1.0, 'rgba(20, 20, 22, 0)');
      ctx.fillStyle = pit;
      ctx.beginPath();
      ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeDecalGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.30, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.28)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const decalGlowTexture = makeDecalGlowTexture();

  const makeDecalMat = (kind) => new THREE.MeshBasicMaterial({
    map: makeDecalTexture(kind),
    transparent: true,
    opacity: 1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: false
  });

  const decalMats = {
    floor: makeDecalMat('floor'),
    wall: makeDecalMat('wall'),
    target: makeDecalMat('target'),
    targetHead: makeDecalMat('targetHead')
  };

  // ==== SECTION: 素体血孔与墙面/地面喷溅血渍静态贴图 ====
  const texLoader = new THREE.TextureLoader();
  function loadBloodMat(url, roughness) {
    const map = texLoader.load(url);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
  }

  const fleshHoleMat = loadBloodMat('./textures/decals/flesh_hole_01_albedo.png', 0.18);
  const bloodSplatMats = [
    loadBloodMat('./textures/decals/blood_splat_01_albedo.png', 0.16),
    loadBloodMat('./textures/decals/blood_splat_02_albedo.png', 0.16)
  ];

  function getDecalSurfaceSize(surface) {
    if (surface === 'floor') return THREE.MathUtils.clamp(CONFIG.impact.decalFloorSize ?? 0.15, 0.04, 0.4);
    if (surface === 'wall') return THREE.MathUtils.clamp(CONFIG.impact.decalWallSize ?? 0.16, 0.04, 0.4);
    if (surface === 'target' || surface === 'flesh') return THREE.MathUtils.clamp(CONFIG.impact.decalTargetSize ?? 0.11, 0.04, 0.4);
    if (surface === 'targetHead') return THREE.MathUtils.clamp(CONFIG.impact.decalHeadSize ?? 0.10, 0.04, 0.4);
    return 0.14;
  }

  function getDecalSurfaceOpacity(surface) {
    if (surface === 'floor') return THREE.MathUtils.clamp(CONFIG.impact.decalFloorOpacity ?? 1, 0.1, 1);
    if (surface === 'wall') return THREE.MathUtils.clamp(CONFIG.impact.decalWallOpacity ?? 1, 0.1, 1);
    if (surface === 'target') return THREE.MathUtils.clamp(CONFIG.impact.decalTargetOpacity ?? 1, 0.1, 1);
    if (surface === 'targetHead') return THREE.MathUtils.clamp(CONFIG.impact.decalHeadOpacity ?? 1, 0.1, 1);
    return 1;
  }

  function refreshDecalTextures() {
    for (const kind of ['floor', 'wall', 'target', 'targetHead']) {
      const mat = decalMats[kind];
      if (!mat) continue;
      const oldMap = mat.map;
      mat.map = makeDecalTexture(kind);
      mat.opacity = getDecalSurfaceOpacity(kind);
      mat.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
  }

  // ==== SECTION: 弹孔/余热对象池（140 槽） ====
  const HOLE_MAX = 140;
  const holeGeo = new THREE.PlaneGeometry(1, 1);
  const glowOnly = new THREE.MeshBasicMaterial({ visible: false });
  const holes = [];
  ragdoll.bindDummyHoles(holes);
  let holeIndex = 0;

  const _decalLook = new THREE.Vector3();
  const _decalGlowCurColor = new THREE.Color();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpEuler = new THREE.Euler();
  const _tmpSize = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, 1);
  const _triA = new THREE.Vector3();
  const _triB = new THREE.Vector3();
  const _triC = new THREE.Vector3();
  const _invMat = new THREE.Matrix4();
  const _worldPos = new THREE.Vector3();

  // 金属温度色带：无色 -> 黑红色 -> 深炽红 -> 亮红橙 -> 亮光橘红色
  const TEMP_C0 = new THREE.Color('#000000');
  const TEMP_C1 = new THREE.Color('#3d0502');
  const TEMP_C2 = new THREE.Color('#b81404');
  const TEMP_C3 = new THREE.Color('#f04208');
  const TEMP_C4 = new THREE.Color('#ff7e1f');

  function sampleHeatColor(t, out) {
    if (t <= 0.25) return out.lerpColors(TEMP_C0, TEMP_C1, t / 0.25);
    if (t <= 0.55) return out.lerpColors(TEMP_C1, TEMP_C2, (t - 0.25) / 0.30);
    if (t <= 0.82) return out.lerpColors(TEMP_C2, TEMP_C3, (t - 0.55) / 0.27);
    return out.lerpColors(TEMP_C3, TEMP_C4, Math.min(1, (t - 0.82) / 0.18));
  }

  for (let i = 0; i < HOLE_MAX; i++) {
    const m = new THREE.Mesh(holeGeo, decalMats.wall);
    m.visible = false;
    m.renderOrder = 1;
    const glowMat = new THREE.MeshBasicMaterial({
      map: decalGlowTexture,
      color: 0x3d0502,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      depthWrite: false,
      toneMapped: false
    });
    const glowMesh = new THREE.Mesh(holeGeo, glowMat);
    glowMesh.visible = false;
    glowMesh.position.set(0, 0, 0.001);
    glowMesh.renderOrder = 2;
    m.add(glowMesh);
    m.userData.glow = {
      mesh: glowMesh,
      active: false,
      isMetalTemp: false,
      temp: 0,
      ownerKey: null,
      anchor: null,
      age: 0,
      duration: 0.45,
      intensity: 1.6,
      baseScale: 0.55,
      startColor: new THREE.Color('#fff0a8'),
      endColor: new THREE.Color('#ff3800')
    };
    world.scene.add(m);
    holes.push(m);
  }

  function resetHoleSlot(m) {
    const glow = m.userData.glow;
    if (m.geometry !== holeGeo) {
      m.geometry.dispose();
      m.geometry = glow.mesh.geometry = holeGeo;
      glow.mesh.position.set(0, 0, 0.001);
      if (glow.mesh.material.map !== decalGlowTexture) {
        glow.mesh.material.map.dispose();
        glow.mesh.material.map = decalGlowTexture;
      } else {
        glow.mesh.material.map.repeat.setScalar(1);
      }
    }
    glow.active = false;
    glow.isMetalTemp = false;
    glow.temp = 0;
    glow.ownerKey = null;
    glow.anchor = null;
    glow.mesh.visible = false;
    glow.mesh.material.opacity = 0;
    if (m.parent !== world.scene) world.scene.add(m);
  }

  function projectDecalOntoMesh(mesh, point, normal, rotation, size, lift = 0.0004) {
    _tmpQuat.setFromUnitVectors(_zAxis, normal);
    _tmpQuat.multiply(new THREE.Quaternion().setFromAxisAngle(_zAxis, rotation));
    _tmpEuler.setFromQuaternion(_tmpQuat);
    _tmpSize.set(size, size, Math.min(0.025, Math.max(0.012, size * 0.22)));
    const geo = new DecalGeometry(mesh, point, _tmpEuler, _tmpSize);
    const pos = geo.attributes.position;
    const keep = [];
    for (let i = 0; i < pos.count; i += 3) {
      _triA.fromBufferAttribute(pos, i);
      _triB.fromBufferAttribute(pos, i + 1).sub(_triA);
      _triC.fromBufferAttribute(pos, i + 2).sub(_triA);
      if (_triB.cross(_triC).dot(normal) > 0) keep.push(i, i + 1, i + 2);
    }
    geo.setIndex(keep);
    geo.translate(normal.x * lift, normal.y * lift, normal.z * lift);
    mesh.updateMatrixWorld(true);
    _invMat.copy(mesh.matrixWorld).invert();
    geo.applyMatrix4(_invMat);
    return geo;
  }

  function projectGlowOntoMesh(m, hitObj, point, normal, size) {
    const glow = m.userData.glow;
    const geo = projectDecalOntoMesh(hitObj, point, normal, 0, size, 0.0006);
    m.geometry = glow.mesh.geometry = geo;
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.scale.setScalar(1);
    hitObj.add(m);
    glow.mesh.position.setScalar(0);
    glow.mesh.scale.setScalar(1);
    if (glow.mesh.material.map === decalGlowTexture) {
      const map = decalGlowTexture.clone();
      map.center.set(0.5, 0.5);
      map.needsUpdate = true;
      glow.mesh.material.map = map;
    }
    glow.anchor = hitObj.worldToLocal(point.clone());
  }

  function setGlowSize(glow, size) {
    if (glow.anchor) {
      const clamped = Math.max(0.05, Math.min(size, 1));
      glow.mesh.material.map.repeat.setScalar(1 / clamped);
    } else {
      glow.mesh.scale.setScalar(size);
    }
  }

  // ==== SECTION: 金属局部余热（固定尺寸，连续命中仅升温） ====
  function spawnMetalHeat(ownerKey, hitObj, point, normal, baseSize, isPlate) {
    if (!CONFIG.impact.decalGlowEnabled) return;
    const glowDurSec = THREE.MathUtils.clamp((CONFIG.impact.decalGlowDurationMs ?? 450) / 1000, 0, 3);
    if (glowDurSec <= 0.005) return;

    const mergeRadius = baseSize * 0.48;
    const tempStep = THREE.MathUtils.clamp(CONFIG.impact.decalHeatStep ?? 0.30, 0.01, 1.0);
    const glowIntensity = THREE.MathUtils.clamp(CONFIG.impact.decalGlowIntensity ?? 1.6, 0.1, 5);
    const fixedScale = THREE.MathUtils.clamp(CONFIG.impact.decalGlowSize ?? 0.55, 0.1, 1.5);

    // 同部位连续命中：原地升温，不扩大光晕尺寸
    for (const h of holes) {
      const g = h.userData.glow;
      if (!h.visible || !g.active || !g.isMetalTemp || g.ownerKey !== ownerKey) continue;
      if (g.anchor && h.parent) {
        _worldPos.copy(g.anchor);
        h.parent.localToWorld(_worldPos);
      } else {
        h.getWorldPosition(_worldPos);
      }
      if (_worldPos.distanceTo(point) < mergeRadius) {
        g.temp = Math.min(1.0, g.temp + tempStep);
        g.age = 0;
        g.duration = glowDurSec;
        g.intensity = glowIntensity;
        g.baseScale = fixedScale;
        setGlowSize(g, g.baseScale);
        applyMetalTempVisual(g);
        return;
      }
    }

    // 新余热点
    const m = holes[holeIndex++ % HOLE_MAX];
    resetHoleSlot(m);
    const glow = m.userData.glow;
    m.visible = true;
    m.material = glowOnly;
    m.renderOrder = isPlate ? 20 : 2;
    glow.mesh.renderOrder = isPlate ? 21 : 3;

    if (isPlate && hitObj) {
      projectGlowOntoMesh(m, hitObj, point, normal, baseSize);
    } else {
      m.position.copy(point).addScaledVector(normal, 0.0045);
      m.lookAt(_decalLook.copy(m.position).add(normal));
      m.scale.setScalar(baseSize);
      if (hitObj) {
        hitObj.updateMatrixWorld(true);
        m.updateMatrixWorld(true);
        hitObj.attach(m);
        glow.anchor = hitObj.worldToLocal(point.clone());
      }
    }

    glow.active = true;
    glow.isMetalTemp = true;
    glow.ownerKey = ownerKey;
    glow.temp = tempStep;
    glow.age = 0;
    glow.duration = glowDurSec;
    glow.intensity = glowIntensity;
    glow.baseScale = fixedScale;
    glow.mesh.visible = true;
    setGlowSize(glow, glow.baseScale);
    applyMetalTempVisual(glow);
  }

  function applyMetalTempVisual(glow) {
    const t = THREE.MathUtils.clamp(glow.temp, 0, 1);
    sampleHeatColor(t, _decalGlowCurColor);
    const brightness = glow.intensity * (0.45 + 1.45 * t * t);
    glow.mesh.material.color.copy(_decalGlowCurColor).multiplyScalar(brightness);
    const fadeIn = THREE.MathUtils.smoothstep(t, 0.01, 0.32);
    glow.mesh.material.opacity = fadeIn * 0.95;
  }

  // ==== SECTION: 环境 / 钢靶弹孔 ====
  function spawnHole(point, normal, hitObj, face) {
    const ud = hitObj && hitObj.userData ? hitObj.userData : null;
    if (ud?.armorPlate || ud?.isDummy) return;

    const surface = (ud && ud.surface) ? ud.surface : (Math.abs(normal.y) > 0.7 ? 'floor' : 'wall');
    const isSteelTarget = !ud?.isDummy && (surface === 'target' || surface === 'targetHead');
    const mat = decalMats[surface] || decalMats.wall;
    mat.opacity = getDecalSurfaceOpacity(surface);
    const baseSize = getDecalSurfaceSize(surface);

    const m = holes[holeIndex++ % HOLE_MAX];
    resetHoleSlot(m);
    m.material = mat;
    m.visible = true;
    m.renderOrder = 1;
    m.position.copy(point).addScaledVector(normal, 0.004);
    m.lookAt(_decalLook.copy(m.position).add(normal));
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.setScalar(baseSize * (0.85 + Math.random() * 0.33));

    if (ud?.isTarget || ud?.isCover) {
      hitObj.updateMatrixWorld(true);
      m.updateMatrixWorld(true);
      hitObj.attach(m);
    }

    if (isSteelTarget) {
      // 钢靶使用固定尺寸、升温累加的金属余热
      spawnMetalHeat(hitObj, hitObj, point, normal, baseSize, false);
      return;
    }

    const surfaceGlowEnabled =
      surface === 'floor' ? CONFIG.impact.decalGlowFloor !== false :
      surface === 'wall' ? CONFIG.impact.decalGlowWall !== false : false;
    const glowDurSec = THREE.MathUtils.clamp((CONFIG.impact.decalGlowDurationMs ?? 450) / 1000, 0, 3);
    if (CONFIG.impact.decalGlowEnabled && surfaceGlowEnabled && glowDurSec > 0.005) {
      const glow = m.userData.glow;
      glow.active = true;
      glow.isMetalTemp = false;
      glow.age = 0;
      glow.duration = glowDurSec;
      glow.intensity = THREE.MathUtils.clamp(CONFIG.impact.decalGlowIntensity ?? 1.6, 0.1, 5);
      glow.baseScale = THREE.MathUtils.clamp(CONFIG.impact.decalGlowSize ?? 0.55, 0.1, 1.5);
      glow.startColor.set(CONFIG.impact.decalGlowColorStart || '#fff0a8');
      glow.endColor.set(CONFIG.impact.decalGlowColorEnd || '#ff3800');
      glow.mesh.renderOrder = 2;
      glow.mesh.visible = true;
      setGlowSize(glow, glow.baseScale);
      glow.mesh.material.color.copy(glow.startColor).multiplyScalar(glow.intensity);
      glow.mesh.material.opacity = 1;
    }
  }

  // ==== SECTION: 素体血孔贴花 ====
  function spawnFleshDecal(point, normal, hitObj) {
    if (!hitObj) return;
    const m = holes[holeIndex++ % HOLE_MAX];
    resetHoleSlot(m);

    const isHead = !!hitObj.userData?.isHead;
    const baseSize = THREE.MathUtils.clamp(
      isHead ? (CONFIG.impact.decalHeadSize ?? 0.10) : (CONFIG.impact.decalTargetSize ?? 0.11),
      0.04, 0.4
    );
    const size = baseSize * (0.92 + Math.random() * 0.28);
    const geo = projectDecalOntoMesh(hitObj, point, normal, Math.random() * Math.PI * 2, size, 0.0005);
    m.geometry = geo;
    m.material = fleshHoleMat;
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.scale.setScalar(1);
    m.renderOrder = 2;
    m.visible = true;
    hitObj.add(m);
  }

  // ==== SECTION: 墙面 / 地面喷溅血渍对象池 ====
  const BLOOD_SPLAT_MAX = 64;
  const bloodSplats = [];
  let bloodSplatIdx = 0;
  const splatRaycaster = new THREE.Raycaster();
  splatRaycaster.far = 3.5;
  const _splatDir = new THREE.Vector3();
  const _splatNorm = new THREE.Vector3();
  const _splatOrigin = new THREE.Vector3();
  const _envTargets = [];

  for (let i = 0; i < BLOOD_SPLAT_MAX; i++) {
    const m = new THREE.Mesh(holeGeo, bloodSplatMats[0]);
    m.visible = false;
    m.renderOrder = 1;
    m.raycast = () => {};
    world.scene.add(m);
    bloodSplats.push(m);
  }

  function placeBloodSplat(hit) {
    const m = bloodSplats[bloodSplatIdx++ % BLOOD_SPLAT_MAX];
    if (m.parent !== world.scene) world.scene.add(m);
    _splatNorm.copy(hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0)).transformDirection(hit.object.matrixWorld).normalize();
    m.material = bloodSplatMats[Math.floor(Math.random() * bloodSplatMats.length)];
    m.position.copy(hit.point).addScaledVector(_splatNorm, 0.005 + (bloodSplatIdx % 4) * 0.0004);
    m.lookAt(_decalLook.copy(m.position).add(_splatNorm));
    m.rotateZ(Math.random() * Math.PI * 2);
    const scale = hit._splatScale || 0.34;
    m.scale.setScalar(scale);
    m.visible = true;
    if (hit.object.userData?.isCover) {
      hit.object.updateMatrixWorld(true);
      m.updateMatrixWorld(true);
      hit.object.attach(m);
    }
  }

  function spawnBloodSplatter(originPoint, rayDir, intensity = 1.0) {
    if (!CONFIG.impact.bloodSplatterEnabled) return;
    if (!originPoint || !rayDir) return;
    _envTargets.length = 0;
    for (let i = 0; i < world.collidables.length; i++) {
      const obj = world.collidables[i];
      if (!obj.visible) continue;
      const u = obj.userData;
      if (u?.isTarget || u?.armorPlate || u?.isDummy) continue;
      _envTargets.push(obj);
    }
    if (!_envTargets.length) return;

    const isHeavy = intensity > 1.3;
    const count = isHeavy ? 3 : 1;
    _splatOrigin.copy(originPoint);

    for (let i = 0; i < count; i++) {
      _splatDir.copy(rayDir).normalize();
      _splatDir.x += (Math.random() - 0.5) * 0.44;
      _splatDir.y += (Math.random() - 0.5) * 0.32;
      _splatDir.z += (Math.random() - 0.5) * 0.44;
      _splatDir.normalize();
      splatRaycaster.set(_splatOrigin, _splatDir);
      const hits = splatRaycaster.intersectObjects(_envTargets, false);
      if (hits.length) {
        const hit = hits[0];
        hit._splatScale = Math.min(0.78, (0.26 + Math.random() * 0.24) * Math.sqrt(intensity));
        placeBloodSplat(hit);
      }
    }

    // 地面喷溅（断肢/爆头必出，普通肉伤 45% 概率）
    if (isHeavy || Math.random() < 0.45) {
      _splatDir.copy(rayDir).normalize();
      _splatDir.x += (Math.random() - 0.5) * 0.5;
      _splatDir.z += (Math.random() - 0.5) * 0.5;
      _splatDir.y = -0.85 - Math.random() * 0.65;
      _splatDir.normalize();
      splatRaycaster.set(_splatOrigin, _splatDir);
      const hits = splatRaycaster.intersectObjects(_envTargets, false);
      if (hits.length) {
        const hit = hits[0];
        hit._splatScale = Math.min(0.78, (0.28 + Math.random() * 0.22) * Math.sqrt(intensity));
        placeBloodSplat(hit);
      }
    }
  }

  // ==== SECTION: 余热冷却与渐隐更新 ====
  function updateHoleGlows(dt) {
    for (const m of holes) {
      const glow = m.userData.glow;
      if (!glow || !glow.active) continue;

      if (glow.isMetalTemp) {
        const coolRate = 1.0 / Math.max(0.35, glow.duration * 2.4);
        glow.temp -= coolRate * dt;
        if (glow.temp <= 0.01) {
          glow.active = false;
          glow.isMetalTemp = false;
          glow.temp = 0;
          glow.ownerKey = null;
          glow.mesh.visible = false;
          glow.mesh.material.opacity = 0;
          continue;
        }
        applyMetalTempVisual(glow);
        continue;
      }

      glow.age += dt;
      const t = glow.age / glow.duration;
      if (t >= 1) {
        glow.active = false;
        glow.mesh.visible = false;
        continue;
      }
      const k = 1 - t;
      _decalGlowCurColor.lerpColors(glow.startColor, glow.endColor, Math.pow(t, 0.7));
      glow.mesh.material.color.copy(_decalGlowCurColor).multiplyScalar(glow.intensity);
      glow.mesh.material.opacity = k * k;
      setGlowSize(glow, glow.baseScale * (0.45 + 0.55 * k));
    }
  }

  function clearBloodSplatter() {
    for (const m of bloodSplats) {
      m.visible = false;
      if (m.parent !== world.scene) world.scene.add(m);
    }
    bloodSplatIdx = 0;
  }

  return {
    refreshDecalTextures,
    spawnHole,
    spawnMetalHeat,
    spawnFleshDecal,
    spawnBloodSplatter,
    clearBloodSplatter,
    updateHoleGlows
  };
}
