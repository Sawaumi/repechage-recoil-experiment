import { skirtAngles, poseFlap } from './skirtPose.js';
import { disposePlateDamage } from './plateDamage.js';
import { resolveArmorMaterial } from './armorTextures.js';
import { updateVisor } from './visorDamage.js';
import { armorLabels, resolveArmorDamage } from './armorDamage.js';
import * as T from 'three';
import { makePilot, unpack, poseJointGuard } from './pilotArmor.js';
import { armorLoadouts } from './armorLoadouts.js';

// ==== SECTION: 共享几何，每个靶位单独保存耐久 ====
const configs = new Map(armorLoadouts.map(file => [file.name, unpack(file)]));
export const armorNames = [...configs.keys()];
const recentArmorDraws = [];
export function drawArmor(dummies = [], self = null) {
  const active = new Set();
  for (const d of dummies) {
    if (d && d !== self && d.runtimePreset) active.add(d.runtimePreset);
  }
  const pool = armorNames.filter(name => !active.has(name));
  const candidates = pool.length ? pool : armorNames;
  const counts = new Map();
  for (const name of recentArmorDraws) counts.set(name, (counts.get(name) || 0) + 1);
  let minCount = Infinity;
  for (const name of candidates) minCount = Math.min(minCount, counts.get(name) || 0);
  const best = candidates.filter(name => (counts.get(name) || 0) === minCount);
  const picked = best[Math.floor(Math.random() * best.length)];
  const windowSize = Math.max(5, dummies.length) * 3;
  recentArmorDraws.push(picked);
  if (recentArmorDraws.length > windowSize) recentArmorDraws.splice(0, recentArmorDraws.length - windowSize);
  return picked;
}
const models = new Map();
const debugMat = new T.MeshBasicMaterial({color:0x55ffe1, wireframe:true, transparent:true, opacity:.28});

function plateRaycast(ray, hits) {
  if (this.parent.visible && this.parent.parent.visible) T.Mesh.prototype.raycast.call(this, ray, hits);
}

function plateSlot(id, name) {
  if (name === '贴脸面具') return 'mask';
  if (name.endsWith('面罩')) return 'visor';
  if (id === 'head') return 'helmet';
  if (id === 'neck') return 'neck';
  if (id === 'torso') return 'upperBody';
  if (id === 'pelvis') return 'lowerBody';
  if (name.includes('护肘')) return 'elbow';
  if (name.includes('护膝')) return 'knee';
  if (id.startsWith('upperArm')) return 'upperArm';
  if (id.startsWith('lowerArm')) return 'lowerArm';
  if (id.startsWith('hand')) return 'glove';
  if (id.startsWith('upperLeg')) return 'upperLeg';
  if (id.startsWith('lowerLeg')) return 'lowerLeg';
  if (id.startsWith('foot')) return 'boot';
  return 'upperBody';
}

