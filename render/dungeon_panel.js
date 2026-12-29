/* render/dungeon_panel.js — 副本列表、难度、悬赏、契约与详情 */

let dgFilter = 'all'; // 'all' | '5man' | 'raid'

/* 同一副本的各难度: 基础版 + 英雄/史诗变体(key 后缀见 data.js baseDungeonKey) */
const DUNGEON_DIFFICULTIES = [
  { suffix:'',        name:'普通' },
  { suffix:'_heroic', name:'英雄' },
  { suffix:'_epic5',  name:'史诗' },
  { suffix:'_epic',   name:'史诗' },
];
const _dungeonPick = {};   // { 基础key: 玩家手动选的难度key }
let _dungeonByKey = null;
function dungeonVariants(baseKey) {
  if (!_dungeonByKey || _dungeonByKey.size !== DUNGEONS.length) _dungeonByKey = new Map(DUNGEONS.map(d => [d.key, d]));
  return DUNGEON_DIFFICULTIES.map(x => ({ name:x.name, dg:_dungeonByKey.get(baseKey + x.suffix) })).filter(x => x.dg);
}
/* 默认难度: 能进入且装等达到推荐值的最高档 */
function dungeonDefaultVariant(baseKey) {
  const list = dungeonVariants(baseKey);
  const ilvl = averageEquippedItemLevel();
  for (let i = list.length - 1; i > 0; i--) {
    if (dungeonAccessInfo(list[i].dg).ok && ilvl >= dungeonRecommendedItemLevel(list[i].dg)) return list[i].dg;
  }
  return list[0].dg;
}
function setDungeonDifficulty(key) {
  _dungeonPick[baseDungeonKey(key)] = key;
  renderDungeon();
}
function dungeonDifficultyHtml(dg) {
  const list = dungeonVariants(baseDungeonKey(dg.key));
  if (list.length < 2) return '';
  return `<div class="dungeon-diffs" role="group" aria-label="难度">${list.map(v => {
    const access = dungeonAccessInfo(v.dg);
    const cd = (state.dungeonCd[v.dg.key] || 0) > Date.now();
    const bounty = typeof dungeonBountyTargetFor === 'function' ? dungeonBountyTargetFor(v.dg.key) : null;
    const mark = !access.ok ? ' 🔒' : (cd ? ' ⏳' : (bounty && !bounty.claimed ? ' 🎯' : ''));
    return `<button type="button" class="${v.dg === dg ? 'active' : ''}" data-action="dgdiff" data-key="${v.dg.key}" aria-pressed="${v.dg === dg}" title="${access.ok ? v.name : (access.reason || access.short || '进度不足').replace(/"/g, '')}">${v.name}${mark}</button>`;
  }).join('')}</div>`;
}
let dungeonSheetTab = 'list';
const DUNGEON_SHEET_TABS = [
  { key:'list', label:'列表', icon:'🏰' },
  { key:'bounty', label:'悬赏', icon:'🎯' },
  { key:'contract', label:'契约', icon:'📜' },
  { key:'delve', label:'地下堡', icon:'🗝️' },
  { key:'mastery', label:'精通', icon:'🏅' },
];
function dungeonSheetTabsHtml(){
  const bounty = (typeof ensureDungeonBounties === 'function') ? ensureDungeonBounties(false) : null;
  const bountyReady = bounty?.targets?.filter(t => bounty.claimed?.[t.id]).length || '';
  const contract = (typeof dungeonContractLevel === 'function' && dungeonContractLevel() > 0) ? dungeonContractLevel() : '';
  const badge = { bounty:bountyReady, contract, list:'', delve:'', mastery:'' };
  return `<div class="dungeon-sheet-tabs">${DUNGEON_SHEET_TABS.map(tab => `<button class="dungeon-sheet-tab ${dungeonSheetTab === tab.key ? 'active' : ''}" data-action="dungeonsheet" data-value="${tab.key}">${tab.icon} ${tab.label}${badge[tab.key] !== '' ? `<span>${badge[tab.key]}</span>` : ''}</button>`).join('')}</div>`;
}
function dungeonSetSheetTab(key){
  if (!DUNGEON_SHEET_TABS.some(tab => tab.key === key)) key = 'list';
  dungeonSheetTab = key;
  renderDungeon();
}
function renderDungeonSheetTabs(){
  const el = $('dungeon-sheet-tabs');
  if (el) el.innerHTML = dungeonSheetTabsHtml();
  for (const tab of DUNGEON_SHEET_TABS) {
    const panel = $(`dungeon-sheet-${tab.key}`);
    if (panel) panel.style.display = dungeonSheetTab === tab.key ? '' : 'none';
  }
}
function dungeonBountyTipHtml(target, options) {
  if (!target) return '';
  const cfg = options || {};
  const reward = (typeof dungeonBountyRewardText === 'function') ? dungeonBountyRewardText(target) : '';
  const meta = cfg.meta || reward || (target.tier ? `T${target.tier}` : '');
  return inlineTipSpanHtml({
    name: target.themeName || target.name || '副本悬赏',
    icon: target.icon || '🎯',
    desc: target.desc || '今日指定副本的额外目标。通关后会追加货币、精华与保底品质装备奖励。',
    meta,
  }, {
    fallbackIcon: 'achievement_bg_kill_flag_carrier',
    color: '#f6c453',
    metaVisible: cfg.metaVisible !== false,
  });
}
function dungeonBountyRewardTipHtml(target, rewardText, options) {
  const cfg = options || {};
  return inlineTipSpanHtml({
    name: cfg.name || '悬赏奖励',
    icon: cfg.icon || '🎁',
    desc: '完成今日目标副本后追加发放。蓝装+代表至少稀有装备;紫装+代表至少史诗装备,高阶副本仍有机会向上掉落。',
    meta: rewardText || ((typeof dungeonBountyRewardText === 'function') ? dungeonBountyRewardText(target) : ''),
  }, {
    fallbackIcon: 'inv_misc_bag_08',
    color: '#93c5fd',
    metaVisible: true,
  });
}
const DUNGEON_ATLAS_OVERRIDES = {
  ragefire:{ era:'Classic', location:'奥格瑞玛 · 裂影峡谷', route:'熔岩洞穴', theme:'火焰 / 恶魔', source:'怒焰裂谷原始副本线' },
  deadmines:{ era:'Classic', location:'西部荒野 · 月溪镇', route:'矿道到战船', theme:'迪菲亚 / 工程', source:'死亡矿井副本线' },
  wailing:{ era:'Classic', location:'贫瘠之地 · 哀嚎裂口', route:'梦魇洞窟', theme:'毒蛇 / 梦魇', source:'哀嚎洞穴副本线' },
  bfd:{ era:'Classic', location:'灰谷 · 佐拉姆海岸', route:'水下神殿', theme:'娜迦 / 古神低语', source:'黑暗深渊副本线' },
  shadowfang:{ era:'Classic', location:'银松森林 · 影牙城堡', route:'城堡回廊', theme:'狼人 / 亡灵', source:'影牙城堡副本线' },
  gnomeregan:{ era:'Classic', location:'丹莫罗 · 诺莫瑞根', route:'机械城深层', theme:'机械 / 辐射', source:'诺莫瑞根副本线' },
  razorfen:{ era:'Classic', location:'南贫瘠之地 · 剃刀沼泽', route:'荆棘巢穴', theme:'野猪人 / 荆棘', source:'剃刀沼泽副本线' },
  scarlet:{ era:'Classic', location:'提瑞斯法林地 · 血色修道院', route:'修道院四翼', theme:'圣光狂热', source:'血色修道院副本线' },
  razorfend:{ era:'Classic', location:'南贫瘠之地 · 剃刀高地', route:'亡灵荆棘高地', theme:'野猪人 / 天灾', source:'剃刀高地副本线' },
  uldaman:{ era:'Classic', location:'荒芜之地 · 奥达曼', route:'泰坦遗迹', theme:'土灵 / 泰坦', source:'奥达曼副本线' },
  maraudon:{ era:'Classic', location:'凄凉之地 · 玛拉顿', route:'双翼洞穴', theme:'自然 / 元素', source:'玛拉顿副本线' },
  zulfarrak:{ era:'Classic', location:'塔纳利斯 · 祖尔法拉克', route:'沙漠神庙', theme:'巨魔 / 沙怒', source:'祖尔法拉克副本线' },
  sunktemple:{ era:'Classic', location:'悲伤沼泽 · 阿塔哈卡神庙', route:'沉没神庙环层', theme:'巨魔 / 绿龙梦魇', source:'沉没的神庙副本线' },
  scholomance:{ era:'Classic', location:'西瘟疫之地 · 通灵学院', route:'亡灵学院', theme:'亡灵 / 诅咒', source:'通灵学院副本线' },
  brd:{ era:'Classic', location:'黑石山 · 黑铁城', route:'巨型迷宫', theme:'黑铁 / 熔火', source:'黑石深渊副本地图' },
  stratholme:{ era:'Classic', location:'东瘟疫之地 · 斯坦索姆', route:'亡城巷战', theme:'天灾 / 恐惧魔王', source:'斯坦索姆副本线' },
  mc:{ era:'Classic', location:'黑石山 · 熔火之心', route:'熔岩洞窟团本', theme:'火元素 / 熔核', source:'熔火之心团队副本' },
  diremaul:{ era:'Classic', location:'菲拉斯 · 厄运之槌', route:'三翼古城', theme:'食人魔 / 上层精灵 / 恶魔', source:'厄运之槌副本线' },
  lbrs:{ era:'Classic', location:'黑石山 · 黑石塔下层', route:'兽人与蛛巢下层', theme:'黑石兽人 / 龙人', source:'黑石塔下层副本线' },
  aq40:{ era:'Classic', location:'希利苏斯 · 安其拉神殿', route:'虫巢神殿团本', theme:'其拉虫群 / 古神', source:'安其拉神殿团队副本' },
  ubrs:{ era:'Classic', location:'黑石山 · 黑石塔上层', route:'将军议事厅', theme:'黑石氏族 / 黑龙军团', source:'黑石塔上层副本线' },
  bwl:{ era:'Classic', location:'黑石山 · 黑翼之巢', route:'龙人实验巢', theme:'黑龙军团 / 彩色龙', source:'黑翼之巢团队副本' },
  naxx:{ era:'Classic', location:'东瘟疫之地上空 · 纳克萨玛斯', route:'四区浮空城', theme:'天灾 / 通灵', source:'纳克萨玛斯团队副本' },
  karazhan:{ era:'The Burning Crusade', location:'逆风小径 · 麦迪文高塔', route:'高塔舞台', theme:'奥术 / 魅影', source:'卡拉赞团队副本' },
  manatombs:{ era:'The Burning Crusade', location:'泰罗卡森林 · 奥金顿', route:'虚灵陵墓', theme:'虚灵 / 法力虹吸', source:'法力陵墓副本线' },
  shattered:{ era:'The Burning Crusade', location:'地狱火半岛 · 地狱火堡垒', route:'兽人军营长廊', theme:'邪兽人 / 军团', source:'破碎大厅副本线' },
  steamvault:{ era:'The Burning Crusade', location:'赞加沼泽 · 盘牙水库', route:'蒸汽泵站', theme:'娜迦 / 水元素', source:'蒸汽地窟副本线' },
  arcatraz:{ era:'The Burning Crusade', location:'虚空风暴 · 风暴要塞', route:'纳鲁监狱', theme:'恶魔 / 虚空囚犯', source:'禁魔监狱副本线' },
  magister:{ era:'The Burning Crusade', location:'奎尔丹纳斯岛 · 魔导师平台', route:'日怒平台', theme:'血精灵 / 太阳井余烬', source:'魔导师平台副本线' },
  ssc:{ era:'The Burning Crusade', location:'赞加沼泽 · 盘牙水库', route:'水下王庭', theme:'娜迦 / 潮汐', source:'毒蛇神殿团队副本' },
  tk:{ era:'The Burning Crusade', location:'虚空风暴 · 风暴要塞', route:'浮空船坞', theme:'血精灵 / 奥术', source:'风暴要塞团队副本' },
  hyjal:{ era:'The Burning Crusade', location:'时光之穴 · 海加尔山', route:'世界之树防线', theme:'燃烧军团 / 时间战役', source:'海加尔山之战团队副本' },
  bt:{ era:'The Burning Crusade', location:'影月谷 · 黑暗神殿', route:'神殿阶层', theme:'伊利达雷 / 恶魔', source:'黑暗神殿团队副本' },
  sunwell:{ era:'The Burning Crusade', location:'奎尔丹纳斯岛 · 太阳之井高地', route:'高地平台团本', theme:'燃烧军团 / 太阳井', source:'太阳之井高地团队副本' },
  nexus:{ era:'Wrath of the Lich King', location:'北风苔原 · 考达拉', route:'奥术螺旋', theme:'蓝龙军团 / 魔网', source:'魔枢副本线' },
  gundrak:{ era:'Wrath of the Lich King', location:'祖达克 · 古达克', route:'巨魔神庙', theme:'达卡莱巨魔 / 血神', source:'古达克副本线' },
  culling:{ era:'Wrath of the Lich King', location:'时光之穴 · 斯坦索姆', route:'限时肃清', theme:'青铜龙 / 亡灵', source:'净化斯坦索姆副本线' },
  pit:{ era:'Wrath of the Lich King', location:'冰冠冰川 · 冰封大厅', route:'萨隆矿坑追击', theme:'天灾 / 萨隆邪铁', source:'萨隆矿坑副本线' },
  oculus:{ era:'Wrath of the Lich King', location:'北风苔原 · 考达拉', route:'龙骑浮空环', theme:'蓝龙军团 / 魔网飞行', source:'魔环副本线' },
  hor:{ era:'Wrath of the Lich King', location:'冰冠冰川 · 冰封大厅', route:'追逃走廊', theme:'霜之哀伤 / 天灾', source:'映像大厅副本线' },
  hol:{ era:'Wrath of the Lich King', location:'风暴峭壁 · 奥杜尔', route:'泰坦闪电大厅', theme:'泰坦造物 / 闪电', source:'闪电大厅副本线' },
  toc:{ era:'Wrath of the Lich King', location:'冰冠冰川 · 银色比武场', route:'竞技试炼场', theme:'银色北伐军 / 亡灵突袭', source:'冠军的试炼副本线' },
  forge:{ era:'Wrath of the Lich King', location:'冰冠冰川 · 冰封大厅', route:'灵魂熔炉前线', theme:'天灾 / 灵魂熔炉', source:'灵魂洪炉副本线' },
  ruby:{ era:'Wrath of the Lich King', location:'龙骨荒野 · 龙眠神殿下层', route:'红玉圣殿团本', theme:'红龙军团 / 暮光龙', source:'红玉圣殿团队副本' },
  icc:{ era:'Wrath of the Lich King', location:'冰冠冰川 · 冰冠堡垒', route:'多翼团本', theme:'天灾 / 冰霜', source:'冰冠堡垒团队副本' },
  vortex:{ era:'Cataclysm', location:'奥丹姆 · 天墙入口', route:'浮空风暴长廊', theme:'气元素 / 风暴', source:'旋云之巅副本线' },
  firelands:{ era:'Cataclysm', location:'海加尔山 · 火焰之地传送门', route:'火源团本', theme:'火元素 / 熔岩', source:'火焰之地团队副本' },
  dragonsoul:{ era:'Cataclysm', location:'塔纳利斯 · 时光之穴', route:'龙眠神殿到大漩涡', theme:'死亡之翼 / 暮光龙', source:'巨龙之魂团队副本' },
  stormstout:{ era:'Mists of Pandaria', location:'四风谷 · 风暴烈酒酿造厂', route:'酒窖乱斗', theme:'酒灵 / 煞气', source:'风暴烈酒酿造厂副本线' },
  shadopan:{ era:'Mists of Pandaria', location:'昆莱山 · 影踪禅院', route:'山巅禅院推进', theme:'影踪派 / 煞', source:'影踪禅院副本线' },
  throne:{ era:'Mists of Pandaria', location:'雷神岛 · 雷霆王座', route:'王座团本', theme:'魔古 / 赞达拉 / 雷电', source:'雷霆王座团队副本' },
  soo:{ era:'Mists of Pandaria', location:'锦绣谷与杜隆塔尔 · 奥格瑞玛', route:'攻城多区团本', theme:'库卡隆 / 煞能', source:'围攻奥格瑞玛团队副本' },
  irondocks:{ era:'Warlords of Draenor', location:'戈尔隆德 · 钢铁码头', route:'船坞军械线', theme:'钢铁部落 / 兽栏', source:'钢铁码头副本线' },
  grimrail:{ era:'Warlords of Draenor', location:'戈尔隆德 · 铁路深谷', route:'高速军列', theme:'钢铁部落 / 火炮', source:'铁路深谷副本线' },
  everbloom:{ era:'Warlords of Draenor', location:'戈尔隆德 · 永茂林地', route:'植物温室裂口', theme:'波塔尼 / 自然失控', source:'永茂林地副本线' },
  hfc:{ era:'Warlords of Draenor', location:'塔纳安丛林 · 地狱火堡垒', route:'军团堡垒团本', theme:'钢铁部落 / 燃烧军团', source:'地狱火堡垒团队副本' },
  valor:{ era:'Legion', location:'风暴峡湾 · 英灵殿', route:'英灵试炼厅', theme:'泰坦守护者 / 瓦尔基拉', source:'英灵殿副本线' },
  darkheart:{ era:'Legion', location:'瓦尔莎拉 · 黑心林地', route:'梦魇森林', theme:'翡翠梦魇 / 腐化自然', source:'黑心林地副本线' },
  court:{ era:'Legion', location:'苏拉玛 · 群星庭院', route:'贵族区潜入', theme:'夜之子 / 军团内应', source:'群星庭院副本线' },
  tomb:{ era:'Legion', location:'破碎海滩 · 萨格拉斯之墓', route:'陵墓团本', theme:'军团 / 泰坦遗迹', source:'萨格拉斯之墓团队副本' },
  antorus:{ era:'Legion', location:'阿古斯 · 安托兰废土', route:'燃烧王座团本', theme:'燃烧军团 / 泰坦', source:'安托鲁斯团队副本' },
  nightmare:{ era:'Legion', location:'瓦尔莎拉 · 翡翠梦魇', route:'腐化梦境团本', theme:'梦魇 / 腐林', source:'翡翠梦魇团队副本' },
  nighthold:{ era:'Legion', location:'苏拉玛 · 暗夜要塞', route:'夜井王宫团本', theme:'夜之子 / 奥术 / 军团', source:'暗夜要塞团队副本' },
  freehold:{ era:'Battle for Azeroth', location:'提拉加德海峡 · 自由镇', route:'海盗港乱斗', theme:'铁潮海盗 / 酒馆斗殴', source:'自由镇副本线' },
  mechagon:{ era:'Battle for Azeroth', location:'麦卡贡岛 · 麦卡贡行动', route:'机械城大型副本', theme:'机械侏儒 / 发明工坊', source:'麦卡贡行动副本线' },
  boralus:{ era:'Battle for Azeroth', location:'提拉加德海峡 · 伯拉勒斯', route:'港口巷战', theme:'艾什凡水兵 / 火炮', source:'围攻伯拉勒斯副本线' },
  ataldazar:{ era:'Battle for Azeroth', location:'祖达萨 · 阿塔达萨', route:'黄金金字塔', theme:'赞达拉 / 诸王陵墓', source:'阿塔达萨副本线' },
  uldir:{ era:'Battle for Azeroth', location:'纳兹米尔 · 奥迪尔', route:'泰坦隔离设施团本', theme:'戈霍恩 / 腐血实验', source:'奥迪尔团队副本' },
  waycrest:{ era:'Battle for Azeroth', location:'德鲁斯瓦 · 维克雷斯庄园', route:'诅咒庄园', theme:'德鲁斯特 / 女巫', source:'维克雷斯庄园副本线' },
  kingsrest:{ era:'Battle for Azeroth', location:'祖达萨 · 国王之眠', route:'赞达拉王陵', theme:'历代先王 / 黄金守卫', source:'国王之眠副本线' },
  eternalpalace:{ era:'Battle for Azeroth', location:'纳沙塔尔 · 永恒王宫', route:'深海王宫团本', theme:'娜迦 / 恩佐斯', source:'阿萨拉的永恒王宫团队副本' },
  nyalotha:{ era:'Battle for Azeroth', location:'奥丹姆或锦绣谷 · 黑暗帝国幻境', route:'古神梦境团本', theme:'恩佐斯 / 黑暗帝国', source:'尼奥罗萨团队副本' },
  necrotic:{ era:'Shadowlands', location:'晋升堡垒 · 通灵战潮', route:'浮空死灵兵工厂', theme:'玛卓克萨斯 / 通灵构造体', source:'通灵战潮副本线' },
  nathria:{ era:'Shadowlands', location:'雷文德斯 · 纳斯利亚堡', route:'哥特城堡团本', theme:'温西尔 / 噬渊灵魂', source:'纳斯利亚堡团队副本' },
};
function dungeonEraGuess(dg) {
  if (dg.raidExpansion) return dg.raidExpansion;
  const lvl = dg.reqLvl || 1;
  if (lvl >= 96) return 'Midnight / K\'aresh';
  if (lvl >= 88) return 'The War Within';
  if (lvl >= 80) return 'Dragonflight+';
  if (lvl >= 76) return 'Wrath / Cataclysm';
  if (lvl >= 70) return 'Burning Crusade+';
  return 'Classic';
}
function dungeonAtlasInfo(dg) {
  if (!dg) return null;
  const baseKey = (typeof baseDungeonKey === 'function') ? baseDungeonKey(dg.key) : dg.key;
  const override = DUNGEON_ATLAS_OVERRIDES[baseKey] || {};
  const bosses = dg.bosses || [];
  const finalBoss = bosses[bosses.length - 1]?.name || '最终首领';
  const mode = dg.delve ? '地下堡' : (dg.type === 'raid' ? '团队副本' : '5人地下城');
  return {
    era: override.era || dungeonEraGuess(dg),
    location: override.location || (dg.raidExpansion ? `${dg.raidExpansion} 战役` : '艾泽拉斯副本入口'),
    route: override.route || (dg.delve ? '短线高压' : (dg.type === 'raid' ? '多首领推进' : '线性清剿')),
    theme: override.theme || (dg.type === 'raid' ? '团队首领战' : '小队战斗路线'),
    source: override.source || '副本手册记录',
    mode,
    finalBoss,
  };
}
function dungeonAtlasTipHtml(label, value, icon, desc, fallbackIcon, color) {
  return inlineTipSpanHtml({
    name: label,
    icon,
    desc,
    meta: value,
  }, {
    fallbackIcon,
    color,
    metaVisible: true,
    className: 'dungeon-atlas-tip dungeon-inline-tip',
  });
}
function dungeonPowerText(dg) {
  if (!dg) return '';
  const power = (typeof dg.powerLvl === 'number' && dg.powerLvl > 0) ? dg.powerLvl : (dg.reqLvl || 1);
  return `战斗强度 ${Math.round(power)}`;
}
function dungeonEstimatedDropPower(dg) {
  if (!dg) return 1;
  const power = (typeof dg.powerLvl === 'number' && dg.powerLvl > 0) ? dg.powerLvl : (dg.reqLvl || 1);
  const spawnLvl = Math.max(1, Math.floor(power * 1.05));
  return Math.max(1, spawnLvl + 2);
}
function dungeonEstimatedItemLevel(dg, rarityKey) {
  if (!dg || typeof computeItemLevel !== 'function') return 0;
  const gearTier = (typeof gearTierForDungeon === 'function') ? gearTierForDungeon(dg.key) : (dg.epic5 ? 4 : (dg.heroic ? 1 : 0));
  return computeItemLevel({
    rarity: rarityKey || 'epic',
    gearTier,
    epicRaid: !!dg.epicRaid,
    _rollPower: dungeonEstimatedDropPower(dg),
  });
}
function dungeonLootIlvlText(dg) {
  if (!dg) return '';
  if (dg.type !== 'raid') {
    const minRarity = (dg.heroic || dg.epic5) ? 'epic' : 'rare';
    const min = dungeonEstimatedItemLevel(dg, minRarity);
    const max = dungeonEstimatedItemLevel(dg, 'legend');
    if (!min || !max) return '';
    return `${dg.epic5 ? '史诗5人' : (dg.heroic ? '英雄首领' : '首领')}掉落装等 ${min}-${max}`;
  }
  if (typeof raidDropIlvl !== 'function') return '';
  const baseKey = (typeof baseDungeonKey === 'function') ? baseDungeonKey(dg.key) : (dg.baseKey || dg.key);
  const bossCount = Math.max(1, (dg.bosses || []).length);
  const epicMode = !!dg.epicRaid;
  const minRarity = epicMode ? 'epic' : 'rare';
  const min = raidDropIlvl(baseKey, minRarity, epicMode, 0, bossCount);
  const max = raidDropIlvl(baseKey, 'legend', epicMode, Math.max(0, bossCount - 1), bossCount);
  return `掉落装等 ${min}-${max}`;
}
function dungeonProgressionPillsHtml(dg) {
  const power = dungeonPowerText(dg);
  const loot = dungeonLootIlvlText(dg);
  const recIlvl = (typeof dungeonRecommendedItemLevel === 'function') ? dungeonRecommendedItemLevel(dg) : 0;
  const reqIlvl = (typeof dungeonRequiredItemLevel === 'function') ? dungeonRequiredItemLevel(dg) : 0;
  const ilvlPill = reqIlvl > 0
    ? `<div class="pill" style="color:#f6c453">准入装等 ${reqIlvl}</div>`
    : (recIlvl > 0 ? `<div class="pill">推荐装等 ${recIlvl}</div>` : '');
  return `${power ? `<div class="pill">${power}</div>` : ''}${loot ? `<div class="pill">${loot}</div>` : ''}${ilvlPill}`;
}
function dungeonRaidProgressionHtml(dg, compact) {
  if (!dg || dg.type !== 'raid' || typeof raidProgression !== 'function') return '';
  const baseKey = (typeof baseDungeonKey === 'function') ? baseDungeonKey(dg.key) : (dg.baseKey || dg.key);
  const prog = raidProgression(baseKey);
  const trackTip = inlineTipSpanHtml({
    name:'团本阶梯',
    icon:'📈',
    desc:'团本按资料片与推出顺序形成线性强度阶梯；即使入口等级相同，越靠后的团本怪物强度与掉落装等也会继续提升。',
    meta:`第${prog.order || '?'}阶 · ${prog.tier || 'T?'}`
  }, {
    fallbackIcon:'achievement_dungeon_ulduar_raildriver',
    color:'#f6c453',
    metaVisible:true,
    className:'dungeon-raid-tip dungeon-inline-tip'
  });
  const powerTip = inlineTipSpanHtml({
    name:'推荐战力',
    icon:'⚔️',
    desc:'用于实际怪物等级、首领压力和战斗缩放；史诗团本和后期资料片会明显高于入口等级。',
    meta:dungeonPowerText(dg)
  }, {
    fallbackIcon:'ability_warrior_savageblow',
    color:'#fca5a5',
    metaVisible:true,
    className:'dungeon-raid-tip dungeon-inline-tip'
  });
  const lootTip = inlineTipSpanHtml({
    name:'掉落阶梯',
    icon:'🎁',
    desc:'首领掉落会按团本顺序、首领位置和品质计算装等；尾王与传说品质会更高。',
    meta:dungeonLootIlvlText(dg) || '常规团本掉落'
  }, {
    fallbackIcon:'inv_misc_gem_topaz_02',
    color:'#fde68a',
    metaVisible:true,
    className:'dungeon-raid-tip dungeon-inline-tip'
  });
  const modeTip = inlineTipSpanHtml({
    name:dg.epicRaid ? '史诗重制' : '普通进度',
    icon:dg.epicRaid ? '🔥' : '📜',
    desc:dg.epicRaid ? '史诗团本会按基础团本等级和团本进度阶梯提升战斗强度，并使用史诗套装、散件和全首领低概率传说掉落。' : '普通团本保留资料片进度节奏，关底首领有低概率传说武器。',
    meta:prog.expansion || '团本'
  }, {
    fallbackIcon:dg.epicRaid ? 'spell_fire_selfdestruct' : 'inv_misc_book_11',
    color:dg.epicRaid ? '#fb7185' : '#c4b5fd',
    metaVisible:true,
    className:'dungeon-raid-tip dungeon-inline-tip'
  });
  if (compact) return `<div class="dungeon-raid-track compact">${trackTip}${powerTip}${lootTip}</div>`;
  return `<div class="dungeon-raid-track">
    <div class="dungeon-raid-track-head"><b>团本进度阶梯</b><span>${tipAttrText(prog.expansion || '')}</span></div>
    <div class="dungeon-raid-track-grid">${modeTip}${trackTip}${powerTip}${lootTip}</div>
  </div>`;
}
const DUNGEON_SHARED_ART_KEYS = new Set([
  'ulduar','sethekk','atonement','plaguefall','mists','theater',
  'azurevault','hallsinfusion','brackenhide','neltharus','nokhud',
  'ecodome_aldani','oasis_succession','tazavesh_streets','tazavesh_gambit',
  'overlook_zoshul','manaforge_omega'
]);
function dungeonArtInfo(dg) {
  if (!dg?.art) return null;
  const baseKey = (typeof baseDungeonKey === 'function') ? baseDungeonKey(dg.key) : dg.key;
  const backfill = (typeof DUNGEON_ART_BACKFILL !== 'undefined') ? DUNGEON_ART_BACKFILL[baseKey] : '';
  const art = String(dg.art || '');
  const isBackfilled = !!backfill && art === backfill;
  const generic = /timewalking-|warwithin-dungeon-banner|dungeon-banner/i.test(art);
  const shared = /ecodome-rhovan|tazavesh-banner|karesh-map|shadow-point|shandorah|primeus-repository|voidrazor-sanctum|aberrus-banner|amirdrassil-banner/i.test(art);
  if (DUNGEON_SHARED_ART_KEYS.has(baseKey)) {
    return { label:'区域图', cls:'shared', icon:'🌐', desc:'使用同区域、同战役或同副本群的共享图片，优先保证视觉主题贴近该副本。' };
  }
  if (isBackfilled && !generic) {
    return { label:'副本图', cls:'specific', icon:'🗺️', desc:'使用本地 WoW 风格副本/入口/区域图片。克隆难度会继承基础副本图片。' };
  }
  if (shared) {
    return { label:'区域图', cls:'shared', icon:'🌐', desc:'使用同区域或同战役的共享图片，优先保证视觉主题贴近该副本。' };
  }
  if (generic) {
    return { label:'横幅图', cls:'generic', icon:'📜', desc:'当前仍使用资料片或时空漫游横幅，后续可继续替换为更精确的原版副本图。' };
  }
  return { label:'副本图', cls:'specific', icon:'🗺️', desc:'副本列表与详情页使用这张图片作为地图视觉。' };
}
function dungeonArtBadgeHtml(dg) {
  const info = dungeonArtInfo(dg);
  if (!info) return '';
  const tip = inlineTipSpanHtml({
    name:info.label,
    icon:info.icon,
    desc:info.desc,
    meta:dg.art || '',
  }, {
    fallbackIcon:'inv_misc_map_01',
    color:info.cls === 'generic' ? '#c4b5fd' : (info.cls === 'shared' ? '#67e8f9' : '#f6c453'),
    metaVisible:false,
    className:'dungeon-art-tip dungeon-inline-tip',
  });
  return `<div class="dungeon-art-badge ${info.cls}">${tip}</div>`;
}
function dungeonTraitTagLabel(tag) {
  return ({
    fire:'火焰', dragon:'巨龙', forge:'铸造', void:'虚空', shadow:'暗影', precision:'精准',
    storm:'风暴', speed:'机动', air:'天空', fortress:'壁垒', holy:'圣光', tank:'坚守',
    nature:'自然', beast:'野兽', blood:'鲜血', undead:'亡灵', naga:'娜迦', arcane:'奥术',
    titan:'泰坦', mech:'机械', time:'时序', ritual:'仪式', dot:'持续', execute:'斩杀',
    heal:'治疗', water:'水域', caster:'施法', burst:'爆发', giant:'巨型', pirate:'海盗',
    noble:'王庭', raid:'团本', oldgod:'古神', elf:'精灵', agility:'敏捷', troll:'巨魔',
    spider:'蛛魔', poison:'毒性', ethereal:'虚灵', delve:'地下堡', mythic:'秘境',
    plague:'瘟疫', martial:'武备', orc:'兽人'
  })[tag] || tag;
}
function dungeonRoomRouteTagHtml(room) {
  const matched = (room?.matchedTags || []).map(dungeonTraitTagLabel);
  if (!room?.routeMatched || !matched.length) return '';
  return `<span class="dungeon-room-route-tag">路线匹配:${matched.join('/')}</span>`;
}
function dungeonTraitChanceText(preview) {
  const c = preview?.chance || {};
  const pct = v => typeof v === 'number' ? `${Math.round(v * 100)}%` : '?';
  return `蓝${pct(c.rare)} / 紫${pct(c.epic)} / 橙${pct(c.legend)}`;
}
function dungeonTraitPreviewHtml(dg) {
  if (!dg || typeof dungeonTraitPreviewForDungeon !== 'function') return '';
  const preview = dungeonTraitPreviewForDungeon(dg.key, 5);
  if (!preview?.traits?.length) return '';
  const tagChips = (preview.tags || []).slice(0, 8).map(tag => `<span class="dungeon-trait-tag">${dungeonTraitTagLabel(tag)}</span>`).join('');
  const chanceTip = inlineTipSpanHtml({
    name:preview.tierName || '副本印记',
    icon:'🎲',
    desc:'精良以上副本装备有概率获得副本印记。高难度来源概率更高;触发后会优先从本副本主题标签匹配的印记中抽取。',
    meta:dungeonTraitChanceText(preview),
  }, {
    fallbackIcon:'inv_misc_dice_02',
    color:'#f6c453',
    metaVisible:true,
  });
  const chips = preview.traits.map(t => inlineTipSpanHtml({
    name: t.name,
    icon: t.icon || '✦',
    desc: `${t.desc || '该副本更容易掉落的装备印记。'}${t.tags?.length ? ` 匹配标签: ${t.tags.map(dungeonTraitTagLabel).join('、')}` : ''}`,
    meta: preview.tierName || '倾向印记',
  }, {
    fallbackIcon:'inv_misc_gem_diamond_02',
    color:'#fde68a',
    metaVisible:true,
  })).join('');
  return `<div class="dungeon-mechanic-codex">
    <b>💎 掉落倾向</b>
    <div class="muted" style="font-size:11px;margin:3px 0 6px">${chanceTip} · 触发后优先抽取这些主题印记；少量掉落仍可能出现通用印记。</div>
    ${tagChips ? `<div class="dungeon-trait-tags">${tagChips}</div>` : ''}
    <div class="dungeon-mechanic-codex-grid">${chips}</div>
  </div>`;
}
function dungeonThemeAffixHtml(dg, compact) {
  if (!dg || typeof getDungeonThemeAffixes !== 'function') return '';
  const affixes = getDungeonThemeAffixes(dg);
  if (!affixes.length) return '';
  const chips = affixes.map(a => inlineTipSpanHtml({
    name:a.name || '主题压力',
    icon:a.icon || '🧭',
    desc:a.desc || '该副本按主题固定生效的战斗规则。',
    meta:(typeof dungeonAffixMeta === 'function') ? dungeonAffixMeta(a) : '主题压力',
  }, {
    fallbackIcon:'spell_arcane_starfire',
    color:'#67e8f9',
    metaVisible:!compact,
  })).join(' · ');
  if (compact) return `<div class="dungeon-theme-line">🧭 主题: ${chips}</div>`;
  return `<div class="dungeon-mechanic-codex">
    <b>🧭 主题压力</b>
    <div class="muted" style="font-size:11px;margin:3px 0 6px">每座副本会按地图/Boss/资料片主题固定获得一条常驻战斗规则；它会提高对应怪物压力，并计入通关词缀奖励。</div>
    <div class="dungeon-mechanic-codex-grid">${chips}</div>
  </div>`;
}
function dungeonCompanionRecommendationHtml(dg, compact) {
  if (!dg || typeof companionDungeonNeedTags !== 'function' || typeof companionDungeonFitInfo !== 'function') return '';
  const needs = companionDungeonNeedTags(dg);
  const ownedEntries = (state.companions || []).map(comp => {
    const tpl = COMPANIONS.find(c => c.key === comp.key);
    if (!tpl) return null;
    const fit = companionDungeonFitInfo(tpl, dg);
    const q = compQuality(tpl);
    const veteran = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(tpl, comp) : null;
    return { comp, tpl, fit, q, veteran, score:fit.score * 100 + (veteran ? 18 : 0) + (comp.stars || 1) * 3 + ({white:14,green:12,blue:8,purple:4,orange:0}[q.key] || 0) };
  }).filter(x => x && x.fit.score > 0).sort((a,b) => b.score - a.score).slice(0, compact ? 3 : 5);
  const needText = needs.map(tag => `<span>${companionDungeonTagLabel(tag)}</span>`).join('');
  const recText = ownedEntries.map(entry => {
    const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(entry.tpl.key) : null;
    const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(entry.tpl) : null;
    const specTip = spec ? `<br>${companionCombatSpecialTipHtml(entry.tpl, entry.comp)}` : '';
    const tip = `<b>${tipAttrText(entry.tpl.name)}</b><br>${entry.q.name} · ${entry.comp.stars || 1}星 · ${tipAttrText(spec?.name || '专属战斗')}${specTip}<br>${unique ? `${tipAttrText(unique.icon || '✦')} ${tipAttrText(unique.name)}: ${tipAttrText(unique.desc || '')}<br>` : ''}匹配: ${tipAttrText(entry.fit.matched.map(companionDungeonTagLabel).join(' / '))}${entry.veteran ? `<br>${tipAttrText(entry.veteran.desc)}` : ''}`.replace(/"/g, '&quot;');
    return `<span class="dungeon-comp-rec" data-tip="${tip}">${companionIconHtml(entry.tpl, compact ? 14 : 16)} ${tipAttrText(entry.tpl.name)}<b>${entry.fit.matched.map(companionDungeonTagLabel).join('/')}</b></span>`;
  }).join('');
  if (compact) {
    return `<div class="dungeon-companion-line">🐾 推荐随从: ${recText || '<span class="muted">暂无已拥有匹配随从</span>'}<em>${needText}</em></div>`;
  }
  return `<div class="dungeon-companion-panel">
    <div class="dungeon-companion-head"><b>🐾 随从推荐</b><span>${needText}</span></div>
    <div class="muted" style="font-size:11px;margin:3px 0 6px">推荐按副本主题压力匹配专属战斗标签；低品质满星随从会因为老兵特性更适合作为机制支援位。</div>
    <div class="dungeon-companion-grid">${recText || '<span class="muted">暂无已拥有匹配随从，可以用支援位补机制短板。</span>'}</div>
  </div>`;
}
function bossChallengeMetaText(challenge) {
  if (!challenge) return '';
  if (challenge.key === 'swiftKill' || challenge.seconds) return `${challenge.seconds || 55}秒内击杀`;
  if (challenge.key === 'healthyFinish' || challenge.hpPct) return `收尾生命≥${Math.round((challenge.hpPct || 0.35) * 100)}%`;
  if (challenge.target) return `${challenge.target}次`;
  return '挑战目标';
}
function dungeonFirstClearPreviewHtml(dg) {
  if (!dg) return '';
  const cleared = !!(state.dungeonFirstClear && state.dungeonFirstClear[dg.key]);
  const lastBoss = (dg.bosses || [])[(dg.bosses || []).length - 1];
  const source = lastBoss ? `${lastBoss.name} 掉落池` : '最终首领掉落池';
  const rewardTip = inlineTipSpanHtml({
    name: cleared ? '首通战利品已领取' : '首通战利品',
    icon: cleared ? '✅' : '🎁',
    desc: '首次通关该副本会获得一件来自本副本尾王掉落池的保底史诗装备。装备会继承副本来源、装等梯队、套装/团本字段和副本印记倾向。',
    meta: source,
  }, {
    fallbackIcon:'inv_misc_gem_topaz_02',
    color:'#f6c453',
    metaVisible:true,
  });
  const legendTip = (dg.type === 'raid' || dg.reqLvl >= 70) ? inlineTipSpanHtml({
    name:'幸运副本橙装',
    icon:'🌟',
    desc:'团本或高等级副本首通有小概率额外获得一件副本来源传说装备；若尾王没有专属橙装池，会回退为带该副本来源和梯队的传说装备。',
    meta:'小概率',
  }, {
    fallbackIcon:'inv_sword_39',
    color:'#fb923c',
    metaVisible:true,
  }) : '';
  return `<div class="dungeon-first-clear-preview ${cleared ? 'done' : ''}">
    <b>${cleared ? '✅ 首通已完成' : '🎁 首通战利品'}</b>
    <div class="muted" style="font-size:11px;margin-top:4px">${rewardTip}${legendTip ? ` · ${legendTip}` : ''}</div>
  </div>`;
}
function dungeonAtlasHtml(dg, compact) {
  const atlas = dungeonAtlasInfo(dg);
  if (!atlas) return '';
  const locationTip = dungeonAtlasTipHtml('入口区域', atlas.location, '🗺️', '副本在魔兽世界中的入口或叙事归属。', 'inv_misc_map_01', '#93c5fd');
  const routeTip = dungeonAtlasTipHtml('路线结构', atlas.route, '🚩', '副本路线的战斗节奏:线性、迷宫、多翼、短线或追逃。', 'achievement_bg_returnxflags_def_wsg', '#f6c453');
  const finalTip = dungeonAtlasTipHtml('关底首领', atlas.finalBoss, '👑', '本副本最后一名首领,通关结算与高价值掉落通常围绕这里。', 'achievement_boss_lichking', '#fbbf24');
  if (compact) {
    return `<div class="dungeon-atlas-strip compact">${locationTip}${routeTip}${finalTip}</div>`;
  }
  const eraTip = dungeonAtlasTipHtml('时代来源', atlas.era, '📜', '副本归属的资料片或内容阶段。', 'inv_misc_book_11', '#c4b5fd');
  const modeTip = dungeonAtlasTipHtml('挑战类型', atlas.mode, '⚔️', '该内容使用的队伍规模与战斗结构。', 'ability_warrior_savageblow', '#fca5a5');
  const themeTip = dungeonAtlasTipHtml('主题压力', atlas.theme, '🔮', '本副本最常见的怪物主题、机制风味或环境压力。', 'spell_arcane_starfire', '#67e8f9');
  return `<div class="dungeon-atlas-panel">
    <div class="dungeon-atlas-head"><b>副本手册</b><span>${tipAttrText(atlas.source)}</span></div>
    <div class="dungeon-atlas-strip">${eraTip}${modeTip}${locationTip}${routeTip}${themeTip}${finalTip}</div>
  </div>`;
}
function dungeonRouteBriefHtml(dg, selectedContract) {
  if (!dg) return '';
  const contractLevel = Math.max(0, Math.floor(selectedContract?.level || 0));
  const atlas = dungeonAtlasInfo(dg);
  const tags = (typeof dungeonTraitTagsForDungeon === 'function') ? dungeonTraitTagsForDungeon(dg.key) : [];
  const themeAffixes = (typeof getDungeonThemeAffixes === 'function') ? getDungeonThemeAffixes(dg) : [];
  const rooms = (typeof getDungeonCombatRooms === 'function') ? getDungeonCombatRooms(dg, contractLevel) : [];
  const environments = contractLevel > 0 && typeof getDungeonEnvironments === 'function' ? getDungeonEnvironments(dg, contractLevel) : [];
  const cataclysms = contractLevel > 0 && typeof getDungeonCataclysms === 'function' ? getDungeonCataclysms(dg, contractLevel) : [];
  const trials = contractLevel > 0 && typeof getDungeonContractTrials === 'function' ? getDungeonContractTrials(dg, contractLevel) : [];
  const timer = contractLevel > 0 && typeof createDungeonTimer === 'function' ? createDungeonTimer(dg, contractLevel) : null;
  const traitPreview = (typeof dungeonTraitPreviewForDungeon === 'function') ? dungeonTraitPreviewForDungeon(dg.key, 3) : null;
  const lastBoss = (dg.bosses || [])[(dg.bosses || []).length - 1];
  const challengePreview = lastBoss && typeof getDungeonBossChallengeSeals === 'function' ? getDungeonBossChallengeSeals(lastBoss).slice(0, 3) : [];
  const tagChips = tags.slice(0, 7).map(tag => `<span class="dungeon-trait-tag">${dungeonTraitTagLabel(tag)}</span>`).join('');
  const routeTip = inlineTipSpanHtml({
    name:'路线定位',
    icon:'🚩',
    desc:'根据副本地图、首领主题和掉落标签汇总出的今日处理重点。它不会改变数值,只把分散在手册、词缀和契约里的信息聚合到入口处。',
    meta:atlas?.route || '副本路线',
  }, { fallbackIcon:'achievement_bg_returnxflags_def_wsg', color:'#f6c453', metaVisible:true });
  const pressureItems = []
    .concat(themeAffixes.slice(0, 1).map(a => ({ item:a, fallback:'spell_arcane_starfire', color:'#67e8f9', meta:(typeof dungeonAffixMeta === 'function') ? dungeonAffixMeta(a) : '主题压力' })))
    .concat(rooms.slice(0, 2).map(r => ({ item:r, fallback:'inv_misc_dice_02', color:'#f9a8d4', meta:r.routeMatched ? '路线匹配' : '房间' })))
    .concat(environments.slice(0, 1).map(e => ({ item:e, fallback:'spell_frost_arcticwinds', color:'#67e8f9', meta:'环境' })))
    .concat(cataclysms.slice(0, 1).map(c => ({ item:c, fallback:'spell_nature_earthquake', color:'#fb7185', meta:c.meta || '灾变' })))
    .concat(trials.slice(0, 1).map(t => ({ item:t, fallback:'ability_warrior_battleshout', color:'#fb7185', meta:'试炼' })));
  if (timer) pressureItems.push({ item:{ name:'限时挑战', icon:'⏳', desc:'在限定时间内通关可获得额外奖励;超时后进入时序脉冲。' }, fallback:'inv_misc_pocketwatch_01', color:'#fde68a', meta:timer.label });
  const pressureHtml = pressureItems.length ? pressureItems.slice(0, 7).map(x => inlineTipSpanHtml(x.item, {
    fallbackIcon:x.fallback,
    color:x.color,
    meta:x.meta,
    metaVisible:true,
  })).join('') : '<span class="muted">标准路线,无额外契约压力</span>';
  const challengeHtml = challengePreview.length ? challengePreview.map(ch => inlineTipSpanHtml({
    ...ch,
    meta:bossChallengeMetaText(ch),
  }, {
    fallbackIcon:'achievement_bg_killxenemies_generalsroom',
    color:'#fde68a',
    metaVisible:true,
  })).join('') : inlineTipSpanHtml({
    name:lastBoss?.name || '最终首领',
    icon:lastBoss?.emoji || '👑',
    desc:'关底首领决定通关与高价值掉落。打开首领条目可查看完整技能、挑战、弱点和扩展机制。',
    meta:'关底',
  }, { fallbackIcon:'achievement_boss_lichking', color:'#fbbf24', metaVisible:true });
  const traitHtml = traitPreview?.traits?.length ? traitPreview.traits.slice(0, 3).map(t => inlineTipSpanHtml({
    name:t.name,
    icon:t.icon || '✦',
    desc:t.desc || '该副本更容易掉落的装备印记。',
    meta:traitPreview.tierName || '掉落倾向',
  }, { fallbackIcon:'inv_misc_gem_diamond_02', color:'#fde68a', metaVisible:true })).join('') : '<span class="muted">常规副本掉落</span>';
  const contractText = selectedContract?.level ? `${selectedContract.icon || '📜'} ${selectedContract.name}` : '📘 标准路线';
  const rewardMeta = [dungeonLootIlvlText(dg), traitPreview ? dungeonTraitChanceText(traitPreview) : ''].filter(Boolean).join(' · ');
  return `<div class="dungeon-route-brief">
    <div class="dungeon-route-brief-head">
      <b>🧭 今日路线</b>
      <span>${tipAttrText(contractText)}</span>
    </div>
    <div class="dungeon-route-brief-grid">
      <div class="dungeon-route-brief-cell">
        <span>定位</span>
        <div>${routeTip}</div>
        ${tagChips ? `<div class="dungeon-route-tags">${tagChips}</div>` : ''}
      </div>
      <div class="dungeon-route-brief-cell">
        <span>压力</span>
        <div class="dungeon-route-token-row">${pressureHtml}</div>
      </div>
      <div class="dungeon-route-brief-cell">
        <span>首领处理</span>
        <div class="dungeon-route-token-row">${challengeHtml}</div>
      </div>
      <div class="dungeon-route-brief-cell">
        <span>战利品重点</span>
        <div class="dungeon-route-token-row">${traitHtml}</div>
        ${rewardMeta ? `<small>${tipAttrText(rewardMeta)}</small>` : ''}
      </div>
    </div>
  </div>`;
}
function renderDungeonBountyPanel() {
  const el = $('dungeon-bounty-panel');
  if (!el) return;
  const bounty = (typeof ensureDungeonBounties === 'function') ? ensureDungeonBounties(false) : null;
  if (!bounty || !Array.isArray(bounty.targets) || !bounty.targets.length) {
    el.innerHTML = '';
    return;
  }
  const leftMs = Math.max(0, (bounty.resetAt || 0) - Date.now());
  const items = bounty.targets.map(t => {
    const done = !!bounty.claimed?.[t.id];
    const dg = DUNGEONS.find(x => x.key === t.key);
    const type = dg?.epicRaid ? '史诗团本' : dg?.epic5 ? '史诗5人' : dg?.heroic ? '英雄' : dg?.type === 'raid' ? '团本' : '5人本';
    const reward = (typeof dungeonBountyRewardText === 'function') ? dungeonBountyRewardText(t) : '';
    const bountyTip = dungeonBountyTipHtml(t, { metaVisible: false });
    const rewardTip = dungeonBountyRewardTipHtml(t, reward);
    return `<div class="dungeon-bounty-mini ${done ? 'done' : ''}">
      <div><b>${t.icon || '🎯'} ${t.name}</b> <span class="muted">[${type}]</span>${done ? ' <span class="pos">已完成</span>' : ''}</div>
      <div class="muted">${bountyTip} · ${rewardTip}</div>
    </div>`;
  }).join('');
  el.innerHTML = `
    <div class="dungeon-bounty-panel">
      <div class="dungeon-bounty-title">
        <span>🎯 今日副本悬赏</span>
        <span class="muted">刷新 ${fmtCd(Math.ceil(leftMs / 1000))}</span>
      </div>
      <div class="dungeon-bounty-grid">${items}</div>
    </div>`;
  bindInlineTipElements(el);
}

function renderDungeonContractPanel() {
  const el = $('dungeon-contract-panel');
  if (!el) return;
  if (typeof DUNGEON_CONTRACTS === 'undefined' || typeof dungeonContractLevel !== 'function') {
    el.innerHTML = '';
    return;
  }
  const cur = dungeonContractLevel();
  const disabled = state.mode !== 'world';
  const buttons = DUNGEON_CONTRACTS.map(c => `
    <button data-action="setdungeoncontract" data-level="${c.level}" class="${cur === c.level ? 'active' : ''}" ${disabled ? 'disabled' : ''} title="${c.desc}">
      ${c.icon} ${c.name}
    </button>`).join('');
  const info = typeof dungeonContractInfo === 'function' ? dungeonContractInfo(cur) : DUNGEON_CONTRACTS[0];
  el.innerHTML = `
    <div class="dungeon-contract-panel">
      <div class="dungeon-contract-title">
        <span>📜 副本契约</span>
        <span class="muted">${info.desc}</span>
      </div>
      <div class="dungeon-contract-buttons">${buttons}</div>
    </div>`;
}

function dungeonBossPreviewSkills(boss) {
  const skills = Array.isArray(boss?.skills) ? boss.skills.slice() : [];
  if (Array.isArray(boss?.passive?.tricks)) skills.push(...boss.passive.tricks);
  if (typeof getDungeonBossDirectorSkills === 'function') skills.push(...getDungeonBossDirectorSkills(boss));
  return skills.filter(Boolean);
}

function dungeonBossHandlingTags(boss) {
  const skills = dungeonBossPreviewSkills(boss);
  const has = predicate => skills.some(predicate);
  const maxMul = skills.reduce((m, s) => Math.max(m, typeof s.mul === 'number' ? s.mul : 0), 0);
  const tags = [];
  const push = (key, name, icon, desc, meta, fallbackIcon, color) => {
    if (tags.some(t => t.key === key)) return;
    tags.push({ key, name, icon, desc, meta, fallbackIcon, color });
  };
  if (has(s => s.interruptPolicy === 'hard' || s.interruptPolicy === 'soft' || ((s.castTime || 0) > 0 && (s.silence || s.stun || s.manaDrain || s.summonCount || s.aoe)))) {
    push('interrupt', '打断优先', '🔇', '该首领存在高价值读条。优先打断沉默、资源燃烧、召唤或范围压制技能,可以显著降低战斗压力。', '读条', 'ability_kick', '#fca5a5');
  }
  if (has(s => s.summonCount || s.type === 'summon')) {
    push('adds', '转火清场', '👥', '该首领会召唤援军或机制目标。及时转火可减少额外读条、护盾、献祭或持续伤害压力。', '增援', 'ability_warrior_battleshout', '#f9a8d4');
  }
  if (has(s => s.aoe || s.alwaysCrit || s.fear || s.freeze || s.stun) || maxMul >= 10) {
    push('defensive', '减伤覆盖', '🛡️', '该首领有范围爆发、控制链或高倍率攻击。把减伤、治疗、护盾留给这些窗口会更稳。', '爆发', 'ability_warrior_shieldwall', '#93c5fd');
  }
  if (has(s => s.manaDrain || s.silence || s.soulDrain || s.soulLink)) {
    push('resource', '资源管理', '💧', '该首领会压缩资源或施法窗口。避免把核心技能全交在沉默/资源燃烧前,必要时保留爆发资源。', '资源', 'spell_shadow_manaburn', '#67e8f9');
  }
  if (has(s => s.shieldPct || s.healPct || s.heal || s.drBuffSecs || s.defBuffSecs)) {
    push('purge', '破盾压制', '🔷', '该首领会获得护盾、治疗或防御强化。爆发期优先压过护盾,拖太久会放大后续机制。', '护盾', 'spell_holy_powerwordshield', '#c4b5fd');
  }
  if (has(s => s.hpBelow || s.alwaysCrit || /处刑|斩杀|终幕|终裁|绝命/.test(s.name || ''))) {
    push('execute', '稳健收尾', '⏱️', '低血量阶段可能变得更危险。保留防御、打断或斩杀爆发,避免尾王残血翻车。', '尾段', 'inv_misc_pocketwatch_01', '#fde68a');
  }
  if (has(s => s.dot || s.dotSkill || s.plague || s.bleed || s.decay || s.decay2 || s.wither)) {
    push('clean', '治疗清理', '💚', '该首领会叠加持续伤害或治疗压力。需要稳定续航,不要只看单次爆发伤害。', '持续伤害', 'spell_holy_heal', '#86efac');
  }
  return tags;
}

function dungeonBossHandlingTagsHtml(boss, options) {
  const cfg = options || {};
  const tags = dungeonBossHandlingTags(boss).slice(0, cfg.limit || 5);
  if (!tags.length) return '';
  return `<div class="${cfg.className || 'dungeon-boss-handle-tags'}">${tags.map(t => inlineTipSpanHtml({
    name:t.name,
    icon:t.icon,
    desc:t.desc,
    meta:t.meta,
  }, {
    fallbackIcon:t.fallbackIcon,
    color:t.color,
    metaVisible:!!t.meta,
  })).join('')}</div>`;
}

function dungeonRoutePrepChecklistHtml(dg) {
  const bosses = Array.isArray(dg?.bosses) ? dg.bosses : [];
  if (!bosses.length) return '';
  const aggregate = new Map();
  for (const boss of bosses) {
    for (const tag of dungeonBossHandlingTags(boss)) {
      const entry = aggregate.get(tag.key) || { ...tag, count:0, bosses:[] };
      entry.count += 1;
      if (boss?.name) entry.bosses.push(boss.name);
      aggregate.set(tag.key, entry);
    }
  }
  const priority = ['interrupt', 'adds', 'defensive', 'resource', 'purge', 'execute', 'clean'];
  const entries = priority.map(key => aggregate.get(key)).filter(Boolean);
  if (!entries.length) return '';
  const maxCount = Math.max(1, ...entries.map(e => e.count));
  const cards = entries.map(e => {
    const percent = Math.max(12, Math.round((e.count / maxCount) * 100));
    const bossText = e.bosses.slice(0, 4).join('、') + (e.bosses.length > 4 ? ` 等 ${e.bosses.length} 名` : '');
    const tip = inlineTipSpanHtml({
      name:e.name,
      icon:e.icon,
      desc:`${e.desc} 本副本中关联首领: ${bossText || '暂无'}。`,
      meta:`${e.count}/${bosses.length}`,
    }, {
      fallbackIcon:e.fallbackIcon,
      color:e.color,
      metaVisible:true,
    });
    return `<div class="dungeon-route-prep-card">
      <div class="dungeon-route-prep-label">${tip}</div>
      <div class="dungeon-route-prep-bar"><i style="width:${percent}%"></i></div>
      <div class="dungeon-route-prep-note">${tipAttrText(bossText || '标准路线')}</div>
    </div>`;
  }).join('');
  return `<div class="dungeon-route-prep">
    <div class="dungeon-route-prep-head">
      <b>路线准备清单</b>
      <span>${entries.length} 类处理重点 · ${bosses.length} 名首领</span>
    </div>
    <div class="dungeon-route-prep-grid">${cards}</div>
  </div>`;
}

function dungeonHandlingCodexHtml(dg, selectedContract) {
  if (typeof dungeonMechanicCodex !== 'function') return '';
  const codex = dungeonMechanicCodex();
  if (!codex.length) return '';
  const byKey = Object.fromEntries(codex.map(entry => [entry.key, entry]));
  const bosses = Array.isArray(dg?.bosses) ? dg.bosses : [];
  const handlingCounts = new Map();
  for (const boss of bosses) {
    for (const tag of dungeonBossHandlingTags(boss)) {
      handlingCounts.set(tag.key, (handlingCounts.get(tag.key) || 0) + 1);
    }
  }
  const contractLevel = Math.max(0, Math.floor(selectedContract?.level || 0));
  const themeAffixes = (typeof getDungeonThemeAffixes === 'function') ? getDungeonThemeAffixes(dg) : [];
  const rooms = (typeof getDungeonCombatRooms === 'function') ? getDungeonCombatRooms(dg, contractLevel) : [];
  const timer = contractLevel > 0 && typeof createDungeonTimer === 'function' ? createDungeonTimer(dg, contractLevel) : null;
  const fallbackIcons = {
    interrupt:'ability_kick', adds:'ability_warrior_battleshout', defensive:'ability_warrior_shieldwall',
    resource:'spell_shadow_manaburn', purge:'spell_holy_powerwordshield', execute:'inv_misc_pocketwatch_01',
    clean:'spell_holy_heal', bossChallenge:'achievement_general', addControl:'ability_warrior_battleshout',
    swiftKill:'inv_misc_pocketwatch_01', healthyFinish:'spell_holy_heal', timePulse:'inv_misc_pocketwatch_01',
    alert:'achievement_bg_returnxflags_def_wsg',
    combatRoom:'inv_misc_dice_02', themeAffix:'spell_arcane_starfire', dungeonTrait:'inv_misc_gem_diamond_02',
    firstClear:'inv_misc_gem_topaz_02',
  };
  const colors = {
    interrupt:'#fca5a5', adds:'#f9a8d4', defensive:'#93c5fd', resource:'#67e8f9',
    purge:'#c4b5fd', execute:'#fde68a', clean:'#86efac', bossChallenge:'#f6c453',
    addControl:'#f9a8d4', swiftKill:'#fde68a', healthyFinish:'#86efac', timePulse:'#fb7185',
    alert:'#fb7185', combatRoom:'#f9a8d4',
    themeAffix:'#67e8f9', dungeonTrait:'#fde68a', firstClear:'#f6c453',
  };
  const metaFor = key => {
    if (handlingCounts.has(key)) return `${handlingCounts.get(key)}/${Math.max(1, bosses.length)}名首领`;
    if (key === 'themeAffix') return themeAffixes.length ? `${themeAffixes.length}条主题` : '常驻规则';
    if (key === 'combatRoom') return rooms.length ? `${rooms.length}个房间` : '路线规则';
    if (key === 'timePulse') return timer ? timer.label : '超时触发';
    if (key === 'alert') return contractLevel > 0 ? `${selectedContract?.name || '契约'}生效` : '契约开启';
    return '说明';
  };
  const isActive = key => handlingCounts.has(key)
    || (key === 'themeAffix' && themeAffixes.length)
    || (key === 'combatRoom' && rooms.length)
    || (key === 'timePulse' && !!timer)
    || (key === 'alert' && contractLevel > 0);
  const cell = key => {
    const entry = byKey[key];
    if (!entry) return '';
    const desc = entry.desc || '副本机制说明。';
    const tip = inlineTipSpanHtml({
      ...entry,
      desc,
      meta:metaFor(key),
    }, {
      fallbackIcon:fallbackIcons[key] || 'inv_misc_book_11',
      color:colors[key] || '#fde68a',
      metaVisible:true,
    });
    return `<div class="dungeon-handbook-entry ${isActive(key) ? 'active' : ''}">
      <div class="dungeon-handbook-entry-title">${tip}</div>
      <div class="dungeon-handbook-entry-desc">${tipAttrText(desc)}</div>
    </div>`;
  };
  const groups = [
    { title:'首领处理', note:'这些标签来自当前副本所有 Boss 技能,命中越多代表越需要准备对应解法。', keys:['interrupt','adds','defensive','resource','purge','execute','clean'] },
    { title:'挑战目标', note:'首领详情中的挑战目标会影响通关结算奖励和长期完成记录。', keys:['bossChallenge','addControl','swiftKill','healthyFinish'] },
    { title:'契约时间线', note:'契约、房间和限时挑战会让同一个副本每天出现不同节奏。', keys:['timePulse','alert','combatRoom','themeAffix'] },
    { title:'奖励规则', note:'副本装备会同时受首通、掉落池、装等阶梯和副本印记影响。', keys:['dungeonTrait','firstClear'] },
  ];
  const sections = groups.map(group => {
    const cells = group.keys.map(cell).filter(Boolean).join('');
    if (!cells) return '';
    return `<div class="dungeon-handbook-section">
      <div class="dungeon-handbook-section-head"><b>${tipAttrText(group.title)}</b><span>${tipAttrText(group.note)}</span></div>
      <div class="dungeon-handbook-grid">${cells}</div>
    </div>`;
  }).filter(Boolean).join('');
  if (!sections) return '';
  return `<div class="dungeon-handbook">
    <div class="dungeon-handbook-head">
      <b>📘 副本处理手册</b>
      <span>点亮的条目表示当前副本或契约正在命中</span>
    </div>
    ${sections}
  </div>`;
}

function dungeonBossRosterHtml(dg, selectedContract) {
  const bosses = Array.isArray(dg?.bosses) ? dg.bosses : [];
  if (!bosses.length) return '';
  const contractLevel = Math.max(0, Math.floor(selectedContract?.level || 0));
  const lastBossName = bosses[bosses.length - 1]?.name;
  const cards = bosses.map(boss => {
    const bossName = boss.name || '未知首领';
    const isFinal = bossName === lastBossName;
    const icon = (typeof entityIcon === 'function') ? entityIcon(bossName, 34, boss.emoji || '👹') : (boss.emoji || '👹');
    const items = (typeof getDungeonBossLoot === 'function') ? getDungeonBossLoot(dg.key, bossName, state.cls) : [];
    const phaseCount = contractLevel > 0 && typeof getDungeonBossPhases === 'function' ? getDungeonBossPhases(dg, bossName, contractLevel).length : 0;
    const councilCount = typeof getDungeonBossCouncilMembers === 'function' ? Math.max(0, getDungeonBossCouncilMembers(boss).length - 1) : 0;
    const spectacleCount = typeof getDungeonBossSpectacleMechanics === 'function' ? getDungeonBossSpectacleMechanics(boss).length : 0;
    const directorEventCount = typeof getDungeonBossDirectorEvents === 'function' ? getDungeonBossDirectorEvents(boss).length : 0;
    const tacticCount = typeof getDungeonBossTactics === 'function' ? getDungeonBossTactics(boss).length : 0;
    const weakpointCount = typeof getDungeonBossWeakpoints === 'function' ? getDungeonBossWeakpoints(boss).length : 0;
    const challengeCount = typeof getDungeonBossChallengeSeals === 'function' ? getDungeonBossChallengeSeals(boss).length : 0;
    const grandCount = typeof getDungeonBossGrandMechanics === 'function' ? getDungeonBossGrandMechanics(boss, 6).length : 0;
    const directorSkillCount = typeof getDungeonBossDirectorSkills === 'function' ? getDungeonBossDirectorSkills(boss).length : 0;
    const passiveCount = Array.isArray(boss.passive?.tricks) ? boss.passive.tricks.length : 0;
    const skillCount = (boss.skills || []).length + directorSkillCount + passiveCount;
    const mechanicCount = phaseCount + councilCount + spectacleCount + directorEventCount + tacticCount + weakpointCount + challengeCount + grandCount;
    const hasLegend = items.some(it => it.rarity === 'legend' || it.lowChanceLegend);
    const previewNames = [];
    if (phaseCount) previewNames.push('阶段');
    if (tacticCount) previewNames.push('战术');
    if (weakpointCount) previewNames.push('弱点');
    if (challengeCount) previewNames.push('挑战');
    if (grandCount) previewNames.push('扩展机制');
    const handlingTags = dungeonBossHandlingTagsHtml(boss, { limit:3, className:'dungeon-boss-roster-handles' });
    const mechanicTip = inlineTipSpanHtml({
      name:'机制概览',
      icon:'📖',
      desc:`${bossName} 的副本手册摘要。技能 ${skillCount} 项,额外机制 ${mechanicCount} 项${previewNames.length ? `,包含 ${previewNames.join('、')}` : ''}。向下滚动可查看完整读条、挑战、弱点和掉落。`,
      meta:mechanicCount ? `${mechanicCount}项` : '标准',
    }, {
      fallbackIcon:'inv_misc_book_11',
      color:mechanicCount ? '#f6c453' : '#93c5fd',
      metaVisible:true,
    });
    const lootTip = inlineTipSpanHtml({
      name:'掉落预览',
      icon:'🎁',
      desc:items.length ? `该首领可预览 ${items.length} 件掉落。详情卡片中会显示掉率、典型属性和史诗团本标记。` : '该首领暂无专属掉落预览。',
      meta:items.length ? `${items.length}件${hasLegend ? ' · 含橙装' : ''}` : '无',
    }, {
      fallbackIcon:hasLegend ? 'inv_misc_gem_topaz_02' : 'inv_crate_04',
      color:hasLegend ? '#f59e0b' : '#c4b5fd',
      metaVisible:true,
    });
    return `<div class="dungeon-boss-roster-card ${isFinal ? 'final' : ''}">
      <div class="dungeon-boss-roster-icon">${icon}</div>
      <div class="dungeon-boss-roster-main">
        <div class="dungeon-boss-roster-name">${tipAttrText(bossName)}${isFinal ? '<span>尾王</span>' : ''}</div>
        <div class="dungeon-boss-roster-meta">波次 ${boss.wave || '?'} · 技能 ${skillCount} · 机制 ${mechanicCount}</div>
        ${handlingTags}
        <div class="dungeon-boss-roster-tags">${mechanicTip}${lootTip}</div>
      </div>
    </div>`;
  }).join('');
  return `<div class="dungeon-boss-roster">
    <div class="dungeon-boss-roster-head">
      <b>首领目录</b>
      <span>${bosses.length} 名首领 · 最终: ${tipAttrText(lastBossName || '未知')}</span>
    </div>
    <div class="dungeon-boss-roster-grid">${cards}</div>
  </div>`;
}

function buildDungeonInfoHtml(dg) {
  if (!dg) return '<div class="muted">未找到副本信息</div>';
  const power = ((typeof dg.powerLvl === 'number' && dg.powerLvl > 0) ? dg.powerLvl : dg.reqLvl) + 5;
  const isRaid = dg.type === 'raid';
  const isEpicRaid = !!dg.epicRaid;
  const dgAffixes = (typeof getDungeonAffixes === 'function') ? getDungeonAffixes(dg) : [];
  const lastBossName = (dg.bosses || [])[(dg.bosses || []).length - 1]?.name;
  const dungeonIconHtml = (typeof dungeonIcon === 'function') ? dungeonIcon(dg.key, dg.name, 18, dg.icon) : dg.icon;
  const progressionPills = dungeonProgressionPillsHtml(dg);
  const lootIlvlText = dungeonLootIlvlText(dg);
  const powerText = dungeonPowerText(dg);
  const recIlvl = (typeof dungeonRecommendedItemLevel === 'function') ? dungeonRecommendedItemLevel(dg) : 0;
  const reqIlvl = (typeof dungeonRequiredItemLevel === 'function') ? dungeonRequiredItemLevel(dg) : 0;
  const avgIlvl = (typeof averageEquippedItemLevel === 'function') ? Math.floor(averageEquippedItemLevel()) : 0;
  const selectedContract = (typeof dungeonContractLevel === 'function' && typeof dungeonContractInfo === 'function') ? dungeonContractInfo(dungeonContractLevel()) : null;
  const ilvlGateTip = recIlvl > 0 ? inlineTipSpanHtml({
    name:reqIlvl > 0 ? '史诗团本准入装等' : '推荐平均装等',
    icon:'🎚️',
    desc:reqIlvl > 0
      ? '史诗团本按资料片顺序设置平均装等门槛。旧团本史诗重制不会只看 Lv.80，而会要求先通过前序副本提升装备。'
      : '推荐平均装等用于提示该副本的装备准备程度；普通、英雄和史诗5人本不会因为该推荐值被硬性拦截。',
    meta:`需要 ${reqIlvl || recIlvl}+${avgIlvl ? ` · 当前 ${avgIlvl}` : ''}`,
  }, {
    fallbackIcon:'inv_misc_gem_topaz_02',
    color:reqIlvl > 0 && avgIlvl < reqIlvl ? '#fb7185' : '#f6c453',
    metaVisible:true,
    className:'dungeon-raid-tip dungeon-inline-tip',
  }) : '';
  const setTierInfo = (!isEpicRaid && typeof setBandForDungeon === 'function' && typeof setLabelForClass === 'function' && typeof setTierIndex === 'function')
    ? (function getSetInfo() {
        const band = setBandForDungeon(dg);
        if (!band) return null;
        return {
          bandName: band.name,
          setName: setLabelForClass(state.cls, Math.max(0, setTierIndex(dg))),
        };
      })()
    : null;
  let html = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <div style="font-weight:700;font-size:16px">${dungeonIconHtml} ${dg.name}</div>
      <div class="pill">${typeof contentReqLabel === 'function' ? contentReqLabel(dg.reqLvl) : `等级${dg.reqLvl}`}</div>
      ${dg.raidExpansion ? `<div class="pill">${dg.raidExpansion}</div>` : ''}
      ${progressionPills}
    </div>
    ${dg.art ? `<div class="dungeon-info-art" style="background-image:linear-gradient(180deg, rgba(11,15,25,.12), rgba(11,15,25,.78)), url('${dg.art}')">${dungeonArtBadgeHtml(dg)}</div>` : ''}
    ${dungeonAtlasHtml(dg, false)}
    ${dungeonRaidProgressionHtml(dg, false)}
    <div class="muted" style="margin-bottom:10px;line-height:1.6">
      ${isEpicRaid?'<span style="color:#fb7185">[史诗团本]</span> ':(isRaid?'<span style="color:#fbbf24">[团本]</span> ':'<span style="color:#6ee7b7">[5人本]</span> ')}
      ${dg.desc}<br>
      推荐波次: ${dg.waves || '?'} · 首领数量: ${(dg.bosses || []).length}${powerText ? ` · ${powerText}` : ''}${lootIlvlText ? ` · ${lootIlvlText}` : ''} · 精良以上装备有概率携带副本印记
      ${ilvlGateTip ? `<br>${ilvlGateTip}` : ''}
      ${dg.type==='raid'?(isEpicRaid?' · 掉落: 史诗级紫装 / 全部首领超低概率橙装':' · 掉落: 常规团本装备 / 关底低概率橙武'):''}
    </div>`;
  html += dungeonRouteBriefHtml(dg, selectedContract);
  html += dungeonHandlingCodexHtml(dg, selectedContract);
  html += dungeonThemeAffixHtml(dg, false);
  html += dungeonCompanionRecommendationHtml(dg, false);
  html += dungeonTraitPreviewHtml(dg);
  html += dungeonFirstClearPreviewHtml(dg);
  if (dgAffixes.length) {
    html += `<div style="margin-bottom:10px;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.03)">
      <div style="font-weight:700;font-size:13px;margin-bottom:6px">本期词缀</div>
      <div style="display:flex;flex-direction:column;gap:6px">` +
      dgAffixes.map(a => `
        <div style="font-size:11px;line-height:1.55">
          <div style="color:#fbbf24">${symbolIconHtml(a.icon, 14, a.name, 'spell_holy_powerinfusion')} ${a.name}</div>
          <div class="muted">${a.desc || '特殊规则'}</div>
        </div>`).join('') +
      `</div>
    </div>`;
  }
  if (setTierInfo) {
    html += `<div class="dungeon-set-track"><b>当前职业套装目标:</b> ${setTierInfo.setName} · ${setTierInfo.bandName}阶段（2件/4件激活特效）</div>`;
  }
  const roomPreview = (typeof getDungeonCombatRooms === 'function') ? getDungeonCombatRooms(dg, selectedContract?.level || 0) : [];
  const mechanicCodex = (typeof dungeonMechanicCodex === 'function') ? dungeonMechanicCodex() : [];
  if (mechanicCodex.length) {
    html += `<div class="dungeon-mechanic-codex">
      <b>📖 机制说明</b>
      <div class="dungeon-mechanic-codex-grid">
        ${mechanicCodex.map(m => inlineTipSpanHtml(m, { fallbackIcon:'inv_misc_book_11', color:'#fde68a' })).join('')}
      </div>
    </div>`;
  }
  if (roomPreview.length) {
    html += `<div class="dungeon-room-info">
      <b>🎲 战斗房间</b>
      <div style="display:flex;flex-direction:column;gap:5px;margin-top:5px">
        ${roomPreview.map(r => `<div><span style="color:#f9a8d4">${symbolIconHtml(r.icon, 14, r.name, 'inv_misc_dice_02')} ${r.name}</span>${dungeonRoomRouteTagHtml(r)}<div class="muted">${r.desc || '额外遭遇规则'}</div></div>`).join('')}
      </div>
    </div>`;
  }
  if (selectedContract && selectedContract.level > 0) {
    const trialPreview = (typeof getDungeonContractTrials === 'function') ? getDungeonContractTrials(dg, selectedContract.level) : [];
    const environmentPreview = (typeof getDungeonEnvironments === 'function') ? getDungeonEnvironments(dg, selectedContract.level) : [];
    const cataclysmPreview = (typeof getDungeonCataclysms === 'function') ? getDungeonCataclysms(dg, selectedContract.level) : [];
    const timerPreview = (typeof createDungeonTimer === 'function') ? createDungeonTimer(dg, selectedContract.level) : null;
    const alertLabelTip = inlineTipSpanHtml({ name:'警戒', icon:'🚨', desc:'契约副本每清一波 +1 级，击败首领 +2 级；警戒越高，后续敌人越强，也更容易出现戒备队长。' }, { fallbackIcon:'achievement_bg_returnxflags_def_wsg', color:'#fb7185' });
    const timerLabelTip = timerPreview ? inlineTipSpanHtml({ name:'限时挑战', icon:'⏳', desc:'在限定时间内通关可获得额外奖励；超时后每 15 秒叠加一次压迫。', meta:timerPreview.label }, { fallbackIcon:'inv_misc_pocketwatch_01', color:'#fde68a' }) : '';
    html += `<div class="dungeon-contract-info">
      <b>${selectedContract.icon} 当前契约: ${selectedContract.name}</b>
      <div class="muted">${selectedContract.desc}</div>
      <div>怪物生命 ×${selectedContract.hp.toFixed(2)} · 攻击 ×${selectedContract.atk.toFixed(2)} · 防御 ×${selectedContract.def.toFixed(2)} · 通关奖励 ×${selectedContract.reward.toFixed(2)}</div>
      <div class="dungeon-alert-rule">${alertLabelTip}: 契约副本每清一波+1级,击败首领+2级;高警戒会强化后续敌人并派出戒备队长。</div>
      ${timerPreview ? `<div class="dungeon-timer-rule">${timerLabelTip}: ${timerPreview.label} 内通关奖励 ×${timerPreview.rewardMult.toFixed(2)},超时后每15秒叠加压迫。</div>` : ''}
    </div>`;
    if (environmentPreview.length) {
      html += `<div class="dungeon-environment-info">
        <b>🧭 副本环境</b>
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:5px">
          ${environmentPreview.map(e => `<div><span style="color:#67e8f9">${symbolIconHtml(e.icon, 14, e.name, 'spell_frost_arcticwinds')} ${e.name}</span><div class="muted">${e.desc || '环境危害'}</div></div>`).join('')}
        </div>
      </div>`;
    }
    if (cataclysmPreview.length) {
      html += `<div class="dungeon-environment-info">
        <b>🌪️ 环境灾变</b>
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:5px">
          ${cataclysmPreview.map(e => `<div><span style="color:#fb7185">${symbolIconHtml(e.icon, 14, e.name, 'spell_nature_earthquake')} ${e.name}</span><span class="muted"> ${e.meta || ''}</span><div class="muted">${e.desc || '灾变危害'}</div></div>`).join('')}
        </div>
      </div>`;
    }
    if (trialPreview.length) {
      html += `<div class="dungeon-trial-info">
        <b>🔥 契约试炼</b>
        <div style="display:flex;flex-direction:column;gap:5px;margin-top:5px">
          ${trialPreview.map(t => `<div><span style="color:#fb7185">${symbolIconHtml(t.icon, 14, t.name, 'ability_warrior_battleshout')} ${t.name}</span><div class="muted">${t.desc || '额外副本机制'}</div></div>`).join('')}
        </div>
      </div>`;
    }
  }
  const bountyTarget = (typeof dungeonBountyTargetFor === 'function') ? dungeonBountyTargetFor(dg.key) : null;
  if (bountyTarget) {
    const rewardText = (typeof dungeonBountyRewardText === 'function') ? dungeonBountyRewardText(bountyTarget) : '';
    html += `<div class="dungeon-bounty-info ${bountyTarget.claimed ? 'done' : ''}">
      <b>今日悬赏: ${dungeonBountyTipHtml(bountyTarget, { metaVisible:true })}</b>
      <div class="muted">${bountyTarget.desc || ''}</div>
      <div>${dungeonBountyRewardTipHtml(bountyTarget, rewardText)}${bountyTarget.claimed ? ' · 已完成' : ''}</div>
    </div>`;
  }
  html += dungeonRoutePrepChecklistHtml(dg);
  html += dungeonBossRosterHtml(dg, selectedContract);
  for (const bossData of (dg.bosses || [])) {
    const bossName = bossData.name;
    const items = (typeof getDungeonBossLoot === 'function') ? getDungeonBossLoot(dg.key, bossName, state.cls) : [];
    const isFinal = bossName === lastBossName;
    const bossIconHtml = (typeof entityIcon === 'function') ? entityIcon(bossName, 38, bossData.emoji || '👹') : (bossData.emoji || '👹');
    const bossIconInfo = (typeof entityIconInfo === 'function') ? entityIconInfo(bossName, bossData.emoji || '👹') : null;
    const bossPortraitTip = bossIconInfo ? inlineTipSpanHtml({
      name:bossIconInfo.label || 'Boss头像',
      icon:'🖼️',
      desc:bossIconInfo.source === 'exact'
        ? '该首领已接入专属 WoW 图标映射，副本手册和战斗提示会优先使用这张头像。'
        : (bossIconInfo.source === 'theme' ? '该首领使用符合怪物类型或资料片主题的 WoW 图标，后续可继续替换为更精确头像。' : '该首领暂时使用表情或通用主题回退头像。'),
      meta:bossIconInfo.iconName || ''
    }, {
      fallbackIcon:'inv_misc_head_undead_01',
      color:bossIconInfo.source === 'exact' ? '#f6c453' : '#93c5fd',
      metaVisible:false,
      className:'dungeon-boss-portrait-tip dungeon-inline-tip'
    }) : '';
    const bossHandlingTags = dungeonBossHandlingTagsHtml(bossData, { limit:6 });
    const dropLabel = isEpicRaid
      ? `(必掉史诗紫装${isFinal ? '×2' : ''}${items.some(it => it.rarity === 'legend') ? ' · 含超低概率橙装' : ''})`
      : (isRaid ? (isFinal ? '(常规团本装备 · 低概率橙武)' : '(常规团本装备)') : '(必掉1件)');
    const phasePreview = (selectedContract && selectedContract.level > 0 && typeof getDungeonBossPhases === 'function')
      ? getDungeonBossPhases(dg, bossName, selectedContract.level)
      : [];
    const councilPreview = (typeof getDungeonBossCouncilMembers === 'function') ? getDungeonBossCouncilMembers(bossData) : [];
    const spectaclePreview = (typeof getDungeonBossSpectacleMechanics === 'function') ? getDungeonBossSpectacleMechanics(bossData) : [];
    const directorSkillPreview = (typeof getDungeonBossDirectorSkills === 'function') ? getDungeonBossDirectorSkills(bossData) : [];
    const directorEventPreview = (typeof getDungeonBossDirectorEvents === 'function') ? getDungeonBossDirectorEvents(bossData) : [];
    const tacticPreview = (typeof getDungeonBossTactics === 'function') ? getDungeonBossTactics(bossData) : [];
    const weakpointPreview = (typeof getDungeonBossWeakpoints === 'function') ? getDungeonBossWeakpoints(bossData) : [];
    const challengePreview = (typeof getDungeonBossChallengeSeals === 'function') ? getDungeonBossChallengeSeals(bossData) : [];
    const grandPreview = (typeof getDungeonBossGrandMechanics === 'function') ? getDungeonBossGrandMechanics(bossData, 6) : [];
    html += `
      <div class="dungeon-boss-card">
        <div class="dungeon-boss-head">
          <div class="dungeon-boss-avatar-wrap">
            <div class="dungeon-boss-avatar">${bossIconHtml}</div>
            ${bossPortraitTip ? `<div class="dungeon-boss-portrait-tag">${bossPortraitTip}</div>` : ''}
          </div>
          <div class="dungeon-boss-title">
            <div>${bossName} ${isFinal ? '<span class="pill boss-final-pill">尾王</span>' : ''}</div>
            <div class="muted">波次 ${bossData.wave || '?'} · ${dropLabel}</div>
          </div>
        </div>`;
    if (bossHandlingTags) html += bossHandlingTags;
    if (councilPreview.length > 1) {
      html += `<div class="dungeon-council-preview">
        ${councilPreview.map(m => inlineTipSpanHtml({ name:m.name, icon:m.icon || bossData.emoji || '👹', desc:m.role ? `该成员负责 ${m.role}。` : '多目标首领成员。', meta:m.role || '' }, { fallbackIcon:'achievement_boss_illidan', color:'#fcd34d', metaVisible:true })).join('')}
      </div>`;
    }
    if (phasePreview.length) {
      html += `<div class="dungeon-boss-phase-preview">
        ${phasePreview.map(p => inlineTipSpanHtml({ name:p.name, icon:p.icon, desc:p.desc || '血线阶段事件会在首领跌到对应阈值时触发。', meta:`${Math.round((p.threshold || 0) * 100)}%触发` }, { fallbackIcon:'ability_warrior_battleshout', color:'#fb7185', metaVisible:true })).join('')}
      </div>`;
    }
    if (spectaclePreview.length) {
      html += `<div class="dungeon-boss-spectacle-preview">
        ${spectaclePreview.map(m => inlineTipSpanHtml(m, { fallbackIcon:'spell_shadow_shadowfury', color:'#f0abfc' })).join('')}
      </div>`;
    }
    if (directorEventPreview.length) {
      html += `<div class="dungeon-boss-director-preview">
        ${directorEventPreview.map(m => inlineTipSpanHtml(m, { fallbackIcon:'achievement_boss_illidan', color:'#93c5fd' })).join('')}
      </div>`;
    }
    if (tacticPreview.length) {
      html += `<div class="dungeon-boss-tactic-preview">
        ${tacticPreview.map(m => inlineTipSpanHtml(m, { fallbackIcon:'ability_warrior_battleshout', color:'#fca5a5' })).join('')}
      </div>`;
    }
    if (weakpointPreview.length) {
      html += `<div class="dungeon-boss-weakpoint-preview">
        ${weakpointPreview.map(m => inlineTipSpanHtml({ name:m.name, icon:m.icon, desc:m.desc || '击破弱点会制造首领破绽。', meta:typeof m.threshold === 'number' ? `${Math.round(m.threshold * 100)}%触发` : '' }, { fallbackIcon:'inv_misc_gem_diamond_02', color:'#fde68a', metaVisible:true })).join('')}
      </div>`;
    }
    if (challengePreview.length) {
      html += `<div class="dungeon-boss-challenge-preview">
        ${challengePreview.map(m => inlineTipSpanHtml({ ...m, meta:bossChallengeMetaText(m) }, { fallbackIcon:'achievement_bg_killxenemies_generalsroom', color:'#fde68a', metaVisible:true })).join('')}
      </div>`;
      html += `<div style="display:flex;flex-direction:column;gap:4px;margin:6px 0 8px 8px">
        ${challengePreview.map(m => `<div style="font-size:11px;line-height:1.5"><span style="color:#fde68a">${symbolIconHtml(m.icon, 13, m.name, 'achievement_bg_killxenemies_generalsroom')} ${m.name}</span><span class="muted"> (${bossChallengeMetaText(m)}) - ${m.desc || 'Boss 挑战目标'}</span></div>`).join('')}
      </div>`;
    }
    if (grandPreview.length) {
      html += `<div class="dungeon-boss-grand-preview">
        ${grandPreview.map(m => inlineTipSpanHtml(m, { fallbackIcon:'spell_arcane_arcanetorrent', color:m.color || '#67e8f9' })).join('')}
      </div>`;
      html += `<div style="display:flex;flex-direction:column;gap:4px;margin:6px 0 8px 8px">
        ${grandPreview.map(m => `<div style="font-size:11px;line-height:1.5"><span style="color:${m.color || '#67e8f9'}">${symbolIconHtml(m.icon, 13, m.name, 'spell_arcane_arcanetorrent')} ${m.name}</span><span class="muted"> - ${m.desc || '额外首领机制'}</span></div>`).join('')}
      </div>`;
    }
    if (directorSkillPreview.length) {
      html += `<div style="margin:0 0 8px 8px">
        <div style="font-size:11px;color:#f0abfc;margin-bottom:3px">额外机制读条:</div>
        ${directorSkillPreview.slice(0, 3).map(s => bossSkillLineHtml(s, { iconSize: 15, tagColor: '#f0abfc' })).join('')}
      </div>`;
    }
    if (bossData?.skills?.length) {
      html += `<div style="margin:0 0 8px 8px">`;
      bossData.skills.forEach(s => {
        html += bossSkillLineHtml(s, { iconSize: 15, tagColor: '#fbbf24' });
      });
      html += `</div>`;
    }
    if (bossData?.passive?.tricks?.length) {
      html += `<div style="margin:0 0 8px 8px">`;
      html += `<div style="font-size:11px;color:#93c5fd;margin-bottom:3px">被动触发:</div>`;
      bossData.passive.tricks.forEach(s => {
        html += bossSkillLineHtml(s, { iconSize: 15, tagColor: '#93c5fd', showCast:false });
      });
      html += `</div>`;
    }
    if (items?.length) {
      const previewPool = items.filter(it => !it.lowChanceLegend);
      const tw = Math.max(1, previewPool.reduce((sum, it) => sum + ((it.dropWeight) || (RARITY.find(r => r.key === it.rarity)?.weight || 1)), 0));
      html += `<div style="display:flex;flex-direction:column;gap:4px">`;
      const _previewTier = (typeof gearTierForDungeon === 'function') ? gearTierForDungeon(dg.key) : (isEpicRaid ? 3 : 0);
      for (const it of items) {
        const r = RARITY.find(x => x.key === it.rarity);
        // 用真实掉落公式(finishItem,跳过随机浮动/惊喜)生成"典型属性",保证预览=实际(不再用过时的 scaleLootStats)
        let statsText;
        if (typeof finishItem === 'function' && r) {
          const _previewPower = (typeof it.rollPower === 'number' && it.rollPower > 0) ? it.rollPower : power;
          const _pi = finishItem({ slot:it.slot, name:it.name, rarity:it.rarity, epicRaid:it.epicRaid, gearTier:_previewTier, raidIlvl:it.raidIlvl, raidExpansion:it.raidExpansion, raidOrder:it.raidOrder, raidTier:it.raidTier, reqLvlOverride:it.reqLvlOverride }, it.slot, r, _previewPower, it.stats || {}, { noRandom:true });
          statsText = Object.entries(_pi.stats || {}).map(([k, v]) => fmtMod(k, v)).join(' ') + ' <span style="opacity:.5">(±20%浮动)</span>';
        } else {
          statsText = Object.entries(scaleLootStats(it.stats || {}, it.rarity, power)).map(([k, v]) => fmtMod(k, v)).join(' ');
        }
        const itemRate = it.dropChance
          ? `${Math.round(it.dropChance * 100)}%`
          : `${Math.round((((it.dropWeight) || (RARITY.find(r2 => r2.key === it.rarity)?.weight || 1)) / tw) * 100)}%`;
        const epicBadge = (typeof itemEpicRaidBadge === 'function') ? itemEpicRaidBadge(it, true) : '';
        html += `<div class="${r?.cls || ''}" style="font-size:11px;line-height:1.5">${it.name}${epicBadge} <span style="opacity:.8">${itemRate}</span><br><span style="opacity:.55">${statsText}</span></div>`;
      }
      html += `</div>`;
    } else {
      html += `<div class="muted" style="font-size:11px">暂无可预览掉落</div>`;
    }
    html += `</div>`;
  }
  const trashPool = (typeof getDungeonTrashLoot === 'function')
    ? getDungeonTrashLoot(dg.key, state.cls)
    : ((DUNGEON_LOOT[dg.key] || DUNGEON_LOOT[(typeof baseDungeonKey === 'function' ? baseDungeonKey(dg.key) : dg.key)] || {}).trash || []);
  if (trashPool?.length) {
    html += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.08);color:var(--muted);font-size:11px;line-height:1.6">
      杂兵掉落 (35%掉率): ${trashPool.map(it => it.name).join('、')}
    </div>`;
  }
  return html;
}

function openDungeonInfo(dungeonKey) {
  const dg = DUNGEONS.find(x => x.key === dungeonKey);
  const modal = $('modal-dungeon-info');
  const body = $('dungeon-info-content');
  if (!dg || !modal || !body) return;
  body.innerHTML = buildDungeonInfoHtml(dg);
  bindInlineTipElements(body);
  modal.classList.add('show');
}

function renderDungeon() {
  const dl = $('dungeon-list');
  if (dl) dl.innerHTML = '';
  renderDungeonSheetTabs();
  renderDungeonBountyPanel();
  renderDungeonContractPanel();
  if (typeof renderDelvePanel === 'function') renderDelvePanel();
  if (typeof renderDungeonMasteryPanel === 'function') renderDungeonMasteryPanel();
  // 更新按钮状态
  const btn5 = $('btn-dg-5man'), btnR = $('btn-dg-raid');
  if (btn5) { btn5.classList.toggle('active', dgFilter === 'all' || dgFilter === '5man'); }
  if (btnR) { btnR.classList.toggle('active', dgFilter === 'all' || dgFilter === 'raid'); }
  const _now = Date.now();
  // 每个副本只出一张卡;按默认难度排序,切换难度时卡片不会跳位置
  const sortedDungeons = DUNGEONS.filter(d => baseDungeonKey(d.key) === d.key).map(d => dungeonDefaultVariant(d.key)).sort((a, b) => {
    // CD 中的副本统一排到列表最下方(可立即挑战的优先展示)
    const aCd = (state.dungeonCd && state.dungeonCd[a.key] || 0) > _now;
    const bCd = (state.dungeonCd && state.dungeonCd[b.key] || 0) > _now;
    if (aCd !== bCd) return aCd ? 1 : -1;
    const hl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
    const aBase = (typeof baseDungeonKey === 'function') ? baseDungeonKey(a.key) : a.key;
    const bBase = (typeof baseDungeonKey === 'function') ? baseDungeonKey(b.key) : b.key;
    if (aBase === bBase && !!a.epicRaid !== !!b.epicRaid) return a.epicRaid ? 1 : -1;
    const aDist = hl >= a.reqLvl ? hl - a.reqLvl : (a.reqLvl - hl) * 2;
    const bDist = hl >= b.reqLvl ? hl - b.reqLvl : (b.reqLvl - hl) * 2;
    if (aDist !== bDist) return aDist - bDist;
    if ((a.type === 'raid' || b.type === 'raid') && (a.raidOrder || 0) !== (b.raidOrder || 0)) return (a.raidOrder || 0) - (b.raidOrder || 0);
    return (a.powerLvl || a.reqLvl || 0) - (b.powerLvl || b.reqLvl || 0);
  });
  const normalDungeons = sortedDungeons.filter(dg => {
    if (dgFilter === '5man') return dg.type !== 'raid';
    if (dgFilter === 'raid') return dg.type === 'raid';
    return true;
  });
  const renderDungeonCard = (dg, target) => {
    if (!target) return;
    const cdEnd = state.dungeonCd[dg.key] || 0;
    const cdLeft = Math.max(0, Math.ceil((cdEnd - Date.now()) / 1000));
    const onCd = cdLeft > 0;
    const access = (typeof dungeonAccessInfo === 'function') ? dungeonAccessInfo(dg) : { ok:(state.hero.lvl >= dg.reqLvl), short:'进度不足' };
    const lvlOk = access.ok;
    const canFree = lvlOk && !onCd && state.mode === 'world';
    const canTicket = lvlOk && onCd && state.gem >= CD_SKIP_GEM && state.mode === 'world';
    const canEnter = canFree || canTicket;
    const isEpicRaid = !!dg.epicRaid;
    const setTierInfo = (!isEpicRaid && typeof setBandForDungeon === 'function' && typeof setLabelForClass === 'function' && typeof setTierIndex === 'function')
      ? (function getSetInfo() {
          const band = setBandForDungeon(dg);
          if (!band) return null;
          return {
            setName: setLabelForClass(state.cls, Math.max(0, setTierIndex(dg))),
            bandName: band.name,
          };
        })()
      : null;
    const statusText = !lvlOk ? (access.short || '进度不足')
      : onCd ? `<span style="color:#fb923c">⏳冷却 ${fmtCd(cdLeft)}</span>${canTicket ? ` · ${CD_SKIP_GEM}💎跳过` : ''}`
      : '<span style="color:#6ee7b7">✅可挑战(免费)</span>';
    const btnText = canFree ? '免费进入' : (canTicket ? `${CD_SKIP_GEM}💎进入` : '进入');
    const bountyTarget = (typeof dungeonBountyTargetFor === 'function') ? dungeonBountyTargetFor(dg.key) : null;
    const bountyActive = bountyTarget && !bountyTarget.claimed;
    const bountyBadge = bountyActive ? `<span class="pill dungeon-bounty-pill">${bountyTarget.icon || '🎯'}悬赏</span>` : '';
    const bountyLine = bountyTarget ? `<div class="dungeon-bounty-line ${bountyTarget.claimed ? 'done' : ''}">${dungeonBountyTipHtml(bountyTarget, { metaVisible:true })}${bountyTarget.claimed ? ' · 已完成' : ''}</div>` : '';
    const delveLine = (typeof renderDelveCardLine === 'function') ? renderDelveCardLine(dg) : '';
    const div = document.createElement('div');
    div.className = 'dungeon-item' + (onCd ? ' on-cd' : '') + (bountyActive ? ' bounty-target' : '');
    if (onCd) div.style.opacity = '0.6';   // CD中副本变暗,凸显可立即挑战的副本
    div.dataset.dungeonKey = dg.key;
    const dungeonIconHtml = (typeof dungeonIcon === 'function') ? dungeonIcon(dg.key, dg.name, 18, dg.icon) : dg.icon;
    const selectedContractLevel = (typeof dungeonContractLevel === 'function') ? dungeonContractLevel() : 0;
    const contractPill = selectedContractLevel > 0 && typeof dungeonContractInfo === 'function'
      ? `<span class="pill dungeon-contract-compact">${dungeonContractInfo(selectedContractLevel).icon || '📜'}契约${selectedContractLevel}</span>`
      : '';
    const firstClearBadge = (!state.dungeonFirstClear || !state.dungeonFirstClear[dg.key]) ? '<span class="pill" style="background:rgba(246,196,83,.18);color:#f6c453">🎁首通</span>' : '';
    const artBanner = dg.art ? `<div class="dungeon-art-banner" style="background-image:linear-gradient(180deg, rgba(11,15,25,.16), rgba(11,15,25,.78)), url('${dg.art}')">${dungeonArtBadgeHtml(dg)}</div>` : '';
    // 必刷专属坐骑提示(读 DUNGEON_MOUNT_DROPS,按基础本key)
    let chaseLine = '';
    if (typeof DUNGEON_MOUNT_DROPS !== 'undefined' && typeof MOUNTS !== 'undefined') {
      const _bk = (typeof baseDungeonKey === 'function') ? baseDungeonKey(dg.key) : dg.key;
      const _md = DUNGEON_MOUNT_DROPS[_bk];
      if (_md) {
        const _mt = MOUNTS.find(m => m.key === _md.key);
        if (_mt) {
          const _owned = (typeof account !== 'undefined' && account.mounts && account.mounts[_md.key]);
          chaseLine = `<div class="muted" style="font-size:11px;color:#f6c453">🐎 专属坐骑: ${_mt.icon || ''}${_mt.name}${_owned ? '<span style="color:#6ee7b7"> ✓已收集</span>' : '(极低概率,英雄/史诗本掉率更高)'}</div>`;
        }
      }
    }
    const typeLabel = isEpicRaid ? '<span style="color:#fb7185">[史诗团本]</span> '
      : dg.epic5 ? '<span style="color:#c084fc">[史诗5人本]</span> '
      : dg.heroic ? '<span style="color:#f6c453">[英雄5人本]</span> '
      : dg.delve ? '<span style="color:#67e8f9">[地下堡]</span> '
      : dg.type === 'raid' ? '<span style="color:#fbbf24">[团本]</span> '
      : '<span style="color:#6ee7b7">[5人本]</span> ';
    const powerText = dungeonPowerText(dg);
    const lootIlvlText = dungeonLootIlvlText(dg);
    const dungeonProgressLine = dg.type !== 'raid' && (powerText || lootIlvlText)
      ? `<div class="muted" style="font-size:11px;color:#f6c453">🎚️ ${[powerText, lootIlvlText].filter(Boolean).join(' · ')}</div>`
      : '';
    const recIlvl = (typeof dungeonRecommendedItemLevel === 'function') ? dungeonRecommendedItemLevel(dg) : 0;
    const reqIlvl = (typeof dungeonRequiredItemLevel === 'function') ? dungeonRequiredItemLevel(dg) : 0;
    const avgIlvl = (typeof averageEquippedItemLevel === 'function') ? Math.floor(averageEquippedItemLevel()) : 0;
    const ilvlLine = recIlvl > 0
      ? `<div class="muted" style="font-size:11px;color:${reqIlvl > 0 && avgIlvl < reqIlvl ? '#fb7185' : '#f6c453'}">🎚️ ${reqIlvl > 0 ? '史诗团本准入' : '推荐装备'}: 平均装等 ${reqIlvl || recIlvl}+${avgIlvl ? ` · 当前 ${avgIlvl}` : ''}</div>`
      : '';
    const raidProgressLine = dg.type === 'raid' && (dg.raidExpansion || dg.raidIlvl || powerText || lootIlvlText)
      ? ` · ${[dg.raidExpansion, powerText, lootIlvlText].filter(Boolean).join(' · ')}`
      : '';
    div.innerHTML = `
      <div class="row">
        <span><span class="icon">${dungeonIconHtml}</span> <b>${dg.name}</b></span>
        <span>${bountyBadge}${firstClearBadge}<span class="pill">${typeof contentReqLabel === 'function' ? contentReqLabel(dg.reqLvl) : `等级${dg.reqLvl}`}</span></span>
      </div>
      ${artBanner}
      ${dungeonDifficultyHtml(dg)}
      <div class="muted">${typeLabel}${dg.desc}${raidProgressLine}</div>
      <div class="dungeon-card-brief">
        <span>${(dg.bosses||[]).length}名首领</span>
        <span>最终: ${((dg.bosses||[])[dg.bosses.length-1]||{}).name||'??'}</span>
        ${lootIlvlText ? `<span>${tipAttrText(lootIlvlText)}</span>` : ''}
        ${contractPill}
      </div>
      ${bountyLine}
      ${delveLine}
      ${chaseLine}
      ${dungeonProgressLine}
      ${ilvlLine}
      ${setTierInfo ? `<div class="dungeon-set-track compact">当前职业套装: ${setTierInfo.setName} · ${setTierInfo.bandName}</div>` : ''}
      <div class="row">
        <span class="cd-display">${statusText}</span>
        <div style="display:flex;gap:6px;align-items:center">
          <button style="padding:4px 8px;font-size:11px" data-action="dungeoninfo" data-key="${dg.key}">详情</button>
          <button class="enter-btn ${canEnter?'epic':''}" data-action="enterdungeon" data-key="${dg.key}" ${canEnter?'':`disabled title="${(access.reason || access.short || '进度不足').replace(/"/g, '')}"`}>${btnText}</button>
        </div>
      </div>`;
    bindInlineTipElements(div);
    target.appendChild(div);
  };
  for (const base of normalDungeons) {
    const picked = _dungeonPick[baseDungeonKey(base.key)];
    renderDungeonCard((picked && getDungeonDef(picked)) || base, dl);
  }
  if (dl && !normalDungeons.length) {
    dl.innerHTML = '<div class="muted" style="text-align:center;padding:12px">当前筛选下暂无副本</div>';
  }
}
