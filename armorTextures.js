import * as T from 'three';

// ==== SECTION: 五级护甲材质分组与特殊归属 ====
export const ARMOR_MATERIALS = {
  KEVLAR: 'MAT_KEVLAR',
  METAL: 'MAT_METAL',
  CERAMIC: 'MAT_CERAMIC',
  ALLOY: 'MAT_ALLOY',
  COMPOSITE: 'MAT_COMPOSITE',
  VISOR: 'MAT_VISOR'
};

// 仅用于兼容未传入 suit 的查表场景；实际映射优先走 resolveArmorMaterial
export const groups = [
  null,
  ARMOR_MATERIALS.KEVLAR,
  ARMOR_MATERIALS.METAL,
  ARMOR_MATERIALS.CERAMIC,
  ARMOR_MATERIALS.ALLOY,
  ARMOR_MATERIALS.COMPOSITE
];

export function resolveArmorMaterial(plate, suit = false) {
  if (!plate) return null;
  if (plate.name === '亚克力面罩') return ARMOR_MATERIALS.VISOR;
  // 特例：T5 推土机头盔走合金板，身体（含 4.5 级外板/护甲）走高强度复合纤维
  if (suit) {
    return plate.id === 'head' ? ARMOR_MATERIALS.ALLOY : ARMOR_MATERIALS.COMPOSITE;
  }
  const g = Math.floor(plate.grade || 0);
  if (g <= 0) return null;
  if (g === 1) return ARMOR_MATERIALS.KEVLAR;
  if (g === 2) return ARMOR_MATERIALS.METAL;
  if (g === 3) return ARMOR_MATERIALS.CERAMIC;
  if (g === 4) return ARMOR_MATERIALS.ALLOY;
  return ARMOR_MATERIALS.COMPOSITE;
}

export function isMetalArmorMaterial(group) {
  return group === ARMOR_MATERIALS.METAL || group === ARMOR_MATERIALS.ALLOY;
}

// ==== SECTION: 静态正式弹痕贴图（击穿 3 变体 / 未击穿 1 变体） ====
const TEXTURE_DIR = './textures/decals/';

const FILE_PREFIX = {
  [ARMOR_MATERIALS.KEVLAR]: 'lv1_kevlar',
  [ARMOR_MATERIALS.METAL]: 'lv2_metal',
  [ARMOR_MATERIALS.CERAMIC]: 'lv3_ceramic',
  [ARMOR_MATERIALS.ALLOY]: 'lv4_alloy',
  [ARMOR_MATERIALS.COMPOSITE]: 'lv5_composite'
};

const PBR_PARAMS = {
  [ARMOR_MATERIALS.KEVLAR]: { roughness: 0.94, metalness: 0.0, normalScale: 0.72 },
  [ARMOR_MATERIALS.METAL]: { roughness: 0.36, metalness: 0.56, normalScale: 1.15 },
  [ARMOR_MATERIALS.CERAMIC]: { roughness: 0.95, metalness: 0.0, normalScale: 1.05 },
  [ARMOR_MATERIALS.ALLOY]: { roughness: 0.28, metalness: 0.68, normalScale: 1.25 },
  [ARMOR_MATERIALS.COMPOSITE]: { roughness: 0.62, metalness: 0.08, normalScale: 0.95 }
};

// [min, max] 相对于弹孔基准尺寸（decalTargetSize / decalHeadSize）
const SCALES = {
  [ARMOR_MATERIALS.KEVLAR]: {
    blocked: [0.82, 0.98],
    penetrated: [1.08, 1.32],
    broken: [1.28, 1.52]
  },
  [ARMOR_MATERIALS.METAL]: {
    blocked: [0.86, 1.02],
    penetrated: [1.06, 1.28],
    broken: [1.22, 1.44]
  },
  [ARMOR_MATERIALS.CERAMIC]: {
    blocked: [0.88, 1.06],
    penetrated: [1.14, 1.36],
    broken: [1.34, 1.58]
  },
  [ARMOR_MATERIALS.ALLOY]: {
    blocked: [1.02, 1.20],
    penetrated: [1.22, 1.46],
    broken: [1.36, 1.60]
  },
  [ARMOR_MATERIALS.COMPOSITE]: {
    blocked: [0.86, 1.04],
    penetrated: [1.12, 1.34],
    broken: [1.28, 1.50]
  }
};

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export function markScale(group, hitState = 'PENETRATE', broken = false) {
  const entry = SCALES[group] || SCALES[ARMOR_MATERIALS.METAL];
  const [lo, hi] = broken
    ? entry.broken
    : hitState === 'BLOCKED'
      ? entry.blocked
      : entry.penetrated;
  return rand(lo, hi);
}

const loader = new T.TextureLoader();
const materialCache = new Map();

function buildDecalMaterial(group, variantName) {
  const key = `${group}:${variantName}`;
  if (materialCache.has(key)) return materialCache.get(key);

  const prefix = FILE_PREFIX[group] || FILE_PREFIX[ARMOR_MATERIALS.METAL];
  const pbr = PBR_PARAMS[group] || PBR_PARAMS[ARMOR_MATERIALS.METAL];

  const albedo = loader.load(`${TEXTURE_DIR}${prefix}_${variantName}_albedo.png`);
  albedo.colorSpace = T.SRGBColorSpace;
  albedo.anisotropy = 4;

  const normalMap = loader.load(`${TEXTURE_DIR}${prefix}_${variantName}_normal.png`);
  normalMap.anisotropy = 4;

  const mat = new T.MeshStandardMaterial({
    map: albedo,
    normalMap,
    normalScale: new T.Vector2(pbr.normalScale, pbr.normalScale),
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.015,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  materialCache.set(key, mat);
  return mat;
}

const PEN_VARIANTS = ['pen_01', 'pen_02', 'pen_03'];

export function markMaterial(group, hitState = 'PENETRATE') {
  const safeGroup = FILE_PREFIX[group] ? group : ARMOR_MATERIALS.METAL;
  const variant = hitState === 'BLOCKED'
    ? 'blk_01'
    : PEN_VARIANTS[Math.floor(Math.random() * PEN_VARIANTS.length)];
  return buildDecalMaterial(safeGroup, variant);
}

let preloaded = false;
export function preloadArmorDecals() {
  if (preloaded) return;
  preloaded = true;
  for (const group of Object.keys(FILE_PREFIX)) {
    buildDecalMaterial(group, 'blk_01');
    for (const v of PEN_VARIANTS) buildDecalMaterial(group, v);
  }
}