export function equipArmor(d, collidables, durability) {
  if (d.kit) {
    for (const p of d.kit.plates) {
      p.visor?.dispose();
      disposePlateDamage(p);
    }
    for (const p of d.kit.plates) if (p.flashMats) for (const m of p.flashMats) m.dispose();
    for (const node of d.kit.nodes) node.group.removeFromParent();
    for (let i=collidables.length-1; i>=0; i--) {
      const u = collidables[i].userData;
      if (u.armorPlate && u.dummyEntry === d) collidables.splice(i,1);
    }
    d.kit = null;
  }
  const name = d.runtimePreset;
  const isSuit = !!configs.get(name)?.suit;
  if (!models.has(name)) models.set(name, makePilot(configs.get(name)).userData.plates);
  const nodes = [], states = new Map();
  for (const src of models.get(name)) {
    const owner = src.userData.owner || src;
    const {grade, fixed} = owner.userData;
    const id = owner.name.includes('护颈') ? 'neck' : src.parent.name;
    const hb = d.hitboxes.find(h => h.spec.id === id);
    if (grade && !states.has(owner)) {
      const max = durability(plateSlot(id, owner.name), grade);
      states.set(owner, {id, name:owner.name, grade, fixed, suit:isSuit, hp:max, max, flash:0, meshes:[],
        materialGroup:resolveArmorMaterial({id, name:owner.name, grade}, isSuit)});
    }
    const plate = states.get(owner);
    const group = new T.Group();
    group.name = src.name;
    group.scale.setScalar(.001);
    group.quaternion.copy(src.quaternion);
    const {base, flap} = src.userData;
    group.position.copy(base).multiplyScalar(.001);
    hb.part.group.add(group);
    const debug = [];
    nodes.push({group, part:hb.part, plate, debug, guard:src.userData.guard, hinge:flap == null ? null : src.userData});
    for (const child of src.children) {
      const mesh = new T.Mesh(child.geometry, child.material);
      mesh.position.copy(child.position);
      mesh.quaternion.copy(child.quaternion);
      mesh.scale.copy(child.scale);
      group.add(mesh);
      if (!plate) continue;
      mesh.userData = {...hb.mesh.userData, armorPlate:plate, origMaterial:child.material, surface:id==='head'?'targetHead':'target'};
      plate.meshes.push({mesh, orig:child.material});
      mesh.raycast = plateRaycast;
      collidables.push(mesh);
      const wire = new T.Mesh(child.geometry, debugMat);
      wire.visible = false;
      mesh.add(wire);
      debug.push(wire);
    }
  }
  d.kit = {suit:configs.get(name).suit, nodes, plates:[...states.values()], levels:{}};
  refreshPlates(d);
}

export function refreshPlates(d) {
  const {plates, levels, nodes} = d.kit;
  const lostHelmet = plates.some(p => p.name==='头盔' && !p.hp);
  for (const {spec:{id}} of d.hitboxes) {
    levels[id] = d.armorMaxDurability[id] = d.armorDurability[id] = 0;
  }
  for (const p of plates) {
    if (lostHelmet && p.name.endsWith('面罩')) p.hp = 0;
    if (p.hp) levels[p.id] = Math.max(levels[p.id], p.grade);
    d.armorMaxDurability[p.id] += p.max;
    d.armorDurability[p.id] += p.hp;
  }
  for (const {group,plate} of nodes) if (plate && !plate.hp) group.visible = false;
}

export function syncPlates(d, show) {
  const {pelvis,upperLegL,upperLegR} = d.parts;
  const angles = skirtAngles(pelvis.group,upperLegL.group,upperLegR.group);
  for (const {group,part,plate,debug,guard,hinge} of d.kit.nodes) {
    group.visible = !part.split && !part.shattered && (!plate || (plate.hp>0 && !d.destroyed.has(plate.id)));
    if (!group.visible) continue;
    for (const wire of debug) wire.visible = show;
    if (guard) {
      const joint = part.joint.constraint;
      poseJointGuard(group,guard,d.parts[guard.upper].group,part.group,joint.pivotA.y,joint.pivotB.y,.001);
      group.updateMatrixWorld(true);
    } else if (hinge) {
      poseFlap(group,hinge,angles,.001,d.kit.suit);
      group.updateMatrixWorld(true);
    }
  }
}

// ==== SECTION: 甲片受击高亮闪烁 ====
function applyPlateFlash(p, intensity) {
  if (!p.flashMats) {
    const map = new Map();
    const cloneOne = m => {
      if (!map.has(m)) map.set(m, m.clone());
      return map.get(m);
    };
    for (const item of p.meshes) {
      item.cloned = Array.isArray(item.orig) ? item.orig.map(cloneOne) : cloneOne(item.orig);
    }
    p.flashMats = [...map.values()];
  }
  for (const m of p.flashMats) {
    if (!m.emissive) continue;
    m.emissive.setHex(0x4fd1ff);
    m.emissiveIntensity = intensity;
  }
  for (const item of p.meshes) item.mesh.material = item.cloned;
}

export function flashPlates(plates) {
  for (const p of plates) {
    if (!p || !p.hp || !p.meshes?.length) continue;
    p.flash = 1;
    applyPlateFlash(p, 1.2);
  }
}

