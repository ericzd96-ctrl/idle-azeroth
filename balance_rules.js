(function (root) {
  'use strict';

  const NEW_PLAYER_PROTECTION_MAX_LEVEL = 9;

  function normalizeLevel(value) {
    return Math.max(1, Math.floor(Number(value) || 1));
  }

  function wildMonsterHpMultiplier(levelValue) {
    const level = normalizeLevel(levelValue);
    if (level <= 10) {
      // 2.2x at level 1, rising smoothly to the established 5.2x curve at level 10.
      return +(2.2 + ((level - 1) / 9) * 3).toFixed(2);
    }
    const curveLow = Math.max(0, Math.min(1, (level - 10) / 25));
    const curveMid = Math.max(0, Math.min(1, (level - 40) / 30));
    const curveHigh = Math.max(0, Math.min(1, (level - 70) / 20));
    const curveEnd = Math.max(0, Math.min(1, (level - 95) / 15));
    return +(5.2 + curveLow * 0.85 + curveMid * 1.05 + curveHigh * 1.25 + curveEnd * 0.95).toFixed(2);
  }

  function worldPackSize(heroLevelValue, rollValue) {
    const heroLevel = normalizeLevel(heroLevelValue);
    const roll = Math.max(0, Math.min(0.999999, Number(rollValue) || 0));
    if (heroLevel <= 3) return 1;
    if (heroLevel <= 5) return roll < 0.15 ? 2 : 1;
    if (heroLevel <= NEW_PLAYER_PROTECTION_MAX_LEVEL) return roll < 0.05 ? 3 : (roll < 0.30 ? 2 : 1);
    return roll < 0.07 ? 4 : (roll < 0.25 ? 3 : (roll < 0.55 ? 2 : 1));
  }

  function worldMonsterLevel(heroLevelValue, subMinValue, subMaxValue, rolledLevelValue) {
    const heroLevel = normalizeLevel(heroLevelValue);
    const subMin = normalizeLevel(subMinValue);
    const subMax = Math.max(subMin, normalizeLevel(subMaxValue));
    const rolledLevel = Math.max(subMin, Math.min(subMax, normalizeLevel(rolledLevelValue)));
    if (heroLevel > NEW_PLAYER_PROTECTION_MAX_LEVEL || subMin > heroLevel + 1) return rolledLevel;
    const lead = heroLevel <= 3 ? 0 : (heroLevel <= 5 ? 1 : 2);
    return Math.max(subMin, Math.min(rolledLevel, heroLevel + lead));
  }

  function worldMonsterDamageMultiplier(heroLevelValue, isBoss) {
    const heroLevel = normalizeLevel(heroLevelValue);
    if (isBoss || heroLevel >= 20) return 1;
    // Let the first few levels establish a stable loop, then fade back to normal damage.
    return heroLevel <= 10 ? 0.55 + (heroLevel - 1) * 0.015 : 0.685 + (heroLevel - 10) * 0.0315;
  }

  /* 高难副本怪物系数(乘在 DG_TIER_MON 之上)。
     战力收敛到装备/天赋/随从/巅峰后,原数值对应的约 5 倍杂项战力已不存在,因此按档下调。
     0=普通(升级途中) 1=英雄 4=史诗5人 2=团本 3=史诗团本 */
  const DUNGEON_TIER_TUNING = {
    0: { hp:0.50, atk:0.42 },
    1: { hp:0.36, atk:0.38 },
    4: { hp:0.30, atk:0.30 },
    2: { hp:0.25, atk:0.25 },
    3: { hp:0.25, atk:0.26 },
  };
  /* 强度超过 85 后怪物数值按此指数回收:否则敌人成长快于掉落,后期只靠装备追不上。 */
  const DUNGEON_LATE_CURVE = 1.1;
  function dungeonTierTuning(tier, power) {
    const t = DUNGEON_TIER_TUNING[tier];
    if (!t) return { hp:1, atk:1 };
    // 满级后的强度回收;80 以前的团本则给练级角色留出缓坡
    const late = power > 85 ? Math.pow(85 / power, DUNGEON_LATE_CURVE) : (tier === 2 && power < 82 ? Math.pow(power / 82, 5) : 1);
    return { hp:t.hp * late, atk:t.atk * late };
  }

  /* 专精攻击系数:让 27 个专精的实战输出落在同一区间(坦克、治疗约为输出专精的七成)。
     20 级前不生效,之后随等级线性过渡,80 级完全生效。直接乘在面板攻击力上。 */
  const SPEC_ATK_TUNING = {
    druid:{ balance:0.68, feral:0.65, resto:1.73 },
    hunter:{ bm:1.05, marks:0.47, survival:0.7 },
    mage:{ arcane:1.49, fire:0.99, frost:2.28 },
    paladin:{ holy:1.22, prot:1.15, ret:0.46 },
    priest:{ discipline:2.1, holy:2.8, shadow:1.43 },
    rogue:{ assassination:0.85, combat:1.08, subtlety:0.99 },
    shaman:{ element:1.84, enhancement:1.91, restoration:2.8 },
    warlock:{ affliction:1.68, demonology:2.26, destruction:0.85 },
    warrior:{ arms:1.02, fury:1.16, prot:1.38 },
  };
  function specAtkTuning(cls, spec, lvl) {
    const k = SPEC_ATK_TUNING[cls]?.[spec] || 1;
    return 1 + (k - 1) * Math.max(0, Math.min(1, ((lvl || 1) - 20) / 60));
  }

  /* 推荐装等:用战士、法师、牧师三个专精实测"刚好能打赢"的装等后拟合,取三者里要求最高的。
     改动副本倍率或后期曲线后需要重新测。 */
  const REC_ILVL = { heroic:[3.4, -55], epic5:[3.6, -70], raid:[3, -20], epicRaid:[3.7, -40] };
  function recommendedItemLevel(kind, power) {
    const k = REC_ILVL[kind];
    return k ? Math.round((k[0] * power + k[1]) / 5) * 5 : 0;
  }
  // 终局世界首领按等级分段,取不高于自身等级的最近一档
  const WORLD_BOSS_REC_ILVL = [[85, 300], [88, 305], [90, 315], [91, 335], [93, 390], [96, 405], [102, 425], [104, 430]];
  function worldBossRecommendedItemLevel(lvl) {
    let out = 0;
    for (const [l, ilvl] of WORLD_BOSS_REC_ILVL) if (lvl >= l) out = ilvl;
    return out;
  }

  const rules = Object.freeze({
    recommendedItemLevel,
    worldBossRecommendedItemLevel,
    SPEC_ATK_TUNING,
    specAtkTuning,
    DUNGEON_TIER_TUNING,
    dungeonTierTuning,
    NEW_PLAYER_PROTECTION_MAX_LEVEL,
    wildMonsterHpMultiplier,
    worldPackSize,
    worldMonsterLevel,
    worldMonsterDamageMultiplier,
  });

  root.GameBalanceRules = rules;
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
})(typeof window !== 'undefined' ? window : globalThis);
