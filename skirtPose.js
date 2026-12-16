import * as T from 'three';

// ==== SECTION: 骨盆局部空间的裙甲铰链，审核与靶场共用 ====
const inverse = new T.Quaternion(), left = new T.Vector3(), right = new T.Vector3();
const pivot = new T.Vector3(), swing = new T.Quaternion();
const x = new T.Vector3(1,0,0), z = new T.Vector3(0,0,1);

export function skirtAngles(pelvis, l, r) {
  inverse.copy(pelvis.quaternion).invert();
  // 取大腿纵轴，忽略绕轴扭转，避免欧拉角跨越 ±π 导致裙片翻面。
  left.set(0,-1,0).applyQuaternion(l.quaternion).applyQuaternion(inverse);
  right.set(0,-1,0).applyQuaternion(r.quaternion).applyQuaternion(inverse);
  const outward = (v,limit) => Math.min(limit,Math.asin(T.MathUtils.clamp(v,0,1))*.82);
  return [
    -outward(Math.max(left.z,right.z),.94),
    outward(right.x,.42),
    outward(-Math.min(left.z,right.z),.55),
    -outward(-left.x,.42)
  ];
}

export function poseFlap(group, data, angles, scale=1, suitFlap=false) {
  const {base,flap} = data;
  const restRotation = group.userData.restRotation ??= group.quaternion.clone();
  const side = flap%2, sign = flap<2 ? 1 : -1;
  const depth = sign*(suitFlap ? 214 : 180);
  pivot.set(side ? sign*(suitFlap?264:216) : 0,suitFlap?97:61,side?0:depth);
  swing.setFromAxisAngle(side?z:x,angles[flap]);
  group.quaternion.copy(swing).multiply(restRotation);
  group.position.copy(base).sub(pivot).applyQuaternion(swing).add(pivot).multiplyScalar(scale);
}
