import * as THREE from 'three';

// ==== SECTION: 按人体截面放样，尺寸单位 mm，+Z 为正面 ====
// 每个部位一次生成，分材质合批。渲染和射线共用同一份闭合表面。
const cache = new Map();
const armorCache = new Map();
const helmetBreakCache = new Map();
const shell = null;
const plate = null;
const accent = -1;
const rubber = 0x25272a, seam = 0x393935;
const sides = [-1, 1];
const signedPow = (x, p) => Math.sign(x) * Math.abs(x) ** p;

function createLoftBuilder(side, bucketForColor) {
  const position = [], colors = [], uv = [], faces = [[], [], []];
  const tint = new THREE.Color();

  // 每圈为 [高度, 半宽, 半深, 前后偏心, 左右偏心, 遮蔽系数]。衣料沿斜向错开褶线。
  function loft(color, rings, power = 1, wrinkle = 0, n = 24, rotation = null) {
    const index = faces[bucketForColor(color)];
    const start = position.length / 3;
    const v = new THREE.Vector3();
    const center = (rings[0][0] + rings.at(-1)[0]) / 2;
    tint.setHex(color === null || color === accent ? 0xffffff : color);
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
    loft(color, [[low, a - b, r - b, z, x, 0.64], [low + b, a, r, z, x, 0.88],
      [high - b, a, r, z, x], [high, a - b, r - b, z, x]], 0.38, 0, 12,
      new THREE.Euler(rx, ry, rz));
  }

  function build() {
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

  return { loft, pad, build };
}

// ==== SECTION: 真无甲素体（仅头套 + 素色服装，无头盔/防弹衣/挂载装备） ====
function tailor(name) {
  const side = name.endsWith('L') ? -1 : 1;
  const { loft, pad, build } = createLoftBuilder(side, color => (color === shell ? 0 : 1));

  if (name === 'head') {
    // 仅针织头套（无头盔、无护目镜、无面罩、无耳机）。
    loft(shell, [[-107,34,42,27],[-93,51,65,23],[-67,65,83,13],[-40,72,97,11],
      [-17,76,99,8],[6,78,105,3],[46,80,98],[86,61,73],[104,28,43]], 0.93, 1);
    pad(rubber, 0, 12, 92, 86, 20, 22);
  } else if (name === 'neck') {
    loft(shell, [[159,77,72],[199,63,63],[219,57,61,3],[239,53,59,7],[264,51,51,9]], 1, 1.4);
  } else if (name === 'torso') {
    // 素色上衣，无防弹背心、弹匣袋与织带。
    loft(shell, [[-233,133,93],[-191,142,100],[-167,137,99],[-135,144,103],
      [-42,156,109],[64,176,112],[120,202,111],[155,222,95],[182,198,81],[204,93,73],[211,55,58]], 0.9, 2);
  } else if (name === 'pelvis') {
    // 素色长裤髋部，无战术腰带与副包。
    loft(shell, [[-124,74,72,-11,0,0.8],[-95,136,107,-10],[-52,169,122,-7],
      [15,168,119,-6],[68,156,109],[112,141,94]], 0.88, 2);
  } else if (name.startsWith('upperArm')) {
    // 素色大臂衣袖，无臂章、肩袋与绑带。
    loft(shell, [[-172,32,35],[-143,49,50],[-111,54,52],[-91,48,51],[-68,59,57],[-27,60,65],
      [24,64,69],[82,68,69],[134,74,77],[170,64,66],[192,48,49],[204,22,23]], 1, 2.1);
  } else if (name.startsWith('lowerArm')) {
    // 素色小臂衣袖，无护肘与腕部挂载。
    loft(shell, [[-126,35,36],[-91,42,43],[-76,47,48],[-60,43,46],[-39,52,50],
      [13,57,58],[63,60,58],[95,56,54],[122,48,50],[146,30,32]], 1, 1.8);
  } else if (name.startsWith('hand')) {
    loft(shell, [[-65,27,31,7],[-48,43,46,4],[-19,46,53],[12,37,48],[39,33,36],[52,30,32]], 0.75);
    for (let i = 0; i < 4; i++) {
      pad(shell, -side * 18, -36, -30 + i * 21, 44, 58, 20, -side * 0.18);
      pad(seam, side * 18, -44, -30 + i * 21, 34, 38, 19, side * 0.08);
    }
    pad(shell, -side * 34, -8, 28, 32, 64, 34, side * 0.22, 0, 0.34);
  } else if (name.startsWith('upperLeg')) {
    // 素色大腿裤腿，无腿挂袋与绑带。
    loft(shell, [[-244,43,52],[-218,66,69],[-193,71,74],[-159,66,71],[-135,75,78],[-112,71,75],
      [-75,79,83],[3,85,94],[76,90,106],[144,94,112,-5],[199,92,105,-11],[247,76,87,-13],[267,57,65,-12]], 1, 2.8);
  } else if (name.startsWith('lowerLeg')) {
    // 素色小腿裤腿，无护膝与护腿绑带。
    loft(shell, [[-190,46,45],[-151,51,56],[-126,59,62],[-115,50,58],[-92,58,59],[-74,56,58],
      [-31,65,74,-7],[26,69,82,-10],[91,65,73,-7],[130,58,67],[178,64,72],[202,61,64],[224,36,42]], 1, 2.4);
  } else if (name.startsWith('foot')) {
    // 简洁素色鞋靴。
    loft(rubber, [[-43,55,126,27],[-36,59,133,27],[-18,58,134,27],[-11,55,128,27]], 0.67);
    loft(shell, [[-18,55,128,27],[6,55,126,27],[24,54,106,13],[47,53,76,-13],[72,51,65,-24],[94,49,59,-24]], 0.75);
  }

  return build();
}

// ==== SECTION: 独立分部位护甲建模（生效时包裹素体，破甲后隐藏/飞出） ====
function tailorArmor(name) {
  const side = name.endsWith('L') ? -1 : 1;
  // group 0 = 护甲主色 (armorMat), group 1 = 护甲饰边 (armorTrimMat), group 2 = 暗色绑带/胶边 (trim)
  const { loft, pad, build } = createLoftBuilder(side, color => (color === plate ? 0 : color === accent ? 1 : 2));

  if (name === 'head') {
    // 独立战术头盔：盔壳、胶边、前部夜视仪底座、侧导轨与护耳盔片
    loft(plate, [[22,92,110,-6,0,0.62],[34,102,123,-3],[66,98,115,-6],
      [90,85,100,-9],[109,59,72,-11],[119,27,36,-12],[121,9,13,-12]], 0.88);
    loft(rubber, [[20,94,113,-6],[26,102,122,-4],[32,103,125,-4],[35,101,123,-4]], 0.88);
    pad(seam, 0, 59, 110, 48, 50, 14, 0, 0, -0.28);
    pad(accent, 0, 60, 120, 26, 22, 8, 0, 0, -0.28);
    for (const s of sides) {
      pad(seam, s * 90, 53, 14, 18, 26, 108, 0, s * 0.08);
      pad(accent, s * 99, 53, 14, 6, 10, 86, 0, s * 0.08);
      pad(rubber, s * 84, 2, -6, 24, 72, 62);
      pad(plate, s * 94, 2, -6, 20, 64, 54);
    }
  } else if (name === 'neck') {
    // 防弹护颈项圈
    loft(plate, [[164,89,84,0,0,0.75],[182,82,79,2],[214,74,74,4],[240,68,70,7],[248,64,66,8]], 0.92);
    loft(accent, [[242,69,71,7],[248,66,68,8],[252,63,65,8]], 0.92);
  } else if (name === 'torso') {
    // 独立防弹背心 / 插板承载背心
    loft(plate, [[-172,149,117,0,0,0.65],[-152,167,128],[-74,174,130],
      [61,184,134],[108,162,130],[152,118,112],[162,102,103]], 0.62);
    loft(accent, [[-162,164,127],[-154,169,130],[-146,168,129]], 0.62);
    pad(plate, 0, -2, 124, 210, 255, 26);
    pad(accent, 0, 92, 135, 150, 18, 8);
    pad(plate, 0, 6, -122, 218, 252, 26);
    pad(accent, 0, 92, -133, 150, 18, 8);
    for (const s of sides) {
      pad(rubber, s * 108, 140, 84, 48, 136, 44, s * 0.21, s * 0.16, -0.37);
      pad(rubber, s * 110, 132, -80, 50, 136, 46, s * 0.18, 0, 0.47);
      pad(rubber, s * 166, -44, 0, 24, 136, 156);
    }
  } else if (name === 'pelvis') {
    // 独立下躯干护甲：防弹腰封、护裆与侧胯甲片
    loft(rubber, [[26,172,125],[34,180,131],[84,172,126],[90,164,119]], 0.78);
    pad(plate, 0, -32, 122, 148, 148, 26);
    pad(accent, 0, 26, 134, 118, 14, 8);
    pad(plate, 0, -20, -124, 172, 136, 24);
    for (const s of sides) {
      pad(plate, s * 174, 18, -4, 26, 126, 136);
      pad(accent, s * 186, 56, -4, 8, 16, 110);
    }
  } else if (name.startsWith('upperArm')) {
    // 独立大臂护甲：包裹式臂甲 + 肩甲片 + 固定绑带
    loft(plate, [[-98,66,68],[-40,72,76],[36,76,80],[108,82,85],[158,76,78],[178,62,64]], 0.88);
    pad(plate, side * 66, 78, 0, 34, 150, 124, side * -0.08);
    pad(accent, side * 80, 92, 0, 10, 24, 96, side * -0.08);
    loft(rubber, [[-96,67,69],[-88,69,71],[-72,70,72],[-66,68,70]], 0.92);
  } else if (name.startsWith('lowerArm')) {
    // 独立小臂护甲：包裹式护腕/护臂 + 外侧护板 + 护肘
    loft(plate, [[-96,55,56],[-45,62,62],[20,68,67],[78,67,65],[112,59,60]], 0.85);
    pad(plate, side * 56, 32, -8, 28, 152, 92);
    pad(accent, side * 68, 42, -8, 8, 18, 74);
    loft(rubber, [[-98,54,56],[-90,57,58],[-76,58,59],[-70,56,57]], 0.92);
  } else if (name.startsWith('hand')) {
    // 独立手部护甲：包裹手背与指节装甲壳
    loft(plate, [[-44,52,58,4],[-16,56,63],[18,48,57],[42,42,46]], 0.72);
    pad(accent, side * 16, -24, 4, 44, 34, 82);
  } else if (name.startsWith('upperLeg')) {
    // 独立大腿护甲：包裹式腿甲 + 外侧防弹插板 + 绑带
    loft(plate, [[-148,86,90],[-75,91,96],[12,98,108],[95,103,119,-3],[164,104,121,-7],[198,98,112,-10]], 0.88);
    pad(plate, side * 86, 26, 12, 34, 210, 148);
    pad(accent, side * 100, 62, 12, 10, 24, 118);
    loft(rubber, [[-146,87,91],[-138,90,94],[-120,91,95],[-114,88,92]], 0.92);
  } else if (name.startsWith('lowerLeg')) {
    // 独立小腿护甲：包裹式胫甲 + 护膝甲 + 绑带
    loft(plate, [[-128,70,73],[-74,70,72],[-15,78,87,-7],[45,81,93,-9],[108,76,84,-5],[150,74,80]], 0.86);
    pad(plate, 0, 155, 72, 134, 128, 42);
    pad(accent, 0, 160, 92, 92, 22, 10);
    pad(plate, 0, 10, 74, 112, 172, 32);
    pad(accent, 0, 18, 88, 76, 18, 8);
    loft(rubber, [[-122,70,74],[-114,73,77],[-98,74,77],[-92,71,74]], 0.92);
  } else if (name.startsWith('foot')) {
    // 独立脚部护甲：包裹脚面与脚踝护甲
    loft(plate, [[-14,66,138,27],[12,66,135,27],[36,64,112,12],[62,62,82,-14],[86,59,70,-22]], 0.72);
    pad(accent, 0, 22, 118, 94, 24, 54);
  }

  return build();
}

// ==== SECTION: 头盔破甲整体或 2-3 大块分片几何体 ====
export function getHelmetBreakGeometries(pieceCount = 1) {
  const count = pieceCount <= 1 ? 1 : pieceCount >= 3 ? 3 : 2;
  if (helmetBreakCache.has(count)) return helmetBreakCache.get(count);
  if (!armorCache.has('head')) armorCache.set('head', tailorArmor('head'));
  const source = armorCache.get('head');
  if (count === 1) {
    const res = [{ geometry: source, angle: 0 }];
    helmetBreakCache.set(1, res);
    return res;
  }

  const pos = source.attributes.position;
  const col = source.attributes.color;
  const uv = source.attributes.uv;
  const idx = source.index;
  const buckets = Array.from({ length: count }, (_, i) => ({
    position: [], colors: [], uv: [], faces: [[], [], []],
    angle: (i + 0.5) * (Math.PI * 2 / count)
  }));

  for (const group of source.groups) {
    const end = group.start + group.count;
    const matIdx = group.materialIndex ?? 0;
    for (let i = group.start; i < end; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3 - 0.072;
      const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 + 0.006;
      let ang = Math.atan2(cx, cz) + 0.22 * Math.sin(cy * 38);
      if (ang < 0) ang += Math.PI * 2;
      const bucket = buckets[Math.floor((ang / (Math.PI * 2)) * count) % count];
      const base = bucket.position.length / 3;
      for (const vIdx of [a, b, c]) {
        bucket.position.push(pos.getX(vIdx), pos.getY(vIdx), pos.getZ(vIdx));
        bucket.colors.push(col.getX(vIdx), col.getY(vIdx), col.getZ(vIdx));
        bucket.uv.push(uv.getX(vIdx), uv.getY(vIdx));
      }
      bucket.faces[matIdx].push(base, base + 1, base + 2);
    }
  }

  const result = [];
  for (const b of buckets) {
    const totalIndices = b.faces[0].length + b.faces[1].length + b.faces[2].length;
    if (!totalIndices) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.position, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    let offset = 0;
    b.faces.forEach((indices, mIdx) => {
      if (indices.length) geo.addGroup(offset, indices.length, mIdx);
      offset += indices.length;
    });
    geo.setIndex(b.faces.flat());
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    result.push({ geometry: geo, angle: b.angle });
  }
  helmetBreakCache.set(count, result);
  return result;
}

// ==== SECTION: 布纹、护具与面屏 ====
function weaveMap() {
  const pixels = new Uint8Array(256 * 256 * 4);
  // 固定相位的多尺度斑纹。UV 用局部投影，避免圆周首尾相接处出现拉伸。
  for (let i = 0; i < 256 * 256; i++) {
    const u = (i % 256) * Math.PI / 128, v = (i >> 8) * Math.PI / 128;
    const grain = (i * 73 % 19) + ((i + (i >> 8)) % 4 < 2 ? 11 : 0);
    const field = Math.sin(3 * u + 4 * v + Math.sin(5 * v)) + Math.sin(4 * u - 2 * v + Math.sin(8 * u))
      + 0.69 * Math.cos(11 * u + 6 * v) + 0.4 * Math.sin(17 * u - 15 * v) + 0.2 * Math.sin(31 * u + 26 * v);
    const value = (field < -1.5 ? 112 : field < -0.45 ? 172 : field < 1.25 ? 222 : 255) - grain;
    pixels.fill(value, i * 4, i * 4 + 3);
    pixels[i * 4 + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, 256, 256);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const weave = weaveMap();
const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });

export function buildDummyPartVisuals(name, shellMat, neckMat, armorMat, armorTrimMat, neckArmorMat, neckArmorTrimMat) {
  const group = new THREE.Group();
  function surface(key, material) {
    if (!cache.has(key)) cache.set(key, tailor(key));
    material.vertexColors = true;
    if (/Leg|Arm|pelvis|torso|head|neck/.test(key)) material.map = weave;
    const mesh = new THREE.Mesh(cache.get(key), [material, trim]);
    mesh.name = key;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  function armorSurface(key, plateMat, trimMat) {
    if (!armorCache.has(key)) armorCache.set(key, tailorArmor(key));
    plateMat.vertexColors = true;
    trimMat.vertexColors = true;
    const mesh = new THREE.Mesh(armorCache.get(key), [plateMat, trimMat, trim]);
    mesh.name = key + '_armor';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    group.add(mesh);
    return { id: key, mesh, mat: plateMat, trimMat, active: false };
  }

  const hitMeshes = [surface(name, shellMat)];
  const armorMeshes = [armorSurface(name, armorMat, armorTrimMat)];
  if (neckMat) {
    hitMeshes.push(surface('neck', neckMat));
    armorMeshes.push(armorSurface('neck', neckArmorMat, neckArmorTrimMat));
  }
  return { group, hitMeshes, armorMeshes };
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
