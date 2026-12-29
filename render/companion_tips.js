/* render/companion_tips.js — 随从说明、筛选与愿望单 */

function roleTag(role){ return role==='tank'?'🛡️坦克':role==='heal'?'💚辅助':'⚔️输出'; }
function compPct(v){
  const n = (v || 0) * 100;
  return (Math.round(n * 10) / 10).toFixed(n % 1 ? 1 : 0).replace(/\.0$/,'');
}
function compSecs(ms){
  const s = (ms || 0) / 1000;
  return (Math.round(s * 10) / 10).toFixed(s % 1 ? 1 : 0).replace(/\.0$/,'');
}
function compBuffName(buff){
  if (!buff) return '';
  const fallback = {
    shield:'盾墙', divine:'神圣守护', bark:'树皮术', iceBarrier:'寒冰屏障', earthShield:'大地之盾',
    bestial:'野兽狂怒', shadowstep:'暗影步', battleShout:'战斗怒吼', kings:'王者祝福',
    berserk:'狂暴', windfury:'风怒', rapidFire:'急速射击', timeWarp:'时间扭曲',
    sacredShield:'圣盾'
  };
  if (typeof BUFF_NAMES === 'object' && BUFF_NAMES[buff]?.name) return BUFF_NAMES[buff].name;
  if (typeof BUFF_FX === 'object' && BUFF_FX[buff]?.name) return BUFF_FX[buff].name;
  return fallback[buff] || buff;
}
function compBuffDesc(buff){
  if (!buff) return '';
  const fallback = {
    shield:'受到伤害降低33%', divine:'受到伤害降低45%', bark:'受到伤害降低40%', iceBarrier:'受到伤害降低40%',
    earthShield:'受到伤害降低33%', bestial:'攻击提高27%', shadowstep:'攻击提高33%',
    battleShout:'攻击提高20%', kings:'攻击和防御提高13%', berserk:'攻击提高27%,攻速提高20%',
    windfury:'攻速提高40%', rapidFire:'攻速提高40%', timeWarp:'攻速提高53%',
    sacredShield:'防御提高27%,每秒回复提高'
  };
  if (typeof BUFF_NAMES === 'object' && BUFF_NAMES[buff]?.desc) return BUFF_NAMES[buff].desc;
  if (typeof BUFF_FX === 'object' && BUFF_FX[buff]?.desc) return BUFF_FX[buff].desc;
  return fallback[buff] || '';
}
function compStateName(stateKey){
  const map = {
    marked:'破绽标记', opened:'破绽', shocked:'感电', chilled:'寒霜侵袭', frozenMark:'冰寒印记',
    hunted:'猎物印记', rooted:'纠缠印记', arcaneMark:'奥术印记', charmed:'心智裂痕',
    blighted:'瘟疫缠身', torment:'痛苦印记'
  };
  return map[stateKey] || stateKey || '';
}
function compHealScale(v){
  const scale = (typeof COMPANION_HEAL_SCALE === 'number') ? COMPANION_HEAL_SCALE : 1;
  return v * scale;
}
function companionSkillTipHtml(sk){
  if (!sk) return '';
  const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(sk.name, 18, sk.icon || '✨') : (sk.icon || '✨');
  const lines = [];
  if (sk.type === 'dmg' && sk.mul) { const effMul = sk.mul * ((typeof COMPANION_SKILL_DMG_BONUS === 'number') ? COMPANION_SKILL_DMG_BONUS : 1); lines.push(`${effMul.toFixed(1).replace(/\.0$/,'')}倍伤害`); }
  if (sk.summonCount) lines.push(`召唤 ${sk.summonCount} 个单位助战`);
  if (sk.summonCap) lines.push(`同类召唤物最多保留 ${sk.summonCap} 个`);
  if (sk.summonPower) lines.push(`召唤物强度为随从属性的 ${compPct(sk.summonPower)}%`);
  if (sk.summonDuration) lines.push(`召唤物持续 ${compSecs(sk.summonDuration)}秒`);
  if (sk.alwaysCrit) lines.push('本次必定暴击');
  if (sk.dot || sk.dotPct) lines.push(`每秒造成本次伤害的${compPct(sk.dotPct || 0.12)}%，持续${compSecs(sk.dotMs || 6000)}秒`);
  if (sk.slow) lines.push(`减速 ${compSecs(sk.slowMs || 4000)}秒`);
  if (sk.stun) lines.push(`击晕 ${compSecs(sk.stunMs || 1500)}秒`);
  if (sk.interruptCast) lines.push('命中时可顺带打断读条');
  if (sk.debuff === 'sunder' || /破甲|易伤/.test(sk.name || '')) lines.push(`易伤 ${compSecs(sk.sunderMs || 15000)}秒（普通目标受到伤害+18%，Boss+25%）`);
  if (sk.stateKey) lines.push(`施加 ${compStateName(sk.stateKey)} ${compSecs(sk.stateMs || 9000)}秒`);
  if (sk.splashPct) lines.push(`对其他敌人溅射 ${compPct(sk.splashPct)}% 伤害`);
  if (sk.aoePct) lines.push(`额外波及其他敌人 ${compPct(sk.aoePct)}% 伤害`);
  if (sk.heroAtkPct) lines.push(`额外计入主角攻击的 ${compPct(sk.heroAtkPct)}%`);
  if (sk.extraHitPct) lines.push(`命中后追加 ${compPct(sk.extraHitPct)}% 追击伤害`);
  if (sk.executeBonus) lines.push(`对 ${compPct(sk.executeThreshold || 0.35)}% 以下目标额外 +${compPct(sk.executeBonus)}% 伤害`);
  if (sk.bonusVsBoss) lines.push(`对首领额外 +${compPct(sk.bonusVsBoss)}% 伤害`);
  if (sk.bonusVsDot) lines.push(`对持续伤害目标额外 +${compPct(sk.bonusVsDot)}% 伤害`);
  if (sk.bonusVsSlow) lines.push(`对减速目标额外 +${compPct(sk.bonusVsSlow)}% 伤害`);
  if (sk.bonusVsSunder) lines.push(`对易伤目标额外 +${compPct(sk.bonusVsSunder)}% 伤害`);
  if (sk.bonusVsState) lines.push(`对${compStateName(sk.bonusVsState)}目标额外 +${compPct(sk.bonusStatePct || 0.3)}% 伤害`);
  if (sk.buffAmp?.key) lines.push(`自身处于${compBuffName(sk.buffAmp.key)}时额外 +${compPct(sk.buffAmp.pct || 0)}% 伤害`);
  if (sk.heal) lines.push(`额外回复 ${compPct(compHealScale(sk.heal))}% 最大生命`);
  if (sk.healPct) lines.push(`立即回复 ${compPct(sk.healPct)}% 最大生命`);
  if (sk.shieldPct) lines.push(`施加 ${compPct(sk.shieldPct)}% 最大生命护盾`);
  if (sk.healPctHero) lines.push(`为主角回复 ${compPct(sk.healPctHero)}% 最大生命`);
  if (sk.healPctComp) lines.push(`为随从回复 ${compPct(sk.healPctComp)}% 最大生命`);
  if (sk.shieldPctHero) lines.push(`为主角施加 ${compPct(sk.shieldPctHero)}% 最大生命护盾`);
  if (sk.shieldPctComp) lines.push(`为随从施加 ${compPct(sk.shieldPctComp)}% 最大生命护盾`);
  if (sk.cleanse) lines.push('净化 1 个减益效果');
  if (sk.lifeSteal) lines.push(`按伤害回复 ${compPct(sk.lifeSteal)}% 生命`);
  if (sk.buff) {
    const desc = compBuffDesc(sk.buff);
    lines.push(`${compBuffName(sk.buff)}${desc ? `：${desc}` : ''}`);
  }
  if (sk.duration) lines.push(`持续 ${compSecs(sk.duration)}秒`);
  if (sk.buffTarget === 'hero') lines.push('效果目标：主角');
  else if (sk.buffTarget === 'companion') lines.push('效果目标：随从');
  else if (sk.buffTarget === 'both') lines.push('效果目标：主角和随从');
  else if (sk.healTarget === 'hero') lines.push('治疗目标：主角');
  else if (sk.healTarget === 'companion') lines.push('治疗目标：随从');
  else if (sk.healTarget === 'both') lines.push('治疗目标：主角和随从');
  else if (sk.healTarget === 'smart') lines.push('治疗目标：自动选择血量更危险的一方');
  const mode = sk._awakenSkill ? '觉醒专属技' : sk._signature ? (sk.mode === 'passive' ? '专属被动' : '专属主动') : sk._legendSkill ? '传说技能' : sk._qualitySkill ? '品质战技' : sk._extraSkill ? '特色技能' : sk._coverageSkill ? '战术补强技能' : (sk.type === 'summon' ? '召唤技能' : sk.type === 'buff' ? '辅助技能' : sk.type === 'heal' ? '治疗技能' : '伤害技能');
  const cdSec = (typeof companionEffectiveSkillCdSec === 'function') ? companionEffectiveSkillCdSec(sk) : (sk.cd || 8);
  const cdText = sk.mode === 'passive' ? mode : `${mode} · 冷却 ${String(cdSec).replace(/\.0$/,'')}秒`;
  return `<b>${skillIconHtml} ${sk.name}</b><div>${sk.desc || ''}</div>${lines.map(x=>`<div class="muted">${x}</div>`).join('')}<div class="muted">${cdText}</div>`;
}
function companionCombatSpecialTypeText(spec, tpl){
  const type = spec?.type || '';
  const map = {
    guard: {
      trigger:'主角生命低于 74%；支援位低于 66%；首领战；或启用守护战术时触发。',
      effect:'进入约 6 秒护卫窗口，为主角施加约 5% 最大生命护盾；出战随从额外获得约 8% 最大生命护盾；当前目标易伤 9 秒。'
    },
    barrier: {
      trigger:'主角生命低于 82%；主角带有可净化减益；或首领战时触发。',
      effect:'为主角施加约 7% 最大生命护盾，出战随从获得约 6% 最大生命护盾，并尝试净化 1 个主角减益；部分随从还会附加易伤。'
    },
    rescue: {
      trigger:`主角生命低于 ${tpl?.key === 'anduin' ? '34%' : '54%'}，或主角带有可净化减益时触发。`,
      effect:'立即治疗主角并补护盾，净化 1 个减益。安度因、维伦、阿莱克丝塔萨等救场型随从拥有更高治疗比例。'
    },
    cleanse: {
      trigger:'主角带有可净化减益，或生命低于 76% 时触发。',
      effect:'治疗主角、净化 1 个减益；带召唤标签的随从会额外召唤单位牵制目标。'
    },
    heal: {
      trigger:'主角生命低于 68%，主角受到连续伤害，或首领战进入高压阶段时触发。',
      effect:'立即治疗主角并附带短护盾；治疗型随从会按自身品质、星级和独有性质提高救场量。'
    },
    buff: {
      trigger:'首领战、目标低血，或主角/随从缺少该专属增益时触发。',
      effect:'给主角或出战随从施加短时战斗增益，通常提高攻击、急速、减伤或协同追击效率。'
    },
    dmg: {
      trigger:'首领战、目标低血，或目标已有标记/控制/持续伤害时触发。',
      effect:'造成一次高额专属追击伤害；会吃随从星级、品质、独有性质、老兵特性和支援位倍率。'
    },
    execute: {
      trigger:'目标生命低于 35%；首领战；目标已有控制/持续伤害/标记时触发。',
      effect:'追加斩杀伤害。低血目标会强制暴击并提高伤害上限；部分随从会短暂击晕或进入狂热。'
    },
    mark: {
      trigger:'首领战、目标低血，或目标尚未带有该随从标记时触发。',
      effect:'施加专属标记 9 秒并易伤 9 秒，造成一次追击伤害；带持续伤害标签时会附加 DoT。'
    },
    control: {
      trigger:'首领战，或目标未被减速/击晕时触发。',
      effect:'造成控制追击伤害，减速 5 秒，并短暂击晕目标；带易伤或持续伤害标签时附加对应效果。'
    },
    aoe: {
      trigger:'多目标战斗或首领战时触发。',
      effect:'对当前目标造成范围压制伤害，并按本次伤害溅射其他敌人；通常附加持续伤害，部分技能短暂击晕。'
    },
    dot: {
      trigger:'首领战、目标低血，或目标身上持续伤害不足 2 个时触发。',
      effect:'造成一次追击并附加 8 秒持续伤害，同时减速目标；部分随从会给自身补护盾。'
    },
    summon: {
      trigger:'多目标战斗、首领战，或目标低血时触发。',
      effect:'召唤 1 个单位助战，出战时最多可保留 2 个同类召唤；支援位最多保留 1 个，并附带减速牵制。'
    },
    tempo: {
      trigger:'首领战、协同追击还在较长冷却，或目标低血时触发。',
      effect:'压缩协同追击冷却，为主角补护盾，减速目标并造成一次节奏追击伤害。'
    }
  };
  return map[type] || { trigger:'首领战或目标低血时触发。', effect:'触发该随从的专属战斗效果。' };
}
function companionCombatSpecialTipHtml(tpl, comp, opts){
  const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(tpl?.key) : null;
  if (!spec) return '';
  const typeText = companionCombatSpecialTypeText(spec, tpl);
  const cdMs = (typeof companionSpecialCooldownMs === 'function' && comp) ? companionSpecialCooldownMs(tpl, comp, !!opts?.support) : (spec.cd || 30000);
  const baseCd = Math.round((spec.cd || 30000) / 1000);
  const effCd = Math.round(cdMs / 1000);
  const supportPower = (typeof COMPANION_SUPPORT_POWER === 'number') ? COMPANION_SUPPORT_POWER : 0.42;
  const veteran = (typeof companionVeteranInfo === 'function' && comp) ? companionVeteranInfo(tpl, comp) : null;
  const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(tpl) : null;
  const tags = (spec.tags || []).map(tag => companionDungeonTagLabel(tag)).join(' / ');
  const state = opts?.state ? `<div style="margin-top:4px;color:#fcd34d">当前状态: ${opts.state.ready ? '就绪' : `冷却 ${Math.ceil((opts.state.leftMs || 0) / 1000)} 秒`}</div>` : '';
  const scaling = [
    `基础冷却 ${baseCd} 秒${comp ? ` · 当前冷却约 ${effCd} 秒` : ''}`,
    `支援位强度约为出战的 ${Math.round(supportPower * 100)}%,且支援冷却更长`,
    '护盾/治疗/伤害会继续受到战术、独有性质、老兵特性和支援位倍率影响'
  ];
  if (veteran) scaling.push(`${veteran.icon || '🎖️'} ${veteran.name}: ${veteran.desc}`);
  if (unique) scaling.push(`${unique.icon || '✦'} ${unique.name}: ${unique.desc}`);
  return `<b>${spec.icon || '🌟'} ${tipAttrText(spec.name || '专属战斗')}</b>
    <div>${tipAttrText(spec.desc || '')}</div>
    <div style="margin-top:5px;color:#fde68a">触发条件</div>
    <div class="muted">${tipAttrText(typeText.trigger)}</div>
    <div style="margin-top:5px;color:#93c5fd">实际效果</div>
    <div class="muted">${tipAttrText(typeText.effect)}</div>
    <div style="margin-top:5px;color:#c4b5fd">规则</div>
    ${scaling.map(x => `<div class="muted">${tipAttrText(x)}</div>`).join('')}
    ${tags ? `<div class="muted">定位标签: ${tipAttrText(tags)}</div>` : ''}
    ${state}`;
}
function companionCombatSpecialLineHtml(tpl, comp, opts){
  const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(tpl?.key) : null;
  if (!spec) return '';
  const tip = companionTipAttr(companionCombatSpecialTipHtml(tpl, comp, opts));
  const extra = opts?.extra ? ` · ${tipAttrText(opts.extra)}` : '';
  return `<div class="${opts?.className || 'muted'} comp-tip" data-tip="${tip}" style="${opts?.style || 'font-size:10px;color:#fde68a'}">专属战斗: ${spec.icon || '🌟'} ${tipAttrText(spec.name)}${extra}</div>`;
}
/* 随从技能 → 可悬浮小图标(指向看描述) */
function compSkillChips(tpl, comp){
  const skills = ((tpl&&tpl.skills)||[]).slice();
  if (tpl?.signature) skills.push(Object.assign({_signature:true}, tpl.signature));
  const awakenSkill = (typeof companionAwakenSkill === 'function') ? companionAwakenSkill(tpl, comp) : null;
  if (awakenSkill) skills.push(awakenSkill);
  return skills.map(s=>{
    const tip = companionTipAttr(companionSkillTipHtml(s));
    const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(s.name, 16, s.icon) : s.icon;
    return `<span class="comp-skill${s._signature?' sig':''}${s._extraSkill?' extra':''}${s._coverageSkill?' coverage':''}${s._qualitySkill?' quality':''}${s._legendSkill?' legend':''}${s._awakenSkill?' awaken':''}" data-tip="${tip}">${skillIconHtml}<span class="cs-name">${s.name}</span></span>`;
  }).join('');
}
const COMPANION_FILTER_DEFAULTS = { ownership:'all', target:'all', quality:'all', role:'all', trait:'all', bond:'all', query:'', sort:'quality' };
let companionFilters = Object.assign({}, COMPANION_FILTER_DEFAULTS);
let companionDetailKey = '';
let companionSheetTab = 'roster';
const COMPANION_SHEET_TABS = [
  { key:'roster', label:'名册', icon:'🐾' },
  { key:'draw', label:'抽取', icon:'🎲' },
  { key:'combat', label:'作战', icon:'⚔️' },
  { key:'bond', label:'羁绊', icon:'⚜️' },
  { key:'mission', label:'派遣', icon:'🗺️' },
];
const COMPANION_SORT_OPTIONS = [
  { value:'quality', label:'品质' },
  { value:'stars', label:'星级' },
  { value:'upgrade', label:'可升星' },
  { value:'role', label:'定位' },
  { value:'name', label:'名称' },
];
const COMPANION_QUALITY_ORDER = { orange:0, purple:1, blue:2, green:3, white:4 };
const COMPANION_ROLE_ORDER = { tank:0, heal:1, dps:2 };
const COMPANION_ROLE_META = {
  tank: { label:'坦克', desc:'偏防御与承伤，定位加成会给主角提供生命、防御或全能类生存收益。' },
  heal: { label:'辅助', desc:'偏治疗、护盾、增益与续航，定位加成通常提高循环稳定性或持续作战能力。' },
  dps: { label:'输出', desc:'偏直接伤害、爆发和处决，定位加成主要提高攻击、暴击或伤害效率。' },
};
const COMPANION_TRAIT_META = {
  summon: { label:'召唤', tone:'summon', desc:'拥有召唤物或召唤类技能，适合拉长战斗、填补输出窗口。' },
  heal: { label:'治疗', tone:'heal', desc:'拥有回复生命的技能，能救主角、救随从，或自动选择更危险的目标。' },
  support: { label:'辅助', tone:'support', desc:'拥有护盾、增益或净化效果，用来稳定节奏、抵消减益和提高爆发窗口。' },
  control: { label:'控制', tone:'control', desc:'拥有减速、击晕、易伤、状态标记等控场效果，可延缓敌人或制造增伤条件。' },
};
function companionSkillPool(tpl, comp){
  const skills = ((tpl&&tpl.skills)||[]).slice();
  if (tpl?.signature) skills.push(Object.assign({_signature:true}, tpl.signature));
  const awakenSkill = (typeof companionAwakenSkill === 'function') ? companionAwakenSkill(tpl, comp) : null;
  if (awakenSkill) skills.push(awakenSkill);
  return skills.filter(Boolean);
}
function companionSkillEffectTags(sk){
  if (!sk) return [];
  const tags = [];
  const add = (label, tip) => tags.push({ label, tip });
  if (sk.type === 'summon' || sk.summonCount) add('召唤', '制造额外助战单位，适合补输出窗口和拉长战斗。');
  if (sk.type === 'dmg' || sk.mul || sk.alwaysCrit || sk.executeBonus || sk.bonusVsBoss) add('伤害', '直接造成伤害；倍率、暴击、处决和首领增伤会写在技能说明中。');
  if (sk.dot || sk.dotPct) add('持续伤害', '给目标挂持续伤害，后续每秒造成额外伤害。');
  if (sk.stun || sk.slow || sk.interruptCast || sk.silence || sk.cripple || sk.weaken || sk.sunder || sk.debuff === 'sunder' || sk.stateKey) add('控制', '减速、击晕、打断读条或状态标记等效果，可拖慢敌人或制造后续增伤条件。');
  if (sk.type === 'heal' || sk.heal || sk.healPct || sk.healPctHero || sk.healPctComp) add('治疗', '回复主角、随从或自动选择更危险的一方。');
  if (sk.type === 'buff' || sk.buff || sk.shieldPct || sk.shieldPctHero || sk.shieldPctComp || sk.cleanse) add('辅助', '提供护盾、增益或净化，偏向稳定节奏与爆发窗口。');
  if (sk.mode === 'passive') add('被动', '无需主动释放，满足条件后按规则持续生效。');
  if (sk._signature) add('专属', '该随从独有技能，会随详情和悬浮说明一起展示。');
  return tags;
}
function companionSkillEffectTagsHtml(sk){
  const tags = companionSkillEffectTags(sk);
  if (!tags.length) return '';
  return `<div class="comp-detail-effect-tags">${tags.map(tag => `<span class="comp-effect-tag comp-tip" data-tip="${companionTipAttr(`<b>${tag.label}</b><br>${tag.tip}`)}">${tag.label}</span>`).join('')}</div>`;
}
function companionTraitFlags(tpl){
  const flags = { summon:false, heal:false, support:false, control:false };
  for (const sk of companionSkillPool(tpl)) {
    if (sk.type === 'summon' || sk.summonCount) flags.summon = true;
    if (sk.type === 'heal' || sk.heal || sk.healPct || sk.healPctHero || sk.healPctComp) flags.heal = true;
    if (sk.type === 'buff' || sk.buff || sk.shieldPct || sk.shieldPctHero || sk.shieldPctComp || sk.cleanse) flags.support = true;
    if (sk.stun || sk.slow || sk.interruptCast || sk.silence || sk.cripple || sk.weaken || sk.sunder || sk.debuff === 'sunder' || sk.stateKey) flags.control = true;
  }
  return flags;
}
function companionRoleLabel(role){
  return COMPANION_ROLE_META[role]?.label || '输出';
}
function companionSortLabel(value){
  return COMPANION_SORT_OPTIONS.find(opt => opt.value === value)?.label || '品质';
}
function companionEntryName(entry){
  return entry?.tpl?.name || entry?.tpl?.key || '';
}
function companionNameCompare(a, b){
  return companionEntryName(a).localeCompare(companionEntryName(b), 'zh-Hans-CN');
}
function companionQualityCompare(a, b){
  const aq = COMPANION_QUALITY_ORDER[a?.quality || compQuality(a?.tpl).key] ?? 99;
  const bq = COMPANION_QUALITY_ORDER[b?.quality || compQuality(b?.tpl).key] ?? 99;
  return (aq - bq) || (((b?.owned?.stars) || 0) - ((a?.owned?.stars) || 0)) || companionNameCompare(a, b);
}
function companionUpgradeScore(entry){
  if (!entry?.isOwned || !entry.owned) return -1;
  const cost = getUpgradeCost(entry.owned);
  if (cost.maxed) return -0.5;
  const progress = cost.need ? Math.min(1, cost.have / cost.need) : 0;
  return (cost.have >= cost.need ? 2 : 0) + progress;
}
function companionEntryCompare(a, b, sortValue){
  const sort = sortValue || companionFilters.sort || 'quality';
  if (sort === 'name') return companionNameCompare(a, b) || companionQualityCompare(a, b);
  if (sort === 'stars') {
    return (((b?.owned?.stars) || 0) - ((a?.owned?.stars) || 0)) || companionQualityCompare(a, b);
  }
  if (sort === 'upgrade') {
    return (companionUpgradeScore(b) - companionUpgradeScore(a)) || companionQualityCompare(a, b);
  }
  if (sort === 'role') {
    return ((COMPANION_ROLE_ORDER[a?.tpl?.role] ?? 9) - (COMPANION_ROLE_ORDER[b?.tpl?.role] ?? 9)) || companionQualityCompare(a, b);
  }
  return companionQualityCompare(a, b);
}
function companionTipAttr(html){
  return tipAttrText(html);
}
function companionRoleTipHtml(role){
  const meta = COMPANION_ROLE_META[role] || COMPANION_ROLE_META.dps;
  const bonus = Object.entries((typeof ROLE_BONUS === 'object' && ROLE_BONUS[role]) || {}).map(([k, v]) => (typeof fmtMod === 'function') ? fmtMod(k, v) : `${k}+${v}`).join(' ');
  return `<b>定位：${tipAttrText(meta.label)}</b><br>${tipAttrText(meta.desc)}${bonus ? `<br><span class="muted">出战定位加成：${tipAttrText(bonus)}</span>` : ''}`;
}
function companionTraitTipHtml(key){
  const meta = COMPANION_TRAIT_META[key];
  if (!meta) return '';
  return `<b>特性：${tipAttrText(meta.label)}</b><br>${tipAttrText(meta.desc)}`;
}
function companionQualityTipHtml(q){
  if (!q) return '';
  const skillText = q.skills ? `${q.skills} 个基础主动技能` : '随从技能数量随模板决定';
  const req = (typeof companionQualityUnlockLevel === 'function') ? companionQualityUnlockLevel(q.key) : 1;
  const unlockText = req > 1 ? `${req}级后可出战/支援` : '1级即可出战/支援';
  return `<b>品质：${tipAttrText(q.name)}</b><br>决定随从基础倍率、抽取权重和升星消耗。<br><span class="muted">${tipAttrText(skillText)} · 抽取权重 ${q.weight ?? '-'} · ${tipAttrText(unlockText)}</span>`;
}
function companionUseGateInfo(tpl){
  return (typeof companionUseGate === 'function') ? companionUseGate(tpl) : { allowed:true, reqLevel:1, qName:compQuality(tpl).name, text:'' };
}
function companionUseLockNoteHtml(tpl){
  const gate = companionUseGateInfo(tpl);
  if (gate.allowed && (gate.scalePct == null || gate.scalePct >= 100)) return '';
  return `<div class="comp-use-lock-note">⚡ ${tipAttrText(gate.text)}</div>`;
}
function companionUseTitle(tpl){
  const gate = companionUseGateInfo(tpl);
  return (gate.allowed && (gate.scalePct == null || gate.scalePct >= 100)) ? '出战' : gate.text;
}
function companionBadge(label, tone, tip){
  const tipAttr = tip ? ` data-tip="${companionTipAttr(tip)}"` : '';
  return `<span class="comp-badge comp-tip is-${tone}"${tipAttr}>${label}</span>`;
}
function companionMetaBadges(tpl){
  if (!tpl) return '';
  const q = compQuality(tpl);
  const traits = companionTraitFlags(tpl);
  const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(tpl) : null;
  const badges = [
    companionBadge(q.name, `quality-${q.key}`, companionQualityTipHtml(q)),
    companionBadge(companionRoleLabel(tpl.role), tpl.role || 'dps', companionRoleTipHtml(tpl.role)),
  ];
  const gate = companionUseGateInfo(tpl);
  if (gate.allowed && gate.scalePct != null && gate.scalePct < 100) badges.push(companionBadge(`提前出战 ${gate.scalePct}%`, 'locked', `<b>提前出战</b><br>${tipAttrText(gate.text)}`));
  else if (!gate.allowed) badges.push(companionBadge(`${gate.reqLevel}级解锁`, 'locked', `<b>等级封印</b><br>${tipAttrText(gate.text)}`));
  if (unique) badges.push(companionBadge(unique.name, 'unique', `<b>${tipAttrText(unique.icon || '✦')} ${tipAttrText(unique.name)}</b><br>${tipAttrText(unique.desc || '')}${typeof companionUniqueTraitSummary === 'function' ? `<br><span class="muted">${tipAttrText(companionUniqueTraitSummary(tpl) || '')}</span>` : ''}`));
  for (const [key, meta] of Object.entries(COMPANION_TRAIT_META)) {
    if (traits[key]) badges.push(companionBadge(meta.label, meta.tone, companionTraitTipHtml(key)));
  }
  return `<div class="comp-card-tags">${badges.join('')}</div>`;
}
function companionQualityBattleTarget(tpl){
  const q = compQuality(tpl);
  const dps = { white:40, green:60, blue:80, purple:100, orange:140 };
  const support = { white:22, green:32, blue:44, purple:58, orange:78 };
  const tank = { white:26, green:38, blue:52, purple:68, orange:92 };
  const table = tpl?.role === 'dps' ? dps : tpl?.role === 'tank' ? tank : support;
  return table[q.key] || 40;
}
function companionQualitySkillCount(tpl){
  return (tpl?.skills || []).filter(sk => sk && sk._qualitySkill).length;
}
function companionCombatSummaryHtml(tpl, comp, options){
  if(!tpl) return '';
  const q = compQuality(tpl);
  const target = companionQualityBattleTarget(tpl);
  const qSkills = companionQualitySkillCount(tpl);
  const totalSkills = (typeof companionSkillPool === 'function') ? companionSkillPool(tpl, comp).length : ((tpl.skills || []).length + (tpl.signature ? 1 : 0));
  const awakened = comp && typeof companionIsAwakened === 'function' && companionIsAwakened(comp);
  let atkText = '';
  if(comp && typeof computeCompanionTemplateStats === 'function' && state?.hero?.atk){
    const st = computeCompanionTemplateStats(comp, tpl, { ignoreDungeon:true });
    if(st) atkText = ` · 当前攻击 ${Math.round((st.atk / Math.max(1, state.hero.atk || 1)) * 100)}%`;
  }
  const roleText = tpl.role === 'dps' ? '输出目标' : tpl.role === 'tank' ? '坦克输出参考' : '辅助输出参考';
  const compact = options?.compact;
  return `<div class="comp-combat-summary ${awakened ? 'awakened' : ''}">
    <span><b>${roleText}</b>${target}%${atkText}</span>
    <span>${(q.key === 'orange' && companionLegendSkill(tpl)) ? `传说技 +1` : `${q.name}战技 +${qSkills}`} · 技能 ${totalSkills}</span>
    <span>${awakened ? '觉醒已生效' : '5星可觉醒跃迁'}</span>
    ${compact ? '' : `<em>${tpl.role === 'dps' ? '输出随从按品质常驻压过主角,觉醒后进入主战力档位。' : '非输出定位也会通过护盾、治疗、控制和战技补足价值。'}</em>`}
    ${comp ? `<div class="comp-affinity-line">❤️ 好感度 Lv.${(typeof companionAffinityLevel==='function')?companionAffinityLevel(comp):1}${(typeof companionAffinityPoints==='function')?` <small>(${companionAffinityPoints(comp)}/${companionAffinityNextAt((typeof companionAffinityLevel==='function')?companionAffinityLevel(comp):1)})</small>`:''} · 每级参战属性+2%</div>` : ''}
  </div>`;
}
function buildCompanionEntries(){
  const ownedMap = new Map();
  const wished = new Set(companionWishlistKeys());
  const activeComp = (typeof getActiveCompanion === 'function') ? getActiveCompanion() : null;
  (state.companions || []).forEach((comp, idx) => ownedMap.set(comp.key, { comp, idx }));
  return (COMPANIONS || []).map(tpl => {
    const owned = ownedMap.get(tpl.key);
    return {
      tpl,
      owned: owned?.comp || null,
      idx: owned?.idx ?? -1,
      isOwned: !!owned,
      isActive: !!owned && !!activeComp && activeComp.key === tpl.key && owned.idx === state.activeCompanion,
      isWished: wished.has(tpl.key),
      quality: compQuality(tpl).key,
      traits: companionTraitFlags(tpl),
    };
  });
}
function companionWishlistKeys(){
  if (!Array.isArray(state.companionWishlist)) state.companionWishlist = [];
  const valid = new Set((COMPANIONS || []).map(tpl => tpl.key));
  state.companionWishlist = Array.from(new Set(state.companionWishlist.filter(key => valid.has(key))));
  return state.companionWishlist;
}
function companionIsWishlisted(key){
  return companionWishlistKeys().includes(key);
}
function companionWishlistMarkDirty(){
  if (typeof markDirty === 'function') markDirty('companion');
  if (typeof saveState === 'function') saveState();
}
function companionToggleWishlist(key){
  if (!key || !(COMPANIONS || []).some(tpl => tpl.key === key)) return;
  const list = companionWishlistKeys();
  if (list.includes(key)) state.companionWishlist = list.filter(item => item !== key);
  else state.companionWishlist = list.concat(key);
  companionWishlistMarkDirty();
  renderCompanion();
}
function companionClearWishlist(){
  state.companionWishlist = [];
  if (companionFilters.target === 'wished') companionFilters.target = 'all';
  companionWishlistMarkDirty();
  renderCompanion();
}
function companionBondId(bond) {
  if (typeof COMPANION_BONDS === 'undefined') return 'all';
  const idx = COMPANION_BONDS.indexOf(bond);
  return idx >= 0 ? String(idx) : 'all';
}
function companionBondById(id) {
  if (typeof COMPANION_BONDS === 'undefined' || id === 'all') return null;
  const idx = parseInt(id, 10);
  return Number.isFinite(idx) ? COMPANION_BONDS[idx] || null : null;
}
function companionBondMissingKeys(bond, entries) {
  if (!bond) return [];
  const ownedKeys = new Set((entries || buildCompanionEntries()).filter(entry => entry.isOwned).map(entry => entry.tpl.key));
  return bond.keys.filter(key => !ownedKeys.has(key));
}
function companionSearchText(entry) {
  const tpl = entry?.tpl;
  if (!tpl) return '';
  const q = compQuality(tpl);
  const traits = companionTraitFlags(tpl);
  const traitText = Object.entries(COMPANION_TRAIT_META).filter(([key]) => traits[key]).map(([, meta]) => meta.label).join(' ');
  const skills = companionSkillPool(tpl).map(sk => `${sk.name || ''} ${sk.desc || ''}`).join(' ');
  const bonds = (typeof COMPANION_BONDS !== 'undefined' ? COMPANION_BONDS : []).filter(bond => bond.keys.includes(tpl.key)).map(bond => `${bond.name} ${bond.desc || ''}`).join(' ');
  const targetText = entry?.isWished ? '收藏目标 愿望单 追踪目标' : '';
  return `${tpl.name || ''} ${tpl.key || ''} ${tpl.desc || ''} ${q.name || ''} ${companionRoleLabel(tpl.role)} ${traitText} ${skills} ${bonds} ${targetText}`.toLowerCase();
}
function companionMatchesFilters(entry, filters){
  if (filters.ownership === 'owned' && !entry.isOwned) return false;
  if (filters.ownership === 'missing' && entry.isOwned) return false;
  if (filters.target === 'wished' && !entry.isWished) return false;
  if (filters.quality !== 'all' && entry.quality !== filters.quality) return false;
  if (filters.role !== 'all' && entry.tpl.role !== filters.role) return false;
  if (filters.trait !== 'all' && !entry.traits[filters.trait]) return false;
  const query = String(filters.query || '').trim().toLowerCase();
  if (query && !companionSearchText(entry).includes(query)) return false;
  if (filters.bond !== 'all') {
    const bond = companionBondById(filters.bond);
    if (!bond) return false;
    const missing = companionBondMissingKeys(bond);
    const targetKeys = missing.length ? missing : bond.keys;
    if (!targetKeys.includes(entry.tpl.key)) return false;
  }
  return true;
}
function companionFilterCount(entries, group, value){
  const next = Object.assign({}, companionFilters, { [group]: value });
  return entries.filter(entry => companionMatchesFilters(entry, next)).length;
}
function companionFilterRow(entries, group, label, options){
  const chips = options.map(opt => {
    const count = companionFilterCount(entries, group, opt.value);
    const active = companionFilters[group] === opt.value;
    return `<button class="comp-filter-chip${active?' active':''}" data-action="compfilter" data-group="${group}" data-value="${opt.value}">${opt.label}<span>${count}</span></button>`;
  }).join('');
  return `<div class="comp-filter-row"><span class="comp-filter-label">${label}</span><div class="comp-filter-chips">${chips}</div></div>`;
}
function companionFilterSummaryText(){
  const labels = [];
  if (companionFilters.ownership === 'owned') labels.push('已拥有');
  else if (companionFilters.ownership === 'missing') labels.push('未获得');
  if (companionFilters.target === 'wished') labels.push('收藏目标');
  if (companionFilters.quality !== 'all') labels.push({ white:'白色', green:'绿色', blue:'蓝色', purple:'紫色', orange:'橙色' }[companionFilters.quality] || companionFilters.quality);
  if (companionFilters.role !== 'all') labels.push(companionRoleLabel(companionFilters.role));
  if (companionFilters.trait !== 'all') labels.push(COMPANION_TRAIT_META[companionFilters.trait]?.label || companionFilters.trait);
  const bond = companionBondById(companionFilters.bond);
  if (bond) labels.push(`羁绊:${bond.name}`);
  if (companionFilters.query) labels.push(`搜索:${companionFilters.query}`);
  if (companionFilters.sort !== COMPANION_FILTER_DEFAULTS.sort) labels.push(`排序:${companionSortLabel(companionFilters.sort)}`);
  return labels.length ? labels.join(' / ') : '全部随从';
}
function companionSortRow(){
  const chips = COMPANION_SORT_OPTIONS.map(opt => {
    const active = companionFilters.sort === opt.value;
    return `<button class="comp-filter-chip comp-sort-chip${active?' active':''}" data-action="compsort" data-value="${opt.value}">${opt.label}</button>`;
  }).join('');
  return `<div class="comp-filter-row comp-sort-row"><span class="comp-filter-label">排序</span><div class="comp-filter-chips">${chips}</div></div>`;
}
function companionFilterPanelHtml(entries){
  const trackedBond = companionBondById(companionFilters.bond);
  const trackedMissing = trackedBond ? companionBondMissingKeys(trackedBond, entries) : [];
  const trackedNames = trackedMissing.map(key => COMPANIONS.find(c => c.key === key)?.name || key).join('、');
  const searchValue = tipAttrText(companionFilters.query || '');
  return `<div class="comp-filter-panel">
    <div class="comp-filter-head">
      <div>
        <div style="font-weight:700">分类标签</div>
        <div class="comp-filter-summary">当前筛选: ${companionFilterSummaryText()}</div>
      </div>
      <button class="comp-filter-reset" data-action="compresetfilter">重置筛选</button>
    </div>
    ${trackedBond ? `<div class="comp-filter-bond">
      <div><b>⚜️ 正在追踪: ${tipAttrText(trackedBond.name)}</b><span>${trackedMissing.length ? `缺 ${trackedMissing.length} 名` : '已完成'}</span></div>
      <div class="muted">${trackedMissing.length ? `缺口: ${tipAttrText(trackedNames)}` : '这条羁绊已激活,列表改为显示全部成员。'}</div>
      <button data-action="clearcompbond">取消追踪</button>
    </div>` : ''}
    <div class="comp-search-row">
      <input id="companion-search" data-action="compsearch" value="${searchValue}" placeholder="搜索随从、技能、羁绊…" autocomplete="off">
      ${companionFilters.query ? '<button data-action="clearcompsearch">清空</button>' : ''}
    </div>
    ${companionFilterRow(entries, 'ownership', '收集', [
      { value:'all', label:'全部' },
      { value:'owned', label:'已拥有' },
      { value:'missing', label:'未获得' },
    ])}
    ${companionFilterRow(entries, 'target', '目标', [
      { value:'all', label:'全部' },
      { value:'wished', label:'收藏目标' },
    ])}
    ${companionFilterRow(entries, 'quality', '品质', [
      { value:'all', label:'全部' },
      { value:'orange', label:'橙' },
      { value:'purple', label:'紫' },
      { value:'blue', label:'蓝' },
      { value:'green', label:'绿' },
      { value:'white', label:'白' },
    ])}
    ${companionFilterRow(entries, 'role', '定位', [
      { value:'all', label:'全部' },
      { value:'tank', label:'坦克' },
      { value:'heal', label:'辅助' },
      { value:'dps', label:'输出' },
    ])}
    ${companionFilterRow(entries, 'trait', '特性', [
      { value:'all', label:'全部' },
      { value:'summon', label:'召唤' },
      { value:'heal', label:'治疗' },
      { value:'support', label:'辅助' },
      { value:'control', label:'控制' },
    ])}
    ${companionSortRow()}
  </div>`;
}
function companionGlossaryPanelHtml(){
  const roleCards = Object.entries(COMPANION_ROLE_META).map(([key, meta]) => {
    const tip = companionRoleTipHtml(key);
    return `<span class="comp-glossary-chip comp-tip role-${key}" data-tip="${companionTipAttr(tip)}">${meta.label}</span>`;
  }).join('');
  const traitCards = Object.entries(COMPANION_TRAIT_META).map(([key, meta]) =>
    `<span class="comp-glossary-chip comp-tip trait-${key}" data-tip="${companionTipAttr(companionTraitTipHtml(key))}">${meta.label}</span>`
  ).join('');
  return `<div class="comp-glossary-panel">
    <div class="comp-glossary-head">
      <b>随从术语速查</b>
      <span>悬浮或点按标签查看效果</span>
    </div>
    <div class="comp-glossary-row"><span>定位</span><div>${roleCards}</div></div>
    <div class="comp-glossary-row"><span>特性</span><div>${traitCards}</div></div>
    <div class="comp-glossary-note">详情面板会把技能拆成伤害、控制、治疗、辅助等效果标签；升星只提高随从成长与专属加成，不改变这里的规则文字。</div>
  </div>`;
}
function companionWishlistPanelHtml(entries){
  const list = companionWishlistKeys();
  const entryMap = new Map((entries || buildCompanionEntries()).map(entry => [entry.tpl.key, entry]));
  const wishlistEntries = list.map(key => entryMap.get(key)).filter(Boolean);
  const ready = wishlistEntries.filter(entry => entry.isOwned && (() => {
    const cost = getUpgradeCost(entry.owned);
    return !cost.maxed && cost.have >= cost.need;
  })()).length;
  const cards = list.slice(0, 8).map(key => {
    const entry = entryMap.get(key);
    const tpl = entry?.tpl || COMPANIONS.find(c => c.key === key);
    if (!tpl) return '';
    const q = compQuality(tpl);
    const plan = companionWishlistPlan(entry, entries);
    return `<div class="comp-wishlist-chip ${plan.tone}">
      <div class="comp-wishlist-main">
        ${companionIconHtml(tpl, 14)} <b class="${q.cls}">${tipAttrText(tpl.name)}</b><em>${tipAttrText(plan.status)}</em>
      </div>
      <div class="comp-wishlist-progress"><i style="width:${plan.pct}%"></i></div>
      <div class="comp-wishlist-note">${tipAttrText(plan.note)}</div>
      <div class="comp-wishlist-note">${tipAttrText(plan.bondText)}</div>
      <div class="comp-wishlist-actions">
        <button data-action="compdetail" data-key="${tpl.key}">查看</button>
        <button data-action="compwish" data-key="${tpl.key}">×</button>
      </div>
    </div>`;
  }).join('');
  const missing = list.filter(key => !entryMap.get(key)?.isOwned).length;
  const owned = list.length - missing;
  const overflow = list.length > 8 ? `<span class="comp-wishlist-more">+${list.length - 8}</span>` : '';
  return `<div class="comp-wishlist-panel">
    <div class="comp-wishlist-head">
      <div><b>收藏目标</b><span>${list.length ? `${list.length} 个目标 · ${owned} 已拥有 · ${missing} 未获得 · ${ready} 可升星` : '用于追踪想抽取或想培养的随从'}</span></div>
      ${list.length ? '<button data-action="compclearwish">清空目标</button>' : ''}
    </div>
    ${list.length ? `<div class="comp-wishlist-list">${cards}${overflow}</div>` : '<div class="muted">在随从卡片或详情里点“加入目标”，再用筛选里的“收藏目标”查看。</div>'}
  </div>`;
}
function companionWishlistBondText(tpl, entries){
  if (!tpl || typeof COMPANION_BONDS === 'undefined') return '暂无相关羁绊';
  const bonds = COMPANION_BONDS.filter(bond => bond.keys.includes(tpl.key));
  if (!bonds.length) return '暂无相关羁绊';
  const active = bonds.filter(bond => companionBondMissingKeys(bond, entries).length === 0).length;
  const nearest = bonds
    .map(bond => ({ bond, missing: companionBondMissingKeys(bond, entries) }))
    .filter(item => item.missing.length)
    .sort((a, b) => a.missing.length - b.missing.length)[0];
  if (!nearest) return `羁绊 ${active}/${bonds.length} 已激活`;
  const names = nearest.missing.slice(0, 2).map(key => COMPANIONS.find(c => c.key === key)?.name || key).join('、');
  return `羁绊 ${active}/${bonds.length} · 最近缺 ${names}${nearest.missing.length > 2 ? ` 等${nearest.missing.length}名` : ''}`;
}
function companionWishlistPlan(entry, entries){
  const tpl = entry?.tpl;
  if (!tpl) return { tone:'missing', pct:0, status:'目标异常', note:'该目标已不在随从表中', bondText:'暂无相关羁绊' };
  const q = compQuality(tpl);
  const bondText = companionWishlistBondText(tpl, entries);
  if (!entry.isOwned) {
    return { tone:'missing', pct:8, status:'未获得', note:`未获得 · 继续抽取${q.name}池`, bondText };
  }
  const cost = getUpgradeCost(entry.owned);
  if (cost.maxed) return { tone:'done', pct:100, status:`${entry.owned.stars || 5}星满星`, note:'培养完成，可保留为出战或派遣核心', bondText };
  const pct = Math.max(8, Math.min(100, Math.round((cost.have / Math.max(1, cost.need)) * 100)));
  if (cost.have >= cost.need) return { tone:'ready', pct, status:`${entry.owned.stars || 1}星可升`, note:`可升星 · ${cost.have}/${cost.need} 精华已备齐`, bondText };
  return { tone:'owned', pct, status:`${entry.owned.stars || 1}星培养中`, note:`还差 ${cost.need - cost.have} 精华 · 当前 ${cost.have}/${cost.need}`, bondText };
}
