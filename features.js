/* =========================================================
   features.js — 导航分组
   6 个一级入口,每个入口下挂若干二级页签。新增页签必须归入其中一个。
   ========================================================= */
const NAV_GROUPS = [
  { key:'adventure', name:'冒险', icon:'map',         tabs:['map','quests','events'] },
  { key:'hero',      name:'角色', icon:'hero',        tabs:['hero','inv','skill','talent','shop','progression'] },
  { key:'dungeon',   name:'副本', icon:'dungeon',     tabs:['dungeon','arena'] },
  { key:'companion', name:'伙伴', icon:'companion',   tabs:['companion'] },
  { key:'camp',      name:'营地', icon:'profession',  tabs:['stronghold','life'] },
  { key:'peak',      name:'巅峰', icon:'ascend',      tabs:['artifact','ascend','paragon'] },
];

function navGroupOf(tabKey) { return NAV_GROUPS.find(g => g.tabs.includes(tabKey)) || null; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NAV_GROUPS, navGroupOf };
}
