const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const { FEATURES, NAV_GROUPS, navGroupOf } = require('./features.js');

/* 导航: 每个页签必须恰好属于一个入口,或已被开关关闭 */
const html = fs.readFileSync('index.html', 'utf8');
const tabs = [...html.matchAll(/class="tab[^"]*" data-tab="(\w+)"/g)].map(m => m[1]);
assert.ok(tabs.length > 15);
for (const tab of tabs) {
  const owners = NAV_GROUPS.filter(g => g.tabs.includes(tab)).length;
  assert.strictEqual(owners, FEATURES[tab] === false ? 0 : 1, `页签 ${tab} 归属数量不对`);
}
for (const group of NAV_GROUPS) {
  assert.ok(html.includes(`data-nav-group="${group.key}"`), `缺少入口 ${group.key}`);
  for (const tab of group.tabs) assert.ok(tabs.includes(tab), `入口 ${group.key} 指向不存在的页签 ${tab}`);
}
assert.strictEqual(navGroupOf('inv').key, 'hero');

/* 存档: 用内存 localStorage 跑真实的 state.js */
function boot(store, failKey) {
  const ctx = {
    console: { error() {}, log() {}, warn() {} }, setInterval() {},
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { if (k === failKey) throw new Error('quota'); store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
  };
  vm.createContext(ctx);
  for (const f of ['data.js', 'state.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  vm.runInContext('state = loadState();', ctx);
  return code => vm.runInContext(code, ctx);
}
const KEY = 'idle_azeroth_save_v5';
const store = {};
let run = boot(store);
assert.strictEqual(run('saveLoadNotice'), '');
run("createNewCharacter('测试','alliance','human','warrior'); state.hero.lvl = 12; state.gold = 345; saveState();");
assert.strictEqual(JSON.parse(store[KEY]).version, 5);

run = boot(store);                                   // 正常读档,并生成备份
assert.strictEqual(run('state.hero.lvl'), 12);
assert.strictEqual(run('state.gold'), 345);
assert.ok(store[KEY + '_backup']);

const broken = store[KEY].slice(0, -20);             // 主档损坏: 留底并从备份恢复
store[KEY] = broken;
run = boot(store);
assert.strictEqual(run('state.hero.lvl'), 12);
assert.strictEqual(store[KEY + '_broken'], broken);
assert.match(run('saveLoadNotice'), /已恢复/);

const lone = { [KEY]: broken };                      // 没有备份: 原档仍有留底
run = boot(lone);
run('saveState()');
assert.strictEqual(lone[KEY + '_broken'], broken);
assert.match(run('saveLoadNotice'), /没有可用备份/);

const full = { [KEY]: broken };                      // 留底写不进去: 停止保存,原档不动
run = boot(full, KEY + '_broken');
run('saveState()');
assert.strictEqual(full[KEY], broken);

assert.throws(() => run('parseSave(JSON.stringify({characters:[]}))'), /不兼容/);
console.log('Feature, navigation and save checks passed.');
