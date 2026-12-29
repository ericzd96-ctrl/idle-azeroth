/* render/tooltips.js — 图标、增益条、单位与首领悬浮说明 */
function statusIconHtml(name, symbol, size) {
  if (typeof statusIcon === 'function') return statusIcon(name, symbol, size || 16, symbol || name || '');
  return symbol || name || '';
}
function symbolIconHtml(symbol, size, label, fallback) {
  if (typeof symbolIcon === 'function') return symbolIcon(symbol, size || 16, label || symbol || '', fallback || '');
  return symbol || fallback || label || '';
}
function skillVisualFallback(sk) {
  return (sk && (sk.iconName || sk.icon)) || 'spell_holy_powerinfusion';
}
function companionIconHtml(tpl, size) {
  if (!tpl) return '';
  const fallback = tpl.iconName || tpl.emoji || 'ability_hunter_pet_wolf';
  if (typeof entityIcon === 'function') return entityIcon(tpl.name, size || 18, fallback);
  return tpl.emoji || '';
}


function bossDisplayHealMult() {
  return (typeof BOSS_SKILL_HEAL_MULT === 'number' && BOSS_SKILL_HEAL_MULT > 0) ? BOSS_SKILL_HEAL_MULT : 1;
}
function scaledBossHealPortion(v) {
  return (v || 0) * bossDisplayHealMult();
}
function scaledBossDesc(desc, s) {
  let text = desc || '';
  const pick = (raw) => compPct(scaledBossHealPortion(raw));
  if (s?.healPct) {
    const pct = pick(s.healPct);
    text = text.replace(/(恢复|回复|立即回复)(\d+(?:\.\d+)?)%/u, (_, lead) => `${lead}${pct}%`);
  }
  if (s?.type === 'heal' && s?.heal) {
    const pct = pick(s.heal);
    text = text.replace(/(恢复|回复|立即回复)(\d+(?:\.\d+)?)%/u, (_, lead) => `${lead}${pct}%`);
  }
  return text;
}
function effectDurationText(value, fallbackMs) {
  const raw = (value === true || value == null) ? fallbackMs : value;
  const ms = raw > 100 ? raw : raw * 1000;
  const sec = Math.max(0, ms / 1000);
  return `${Number.isInteger(sec) ? sec.toFixed(0) : sec.toFixed(1)}秒`;
}
function effectTags(s, opts) {
  const cfg = opts || {};
  if (!s) return [];
  const heal = cfg.bossScaledHeal ? scaledBossHealPortion(s.heal || 0) : (s.heal || 0);
  const healPct = cfg.bossScaledHeal ? scaledBossHealPortion(s.healPct || 0) : (s.healPct || 0);
  const t = [];
  if (s.aoe) t.push(`${statusIconHtml('易爆', '💥', 13)}范围伤害`);
  if (s.stun) t.push(`${statusIconHtml('眩晕', '💫', 13)}眩晕${effectDurationText(s.stun, s.stunMs || 2000)}`);
  if (s.slow) t.push(`${statusIconHtml('减速', '❄️', 13)}减速${effectDurationText(s.slowMs || true, 5000)}`);
  if (s.dot || s.dotSkill) t.push(`${statusIconHtml('灼烧/中毒', '☠️', 13)}持续伤害${effectDurationText(s.dotSecs || s.dotMs || true, (s.dotSecs || 6) * 1000)}`);
  if (s.weaken) t.push(`${statusIconHtml('虚弱', '💔', 13)}削弱${effectDurationText(s.weakenMs || true, 5000)}`);
  if (s.sunder) t.push(`${statusIconHtml('易伤', '🩸', 13)}易伤${effectDurationText(s.sunderMs || true, 5000)}`);
  if (s.spdBuff) t.push(`${statusIconHtml('急速', '⚡', 13)}自加速${effectDurationText(s.spdBuffSecs || true, 8000)}`);
  if (heal) t.push(`${statusIconHtml('治疗', '💚', 13)}恢复${Math.round(heal*100)}%生命`);
  if (healPct) t.push(`${statusIconHtml('治疗', '💚', 13)}恢复${Math.round(healPct*100)}%生命`);
  if (s.atkBuffSecs) t.push(`${statusIconHtml('战斗怒吼', '📯', 13)}攻击提高${Math.round(s.atkBuffPct||30)}% · ${effectDurationText(s.atkBuffSecs, 8000)}`);
  if (s.defBuffSecs) t.push(`${statusIconHtml('护盾', '🪨', 13)}防御提高${Math.round(s.defBuffPct||35)}% · ${effectDurationText(s.defBuffSecs, 8000)}`);
  if (s.drBuffSecs) t.push(`${statusIconHtml('减伤', '🛡️', 13)}减伤提高${Math.round((s.drBuffPct||0.25)*100)}% · ${effectDurationText(s.drBuffSecs, 8000)}`);
  if (s.shieldPct) t.push(`${statusIconHtml('护体屏障', '🔮', 13)}护盾${Math.round((s.shieldPct||0)*100)}%生命`);
  if (s.critBuffSecs) t.push(`${statusIconHtml('致命专注', '👁️', 13)}暴击提高${Math.round(s.critBuffPct||35)}% · ${effectDurationText(s.critBuffSecs, 6000)}`);
  if (s.leechBuffSecs) t.push(`${statusIconHtml('生命洪流', '🩸', 13)}吸血${Math.round(s.leechBuffPct||18)}% · ${effectDurationText(s.leechBuffSecs, 8000)}`);
  if (s.summonCount) t.push(`${statusIconHtml('召唤援军', '👥', 13)}召唤${s.summonCount}个援军`);
  if (s.lifeSteal) t.push(`${statusIconHtml('生命洪流', '🩸', 13)}吸血${Math.round(s.lifeSteal*100)}%`);
  if (s.silence) t.push(`${statusIconHtml('沉默', '🔇', 13)}沉默${effectDurationText(s.silence, 1800)}`);
  if (s.disarm) t.push(`${statusIconHtml('缴械', '⚔️', 13)}缴械${effectDurationText(s.disarm, 1800)}`);
  if (s.fear) t.push(`${statusIconHtml('恐惧', '👻', 13)}恐惧${effectDurationText(s.fear, 1800)}`);
  if (s.freeze) t.push(`${statusIconHtml('冻结', '🧊', 13)}冰冻${effectDurationText(s.freeze, 1600)}`);
  if (s.cripple) t.push(`${statusIconHtml('残废', '🦿', 13)}残废`);
  if (s.decay) t.push(`${statusIconHtml('衰老', '👴', 13)}衰老`);
  if (s.wither) t.push(`${statusIconHtml('凋零', '🥀', 13)}生命枯萎`);
  if (s.manaDrain) t.push(`${statusIconHtml('奥术护壁', '💧', 13)}资源流失${typeof s.manaDrain === 'number' ? ` ${s.manaDrain}` : ''}`);
  if (s.bomb) t.push(`${statusIconHtml('易爆', '💣', 13)}自爆印记`);
  if (s.plague) t.push(`${statusIconHtml('凋零', '🦠', 13)}暗影瘟疫`);
  if (s.bleed) t.push(`${statusIconHtml('流血', '🩸', 13)}流血`);
  if (s.brittle) t.push(`${statusIconHtml('易爆', '💥', 13)}易爆`);
  if (s.soulDrain) t.push(`${statusIconHtml('灵魂链接', '🧛', 13)}精力榨取`);
  if (s.soulLink) t.push(`${statusIconHtml('灵魂链接', '🔗', 13)}灵魂链接`);
  if (s.revenge) t.push(`${statusIconHtml('复仇标记', '🎯', 13)}复仇标记`);
  if (s.frenzy) t.push(`${statusIconHtml('狂乱', '🤯', 13)}狂乱`);
  if (s.decay2) t.push(`${statusIconHtml('凋零', '🌑', 13)}凋零`);
  if (s.mirror) t.push(`${statusIconHtml('奥术护壁', '🪞', 13)}镜像`);
  return t;
}
function bossSkillBreakdownHtml(s, cfg) {
  if (!s) return '';
  const rows = [];
  if (typeof s.mul === 'number' && s.mul > 0 && s.type !== 'heal' && s.type !== 'buff' && s.type !== 'support') {
    rows.push(`${s.aoe ? '范围' : '单体'}伤害 ×${Number(s.mul).toFixed(s.mul % 1 ? 1 : 0)}`);
    if ((s.castTime || 0) > 0) rows.push(`单次最多打掉 ${BOSS_CAST_HIT_CAP.normal * 100}% 最大生命(强化大招 ${BOSS_CAST_HIT_CAP.empowered * 100}%)`);
  }
  if (s.type === 'heal' || s.heal || s.healPct) rows.push('治疗/恢复技能');
  if (s.type === 'buff' || s.type === 'support') rows.push('首领强化技能');
  if (s.summonCount) rows.push(`召唤 ${s.summonCount} 个${s.summonTheme ? ` ${s.summonTheme}` : ''}援军`);
  if (typeof s.hpBelow === 'number') rows.push(`血量低于 ${Math.round(s.hpBelow * 100)}% 后启用`);
  if (typeof s.hpAbove === 'number') rows.push(`血量高于 ${Math.round(s.hpAbove * 100)}% 时启用`);
  if (typeof s.cd === 'number') rows.push(`冷却 ${s.cd}秒`);
  if (cfg?.showCast !== false) rows.push((s.castTime || 0) > 0 ? `读条 ${(s.castTime || 0).toFixed(1)}秒` : '瞬发');
  if (s.interruptPolicy === 'hard') rows.push('优先打断:可避免高危效果');
  else if (s.interruptPolicy === 'soft') rows.push('可打断:降低压力或减少余波');
  else if (s.interruptPolicy === 'none') rows.push('不可打断:用防御/治疗覆盖');
  if (!rows.length) return '';
  return `<div class="boss-skill-breakdown">${rows.map(tipAttrText).join(' · ')}</div>`;
}
function bossSkillLineHtml(s, opts) {
  const cfg = opts || {};
  const iconSize = cfg.iconSize || 16;
  const tagColor = cfg.tagColor || '#fbbf24';
  const threatPalette = {
    low:'#fde68a',
    medium:'#fdba74',
    high:'#fca5a5',
    extreme:'#fecaca',
  };
  const leadColor = cfg.leadColor || threatPalette[s?.threat] || 'var(--text)';
  const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(s.name, iconSize, s.icon) : (s.icon || '✨');
  const tags = effectTags(s, { bossScaledHeal:true });
  const infoTags = [];
  if (s?.threat === 'extreme') infoTags.push('<span style="color:#fecaca">致命</span>');
  else if (s?.threat === 'high') infoTags.push('<span style="color:#fca5a5">高危</span>');
  else if (s?.threat === 'medium') infoTags.push('<span style="color:#fdba74">危险</span>');
  else if (s?.threat === 'low') infoTags.push('<span style="color:#fde68a">压制</span>');
  if (s?.interruptPolicy === 'hard') infoTags.push('<span style="color:#fca5a5">必断</span>');
  else if (s?.interruptPolicy === 'soft') infoTags.push('<span style="color:#c4b5fd">断后削弱</span>');
  else if (s?.interruptPolicy === 'none') infoTags.push('<span style="color:#93c5fd">不可断</span>');
  const title = `${skillIconHtml} ${s.name}${infoTags.length ? ` <span style="font-size:10px">${infoTags.join(' · ')}</span>` : ''}`;
  const castText = cfg.showCast === false ? '' : ` · ${(s.castTime || 0)}秒读条`;
  const desc = scaledBossDesc(s.desc || ((s.mul || 1) + '倍伤害'), s);
  const tagHtml = tags.length
    ? `<div style="margin-top:2px;color:${tagColor};font-size:10px;line-height:1.45;word-break:break-word">${tags.join(' · ')}</div>`
    : '';
  const breakdownHtml = bossSkillBreakdownHtml(s, cfg);
  return `<div style="margin:3px 0 6px;padding-bottom:5px;border-bottom:1px dashed rgba(148,163,184,.18)">
    <div style="color:${leadColor};line-height:1.5;word-break:break-word">${title}</div>
    <div style="font-size:10px;color:var(--muted);line-height:1.45;word-break:break-word">${desc}${castText}</div>
    ${breakdownHtml}
    ${tagHtml}
  </div>`;
}
function fmtPctValue(v, digits) {
  return `${Number(v || 0).toFixed(digits == null ? 1 : digits)}%`;
}
function heroUnitTipHtml() {
  const cls = getCls();
  const hero = state.hero || {};
  const shield = Math.max(0, state?.talentState?.shield || 0);
  const activeSets = (typeof getActiveSetBonuses === 'function' ? getActiveSetBonuses() : [])
    .filter(x => x && x.active)
    .map(x => {
      const effect = Object.entries(x.mod || {}).map(([k, v]) => fmtMod(k, v)).join(' · ');
      return `✓ ${x.name} ${x.pieces}件: ${effect}`;
    });
  const activeSetHtml = activeSets.length
    ? `<div style="margin-top:4px;color:#86efac">套装: ${activeSets.join('<br>')}</div>`
    : `<div class="muted" style="margin-top:4px">当前没有已激活套装效果</div>`;
  return `<b>${state.name || '冒险者'}${cls ? ` · ${cls.name}` : ''}</b>
    <div>生命 ${hpWithShieldText(state.hp || 0, hero.hpMax || 0, shield)} · 资源 ${fmt(state.resource || 0)}/${fmt(state.resourceMax || 0)}</div>
    <div>攻击 ${fmt(hero.atk || 0)} · 防御 ${fmt(hero.def || 0)} · 攻速 ${(hero.spd || 0).toFixed(2)}/秒</div>
    <div>暴击 ${fmtPctValue(hero.crit || 0, 1)} · 暴伤 ${fmtPctValue(hero.critd || 0, 0)} · 吸血 ${fmtPctValue(hero.leech || 0, 1)}</div>
    <div>全能 ${fmtPctValue(hero.vers || 0, 1)} · 极速 ${fmtPctValue(hero.haste || 0, 1)} · 精通 ${fmt(hero.mastery || 0)}</div>
    ${activeSetHtml}`;
}
function monsterUnitTipHtml(mon, bossData) {
  if (!mon) return '<b>敌人</b>';
  const now = Date.now();
  const shield = Math.max(0, mon._arcaneShield || 0);
  const atk = typeof monsterAttackValue === 'function' ? monsterAttackValue(mon, now) : (mon.atk || 0);
  const def = typeof monArmor === 'function' ? monArmor(mon) : (mon.def || 0);
  const crit = typeof monsterCritRate === 'function' ? monsterCritRate(mon, now) : (mon.critChance ? mon.critChance * 100 : 5);
  const dr = typeof monsterDamageReduction === 'function' ? monsterDamageReduction(mon, now) : (mon.dmgReduction || 0);
  const leech = typeof monsterLeechRate === 'function' ? monsterLeechRate(mon, now) : (mon.lifeSteal || 0);
  const spdMul = typeof monsterSpeedMult === 'function' ? monsterSpeedMult(mon, now) : 1;
  const battleSpd = state.battleSpeed || 1;
  const interval = ((mon.atkInterval || (mon.isBoss ? 1400 : 1700)) / battleSpd / Math.max(0.01, spdMul));
  const aps = Math.max(0.1, 1000 / Math.max(1, interval));
  const sourceLine = mon._summoned ? `<div class="muted">由 ${mon._summonerName || '敌人'} 召唤</div>` : '';
  const passiveTags = [];
  if (bossData?.passive?.dodgeChance) passiveTags.push(`闪避 ${fmtPctValue((bossData.passive.dodgeChance || 0) * 100, 0)}`);
  if (bossData?.passive?.critChance) passiveTags.push(`暴击 ${fmtPctValue((bossData.passive.critChance || 0) * 100, 0)}`);
  if (bossData?.passive?.atkBonus) passiveTags.push(`攻击 ${fmtPctValue((bossData.passive.atkBonus || 0) * 100, 0)}`);
  if (bossData?.passive?.dmgReduction) passiveTags.push(`减伤 ${fmtPctValue((bossData.passive.dmgReduction || 0) * 100, 0)}`);
  const passiveHtml = passiveTags.length ? `<div class="muted">被动: ${passiveTags.join(' · ')}</div>` : '';
  return `<b>${mon.name} · 等级${mon.lvl}</b>
    ${sourceLine}
    <div>生命 ${hpWithShieldText(mon.hp || 0, mon.hpMax || 0, shield)}</div>
    <div>攻击 ${fmt(atk)} · 防御 ${fmt(def)} · 攻速 ${aps.toFixed(2)}/秒</div>
    <div>暴击 ${fmtPctValue(crit, 0)} · 减伤 ${fmtPctValue(dr * 100, 0)} · 吸血 ${fmtPctValue(leech * 100, 0)}</div>
    ${passiveHtml}`;
}
function tipAttrText(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function inlineTipSpanHtml(item, options) {
  const cfg = options || {};
  const name = item?.name || cfg.name || '机制';
  const icon = item?.icon || cfg.icon || '⚙️';
  const desc = item?.desc || cfg.desc || '暂无机制说明';
  const meta = cfg.meta || item?.meta || '';
  const fallbackIcon = cfg.fallbackIcon || 'achievement_boss_illidan';
  const color = cfg.color || '#f8fafc';
  const iconHtml = symbolIconHtml(icon, cfg.iconSize || 12, name, fallbackIcon);
  return `<span class="${cfg.className || 'dungeon-inline-tip'}" style="cursor:help" data-inline-tip-name="${tipAttrText(name)}" data-inline-tip-icon="${tipAttrText(icon)}" data-inline-tip-desc="${tipAttrText(desc)}" data-inline-tip-meta="${tipAttrText(meta)}" data-inline-tip-color="${tipAttrText(color)}" data-inline-tip-fallback="${tipAttrText(fallbackIcon)}">${iconHtml} ${tipAttrText(name)}${cfg.metaVisible && meta ? ` · ${tipAttrText(meta)}` : ''}</span>`;
}
function monsterMechanicSectionHtml(title, color, list, fallbackIcon, mapper) {
  if (!Array.isArray(list) || !list.length) return '';
  const lines = list.map(item => {
    const view = typeof mapper === 'function' ? mapper(item) : item;
    if (!view) return '';
    const safeName = tipAttrText(view.name);
    const safeMeta = tipAttrText(view.meta);
    const safeDesc = tipAttrText(view.desc);
    const iconHtml = symbolIconHtml(view.icon, 14, safeName, fallbackIcon);
    const extra = safeMeta ? ` <span style="font-size:10px;color:#cbd5e1">${safeMeta}</span>` : '';
    const desc = safeDesc ? `<div style="font-size:10px;color:var(--muted);line-height:1.45;word-break:break-word">${safeDesc}</div>` : '';
    return `<div style="margin:3px 0 6px">${iconHtml} ${safeName}${extra}${desc}</div>`;
  }).filter(Boolean).join('');
  if (!lines) return '';
  return `<div style="margin-top:4px;color:${color}">${tipAttrText(title)}:</div>${lines}`;
}

function worldRenownTagHtml(map, opts) {
  if (!map || typeof worldRenownTip !== 'function') return '';
  const tip = worldRenownTip(map.key);
  if (!tip) return '';
  return inlineTipSpanHtml(tip, {
    fallbackIcon:'achievement_reputation_argentchampion',
    color:'#86efac',
    meta:tip.meta,
    metaVisible:!!opts?.metaVisible
  });
}
function monsterEncounterDetailHtml(mon, bossData) {
  if (!mon) return '';
  let html = '';
  const seenAffix = new Set();
  const affixes = (mon._affixes || []).filter(af => af && af.key && !seenAffix.has(af.key) && seenAffix.add(af.key));
  if (affixes.length) {
    html += monsterMechanicSectionHtml('当前词缀', '#67e8f9', affixes, 'spell_holy_powerinfusion', af => ({
      icon:af.icon || '⚙️',
      name:af.name || '词缀',
      desc:af.desc || '额外战斗修正'
    }));
  }
  const rareMutations = Array.isArray(mon._rareMutations) ? mon._rareMutations : [];
  if (rareMutations.length) {
    html += monsterMechanicSectionHtml('稀有异变', '#fbbf24', rareMutations, 'achievement_boss_illidan', mut => ({
      icon:mut.icon || '⭐',
      name:mut.name || '稀有异变',
      meta:mut.meta || '',
      desc:`${mut.desc || '稀有精英获得额外专属性质。'} ${mon._rareMutationDesc || ''}`.trim()
    }));
  }
  if (mon._worldRenownAlert) {
    html += monsterMechanicSectionHtml('区域警戒', '#86efac', [mon._worldRenownAlert], 'achievement_reputation_argentchampion', alert => ({
      icon:'🏕️',
      name:`区域警戒 ${alert.alert || 0}`,
      meta:`声望 ${alert.rank || 0}`,
      desc:alert.desc || '你在当地的声望越高,补给越丰厚,敌人也越警戒。'
    }));
  }
  if (state.mode === 'worldboss' && bossData?.key) {
    html += worldBossEncounterDetailHtml(bossData, mon);
    return html;
  }
  if (!bossData || (state.mode !== 'dungeon' && state.mode !== 'mythic')) return html;
  const councilList = (typeof getDungeonBossCouncilMembers === 'function') ? getDungeonBossCouncilMembers(bossData) : [];
  if (councilList.length > 1) {
    html += monsterMechanicSectionHtml('议会成员', '#fcd34d', councilList, 'achievement_boss_illidan', member => ({
      icon:member.icon || '👥',
      name:member.name,
      meta:member.role || '',
      desc:member.role ? `该成员负责 ${member.role}。` : '多目标首领成员'
    }));
  }
  return html;
}
function worldBossPreviewEncounter(wb) {
  if (!wb || typeof isApexWorldBoss !== 'function' || !isApexWorldBoss(wb)) return null;
  const active = state.worldBoss?.activeEncounter;
  if (active?.key === wb.key) return active;
  if (typeof worldBossContractLevel !== 'function' || typeof worldBossContractInfo !== 'function') return null;
  const level = worldBossContractLevel();
  if (!(level > 0)) return null;
  return {
    key:wb.key,
    contractLevel:level,
    contract:worldBossContractInfo(level),
    assaults:(typeof getWorldBossAssaults === 'function') ? getWorldBossAssaults(wb, level) : [],
    phases:(typeof getWorldBossPhaseEvents === 'function') ? getWorldBossPhaseEvents(wb, level) : [],
    pressure:0,
    maxPressure:0,
    preview:true
  };
}
function worldBossEncounterDetailHtml(wb, mon) {
  const encounter = worldBossPreviewEncounter(wb);
  if (!encounter?.contractLevel || !encounter.contract) return '';
  let html = '';
  const rewardMult = (typeof worldBossEncounterRewardMult === 'function')
    ? worldBossEncounterRewardMult(encounter, false).toFixed(2)
    : Number(encounter.contract.reward || 1).toFixed(2);
  html += monsterMechanicSectionHtml('顶峰猎令', '#fde68a', [{
    icon:encounter.contract.icon || '📘',
    name:encounter.contract.name || '常规猎杀',
    meta:`奖励 ×${rewardMult}`,
    desc:`${encounter.contract.desc || '世界Boss契约'} 生命 ×${Number(encounter.contract.hp || 1).toFixed(2)} · 攻击 ×${Number(encounter.contract.atk || 1).toFixed(2)} · 防御 ×${Number(encounter.contract.def || 1).toFixed(2)}。`
  }], 'inv_scroll_03');
  if (encounter.assaults?.length) {
    html += monsterMechanicSectionHtml('天幕戒律', '#67e8f9', encounter.assaults, 'spell_arcane_blink', assault => ({
      icon:assault.icon,
      name:assault.name,
      meta:'周期生效',
      desc:assault.desc || '世界Boss附加规则'
    }));
  }
  if (encounter.phases?.length) {
    html += monsterMechanicSectionHtml('阶段变化', '#f9a8d4', encounter.phases, 'achievement_boss_illidan', phase => ({
      icon:phase.icon,
      name:phase.name,
      meta:`${Math.round((phase.threshold || 0) * 100)}%血线`,
      desc:phase.desc || '进入血量阶段后触发'
    }));
  }
  if (!encounter.preview) {
    html += monsterMechanicSectionHtml('战场压迫', '#fb7185', [{
      icon:'🔥',
      name:'终局压迫',
      meta:`当前 ${encounter.pressure || 0} · 最高 ${encounter.maxPressure || 0}`,
      desc:'顶峰世界Boss会随着时间提高攻击、防御与护盾,并周期性压低你的血线与节奏。'
    }], 'spell_fire_volcano');
  }
  if (mon?._wbRewardMult && mon._wbRewardMult > 1) {
    html += monsterMechanicSectionHtml('结算倍率', '#86efac', [{
      icon:'💠',
      name:'当前结算加成',
      meta:`×${Number(mon._wbRewardMult || 1).toFixed(2)}`,
      desc:'会放大金币、荣誉和部分终局奖励,高猎令与更高压迫层数都会抬升这条线。'
    }], 'inv_misc_gem_crystal_02');
  }
  return html;
}
function attachMonsterHover(el, mon) {
  if (!el || !mon) return;
  const bossData = lookupMonsterBossData(mon);
  const hasMobSkills = !!(mon._monSkills?.length || mon._monSkill || mon._monSupportSkills?.length);
  const extraHtml = monsterEncounterDetailHtml(mon, bossData);
  if (!bossData && !hasMobSkills && !extraHtml) return;
  const showTip = function(e) {
    let html = monsterUnitTipHtml(mon, bossData);
    if (bossData?.skills) {
      html += '<div style=\"margin-top:3px;color:#fbbf24\">技能:</div>';
      bossData.skills.forEach(s => {
        html += bossSkillLineHtml(s, { iconSize:16, tagColor:'#fbbf24' });
      });
    } else if (mon._monSkills?.length || mon._monSkill) {
      const skills = mon._monSkills?.length ? mon._monSkills : [mon._monSkill];
      html += '<div style=\"margin-top:3px;color:#fbbf24\">敌方技能:</div>';
      skills.forEach(s => {
        html += bossSkillLineHtml(s, { iconSize:16, tagColor:'#fbbf24' });
      });
    }
    if (mon._monSupportSkills && mon._monSupportSkills.length) {
      html += '<div style=\"margin-top:3px;color:#93c5fd\">支援技能包:</div>';
      mon._monSupportSkills.forEach(s => {
        html += bossSkillLineHtml(s, { iconSize:16, tagColor:'#93c5fd', showCast:false });
      });
    }
    if (bossData?.passive) {
      html += '<div style="margin-top:3px;color:#6ee7b7">被动:</div>';
      const p = bossData.passive;
      if (p.dodgeChance) html += '<div>💨 闪避 +'+(p.dodgeChance*100)+'%</div>';
      if (p.critChance) html += '<div>💥 暴击 +'+(p.critChance*100)+'%</div>';
      if (p.dmgReduction) html += '<div>🛡️ 减伤 +'+(p.dmgReduction*100)+'%</div>';
      if (p.atkBonus) html += '<div>⚔️ 攻击 +'+(p.atkBonus*100)+'%</div>';
      if (p.leech) html += '<div>🩸 吸血 +'+(p.leech*100)+'%</div>';
    }
    html += extraHtml;
    const tip = $('compare-tip');
    tip.querySelector('.compare-head').innerHTML = html;
    tip.querySelector('.compare-body').innerHTML = '';
    tip.style.display = 'block';
    positionTip(tip, e);
  };
  el.style.cursor = 'help';
  el.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showTip(e); };
  el.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) hideLootTip(); };
  el.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
  addTouchPin(el, showTip);
}
function worldBossTipHtml(wb) {
  if (!wb) return '<b>世界首领</b>';
  const mon = (typeof buildWorldBossMonsterData === 'function') ? buildWorldBossMonsterData(wb) : null;
  let html = monsterUnitTipHtml(mon, wb);
  if (wb.nightmareTraits?.length) {
    html += '<div style="margin-top:4px;color:#fb7185">噩梦特性:</div>';
    wb.nightmareTraits.forEach(t => {
      html += `<div style="font-size:11px;line-height:1.45;margin-top:2px">${t.icon || '🌌'} <b>${tipAttrText(t.name || '噩梦特性')}</b> <span class="muted">${tipAttrText(t.desc || '')}</span></div>`;
    });
  }
  if (wb.skills?.length) {
    html += '<div style="margin-top:4px;color:#fbbf24">技能:</div>';
    wb.skills.forEach(s => { html += bossSkillLineHtml(s, { iconSize:15, tagColor:'#fbbf24' }); });
  }
  html += worldBossEncounterDetailHtml(wb, mon);
  return html;
}
function bindWorldBossTip(el, builder) {
  if (!el || typeof builder !== 'function') return;
  const showTip = e => {
    const tip = $('compare-tip');
    const data = builder();
    if (!tip || !data) return;
    tip.querySelector('.compare-head').innerHTML = data.head || '';
    tip.querySelector('.compare-body').innerHTML = data.body || '';
    tip.style.display = 'block';
    positionTip(tip, e);
  };
  el.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showTip(e); };
  el.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) hideLootTip(); };
  el.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
  addTouchPin(el, showTip);
}
function rareEliteTipHtml(rare) {
  if (!rare) return '<b>稀有精英</b>';
  const mon = (typeof buildRareEliteMonsterData === 'function') ? buildRareEliteMonsterData(rare) : null;
  let html = monsterUnitTipHtml(mon, rare);
  if (rare.skills?.length) {
    html += '<div style="margin-top:4px;color:#fbbf24">技能:</div>';
    rare.skills.forEach(s => { html += bossSkillLineHtml(s, { iconSize:15, tagColor:'#fbbf24' }); });
  }
  if (mon) html += monsterEncounterDetailHtml(mon, rare);
  return html;
}
function bindWorldBossTooltips(root) {
  if (!root) return;
  root.querySelectorAll('.wb-name-tip[data-wb-key]').forEach(el => {
    const wb = (typeof getWorldBossDef === 'function') ? getWorldBossDef(el.dataset.wbKey) : null;
    if (!wb) return;
    const showTip = e => {
      const tip = $('compare-tip');
      tip.querySelector('.compare-head').innerHTML = worldBossTipHtml(wb);
      tip.querySelector('.compare-body').innerHTML = '';
      tip.style.display = 'block';
      positionTip(tip, e);
    };
    el.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showTip(e); };
    el.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; };
    el.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
    addTouchPin(el, showTip);
  });
  root.querySelectorAll('.wb-contract-tip[data-contract-level]').forEach(el => {
    bindWorldBossTip(el, () => {
      const level = Math.max(0, Math.floor(Number(el.dataset.contractLevel) || 0));
      const wb = (typeof getWorldBossDef === 'function' && el.dataset.wbKey) ? getWorldBossDef(el.dataset.wbKey) : null;
      const contract = (typeof worldBossContractInfo === 'function') ? worldBossContractInfo(level) : null;
      if (!contract) return null;
      const assaults = (wb && typeof getWorldBossAssaults === 'function') ? getWorldBossAssaults(wb, level) : [];
      const phases = (wb && typeof getWorldBossPhaseEvents === 'function') ? getWorldBossPhaseEvents(wb, level) : [];
      return {
        head:`<b>${contract.icon || '📘'} ${tipAttrText(contract.name || '顶峰猎令')}</b><div class="muted" style="margin-top:4px;line-height:1.5">${tipAttrText(contract.desc || '世界Boss契约')}</div>`,
        body:`<div style="font-size:11px;line-height:1.55"><div>生命 ×${Number(contract.hp || 1).toFixed(2)} · 攻击 ×${Number(contract.atk || 1).toFixed(2)} · 防御 ×${Number(contract.def || 1).toFixed(2)} · 奖励 ×${Number(contract.reward || 1).toFixed(2)}</div><div style="margin-top:4px">天幕戒律 ${assaults.length} 条 · 阶段变化 ${phases.length} 条</div><div style="margin-top:6px" class="muted">猎令会直接提高终局世界Boss的压迫节奏,因此荣誉和坐骑成长不会把战斗难度甩开。</div></div>`
      };
    });
  });
  root.querySelectorAll('.wb-assault-tip[data-wb-key][data-wb-assault-key]').forEach(el => {
    bindWorldBossTip(el, () => {
      const wb = (typeof getWorldBossDef === 'function') ? getWorldBossDef(el.dataset.wbKey) : null;
      const level = Math.max(0, Math.floor(Number(el.dataset.contractLevel) || 0));
      const assault = (wb && typeof getWorldBossAssaults === 'function')
        ? getWorldBossAssaults(wb, level).find(x => x.key === el.dataset.wbAssaultKey)
        : null;
      if (!assault) return null;
      return {
        head:`<b>${assault.icon || '🌌'} ${tipAttrText(assault.name || '天幕戒律')}</b>`,
        body:`<div style="font-size:11px;line-height:1.55">${tipAttrText(assault.desc || '世界Boss附加戒律')}<div style="margin-top:6px" class="muted">该戒律会在战斗中周期生效,直接改变资源、护盾、持续伤害或收尾压迫。</div></div>`
      };
    });
  });
  root.querySelectorAll('.wb-phase-tip[data-wb-key][data-wb-phase-key]').forEach(el => {
    bindWorldBossTip(el, () => {
      const wb = (typeof getWorldBossDef === 'function') ? getWorldBossDef(el.dataset.wbKey) : null;
      const level = Math.max(0, Math.floor(Number(el.dataset.contractLevel) || 0));
      const phase = (wb && typeof getWorldBossPhaseEvents === 'function')
        ? getWorldBossPhaseEvents(wb, level).find(x => x.phaseKey === el.dataset.wbPhaseKey)
        : null;
      if (!phase) return null;
      return {
        head:`<b>${phase.icon || '⚔️'} ${tipAttrText(phase.name || '阶段变化')}</b><div class="muted" style="margin-top:4px">${Math.round((phase.threshold || 0) * 100)}% 血线触发</div>`,
        body:`<div style="font-size:11px;line-height:1.55">${tipAttrText(phase.desc || '世界Boss血量阶段机制')}<div style="margin-top:6px" class="muted">进入该血线后会立刻触发,并把这场顶峰战推向更高压迫段。</div></div>`
      };
    });
  });
}
function lookupMonsterBossData(mon) {
  if (!mon) return null;
  if (mon.isRareElite && typeof RARE_ELITES !== 'undefined') {
    return RARE_ELITES.find(b => b.key === mon.rareKey) || null;
  }
  if (state.mode === 'boss') {
    const map = getMap();
    return map?.boss || null;
  }
  if (state.mode === 'worldboss') {
    if (typeof WORLD_BOSSES !== 'undefined') return WORLD_BOSSES.find(b => b.key === mon.wbKey) || null;
    return null;
  }
  if (state.mode === 'dungeon' || state.mode === 'mythic') {
    const dg = DUNGEONS.find(d=>d.key===(state.dungeonState||state.mythicState)?.key);
    if (dg) return (dg.bosses||[]).find(b=>b.name===mon.bossName);
  }
  return null;
}
function bindUnitTip(el, htmlBuilder) {
  if (!el || typeof htmlBuilder !== 'function') return;
  const showTip = e => {
    const tip = $('compare-tip');
    if (!tip) return;
    tip.querySelector('.compare-head').innerHTML = htmlBuilder() || '';
    tip.querySelector('.compare-body').innerHTML = '';
    tip.style.display = 'block';
    positionTip(tip, e);
  };
  el.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showTip(e); };
  el.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) hideLootTip(); };
  el.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
  addTouchPin(el, showTip);
}
function attachFocusBossHover(focus) {
  const emojiEl = $('mon-emoji'); if (!emojiEl) return;
  if (!focus) return;
  attachMonsterHover(emojiEl, focus);
}
