/* =========================================================
   stat_rules.js — 战力来源规则
   ---------------------------------------------------------
   战力(攻击/生命/防御/暴击/精通…)只来自四处:
     装备(含词缀/宝石/附魔/套装/神器/遗物) · 天赋(含被动) · 随从 · 巅峰
   其他系统只提供经验、金币、掉率,在 collectResourceBonus() 里
   先相加、再乘一次,避免多个系统层层相乘。
   加新系统时: 战力来源登记到 POWER_SOURCES,资源来源登记到 RESOURCE_SOURCES。
   ========================================================= */
const RESOURCE_KEYS = ['xpMult', 'goldMult', 'dropMult'];

/* recomputeStats 按此顺序累加;装备与天赋在 combat.js 内单独处理 */
const POWER_SOURCES = [
  { name:'神器', collect:() => typeof collectArtifactMod === 'function' ? collectArtifactMod() : null },
  { name:'巅峰', collect:() => typeof collectParagonMod === 'function' ? collectParagonMod() : null },
  { name:'被动', collect:() => typeof collectPassiveMod === 'function' ? collectPassiveMod() : null },
  { name:'随从', collect:() => typeof collectCompanionMod === 'function' ? collectCompanionMod() : null },
];

const RESOURCE_SOURCES = [
  { name:'神器', collect:() => typeof collectArtifactMod === 'function' ? collectArtifactMod() : null },
  { name:'巅峰', collect:() => typeof collectParagonMod === 'function' ? collectParagonMod() : null },
  { name:'收藏与成就', collect:() => typeof collectProgressionBonus === 'function' ? collectProgressionBonus() : null },
  { name:'要塞', collect:() => typeof collectStrongholdMod === 'function' ? collectStrongholdMod() : null },
  { name:'觉醒', collect:() => typeof collectAscendMod === 'function' ? collectAscendMod() : null },
  { name:'专业', collect:() => typeof collectLifeMod === 'function' ? collectLifeMod() : null },
  { name:'坐骑', collect:() => typeof collectMountMod === 'function' ? collectMountMod() : null },
  { name:'竞技场', collect:() => typeof collectArenaMod === 'function' ? collectArenaMod() : null },
  { name:'公会', collect:() => typeof collectGuildMod === 'function' ? collectGuildMod() : null },
];

/* 返回 { xpMult, goldMult, dropMult, sources } —— 百分比合计与各来源明细 */
function collectResourceBonus() {
  const total = { xpMult:0, goldMult:0, dropMult:0, sources:{} };
  for (const src of RESOURCE_SOURCES) {
    const mod = src.collect() || {};
    const part = {};
    for (const k of RESOURCE_KEYS) {
      const v = Number(mod[k]) || 0;
      if (!v) continue;
      total[k] += v;
      part[k] = +v.toFixed(1);
    }
    if (Object.keys(part).length) total.sources[src.name] = part;
  }
  for (const k of RESOURCE_KEYS) total[k] = +total[k].toFixed(1);
  return total;
}

/* 成就类奖励条目很多,且这些资源键过去从未真正生效;按此比例收紧,避免合计失控 */
const PERMANENT_REWARD_SCALE = { xpMult:0.5, goldMult:0.4, dropMult:0.12 };

/* 去掉一份奖励里的战力键,只留缩放后的资源键;没有剩余则返回 null */
function resourceOnlyMod(mod) {
  const out = {};
  for (const k of RESOURCE_KEYS) if (mod && mod[k]) out[k] = Math.max(1, Math.round(mod[k] * PERMANENT_REWARD_SCALE[k]));
  return Object.keys(out).length ? out : null;
}

/* 出战坐骑按品质给资源加成(取代逐只配置的战力) */
const MOUNT_TIER_BONUS = {
  common:   { goldMult:1 },
  uncommon: { goldMult:2 },
  rare:     { goldMult:3, dropMult:1 },
  epic:     { goldMult:5, dropMult:3 },
  legend:   { goldMult:8, dropMult:5 },
};

/* 加载期改写奖励定义:界面与结算读同一份数据,显示即实际 */
(function applyStatRules() {
  const clean = reward => {
    if (!reward || !reward.stat) return;
    const kept = resourceOnlyMod(reward.stat);
    if (kept) reward.stat = kept; else delete reward.stat;
  };
  if (typeof ACHIEVEMENTS !== 'undefined') ACHIEVEMENTS.forEach(a => clean(a.reward));
  if (typeof CHRONICLE_CHAPTERS !== 'undefined') CHRONICLE_CHAPTERS.forEach(c => clean(c.reward));
  if (typeof CLASS_ORDER_MISSION_TEMPLATES !== 'undefined') CLASS_ORDER_MISSION_TEMPLATES.forEach(m => clean(m.reward));
  if (typeof MOUNTS !== 'undefined') MOUNTS.forEach(m => { m.mod = Object.assign({}, MOUNT_TIER_BONUS[m.tier] || MOUNT_TIER_BONUS.common); });
})();
