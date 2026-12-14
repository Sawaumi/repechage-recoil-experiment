import * as THREE from 'three';

// ==== SECTION: 按人体截面放样，尺寸单位 mm，+Z 为正面 ====
// 每个部位一次生成，分材质合批。渲染和射线共用同一份闭合表面。
const cache = new Map();
const shell = null;
const rubber = 0x25272a, seam = 0x393935, webbing = 0x635d4f, edge = 0x94866c;
const canvas = 0x817969, orange = 0xff922d, lens = 0x854117;
const sides = [-1, 1];
const signedPow = (x, p) => Math.sign(x) * Math.abs(x) ** p;

function tailor(name) {
  const position = [], colors = [], uv = [], faces = [[], [], []];
  const side = name.endsWith('L') ? -1 : 1;
  const tint = new THREE.Color();

  // 每圈为 [高度, 半宽, 半深, 前后偏心, 左右偏心, 遮蔽系数]。衣料沿斜向错开褶线。
  function loft(color, rings, power = 1, wrinkle = 0, n = 24, rotation = null) {
    const index = faces[color === shell ? 0 : color === lens ? 2 : 1];
    const start = position.length / 3;
    const v = new THREE.Vector3();
    const center = (rings[0][0] + rings.at(-1)[0]) / 2;
    tint.setHex(color ?? 0xffffff);
    for (const [y, w, r, z = 0, x = 0, ao = 1] of rings) {
      const first = position.length / 3;
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        const phase = a * 3 + y * 0.048 + side;
        const fold = wrinkle * (Math.sin(phase) + 0.55 * Math.sin(a * 7 - y * 0.07));
        v.set(signedPow(Math.sin(a), power) * (w + fold),
          y - center + wrinkle * (2 * Math.cos(phase - a * 2) + Math.sin(a * 2 + y * 0.02)),
          signedPow(Math.cos(a), power) * (r + fold));
        if (rotation) v.applyEuler(rotation);
        position.push((v.x + x) / 1000, (v.y + center) / 1000, (v.z + z) / 1000);
        const shade = ao * (1 + fold * 0.033);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        uv.push((x + v.x + 0.57 * v.z) / 256, (y + 0.41 * v.z) / 256);
        if (first > start) {
          const k = first + i, j = first + (i + 1) % n;
          index.push(k - n, j - n, k, k, j - n, j);
        }
      }
    }
    const top = position.length / 3 - n;
    for (let i = 1; i < n - 1; i++) {
      index.push(start, start + i + 1, start + i, top, top + i, top + i + 1);
    }
  }

  function pad(color, x, y, z, w, h, depth, rz = 0, ry = 0, rx = 0) {
    const b = Math.min(6, h * 0.24, depth * 0.26, w * 0.26);
    const a = w / 2, r = depth / 2, low = y - h / 2, high = y + h / 2;
    loft(color, [[low, a-b, r-b, z, x, 0.64], [low+b, a, r, z, x, 0.88],
      [high-b, a, r, z, x], [high, a-b, r-b, z, x]], 0.38, 0, 12,
      new THREE.Euler(rx, ry, rz));
  }

  if (name === 'head') {
    // 针织面罩、颧弓、下颌，面屏两翼绕过太阳穴。
    loft(seam, [[-107,34,42,27],[-93,51,65,23],[-67,65,83,13],[-40,72,97,11],
      [-17,76,99,8],[6,78,105,3],[46,80,98], [86,61,73],[102,28,43]], 0.93, 1);
    loft(rubber, [[-96,40,37,50],[-78,55,49,50],[-53,64,62,46],[-30,50,51,62],
      [-13,25,35,78],[1,12,28,81]], 0.86);
    for (const s of sides) {
      for (let j = 0; j < 3; j++) pad(webbing,s*31,-48-j*10,102-j*3,26,4,5,s*0.3,s*0.46);
      pad(rubber, s*39, 6, 90, 88, 57, 39, s*0.08, s*0.43);
      pad(lens, s*42, 7, 101, 74, 42, 24, s*0.1, s*0.43);
      pad(0xf7b553,s*42,21,113,56,2.5,2,s*0.1,s*0.43);
      pad(rubber,s*83,-3,-3,33,90,69,-s*0.05);
      pad(shell,s*95,-4,-6,21,73,59);
      pad(seam,s*105,-3,-6,5,42,37);
      pad(edge,s*108,6,-6,3,6,24);
    }
    loft(shell, [[23,91,109,-6,0,0.55],[34,100,121,-3],[65,96,113,-6],
      [88,83,98,-9],[107,57,70,-11],[117,26,35,-12],[119,8,12,-12]], 0.88);
    loft(rubber, [[22,93,112,-6],[26,100,120,-4],[32,101,123,-4],[35,99,121,-4]],0.88);
    pad(seam,0,59,108,50,52,14,0,0,-0.28);
    pad(rubber,0,59,117,33,32,12,0,0,-0.28);
    pad(edge,0,60,124,21,4,3);
    for (const s of sides) {
      pad(webbing,s*87,53,14,19,29,112,0,s*0.08);
      for (let j = 0; j < 4; j++) pad(seam,s*98,53,37-j*16,5,18,8);
    }
  } else if (name === 'neck') {
    loft(shell, [[159,77,72],[199,63,63],[219,57,61,3],[239,53,59,7],[264,51,51,9]],1,1.6);
  } else if (name === 'torso') {
    loft(canvas, [[-233,133,93],[-191,142,100],[-167,137,99],[-135,144,103],
      [-42,156,109],[64,176,112],[120,202,111],[155,222,95],[182,198,81],[204,93,73],[211,55,58]],0.9,2);
    // 前后背心、胸前织带、带翻盖的独立软袋。
    loft(shell, [[-167,135,107,0,0,0.56],[-152,158,118],[-74,164,120],
      [61,174,125],[105,151,123],[151,108,106],[158,95,98]],0.64);
    loft(seam,[[-151,157,119],[-143,161,122],[-137,162,123]],0.64);
    for (const s of sides) {
      pad(webbing,s*105,137,86,48,142,47,s*0.21, s*0.16,-0.37);
      pad(seam,s*115,111,110,52,37,24,s*0.19);
      pad(edge,s*115,111,123,37,8,6,s*0.19);
      pad(seam,s*111,128,-80,54,142,52,s*0.18,0,0.47);
      pad(webbing,s*158,-44,0,29,143,147);
      for (let i=0;i<3;i++) pad(seam,s*170,-88+i*41,0,11,20,131);
    }
    pad(seam,0,87,121,155,51,13);
    pad(0xaba387,0,87,128,133,34,4);
    // 识别章
    for (let i=-1;i<=1;i++) pad(rubber, i*27,87,131,14,27,3,-0.32);
    pad(orange,0,49,126,118,7,5);
    for (let i=-1;i<=1;i++) {
      const x = i*84, z = i ? 126 : 136;
      pad(seam,x,-55,z,81,144,40,0,i*0.19);
      pad(shell,x,-63,z+7,75,120,42,0,i*0.19);
      pad(webbing,x,-15,z+22,76,47,19,0,i*0.19);
      pad(edge,x,-38,z+29,71,5,7,0,i*0.19);
      pad(seam,x,-54,z+30,18,42,7,0,i*0.19);
      pad(rubber,x,-52,z+36,26,21,7,0,i*0.19);
    }
    pad(seam,0,8,-120,222,247,32);
    for (let i=0;i<6;i++) pad(webbing,0,-85+i*34,-137,202,19,8);
  } else if (name === 'pelvis') {
    loft(shell,[[-124,74,72,-11,0,0.8],[-95,136,107,-10],[-52,169,122,-7],
      [15,168,119,-6],[68,156,109],[112,141,94]],0.88,2);
    loft(rubber,[[29,164,117],[35,172,123],[83,165,119],[88,156,112]],0.76);
    pad(webbing,0,58,124,84,47,18);
    pad(shell,0,-30,109,39,144,16);
    pad(seam,15,-27,116,3,109,4);
    pad(rubber,0,58,133,62,33,11);
    for(const s of sides) {
      pad(seam,s*102,55,103,63,84,33,0,s*0.49);
      pad(webbing,s*104,78,115,64,33,18,0,s*0.49);
      pad(webbing,s*166,47,-14,41,94,87);
    }
  } else if (name.startsWith('upperArm')) {
    loft(shell,[[-172,32,35],[-143,49,50],[-111,54,52],[-91,48,51],[-68,59,57],[-27,60,65],
      [24,64,69],[82,68,69],[134,74,77],[170,64,66],[192,48,49],[204,22,23]],1,2.1);
    pad(webbing,side*57,57,2,30,105,101,side*-0.09);
    pad(seam,side*71,62,3,12,75,81);
    pad(orange,side*78,70,4,4,13,66);
    loft(webbing,[[-62,57,60],[-59,62,62],[-34,63,66],[-32,60,63]]);
  } else if (name.startsWith('lowerArm')) {
    loft(shell,[[-126,35,36],[-91,42,43],[-76,47,48],[-60,43,46],[-39,52,50],
      [13,57,58],[63,60,58],[95,56,54],[122,48,50],[146,30,32]],1,1.8);
    loft(seam,[[-119,41,43],[-111,46,46],[-84,47,48],[-81,42,44]]);
    pad(rubber,side*47,84,-17,28,91,79);
    pad(webbing,side*58,82,-18,16,74,60);
    if (side < 0) pad(rubber,-46,-95,2,16,41,49);
  } else if (name.startsWith('hand')) {
    loft(shell,[[-65,27,31,7],[-48,43,46,4],[-19,46,53],[12,37,48],[39,33,36],[52,30,32]],0.75);
    for(let i=0;i<4;i++) {
      pad(rubber, -side*19, -36, -32+i*23, 48, 62, 22, -side*0.19);
      pad(seam, side*22, -45, -32+i*23, 38, 41, 22, side*0.09);
    }
    pad(webbing,-side*36,-7,29,36,69,38,side*0.24,0,0.35);
  } else if (name.startsWith('upperLeg')) {
    loft(shell,[[-244,43,52],[-218,66,69],[-193,71,74],[-159,66,71],[-135,75,78],[-112,71,75],
      [-75,79,83],[3,85,94],[76,90,106],[144,94,112,-5],[199,92,105,-11],[247,76,87,-13],[267,57,65,-12]],1,2.8);
    pad(webbing,side*77,15,6,47,163,137);
    loft(webbing,[[86,91,109,-2],[90,94,112,-3],[113,95,114,-4],[116,91,109,-4]],1,0.7);
    pad(seam,side*28,96,102,49,30,13,0,side*0.26);
    pad(edge,side*28,96,109,26,7,5,0,side*0.26);
    pad(canvas,side*95,24,7,23,140,124);
    pad(seam,side*103,69,7,20,48,131);
    pad(edge,side*112,48,7,6,7,121);
    loft(seam,[[-172,68,75],[-166,71,77],[-139,75,80],[-135,72,76]]);
  } else if (name.startsWith('lowerLeg')) {
    loft(shell, [[-190,46,45],[-151,51,56],[-126,59,62],[-115,50,58],[-92,58,59],[-74,56,58],
      [-31,65,74,-7],[26,69,82,-10],[91,65,73,-7],[130,58,67],[178,64,72],[202,61,64],[224,36,42]],1,2.4);
    loft(seam,[[71,68,76,-7],[77,71,79,-7],[101,67,76,-5],[105,63,72,-5]]);
    pad(rubber,0,169,61,126,149,44);
    pad(webbing,0,170,76,107,128,38);
    for(let j=0;j<3;j++) pad(seam,0,138+j*26,95,69,6,5);
    loft(rubber,[[-188,55,65],[-169,61,69],[-108,62,69],[-101,59,66]]);
    loft(webbing,[[-153,60,69],[-149,63,71],[-136,63,71],[-133,60,69]]);
  } else if (name.startsWith('foot')) {
    loft(rubber,[[-43,55,126,27],[-36,59,133,27],[-18,58,134,27],[-11,55,128,27]],0.67);
    loft(shell,[[-18,55,128,27],[6,55,126,27],[24,54,106,13],[47,53,76,-13],[72,51,65,-24],[94,49,59,-24]],0.75);
    pad(seam,0,2,125,106,33,69);
    pad(rubber,0,47,66,72,95,24,0,0,-0.86);
    for(let j=0;j<5;j++) pad(rubber,0,22+j*10,110-j*12,81,6,11,j%2 ? 0.13 : -0.13);
    for(let j=0;j<8;j++) pad(seam,0,-33,126-j*29,118,15,16);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  let offset = 0;
  faces.forEach((indices, i) => {
    if (indices.length) geometry.addGroup(offset, indices.length, i);
    offset += indices.length;
  });
  geometry.setIndex(faces.flat());
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

// ==== SECTION: 布纹、护具与面屏 ====
function weaveMap() {
  const pixels = new Uint8Array(256 * 256 * 4);
  // 固定相位的多尺度斑纹。UV 用局部投影，避免圆周首尾相接处出现拉伸。
  for (let i = 0; i < 256 * 256; i++) {
    const u = (i % 256) * Math.PI / 128, v = (i >> 8) * Math.PI / 128;
    const grain = (i * 73 % 19) + ((i + (i >> 8)) % 4 < 2 ? 11 : 0);
    const field = Math.sin(3*u + 4*v + Math.sin(5*v)) + Math.sin(4*u - 2*v + Math.sin(8*u))
      + 0.69 * Math.cos(11*u + 6*v) + 0.4 * Math.sin(17*u - 15*v) + 0.2 * Math.sin(31*u + 26*v);
    const value = (field < -1.5 ? 112 : field < -0.45 ? 172 : field < 1.25 ? 222 : 255) - grain;
    pixels.fill(value, i * 4, i * 4 + 3);
    pixels[i * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels,256,256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const weave = weaveMap();
const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
const glass = new THREE.MeshStandardMaterial({ vertexColors:true, metalness:0.58, roughness:0.18, envMapIntensity:2.4 });

export function buildDummyPartVisuals(name, shellMat, neckMat) {
  const group = new THREE.Group();
  function surface(key, material) {
    if (!cache.has(key)) cache.set(key, tailor(key));
    material.vertexColors = true;
    if (/Leg|Arm|pelvis|head/.test(key)) material.map = weave;
    const mesh = new THREE.Mesh(cache.get(key), [material, trim, glass]);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const hitMeshes = [surface(name, shellMat)];
  if (neckMat) hitMeshes.push(surface('neck', neckMat));
  return { group, hitMeshes };
}

// ==== SECTION: 贴地软阴影 ====
// 靶场没有动态阴影贴图。把刚体长轴投影到地面，离地越高，遮蔽越散越淡。
export function createDummyShadows(scene, dummies) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 local;
      varying float opacity;
      void main() {
        local = uv * 2.0 - 1.0;
        opacity = instanceMatrix[1].y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying float opacity;
      void main() {
        float shade = max(0.0, 1.0 - dot(local, local));
        gl_FragColor = vec4(0.0, 0.0, 0.0, shade * shade * opacity);
      }`
  });
  const patches = new THREE.InstancedMesh(geometry, material, dummies.length * (15 + 8));
  patches.frustumCulled = false;
  patches.count = 0;
  scene.add(patches);
  const transform = new THREE.Object3D();
  const axis = new THREE.Vector3();
  function project(body, scale) {
    const box = body.shapes[0].halfExtents;
    const foot = box && box.z > box.y * 2;
    const radius = box ? box.x : body.boundingRadius;
    const height = Math.max(0, body.position.y - radius);
    if (height > 0.65 * scale) return;
    axis.set(0, foot ? 0 : 1, foot ? 1 : 0).applyQuaternion(body.quaternion);
    const length = box ? (foot ? box.z : box.y) * Math.hypot(axis.x, axis.z) : 0;
    const width = radius * 2.2 + 0.05 * scale + height * 0.65;
    const density = 0.76 * Math.exp(-height * 6 / scale);
    transform.position.set(body.position.x, 0.003, body.position.z);
    transform.rotation.y = Math.atan2(axis.x, axis.z);
    transform.scale.set(width, density, width + 1.22 * length);
    transform.updateMatrix();
    patches.setMatrixAt(patches.count++, transform.matrix);
  }
  return () => {
    patches.count = 0;
    for (const d of dummies) {
      const scale = d.parts.pelvis.group.scale.x;
      for (const p of d.partList) if (p.group.visible) project(p.body, scale);
      for (const cut of d.splits) if (cut.near.visible) project(cut.body, scale);
    }
    patches.instanceMatrix.needsUpdate = true;
  };
}
