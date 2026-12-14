import * as THREE from 'three';

export function initShells(world, viewModel) {
  /* ---------------- 5.56×45mm 黄铜弹壳抛壳池（世界空间 + 场景碰撞） ---------------- */
  const shellPool = [];
  const pendingShells = [];
  const SHELL_SCALE = 1.3;
  const SHELL_RADIUS = 0.0065;
  const shellRaycaster = new THREE.Raycaster();
  const _shellCamQuat = new THREE.Quaternion();
  const _shellStep = new THREE.Vector3();
  const _shellDir = new THREE.Vector3();
  const _shellNormal = new THREE.Vector3();
  const _shellNormalMat = new THREE.Matrix3();
  const _shellVelN = new THREE.Vector3();
  const _shellLocal = new THREE.Vector3();

  (function initShells() {
    // 5.56×45mm 缩颈弹壳轮廓 (总长约 45mm，最大半径 4.8mm；世界空间略放大至 1.3x 便于在深色地面观察)
    const pts = [
      new THREE.Vector2(0.0001, -0.0225),
      new THREE.Vector2(0.0048, -0.0225),
      new THREE.Vector2(0.0048, -0.0205),
      new THREE.Vector2(0.0041, -0.0195),
      new THREE.Vector2(0.0047, -0.0175),
      new THREE.Vector2(0.0045,  0.0080),
      new THREE.Vector2(0.0031,  0.0145),
      new THREE.Vector2(0.0031,  0.0225),
      new THREE.Vector2(0.0027,  0.0225)
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xefc05a,
      emissive: 0x261a04,
      emissiveIntensity: 0.35,
      metalness: 0.78,
      roughness: 0.24
    });
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.layers.set(0);
      world.scene.add(mesh);
      shellPool.push({
        mesh, active: false, sleeping: false, bounces: 0, lastSoundAge: -1,
        age: 0, life: 10,
        vel: new THREE.Vector3(), angVel: new THREE.Vector3()
      });
    }
  })();

  function spawnBrassShell(velocity) {
    let sh = shellPool.find((q) => !q.active);
    if (!sh) sh = shellPool.reduce((a, b) => (a.age > b.age ? a : b), shellPool[0]);
    sh.active = true;
    sh.sleeping = false;
    sh.bounces = 0;
    sh.lastSoundAge = -1;
    sh.age = 0;
    sh.life = 10;

    // 在世界空间从抛壳窗位置生成，脱离相机与 viewmodel
    viewModel.gun.updateMatrixWorld(true);
    _shellLocal.set(viewModel.EJECT_PORT_LOCAL.x + 0.008, viewModel.EJECT_PORT_LOCAL.y + 0.002, viewModel.EJECT_PORT_LOCAL.z);
    sh.mesh.position.copy(_shellLocal).applyMatrix4(viewModel.gun.matrixWorld);

    world.camera.getWorldQuaternion(_shellCamQuat);
    sh.mesh.quaternion.copy(_shellCamQuat);
    sh.mesh.rotateX(Math.PI / 2 + (Math.random() - 0.5) * 0.4);
    sh.mesh.rotateY(Math.random() * 0.6);

    // 本地向右上方抛出速度变换到世界空间，并继承玩家水平移动速度
    sh.vel.set(
      1.35 + Math.random() * 0.60,
      0.95 + Math.random() * 0.50,
      0.15 + Math.random() * 0.40
    ).applyQuaternion(_shellCamQuat);
    sh.vel.x += velocity.x;
    sh.vel.z += velocity.y;

    sh.angVel.set(
      (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 14),
      (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 14),
      (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 12)
    );
    sh.mesh.scale.setScalar(SHELL_SCALE);
    sh.mesh.visible = true;
  }

  function updateShells(dt, velocity, playShellDropSound) {
    for (let i = pendingShells.length - 1; i >= 0; i--) {
      pendingShells[i] -= dt;
      if (pendingShells[i] <= 0) {
        pendingShells.splice(i, 1);
        spawnBrassShell(velocity);
      }
    }

    for (const sh of shellPool) {
      if (!sh.active) continue;
      sh.age += dt;
      if (sh.age >= sh.life) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }

      if (!sh.sleeping) {
        sh.vel.y -= 9.8 * dt;
        _shellStep.copy(sh.vel).multiplyScalar(dt);
        const stepLen = _shellStep.length();

        let hitObj = null;
        if (stepLen > 1e-6) {
          _shellDir.copy(_shellStep).divideScalar(stepLen);
          shellRaycaster.near = 0;
          shellRaycaster.far = stepLen + SHELL_RADIUS + 0.01;
          shellRaycaster.set(sh.mesh.position, _shellDir);
          const hits = shellRaycaster.intersectObjects(world.collidables, false);
          if (hits.length > 0) hitObj = hits[0];
        }

        if (hitObj && hitObj.face) {
          _shellNormalMat.getNormalMatrix(hitObj.object.matrixWorld);
          _shellNormal.copy(hitObj.face.normal).applyMatrix3(_shellNormalMat).normalize();
          if (_shellNormal.dot(sh.vel) > 0) _shellNormal.negate();

          sh.mesh.position.copy(hitObj.point).addScaledVector(_shellNormal, SHELL_RADIUS);
          const vn = sh.vel.dot(_shellNormal);
          const impactSpeed = Math.abs(vn);

          // 反弹 + 切向摩擦阻尼
          const restitution = 0.34;
          _shellVelN.copy(_shellNormal).multiplyScalar(vn);
          sh.vel.sub(_shellVelN);
          sh.vel.multiplyScalar(0.58);
          sh.vel.addScaledVector(_shellNormal, impactSpeed * restitution);
          sh.angVel.multiplyScalar(0.55);

          if (impactSpeed > 0.35 && sh.bounces < 3 && (sh.age - sh.lastSoundAge) > 0.07) {
            playShellDropSound(impactSpeed, sh.mesh.position);
            sh.bounces++;
            sh.lastSoundAge = sh.age;
          }

          // 落地趋稳后侧躺休眠，停止射线检测
          const horizSpeedSq = sh.vel.x * sh.vel.x + sh.vel.z * sh.vel.z;
          if (_shellNormal.y > 0.7 && sh.vel.y < 0.35 && horizSpeedSq < 0.04) {
            sh.sleeping = true;
            sh.vel.set(0, 0, 0);
            sh.angVel.set(0, 0, 0);
            sh.mesh.position.y = hitObj.point.y + SHELL_RADIUS;
            sh.mesh.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI * 2);
          }
        } else {
          sh.mesh.position.add(_shellStep);
          // 安全兜底：避免穿出地板 y = 0
          if (sh.mesh.position.y < SHELL_RADIUS) {
            sh.mesh.position.y = SHELL_RADIUS;
            const impactSpeed = Math.abs(sh.vel.y);
            if (impactSpeed > 0.35 && sh.bounces < 3 && (sh.age - sh.lastSoundAge) > 0.07) {
              playShellDropSound(impactSpeed, sh.mesh.position);
              sh.bounces++;
              sh.lastSoundAge = sh.age;
            }
            sh.vel.y = impactSpeed * 0.32;
            sh.vel.x *= 0.55;
            sh.vel.z *= 0.55;
            sh.angVel.multiplyScalar(0.55);
            if (sh.vel.y < 0.35 && (sh.vel.x * sh.vel.x + sh.vel.z * sh.vel.z) < 0.04) {
              sh.sleeping = true;
              sh.vel.set(0, 0, 0);
              sh.angVel.set(0, 0, 0);
              sh.mesh.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI * 2);
            }
          }
        }

        if (!sh.sleeping) {
          sh.mesh.rotation.x += sh.angVel.x * dt;
          sh.mesh.rotation.y += sh.angVel.y * dt;
          sh.mesh.rotation.z += sh.angVel.z * dt;
        }
      }

      const rem = sh.life - sh.age;
      if (rem < 0.4) {
        sh.mesh.scale.setScalar(Math.max(0.01, (rem / 0.4) * SHELL_SCALE));
      }
    }
  }

  return {
    pendingShells, updateShells
  };
}
