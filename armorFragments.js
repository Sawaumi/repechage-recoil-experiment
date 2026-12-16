import * as T from 'three';

// ==== SECTION: 在当前姿态切分整片护甲，饰面与主体共用切面 ====
const brokenShells=new Map();
const shell = new T.MeshStandardMaterial({
  vertexColors: true, side: T.DoubleSide, roughness: .62, metalness: .22
});

// 沿投影轴裁剪三角形。相邻两块共用交点，避免切口重叠或缺角。
function splitPolygon(poly, limit) {
  const low = [], high = [];
  let prev = poly[poly.length - 1];
  for (const v of poly) {
    if ((prev.s - limit) * (v.s - limit) < 0) {
      const t = (limit - prev.s) / (v.s - prev.s);
      const edge = { p: prev.p.clone().lerp(v.p, t), s: limit };
      if (v.uv) edge.uv=prev.uv.clone().lerp(v.uv,t);
      low.push(edge);
      high.push(edge);
    }
    if (v.s <= limit) low.push(v);
    if (v.s >= limit) high.push(v);
    prev = v;
  }
  return [low, high];
}

function appendFace(piece, poly, color, mark) {
  if (mark) {
    if (!piece.marks.has(mark)) piece.marks.set(mark,{positions:[],uv:[]});
    piece=piece.marks.get(mark);
  }
  for (let i = 2; i < poly.length; i++) {
    for (const v of [poly[0], poly[i - 1], poly[i]]) {
      piece.positions.push(v.p.x, v.p.y, v.p.z);
      if (v.uv) piece.uv.push(v.uv.x,v.uv.y);
      if (!mark) piece.colors.push(color.r, color.g, color.b);
    }
  }
}

export function splitArmor(plate) {
  const helmet = plate.name === '头盔';
  const face = plate.name.endsWith('面罩') || plate.name === '贴脸面具';
  const liner = plate.fixed;
  const count = liner ? 4 : helmet || face ? 2 : 2 + Math.floor(Math.random() * 2);
  const pieces = Array.from({length: liner ? count * 4 : count}, () => ({positions: [], colors: [], uv:[], marks:new Map()}));
  const axis = new T.Vector3().randomDirection();
  // 基层沿体段分四节，每节再按局部横截面分成四块。
  const frame = liner && plate.meshes[0].mesh.getWorldQuaternion(new T.Quaternion());
  const bounds = new T.Box3();
  const cross = liner && [new T.Vector3(1,0,0), new T.Vector3(0,0,1)].map(v => v.applyQuaternion(frame));
  if (liner) axis.set(0,1,0).applyQuaternion(frame);
  if (helmet || face) {
    // 接近竖直的随机剖面，让左右两块都带有盔顶和下沿。
    const angle = face ? (Math.random() - .5) * .7 : Math.random() * Math.PI;
    axis.set(Math.cos(angle), Math.random() * .5 - .25, Math.sin(angle))
      .normalize().applyQuaternion(plate.meshes[0].mesh.parent.getWorldQuaternion(new T.Quaternion()));
  }
  let min = Infinity, max = -Infinity;
  // 贴花与甲片用同一组切面，裁切时插值 UV，禁止贴花影响切面位置。
  const surfaces = plate.meshes.concat((plate.marks || []).map(mark=>({mesh:mark,mark})));
  const sources = surfaces.map(({mesh, orig, mark}) => {
    mesh.updateWorldMatrix(true, false);
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const vertices = Array.from({length: pos.count}, (_, i) => {
      const p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (liner && !mark) bounds.expandByPoint(p);
      const s = axis.dot(p);
      if (!mark) {
        min = Math.min(min, s);
        max = Math.max(max, s);
      }
      const uv=geo.attributes.uv && new T.Vector2().fromBufferAttribute(geo.attributes.uv,i);
      return {p,s,uv};
    });
    return {geo, vertices, orig, mark};
  });
  const origin = bounds.getCenter(new T.Vector3());
  function appendSlice(k, poly, color, mark) {
    if (!liner) return appendFace(pieces[k], poly, color, mark);
    let sections = [poly];
    for (const dir of cross) {
      const limit = origin.dot(dir);
      sections = sections.flatMap(section => {
        if (!section.length) return [[], []];
        return splitPolygon(section.map(({p,uv}) => ({p,uv,s:dir.dot(p)})), limit);
      });
    }
    sections.forEach((section, j) => appendFace(pieces[4*k+j], section, color, mark));
  }
  const cuts = Array.from({length: count - 1}, (_, i) => (i + 1) / count);
  const limits = cuts.map(f => min + (max - min) * f);
  const color = new T.Color();
  for (const {geo, vertices, orig, mark} of sources) {
    const indices = geo.index?.array;
    const colors = geo.attributes.color;
    for (let i = 0; i < (indices?.length ?? vertices.length); i += 3) {
      const a = indices ? indices[i] : i;
      let poly = [vertices[a], vertices[indices ? indices[i+1] : i+1], vertices[indices ? indices[i+2] : i+2]];
      if (colors) {
        color.fromBufferAttribute(colors, a);
        if (liner) color.multiply(orig.color);
      }
      else if (!mark) color.copy(orig.color);
      let k = 0;
      for (const limit of limits) {
        if (poly.every(v => v.s <= limit)) break;
        if (poly.some(v => v.s < limit)) {
          const [low, high] = splitPolygon(poly, limit);
          appendSlice(k, low, color, mark);
          poly = high;
        }
        k++;
      }
      appendSlice(k, poly, color, mark);
    }
  }
  if (plate.wear && !brokenShells.has(plate.wear)) {
    const mat=shell.clone();
    mat.map=plate.wear;
    mat.roughness=plate.roughness;
    brokenShells.set(plate.wear,mat);
  }
  return pieces.filter(piece => piece.positions.length).map(({positions, colors, uv, marks}, i) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    if (uv.length) geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const mesh = new T.Mesh(geo, brokenShells.get(plate.wear) || shell);
    geo.boundingBox.getCenter(mesh.position);
    geo.center();
    for (const [mark,cut] of marks) {
      if (!cut.positions.length) continue;
      const surface=new T.BufferGeometry();
      surface.setAttribute('position',new T.Float32BufferAttribute(cut.positions,3));
      surface.setAttribute('uv',new T.Float32BufferAttribute(cut.uv,2));
      surface.translate(-mesh.position.x,-mesh.position.y,-mesh.position.z);
      surface.computeVertexNormals();
      const decal=new T.Mesh(surface,mark.material);
      decal.renderOrder=mark.renderOrder;
      decal.userData.cutMark=true;
      mesh.add(decal);
    }
    mesh.castShadow = true;
    const spread = liner ? mesh.position.clone().sub(origin).normalize() : axis.clone().multiplyScalar(2 * i / (count - 1) - 1);
    return {mesh, spread};
  });
}
