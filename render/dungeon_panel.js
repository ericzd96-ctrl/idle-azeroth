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
    <div class="muted" style="font-size:11px;margin:3px 0 6px">推荐按副本主题压力匹配专属战斗标签；低品质满星随从会因为老兵特性拥有更强的专属战斗。</div>
    <div class="dungeon-companion-grid">${recText || '<span class="muted">暂无已拥有匹配随从。</span>'}</div>
  </div>`;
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













/* 副本详情:准入 → 本期规则 → 首领(技能/阶段/掉落) */
function dungeonLootRowsHtml(dg, items) {
  if (!items?.length) return '<div class="muted">暂无可预览掉落</div>';
  const weight = it => it.dropWeight || RARITY.find(r => r.key === it.rarity)?.weight || 1;
  const total = Math.max(1, items.filter(it => !it.lowChanceLegend).reduce((s, it) => s + weight(it), 0));
  const tier = gearTierForDungeon(dg.key);
  const power = (dg.powerLvl > 0 ? dg.powerLvl : dg.reqLvl) + 5;
  return items.map(it => {
    const r = RARITY.find(x => x.key === it.rarity);
    // 用真实掉落公式生成典型属性,保证预览与实际一致
    const sample = finishItem({ slot:it.slot, name:it.name, rarity:it.rarity, epicRaid:it.epicRaid, gearTier:tier, raidIlvl:it.raidIlvl, raidExpansion:it.raidExpansion, raidOrder:it.raidOrder, raidTier:it.raidTier, reqLvlOverride:it.reqLvlOverride }, it.slot, r, (it.rollPower > 0 ? it.rollPower : power), it.stats || {}, { noRandom:true });
    const rate = Math.round((it.dropChance || weight(it) / total) * 100);
    return `<div class="dgi-loot"><span class="${r?.cls || ''}">${it.name}${itemEpicRaidBadge(it, true)}</span><b>${rate}%</b><small>${Object.entries(sample.stats || {}).map(([k, v]) => fmtMod(k, v)).join(' ')}</small></div>`;
  }).join('');
}
function buildDungeonInfoHtml(dg) {
  if (!dg) return '<div class="muted">未找到副本信息</div>';
  const isRaid = dg.type === 'raid', isEpicRaid = !!dg.epicRaid;
  const contract = dungeonContractInfo(dungeonContractLevel());
  const recIlvl = dungeonRecommendedItemLevel(dg) || 0, reqIlvl = dungeonRequiredItemLevel(dg) || 0;
  const avgIlvl = Math.floor(averageEquippedItemLevel());
  const facts = [`${dg.waves || '?'} 波`, `${(dg.bosses || []).length} 名首领`, dungeonPowerText(dg), dungeonLootIlvlText(dg)].filter(Boolean);
  if (recIlvl > 0) facts.push(`<span class="${avgIlvl < (reqIlvl || recIlvl) ? 'neg' : 'pos'}">${reqIlvl ? '准入' : '推荐'}装等 ${reqIlvl || recIlvl}(当前 ${avgIlvl})</span>`);
  const seen = new Set();
  const rules = getDungeonThemeAffixes(dg).concat(getDungeonAffixes(dg)).filter(a => a && !seen.has(a.key) && seen.add(a.key));
  const section = (title, body) => `<section class="dgi-section"><h4>${title}</h4>${body}</section>`;
  let html = `
    <div class="dgi-head"><b>${dungeonIcon(dg.key, dg.name, 22, dg.icon)} ${dg.name}</b><span class="pill">${contentReqLabel(dg.reqLvl)}</span></div>
    ${dg.art ? `<div class="dungeon-info-art" style="background-image:linear-gradient(180deg, rgba(11,15,25,.12), rgba(11,15,25,.78)), url('${dg.art}')">${dungeonArtBadgeHtml(dg)}</div>` : ''}
    <p class="muted">${dg.desc}</p>
    <div class="dgi-facts">${facts.map(f => `<span>${f}</span>`).join('')}</div>
    ${dungeonFirstClearPreviewHtml(dg)}`;
  if (rules.length) html += section('敌人词缀', rules.map(a => `<div class="dgi-rule"><b>${symbolIconHtml(a.icon, 16, a.name, 'spell_holy_powerinfusion')} ${a.name}</b><span>${a.desc || ''}</span></div>`).join(''));
  if (contract.level > 0) {
    const timer = createDungeonTimer(dg, contract.level);
    html += section(`${contract.icon} 契约:${contract.name}`, `<div class="dgi-rule"><span>怪物生命 ×${contract.hp.toFixed(2)} · 攻击 ×${contract.atk.toFixed(2)} · 防御 ×${contract.def.toFixed(2)} · 通关奖励 ×${contract.reward.toFixed(2)}</span></div>`
      + (timer ? `<div class="dgi-rule"><span>${timer.label} 内通关,奖励再 ×${timer.rewardMult.toFixed(2)};超时后每 15 秒叠加一次压迫</span></div>` : ''));
  }
  const bounty = dungeonBountyTargetFor(dg.key);
  if (bounty) html += section(`今日悬赏${bounty.claimed ? '(已完成)' : ''}`, `<div class="dgi-rule"><span>${bounty.desc || ''} ${dungeonBountyRewardTipHtml(bounty, dungeonBountyRewardText(bounty))}</span></div>`);
  html += dungeonCompanionRecommendationHtml(dg, false);
  const bosses = dg.bosses || [];
  html += section('首领', bosses.map((boss, i) => {
    const isFinal = i === bosses.length - 1;
    const phases = contract.level > 0 ? getDungeonBossPhases(dg, boss.name, contract.level) : [];
    const council = getDungeonBossCouncilMembers(boss);
    const drop = isEpicRaid ? `必掉史诗紫装${isFinal ? ' ×2' : ''}` : isRaid ? '团本装备' + (isFinal ? ' · 低概率橙武' : '') : '必掉 1 件';
    return `<details class="dgi-boss"${i === 0 ? ' open' : ''}>
      <summary>${entityIcon(boss.name, 38, boss.emoji || '👹')}<span><b>${boss.name}</b>${isFinal ? '<em>尾王</em>' : ''}<small>第 ${boss.wave || '?'} 波 · ${drop}</small></span></summary>
      ${council.length > 1 ? `<div class="dgi-rule"><b>多名敌人</b><span>${council.map(m => m.name).join('、')}</span></div>` : ''}
      ${phases.map(p => `<div class="dgi-rule"><b>${p.icon || '⚔️'} 生命 ${Math.round((p.threshold || 0) * 100)}%:${p.name}</b><span>${p.desc || ''}</span></div>`).join('')}
      ${(boss.skills || []).map(s => bossSkillLineHtml(s, { iconSize:15 })).join('')}
      <div class="dgi-loots">${dungeonLootRowsHtml(dg, getDungeonBossLoot(dg.key, boss.name, state.cls))}</div>
    </details>`;
  }).join(''));
  const trash = getDungeonTrashLoot(dg.key, state.cls);
  if (trash?.length) html += section('杂兵掉落(35%)', `<div class="muted">${trash.map(it => it.name).join('、')}</div>`);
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
