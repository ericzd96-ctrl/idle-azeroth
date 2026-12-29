const assert = require('assert');
const rules = require('./balance_rules.js');

assert.strictEqual(rules.wildMonsterHpMultiplier(1), 2.2);
assert.strictEqual(rules.wildMonsterHpMultiplier(10), 5.2);
assert.ok(rules.wildMonsterHpMultiplier(9) < rules.wildMonsterHpMultiplier(10));
assert.strictEqual(rules.worldPackSize(1, 0), 1);
assert.strictEqual(rules.worldPackSize(3, 0.99), 1);
assert.strictEqual(rules.worldPackSize(5, 0.10), 2);
assert.strictEqual(rules.worldPackSize(5, 0.20), 1);
assert.strictEqual(rules.worldPackSize(9, 0.04), 3);
assert.strictEqual(rules.worldPackSize(10, 0.06), 4);
assert.strictEqual(rules.worldMonsterLevel(1, 1, 4, 4), 1);
assert.strictEqual(rules.worldMonsterLevel(5, 1, 8, 8), 6);
assert.strictEqual(rules.worldMonsterLevel(10, 1, 12, 12), 12);
assert.strictEqual(rules.worldMonsterLevel(1, 20, 24, 24), 24);
assert.strictEqual(rules.worldMonsterDamageMultiplier(1, false), 0.55);
assert.ok(Math.abs(rules.worldMonsterDamageMultiplier(5, false) - 0.61) < 1e-9);
for (let l = 2; l <= 20; l++) assert.ok(rules.worldMonsterDamageMultiplier(l, false) > rules.worldMonsterDamageMultiplier(l - 1, false));
assert.strictEqual(rules.worldMonsterDamageMultiplier(1, true), 1);
assert.strictEqual(rules.worldMonsterDamageMultiplier(20, false), 1);

// 专精攻击系数:27 个专精齐全,数值合理,低等级不生效
const specCount = Object.values(rules.SPEC_ATK_TUNING).reduce((n, t) => n + Object.keys(t).length, 0);
assert.strictEqual(specCount, 27);
for (const [cls, t] of Object.entries(rules.SPEC_ATK_TUNING)) for (const [spec, k] of Object.entries(t)) {
  assert.ok(k >= 0.4 && k <= 3, `${cls}/${spec} 系数越界: ${k}`);
  assert.strictEqual(rules.specAtkTuning(cls, spec, 10), 1);
  assert.ok(Math.abs(rules.specAtkTuning(cls, spec, 80) - k) < 1e-9);
}
assert.strictEqual(rules.specAtkTuning('mage', undefined, 80), 1);

console.log('Balance rule checks passed.');
