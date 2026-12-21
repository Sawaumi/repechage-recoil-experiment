import { blocks, bounds, setCoversEnabled } from './arena.js';
import * as THREE from 'three';
import { CONFIG } from './config.js';

export function initScene() {
  /* =====================================================================
     2. 渲染器 / 场景 / 相机层级
     ===================================================================== */
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.autoClear = false;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x262c3b, 35, 115);

  (function makeDuskSky() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    const ctx = c.getContext('2d');
    // 傍晚半亮天空盒（等距柱状投影：天顶深暮蓝 -> 地平线暖霞 -> 暗地面）
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#182440');
    g.addColorStop(0.32, '#2d3f63');
    g.addColorStop(0.47, '#6b5354');
    g.addColorStop(0.51, '#946652');
    g.addColorStop(0.55, '#463b47');
    g.addColorStop(0.68, '#232630');
    g.addColorStop(1.0, '#14171e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = tex;

    // 基于傍晚天空盒生成 PMREM 环境光贴图，使高金属度枪模与场景随天空光照响应
    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    scene.environment = pmremGen.fromEquirectangular(tex).texture;
    pmremGen.dispose();
  })();

  const camera = new THREE.PerspectiveCamera(
    CONFIG.aim.hipFov,
    window.innerWidth / window.innerHeight,
    0.02,
    200
  );
  const VIEWMODEL_LAYER = 1;
  const TRACER_LAYER = 2;
  camera.layers.set(0);
  camera.layers.enable(TRACER_LAYER);

  const yawObject = new THREE.Object3D();      // 水平旋转 + 玩家世界坐标
  const pitchObject = new THREE.Object3D();    // 俯仰
  const viewmodelRoot = new THREE.Group();     // 枪模根节点

  scene.add(yawObject);
  yawObject.add(pitchObject);
  pitchObject.add(camera);
  camera.add(viewmodelRoot);

  // 独立的枪模相机：与世界相机同位置/朝向，但使用独立 FOV
  const viewmodelCamera = new THREE.PerspectiveCamera(
    CONFIG.viewmodel.viewmodelFov,
    window.innerWidth / window.innerHeight,
    0.02,
    200
  );
  viewmodelCamera.layers.set(VIEWMODEL_LAYER);
  pitchObject.add(viewmodelCamera);
  viewmodelCamera.position.copy(camera.position);
  viewmodelCamera.quaternion.copy(camera.quaternion);

  function updateViewmodelCamera() {
    viewmodelCamera.position.copy(camera.position);
    viewmodelCamera.quaternion.copy(camera.quaternion);
    viewmodelCamera.fov = CONFIG.viewmodel.viewmodelFov;
    viewmodelCamera.aspect = camera.aspect;
    viewmodelCamera.near = camera.near;
    viewmodelCamera.far = camera.far;
    viewmodelCamera.updateProjectionMatrix();
  }

  yawObject.position.set(0, CONFIG.move.standHeight, 6);

  /* ---------------- 灯光（傍晚半亮自然光 + 靶区射灯） ---------------- */
  const hemi = new THREE.HemisphereLight(0x8aa4d6, 0x2b2420, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffb478, 1.35);
  sun.position.set(14, 7, -12);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x6d8cc4, 0.55);
  fill.position.set(-10, 8, 10);
  scene.add(fill);

  [hemi, sun, fill].forEach((light) => light.layers.enable(VIEWMODEL_LAYER));

  function addTargetSpot(x, y, z, tx, ty, tz, intensity = 180) {
    const spot = new THREE.SpotLight(0xfff5e4, intensity, 38, Math.PI / 4, 0.55, 1.5);
    spot.position.set(x, y, z);
    spot.target.position.set(tx, ty, tz);
    // 同时照亮世界层与枪模层，确保枪模随场景射灯光照实时更新
    spot.layers.enable(VIEWMODEL_LAYER);
    scene.add(spot);
    scene.add(spot.target);
    return spot;
  }

  addTargetSpot(0, 11, 4, 0, 0, -2, 145);
  addTargetSpot(0, 12, -10, 0, 1.2, -13, 190);
  addTargetSpot(0, 12, -20, 0, 1.2, -22, 190);
  addTargetSpot(0, 12, -38, 0, 1.2, -40, 230);

  /* =====================================================================
     3. 靶场场景
     ===================================================================== */
  const collidables = [];

  function makeGridTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#272c33';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.032).toFixed(3) + ')';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
    }
    ctx.strokeStyle = '#454d57';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeStyle = '#363c44';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(128, 0); ctx.lineTo(128, 256);
    ctx.moveTo(0, 128); ctx.lineTo(256, 128);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  function addFloor(w, d, cx, cz, repX, repY) {
    const tex = makeGridTexture();
    tex.repeat.set(repX, repY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff, roughness: 0.97, metalness: 0.02
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(cx, 0, cz);
    mesh.userData = { surface: 'floor' };
    scene.add(mesh);
    collidables.push(mesh);
    return mesh;
  }

  const width=bounds.right-bounds.left, depth=bounds.front-bounds.back;
  const mid=(bounds.front+bounds.back)/2;
  addFloor(width,depth,0,mid,width,depth);

  function addWall(w, h, d, x, y, z, color) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: color, roughness: 0.92, metalness: 0.04 })
    );
    mesh.position.set(x, y, z);
    mesh.userData = { surface: 'wall' };
    scene.add(mesh);
    collidables.push(mesh);
    return mesh;
  }
  // ==== SECTION: 分区训练场与掩体 ====
  for(const z of [bounds.back-.25,bounds.front+.25]) addWall(width,6,.5,0,3,z,0x89939d);
  for(const x of [bounds.left-.25,bounds.right+.25]) addWall(.5,6,depth+1,x,3,mid,0x89939d);

  function panel(label,accent,w,h){
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(192*w);
    canvas.height=Math.round(192*h);
    const c=canvas.getContext('2d'), W=canvas.width,H=canvas.height;
    c.fillStyle=h>2?'#394654':'#626e78';
    c.fillRect(0,0,W,H);
    for(let x=15;x<W-10;x+=48){
      c.fillStyle='#0002'; c.fillRect(x,0,12,H);
      c.fillStyle='#fff1'; c.fillRect(x+12,0,3,H);
    }
    c.fillStyle='#18212b';
    for(const y of [0,H-26]) c.fillRect(0,y,W,26);
    for(const x of [0,W-16]) c.fillRect(x,0,16,H);
    c.fillStyle=accent;
    c.fillRect(0,13,W,10);
    c.fillRect(24,38,12,70);
    c.font='900 62px Arial';
    c.fillText(label,50,96,W-74);
    for(let x=W-54;x>W*.68;x-=35){
      c.beginPath(); c.moveTo(x,H-43); c.lineTo(x+13,H-66);
      c.lineTo(x+32,H-66); c.lineTo(x+19,H-43); c.fill();
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    return new THREE.MeshStandardMaterial({map,roughness:.78});
  }
  const coverMeshes = [];
  const combatDecor = [];
  blocks.forEach(({x,z,w,d,h},i)=>{
    const mesh=addWall(w,h,d,x,h/2,z,0x38434e);
    mesh.userData.isCover = true;
    const lane=x<0?'A':x>0?'C':'B';
    const accent=x<0?'#ffad52':x>0?'#59e2eb':'#dae975';
    const label=lane+' '+String(i+1).padStart(2,'0');
    const side=panel(lane,accent,d,h), front=panel(label,accent,w,h);
    mesh.material=[side,side,mesh.material,mesh.material,front,front];
    coverMeshes.push(mesh);
  });
  for(const x of [-16,16]){
    const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.11,depth),
      new THREE.MeshBasicMaterial({color:x<0?0xb17638:0x388c96}));
    stripe.rotation.x=-Math.PI/2;
    stripe.position.set(x,.004,mid);
    scene.add(stripe);
    combatDecor.push(stripe);
  }

  function setArenaCoversEnabled(enabled) {
    const on = !!enabled;
    setCoversEnabled(on);
    for (const m of coverMeshes) {
      m.visible = on;
      const idx = collidables.indexOf(m);
      if (on && idx < 0) collidables.push(m);
      else if (!on && idx >= 0) collidables.splice(idx, 1);
    }
    for (const d of combatDecor) d.visible = on;
  }

  // 侧墙灯带（纯发光条，增加纵深）
  [-23.98, 23.98].forEach((x) => {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.07, depth),
      new THREE.MeshBasicMaterial({ color: 0x2f5f84 })
    );
    strip.position.set(x, 4.4, mid);
    scene.add(strip);
  });

  /* ---------------- 距离标线 ---------------- */
  function makeDistanceSign(text) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(9, 17, 25, 0.85)';
    ctx.fillRect(10, 26, 236, 76);
    ctx.strokeStyle = 'rgba(120, 185, 230, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 26, 236, 76);
    ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(170, 215, 245, 0.96)';
    ctx.fillText(text, 128, 65);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
  }

  const signGeo = new THREE.PlaneGeometry(2.2, 1.1);

  [10, 20, 30, 40].forEach((dist) => {
    const z = -dist;
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x3f7ea6, transparent: true, opacity: 0.65 })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.006, z);
    scene.add(line);

    const mat = makeDistanceSign(dist + ' m');
    [[-23.96, Math.PI / 2], [23.96, -Math.PI / 2]].forEach(([x, ry]) => {
      const sign = new THREE.Mesh(signGeo, mat);
      sign.position.set(x, 2.45, z);
      sign.rotation.y = ry;
      scene.add(sign);
    });
  });

  return {
    scene, collidables, camera, viewmodelRoot, renderer, VIEWMODEL_LAYER, TRACER_LAYER,
    viewmodelCamera, yawObject, pitchObject, updateViewmodelCamera, setArenaCoversEnabled
  };
}
