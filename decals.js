import { gradedPlate } from './plateDamage.js';
import { isVisorLens } from './visorDamage.js';
import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { CONFIG } from './config.js';

export function initDecals(ragdoll, world) {
  /* ---------------- 表面分级弹孔 Decal 对象池（地面 / 墙体 / 靶标） ---------------- */
  function makeDecalTexture(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64, cy = 64;

    if (kind === 'floor') {
      // 地面：深灰混凝土地板弹坑 + 浅灰粉尘晕 + 放射裂纹 + 碎屑点
      const dust = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
      dust.addColorStop(0, 'rgba(18, 20, 24, 0.92)');
      dust.addColorStop(0.26, 'rgba(148, 156, 166, 0.56)');
      dust.addColorStop(0.60, 'rgba(128, 136, 148, 0.24)');
      dust.addColorStop(1, 'rgba(120, 128, 138, 0)');
      ctx.fillStyle = dust;
      ctx.fillRect(0, 0, 128, 128);

      // 放射水泥裂纹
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

      // 浅灰碎屑飞溅点
      ctx.fillStyle = 'rgba(195, 202, 212, 0.72)';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.3;
        const r = 13 + ((i * 7) % 20);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.3 + (i % 3) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 中心深黑弹坑
      ctx.fillStyle = 'rgba(8, 9, 12, 0.96)';
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'wall') {
      // 墙体：浅白石膏/水泥墙崩裂剥落环 + 深炭黑弹坑 + 锯齿细裂纹
      const chip = ctx.createRadialGradient(cx, cy, 6, cx, cy, 56);
      chip.addColorStop(0, 'rgba(16, 18, 20, 0.95)');
      chip.addColorStop(0.28, 'rgba(64, 67, 72, 0.75)');
      chip.addColorStop(0.54, 'rgba(116, 118, 122, 0.34)');
      chip.addColorStop(1, 'rgba(120, 120, 120, 0)');
      ctx.fillStyle = chip;
      ctx.fillRect(0, 0, 128, 128);

      // 锯齿状墙皮剥落外圈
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

      // 墙面细裂纹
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

      // 中心深黑弹孔
      ctx.fillStyle = 'rgba(10, 11, 13, 0.98)';
      ctx.beginPath();
      ctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 钢靶躯干 / 头部：无裂纹，中心金属凹坑 + 周围泛炭黑烟熏晕（强度与半径均可调）
      const isHead = kind === 'targetHead';
      const scorch = THREE.MathUtils.clamp(
        isHead ? (CONFIG.impact.decalHeadScorch ?? 1.15) : (CONFIG.impact.decalTargetScorch ?? 1),
        0,
        2
      );
      const radiusMult = THREE.MathUtils.clamp(
        isHead ? (CONFIG.impact.decalHeadScorchRadius ?? 1) : (CONFIG.impact.decalTargetScorchRadius ?? 1),
        0.4,
        2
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

      // 中心无裂纹金属凹坑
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
    g.addColorStop(0.32, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.32)');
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

  const HOLE_MAX = 90;
  const holeGeo = new THREE.PlaneGeometry(1, 1);
  const holes = [];
  ragdoll.bindDummyHoles(holes);
  let holeIndex = 0;
  const _decalLook = new THREE.Vector3();
  const _decalGlowCurColor = new THREE.Color();
  for (let i = 0; i < HOLE_MAX; i++) {
    const m = new THREE.Mesh(holeGeo, decalMats.wall);
    m.visible = false;
    m.renderOrder = 1;
    const glowMat = new THREE.MeshBasicMaterial({
      map: decalGlowTexture,
      color: 0xfff0a8,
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

  // ==== SECTION: 甲片曲面投影与局部余热 ====
  // 分级甲片的单点贴花在耐久结算后生成。通用池仅承载短暂余晖。
  const glowOnly = new THREE.MeshBasicMaterial({visible:false});
  const hotRed = new THREE.Color(0xff1905);
  function projectPlate(m, hitObj, point, size) {
    const glow = m.userData.glow;
    const geo = new DecalGeometry(hitObj, point, m.rotation, new THREE.Vector3(size, size, .012));
    geo.applyMatrix4(hitObj.matrixWorld.clone().invert());
    m.geometry = glow.mesh.geometry = geo;
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.scale.setScalar(1);
    hitObj.add(m);
    glow.mesh.position.setScalar(0);
    glow.mesh.scale.setScalar(1);
    // 只缩放余晖的 UV，几何始终贴在甲面上。
    if (glow.mesh.material.map === decalGlowTexture) {
      const map = decalGlowTexture.clone();
      map.center.set(.5, .5);
      glow.mesh.material.map = map;
    }
    glow.anchor = hitObj.worldToLocal(point.clone());
  }

  function setGlowSize(glow, size) {
    if (glow.anchor) glow.mesh.material.map.repeat.setScalar(1 / Math.min(size, 1));
    else glow.mesh.scale.setScalar(size);
  }

  function collectHeat(plate, point, radius) {
    let heat = 0;
    for (const h of holes) {
      const g = h.userData.glow;
      if (!h.visible || !g.active || !g.metal || !g.anchor || h.parent.userData.armorPlate !== plate) continue;
      const distance = h.parent.localToWorld(g.anchor.clone()).distanceTo(point);
      if (distance >= radius) continue;
      heat += (1 + g.heat) * (1 - g.age / g.duration) * (1 - distance / radius);
      g.active = g.mesh.visible = false;
    }
    return Math.min(heat, 4);
  }

  function spawnHole(point, normal, hitObj, face) {
    if (isVisorLens(hitObj)) return;
    const m = holes[holeIndex++ % HOLE_MAX];
    const ud = hitObj && hitObj.userData ? hitObj.userData : null;
    const surface = (ud && ud.surface) ? ud.surface : (Math.abs(normal.y) > 0.7 ? 'floor' : 'wall');
    const mat = decalMats[surface] || (surface === 'flesh' ? decalMats.target : decalMats.wall);
    mat.opacity = getDecalSurfaceOpacity(surface);
    const baseSize = getDecalSurfaceSize(surface);
    const glow = m.userData.glow;
    if (m.geometry !== holeGeo) {
      m.geometry.dispose();
      m.geometry = glow.mesh.geometry = holeGeo;
      glow.anchor = null;
      glow.mesh.position.z = .001;
      glow.mesh.material.map.repeat.setScalar(1);
    }
    glow.heat = 0;

    // 复用前先回到 scene 根节点，避免上次 attach 到缩放过的靶标后残留局部变换
    if (m.parent !== world.scene) world.scene.add(m);
    m.material = mat;
    m.visible = true;
    m.position.copy(point).addScaledVector(normal, 0.004);
    m.lookAt(_decalLook.copy(m.position).add(normal));
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.setScalar(baseSize * (0.85 + Math.random() * 0.33));

    // 命中余晖圆点（支持所有材质，颜色热→冷渐变与时长可调）
    const plate = ud?.armorPlate;
    const group = gradedPlate(plate);
    if (group) m.material = glowOnly;
    if (plate) projectPlate(m, hitObj, point, m.scale.x);
    const surfaceGlowEnabled =
      surface === 'floor' ? CONFIG.impact.decalGlowFloor !== false :
      surface === 'wall' ? CONFIG.impact.decalGlowWall !== false :
      surface === 'target' ? CONFIG.impact.decalGlowTarget !== false :
      surface === 'targetHead' ? CONFIG.impact.decalGlowHead !== false : true;
    const glowDurSec = THREE.MathUtils.clamp((CONFIG.impact.decalGlowDurationMs ?? 450) / 1000, 0, 3);
    if (CONFIG.impact.decalGlowEnabled && surfaceGlowEnabled && glowDurSec > 0.005) {
      glow.active = false;
      glow.age = 0;
      glow.duration = glowDurSec;
      const material = Array.isArray(hitObj?.material) ? hitObj.material[face?.materialIndex ?? 0] : hitObj?.material;
      glow.metal = group ? group.startsWith('MAT_ALLOY') : plate && material?.metalness > 0 && !plate.name.includes('亚克力');
      if (glow.metal) {
        glow.heat = collectHeat(plate, point, baseSize * .35);
        glow.duration += glow.heat * 1.15;
      }
      glow.active = true;
      glow.intensity = THREE.MathUtils.clamp(CONFIG.impact.decalGlowIntensity ?? 1.6, 0.1, 5);
      glow.baseScale = THREE.MathUtils.clamp(CONFIG.impact.decalGlowSize ?? 0.55, 0.1, 1.5);
      glow.startColor.set(CONFIG.impact.decalGlowColorStart || '#fff0a8');
      glow.endColor.set(CONFIG.impact.decalGlowColorEnd || '#ff3800');
      glow.mesh.renderOrder = group ? 20 : 2;
      glow.mesh.visible = true;
      setGlowSize(glow, glow.baseScale);
      glow.mesh.material.color.copy(glow.startColor).multiplyScalar(glow.intensity);
      glow.mesh.material.opacity = 1;
    } else {
      glow.active = false;
      glow.mesh.visible = false;
    }

    // 命中静态/移动靶标或掩体时附着到目标网格，使弹孔跟随移动或随掩体隐藏
    if (!plate && (ud?.isTarget || ud?.isCover)) {
      hitObj.updateMatrixWorld(true);
      m.updateMatrixWorld(true);
      hitObj.attach(m);
    }
  }

  function updateHoleGlows(dt) {
    for (const m of holes) {
      const glow = m.userData.glow;
      if (!glow || !glow.active) continue;
      glow.age += dt;
      const t = glow.age / glow.duration;
      if (t >= 1) {
        glow.active = false;
        glow.mesh.visible = false;
        continue;
      }
      const k = 1 - t;
      const heat = glow.heat;
      const spread = 1 - Math.exp(-glow.age * 7);
      _decalGlowCurColor.lerpColors(glow.startColor, glow.endColor, Math.pow(t, 0.7));
      if (heat) _decalGlowCurColor.lerp(hotRed, Math.min(1, heat) * spread);
      glow.mesh.material.color.copy(_decalGlowCurColor).multiplyScalar(glow.intensity);
      glow.mesh.material.opacity = Math.pow(k, 2 / (1 + heat));
      setGlowSize(glow, glow.baseScale * (0.45 + 0.55 * k + heat * .52 * spread));
    }
  }

  return {
    refreshDecalTextures, spawnHole, updateHoleGlows
  };
}
