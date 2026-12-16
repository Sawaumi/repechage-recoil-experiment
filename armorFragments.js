import * as T from 'three';

// ==== SECTION: 在当前姿态切分整片护甲，饰面与主体共用切面 ====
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
      low.push(edge);
      high.push(edge);
    }
    if (v.s <= limit) low.push(v);
    if (v.s >= limit) high.push(v);
    prev = v;
  }
  return [low, high];
}

function appendFace(piece, poly, color) {
  for (let i = 2; i < poly.length; i++) {
    for (const v of [poly[0], poly[i - 1], poly[i]]) {
      piece.positions.push(v.p.x, v.p.y, v.p.z);
      piece.colors.push(color.r, color.g, color.b);
    }
  }
}

export function splitArmor(plate) {
  const helmet = plate.name === '头盔';
  const face = plate.name.endsWith('面罩') || plate.name === '贴脸面具';
  const count = helmet || face ? 2 : 2 + Math.floor(Math.random() * 2);
  const pieces = Array.from({length: count}, () => ({positions: [], colors: []}));
  const axis = new T.Vector3().randomDirection();
  if (helmet || face) {
    // 接近竖直的随机剖面，让左右两块都带有盔顶和下沿。
    const angle = face ? (Math.random() - .5) * .7 : Math.random() * Math.PI;
    axis.set(Math.cos(angle), Math.random() * .5 - .25, Math.sin(angle))
      .normalize().applyQuaternion(plate.meshes[0].mesh.parent.getWorldQuaternion(new T.Quaternion()));
  }
  let min = Infinity, max = -Infinity;
  const sources = plate.meshes.map(({mesh, orig}) => {
    mesh.updateWorldMatrix(true, false);
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const vertices = Array.from({length: pos.count}, (_, i) => {
      const p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const s = axis.dot(p);
      min = Math.min(min, s);
      max = Math.max(max, s);
      return {p, s};
    });
    return {geo, vertices, orig};
  });
  const cuts = Array.from({length: count - 1}, (_, i) => (i + 1) / count);
  const limits = cuts.map(f => min + (max - min) * f);
  const color = new T.Color();
  for (const {geo, vertices, orig} of sources) {
    const indices = geo.index?.array;
    const colors = geo.attributes.color;
    for (let i = 0; i < (indices?.length ?? vertices.length); i += 3) {
      const a = indices ? indices[i] : i;
      let poly = [vertices[a], vertices[indices ? indices[i+1] : i+1], vertices[indices ? indices[i+2] : i+2]];
      if (colors) color.fromBufferAttribute(colors, a);
      else color.copy(orig.color);
      let k = 0;
      for (const limit of limits) {
        if (poly.every(v => v.s <= limit)) break;
        if (poly.some(v => v.s < limit)) {
          const [low, high] = splitPolygon(poly, limit);
          appendFace(pieces[k], low, color);
          poly = high;
        }
        k++;
      }
      appendFace(pieces[k], poly, color);
    }
  }
  return pieces.filter(piece => piece.positions.length).map(({positions, colors}, i) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const mesh = new T.Mesh(geo, shell);
    geo.boundingBox.getCenter(mesh.position);
    geo.center();
    mesh.castShadow = true;
    const spread = axis.clone().multiplyScalar(2 * i / (count - 1) - 1);
    return {mesh, spread};
  });
}
