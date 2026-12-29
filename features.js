/* =========================================================
   features.js — 系统开关与导航分组
   ---------------------------------------------------------
   FEATURES: 设为 false 的系统会从导航、子页签和成就中移除,
             代码保留,改回 true 即可恢复。
   NAV_GROUPS: 6 个一级入口,每个入口下挂若干二级页签。
   ========================================================= */
const FEATURES = {
  astrology: false,    // 占星命盘
  market: false,       // 轮换黑市
  leaderboard: false,  // 天梯排行榜
  guild: false,        // 公会(已并入营地建设)
  roguelike: false,    // 幻象挑战(与无尽塔定位重复)
};

/* 已从 index.html 移除脚本、整体下线的模块(文件仍保留):
   worldsoul.js 世界之魂 / phase_diving.js 相位潜航 / karesh_ecology.js 生态演替 / waystones.js 界碑 */

const NAV_GROUPS = [
  { key:'adventure', name:'冒险', icon:'map',         tabs:['map','quests','events'] },
  { key:'hero',      name:'角色', icon:'hero',        tabs:['hero','inv','skill','talent','shop','progression'] },
  { key:'dungeon',   name:'副本', icon:'dungeon',     tabs:['dungeon','arena'] },
  { key:'companion', name:'伙伴', icon:'companion',   tabs:['companion'] },
  { key:'camp',      name:'营地', icon:'profession',  tabs:['stronghold','life'] },
  { key:'peak',      name:'巅峰', icon:'ascend',      tabs:['artifact','ascend','paragon'] },
];

/* 只依赖某个系统的成就分类: 系统关闭后无法完成,一并移除 */
const FEATURE_ACHIEVEMENT_CATS = { astrology:'占星', market:'贸易' };

function featureEnabled(key) { return FEATURES[key] !== false; }

function navGroupOf(tabKey) { return NAV_GROUPS.find(g => g.tabs.includes(tabKey)) || null; }

/* 启动时调用一次。各处跳转都会先查 .tab 是否存在,因此移除节点即可安全下线 */
function applyFeatureFlags() {
  for (const key of Object.keys(FEATURES)) {
    if (featureEnabled(key)) continue;
    document.querySelectorAll(`.tab[data-tab="${key}"], .sub-tab[data-dgsub="${key}"]`).forEach(el => el.remove());
    const cat = FEATURE_ACHIEVEMENT_CATS[key];
    if (cat && typeof ACHIEVEMENTS !== 'undefined') {
      for (let i = ACHIEVEMENTS.length - 1; i >= 0; i--) if (ACHIEVEMENTS[i].cat === cat) ACHIEVEMENTS.splice(i, 1);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FEATURES, NAV_GROUPS, featureEnabled, navGroupOf };
}
