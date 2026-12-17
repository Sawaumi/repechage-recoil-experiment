import { upperArm, forearm } from './rig.js';
import * as THREE from 'three';

// ==== SECTION: 按人体截面放样，尺寸单位 mm，+Z 为正面 ====
// 每个部位一次生成，分材质合批。渲染和射线共用同一份闭合表面。
const cache = new Map();
const shell = null;
const rubber = 0x25272a, seam = 0x393935;
const signedPow = (x, p) => Math.sign(x) * Math.abs(x) ** p;

export function createLoftBuilder(side, bucketForColor) {
  const position = [], colors = [], uv = [], faces = [[], [], []];
  const tint = new THREE.Color();

  // 每圈为 [高度, 半宽, 半深, 前后偏心, 左右偏心, 遮蔽系数]。衣料沿斜向错开褶线。
  function loft(color, rings, power = 1, wrinkle = 0, n = 24, rotation = null) {
    const index = faces[bucketForColor(color)];
    const start = position.length / 3;
    const v = new THREE.Vector3();
    const center = (rings[0][0] + rings.at(-1)[0]) / 2;
    tint.setHex(color === null ? 0xffffff : color);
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

  const geometry = build();
  // 加长袖管中段，保留肩峰、肘窝和袖口的截面与厚度。
  const length = name.startsWith('upperArm') ? upperArm : name.startsWith('lowerArm') ? forearm : 0;
  if (length || name === 'head') {
    const pos = geometry.attributes.position;
    const extra = (length - (name.startsWith('upperArm') ? .270 : .222)) / 2;
    for (let i=0; i<pos.count; i++) {
      const y = pos.getY(i);
      pos.setY(i, length ? y + extra * THREE.MathUtils.clamp(y/.085,-1,1) : Math.min(.104,y));
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return geometry;
}

// ==== SECTION: 布纹与素体材质 ====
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

export function buildDummyPartVisuals(name, shellMat, neckMat) {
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
