import * as T from 'three';

// ==== SECTION: 夹层镜片的碎面与错层裂纹 ====
export function drawFractures(ctx, step, crushed) {
  const jitter = () => (Math.random() - .5) * .56;
  // 相邻碎面共享顶点，避免弯曲后出现脱开的缝隙。
  const rows = Array.from({length: Math.ceil(ctx.canvas.height / step) + 5}, (_, j) =>
    Array.from({length: Math.ceil(ctx.canvas.width * 2 / step) + 7}, (_, i) =>
      [(i - 3 + jitter()) * step * .5, (j - 2 + jitter() + ((i+j)%2)*.32) * step]));
  for (let j = 1; j < rows.length; j++) {
    for (let i = j%2; i < rows[j].length-2; i+=2) {
      const top = rows[j-1], bottom = rows[j];
      ctx.beginPath();
      ctx.moveTo(...top[i]);
      ctx.lineTo(...top[i+1]);
      ctx.lineTo(...top[i+2]);
      ctx.lineTo(...bottom[i+2]);
      ctx.lineTo(...bottom[i+1]);
      ctx.lineTo(...bottom[i]);
      ctx.closePath();
      const light = Math.random();
      ctx.fillStyle = 'rgba(227,249,255,' + (crushed ? .16 + light * .67 : light * .12) + ')';
      ctx.fill();
      if (light < .13) {
        ctx.moveTo(...top[i]);
        ctx.lineTo(...bottom[i+2]);
      }
      ctx.strokeStyle = crushed ? '#456478' : 'rgba(17,56,75,.38)';
      ctx.lineWidth = crushed ? 2.8 : 1.7;
      ctx.stroke();
      ctx.strokeStyle = crushed ? '#efffff' : 'rgba(226,251,255,.69)';
      ctx.lineWidth = crushed ? 1.5 : 1;
      ctx.stroke();
    }
  }
}

let laminate;
function crushedMaterial() {
  if (laminate) return laminate;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 448;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#527484';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawFractures(ctx, 18, true);
  drawFractures(ctx, 31, false);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  laminate = new T.MeshPhysicalMaterial({map, bumpMap:map, bumpScale:.0015, roughness:.42, clearcoat:.68,
    transparent:true, opacity:.92, side:T.DoubleSide});
  return laminate;
}

// ==== SECTION: 破坏后整片弯折脱落，原始模型留给复位 ====
export function brokenVisor(plate, point) {
  const lens = plate.meshes.find(item => item.orig.isMeshPhysicalMaterial).mesh;
  lens.updateWorldMatrix(true, false);
  const geo = lens.geometry.clone();
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new T.Vector3());
  const center = geo.boundingBox.getCenter(new T.Vector3());
  const hit = point ? lens.worldToLocal(point.clone()) : center;
  const pos = geo.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const u = (x-center.x)/size.x, v = (y-center.y)/size.y;
    uv.setXY(i, u+.5, v+.5);
    const pinch = Math.exp(-((x-hit.x)**2 + (y-hit.y)**2) / (size.y*.38)**2);
    const edge = (1-4*u*u)*(1-4*v*v);
    pos.setZ(i, pos.getZ(i) - size.y * edge * (.13 + .26*pinch + .045*Math.sin(24*u+7*v)));
  }
  geo.setAttribute('uv', uv);
  geo.applyMatrix4(lens.matrixWorld);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const mesh = new T.Mesh(geo, crushedMaterial());
  geo.boundingBox.getCenter(mesh.position);
  geo.center();
  mesh.castShadow = true;
  if (plate.visor) {
    updateVisor(plate.visor, .25);
    const marks = new T.Mesh(geo, plate.visor.overlay.material);
    marks.renderOrder = 1;
    mesh.add(marks);
  }
  for (const item of plate.meshes) {
    if (item.mesh === lens) continue;
    const frame = new T.Mesh(item.mesh.geometry, item.orig);
    item.mesh.updateWorldMatrix(true, false);
    item.mesh.matrixWorld.decompose(frame.position, frame.quaternion, frame.scale);
    frame.position.sub(mesh.position);
    mesh.add(frame);
  }
  return {mesh, spread:new T.Vector3()};
}

