import * as THREE from 'three';

export function initEffects(world, viewModel) {
  /* ---------------- 枪口 / 抛壳窗解耦烟雾、火星、抛壳与积热热浪 ---------------- */
  function makeSmokeTextures() {
    const textures = [];
    for (let t = 0; t < 3; t++) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      const blobs = 8;
      for (let i = 0; i < blobs; i++) {
        const ang = (i / blobs) * Math.PI * 2 + t * 0.7;
        const dist = (i === 0 ? 0 : 12 + ((i * 7 + t * 5) % 16));
        const bx = 64 + Math.cos(ang) * dist;
        const by = 64 + Math.sin(ang) * dist;
        const br = 28 + ((i * 11 + t * 9) % 20);
        const alpha = 0.20 + ((i + t) % 3) * 0.08;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(2)})`);
        g.addColorStop(0.5, `rgba(255,255,255,${(alpha * 0.42).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
    }
    return textures;
  }

  const smokeTextures = makeSmokeTextures();
  const smokeParticles = [];
  const smokePos = new THREE.Vector3();
  const smokeVel = new THREE.Vector3();
  let afterSmokeTimer = 0;
  let afterSmokeEjectToggle = false;

  (function initSmoke() {
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTextures[i % smokeTextures.length],
        color: 0xc6cbd1,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        toneMapped: false
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 3;
      sprite.layers.set(world.VIEWMODEL_LAYER);
      world.viewmodelRoot.add(sprite);
      smokeParticles.push({
        sprite, age: 0, life: 1, active: false,
        vel: new THREE.Vector3(), size0: 0.01, size1: 0.05, opacity0: 0.15,
        spin: 0, drag: 2.0, curlPhase: 0, curlAmp: 0
      });
    }
  })();

  function spawnSmoke(pos, vel, size0, size1, life, opacity, drag = 2.0, curlAmp = 0) {
    let p = smokeParticles.find((q) => !q.active);
    if (!p) {
      p = smokeParticles.reduce((a, b) => (a.age > b.age ? a : b), smokeParticles[0]);
    }
    p.active = true;
    p.age = 0;
    p.life = life;
    p.size0 = size0;
    p.size1 = size1;
    p.opacity0 = opacity;
    p.drag = drag;
    p.curlPhase = Math.random() * Math.PI * 2;
    p.curlAmp = curlAmp;
    p.spin = (Math.random() - 0.5) * 1.4;
    p.vel.copy(vel);
    p.sprite.material.map = smokeTextures[Math.floor(Math.random() * smokeTextures.length)];
    p.sprite.material.rotation = Math.random() * Math.PI * 2;
    p.sprite.position.copy(pos);
    p.sprite.scale.set(size0, size0, 1);
    p.sprite.material.opacity = opacity;
    p.sprite.visible = true;
  }

  const _vfxLocalTmp = new THREE.Vector3();
  function spawnFireSmoke() {
    // 1. 枪口冲击烟（2 团，高初速 + 强空气阻力，脱离 gun 空间）
    for (let i = 0; i < 2; i++) {
      _vfxLocalTmp.set(
        viewModel.MUZZLE_LOCAL.x + (Math.random() - 0.5) * 0.016,
        viewModel.MUZZLE_LOCAL.y + (Math.random() - 0.5) * 0.012,
        viewModel.MUZZLE_LOCAL.z - 0.012
      );
      viewModel.gunToViewmodelPos(_vfxLocalTmp, smokePos);
      smokeVel.set(
        (Math.random() - 0.5) * 0.16,
        0.04 + Math.random() * 0.09,
        -0.45 - Math.random() * 0.30
      );
      spawnSmoke(
        smokePos,
        smokeVel,
        0.014,
        0.055 + Math.random() * 0.018,
        0.35 + Math.random() * 0.20,
        0.14 + Math.random() * 0.04,
        5.5,
        0.008
      );
    }
    // 2. 抛壳窗热烟
    _vfxLocalTmp.set(
      viewModel.EJECT_PORT_LOCAL.x + 0.005 + Math.random() * 0.008,
      viewModel.EJECT_PORT_LOCAL.y + (Math.random() - 0.5) * 0.008,
      viewModel.EJECT_PORT_LOCAL.z + (Math.random() - 0.5) * 0.012
    );
    viewModel.gunToViewmodelPos(_vfxLocalTmp, smokePos);
    smokeVel.set(
      0.10 + Math.random() * 0.08,
      0.07 + Math.random() * 0.05,
      0.01 + Math.random() * 0.03
    );
    spawnSmoke(
      smokePos,
      smokeVel,
      0.010,
      0.034 + Math.random() * 0.012,
      0.38 + Math.random() * 0.20,
      0.11 + Math.random() * 0.03,
      2.6,
      0.006
    );
  }

  function updateSmoke(dt) {
    // 3. 积热驱动的枪口/抛壳窗袅袅余烟
    if (viewModel.barrelHeat > 0.08) {
      afterSmokeTimer += dt;
      const interval = THREE.MathUtils.lerp(0.14, 0.042, viewModel.barrelHeat);
      if (afterSmokeTimer >= interval) {
        afterSmokeTimer = 0;
        _vfxLocalTmp.set(
          viewModel.MUZZLE_LOCAL.x + (Math.random() - 0.5) * 0.008,
          viewModel.MUZZLE_LOCAL.y + 0.006,
          viewModel.MUZZLE_LOCAL.z + 0.012
        );
        viewModel.gunToViewmodelPos(_vfxLocalTmp, smokePos);
        smokeVel.set(
          (Math.random() - 0.5) * 0.03,
          0.09 + Math.random() * 0.06,
          -0.02 + Math.random() * 0.03
        );
        spawnSmoke(
          smokePos,
          smokeVel,
          0.009,
          0.046 + Math.random() * 0.016,
          0.65 + Math.random() * 0.50,
          0.05 + 0.10 * viewModel.barrelHeat,
          1.1,
          0.018
        );

        afterSmokeEjectToggle = !afterSmokeEjectToggle;
        if (viewModel.barrelHeat > 0.25 && afterSmokeEjectToggle) {
          _vfxLocalTmp.set(
            viewModel.EJECT_PORT_LOCAL.x + 0.005,
            viewModel.EJECT_PORT_LOCAL.y + 0.004,
            viewModel.EJECT_PORT_LOCAL.z
          );
          viewModel.gunToViewmodelPos(_vfxLocalTmp, smokePos);
          smokeVel.set(0.03 + Math.random() * 0.03, 0.08 + Math.random() * 0.04, 0.0);
          spawnSmoke(
            smokePos,
            smokeVel,
            0.008,
            0.034 + Math.random() * 0.010,
            0.55 + Math.random() * 0.35,
            0.04 + 0.06 * viewModel.barrelHeat,
            1.2,
            0.012
          );
        }
      }
    } else {
      afterSmokeTimer = 0;
    }

    for (const p of smokeParticles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.sprite.position.addScaledVector(p.vel, dt);
      if (p.curlAmp > 0) {
        p.sprite.position.x += Math.sin(p.age * 5.2 + p.curlPhase) * p.curlAmp * dt;
      }
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.sprite.material.rotation += p.spin * dt;
      const s = p.size0 + (p.size1 - p.size0) * t;
      p.sprite.scale.set(s, s, 1);
      p.sprite.material.opacity = p.opacity0 * (1 - t) * (1 - t * 0.35);
    }
  }

  /* ---------------- 枪口火星粒子池 ---------------- */
  const sparkPool = [];
  const _sparkUp = new THREE.Vector3(0, 1, 0);
  const _sparkDir = new THREE.Vector3();
  const _sparkView = new THREE.Vector3();
  const _sparkRight = new THREE.Vector3();
  const _sparkNorm = new THREE.Vector3();
  const _sparkBasis = new THREE.Matrix4();
  (function initSparks() {
    const geo = new THREE.PlaneGeometry(0.0022, 0.022);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffc86b,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      mesh.layers.set(world.VIEWMODEL_LAYER);
      world.viewmodelRoot.add(mesh);
      sparkPool.push({ mesh, active: false, age: 0, life: 0.08, vel: new THREE.Vector3() });
    }
  })();

  function spawnMuzzleSparks() {
    const count = 5 + Math.floor(Math.random() * 3);
    _vfxLocalTmp.set(viewModel.MUZZLE_LOCAL.x, viewModel.MUZZLE_LOCAL.y, viewModel.MUZZLE_LOCAL.z - 0.01);
    viewModel.gunToViewmodelPos(_vfxLocalTmp, smokePos);
    for (let i = 0; i < count; i++) {
      let sp = sparkPool.find((q) => !q.active);
      if (!sp) sp = sparkPool.reduce((a, b) => (a.age > b.age ? a : b), sparkPool[0]);
      sp.active = true;
      sp.age = 0;
      sp.life = 0.055 + Math.random() * 0.055;
      sp.mesh.position.copy(smokePos);
      sp.vel.set(
        (Math.random() - 0.5) * 2.6,
        (Math.random() - 0.4) * 2.2,
        -5.5 - Math.random() * 5.0
      );
      sp.mesh.material.opacity = 1;
      sp.mesh.visible = true;
    }
  }

  function updateSparks(dt) {
    for (const sp of sparkPool) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      sp.vel.y -= 9.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      if (sp.vel.lengthSq() > 1e-6) {
        _sparkDir.copy(sp.vel).normalize();
        _sparkView.copy(sp.mesh.position).negate();
        if (_sparkView.lengthSq() > 1e-6) _sparkView.normalize();
        else _sparkView.set(0, 0, 1);
        _sparkRight.crossVectors(_sparkDir, _sparkView);
        if (_sparkRight.lengthSq() < 1e-6) _sparkRight.crossVectors(_sparkDir, _sparkUp);
        if (_sparkRight.lengthSq() < 1e-6) _sparkRight.set(1, 0, 0);
        else _sparkRight.normalize();
        _sparkNorm.crossVectors(_sparkRight, _sparkDir).normalize();
        _sparkBasis.makeBasis(_sparkRight, _sparkDir, _sparkNorm);
        sp.mesh.quaternion.setFromRotationMatrix(_sparkBasis);
      }
      const k = 1 - sp.age / sp.life;
      sp.mesh.material.opacity = k;
    }
  }

  return {
    smokeTextures, spawnMuzzleSparks, spawnFireSmoke, updateSparks, updateSmoke
  };
}
