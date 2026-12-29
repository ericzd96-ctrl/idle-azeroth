/* =========================================================
   currency.js — 货币规则
   ---------------------------------------------------------
   全游戏只有四种货币:
     金币 gold     养成与建设
     钻石 gem      抽随从、跳过冷却、扩容
     精华 essence  附魔/重铸、随从升星与觉醒
     荣誉 honor    唯一的挑战代币:竞技场、无尽塔、世界首领、时光漫游、远征
   不要再为单个玩法新增代币;新玩法的产出与消耗用以上四种。
   ========================================================= */
const CD_SKIP_GEM = 5;          // 冷却中立即再战 / 进入大秘境
const COMPANION_DRAW_GEM = 10;  // 抽一次随从
const GEM_EXCHANGE_AMOUNT = 5;  // 商店用金币兑换的钻石数

/* 已取消的货币 → 现有货币。仅用于读取旧存档 */
const LEGACY_CURRENCY = {
  tickets:     ['gem', 5],
  compTickets: ['gem', 10],
  towerCoin:   ['honor', 10],
  apexMarks:   ['honor', 100],
  shards:      ['honor', 100],
  seals:       ['honor', 800],
  badges:      ['honor', 200],
  waystoneFragments: ['essence', 5],
};
const SHARD_ESSENCE = 10;       // 1 随从碎片 = 10 精华

function convertLegacyReward(reward) {
  if (!reward || typeof reward !== 'object') return reward;
  for (const [key, [to, rate]] of Object.entries(LEGACY_CURRENCY)) {
    if (typeof reward[key] !== 'number') continue;
    reward[to] = (reward[to] || 0) + reward[key] * rate;
    if (key === 'badges') reward.points = reward.badges;
    delete reward[key];
  }
  return reward;
}

/* 把存档里已取消的货币折算进账号;折算后字段即删除,重复调用无副作用 */
function migrateLegacyCurrencies(acc, chars) {
  if (!acc) return;
  const take = (obj, key, to, rate) => {
    if (!obj || typeof obj[key] !== 'number') return;
    acc[to] = (acc[to] || 0) + Math.floor(obj[key] * rate);
    delete obj[key];
  };
  for (const key of ['tickets', 'compTickets', 'towerCoin']) take(acc, key, ...LEGACY_CURRENCY[key]);
  for (const key of ['companionShards', 'compUniversalShards']) {
    if (!acc[key]) continue;
    const n = Object.values(acc[key]).reduce((sum, v) => sum + (Number(v) || 0), 0);
    acc.essence = (acc.essence || 0) + n * SHARD_ESSENCE;
    delete acc[key];
  }
  take(acc.timewalking, 'badges', ...LEGACY_CURRENCY.badges);
  take(acc.kareshExpedition, 'seals', ...LEGACY_CURRENCY.seals);
  for (const sys of [acc.timewalking, acc.kareshExpedition]) (sys?.missions || []).forEach(m => convertLegacyReward(m.reward));
  for (const c of chars || []) {
    take(c.worldBoss, 'shards', ...LEGACY_CURRENCY.shards);
    take(c.worldBoss, 'apexMarks', ...LEGACY_CURRENCY.apexMarks);
    take(c.arena, 'seals', 'honor', 100);
    if (c.arena) delete c.arena.arsenal;
    for (const key of ['tickets', 'compTickets', 'towerCoin', 'companionShards', 'compUniversalShards', 'daily']) delete c[key];
  }
}
