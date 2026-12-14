import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initImpacts(world, effects) {
  /* ---------------- 世界空间受击粒子池（火星 / 碎屑 / 粉尘 / 接触闪光） ---------------- */
  const impactSparkPool = [];
  const impactDustPool = [];
  const impactFlashPool = [];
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
  const _impVel = new THREE.Vector3();
  const _impPos = new THREE.Vector3();

  function makeImpactFlashTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const cx = 64, cy = 64;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.18, 'rgba(255,244,200,0.92)');
    g.addColorStop(0.45, 'rgba(255,190,95,0.36)');
    g.addColorStop(1.0, 'rgba(255,130,30,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // 4 道极短星芒增强瞬时接触感
    ctx.strokeStyle = 'rgba(255,248,225,0.65)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 4 + 0.25;
      ctx.lineWidth = i % 2 === 0 ? 3.2 : 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * 46, cy - Math.sin(ang) * 46);
      ctx.lineTo(cx + Math.cos(ang) * 46, cy + Math.sin(ang) * 46);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const impactFlashTexture = makeImpactFlashTexture();

  (function initImpactVfxPools() {
    // 1. 火星 / 碎屑拉长条（世界空间 layer 0）
    const sparkGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      world.scene.add(mesh);
      impactSparkPool.push({
        mesh,
        active: false,
        age: 0,
        life: 0.18,
        gravity: 14,
        drag: 1.8,
        baseW: 0.012,
        baseL: 0.14,
        opacity0: 1,
        vel: new THREE.Vector3()
      });
    }

    // 2. 粉尘 / 轻烟 Sprite（复用 smokeTextures）
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({
        map: effects.smokeTextures[i % effects.smokeTextures.length],
        color: 0xd0d5dc,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 2;
      world.scene.add(sprite);
      impactDustPool.push({
        sprite,
        active: false,
        age: 0,
        life: 0.42,
        size0: 0.1,
        size1: 0.42,
        opacity0: 0.4,
        drag: 4.5,
        spin: 0,
        vel: new THREE.Vector3()
      });
    }

    // 3. 瞬时接触闪光 Sprite
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: impactFlashTexture,
        color: 0xffd478,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 4;
      world.scene.add(sprite);
      impactFlashPool.push({
        sprite,
        active: false,
        age: 0,
        life: 0.035,
        size0: 0.26,
        opacity0: 1
      });
    }
  })();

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
      // 将钻入受击平面内部的速度分量反射到表面上方，避免斜射时半数粒子穿墙/入地
      vel.addScaledVector(normal, -2 * vn + minNormalSpeed);
    }
  }

  function spawnImpactVfx(point, normal, rayDir, surface) {
    if (!CONFIG.impact.particlesEnabled) return;
    const scale = THREE.MathUtils.clamp(CONFIG.impact.particleScale ?? 1, 0.2, 2.5);
    const dirLerp = THREE.MathUtils.clamp(CONFIG.impact.particleDirLerp ?? 0.45, 0, 1);

    // 确保法线朝向子弹入射一侧，避免双面/反面网格导致反射向量反向
    const surfNorm = _impNorm.copy(normal).normalize();
    if (surfNorm.dot(rayDir) > 0) surfNorm.negate();
    _impPos.copy(point).addScaledVector(surfNorm, 0.015);

    const isTarget = surface === 'target' || surface === 'targetHead';
    const isHead = surface === 'targetHead';

    // 同角镜面反射：R = I - 2(I·N)N，再按 dirLerp 在 N -> R 平面内做等角插值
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

    // 1. 瞬时接触闪光
    const fl = acquirePoolItem(impactFlashPool);
    fl.active = true;
    fl.age = 0;
    fl.life = isHead ? 0.048 : (isTarget ? 0.035 : 0.024);
    fl.size0 = (isHead ? 0.40 : (isTarget ? 0.26 : 0.14)) * scale;
    fl.opacity0 = isHead ? 1.0 : (isTarget ? 0.92 : 0.65);
    fl.sprite.material.color.setHex(isHead ? 0xfff0b0 : (isTarget ? 0xffd478 : 0xffe2b8));
    fl.sprite.material.rotation = Math.random() * Math.PI * 2;
    fl.sprite.position.copy(_impPos);
    fl.sprite.scale.set(fl.size0, fl.size0, 1);
    fl.sprite.material.opacity = fl.opacity0;
    fl.sprite.visible = true;

    // 2. 火星 / 碎屑粒子
    if (isTarget) {
      const count = isHead
        ? (12 + Math.floor(Math.random() * 7))
        : (8 + Math.floor(Math.random() * 5));
      for (let i = 0; i < count; i++) {
        const sp = acquirePoolItem(impactSparkPool);
        sp.active = true;
        sp.age = 0;
        sp.life = (isHead ? 0.15 : 0.12) + Math.random() * 0.12;
        sp.gravity = 14;
        sp.drag = 1.6;
        sp.baseW = (isHead ? 0.015 : 0.012) * scale;
        sp.baseL = (isHead ? 0.19 : 0.14) * scale * (0.7 + Math.random() * 0.6);
        sp.opacity0 = 1.0;

        const spread = (isHead ? 0.42 : 0.36);
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * spread;
        const spd = (isHead ? 6.0 : 5.0) + Math.random() * (isHead ? 8.0 : 6.0);
        sp.vel.copy(_impBaseDir)
          .addScaledVector(_impTan1, Math.cos(a) * r)
          .addScaledVector(_impTan2, Math.sin(a) * r)
          .normalize()
          .multiplyScalar(spd * (0.7 + 0.3 * scale));
        keepVelAboveSurface(sp.vel, surfNorm, 0.35);

        sp.mesh.position.copy(_impPos);
        sp.mesh.material.blending = THREE.AdditiveBlending;
        sp.mesh.material.color.setHex(
          isHead
            ? (Math.random() < 0.45 ? 0xfff2b2 : 0xff6a24)
            : (Math.random() < 0.5 ? 0xffd27a : 0xff9436)
        );
        sp.mesh.material.opacity = sp.opacity0;
        sp.mesh.visible = true;
      }
    } else {
      // 水泥 / 墙体碎屑（6-10 粒非加色小块）
      const chipCount = 6 + Math.floor(Math.random() * 5);
      for (let i = 0; i < chipCount; i++) {
        const sp = acquirePoolItem(impactSparkPool);
        sp.active = true;
        sp.age = 0;
        sp.life = 0.18 + Math.random() * 0.14;
        sp.gravity = 16;
        sp.drag = 2.2;
        const chipSize = (0.018 + Math.random() * 0.016) * scale;
        sp.baseW = chipSize;
        sp.baseL = chipSize * 1.4;
        sp.opacity0 = 0.9;

        const a = Math.random() * Math.PI * 2;
        const r = 0.08 + Math.random() * 0.42;
        const spd = 2.5 + Math.random() * 4.0;
        sp.vel.copy(_impBaseDir)
          .addScaledVector(_impTan1, Math.cos(a) * r)
          .addScaledVector(_impTan2, Math.sin(a) * r)
          .normalize()
          .multiplyScalar(spd);
        keepVelAboveSurface(sp.vel, surfNorm, 0.25);

        sp.mesh.position.copy(_impPos);
        sp.mesh.material.blending = THREE.NormalBlending;
        sp.mesh.material.color.setHex(Math.random() < 0.5 ? 0x9ea4ab : 0x6c727a);
        sp.mesh.material.opacity = sp.opacity0;
        sp.mesh.visible = true;
      }

      // 2-3 粒微弱跳弹火星增加动能感
      const ricCount = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < ricCount; i++) {
        const sp = acquirePoolItem(impactSparkPool);
        sp.active = true;
        sp.age = 0;
        sp.life = 0.08 + Math.random() * 0.07;
        sp.gravity = 12;
        sp.drag = 1.5;
        sp.baseW = 0.009 * scale;
        sp.baseL = 0.09 * scale;
        sp.opacity0 = 0.85;

        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.28;
        const spd = 4.5 + Math.random() * 4.5;
        sp.vel.copy(_impBaseDir)
          .addScaledVector(_impTan1, Math.cos(a) * r)
          .addScaledVector(_impTan2, Math.sin(a) * r)
          .normalize()
          .multiplyScalar(spd);
        keepVelAboveSurface(sp.vel, surfNorm, 0.25);

        sp.mesh.position.copy(_impPos);
        sp.mesh.material.blending = THREE.AdditiveBlending;
        sp.mesh.material.color.setHex(0xffb85c);
        sp.mesh.material.opacity = sp.opacity0;
        sp.mesh.visible = true;
      }
    }

    // 3. 粉尘 / 轻烟云团
    const dustCount = isTarget ? 1 : (2 + Math.floor(Math.random() * 2));
    for (let i = 0; i < dustCount; i++) {
      const d = acquirePoolItem(impactDustPool);
      d.active = true;
      d.age = 0;
      d.life = isTarget ? (0.22 + Math.random() * 0.10) : (0.35 + Math.random() * 0.20);
      d.size0 = (isTarget ? 0.08 : 0.10) * scale;
      d.size1 = (isTarget ? 0.26 : 0.42 + Math.random() * 0.12) * scale;
      d.opacity0 = isTarget ? 0.24 : 0.42;
      d.drag = isTarget ? 5.0 : 4.2;
      d.spin = (Math.random() - 0.5) * 2.2;

      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.32;
      const spd = isTarget ? (0.8 + Math.random() * 0.7) : (1.1 + Math.random() * 1.1);
      d.vel.copy(_impBaseDir)
        .addScaledVector(_impTan1, Math.cos(a) * r)
        .addScaledVector(_impTan2, Math.sin(a) * r)
        .normalize()
        .multiplyScalar(spd);
      keepVelAboveSurface(d.vel, surfNorm, 0.15);
      d.vel.y += 0.25;

      d.sprite.material.map = effects.smokeTextures[Math.floor(Math.random() * effects.smokeTextures.length)];
      d.sprite.material.color.setHex(isTarget ? 0xd8dde4 : 0xcfd4da);
      d.sprite.material.rotation = Math.random() * Math.PI * 2;
      d.sprite.position.copy(_impPos);
      d.sprite.scale.set(d.size0, d.size0, 1);
      d.sprite.material.opacity = d.opacity0;
      d.sprite.visible = true;
    }
  }

  function updateImpactVfx(dt) {
    world.camera.getWorldPosition(_impCamPos);

    for (const sp of impactSparkPool) {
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

      const k = 1 - sp.age / sp.life;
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
      const lenScale = Math.max(0.3, Math.min(1.3, spd / 7.5));
      sp.mesh.scale.set(sp.baseW, sp.baseL * lenScale, 1);
      sp.mesh.material.opacity = sp.opacity0 * k * k;
    }

    for (const d of impactDustPool) {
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
      d.vel.y += 0.18 * dt;
      d.sprite.material.rotation += d.spin * dt;
      const s = d.size0 + (d.size1 - d.size0) * (1 - (1 - t) * (1 - t));
      d.sprite.scale.set(s, s, 1);
      d.sprite.material.opacity = d.opacity0 * (1 - t) * (1 - t * 0.4);
    }

    for (const fl of impactFlashPool) {
      if (!fl.active) continue;
      fl.age += dt;
      if (fl.age >= fl.life) {
        fl.active = false;
        fl.sprite.visible = false;
        continue;
      }
      const k = 1 - fl.age / fl.life;
      const s = fl.size0 * (0.75 + 0.45 * (1 - k));
      fl.sprite.scale.set(s, s, 1);
      fl.sprite.material.opacity = fl.opacity0 * k * k;
    }
  }

  return {
    acquirePoolItem, spawnImpactVfx, updateImpactVfx
  };
}
