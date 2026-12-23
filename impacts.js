import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initImpacts(world, effects) {
  // ==== SECTION: 世界空间写实受击与破坏粒子纹理 ====
  function makeSparkStreakTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');
    // 头部炽热白亮，尾部精细拉丝渐隐
    const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
    hGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    hGrad.addColorStop(0.32, 'rgba(255,255,255,0.38)');
    hGrad.addColorStop(0.46, 'rgba(255,255,255,1.0)');
    hGrad.addColorStop(0.54, 'rgba(255,255,255,1.0)');
    hGrad.addColorStop(0.68, 'rgba(255,255,255,0.38)');
    hGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 64, 128);

    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 128);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    vGrad.addColorStop(0.10, 'rgba(255,255,255,1.0)');
    vGrad.addColorStop(0.36, 'rgba(255,255,255,0.88)');
    vGrad.addColorStop(0.76, 'rgba(255,255,255,0.32)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 64, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeContactFlashTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64, cy = 64;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.14, 'rgba(255,246,210,0.96)');
    g.addColorStop(0.38, 'rgba(255,178,76,0.44)');
    g.addColorStop(0.70, 'rgba(255,112,24,0.12)');
    g.addColorStop(1.0, 'rgba(255,90,10,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(255,248,225,0.82)';
    ctx.lineCap = 'round';
    const rays = 6;
    for (let i = 0; i < rays; i++) {
      const ang = (i * Math.PI) / rays + (i % 2 ? 0.19 : -0.07);
      const len = i % 2 === 0 ? 58 : 42;
      ctx.lineWidth = i % 2 === 0 ? 3.2 : 1.9;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeDebrisTexture(kind) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    if (kind === 'chip') {
      // 锋利不规则多边形金属/陶瓷/玻璃碎屑
      ctx.beginPath();
      ctx.moveTo(18, 10);
      ctx.lineTo(50, 18);
      ctx.lineTo(54, 44);
      ctx.lineTo(30, 56);
      ctx.lineTo(10, 38);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'cloth') {
      // 撕裂布条 / 凯夫拉毛边纤维
      ctx.beginPath();
      ctx.moveTo(6, 26);
      ctx.quadraticCurveTo(24, 14, 58, 22);
      ctx.lineTo(52, 34);
      ctx.quadraticCurveTo(36, 48, 8, 38);
      ctx.closePath();
      ctx.fill();
    } else {
      // 刚性细长复合纤维丝 / 刺片
      ctx.beginPath();
      ctx.moveTo(4, 30);
      ctx.lineTo(30, 22);
      ctx.lineTo(60, 31);
      ctx.lineTo(32, 39);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeBloodDropTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 24, 2, 32, 32, 28);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.48, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.45)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 32, 18, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const sparkStreakTex = makeSparkStreakTexture();
  const contactFlashTex = makeContactFlashTexture();
  const debrisTexChip = makeDebrisTexture('chip');
  const debrisTexCloth = makeDebrisTexture('cloth');
  const debrisTexStrand = makeDebrisTexture('strand');
  const bloodDropTex = makeBloodDropTexture();
  const mistTextures = effects.smokeTextures;

  // ==== SECTION: 扩容粒子对象池（320 火花 / 240 碎屑 / 96 粉尘血雾 / 28 闪光） ====
  const sparkPool = [];
  const debrisPool = [];
  const mistPool = [];
  const flashPool = [];

  const quadGeo = new THREE.PlaneGeometry(1, 1);
  const _impCamPos = new THREE.Vector3();
  const _impDir = new THREE.Vector3();
  const _impView = new THREE.Vector3();
  const _impRight = new THREE.Vector3();
  const _impNorm = new THREE.Vector3();
  const _impBasis = new THREE.Matrix4();
  const _impUp = new THREE.Vector3(0, 1, 0);
  const _impRefl = new THREE.Vector3();
  const _impBaseDir = new THREE.Vector3();
  const _impTan1 = new THREE.Vector3();
  const _impTan2 = new THREE.Vector3();
  const _impPos = new THREE.Vector3();
  const _impColor = new THREE.Color();

  for (let i = 0; i < 320; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: sparkStreakTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(quadGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 4;
    if (world.TRACER_LAYER != null) mesh.layers.enable(world.TRACER_LAYER);
    world.scene.add(mesh);
    sparkPool.push({
      mesh,
      active: false,
      age: 0,
      life: 0.25,
      gravity: 16,
      drag: 1.5,
      bounce: 0.45,
      friction: 0.74,
      baseW: 0.015,
      baseL: 0.22,
      opacity0: 1,
      intensity: 1.25,
      cStart: new THREE.Color(0xfffbe0),
      cMid: new THREE.Color(0xff9a28),
      cEnd: new THREE.Color(0xc22204),
      vel: new THREE.Vector3()
    });
  }

  for (let i = 0; i < 240; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: debrisTexChip,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(quadGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 3;
    world.scene.add(mesh);
    debrisPool.push({
      mesh,
      active: false,
      age: 0,
      life: 0.65,
      gravity: 14,
      drag: 2.0,
      bounce: 0.3,
      friction: 0.65,
      baseW: 0.025,
      baseL: 0.035,
      opacity0: 0.95,
      alignToVel: false,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      vel: new THREE.Vector3()
    });
  }

  for (let i = 0; i < 96; i++) {
    const mat = new THREE.SpriteMaterial({
      map: mistTextures[i % mistTextures.length],
      color: 0xd0d5dc,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 2;
    world.scene.add(sprite);
    mistPool.push({
      sprite,
      active: false,
      age: 0,
      life: 0.42,
      size0: 0.1,
      size1: 0.45,
      opacity0: 0.45,
      drag: 4.5,
      lift: 0.18,
      spin: 0,
      vel: new THREE.Vector3()
    });
  }

  for (let i = 0; i < 28; i++) {
    const mat = new THREE.SpriteMaterial({
      map: contactFlashTex,
      color: 0xffd478,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 5;
    world.scene.add(sprite);
    flashPool.push({
      sprite,
      active: false,
      age: 0,
      life: 0.045,
      size0: 0.36,
      opacity0: 1,
      bloomed: false
    });
  }

  // ==== SECTION: 辅助函数 ====
  function acquirePoolItem(pool) {
    let slot = pool.find((q) => !q.active);
    if (!slot) slot = pool.reduce((a, b) => (a.age > b.age ? a : b), pool[0]);
    return slot;
  }

  function buildSurfaceBasis(normal) {
    const ref = Math.abs(normal.y) < 0.9 ? _impUp : _impRight.set(1, 0, 0);
    _impTan1.crossVectors(normal, ref).normalize();
    _impTan2.crossVectors(normal, _impTan1).normalize();
  }

  function keepVelAboveSurface(vel, normal, minNormalSpeed = 0.25) {
    const vn = vel.dot(normal);
    if (vn < minNormalSpeed) {
      vel.addScaledVector(normal, -2 * vn + minNormalSpeed);
    }
  }

  function prepareBasis(point, normal, rayDir) {
    const dirLerp = THREE.MathUtils.clamp(CONFIG.impact.particleDirLerp ?? 0.45, 0, 1);
    const surfNorm = _impNorm.copy(normal).normalize();
    if (surfNorm.dot(rayDir) > 0) surfNorm.negate();
    _impPos.copy(point).addScaledVector(surfNorm, 0.015);

    _impRefl.copy(rayDir).normalize().reflect(surfNorm).normalize();
    const cosAng = THREE.MathUtils.clamp(surfNorm.dot(_impRefl), -1, 1);
    const reflAngle = Math.acos(cosAng);
    if (reflAngle > 1e-4 && dirLerp > 0) {
      _impTan1.crossVectors(surfNorm, _impRefl).normalize();
      _impBaseDir.copy(surfNorm).applyAxisAngle(_impTan1, reflAngle * dirLerp).normalize();
    } else {
      _impBaseDir.copy(surfNorm);
    }
    buildSurfaceBasis(_impBaseDir);
    return surfNorm;
  }

  function emitFlash(colorHex, size, life, opacity, enableBloom) {
    const fl = acquirePoolItem(flashPool);
    fl.active = true;
    fl.age = 0;
    fl.life = life;
    fl.size0 = size;
    fl.opacity0 = opacity;
    fl.bloomed = !!enableBloom;
    fl.sprite.material.color.setHex(colorHex);
    fl.sprite.material.rotation = Math.random() * Math.PI * 2;
    fl.sprite.position.copy(_impPos);
    fl.sprite.scale.set(size, size, 1);
    fl.sprite.material.opacity = opacity;
    if (world.TRACER_LAYER != null) {
      if (enableBloom) fl.sprite.layers.enable(world.TRACER_LAYER);
      else fl.sprite.layers.disable(world.TRACER_LAYER);
    }
    fl.sprite.visible = true;
  }

  function emitSparks(surfNorm, count, opts) {
    const scale = THREE.MathUtils.clamp(CONFIG.impact.particleScale ?? 1, 0.2, 2.5);
    const {
      spread = 0.58,
      speedMin = 6,
      speedMax = 15,
      lifeMin = 0.18,
      lifeMax = 0.42,
      wMin = 0.012,
      wMax = 0.022,
      lMin = 0.16,
      lMax = 0.34,
      gravity = 16,
      drag = 1.4,
      bounce = 0.48,
      friction = 0.72,
      intensity = 1.25,
      cStart = 0xfffce6,
      cMid = 0xff9d2e,
      cEnd = 0xbf2004,
      radial = false
    } = opts;

    for (let i = 0; i < count; i++) {
      const sp = acquirePoolItem(sparkPool);
      sp.active = true;
      sp.age = 0;
      sp.life = lifeMin + Math.random() * (lifeMax - lifeMin);
      sp.gravity = gravity;
      sp.drag = drag;
      sp.bounce = bounce + (Math.random() - 0.5) * 0.12;
      sp.friction = friction;
      sp.baseW = (wMin + Math.random() * (wMax - wMin)) * scale;
      sp.baseL = (lMin + Math.random() * (lMax - lMin)) * scale;
      sp.opacity0 = 1.0;
      sp.intensity = intensity;
      sp.cStart.setHex(cStart);
      sp.cMid.setHex(cMid);
      sp.cEnd.setHex(cEnd);

      const spd = (speedMin + Math.random() * (speedMax - speedMin)) * (0.72 + 0.28 * scale);
      if (radial) {
        sp.vel.set(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize().multiplyScalar(spd);
      } else {
        const a = Math.random() * Math.PI * 2;
        // 偏外圈分布营造爆裂伞面感（参考原子之心/Cube）
        const r = Math.pow(Math.random(), 0.72) * spread;
        sp.vel.copy(_impBaseDir)
          .addScaledVector(_impTan1, Math.cos(a) * r)
          .addScaledVector(_impTan2, Math.sin(a) * r)
          .normalize()
          .multiplyScalar(spd);
        keepVelAboveSurface(sp.vel, surfNorm, 0.35);
      }
      sp.mesh.position.copy(_impPos);
      sp.mesh.material.color.copy(sp.cStart).multiplyScalar(sp.intensity);
      sp.mesh.material.opacity = sp.opacity0;
      sp.mesh.visible = true;
    }
  }

  function emitDebris(surfNorm, count, opts) {
    const scale = THREE.MathUtils.clamp(CONFIG.impact.particleScale ?? 1, 0.2, 2.5);
    const {
      tex = debrisTexChip,
      colors = [0x888888],
      spread = 0.65,
      speedMin = 2.0,
      speedMax = 6.0,
      lifeMin = 0.35,
      lifeMax = 0.85,
      wMin = 0.018,
      wMax = 0.036,
      aspectMin = 1.0,
      aspectMax = 2.0,
      gravity = 15,
      drag = 1.8,
      bounce = 0.28,
      friction = 0.65,
      opacity = 0.95,
      alignToVel = false,
      dirOverride = null,
      radial = false
    } = opts;

    const baseDir = dirOverride || _impBaseDir;
    for (let i = 0; i < count; i++) {
      const db = acquirePoolItem(debrisPool);
      db.active = true;
      db.age = 0;
      db.life = lifeMin + Math.random() * (lifeMax - lifeMin);
      db.gravity = gravity;
      db.drag = drag;
      db.bounce = bounce;
      db.friction = friction;
      const w = (wMin + Math.random() * (wMax - wMin)) * scale;
      db.baseW = w;
      db.baseL = w * (aspectMin + Math.random() * (aspectMax - aspectMin));
      db.opacity0 = opacity;
      db.alignToVel = alignToVel;
      db.spinX = (Math.random() - 0.5) * 18;
      db.spinY = (Math.random() - 0.5) * 18;
      db.spinZ = (Math.random() - 0.5) * 20;

      const spd = (speedMin + Math.random() * (speedMax - speedMin)) * (0.75 + 0.25 * scale);
      if (radial) {
        db.vel.set(Math.random() - 0.5, Math.random() * 0.85 - 0.1, Math.random() - 0.5).normalize().multiplyScalar(spd);
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * spread;
        db.vel.copy(baseDir)
          .addScaledVector(_impTan1, Math.cos(a) * r)
          .addScaledVector(_impTan2, Math.sin(a) * r)
          .normalize()
          .multiplyScalar(spd);
        if (!dirOverride) keepVelAboveSurface(db.vel, surfNorm, 0.25);
      }
      db.mesh.position.copy(_impPos);
      db.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      db.mesh.scale.set(db.baseW, db.baseL, 1);
      db.mesh.material.map = tex;
      db.mesh.material.color.setHex(colors[Math.floor(Math.random() * colors.length)]);
      db.mesh.material.opacity = db.opacity0;
      db.mesh.visible = true;
    }
  }

  function emitMist(surfNorm, count, opts) {
    const scale = THREE.MathUtils.clamp(CONFIG.impact.particleScale ?? 1, 0.2, 2.5);
    const {
      colors = [0xd8dde4],
      size0 = 0.09,
      size1 = 0.42,
      lifeMin = 0.28,
      lifeMax = 0.52,
      opacity = 0.42,
      speedMin = 0.8,
      speedMax = 2.0,
      drag = 4.2,
      lift = 0.18,
      spread = 0.42,
      dirOverride = null
    } = opts;
    const baseDir = dirOverride || _impBaseDir;

    for (let i = 0; i < count; i++) {
      const d = acquirePoolItem(mistPool);
      d.active = true;
      d.age = 0;
      d.life = lifeMin + Math.random() * (lifeMax - lifeMin);
      d.size0 = size0 * scale;
      d.size1 = size1 * (0.82 + Math.random() * 0.36) * scale;
      d.opacity0 = opacity;
      d.drag = drag;
      d.lift = lift;
      d.spin = (Math.random() - 0.5) * 2.4;

      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      d.vel.copy(baseDir)
        .addScaledVector(_impTan1, Math.cos(a) * r)
        .addScaledVector(_impTan2, Math.sin(a) * r)
        .normalize()
        .multiplyScalar(spd);
      if (!dirOverride) keepVelAboveSurface(d.vel, surfNorm, 0.15);
      d.vel.y += 0.18;

      d.sprite.material.map = mistTextures[Math.floor(Math.random() * mistTextures.length)];
      d.sprite.material.color.setHex(colors[Math.floor(Math.random() * colors.length)]);
      d.sprite.material.rotation = Math.random() * Math.PI * 2;
      d.sprite.position.copy(_impPos);
      d.sprite.scale.set(d.size0, d.size0, 1);
      d.sprite.material.opacity = d.opacity0;
      d.sprite.visible = true;
    }
  }

  // ==== SECTION: 分材质护甲命中特效 ====
  const getSparkScale = () => THREE.MathUtils.clamp(CONFIG.impact.impactSparkScale ?? 0.5, 0, 2.5);

  function emitMetalSparksPreset(surfNorm, isHeavy, isHead, isBlocked) {
    const mult = (isHead ? 1.25 : 1.0) * (isBlocked ? 1.15 : 1.0);
    const sparkScale = getSparkScale();
    if (isHeavy) {
      // Lv4 合金板 / T5 头盔 / 钢靶爆头：参考《原子之心/Cube》写实弹跳火星雨
      emitFlash(0xfff4c8, 0.56 * mult, 0.055, 1.0, true);
      const sparkCount = Math.round((36 + Math.random() * 12) * mult * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 0.72, speedMin: 7.5, speedMax: 19.5, lifeMin: 0.22, lifeMax: 0.52,
          wMin: 0.013, wMax: 0.025, lMin: 0.22, lMax: 0.44,
          gravity: 16.5, drag: 1.25, bounce: 0.48, friction: 0.75,
          intensity: 1.38, cStart: 0xfffce6, cMid: 0xff9420, cEnd: 0xb81a02
        });
      }
      emitDebris(surfNorm, 10 + Math.floor(Math.random() * 6), {
        tex: debrisTexChip, colors: [0xd8e0ea, 0x9aa2ad, 0xc28a58, 0x626a75],
        spread: 0.76, speedMin: 4.5, speedMax: 11.0, lifeMin: 0.35, lifeMax: 0.78,
        wMin: 0.012, wMax: 0.024, aspectMin: 1.2, aspectMax: 2.2,
        gravity: 16, drag: 1.3, bounce: 0.42
      });
      emitMist(surfNorm, 2, {
        colors: [0xd8dce2, 0xbec2c8], size0: 0.10, size1: 0.38, opacity: 0.28,
        lifeMin: 0.24, lifeMax: 0.40
      });
    } else {
      // Lv2 金属板 / 钢靶躯干
      emitFlash(0xffe092, 0.42 * mult, 0.044, 0.96, true);
      const sparkCount = Math.round((24 + Math.random() * 10) * mult * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 0.62, speedMin: 6.0, speedMax: 15.5, lifeMin: 0.18, lifeMax: 0.42,
          wMin: 0.012, wMax: 0.021, lMin: 0.17, lMax: 0.34,
          gravity: 15.5, drag: 1.4, bounce: 0.44, friction: 0.72,
          intensity: 1.24, cStart: 0xfff6d4, cMid: 0xff9c2c, cEnd: 0xb82204
        });
      }
      emitDebris(surfNorm, 8 + Math.floor(Math.random() * 5), {
        tex: debrisTexChip, colors: [0xcad2dc, 0x808791, 0xb27b4e],
        spread: 0.66, speedMin: 3.8, speedMax: 9.2, lifeMin: 0.32, lifeMax: 0.68,
        wMin: 0.011, wMax: 0.021, aspectMin: 1.2, aspectMax: 2.0,
        gravity: 15.5, drag: 1.5, bounce: 0.38
      });
      emitMist(surfNorm, 1, {
        colors: [0xd0d4dc], size0: 0.09, size1: 0.30, opacity: 0.25,
        lifeMin: 0.22, lifeMax: 0.34
      });
    }
  }

  function emitSecondaryArmorSparks(surfNorm, isHead, isBlocked) {
    const mult = (isHead ? 1.25 : 1.0) * (isBlocked ? 1.15 : 1.0);
    // 非凯夫拉其他护甲：火花量为金属类的一半
    const count = Math.round((12 + Math.random() * 5) * mult * getSparkScale());
    if (count <= 0) return;
    emitSparks(surfNorm, count, {
      spread: 0.56, speedMin: 5.8, speedMax: 13.8, lifeMin: 0.14, lifeMax: 0.32,
      wMin: 0.010, wMax: 0.017, lMin: 0.14, lMax: 0.28,
      gravity: 15, drag: 1.6, bounce: 0.40, friction: 0.72,
      intensity: 1.18, cStart: 0xfff8dc, cMid: 0xffa034, cEnd: 0xb02204
    });
  }

  function spawnArmorImpactVfx(point, normal, rayDir, materialGroup, hitState, isHead = false) {
    if (!CONFIG.impact.particlesEnabled) return;
    const surfNorm = prepareBasis(point, normal, rayDir);
    const isBlocked = hitState === 'BLOCKED';

    if (materialGroup === 'MAT_METAL') {
      emitMetalSparksPreset(surfNorm, false, isHead, isBlocked);
    } else if (materialGroup === 'MAT_ALLOY') {
      emitMetalSparksPreset(surfNorm, true, isHead, isBlocked);
    } else if (materialGroup === 'MAT_KEVLAR') {
      // Lv1 纯凯夫拉：无火花，布料纤维碎屑与灰尘加倍（2×），血迹由 spawnBloodVfx 独立触发
      emitFlash(0xffe0b8, 0.14, 0.022, 0.42, false);
      emitDebris(surfNorm, 20 + Math.floor(Math.random() * 14), {
        tex: debrisTexCloth, colors: [0xc2aa68, 0x9c864e, 0x3a3d42, 0x56524b],
        spread: 0.72, speedMin: 1.8, speedMax: 4.8, lifeMin: 0.42, lifeMax: 0.95,
        wMin: 0.018, wMax: 0.036, aspectMin: 1.4, aspectMax: 2.6,
        gravity: 7.5, drag: 4.2, bounce: 0.12
      });
      emitMist(surfNorm, 4 + Math.floor(Math.random() * 4), {
        colors: [0x9e988c, 0x7e7c76], size0: 0.10, size1: 0.38, opacity: 0.38,
        lifeMin: 0.30, lifeMax: 0.52, speedMin: 0.7, speedMax: 1.7
      });
    } else if (materialGroup === 'MAT_CERAMIC') {
      // Lv3 陶瓷片：金属一半火花 + 加倍（2×）包布/陶瓷碎屑与白粉尘
      emitFlash(0xf4f0e4, 0.22, 0.028, 0.58, false);
      emitSecondaryArmorSparks(surfNorm, isHead, isBlocked);
      emitDebris(surfNorm, 8 + Math.floor(Math.random() * 6), {
        tex: debrisTexCloth, colors: [0x3c4044, 0x26292e],
        spread: 0.65, speedMin: 2.0, speedMax: 5.0, lifeMin: 0.42, lifeMax: 0.85,
        wMin: 0.018, wMax: 0.034, aspectMin: 1.5, aspectMax: 2.4,
        gravity: 8.5, drag: 3.8, bounce: 0.14
      });
      emitDebris(surfNorm, 24 + Math.floor(Math.random() * 14), {
        tex: debrisTexChip, colors: [0xf4f4f0, 0xe2e2dc, 0xc8c8c0],
        spread: 0.72, speedMin: 3.2, speedMax: 8.6, lifeMin: 0.36, lifeMax: 0.82,
        wMin: 0.014, wMax: 0.030, aspectMin: 1.0, aspectMax: 1.7,
        gravity: 16, drag: 1.5, bounce: 0.32
      });
      emitMist(surfNorm, 6 + Math.floor(Math.random() * 4), {
        colors: [0xf4f4ee, 0xe4e3dc], size0: 0.12, size1: 0.56, opacity: 0.62,
        lifeMin: 0.42, lifeMax: 0.78, speedMin: 0.8, speedMax: 2.2, drag: 3.4, lift: 0.10
      });
    } else if (materialGroup === 'MAT_COMPOSITE') {
      // Lv5 高强度复合纤维（T5 身体）：金属一半火花 + 加倍（2×）纤维丝与深灰粉尘
      emitFlash(0xffe8c2, 0.28, 0.034, 0.78, true);
      emitSecondaryArmorSparks(surfNorm, isHead, isBlocked);
      emitDebris(surfNorm, 24 + Math.floor(Math.random() * 14), {
        tex: debrisTexStrand, colors: [0x2c3036, 0x484e56, 0xbec2c8, 0x8e9399],
        spread: 0.68, speedMin: 2.6, speedMax: 7.4, lifeMin: 0.38, lifeMax: 0.85,
        wMin: 0.012, wMax: 0.022, aspectMin: 2.4, aspectMax: 4.5,
        gravity: 10.5, drag: 3.0, bounce: 0.18
      });
      emitMist(surfNorm, 4, {
        colors: [0x6e737a, 0x4d5258], size0: 0.10, size1: 0.38, opacity: 0.40,
        lifeMin: 0.28, lifeMax: 0.48
      });
    } else if (materialGroup === 'MAT_VISOR') {
      // 亚克力面罩：金属一半火花 + 冰白/浅青玻璃碎片
      emitFlash(0xeef8ff, 0.24, 0.032, 0.74, true);
      emitSecondaryArmorSparks(surfNorm, isHead, isBlocked);
      emitDebris(surfNorm, 10 + Math.floor(Math.random() * 7), {
        tex: debrisTexChip, colors: [0xe6f8ff, 0xbce6f5, 0xffffff, 0x88b8cc],
        spread: 0.72, speedMin: 3.4, speedMax: 8.8, lifeMin: 0.35, lifeMax: 0.78,
        wMin: 0.014, wMax: 0.030, aspectMin: 1.1, aspectMax: 2.1,
        gravity: 15.5, drag: 1.3, bounce: 0.38, opacity: 0.78
      });
    } else {
      emitMetalSparksPreset(surfNorm, false, isHead, isBlocked);
    }
  }

  // ==== SECTION: 破甲爆发粒子（叠加在实体拆甲碎块上） ====
  function spawnArmorBreakVfx(point, normal, rayDir, materialGroup) {
    if (!CONFIG.impact.particlesEnabled) return;
    const surfNorm = prepareBasis(point, normal, rayDir);
    const sparkScale = getSparkScale();

    if (materialGroup === 'MAT_METAL' || materialGroup === 'MAT_ALLOY') {
      const isHeavy = materialGroup === 'MAT_ALLOY';
      emitFlash(0xfff6d2, isHeavy ? 0.68 : 0.52, 0.075, 1.0, true);
      const sparkCount = Math.round((20 + Math.random() * 11) * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 1.0, speedMin: 5.5, speedMax: 16.0, lifeMin: 0.26, lifeMax: 0.60,
          wMin: 0.014, wMax: 0.026, lMin: 0.20, lMax: 0.42,
          gravity: 16, drag: 1.2, bounce: 0.50, intensity: 1.38, radial: true
        });
      }
      emitDebris(surfNorm, 16 + Math.floor(Math.random() * 9), {
        tex: debrisTexChip, colors: [0xd4dce6, 0x7e8590, 0xba8454, 0x4b5159],
        speedMin: 3.2, speedMax: 9.0, lifeMin: 0.55, lifeMax: 1.15,
        wMin: 0.020, wMax: 0.044, aspectMin: 1.1, aspectMax: 2.2,
        gravity: 16, drag: 1.2, bounce: 0.40, radial: true
      });
    } else if (materialGroup === 'MAT_KEVLAR') {
      emitDebris(surfNorm, 48 + Math.floor(Math.random() * 18), {
        tex: debrisTexCloth, colors: [0xc8b26e, 0x9b854b, 0x36393e, 0x5c5850],
        speedMin: 2.2, speedMax: 6.2, lifeMin: 0.55, lifeMax: 1.25,
        wMin: 0.026, wMax: 0.056, aspectMin: 1.4, aspectMax: 2.8,
        gravity: 6.8, drag: 4.0, bounce: 0.12, radial: true
      });
      emitMist(surfNorm, 8, {
        colors: [0xa6a092, 0x7f7c75], size0: 0.14, size1: 0.62, opacity: 0.48,
        lifeMin: 0.40, lifeMax: 0.72, speedMin: 0.8, speedMax: 2.2, spread: 0.9
      });
    } else if (materialGroup === 'MAT_CERAMIC') {
      const sparkCount = Math.round((10 + Math.random() * 5) * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 0.9, speedMin: 5.0, speedMax: 12.0, lifeMin: 0.16, lifeMax: 0.32,
          wMin: 0.011, wMax: 0.018, lMin: 0.15, lMax: 0.28, intensity: 1.2, radial: true
        });
      }
      emitDebris(surfNorm, 56 + Math.floor(Math.random() * 18), {
        tex: debrisTexChip, colors: [0xf6f6f0, 0xe0dfd8, 0xc4c3ba, 0x404448],
        speedMin: 3.0, speedMax: 8.8, lifeMin: 0.50, lifeMax: 1.15,
        wMin: 0.020, wMax: 0.048, aspectMin: 1.0, aspectMax: 1.9,
        gravity: 16, drag: 1.3, bounce: 0.34, radial: true
      });
      emitMist(surfNorm, 10 + Math.floor(Math.random() * 4), {
        colors: [0xf5f5ef, 0xe3e2da], size0: 0.16, size1: 0.78, opacity: 0.70,
        lifeMin: 0.55, lifeMax: 1.05, speedMin: 0.9, speedMax: 2.8, drag: 2.8, spread: 1.0
      });
    } else if (materialGroup === 'MAT_COMPOSITE') {
      const sparkCount = Math.round((10 + Math.random() * 5) * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 0.9, speedMin: 5.0, speedMax: 12.0, lifeMin: 0.16, lifeMax: 0.32,
          wMin: 0.011, wMax: 0.018, lMin: 0.15, lMax: 0.28, intensity: 1.2, radial: true
        });
      }
      emitDebris(surfNorm, 44 + Math.floor(Math.random() * 14), {
        tex: debrisTexStrand, colors: [0x2a2e34, 0x4e545c, 0xc8ccd2, 0x868c94],
        speedMin: 2.8, speedMax: 7.8, lifeMin: 0.50, lifeMax: 1.10,
        wMin: 0.016, wMax: 0.032, aspectMin: 2.2, aspectMax: 4.2,
        gravity: 10.5, drag: 2.6, bounce: 0.20, radial: true
      });
      emitMist(surfNorm, 6, {
        colors: [0x5c626a, 0x3e434a], size0: 0.14, size1: 0.58, opacity: 0.48,
        lifeMin: 0.38, lifeMax: 0.68, speedMin: 0.8, speedMax: 2.0, spread: 0.9
      });
    } else if (materialGroup === 'MAT_VISOR') {
      const sparkCount = Math.round((10 + Math.random() * 5) * sparkScale);
      if (sparkCount > 0) {
        emitSparks(surfNorm, sparkCount, {
          spread: 0.9, speedMin: 4.5, speedMax: 10.5, lifeMin: 0.14, lifeMax: 0.26,
          intensity: 1.05, radial: true
        });
      }
      emitDebris(surfNorm, 26 + Math.floor(Math.random() * 9), {
        tex: debrisTexChip, colors: [0xebf9ff, 0xbde8f8, 0xffffff, 0x84b6ca],
        speedMin: 3.0, speedMax: 9.2, lifeMin: 0.48, lifeMax: 1.08,
        wMin: 0.018, wMax: 0.042, aspectMin: 1.1, aspectMax: 2.2,
        gravity: 15.5, drag: 1.2, bounce: 0.38, opacity: 0.80, radial: true
      });
    }
  }

  // ==== SECTION: 血雾 / 血滴 / 血块粒子（击穿、直击、断肢、爆头） ====
  function spawnBloodVfx(point, normal, rayDir, opts = {}) {
    if (!CONFIG.impact.particlesEnabled) return;
    const { isHead = false, isHeadShatter = false, isLimbBreak = false } = opts;
    const surfNorm = prepareBasis(point, normal, rayDir);
    const isBreak = isHeadShatter || isLimbBreak;
    const mult = isBreak ? 2.1 : (isHead ? 1.45 : 1.0);

    // 1. 动脉血雾云团（入口微雾 + 出口喷雾）
    const mistCount = isBreak ? (6 + Math.floor(Math.random() * 4)) : (2 + Math.floor(Math.random() * 2));
    emitMist(surfNorm, mistCount, {
      colors: [0x82060a, 0xa80d12, 0x560306],
      size0: isBreak ? 0.18 : 0.10,
      size1: isBreak ? 0.92 : (isHead ? 0.56 : 0.44),
      opacity: isBreak ? 0.78 : 0.62,
      lifeMin: 0.32, lifeMax: isBreak ? 0.78 : 0.52,
      speedMin: 1.0, speedMax: isBreak ? 3.2 : 2.1,
      drag: 3.8, lift: -0.05, spread: isBreak ? 0.95 : 0.48,
      dirOverride: isBreak ? undefined : rayDir
    });

    // 2. 高速血滴拉丝（部分顺弹道穿出，部分沿法线反溅）
    const dropCount = isBreak
      ? (36 + Math.floor(Math.random() * 15))
      : Math.round((14 + Math.floor(Math.random() * 9)) * (isHead ? 1.35 : 1.0));
    const exitCount = Math.round(dropCount * 0.62);
    const backCount = dropCount - exitCount;

    emitDebris(surfNorm, exitCount, {
      tex: bloodDropTex, colors: [0x9e080c, 0x7a0407, 0xb81014],
      spread: isBreak ? 1.05 : 0.52,
      speedMin: 3.5 * mult * 0.7, speedMax: 9.5 * mult * 0.75,
      lifeMin: 0.24, lifeMax: 0.58,
      wMin: 0.014, wMax: 0.026, aspectMin: 1.8, aspectMax: 3.6,
      gravity: 14, drag: 1.2, bounce: 0.08, opacity: 0.92,
      alignToVel: true, dirOverride: rayDir, radial: isBreak
    });
    emitDebris(surfNorm, backCount, {
      tex: bloodDropTex, colors: [0x8d060a, 0x620306, 0xaa0e12],
      spread: 0.64,
      speedMin: 2.2, speedMax: 6.2,
      lifeMin: 0.22, lifeMax: 0.50,
      wMin: 0.012, wMax: 0.024, aspectMin: 1.6, aspectMax: 3.0,
      gravity: 14, drag: 1.4, bounce: 0.08, opacity: 0.88,
      alignToVel: true
    });

    // 3. 较重深红血块（受重力下落并在地面轻微弹停）
    const clumpCount = isBreak
      ? (12 + Math.floor(Math.random() * 7))
      : Math.round((4 + Math.floor(Math.random() * 4)) * (isHead ? 1.3 : 1.0));
    emitDebris(surfNorm, clumpCount, {
      tex: debrisTexChip, colors: [0x580205, 0x3a0103, 0x780509],
      spread: isBreak ? 1.1 : 0.68,
      speedMin: 1.8, speedMax: isBreak ? 6.4 : 4.2,
      lifeMin: 0.55, lifeMax: 1.25,
      wMin: 0.024, wMax: 0.052, aspectMin: 0.9, aspectMax: 1.5,
      gravity: 16.5, drag: 0.85, bounce: 0.20, opacity: 0.96,
      radial: isBreak
    });
  }

  // ==== SECTION: 环境与钢靶通用入口 ====
  function spawnImpactVfx(point, normal, rayDir, surface) {
    if (!CONFIG.impact.particlesEnabled) return;
    const surfNorm = prepareBasis(point, normal, rayDir);

    if (surface === 'target' || surface === 'targetHead') {
      // 靶场钢靶同步升级为写实高密度金属火花
      emitMetalSparksPreset(surfNorm, surface === 'targetHead', surface === 'targetHead', true);
      return;
    }

    // 地面 / 墙体 / 掩体：水泥碎屑 + 少量跳弹火星 + 扩散粉尘
    emitFlash(0xffe2b8, 0.16, 0.026, 0.65, false);
    emitDebris(surfNorm, 8 + Math.floor(Math.random() * 6), {
      tex: debrisTexChip, colors: [0x9ea4ab, 0x6c727a, 0xb8bec6],
      spread: 0.55, speedMin: 2.5, speedMax: 5.5, lifeMin: 0.26, lifeMax: 0.58,
      wMin: 0.016, wMax: 0.032, aspectMin: 1.0, aspectMax: 1.6,
      gravity: 16, drag: 1.9, bounce: 0.28
    });
    emitSparks(surfNorm, 3 + Math.floor(Math.random() * 3), {
      spread: 0.42, speedMin: 4.8, speedMax: 9.8, lifeMin: 0.09, lifeMax: 0.18,
      wMin: 0.009, wMax: 0.014, lMin: 0.10, lMax: 0.19, intensity: 0.95
    });
    emitMist(surfNorm, 2 + Math.floor(Math.random() * 2), {
      colors: [0xcfd4da, 0xb4bac2], size0: 0.10, size1: 0.44, opacity: 0.44,
      lifeMin: 0.35, lifeMax: 0.56, speedMin: 1.0, speedMax: 2.2
    });
  }

  // ==== SECTION: 每帧物理更新（含地面反弹与温度冷却） ====
  function updateImpactVfx(dt) {
    world.camera.getWorldPosition(_impCamPos);

    for (const sp of sparkPool) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      sp.vel.y -= sp.gravity * dt;
      sp.vel.multiplyScalar(Math.max(0, 1 - sp.drag * dt));
      sp.mesh.position.addScaledVector(sp.vel, dt);

      // 地面反弹
      if (sp.mesh.position.y <= 0.015 && sp.vel.y < 0) {
        sp.mesh.position.y = 0.015;
        sp.vel.y = -sp.vel.y * sp.bounce;
        sp.vel.x = sp.vel.x * sp.friction + (Math.random() - 0.5) * 0.6;
        sp.vel.z = sp.vel.z * sp.friction + (Math.random() - 0.5) * 0.6;
      }

      const t = sp.age / sp.life;
      const k = 1 - t;
      const spd = sp.vel.length();
      if (spd > 1e-4) {
        _impDir.copy(sp.vel).multiplyScalar(1 / spd);
        _impView.subVectors(_impCamPos, sp.mesh.position);
        if (_impView.lengthSq() > 1e-6) _impView.normalize();
        else _impView.set(0, 0, 1);
        _impRight.crossVectors(_impDir, _impView);
        if (_impRight.lengthSq() < 1e-6) _impRight.crossVectors(_impDir, _impUp);
        if (_impRight.lengthSq() < 1e-6) _impRight.set(1, 0, 0);
        else _impRight.normalize();
        _impNorm.crossVectors(_impRight, _impDir).normalize();
        _impBasis.makeBasis(_impRight, _impDir, _impNorm);
        sp.mesh.quaternion.setFromRotationMatrix(_impBasis);
      }

      // 温度冷却色变：白热 -> 金橙 -> 深红余烬
      if (t < 0.42) _impColor.lerpColors(sp.cStart, sp.cMid, t / 0.42);
      else _impColor.lerpColors(sp.cMid, sp.cEnd, (t - 0.42) / 0.58);
      sp.mesh.material.color.copy(_impColor).multiplyScalar(sp.intensity * (0.45 + 0.55 * k));

      const lenScale = Math.max(0.28, Math.min(1.45, spd / 8.5));
      sp.mesh.scale.set(sp.baseW * (0.65 + 0.35 * k), sp.baseL * lenScale, 1);
      sp.mesh.material.opacity = sp.opacity0 * Math.pow(k, 1.35);
    }

    for (const db of debrisPool) {
      if (!db.active) continue;
      db.age += dt;
      if (db.age >= db.life) {
        db.active = false;
        db.mesh.visible = false;
        continue;
      }
      db.vel.y -= db.gravity * dt;
      db.vel.multiplyScalar(Math.max(0, 1 - db.drag * dt));
      db.mesh.position.addScaledVector(db.vel, dt);

      if (db.mesh.position.y <= 0.012 && db.vel.y < 0) {
        db.mesh.position.y = 0.012;
        db.vel.y = Math.abs(db.vel.y) > 0.3 ? -db.vel.y * db.bounce : 0;
        db.vel.x *= db.friction;
        db.vel.z *= db.friction;
        db.spinX *= 0.6;
        db.spinY *= 0.6;
        db.spinZ *= 0.6;
      }

      const t = db.age / db.life;
      if (db.alignToVel) {
        const spd = db.vel.length();
        if (spd > 1e-4) {
          _impDir.copy(db.vel).multiplyScalar(1 / spd);
          _impView.subVectors(_impCamPos, db.mesh.position);
          if (_impView.lengthSq() > 1e-6) _impView.normalize();
          else _impView.set(0, 0, 1);
          _impRight.crossVectors(_impDir, _impView);
          if (_impRight.lengthSq() < 1e-6) _impRight.set(1, 0, 0);
          else _impRight.normalize();
          _impNorm.crossVectors(_impRight, _impDir).normalize();
          _impBasis.makeBasis(_impRight, _impDir, _impNorm);
          db.mesh.quaternion.setFromRotationMatrix(_impBasis);
        }
        const streak = Math.max(0.5, Math.min(1.5, spd / 6.0));
        db.mesh.scale.set(db.baseW, db.baseL * streak, 1);
      } else {
        db.mesh.rotation.x += db.spinX * dt;
        db.mesh.rotation.y += db.spinY * dt;
        db.mesh.rotation.z += db.spinZ * dt;
      }

      db.mesh.material.opacity = t > 0.72 ? db.opacity0 * Math.max(0, (1 - t) / 0.28) : db.opacity0;
    }

    for (const d of mistPool) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        d.sprite.visible = false;
        continue;
      }
      const t = d.age / d.life;
      d.sprite.position.addScaledVector(d.vel, dt);
      d.vel.multiplyScalar(Math.max(0, 1 - d.drag * dt));
      d.vel.y += d.lift * dt;
      d.sprite.material.rotation += d.spin * dt;
      const s = d.size0 + (d.size1 - d.size0) * (1 - (1 - t) * (1 - t));
      d.sprite.scale.set(s, s, 1);
      d.sprite.material.opacity = d.opacity0 * (1 - t) * (1 - t * 0.35);
    }

    for (const fl of flashPool) {
      if (!fl.active) continue;
      fl.age += dt;
      if (fl.age >= fl.life) {
        fl.active = false;
        fl.sprite.visible = false;
        continue;
      }
      const k = 1 - fl.age / fl.life;
      const s = fl.size0 * (0.72 + 0.52 * (1 - k));
      fl.sprite.scale.set(s, s, 1);
      fl.sprite.material.opacity = fl.opacity0 * k * k;
    }
  }

  return {
    acquirePoolItem,
    spawnImpactVfx,
    spawnArmorImpactVfx,
    spawnArmorBreakVfx,
    spawnBloodVfx,
    updateImpactVfx
  };
}