export function updatePlateFlash(d, dt) {
  if (!d.kit) return;
  for (const p of d.kit.plates) {
    if (p.visor) updateVisor(p.visor, dt);
    if (!p.flash) continue;
    p.flash *= Math.exp(-18 * dt);
    if (p.flash < 0.003) {
      p.flash = 0;
      for (const item of p.meshes) item.mesh.material = item.orig;
    } else {
      applyPlateFlash(p, 0.25 + p.flash * 0.95);
    }
  }
}

// ==== SECTION: 同一射线按距离结算至第一处素体，每片只计一次 ====
export function resolvePlates(d, path, pen, baseArmorDmg, cfg, rules, staminaMult, onBreak, onResolved) {
  let hp = 1, stamina = 1, broken = false, armorDmg = 0;
  let state = path.plates.size ? 'PENETRATE' : 'NO_ARMOR';
  const names = [], hitPlates = [];
  for (const [p,point] of path.plates) {
    names.push(p.name);
    hitPlates.push(p);
    const wear = cfg.dummyArmorDurabilityEnabled !== false;
    const result = resolveArmorDamage({
      penLevel:pen, armorLevel:p.grade, baseFleshDmg:hp, baseArmorDmg,
      currentDurability:wear ? p.hp : p.max, maxDurability:p.max
    },rules);
    hp = result.finalFleshDmg;
    armorDmg += result.finalArmorDmg;
    stamina *= staminaMult(p.grade,pen);
    if (wear && d.state!=='dead') {
      p.hp = result.remainingDurability;
      if (!p.hp) {
        broken = true;
        onBreak(p,point);
      }
    }
    onResolved?.(p, result.hitState);
    if (result.hitState==='BLOCKED') {
      state = 'BLOCKED';
      break;
    }
    if (result.hitState==='PARTIAL') state = 'PARTIAL';
  }
  // 同一发可能同时破甲与断肢，由调用方先处理整片脱落再刷新可见性。
  const label = names.length ? names.join('·')+' '+armorLabels[state]+(path.body?'':' · 仅中甲片') : '';
  return {hp:path.body ? hp : 0, stamina, broken, label, hitPlates, state, armorDmg, lastPlate:hitPlates[hitPlates.length - 1] || null};
}

// ==== SECTION: 护甲档位与实时头部视野档案 ====
// TODO: 后续改为按单件护甲重量累加触发超重/超超重阈值（当前按 6 档查表）
export function getArmorProfile(d) {
  const preset = d?.runtimePreset || '';
  const cfg = configs.get(preset) || {};
  let tier = 'ultraLight';
  if (cfg.suit) tier = 'juggernaut';
  else if ((cfg.vest || 0) >= 4) tier = 'superHeavy';
  else if ((cfg.vest || 0) >= 3) tier = 'heavy';
  else if ((cfg.vest || 0) >= 2) tier = 'medium';
  else if (preset === '轻甲' || ((cfg.vest || 0) === 1 && ((cfg.helmet || 0) >= 1 || (cfg.left?.knee || 0) >= 1 || (cfg.right?.knee || 0) >= 1))) {
    tier = 'light';
  }
  const plates = d?.kit?.plates;
  let liveHelmetGrade = cfg.suit ? 4.5 : (cfg.helmet || 0);
  let liveHasVisor = !!(cfg.suit || cfg.visor);
  if (plates && plates.length) {
    let maxHeadGrade = 0;
    let hasLiveVisor = false;
    for (const p of plates) {
      if (!(p.hp > 0)) continue;
      if (p.id === 'head' && !p.name.endsWith('面罩') && p.name !== '贴脸面具') {
        maxHeadGrade = Math.max(maxHeadGrade, p.grade || 0);
      }
      if (p.name.endsWith('面罩') || p.name.includes('面甲') || (cfg.suit && p.id === 'head')) {
        hasLiveVisor = true;
      }
    }
    liveHelmetGrade = maxHeadGrade;
    liveHasVisor = hasLiveVisor;
  }
  const isIronShieldHead = (!!cfg.suit && liveHelmetGrade > 0) || liveHelmetGrade >= 4;
  const hasHeavyVisor = !isIronShieldHead && liveHelmetGrade >= 3 && liveHasVisor;
  return {
    tier,
    preset,
    helmetGrade: liveHelmetGrade,
    hasVisor: liveHasVisor,
    isIronShieldHead,
    hasHeavyVisor
  };
}
