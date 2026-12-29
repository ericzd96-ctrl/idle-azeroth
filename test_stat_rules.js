const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const { dungeonTierTuning } = require('./balance_rules.js');

/* 战力只能来自 装备/天赋/随从/巅峰;其余系统的定义里只允许出现资源键 */
const el = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : el(), apply: () => el(), set: () => true });
const ctx = { console: { log() {}, warn() {}, error() {} }, setInterval() {}, setTimeout() {}, requestAnimationFrame() {},
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: el(), addEventListener() {}, performance: { now: () => 0 } };
ctx.window = ctx; vm.createContext(ctx);
const html = fs.readFileSync('index.html', 'utf8');
for (const [, f] of html.matchAll(/<script src="([\w]+\.js)/g)) {
  if (f === 'render.js' || f === 'main.js') continue;
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}
const run = code => JSON.parse(vm.runInContext(`JSON.stringify(${code})`, ctx));
const allowed = new Set(run('RESOURCE_KEYS'));
const check = (label, mods) => { for (const m of mods) for (const k of Object.keys(m || {})) assert.ok(allowed.has(k), `${label} 仍提供战力属性 ${k}`); };
check('成就', run('ACHIEVEMENTS.map(a=>a.reward.stat||null)'));
check('编年史', run('CHRONICLE_CHAPTERS.map(c=>c.reward&&c.reward.stat||null)'));
check('职业委托', run('CLASS_ORDER_MISSION_TEMPLATES.map(m=>m.reward.stat||null)'));
check('坐骑', run('MOUNTS.map(m=>m.mod).concat(MOUNT_MILESTONES.map(m=>m.mod))'));
check('竞技场', run('ARENA_TIERS.map(t=>t.mod).concat(ARENA_VENDOR.map(i=>({[i.stat]:1})))'));
check('公会', run('GUILD_TECHS.concat(GUILD_MEMBERS).map(t=>t.mod)'));
check('营地', run('STRONGHOLD_BUILDINGS.map(b=>b.mod)'));
check('觉醒', run('ASCEND_MILESTONES.map(m=>m.mod)'));
check('专业', run('LIFE_RECIPES.map(r=>r.buffMod||null)'));
check('赛季', run('SEASON_TIERS.map(t=>t.stat)'));
check('时光漫游', run('TIMEWALKING_RESEARCH.map(t=>t.gain)'));
assert.deepStrictEqual(run('POWER_SOURCES.map(s=>s.name)'), ['神器', '巅峰', '被动', '随从']);

/* 药剂与盛宴: 说明文字里的数字必须与实际加成一致 */
for (const r of run('LIFE_RECIPES.filter(r=>r.buffMod).map(r=>[r.name,r.desc,Object.values(r.buffMod)])'))
  for (const v of r[2]) assert.ok(r[1].includes(`+${v}%`), `${r[0]} 的说明缺少 +${v}%`);
for (const m of run('ASCEND_MILESTONES')) for (const v of Object.values(m.mod)) assert.ok(m.desc.includes(`+${v}%`), `觉醒 ${m.lvl} 说明不符`);

assert.deepStrictEqual(dungeonTierTuning(0), { hp: 1, atk: 1 });
/* 副本: 每个变体都能从基础副本的卡片选到 */
const orphan = run("DUNGEONS.filter(d=>!DUNGEONS.some(b=>b.key===baseDungeonKey(d.key))).map(d=>d.key)");
assert.deepStrictEqual(orphan, []);
const suffixed = run("DUNGEONS.filter(d=>(d.epicRaid||d.heroic||d.epic5)&&baseDungeonKey(d.key)===d.key).map(d=>d.key)");
assert.deepStrictEqual(suffixed, []);

/* 营地: 建筑等级决定资源加成与远征倍率 */
vm.runInContext("account=defaultAccount();account.stronghold.buildings={treasury:5,barracks:5,workshop:2}", ctx);
assert.strictEqual(run('collectStrongholdMod().goldMult'), 40);
assert.strictEqual(run('expeditionMultiplier()'), 3);
assert.strictEqual(run("campBonus('gatherPct')"), 20);
assert.strictEqual(run('strongholdTotalUpgrades()'), 12);
/* 货币: 所有奖励只能使用四种货币 */
const CUR = ['gold', 'gem', 'honor', 'essence', 'points', 'rep', 'stat', 'title', 'xp', 'mount', 'gemBonusChance'];
const rewards = {
  成就: 'ACHIEVEMENTS.map(a=>a.reward)', 编年史: 'CHRONICLE_CHAPTERS.map(c=>c.reward)', 入侵: 'WORLD_INVASION_FRONTS.map(f=>f.reward)',
  任务: 'QUEST_DAILY_POOL.concat(QUEST_WEEKLY_POOL).map(q=>q.reward)', 竞技场: 'ARENA_TIERS.concat(ARENA_DAILY_REWARDS).map(t=>t.reward)',
  世界首领: 'WORLD_BOSSES.map(b=>b.rewards)', 龙岛: 'DRAGON_TREASURES.map(t=>t.reward)', 委托: 'CLASS_ORDER_MISSION_TEMPLATES.map(m=>m.reward)',
};
for (const [name, code] of Object.entries(rewards)) for (const r of run(code)) for (const k of Object.keys(r || {})) assert.ok(CUR.includes(k), `${name} 奖励使用了未知货币 ${k}`);
console.log('Stat source checks passed.');