// ==== SECTION: 每片镜片共享曲面损伤图 ====
export function isVisorLens(mesh) {
  return mesh?.userData.armorPlate?.name === '亚克力面罩' && mesh.userData.origMaterial?.isMeshPhysicalMaterial;
}

function canvas2d(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

function makeVisor(mesh) {
  const geo = mesh.geometry.clone();
  geo.computeBoundingBox();
  const box = geo.boundingBox, size = box.getSize(new T.Vector3());
  const pos = geo.attributes.position;
  const uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i=0; i<pos.count; i++) {
    uv.setXY(i, (pos.getX(i)-box.min.x)/size.x, (pos.getY(i)-box.min.y)/size.y);
  }
  geo.setAttribute('uv', uv);
  const px = 768 / size.x;
  const ctx = canvas2d(768, Math.round(size.y * px));
  const map = new T.CanvasTexture(ctx.canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshPhysicalMaterial({
    map, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    polygonOffsetUnits:-1, roughness:.96, bumpMap:map, bumpScale:.00038,
    specularIntensity:1, alphaTest:.008
  });
  // 纯蓝通道标记擦痕。浅色磨砂区压低高光，暗色裂纹边沿保留反光。
  mat.onBeforeCompile = shader => {
    // 透明区的 RGB 在采样时不可靠。用覆盖率的梯度刻出细裂纹两侧的斜面。
    shader.fragmentShader = shader.fragmentShader.replace('#include <bumpmap_pars_fragment>',
      T.ShaderChunk.bumpmap_pars_fragment.replaceAll(').x', ').a')
    ).replace('#include <map_fragment>', `
      #include <map_fragment>
      bool scrape = diffuseColor.b > .45 && diffuseColor.r < .06;
      float distant = smoothstep(.025,.16,length(fwidth(vMapUv)));
      if (scrape) {
        float grazing = 1. - abs(dot(normalize(vViewPosition), normalize(vNormal)));
        diffuseColor.rgb = vec3(.78,.89,.96);
        diffuseColor.a *= .32 + .63 * smoothstep(.12,.8,grazing);
      } else {
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.88,.95,1.), distant * smoothstep(.08,.5,diffuseColor.g));
        diffuseColor.a = min(1., diffuseColor.a * (1. + 1.6 * distant));
      }
    `).replace('#include <roughnessmap_fragment>', `
      float ridge = smoothstep(.04,.36,fwidth(diffuseColor.a));
      float roughnessFactor = scrape ? .67 : mix(.94,.105,ridge);
    `);
  };
  const overlay = new T.Mesh(geo, mat);
  overlay.renderOrder = 1;
  mesh.add(overlay);
  const cores = canvas2d(ctx.canvas.width,ctx.canvas.height);
  const base = canvas2d(ctx.canvas.width,ctx.canvas.height);
  return {ctx, cores, base, px, box, overlay, map, pending:[], dispose() {
    overlay.removeFromParent();
    geo.dispose();
    mat.dispose();
    map.dispose();
  }};
}

const tau = Math.PI*2;
const jitter = amount => (Math.random()*2-1)*amount;
const polar = (a,r) => [Math.cos(a)*r, Math.sin(a)*r];

function mist(ctx,x,y,r,alpha) {
  const g = ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba(241,249,255,'+alpha+')');
  g.addColorStop(.55,'rgba(207,229,238,'+alpha*.55+')');
  g.addColorStop(1,'rgba(200,223,239,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

function stroke(ctx, points, width, color) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(...p);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// 暗侧壁和亮棱错开半个线宽，远处缩小时仍有清晰的白线。
function fracture(ctx,points,w) {
  stroke(ctx,points,w*1.55,'rgba(21,47,62,.32)');
  ctx.translate(-w*.42,-w*.29);
  stroke(ctx,points,w,'rgba(244,254,255,.98)');
  ctx.translate(w*.42,w*.29);
}

function fork(ctx,p,angle,length,w,depth) {
  for (let i=0; i<4; i++) {
    angle += jitter(.29);
    const [dx,dy]=polar(angle,length*(.25+jitter(.09)));
    const q=[p[0]+dx,p[1]+dy];
    fracture(ctx,[p,q],w*(1-i*.2));
    if (depth && i===1) fork(ctx,q,angle+jitter(.9),length*.52,w*.65,0);
    p=q;
  }
}

// ==== SECTION: 放射主裂与跨越相邻主裂的冲击弧 ====
function spiderweb(ctx,reach,severe,through) {
  const rand=Math.random;
  const count=(through ? 86 : severe ? 70 : 54)+Math.floor(jitter(4));
  const gap=tau/count;
  const phase=rand()*tau;
  // 每条裂丝的方向随半径缓慢偏移。环裂和主裂共用交点。
  const rays=Array.from({length:count},(_,i)=>{
    const a=gap*(i+jitter(.39));
    const bend=jitter(.24);
    const main=i%3===0 || rand()<.08;
    const end=main ? reach*1.15
      : Math.min(reach,1.5+rand()**1.5*reach);
    return {a,bend,end,main,weight:(main ? .128 : .066)*(1+jitter(.38)),p:[0,0]};
  });

  let r=.55;
  while (r<reach*1.14) {
    const offset=rand()*tau;
    const wobble=jitter(.045);
    const nodes=rays.map(({a,bend})=>{
      const theta=a+gap*(bend*Math.log1p(r)+jitter(.075));
      const radius=r*(1+.055*Math.sin(a*3+phase)+wobble*Math.cos(a*2+offset)+jitter(.019));
      return polar(theta,radius);
    });
    const outer=r>5;
    const density=outer ? .62 : .74;
    let connected=rand()<density;
    for (let i=0; i<count; i++) {
      const ray=rays[i], p=nodes[i], q=nodes[(i+1)%count];
      if (r<=ray.end) {
        const w=ray.weight*(.43+.95/(1+r*.26))*(1+jitter(.22));
        const a=ray.a, dx=-Math.sin(a), dy=Math.cos(a);
        const shift=jitter(Math.min(.11,r*.023));
        const center=[(p[0]+ray.p[0])*.5+dx*shift,(p[1]+ray.p[1])*.5+dy*shift];
        fracture(ctx,[ray.p,center,p],w);
        if (r>1 && rand()<.32) {
          const split=jitter(.22);
          const tip=[center[0]+dx*split,center[1]+dy*split];
          stroke(ctx,[ray.p,tip,p],w*.48,'rgba(228,250,255,.83)');
          for (let n=0; n<4; n++) {
            ctx.fillStyle='rgba(245,254,255,.65)';
            ctx.fillRect(tip[0]+jitter(.14),tip[1]+jitter(.14),.03+rand()*.06,.065);
          }
        }
        if (r>1 && rand()<(severe ? .19 : .11)) {
          fork(ctx,p,ray.a+jitter(.68),Math.min(r*.63,4.8)*rand(),w*.94,outer && rand()<.35);
        }
      }
      ray.p=p;
      // 成段缺失的同心弧，外层只剩少数长弧和局部错层。
      if (ray.main && rand()<.57) connected=rand()<density;
      if (!connected || r>reach*.96) continue;
      const mid=[(p[0]+q[0])*.5,(p[1]+q[1])*.5];
      const d=jitter(.016)*r;
      const kink=[mid[0]+d*Math.cos(ray.a),mid[1]+d*Math.sin(ray.a)];
      const w=(outer ? .054 : .071)*(1+jitter(.55));
      fracture(ctx,[p,kink,q],w);
      if (rand()<.27) {
        const split=1+jitter(.075);
        const edge=[mid[0]*split,mid[1]*split];
        stroke(ctx,[p,edge,q],w*.65,'rgba(231,250,255,.83)');
        ctx.beginPath();
        for (const v of [p,kink,q,edge]) ctx.lineTo(...v);
        ctx.fillStyle='rgba(226,246,255,'+(.04+rand()*.28)+')';
        ctx.fill();
      }
    }
    r+= (.23+r*(outer ? .145 : .108))*(1+jitter(.38));
  }
}

// ==== SECTION: 擦伤、蛛网与撞击核心（长度以口径为单位） ====
function paintHit(ctx, cores, state, reach) {
  const rand = Math.random;
  if (state === 'RICOCHET') {
    const frost=ctx.createLinearGradient(-4,0,4,0);
    frost.addColorStop(0,'rgba(6,45,255,0)');
    frost.addColorStop(.46,'rgba(6,45,255,.52)');
    frost.addColorStop(1,'rgba(6,45,255,0)');
    stroke(ctx,[[-4,0],[-1,.08],[4,0]],.86,frost);
    for (let i=0; i<10; i++) {
      const y=jitter(.34);
      stroke(ctx,[[-4+rand()*2,y],[0,y+.07],[2+rand()*2,y-.05]],.04+rand()*.1,'rgba(6,45,255,.62)');
    }
    return;
  }
  const through = state==='PENETRATE', severe = through || state==='PARTIAL';
  const radius = through ? 12 : severe ? 9 : 4.7;
  mist(ctx,0,0,radius*.75,.62);
  for (let i=0; i<(severe?32:13); i++) {
    mist(ctx,...polar(rand()*tau,rand()*radius*.85),radius*(.12+rand()*.25),.16);
  }

  spiderweb(ctx,reach,severe,through);

  // 核心单独保留，后续命中的散射雾与应力网不会填平旧穿孔。
  function chip(r,color) {
    cores.beginPath();
    for (let i=0; i<53; i++) cores.lineTo(...polar(i*tau/53,r*(1+jitter(.22))));
    cores.closePath();
    cores.fillStyle=color;
    cores.fill();
  }
  chip(through?1.84:.86,'#f6fcff');
  for (let i=0; i<78; i++) {
    const [x,y]=polar(rand()*tau,(through?1.46:.85)+jitter(.46));
    cores.fillStyle=rand()<.68?'#ffffffaa':'#718e9d80';
    cores.fillRect(x,y,.035+rand()*.17,.04+rand()*.12);
  }
  if (through) chip(.97,'#05090d');
}

export function markVisor(plate, hit, dir, state, caliber=6) {
  const mesh=hit.object;
  const v=plate.visor ??= makeVisor(mesh);
  const local=mesh.worldToLocal(hit.point.clone());
  const x=(local.x-v.box.min.x)*v.px, y=(v.box.max.y-local.y)*v.px;
  caliber=T.MathUtils.clamp(caliber,3,15);
  const scale=v.px*caliber*(1+jitter(.08));
  const {width,height}=v.ctx.canvas;
  const stamp=canvas2d(width,height);
  const far=Math.hypot(Math.max(x,width-x),Math.max(y,height-y));
  const severe=state==='PARTIAL' || state==='PENETRATE';
  // 默认口径下以约 40% 的镜片面积为扩散目标，边缘由实际网格裁切。
  const reach=severe ? far : Math.min(far,Math.sqrt(.4*width*height/Math.PI)*scale/(6*v.px));
  if (severe) {
    const through=state==='PENETRATE';
    mist(stamp,x,y,far*(through?1.4:1.1),through ? .35 : .18);
  } else if (state!=='RICOCHET') {
    mist(stamp,x,y,reach,.14);
  }
  let rotation=Math.random()*tau;
  if (state==='RICOCHET') {
    const tangent=dir.clone().transformDirection(mesh.matrixWorld.clone().invert()).projectOnPlane(hit.face.normal);
    rotation=Math.atan2(-tangent.y,tangent.x)+jitter(.035);
  }
  v.cores.save();
  for (const ctx of [stamp,v.cores]) {
    ctx.translate(x,y);
    ctx.rotate(rotation);
    ctx.scale(scale,scale);
    ctx.lineJoin='round';
    ctx.lineCap='round';
  }
  paintHit(stamp,v.cores,state,reach/scale);
  v.cores.restore();
  v.pending.push({stamp:stamp.canvas,x,y,scale,reach,age:0});
  updateVisor(v,0);
}

// 每帧从已完成的损伤图重绘扩散区域，避免相邻环带的抗锯齿接缝。
export function updateVisor(v,dt) {
  if (!v.pending.length) return;
  const ctx=v.ctx;
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.drawImage(v.base.canvas,0,0);
  for (const mark of v.pending) {
    mark.age+=dt;
    const r=mark.scale*2+mark.reach*Math.min(1,mark.age/.24);
    ctx.save();
    if (mark.age<.24) {
      ctx.beginPath();
      ctx.arc(mark.x,mark.y,r,0,tau);
      ctx.clip();
    }
    ctx.drawImage(mark.stamp,0,0);
    ctx.restore();
    if (mark.age>=.24) v.base.drawImage(mark.stamp,0,0);
  }
  ctx.drawImage(v.cores.canvas,0,0);
  v.pending=v.pending.filter(m=>m.age<.24);
  v.map.needsUpdate=true;
}
