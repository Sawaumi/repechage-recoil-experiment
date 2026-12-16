import assert from 'node:assert/strict';
import { armorRules, rulesFromConfig, resolveArmorDamage, traceArmor, incidenceMultiplier, incidencePen, incidenceArmorDamage } from '../armorDamage.js';

// ==== SECTION: TC-01 至 TC-10 ====
const cases = [
  [1,5,0,'NO_ARMOR',100,0],
  [4,3,100,'PENETRATE',100,20],
  [6,3,100,'PENETRATE',100,40],
  [8,3,100,'PENETRATE',100,40],
  [3,3,100,'PARTIAL',20,20],
  [3,3,50,'PARTIAL',60,20],
  [3,3,1,'PARTIAL',99.2,20],
  [2,3,100,'BLOCKED',0,20],
  [1,3,100,'BLOCKED',0,10],
  [1,4,100,'BLOCKED',0,0],
  [1,6,100,'BLOCKED',0,0]
];
const input = {baseFleshDmg:100, baseArmorDmg:20, maxDurability:100};
for (const [penLevel,armorLevel,currentDurability,state,hp,wear] of cases) {
  const result = resolveArmorDamage({...input,penLevel,armorLevel,currentDurability});
  assert.equal(result.hitState,state);
  assert.ok(Math.abs(result.finalFleshDmg-hp)<1e-9);
  assert.ok(Math.abs(result.finalArmorDmg-wear)<1e-9);
  assert.ok(Math.abs(result.remainingDurability-Math.max(0,currentDurability-wear))<1e-9);
}
for (const bad of [{penMaxMult:0},{blockFullRange:-1},{partialBaseFleshRatio:1.2}])
  assert.throws(()=>resolveArmorDamage(input,{...armorRules,...bad}),RangeError);
const hit = {...input,penLevel:2,armorLevel:1,currentDurability:100};
assert.equal(resolveArmorDamage(hit,{...armorRules,penMaxDiff:1}).finalArmorDmg,40);
assert.equal(resolveArmorDamage({...hit,penLevel:3,armorLevel:3},{...armorRules,partialArmorMult:.5}).finalArmorDmg,10);
assert.equal(resolveArmorDamage({...hit,maxDurability:0}).hitState,'NO_ARMOR');
assert.equal(resolveArmorDamage({...hit,baseArmorDmg:-10}).finalArmorDmg,0);

const d = {destroyed:new Set(),removed:new Set()};
const surface = (blockId,armorPlate)=>({object:{userData:{dummyEntry:d,blockId,armorPlate}}});
const plate = surface('pelvis',{}), leg = surface('upperLegL');
assert.equal(traceArmor(d,[plate]).body,null);
assert.equal(traceArmor(d,[plate,{object:{userData:{}}},leg]).body,null);
const path = traceArmor(d,[plate,plate,leg,surface('torso',{})]);
assert.equal(path.plates.size,1);
assert.equal(path.body.blockId,'upperLegL');
d.destroyed.add('upperLegL');
assert.equal(traceArmor(d,[plate,leg]).body,null);
const angles = {dummyAngleFull:10,dummyAngleGrazing:70,dummyAngleMax:1,dummyAngleMin:.25};
assert.deepEqual([0,10,40,70,90].map(a=>incidenceMultiplier(a,angles)),[1,1,.625,.25,.25]);
angles.dummyAngleFull = 70;
assert.equal(incidenceMultiplier(70,angles),1);
assert.equal(incidenceMultiplier(71,angles),.25);
const penCfg = {dummyPenAngleFull:10, dummyPenAngleGrazing:70, dummyPenMax:4, dummyPenMin:1, dummyArmorDmgAngleFull:20, dummyArmorDmgAngleGrazing:60, dummyArmorDmgMax:30, dummyArmorDmgMin:10};
assert.deepEqual([0,10,40,70,90].map(a=>incidencePen(a,penCfg)), [4,4,2.5,1,1]);
assert.deepEqual([0,20,40,60,90].map(a=>incidenceArmorDamage(a,penCfg)), [30,30,20,10,10]);
assert.deepEqual(rulesFromConfig(), armorRules);
assert.deepEqual(rulesFromConfig({
  dummyPenBaseMult: 1.5, dummyPenMaxMult: 1.2, dummyPenMaxDiff: 0,
  dummyPartialRange: 1.5, dummyPartialBaseFleshRatio: 1.4, dummyPartialArmorMult: -0.5,
  dummyBlockFullRange: 1.2, dummyBlockFalloffRange: -0.3
}), {
  penBaseMult: 1.5, penMaxMult: 1.5, penMaxDiff: 1,
  partialRange: 1.5, partialBaseFleshRatio: 1, partialArmorMult: 0,
  blockFullRange: 1.2, blockFalloffRange: 0
});
assert.equal(resolveArmorDamage({...input, penLevel:1, armorLevel:2.5, currentDurability:100}, {...armorRules, blockFullRange:1.2, blockFalloffRange:0}).finalArmorDmg, 0);
assert.equal(resolveArmorDamage({...input, penLevel:1, armorLevel:2.2, currentDurability:100}, {...armorRules, blockFullRange:1.2, blockFalloffRange:0}).finalArmorDmg, 20);
// 部分击穿范围 1.5 + 浮点穿甲/甲级测试：pen=2 覆盖 2 甲 100% 到 1 甲 50% (effArm=0.5)
const wide = {...armorRules, partialRange: 1.5};
assert.equal(resolveArmorDamage({...input, penLevel:2, armorLevel:2, currentDurability:100}, wide).finalFleshDmg, 20);
assert.ok(Math.abs(resolveArmorDamage({...input, penLevel:2, armorLevel:2, currentDurability:50}, wide).finalFleshDmg - (20 + 80/3)) < 1e-9);
assert.ok(Math.abs(resolveArmorDamage({...input, penLevel:2, armorLevel:1, currentDurability:100}, wide).finalFleshDmg - (20 + 160/3)) < 1e-9);
assert.equal(resolveArmorDamage({...input, penLevel:2, armorLevel:1, currentDurability:50}, wide).hitState, 'PENETRATE');
assert.equal(resolveArmorDamage({...input, penLevel:2, armorLevel:1, currentDurability:50}, wide).finalFleshDmg, 100);
assert.ok(Math.abs(resolveArmorDamage({...input, penLevel:2.5, armorLevel:2.5, currentDurability:50}).finalFleshDmg - 60) < 1e-9);
assert.equal(resolveArmorDamage({...input, penLevel:2.4, armorLevel:3, currentDurability:30}).hitState, 'PARTIAL');
assert.equal(resolveArmorDamage({...input, penLevel:2.4, armorLevel:3, currentDurability:100}).hitState, 'BLOCKED');
assert.equal(resolveArmorDamage({...input, penLevel:3, armorLevel:3, currentDurability:100}, {...armorRules, partialRange:0}).hitState, 'PENETRATE');
console.log('TC-01–10, config, boundaries, ray paths and incidence passed');
