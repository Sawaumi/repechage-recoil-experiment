import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from './config.js';

export function initViewmodel(world, ragdoll) {
  /* =====================================================================
     4. GLB 枪模与全息瞄具
     ===================================================================== */
  const gun = new THREE.Group();
  world.viewmodelRoot.add(gun);
  // 仅承载视觉网格与枪身特效的子节点：旋转该节点不会影响读取 gun.matrixWorld 的腰射/瞄准/弹道源
  const gunVisual = new THREE.Group();
  gunVisual.name = 'GunVisualRoot';
  gun.add(gunVisual);

  let sightY = 0.06345;                                  // GLB 镜片中心原生高度（枪模局部 y）
  const GLB_SIGHT_Z = 0.046;                              // GLB 镜片/分化原生 z
  const RAIL_TOP_Y = 0.0321;                              // GLB 上机匣导轨顶面高度
  const HOLO_DOT_BASE = new THREE.Vector3(0, sightY, -60); // 全息中心红点的基准局部位置
  const MUZZLE_LOCAL = new THREE.Vector3(0, 0, -0.599);   // GLB 枪口局部位置
  const EJECT_PORT_LOCAL = new THREE.Vector3(0.0162, 0.003, -0.012); // GLB 抛壳窗局部位置
  const hipPos = new THREE.Vector3(0.22, -0.145, -0.45);
  const adsPos = new THREE.Vector3(0.0, -sightY, -0.32);  // adsPos.y = -sightY，开镜时镜窗对到画面中心
  const hipRot = new THREE.Euler(0, 0, -0.012);            // 腰射也正对前方（仅保留轻微侧倾）

  // 枪模 kick 的默认旋转轴（护木位置）与三个轴各自的 Pivot
  const GUN_PIVOT = new THREE.Vector3(0, 0, -0.18);
  const PIVOT_PITCH = new THREE.Vector3();
  const PIVOT_YAW = new THREE.Vector3();
  const PIVOT_ROLL = new THREE.Vector3();
  const kickRotX = new THREE.Matrix4();
  const kickRotY = new THREE.Matrix4();
  const kickRotZ = new THREE.Matrix4();
  const pivotOffset = new THREE.Vector3();

  let muzzleLight;
  let muzzleFlashGroup;
  const muzzleStarMats = [];
  const muzzleSideMats = [];
  let muzzleStarTextures = [];
  let muzzleTimer = 0;
  const MUZZLE_FLASH_DURATION = 0.036;
  let muzzleLightPeak = 28;
  const MUZZLE_COLOR_HOT = new THREE.Color(0xffe4ad);
  const MUZZLE_COLOR_COOL = new THREE.Color(0xff6a1a);
  let barrelHeat = 0;
  let brakeHeat = 0;
  let heatGlowMat = null;
  let heatGlowMesh = null;
  let brakeHeatMat = null;
  let brakeHeatMesh = null;
  const HEAT_COLOR_DARK = new THREE.Color(0x8a0800);
  const HEAT_COLOR_MID = new THREE.Color(0xff3b08);
  const HEAT_COLOR_HOT = new THREE.Color(0xff7b1c);
  let boltCarrierPivot = null;
  let boltCarrierNode = null;
  let boltCarrierBaseZ = 0;
  let dustCoverPivot = null;
  let dustCoverTarget = 0;
  let boltCycling = false;
  let boltCycleTime = 0;
  let holoGlass;         // 模板窗口：只写 stencil，用来裁切页面全息分化
  let holoRing;          // 近平面外圈（圆环）
  let holoCross;         // 四向十字线段（独立几何，中点吸附在圆环上）
  let holoDot;           // 远平面中心红点，开火时作为弹道跟随点
  let holoOverlayGroup;  // 页面生成的全息分化整体（可与 GLB 分化互换）
  let sightFrameGroup;   // GLB EOTech 瞄具组，随瞄准镜高度上下移动
  let sightSupport;      // 抬高瞄具时补在导轨与瞄具之间的支架
  let modelReticle;      // GLB 自带分化贴图

  // 全息外圈贴图：细圆环（十字线段是独立几何，见 applyHoloCross）
  function makeHoloRingTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e01f1f';
    ctx.lineWidth = CONFIG.aim.holoRingThickness;

    const ringR = 112;
    ctx.beginPath();
    ctx.arc(128, 128, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, world.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  // 全息中心红点贴图
  function makeHoloDotTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#e01f1f';
    ctx.beginPath();
    ctx.arc(128, 128, 28, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, world.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  // 调节外圈成像距离时：Z 距离变化 + 等比缩放，保持视觉大小不变
  function sightYTotal() {
    return CONFIG.viewmodel.sightHeight + (CONFIG.viewmodel.sightOffsetY || 0);
  }

  function applyHoloRingDist() {
    if (!holoRing) return;
    const dist = CONFIG.aim.holoRingDist;
    holoRing.position.set(0, sightYTotal(), -dist);
    const s = (dist / 15) * CONFIG.aim.holoRingSize;
    holoRing.scale.set(s, s, 1);
  }

  // 十字四段：用独立平面而不是画进贴图，长度不受贴图边界裁剪，可任意加长。
  // center  = 中点在环上，向内外各延伸总长的一半；
  // outward = 从环线向外延伸整段长度，不进入圆环内部；
  // inward  = 从环线向内延伸整段长度，不超出圆环外部。
  function applyHoloCross() {
    if (!holoCross) return;
    const px = 0.42 / 256;                  // 贴图 1px 对应的 holoRing 局部长度
    const ringR = 112 * px;                 // 圆环半径（与贴图 ringR 一致）
    const len = Math.max(0, CONFIG.aim.holoCrossLength) * px;
    const thick = Math.max(0.0001, CONFIG.aim.holoCrossThickness * px);
    const mode = CONFIG.aim.holoCrossMode;
    let offset = ringR;                     // 线段中点距圆心
    if (mode === 'outward') offset = ringR + len / 2;
    else if (mode === 'inward') offset = ringR - len / 2;
    holoCross.visible = len > 0.0001;
    holoCross.children.forEach((seg, i) => {
      const vertical = i < 2;
      const sign = i % 2 === 0 ? -1 : 1;
      if (vertical) {
        seg.scale.set(thick, len, 1);
        seg.position.set(0, sign * offset, 0);
      } else {
        seg.scale.set(len, thick, 1);
        seg.position.set(sign * offset, 0, 0);
      }
    });
  }

  // 全息准星样式：外圈大小/厚度、红点大小、十字内径/长度/厚度
  function applyHoloStyle() {
    if (holoRing) {
      const oldMap = holoRing.material.map;
      holoRing.material.map = makeHoloRingTexture();
      holoRing.material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
      applyHoloRingDist();
    }
    applyHoloCross();
    if (holoDot) {
      const s = CONFIG.aim.holoDotSize;
      holoDot.scale.set(s, s, 1);
    }
  }

  // 瞄准镜高度 + Y/Z 偏移：镜框/玻璃/全息整体移动，支架随高度伸长，枪身不动
  let lastAppliedSightHeight = CONFIG.viewmodel.sightHeight;
  let lastAppliedSightOffsetY = CONFIG.viewmodel.sightOffsetY;
  let lastAppliedSightOffsetZ = CONFIG.viewmodel.sightOffsetZ;
  function applySightHeight() {
    const base = THREE.MathUtils.clamp(CONFIG.viewmodel.sightHeight, sightY, 0.28);
    CONFIG.viewmodel.sightHeight = base;
    const offY = CONFIG.viewmodel.sightOffsetY || 0;
    const offZ = CONFIG.viewmodel.sightOffsetZ || 0;
    const h = base + offY;
    lastAppliedSightHeight = base;
    lastAppliedSightOffsetY = offY;
    lastAppliedSightOffsetZ = offZ;
    adsPos.y = -h;
    HOLO_DOT_BASE.y = h;

    if (sightFrameGroup) {
      // GLB 的镜片/外壳几何烘焙在原生高度上，因此移动整组时用相对偏移
      sightFrameGroup.position.set(0, h - sightY, offZ);
    }
    if (holoGlass) {
      holoGlass.position.set(0, h, GLB_SIGHT_Z + offZ);
    }
    if (holoDot) holoDot.position.copy(HOLO_DOT_BASE);
    applyHoloRingDist();

    if (sightSupport) {
      const postH = Math.max(0, h - sightY);
      const supportH = postH + 0.0001;
      sightSupport.visible = postH > 0.0005;
      sightSupport.scale.y = supportH;
      sightSupport.position.set(0, RAIL_TOP_Y + supportH / 2, 0.013 + offZ);
    }
  }

  // 页面分化与 GLB 分化二选一；两者都保留，便于对照调参
  function applyReticleMode() {
    const useModel = CONFIG.aim.useModelReticle !== false;
    if (modelReticle) modelReticle.visible = useModel;
    if (holoOverlayGroup) holoOverlayGroup.visible = !useModel;
  }

  /* ---------------- 加载 GLB 枪模（不阻塞启动） ---------------- */
  const gltfLoader = new GLTFLoader();
  // 非阻塞预加载 Xbot.glb，供 Dummy 面板「使用 Xbot GLB 模型」开关随时切换
  gltfLoader.load(
    'Xbot.glb',
    (gltf) => {
      ragdoll.setXbotModel(gltf.scene);
    },
    undefined,
    () => { /* 加载失败时自动维持自建程序化战术假人 */ }
  );
  let gunModel = null;
  const loadStatusEl = document.getElementById('load-status');

  // GLB 下载期间场景、HUD、指针锁定与调参面板照常启动；
  // 枪模就绪后再挂到 gun 上，避免 79MB 资源把整个模块卡在顶层 await。
  function setupGunModel(gltf) {
    gunModel = gltf.scene;
    gunVisual.add(gunModel);

    // GLB 内置瞄具/镜片/分化节点
    sightFrameGroup = gunModel.getObjectByName('EOTech_HoloSight') || null;
    modelReticle = gunModel.getObjectByName('HoloReticle') || null;
    const modelLens = gunModel.getObjectByName('HoloGlassLens') || null;

    // 透明件排序：镜片不写深度，分化最后绘制，避免互相遮挡
    if (modelLens && modelLens.material) {
      modelLens.material.depthWrite = false;
      modelLens.material.needsUpdate = true;
      modelLens.renderOrder = 3;
    }
    if (modelReticle && modelReticle.material) {
      modelReticle.material.depthWrite = false;
      modelReticle.material.toneMapped = false;
      modelReticle.material.fog = false;
      modelReticle.material.needsUpdate = true;
      modelReticle.renderOrder = 4;
    }

    // 后加载的枪模子节点需要手动归入 viewmodel layer
    gunModel.traverse((obj) => {
      obj.layers.set(world.VIEWMODEL_LAYER);
      if (obj.isLight) obj.layers.enable(0);
    });

    // 自动适配新 GLB 的全息瞄具原生高度与垂直握把位置（必须转换回 gunModel 局部坐标）
    gunModel.updateMatrixWorld(true);
    if (modelReticle) {
      const reticleCenter = new THREE.Box3().setFromObject(modelReticle).getCenter(new THREE.Vector3());
      gunModel.worldToLocal(reticleCenter);
      if (Number.isFinite(reticleCenter.y) && reticleCenter.y > 0.02 && reticleCenter.y < 0.25) {
        sightY = reticleCenter.y;
      }
    }
    const fgObj = gunModel.getObjectByName('Vertical_Foregrip');
    if (fgObj) {
      const fgCenter = new THREE.Box3().setFromObject(fgObj).getCenter(new THREE.Vector3());
      gunModel.worldToLocal(fgCenter);
      if (Number.isFinite(fgCenter.z) && fgCenter.z < -0.05 && fgCenter.z > -0.55) {
        FOREGRIP_ANCHOR.set(fgCenter.x, fgCenter.y, fgCenter.z);
        if (leftHandGripGroup) leftHandGripGroup.position.copy(FOREGRIP_ANCHOR);
        if (typeof updateFpsHandsTransform === 'function') updateFpsHandsTransform();
      }
    }

    collectGunMaterials();
    setupBoltAssembly();
    applyReticleMode();
    applySightHeight();
    applyPivotIndicator();
    addDisplayGun();

    if (loadStatusEl) loadStatusEl.textContent = '';
  }

  gltfLoader.load(
    'gun.glb',
    setupGunModel,
    (ev) => {
      if (loadStatusEl && ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.floor((ev.loaded / ev.total) * 100));
        loadStatusEl.textContent = ` · 枪模加载 ${pct}%`;
      }
    },
    (err) => {
      console.error('GLB 枪模加载失败：', err);
      if (loadStatusEl) loadStatusEl.textContent = ' · 枪模加载失败';
    }
  );

  // 抬高瞄具时补在导轨与瞄具之间的支架
  sightSupport = new THREE.Mesh(
    new THREE.BoxGeometry(0.031, 1, 0.056),
    new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.66, metalness: 0.45 })
  );
  sightSupport.visible = false;
  gunVisual.add(sightSupport);

  /* ---------------- 页面可调全息分化（与 GLB 分化二选一） ---------------- */
  holoOverlayGroup = new THREE.Group();
  gunVisual.add(holoOverlayGroup);

  // 模板窗口：仅写 stencil（ref = 1），不写颜色与深度
  const glassMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp
  });
  holoGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.026), glassMat);
  holoGlass.position.set(0, sightY, GLB_SIGHT_Z);
  holoGlass.renderOrder = 1;
  holoOverlayGroup.add(holoGlass);

  // 双层全息分化：外圈（近）与中心点（远），共用 holoGlass 的模板缓冲
  const holoMat = (map) => new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc
  });

  holoRing = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), holoMat(makeHoloRingTexture()));
  holoRing.renderOrder = 2;
  holoOverlayGroup.add(holoRing);
  applyHoloRingDist();

  // 十字四段挂在外圈下，随外圈一起位移/缩放；中点在圆环半径上
  holoCross = new THREE.Group();
  const holoCrossMat = new THREE.MeshBasicMaterial({
    color: 0xe01f1f,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.EqualStencilFunc
  });
  const holoCrossGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(holoCrossGeo, holoCrossMat);
    seg.renderOrder = 2;
    holoCross.add(seg);
  }
  holoRing.add(holoCross);
  applyHoloCross();

  holoDot = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.68), holoMat(makeHoloDotTexture()));
  holoDot.position.copy(HOLO_DOT_BASE);
  holoDot.scale.set(CONFIG.aim.holoDotSize, CONFIG.aim.holoDotSize, 1);
  holoDot.renderOrder = 2;
  holoOverlayGroup.add(holoDot);

  // 枪口火光：M4 A2 鸟笼消焰器多瓣星芒 + 3 片轴向火舌
  function makeMuzzleStarTextures() {
    const variants = [];
    const lobeCounts = [5, 5, 4];
    const angleOffsets = [0, 0.34, 0.18];
    for (let v = 0; v < 3; v++) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
      bg.addColorStop(0, 'rgba(255, 251, 230, 0.98)');
      bg.addColorStop(0.22, 'rgba(255, 196, 88, 0.78)');
      bg.addColorStop(0.55, 'rgba(255, 92, 14, 0.28)');
      bg.addColorStop(1, 'rgba(255, 40, 0, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 128);

      const lobes = lobeCounts[v];
      const baseAngle = angleOffsets[v];
      for (let i = 0; i < lobes; i++) {
        const ang = baseAngle + (i / lobes) * Math.PI * 2 + (v === 1 ? (i % 2) * 0.12 : 0);
        const len = 46 + ((i + v) % 3) * 7;
        const spread = 0.22 + ((i * 2 + v) % 3) * 0.04;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        const grad = ctx.createLinearGradient(0, 0, len, 0);
        grad.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
        grad.addColorStop(0.38, 'rgba(255, 157, 46, 0.78)');
        grad.addColorStop(0.78, 'rgba(255, 59, 0, 0.35)');
        grad.addColorStop(1, 'rgba(255, 30, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, -3.5);
        ctx.quadraticCurveTo(len * 0.45, -len * spread, len, 0);
        ctx.quadraticCurveTo(len * 0.45, len * spread, 0, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      variants.push(tex);
    }
    return variants;
  }

  function makeMuzzleSideTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    // 轴向火舌：底部 (y=128) 为枪口，向上 (y=0) 喷射渐细
    const grad = ctx.createLinearGradient(64, 122, 64, 6);
    grad.addColorStop(0, 'rgba(255, 251, 230, 0.98)');
    grad.addColorStop(0.28, 'rgba(255, 168, 52, 0.82)');
    grad.addColorStop(0.68, 'rgba(255, 68, 8, 0.36)');
    grad.addColorStop(1, 'rgba(255, 30, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(50, 122);
    ctx.quadraticCurveTo(22, 74, 58, 10);
    ctx.lineTo(64, 4);
    ctx.lineTo(70, 10);
    ctx.quadraticCurveTo(106, 74, 78, 122);
    ctx.closePath();
    ctx.fill();

    const core = ctx.createRadialGradient(64, 114, 0, 64, 108, 36);
    core.addColorStop(0, 'rgba(255, 255, 245, 0.95)');
    core.addColorStop(0.5, 'rgba(255, 200, 95, 0.5)');
    core.addColorStop(1, 'rgba(255, 120, 20, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 60, 128, 68);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  muzzleStarTextures = makeMuzzleStarTextures();
  const muzzleSideTexture = makeMuzzleSideTexture();

  muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.copy(MUZZLE_LOCAL);
  muzzleFlashGroup.visible = false;
  gunVisual.add(muzzleFlashGroup);

  const makeFlashMat = (map) => new THREE.MeshBasicMaterial({
    map,
    color: 0xffeed8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: true
  });

  const starMatA = makeFlashMat(muzzleStarTextures[0]);
  const starMatB = makeFlashMat(muzzleStarTextures[1]);
  muzzleStarMats.push(starMatA, starMatB);

  const starPlaneA = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), starMatA);
  starPlaneA.position.z = -0.006;
  starPlaneA.renderOrder = 4;
  starPlaneA.userData.isVfx = true;

  const starPlaneB = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), starMatB);
  starPlaneB.position.z = -0.012;
  starPlaneB.rotation.z = 0.6;
  starPlaneB.renderOrder = 4;
  starPlaneB.userData.isVfx = true;
  muzzleFlashGroup.add(starPlaneA, starPlaneB);

  const axialGeo = new THREE.PlaneGeometry(0.095, 0.19);
  for (let i = 0; i < 3; i++) {
    const sMat = makeFlashMat(muzzleSideTexture);
    muzzleSideMats.push(sMat);
    const jet = new THREE.Mesh(axialGeo, sMat);
    // 让平面本地 +Y 指向枪口前方 (-Z)，并绕 Z 轴分布 0 / 60 / 120 度
    jet.rotation.order = 'ZYX';
    jet.rotation.x = -Math.PI / 2;
    jet.rotation.z = (i * Math.PI) / 3;
    jet.position.z = -0.095;
    jet.renderOrder = 4;
    jet.userData.isVfx = true;
    muzzleFlashGroup.add(jet);
  }

  muzzleLight = new THREE.PointLight(0xffe4ad, 0, 9, 2);
  muzzleLight.position.set(0, 0.018, -0.630);
  gunVisual.add(muzzleLight);

  function makeHeatGlowShader(slotStart = 1.1, slotCount = 6.0, slotFade = 1.0, defaultGrad = 0.75) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uHeat: { value: 0 },
        uColorLow: { value: new THREE.Color(0x3d0600) },
        uColorMid: { value: new THREE.Color(0xc81e04) },
        uColorHigh: { value: new THREE.Color(0xff7b1c) },
        uIntensity: { value: 1.0 },
        uCenter: { value: 0.48 },
        uGrad: { value: defaultGrad }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uHeat;
        uniform vec3 uColorLow;
        uniform vec3 uColorMid;
        uniform vec3 uColorHigh;
        uniform float uIntensity;
        uniform float uCenter;
        uniform float uGrad;
        varying vec2 vUv;
        void main() {
          float midDist = abs(vUv.y - uCenter);
          float grad = clamp(uGrad, 0.0, 2.0);
          float denom = max(0.08, 1.0 - min(grad, 1.8) * 0.48);
          float localHeat = clamp((uHeat - midDist * grad * 0.75) / denom, 0.0, 1.0);
          // grad=0 时两端无硬性过渡衰减，随 grad 增大逐步引入柔和边缘衰减
          float fadeAmt = clamp(grad * 1.5, 0.0, 1.0);
          float edgeFade = mix(1.0, smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y) * 0.25), fadeAmt);
          float slotMask = 1.0;
          if (vUv.y > ${slotStart.toFixed(2)}) {
            float slot = fract(vUv.x * ${slotCount.toFixed(1)});
            if (slot > 0.3 && slot < 0.7) slotMask = ${slotFade.toFixed(2)};
          }
          float alpha = pow(localHeat, 1.4) * 0.85 * edgeFade * slotMask * clamp(uIntensity, 0.0, 3.0);
          vec3 col = localHeat < 0.5
            ? mix(uColorLow, uColorMid, localHeat * 2.0)
            : mix(uColorMid, uColorHigh, (localHeat - 0.5) * 2.0);
          col *= uIntensity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
  }

  // 枪管连发积热热辉（覆盖 -0.100 ~ -0.540 枪管段，不含止退器）
  heatGlowMat = makeHeatGlowShader(1.1, 6.0, 1.0, 0.75);
  heatGlowMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0116, 0.0116, 0.440, 18, 1, true),
    heatGlowMat
  );
  heatGlowMesh.rotation.x = -Math.PI / 2;
  heatGlowMesh.position.set(0, 0, -0.320);
  heatGlowMesh.renderOrder = 2;
  heatGlowMesh.visible = false;
  heatGlowMesh.userData.isVfx = true;
  gunVisual.add(heatGlowMesh);

  // 枪口止退器独立连发积热热辉（覆盖 -0.540 ~ -0.599 止退器段，默认整体同时平滑渐变）
  brakeHeatMat = makeHeatGlowShader(0.15, 4.0, 0.65, 0.0);
  brakeHeatMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0126, 0.0126, 0.060, 18, 1, true),
    brakeHeatMat
  );
  brakeHeatMesh.rotation.x = -Math.PI / 2;
  brakeHeatMesh.position.set(0, 0, -0.5695);
  brakeHeatMesh.renderOrder = 2;
  brakeHeatMesh.visible = false;
  brakeHeatMesh.userData.isVfx = true;
  gunVisual.add(brakeHeatMesh);

  // 枪机往复与防尘盖装配（优先使用 GLB 节点，否则在抛壳窗外侧生成活动组件）
  function setupBoltAssembly() {
    if (boltCarrierPivot || boltCarrierNode) return;
    const glbBolt = gunModel ? gunModel.getObjectByName('BoltCarrier') : null;
    const glbCover = gunModel ? gunModel.getObjectByName('DustCover') : null;
    if (glbBolt) {
      boltCarrierNode = glbBolt;
      boltCarrierBaseZ = glbBolt.position.z;
      if (glbCover) {
        dustCoverPivot = glbCover;
      }
      return;
    }

    const boltGroup = new THREE.Group();
    boltGroup.userData.isVfx = true;

    const recessMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e11,
      roughness: 0.95,
      metalness: 0.1
    });
    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.0005, 0.0135, 0.062), recessMat);
    recess.position.set(0.0201, 0.001, -0.018);
    recess.userData.isVfx = true;
    boltGroup.add(recess);

    boltCarrierPivot = new THREE.Group();
    boltCarrierPivot.position.set(0.0206, 0.001, 0.013);
    boltCarrierPivot.userData.isVfx = true;

    const carrierMat = new THREE.MeshStandardMaterial({
      color: 0x555c66,
      roughness: 0.34,
      metalness: 0.78
    });
    const carrierMesh = new THREE.Mesh(new THREE.BoxGeometry(0.0010, 0.0115, 0.060), carrierMat);
    carrierMesh.position.set(0, 0, -0.030);
    carrierMesh.userData.isVfx = true;
    boltCarrierPivot.add(carrierMesh);

    const ventMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9, metalness: 0.2 });
    const ventGeo = new THREE.BoxGeometry(0.0004, 0.0022, 0.0022);
    for (let i = 0; i < 2; i++) {
      const vent = new THREE.Mesh(ventGeo, ventMat);
      vent.position.set(0.0005, 0.001, -0.026 - i * 0.005);
      vent.userData.isVfx = true;
      boltCarrierPivot.add(vent);
    }
    boltGroup.add(boltCarrierPivot);

    dustCoverPivot = new THREE.Group();
    dustCoverPivot.position.set(0.0209, -0.0065, -0.018);
    dustCoverPivot.userData.isVfx = true;

    const coverMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      roughness: 0.45,
      metalness: 0.65
    });
    const coverMesh = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.014, 0.064), coverMat);
    coverMesh.position.set(0, 0.007, 0);
    coverMesh.userData.isVfx = true;
    dustCoverPivot.add(coverMesh);
    boltGroup.add(dustCoverPivot);

    boltGroup.traverse((obj) => obj.layers.set(world.VIEWMODEL_LAYER));
    gunVisual.add(boltGroup);
  }

  applyReticleMode();
  applySightHeight();

  /* ---------------- 后坐力旋转中心指示器 ---------------- */
  const gunMaterialState = [];
  function collectGunMaterials() {
    const seen = new Set(gunMaterialState.map((s) => s.mat.uuid));
    gun.traverse((obj) => {
      if (!obj.isMesh || !obj.material || !obj.material.isMeshStandardMaterial) return;
      // 镜片、GLB 分化与特效网格不参与“旋转中心半透明”处理
      if (obj.name === 'HoloReticle' || obj.name === 'HoloGlassLens' || (obj.userData && obj.userData.isVfx)) return;
      if (seen.has(obj.material.uuid)) return;
      seen.add(obj.material.uuid);
      gunMaterialState.push({
        mat: obj.material,
        transparent: obj.material.transparent,
        opacity: obj.material.opacity,
        depthWrite: obj.material.depthWrite
      });
    });
  }
  collectGunMaterials();

  const pivotIndicator = new THREE.Group();
  pivotIndicator.visible = false;

  function makePivotIndicator(color) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), mat);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0018, 8, 32), mat);
    const ringB = ringA.clone();
    ringB.rotation.x = Math.PI / 2;
    const ringC = ringA.clone();
    ringC.rotation.y = Math.PI / 2;
    [core, ringA, ringB, ringC].forEach((m) => {
      m.renderOrder = 999;
      m.frustumCulled = false;
    });
    group.add(core, ringA, ringB, ringC);
    return group;
  }

  // 三个旋转轴各自的旋转中心：X 俯仰红、Y 偏航绿、Z 滚转蓝
  const pivotIndicatorPitch = makePivotIndicator(0xff5b5b);
  const pivotIndicatorYaw = makePivotIndicator(0x5bff8d);
  const pivotIndicatorRoll = makePivotIndicator(0x5b8dff);
  pivotIndicator.add(pivotIndicatorPitch, pivotIndicatorYaw, pivotIndicatorRoll);
  gun.add(pivotIndicator);

  /* ---------------- 第一人称双手（左手握垂直握把 + 右手握扳机握把） ---------------- */
  const fpsHandsGroup = new THREE.Group();
  fpsHandsGroup.name = 'FpsHandsGroup';
  gunVisual.add(fpsHandsGroup);

  const FOREGRIP_ANCHOR = new THREE.Vector3(0, -0.095, -0.205);
  const TRIGGER_GRIP_ANCHOR = new THREE.Vector3(0, -0.095, 0.084);
  const _handSegA = new THREE.Vector3();
  const _handSegB = new THREE.Vector3();
  const _handSegDir = new THREE.Vector3();
  const _handSegUp = new THREE.Vector3(0, 1, 0);
  const _handSegQuat = new THREE.Quaternion();

  let leftHandGripGroup = null;
  let rightHandGripGroup = null;
  let leftWristSeg = null;
  let leftForearmSeg = null;
  let rightWristSeg = null;
  let rightForearmSeg = null;

  function createDynamicSegment(parent, mat, baseRadius) {
    // 单位高度圆柱（半径 = 1），通过 scale 动态控制粗细与长度
    const geo = new THREE.CylinderGeometry(1, 1.18, 1, 12);
    const mesh = new THREE.Mesh(geo, mat);
    parent.add(mesh);
    const capA = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
    const capB = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mat);
    parent.add(capA, capB);
    return { mesh, capA, capB, baseRadius };
  }

  function updateDynamicSegment(seg, a, b, radiusScale) {
    if (!seg) return;
    _handSegDir.subVectors(b, a);
    const len = _handSegDir.length();
    if (len < 1e-4) {
      seg.mesh.visible = seg.capA.visible = seg.capB.visible = false;
      return;
    }
    const r = seg.baseRadius * radiusScale;
    seg.mesh.visible = seg.capA.visible = seg.capB.visible = true;
    seg.mesh.position.addVectors(a, b).multiplyScalar(0.5);
    _handSegQuat.setFromUnitVectors(_handSegUp, _handSegDir.divideScalar(len));
    seg.mesh.quaternion.copy(_handSegQuat);
    seg.mesh.scale.set(r, len, r);
    seg.capA.position.copy(a);
    seg.capA.scale.setScalar(r * 1.15);
    seg.capB.position.copy(b);
    seg.capB.scale.setScalar(r * 0.98);
  }

  (function buildFpsHands() {
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x24282e,
      roughness: 0.86,
      metalness: 0.05
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.72,
      metalness: 0.1
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x2d333b,
      roughness: 0.92,
      metalness: 0.02
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      roughness: 0.78,
      metalness: 0.08
    });

    function addStaticLimb(parent, a, b, rTop, rBot, mat) {
      _handSegA.set(a[0], a[1], a[2]);
      _handSegB.set(b[0], b[1], b[2]);
      _handSegDir.subVectors(_handSegB, _handSegA);
      const len = _handSegDir.length();
      if (len < 1e-4) return null;
      const geo = new THREE.CylinderGeometry(rTop, rBot, len, 10);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.addVectors(_handSegA, _handSegB).multiplyScalar(0.5);
      _handSegQuat.setFromUnitVectors(_handSegUp, _handSegDir.divideScalar(len));
      mesh.quaternion.copy(_handSegQuat);
      parent.add(mesh);

      const jA = new THREE.Mesh(new THREE.SphereGeometry(rBot * 0.96, 8, 6), mat);
      jA.position.copy(_handSegA);
      parent.add(jA);
      const jB = new THREE.Mesh(new THREE.SphereGeometry(rTop * 0.96, 8, 6), mat);
      jB.position.copy(_handSegB);
      parent.add(jB);
      return mesh;
    }

    // 圆润椭球手掌（替代方块 Cube，避免生硬棱角遮挡握把）
    function addRoundedPalm(parent, pos, scale, rot, mat) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(m);
      return m;
    }

    // ===== 1. 左手：以垂直握把中心 (0, -0.095, -0.205) 为局部原点 =====
    leftHandGripGroup = new THREE.Group();
    leftHandGripGroup.name = 'LeftHandForegrip';
    leftHandGripGroup.position.copy(FOREGRIP_ANCHOR);
    fpsHandsGroup.add(leftHandGripGroup);

    // 圆润贴合的左手掌与指背护垫（相对 FOREGRIP_ANCHOR）
    addRoundedPalm(leftHandGripGroup, [-0.023, 0.000, 0.008], [0.014, 0.036, 0.028], [0.12, 0.25, -0.08], gloveMat);
    addRoundedPalm(leftHandGripGroup, [-0.031, 0.002, -0.006], [0.008, 0.030, 0.012], [0.08, 0.22, -0.06], padMat);

    // 左手四指（食、中、无名、小指）紧贴垂直握把前侧与右侧环绕
    const lFingerYs = [0.026, 0.009, -0.008, -0.024];
    const lFingerRadii = [0.0080, 0.0084, 0.0078, 0.0070];
    for (let i = 0; i < 4; i++) {
      const fy = lFingerYs[i];
      const r = lFingerRadii[i];
      const p0 = [-0.021, fy, -0.008];
      const p1 = [0.003, fy - 0.001, -0.021];
      const p2 = [0.020, fy - 0.002, -0.003];
      addStaticLimb(leftHandGripGroup, p0, p1, r, r, gloveMat);
      addStaticLimb(leftHandGripGroup, p1, p2, r * 0.92, r * 0.96, padMat);
    }

    // 左手拇指（绕过握把后上侧扣住护木下沿）
    addStaticLimb(leftHandGripGroup, [-0.021, 0.024, 0.022], [-0.010, 0.036, 0.020], 0.0090, 0.0096, gloveMat);
    addStaticLimb(leftHandGripGroup, [-0.010, 0.036, 0.020], [0.013, 0.036, 0.010], 0.0082, 0.0088, padMat);

    // 左手腕与左小臂（动态连接手掌后沿与可调左臂起始点）
    leftWristSeg = createDynamicSegment(fpsHandsGroup, cuffMat, 0.025);
    leftForearmSeg = createDynamicSegment(fpsHandsGroup, sleeveMat, 0.034);

    // ===== 2. 右手：以扳机握把中心 (0, -0.095, +0.084) 为局部原点 =====
    rightHandGripGroup = new THREE.Group();
    rightHandGripGroup.name = 'RightHandTriggerGrip';
    rightHandGripGroup.position.copy(TRIGGER_GRIP_ANCHOR);
    fpsHandsGroup.add(rightHandGripGroup);

    // 圆润贴合的右手掌与指背护垫（相对 TRIGGER_GRIP_ANCHOR）
    addRoundedPalm(rightHandGripGroup, [0.023, 0.004, 0.005], [0.014, 0.035, 0.028], [0.30, -0.22, 0.06], gloveMat);
    addRoundedPalm(rightHandGripGroup, [0.031, 0.006, -0.012], [0.008, 0.028, 0.012], [0.26, -0.20, 0.05], padMat);

    // 右手食指（向前伸入护圈搭在扳机上）
    addStaticLimb(rightHandGripGroup, [0.022, 0.032, -0.016], [0.016, 0.038, -0.042], 0.0078, 0.0084, gloveMat);
    addStaticLimb(rightHandGripGroup, [0.016, 0.038, -0.042], [0.002, 0.039, -0.051], 0.0070, 0.0076, padMat);

    // 右手中指、无名指、小指（绕过扳机握把前侧握紧）
    const rFingerYs = [0.012, -0.005, -0.022];
    const rFingerZs = [-0.028, -0.020, -0.012];
    const rFingerRadii = [0.0084, 0.0078, 0.0070];
    for (let i = 0; i < 3; i++) {
      const fy = rFingerYs[i];
      const fz = rFingerZs[i];
      const r = rFingerRadii[i];
      const p0 = [0.022, fy, fz + 0.014];
      const p1 = [-0.002, fy - 0.001, fz - 0.004];
      const p2 = [-0.020, fy - 0.002, fz + 0.015];
      addStaticLimb(rightHandGripGroup, p0, p1, r, r, gloveMat);
      addStaticLimb(rightHandGripGroup, p1, p2, r * 0.92, r * 0.96, padMat);
    }

    // 右手拇指（绕过握把后侧扣住虎口）
    addStaticLimb(rightHandGripGroup, [0.015, 0.028, 0.020], [-0.010, 0.035, 0.012], 0.0090, 0.0096, gloveMat);
    addStaticLimb(rightHandGripGroup, [-0.010, 0.035, 0.012], [-0.021, 0.033, -0.012], 0.0080, 0.0088, padMat);

    // 右手腕与右小臂（动态连接手掌后沿与可调右臂起始点）
    rightWristSeg = createDynamicSegment(fpsHandsGroup, cuffMat, 0.025);
    rightForearmSeg = createDynamicSegment(fpsHandsGroup, sleeveMat, 0.034);
  })();

  const _lWristStart = new THREE.Vector3();
  const _lWristEnd = new THREE.Vector3();
  const _lArmOrigin = new THREE.Vector3();
  const _rWristStart = new THREE.Vector3();
  const _rWristEnd = new THREE.Vector3();
  const _rArmOrigin = new THREE.Vector3();

  function updateFpsHandsTransform() {
    const show = CONFIG.viewmodel.showHands !== false;
    fpsHandsGroup.visible = show;
    if (!show) return;

    const hScale = THREE.MathUtils.clamp(CONFIG.viewmodel.handScale ?? 1.0, 0.5, 2.0);
    const aScale = THREE.MathUtils.clamp(CONFIG.viewmodel.armScale ?? 1.0, 0.5, 2.0);
    const lOffX = CONFIG.viewmodel.leftHandOffsetX ?? 0;
    const lOffY = CONFIG.viewmodel.leftHandOffsetY ?? 0;
    const lOffZ = CONFIG.viewmodel.leftHandOffsetZ ?? 0;
    if (leftHandGripGroup) {
      leftHandGripGroup.scale.setScalar(hScale);
      leftHandGripGroup.position.set(
        FOREGRIP_ANCHOR.x + lOffX,
        FOREGRIP_ANCHOR.y + lOffY,
        FOREGRIP_ANCHOR.z + lOffZ
      );
    }
    const rOffX = CONFIG.viewmodel.rightHandOffsetX ?? 0;
    const rOffY = CONFIG.viewmodel.rightHandOffsetY ?? 0;
    const rOffZ = CONFIG.viewmodel.rightHandOffsetZ ?? 0;
    if (rightHandGripGroup) {
      rightHandGripGroup.scale.setScalar(hScale);
      rightHandGripGroup.position.set(
        TRIGGER_GRIP_ANCHOR.x + rOffX,
        TRIGGER_GRIP_ANCHOR.y + rOffY,
        TRIGGER_GRIP_ANCHOR.z + rOffZ
      );
    }

    // 左臂：从左手掌后沿 -> 左手腕袖口 -> 可调左臂起始点
    _lWristStart.set(
      FOREGRIP_ANCHOR.x + lOffX - 0.028 * hScale,
      FOREGRIP_ANCHOR.y + lOffY - 0.008 * hScale,
      FOREGRIP_ANCHOR.z + lOffZ + 0.034 * hScale
    );
    _lArmOrigin.set(
      CONFIG.viewmodel.leftArmOriginX ?? -0.34,
      CONFIG.viewmodel.leftArmOriginY ?? -0.22,
      CONFIG.viewmodel.leftArmOriginZ ?? 0.14
    );
    _lWristEnd.lerpVectors(_lWristStart, _lArmOrigin, 0.22);
    updateDynamicSegment(leftWristSeg, _lWristEnd, _lWristStart, aScale * (0.6 + 0.4 * hScale));
    updateDynamicSegment(leftForearmSeg, _lArmOrigin, _lWristEnd, aScale);

    // 右臂：从右手掌后沿 -> 右手腕袖口 -> 可调右臂起始点
    _rWristStart.set(
      TRIGGER_GRIP_ANCHOR.x + rOffX + 0.028 * hScale,
      TRIGGER_GRIP_ANCHOR.y + rOffY - 0.008 * hScale,
      TRIGGER_GRIP_ANCHOR.z + rOffZ + 0.034 * hScale
    );
    _rArmOrigin.set(
      CONFIG.viewmodel.rightArmOriginX ?? 0.16,
      CONFIG.viewmodel.rightArmOriginY ?? -0.22,
      CONFIG.viewmodel.rightArmOriginZ ?? 0.42
    );
    _rWristEnd.lerpVectors(_rWristStart, _rArmOrigin, 0.22);
    updateDynamicSegment(rightWristSeg, _rWristEnd, _rWristStart, aScale * (0.6 + 0.4 * hScale));
    updateDynamicSegment(rightForearmSeg, _rArmOrigin, _rWristEnd, aScale);
  }
  updateFpsHandsTransform();

  // 枪模只在独立 viewmodel pass 中渲染；枪口光同时保留在世界 pass，照亮环境
  world.viewmodelRoot.traverse((obj) => obj.layers.set(world.VIEWMODEL_LAYER));
  muzzleLight.layers.enable(0);

  /* ---------------- 地图中央静态枪模展示 ---------------- */
  function addDisplayGun() {
    const displayMat = new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.85, metalness: 0.15 });
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.30, 1.00, 0.30), displayMat);
    pedestal.position.set(0, 0.50, -9.5);
    pedestal.layers.set(0);
    world.scene.add(pedestal);

    const displayGun = gun.clone(true);
    const displayVisual = displayGun.getObjectByName('GunVisualRoot');
    if (displayVisual) displayVisual.rotation.set(0, 0, 0);
    const displayHands = displayGun.getObjectByName('FpsHandsGroup');
    if (displayHands) displayHands.visible = false;
    const displayMats = new Map();
    displayGun.traverse((obj) => {
      obj.layers.set(0);
      if (obj.isLight) {
        obj.visible = false;
        return;
      }
      if (!obj.isMesh || !obj.material) return;
      // 静态展示不显示镜片、分化、火光、特效网格、Sprite 与旋转中心指示器
      if (obj.name === 'HoloReticle' || obj.name === 'HoloGlassLens' ||
          obj.isSprite || (obj.userData && obj.userData.isVfx) ||
          obj.material.isMeshBasicMaterial) {
        obj.visible = false;
        return;
      }
      if (obj.material.isMeshStandardMaterial) {
        if (!displayMats.has(obj.material)) {
          const m = obj.material.clone();
          m.color.setHex(0x8794a3);
          m.roughness = 0.55;
          m.metalness = 0.3;
          displayMats.set(obj.material, m);
        }
        obj.material = displayMats.get(obj.material);
      }
    });
    displayGun.position.set(0, 1.16, -9.5);
    displayGun.rotation.set(0, Math.PI / 2, 0);
    world.scene.add(displayGun);
  }

  function gunToViewmodelPos(localVec, out) {
    gun.updateMatrix();
    return out.copy(localVec).applyMatrix4(gun.matrix);
  }

  function applyPivotIndicator() {
    const on = !!CONFIG.viewmodel.showPivot;
    pivotIndicator.visible = on;
    for (const s of gunMaterialState) {
      if (on) {
        s.mat.transparent = true;
        s.mat.opacity = 0.22;
        s.mat.depthWrite = false;
      } else {
        s.mat.transparent = s.transparent;
        s.mat.opacity = s.opacity;
        s.mat.depthWrite = s.depthWrite;
      }
      s.mat.needsUpdate = true;
    }
  }

  function syncSightHeight() {
    if (CONFIG.viewmodel.sightHeight !== lastAppliedSightHeight ||
        (CONFIG.viewmodel.sightOffsetY || 0) !== lastAppliedSightOffsetY ||
        (CONFIG.viewmodel.sightOffsetZ || 0) !== lastAppliedSightOffsetZ) {
      applySightHeight();
    }
  }

  function applyPose(x, y, z, kickX, kickY, kickZ, adsT) {
    PIVOT_PITCH.set(
      GUN_PIVOT.x + (CONFIG.viewmodel.pivotPitchX || 0),
      GUN_PIVOT.y + (CONFIG.viewmodel.pivotPitchY || 0),
      GUN_PIVOT.z + (CONFIG.viewmodel.pivotPitchZ || 0)
    );
    PIVOT_YAW.set(
      GUN_PIVOT.x + (CONFIG.viewmodel.pivotYawX || 0),
      GUN_PIVOT.y + (CONFIG.viewmodel.pivotYawY || 0),
      GUN_PIVOT.z + (CONFIG.viewmodel.pivotYawZ || 0)
    );
    PIVOT_ROLL.set(
      GUN_PIVOT.x + (CONFIG.viewmodel.pivotRollX || 0),
      GUN_PIVOT.y + (CONFIG.viewmodel.pivotRollY || 0),
      GUN_PIVOT.z + (CONFIG.viewmodel.pivotRollZ || 0)
    );

    pivotIndicatorPitch.position.copy(PIVOT_PITCH);
    pivotIndicatorYaw.position.copy(PIVOT_YAW);
    pivotIndicatorRoll.position.copy(PIVOT_ROLL);

    kickRotX.makeRotationX(kickX);
    kickRotY.makeRotationY(kickY);
    kickRotZ.makeRotationZ(kickZ);

    // 与 Euler XYZ 的旋转矩阵顺序一致：先绕 Z 滚转，再绕 Y 偏航，最后绕 X 俯仰。
    pivotOffset.set(0, 0, 0);
    pivotOffset.sub(PIVOT_ROLL).applyMatrix4(kickRotZ).add(PIVOT_ROLL);
    pivotOffset.sub(PIVOT_YAW).applyMatrix4(kickRotY).add(PIVOT_YAW);
    pivotOffset.sub(PIVOT_PITCH).applyMatrix4(kickRotX).add(PIVOT_PITCH);

    gun.position.set(
      x + pivotOffset.x,
      y + pivotOffset.y,
      z + pivotOffset.z
    );
    gun.rotation.set(
      THREE.MathUtils.lerp(hipRot.x, 0, adsT) + kickX,
      THREE.MathUtils.lerp(hipRot.y, 0, adsT) + kickY,
      THREE.MathUtils.lerp(hipRot.z, 0, adsT) + kickZ
    );
    // 纯视觉旋转仅施加在子节点 gunVisual 上，不改变 gun.matrixWorld（腰射/瞄准射线等源不受影响）
    const visRotScale = CONFIG.viewmodel.visualRotAdsReset ? (1 - adsT) : 1;
    gunVisual.rotation.set(
      THREE.MathUtils.degToRad(CONFIG.viewmodel.visualRotPitch || 0) * visRotScale,
      THREE.MathUtils.degToRad(CONFIG.viewmodel.visualRotYaw || 0) * visRotScale,
      THREE.MathUtils.degToRad(CONFIG.viewmodel.visualRotRoll || 0) * visRotScale
    );
    updateFpsHandsTransform();
  }

  function startFlash(adsT) {
    muzzleTimer = MUZZLE_FLASH_DURATION;
    muzzleLightPeak = 28 * (0.85 + Math.random() * 0.30);
    muzzleLight.intensity = muzzleLightPeak;
    muzzleLight.color.copy(MUZZLE_COLOR_HOT);
    if (muzzleFlashGroup) {
      muzzleStarMats[0].map = muzzleStarTextures[Math.floor(Math.random() * muzzleStarTextures.length)];
      muzzleStarMats[1].map = muzzleStarTextures[Math.floor(Math.random() * muzzleStarTextures.length)];
      muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      const flashScale = (0.82 + Math.random() * 0.46) * THREE.MathUtils.lerp(1.0, 0.72, adsT);
      muzzleFlashGroup.scale.setScalar(flashScale);
      muzzleFlashGroup.visible = true;
    }
    barrelHeat = Math.min(1, barrelHeat + (CONFIG.viewmodel.barrelHeatPerShot ?? 0.045));
    brakeHeat = Math.min(1, brakeHeat + (CONFIG.viewmodel.brakeHeatPerShot ?? 0.06));
    boltCycling = true;
    boltCycleTime = 0;
    dustCoverTarget = -Math.PI * 0.58;
  }

  function updateFlash(dt) {
    if (muzzleTimer > 0) {
      muzzleTimer = Math.max(0, muzzleTimer - dt);
      const k = muzzleTimer / MUZZLE_FLASH_DURATION;
      const starOp = 0.95 * Math.pow(k, 1.8);
      const sideOp = 0.78 * Math.pow(k, 1.9);
      for (const m of muzzleStarMats) m.opacity = starOp;
      for (const m of muzzleSideMats) m.opacity = sideOp;
      if (muzzleFlashGroup) muzzleFlashGroup.visible = starOp > 0.005;
      muzzleLight.intensity = muzzleLightPeak * k * k;
      muzzleLight.color.lerpColors(MUZZLE_COLOR_COOL, MUZZLE_COLOR_HOT, k);
    } else {
      if (muzzleFlashGroup) muzzleFlashGroup.visible = false;
      muzzleLight.intensity = 0;
    }
  }

  function initHeat() {
    const _heatLocal = new THREE.Vector3();
    /* ---------------- 连发积热热浪微光池 & 枪机动画 ---------------- */
    function makeMirageTexture() {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(16, 128, 16, 0);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.28, 'rgba(255, 240, 220, 0.55)');
      g.addColorStop(0.62, 'rgba(255, 248, 236, 0.45)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(16, 124);
      ctx.bezierCurveTo(6, 92, 26, 56, 14, 16);
      ctx.lineTo(18, 12);
      ctx.bezierCurveTo(28, 52, 10, 90, 18, 124);
      ctx.closePath();
      ctx.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const miragePool = [];
    const miragePos = new THREE.Vector3();
    (function initMirage() {
      const tex = makeMirageTexture();
      for (let i = 0; i < 6; i++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          color: 0xffe8d0,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: true,
          toneMapped: false
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        sprite.renderOrder = 3;
        sprite.layers.set(world.VIEWMODEL_LAYER);
        world.viewmodelRoot.add(sprite);
        miragePool.push({
          sprite,
          age: (i / 6) * 0.55,
          life: 0.55,
          zLocal: -0.37 - (i / 5) * 0.13,
          phase: i * 1.3
        });
      }
    })();

    function updateBolt(dt) {
      if (dustCoverPivot) {
        dustCoverPivot.rotation.z += (dustCoverTarget - dustCoverPivot.rotation.z) * Math.min(1, dt * 36);
      }
      if (!boltCycling) return;
      boltCycleTime += dt;
      const total = 0.046;
      let k = 0;
      if (boltCycleTime < 0.014) {
        k = boltCycleTime / 0.014;
      } else if (boltCycleTime < total) {
        const r = (boltCycleTime - 0.014) / (total - 0.014);
        k = Math.pow(1 - r, 1.5);
      } else {
        boltCycling = false;
        k = 0;
      }
      if (boltCarrierNode) {
        boltCarrierNode.position.z = boltCarrierBaseZ + k * 0.048;
      } else if (boltCarrierPivot) {
        boltCarrierPivot.scale.z = 1 - k * 0.84;
      }
    }

    function updateBarrelHeat(dt) {
      const coolRate = CONFIG.viewmodel.barrelHeatCoolRate ?? 1.0;
      barrelHeat = Math.max(0, barrelHeat - (0.045 + 0.14 * barrelHeat) * coolRate * dt);

      if (heatGlowMesh && heatGlowMat) {
        if (barrelHeat > 0.12) {
          const ht = (barrelHeat - 0.12) / 0.88;
          heatGlowMesh.visible = true;
          heatGlowMat.uniforms.uHeat.value = ht;
          heatGlowMat.uniforms.uColorLow.value.set(CONFIG.viewmodel.barrelHeatColorLow || '#3d0600');
          heatGlowMat.uniforms.uColorMid.value.set(CONFIG.viewmodel.barrelHeatColorMid || '#c81e04');
          heatGlowMat.uniforms.uColorHigh.value.set(CONFIG.viewmodel.barrelHeatColorHigh || '#ff7b1c');
          heatGlowMat.uniforms.uIntensity.value = CONFIG.viewmodel.barrelHeatIntensity ?? 1.0;
          heatGlowMat.uniforms.uCenter.value = CONFIG.viewmodel.barrelHeatCenter ?? 0.48;
          heatGlowMat.uniforms.uGrad.value = CONFIG.viewmodel.barrelHeatGrad ?? 0.75;
        } else {
          heatGlowMesh.visible = false;
          heatGlowMat.uniforms.uHeat.value = 0;
        }
      }

      const brakeCool = CONFIG.viewmodel.brakeHeatCoolRate ?? 1.25;
      brakeHeat = Math.max(0, brakeHeat - (0.045 + 0.14 * brakeHeat) * brakeCool * dt);

      if (brakeHeatMesh && brakeHeatMat) {
        if (brakeHeat > 0.10) {
          const bht = (brakeHeat - 0.10) / 0.90;
          brakeHeatMesh.visible = true;
          brakeHeatMat.uniforms.uHeat.value = bht;
          brakeHeatMat.uniforms.uColorLow.value.set(CONFIG.viewmodel.brakeHeatColorLow || '#4a0800');
          brakeHeatMat.uniforms.uColorMid.value.set(CONFIG.viewmodel.brakeHeatColorMid || '#e02805');
          brakeHeatMat.uniforms.uColorHigh.value.set(CONFIG.viewmodel.brakeHeatColorHigh || '#ff9a2e');
          brakeHeatMat.uniforms.uIntensity.value = CONFIG.viewmodel.brakeHeatIntensity ?? 1.15;
          brakeHeatMat.uniforms.uCenter.value = CONFIG.viewmodel.brakeHeatCenter ?? 0.5;
          brakeHeatMat.uniforms.uGrad.value = CONFIG.viewmodel.brakeHeatGrad ?? 0.0;
        } else {
          brakeHeatMesh.visible = false;
          brakeHeatMat.uniforms.uHeat.value = 0;
        }
      }

      const peakHeat = Math.max(barrelHeat, brakeHeat);
      const heatFactor = peakHeat > 0.20 ? (peakHeat - 0.20) / 0.80 : 0;
      for (const m of miragePool) {
        if (heatFactor <= 0.001) {
          m.sprite.visible = false;
          continue;
        }
        m.age += dt;
        if (m.age >= m.life) {
          m.age %= m.life;
          m.zLocal = -0.37 - Math.random() * 0.22;
        }
        const t = m.age / m.life;
        _heatLocal.set(
          Math.sin(t * 7 + m.phase) * 0.004,
          0.015 + t * 0.065,
          m.zLocal
        );
        gunToViewmodelPos(_heatLocal, miragePos);
        m.sprite.position.copy(miragePos);
        m.sprite.scale.set(0.014 + t * 0.012, 0.036 + t * 0.024, 1);
        m.sprite.material.opacity = Math.sin(t * Math.PI) * (0.025 + 0.030 * heatFactor);
        m.sprite.visible = true;
      }
    }
    return { updateBarrelHeat, updateBolt };
  }

  return {
    MUZZLE_LOCAL, gunToViewmodelPos, EJECT_PORT_LOCAL,
    get barrelHeat() { return barrelHeat; }, gun, get sightY() { return sightY; },
    applyHoloRingDist, applySightHeight, applyHoloStyle, applyReticleMode,
    applyPivotIndicator, HOLO_DOT_BASE, get holoDot() { return holoDot; },
    get holoRing() { return holoRing; }, sightYTotal, initHeat, startFlash,
    hipPos, adsPos, syncSightHeight, applyPose, updateFlash
  };
}
