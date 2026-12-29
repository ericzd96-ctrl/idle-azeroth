/* render/companion_panel.js — 随从抽取、培养、派遣与主面板 */
function companionDrawGuideHtml(entries) {
  if (typeof COMPANION_QUALITY === 'undefined') return '';
  const ownedMap = new Map((state.companions || []).map(comp => [comp.key, comp]));
  const qRows = COMPANION_QUALITY.map(q => {
    const ofQ = (COMPANIONS || []).filter(tpl => compQuality(tpl).key === q.key);
    const owned = ofQ.filter(tpl => ownedMap.has(tpl.key)).length;
    const full = ofQ.length && ofQ.every(tpl => {
      const comp = ownedMap.get(tpl.key);
      return comp && (comp.stars || 1) >= 5;
    });
    return `<div class="comp-draw-q ${full ? 'closed' : ''}">
      <span class="${q.cls}">${q.name}</span>
      <b>${owned}/${ofQ.length}</b>
      <em>${full ? '已跳过' : `权重${q.weight}`}</em>
      <small>重复+${companionDuplicateEssence(q)}精华</small>
    </div>`;
  }).join('');
  const nextCosts = (state.companions || []).filter(comp => (comp.stars || 1) < 5).map(comp => getUpgradeCost(comp).need);
  const minCost = nextCosts.length ? Math.min(...nextCosts) : 0;
  return `<div class="comp-draw-guide">
    <div class="comp-draw-guide-head">
      <div><b>🎲 抽取与升星规则</b><div class="muted" style="font-size:10px">每次消耗 ${COMPANION_DRAW_GEM} 钻石；重复随从会转为精华。</div></div>
      <span>${fmt(state.gem || 0)}💎</span>
    </div>
    <div class="comp-draw-qgrid">${qRows}</div>
    <div class="comp-draw-rules">
      <span>升星消耗精华,品质越高、星级越高,需要越多。</span>
      <span>${minCost ? `当前最低升星门槛: ${minCost}精华` : '已拥有随从均满星'}</span>
      <span>某品质全员5星后,该品质会自动移出抽取奖池。</span>
    </div>
  </div>`;
}
function companionAdvisorScore(entry, wantedRole) {
  if (!entry?.isOwned || !entry.tpl || !entry.owned) return 0;
  const q = compQuality(entry.tpl);
  const qScore = ({ white:8, green:16, blue:28, purple:42, orange:58 })[q.key] || 8;
  const stars = Math.max(1, entry.owned.stars || 1);
  const traits = entry.traits || companionTraitFlags(entry.tpl);
  let score = qScore + stars * 12 + Math.min(22, ((entry.tpl.skills || []).length + (entry.tpl.signature ? 1 : 0)) * 4);
  if (entry.tpl.role === wantedRole) score += 26;
  if (wantedRole === 'tank' && (traits.support || traits.control)) score += 8;
  if (wantedRole === 'heal' && (traits.heal || traits.support)) score += 10;
  if (wantedRole === 'dps' && (traits.control || traits.summon)) score += 8;
  if (entry.isActive) score += 4;
  return score;
}
function companionAdvisorReason(entry, wantedRole) {
  const q = compQuality(entry.tpl);
  const traits = entry.traits || companionTraitFlags(entry.tpl);
  const bits = [`${q.name}${entry.owned?.stars || 1}星`];
  if (entry.tpl.role === wantedRole) bits.push('定位匹配');
  if (traits.summon) bits.push('召唤');
  if (traits.heal) bits.push('治疗');
  if (traits.support) bits.push('辅助');
  if (traits.control) bits.push('控制');
  return bits.slice(0, 4).join(' · ');
}
function companionEstimatedBattleStats(entry) {
  if (!entry?.tpl) return null;
  const tpl = entry.tpl;
  const stars = Math.max(1, entry.owned?.stars || 1);
  const q = compQuality(tpl);
  const qm = (typeof COMPANION_COMBAT_QUALITY === 'object' && COMPANION_COMBAT_QUALITY[q.key]) || Math.max(0.55, q.mult || 1);
  const sm = 1 + ((typeof COMPANION_STAR_GROWTH === 'number' ? COMPANION_STAR_GROWTH : 0.15) * (stars - 1));
  const role = (typeof COMPANION_ROLE_PROFILE === 'object' && COMPANION_ROLE_PROFILE[tpl.role]) || { atk:0.8, def:0.9, hp:0.58, spd:0.74, reg:0.5, critd:0.85 };
  const tactic = typeof companionTacticMeta === 'function' ? companionTacticMeta() : { atk:1, def:1, hp:1, spd:1, heal:1 };
  const hero = state.hero || {};
  const stats = {
    atk: Math.floor((hero.atk || 1) * qm * sm * role.atk * (tpl.atkMul || 1) * (tactic.atk || 1)),
    def: Math.floor((hero.def || 1) * qm * sm * 0.72 * role.def * (tpl.defMul || 1) * (tactic.def || 1)),
    hpMax: Math.floor((hero.hpMax || 1) * qm * sm * role.hp * (tpl.hpMul || 1) * (tactic.hp || 1)),
    crit: Math.floor((hero.crit || 0) * qm * 0.40 * (tpl.critMul || 1)),
    critd: Math.floor((hero.critd || 150) * role.critd * (tpl.critdMul || 1)),
    spd: +(Math.max(0.35, (hero.spd || 1) * role.spd * (tpl.spdMul || 1) * (tactic.spd || 1))).toFixed(2),
    reg: Math.max(1, Math.floor((hero.reg || 0) * role.reg * (tpl.regMul || 1) * (tactic.heal || 1))),
  };
  if (typeof applyCompanionSignatureStats === 'function') applyCompanionSignatureStats(stats, tpl);
  return stats;
}
function companionCoverageLabels(tpl) {
  const labels = new Set();
  for (const sk of companionSkillPool(tpl)) for (const tag of companionSkillEffectTags(sk)) labels.add(tag.label);
  return labels;
}
function companionBattleScore(entry) {
  if (!entry?.tpl) return 0;
  const st = companionEstimatedBattleStats(entry);
  if (!st) return 0;
  const hero = state.hero || {};
  const traits = entry.traits || companionTraitFlags(entry.tpl);
  const q = compQuality(entry.tpl);
  const stars = Math.max(1, entry.owned?.stars || 1);
  const skillLabels = companionCoverageLabels(entry.tpl);
  const offense = (st.atk / Math.max(1, hero.atk || 1)) * 34 + Math.min(10, st.spd * 3) + Math.min(12, skillLabels.has('伤害') ? 8 : 0) + (skillLabels.has('持续伤害') ? 4 : 0);
  const survival = (st.hpMax / Math.max(1, hero.hpMax || 1)) * 18 + (st.def / Math.max(1, hero.def || 1)) * 16;
  const utility = (traits.control ? 9 : 0) + (traits.heal ? 9 : 0) + (traits.support ? 7 : 0) + (traits.summon ? 7 : 0);
  const quality = ({white:0, green:4, blue:8, purple:13, orange:18})[q.key] || 0;
  return Math.max(1, Math.round(offense + survival + utility + quality + stars * 5));
}
function companionScoreRank(score) {
  return score >= 115 ? 'S' : score >= 92 ? 'A' : score >= 72 ? 'B' : score >= 52 ? 'C' : 'D';
}
function companionPowerPanelHtml(entries) {
  const owned = entries.filter(entry => entry.isOwned);
  if (!owned.length) {
    return `<div class="comp-power-panel">
      <div class="comp-power-head"><div><b>⚔️ 随从战力与技能覆盖</b><span>抽到随从后解锁强度评估</span></div></div>
      <div class="muted">这里会按当前角色属性、随从品质、星级、定位和技能类型估算作战价值。</div>
    </div>`;
  }
  const scored = owned.map(entry => ({ entry, score: companionBattleScore(entry), stats: companionEstimatedBattleStats(entry) })).sort((a, b) => b.score - a.score);
  const activeKey = getActiveCompanion()?.key;
  const active = scored.find(item => item.entry.tpl.key === activeKey) || scored[0];
  const topCards = scored.slice(0, 3).map(item => {
    const tpl = item.entry.tpl;
    const q = compQuality(tpl);
    const rank = companionScoreRank(item.score);
    return `<div class="comp-power-card ${tpl.key === activeKey ? 'active' : ''}">
      <div class="comp-power-card-head"><b>${companionIconHtml(tpl, 18)} ${tipAttrText(tpl.name)}</b><span>${rank} · ${item.score}</span></div>
      <div class="muted">${q.name}${item.entry.owned?.stars || 1}星 · ${roleTag(tpl.role)} · ${companionAdvisorReason(item.entry, tpl.role)}</div>
      <div class="comp-power-bars">
        <span style="--v:${Math.min(100, Math.round((item.stats.atk / Math.max(1, state.hero?.atk || 1)) * 100))}%">攻<i></i></span>
        <span style="--v:${Math.min(100, Math.round((item.stats.hpMax / Math.max(1, state.hero?.hpMax || 1)) * 100))}%">生<i></i></span>
        <span style="--v:${Math.min(100, Math.round((item.stats.def / Math.max(1, state.hero?.def || 1)) * 100))}%">防<i></i></span>
      </div>
    </div>`;
  }).join('');
  const wanted = ['伤害','控制','治疗','辅助','召唤','持续伤害'];
  const coverage = new Map(wanted.map(label => [label, 0]));
  for (const entry of owned) for (const label of companionCoverageLabels(entry.tpl)) if (coverage.has(label)) coverage.set(label, coverage.get(label) + 1);
  const coverageHtml = wanted.map(label => {
    const count = coverage.get(label) || 0;
    return `<span class="comp-coverage-chip ${count ? 'covered' : 'missing'}">${label}<b>${count}</b></span>`;
  }).join('');
  const gaps = wanted.filter(label => !(coverage.get(label) || 0));
  const candidates = gaps.slice(0, 2).map(label => {
    const candidate = entries.filter(entry => !entry.isOwned && companionCoverageLabels(entry.tpl).has(label)).sort((a, b) => companionBattleScore(b) - companionBattleScore(a))[0];
    return candidate ? `${label}: ${candidate.tpl.name}` : `${label}: 暂无候选`;
  }).join(' · ');
  const activeStats = active?.stats;
  const activeText = activeStats
    ? `当前出战基准: 攻${fmt(activeStats.atk)} 防${fmt(activeStats.def)} 血${fmt(activeStats.hpMax)} · 评分${active.score}`
    : '尚未出战,已按最高评分随从预估。';
  return `<div class="comp-power-panel">
    <div class="comp-power-head">
      <div><b>⚔️ 随从战力与技能覆盖</b><span>${activeText}</span></div>
      <span>${owned.length}/${COMPANIONS.length} 名册</span>
    </div>
    <div class="comp-power-grid">${topCards}</div>
    <div class="comp-coverage-row">
      <span>技能覆盖</span>
      <div>${coverageHtml}</div>
    </div>
    <div class="comp-power-note">${gaps.length ? `缺口建议: ${tipAttrText(candidates || '继续扩充收藏')}` : '覆盖完整: 已拥有伤害、控制、治疗、辅助、召唤和持续伤害来源。'}</div>
  </div>`;
}
function companionUpgradePreviewHtml(tpl, comp, options) {
  if (!tpl || !comp) return '';
  const cfg = options || {};
  const stars = Math.max(1, comp.stars || 1);
  const cost = getUpgradeCost(comp);
  const q = compQuality(tpl);
  const canUp = !cost.maxed && cost.have >= cost.need;
  const pct = cost.maxed ? 100 : Math.max(6, Math.min(100, Math.round((cost.have / Math.max(1, cost.need)) * 100)));
  const starGrowth = typeof COMPANION_STAR_GROWTH === 'number' ? Math.round(COMPANION_STAR_GROWTH * 100) : 15;
  const ownBonusPreview = Object.entries(tpl.bonus || {}).slice(0, 3).map(([k, v]) => {
    const cur = +(v * (1 + 0.2 * (stars - 1))).toFixed(1);
    const next = +(v * (1 + 0.2 * stars)).toFixed(1);
    const label = typeof fmtStatName === 'function' ? fmtStatName(k) : k;
    return `${label} ${cur}→${next}`;
  }).join(' · ');
  const traits = companionTraitFlags(tpl);
  const capstone = stars === 4
    ? (traits.summon ? '5星:召唤技能槽+1' : '5星:派遣收益+32%')
    : '';
  const note = cost.maxed
    ? '已满星:出战与派遣均按最高星级计算'
    : `下一星:参战属性约+${starGrowth}%${ownBonusPreview ? ` · 专属 ${ownBonusPreview}` : ''}${capstone ? ` · ${capstone}` : ''}`;
  return `<div class="comp-upgrade-preview ${canUp ? 'ready' : ''}">
    <div class="comp-upgrade-head">
      <b>${cost.maxed ? '⭐ 培养完成' : `⭐ 培养预览 ${stars}→${stars + 1}`}</b>
      <span>${cost.maxed ? '满星' : `${cost.have}/${cost.need}`}</span>
    </div>
    <div class="comp-upgrade-bar"><i style="width:${pct}%"></i></div>
    <div class="comp-upgrade-note">${tipAttrText(note)}</div>
    ${cfg.compact ? '' : `<div class="comp-upgrade-meta"><span class="${q.cls}">${q.name}</span> · ${roleTag(tpl.role)} · ${canUp ? '可以升星' : '继续积累精华'}</div>`}
  </div>`;
}
function companionAwakenPreviewHtml(tpl, comp, options) {
  if (!tpl || !comp || typeof getCompanionAwakenCost !== 'function') return '';
  const cfg = options || {};
  const cost = getCompanionAwakenCost(comp, tpl);
  if (!cost) return '';
  const active = cost.awakened;
  if (cfg.compact && cost.locked && !active) return '';
  const pct = active ? 100 : cost.locked ? 0 : Math.max(5, Math.min(100, Math.round(((state.essence || 0) / Math.max(1, cost.essence)) * 100)));
  const skill = (typeof companionAwakenSkillDef === 'function') ? companionAwakenSkillDef(tpl) : null;
  const costText = (typeof companionAwakenCostText === 'function') ? companionAwakenCostText(cost) : '';
  const note = active
    ? `已解锁${skill?.name ? `「${skill.name}」` : '觉醒专属技'} · 随从属性+${Math.round(cost.statPct * 100)}% · 熟悉度${comp.familiarity || 100}`
    : cost.locked
      ? '5星后可觉醒:消耗大量金币、精华和荣誉,解锁觉醒专属技。'
      : `觉醒消耗: ${costText} · 解锁${skill?.name ? `「${skill.name}」` : '觉醒专属技'}`;
  return `<div class="comp-awaken-preview ${active ? 'active' : cost.ready ? 'ready' : cost.locked ? 'locked' : ''}">
    <div class="comp-awaken-head">
      <b>${active ? '🌟 已觉醒' : cost.locked ? '🌟 觉醒未开放' : '🌟 觉醒'}</b>
      <span>${active ? '已觉醒' : cost.locked ? `${comp.stars || 1}/5星` : `${Math.min(state.essence || 0, cost.essence)}/${cost.essence}精华`}</span>
    </div>
    <div class="comp-awaken-bar"><i style="width:${pct}%"></i></div>
    <div class="comp-awaken-note">${tipAttrText(note)}</div>
    ${cfg.compact ? '' : companionAwakenSkillHtml(tpl, comp, false)}
  </div>`;
}
function companionBondModText(bond) {
  return Object.entries(bond?.mod || {}).map(([k, v]) => (typeof fmtMod === 'function') ? fmtMod(k, v) : `${k}+${v}`).join(' ');
}
function companionBondTipHtml(bond, entries) {
  if (!bond) return '';
  const entryMap = new Map((entries || buildCompanionEntries()).map(entry => [entry.tpl.key, entry]));
  const missing = companionBondMissingKeys(bond, entries);
  const memberText = bond.keys.map(key => {
    const entry = entryMap.get(key);
    const tpl = entry?.tpl || COMPANIONS.find(c => c.key === key);
    return `${entry?.isOwned ? '✅' : '□'} ${tpl?.name || key}`;
  }).join('<br>');
  const stateText = missing.length ? `还缺 ${missing.length} 名: ${missing.map(key => COMPANIONS.find(c => c.key === key)?.name || key).join('、')}` : '已激活:属性已计入角色面板';
  return `<b>${tipAttrText(bond.name)}</b><br>${tipAttrText(companionBondModText(bond) || bond.desc || '')}<br>${tipAttrText(stateText)}<br>${memberText}`;
}
function companionBondChipsHtml(tpl, entries) {
  if (!tpl || typeof COMPANION_BONDS === 'undefined' || !COMPANION_BONDS.length) return '';
  const bonds = COMPANION_BONDS.filter(bond => bond.keys.includes(tpl.key));
  if (!bonds.length) return '';
  const chips = bonds.slice(0, 4).map(bond => {
    const bondId = companionBondId(bond);
    const missing = companionBondMissingKeys(bond, entries);
    const active = missing.length === 0;
    const tracked = companionFilters.bond === bondId;
    const tip = companionBondTipHtml(bond, entries).replace(/"/g, '&quot;');
    const state = active ? '已激活' : `缺${missing.length}`;
    return `<span class="comp-bond-chip ${active ? 'active' : 'locked'} ${tracked ? 'tracked' : ''}" data-tip="${tip}">⚜️ ${tipAttrText(bond.name)} <b>${state}</b></span>`;
  });
  if (bonds.length > chips.length) chips.push(`<span class="comp-bond-chip more">+${bonds.length - chips.length}</span>`);
  return `<div class="comp-card-bonds">${chips.join('')}</div>`;
}
function companionDetailSkillListHtml(tpl, comp) {
  const skills = companionSkillPool(tpl, comp);
  if (!skills.length) return '<div class="muted">暂无随从技能</div>';
  return `<div class="comp-detail-skill-grid">${skills.map(sk => `<div class="comp-detail-skill${sk._signature ? ' sig' : ''}${sk._legendSkill ? ' legend' : ''}${sk._extraSkill ? ' extra' : ''}${sk._coverageSkill ? ' coverage' : ''}${sk._qualitySkill ? ' quality' : ''}${sk._awakenSkill ? ' awaken' : ''}">${companionSkillTipHtml(sk)}${companionSkillEffectTagsHtml(sk)}</div>`).join('')}</div>`;
}
function companionLegendSkill(tpl) {
  return (tpl?.skills || []).find(sk => sk && sk._legendSkill) || null;
}
function companionLegendSkillHtml(tpl, compact) {
  const sk = companionLegendSkill(tpl);
  if (!sk) return '';
  const tip = companionTipAttr(companionSkillTipHtml(sk));
  const icon = (typeof skillIcon === 'function') ? skillIcon(sk.name, compact ? 15 : 17, sk.icon || '🌟') : (sk.icon || '🌟');
  if (compact) return `<div class="comp-legend-skill-line comp-tip" data-tip="${tip}">橙色传说技能: ${icon} <b>${tipAttrText(sk.name)}</b></div>`;
  return `<div class="comp-legend-skill-note comp-tip" data-tip="${tip}">
    <b>橙色传说技能</b><span>${icon} ${tipAttrText(sk.name)}</span>
    <div>${tipAttrText(sk.desc || '')}</div>
  </div>`;
}
function companionAwakenSkillHtml(tpl, comp, compact) {
  if (!tpl || !comp || typeof companionAwakenSkillDef !== 'function') return '';
  const active = typeof companionIsAwakened === 'function' && companionIsAwakened(comp);
  const sk = companionAwakenSkillDef(tpl);
  if (!sk) return '';
  const tip = companionTipAttr(companionSkillTipHtml(sk));
  const icon = (typeof skillIcon === 'function') ? skillIcon(sk.name, compact ? 15 : 17, sk.icon || '🌟') : (sk.icon || '🌟');
  if (compact) {
    return `<div class="comp-awaken-skill-line comp-tip ${active ? 'active' : 'locked'}" data-tip="${tip}">${active ? '已觉醒' : '5星可觉醒'}: ${icon} <b>${tipAttrText(sk.name)}</b></div>`;
  }
  const cost = (typeof getCompanionAwakenCost === 'function') ? getCompanionAwakenCost(comp, tpl) : null;
  const costText = (typeof companionAwakenCostText === 'function') ? companionAwakenCostText(cost) : '';
  return `<div class="comp-awaken-skill-note comp-tip ${active ? 'active' : 'locked'}" data-tip="${tip}">
    <b>${active ? '觉醒专属技已解锁' : '觉醒专属技预览'}</b><span>${icon} ${tipAttrText(sk.name)}</span>
    <div>${tipAttrText(sk.desc || '')}</div>
    ${active ? `<small>熟悉度 ${comp.familiarity || 100} · ❤️好感 Lv.${(typeof companionAffinityLevel==='function')?companionAffinityLevel(comp):1}${(typeof companionAffinityPoints==='function')?`(${companionAffinityPoints(comp)}/${companionAffinityNextAt((typeof companionAffinityLevel==='function')?companionAffinityLevel(comp):1)})`:''} · 觉醒属性 +${Math.round((cost?.statPct || 0.1) * 100)}%</small>` : `<small>${(comp.stars || 1) >= 5 ? tipAttrText(costText) : '升到5星后可消耗金币、精华和荣誉觉醒。'}</small>`}
  </div>`;
}
function companionDetailBondsHtml(tpl, entries) {
  if (!tpl || typeof COMPANION_BONDS === 'undefined') return '';
  const bonds = COMPANION_BONDS.filter(bond => bond.keys.includes(tpl.key));
  if (!bonds.length) return '<div class="muted">暂无羁绊组合</div>';
  return bonds.map(bond => {
    const bondId = companionBondId(bond);
    const missing = companionBondMissingKeys(bond, entries);
    const active = missing.length === 0;
    const deployedSet = new Set([state.companions?.[state.activeCompanion]?.key, ...(state.companionSupport || [])].filter(Boolean));
    const resonance = active && bond.keys.every(key => deployedSet.has(key));
    const missingText = missing.length ? `缺口: ${missing.map(key => COMPANIONS.find(c => c.key === key)?.name || key).join('、')}` : `已激活:属性已计入角色面板${resonance ? ' · ⚡上阵共鸣(+50%)' : ''}`;
    const memberText = bond.keys.map(key => {
      const member = COMPANIONS.find(c => c.key === key);
      const owned = (entries || []).some(entry => entry.tpl.key === key && entry.isOwned);
      return `${owned ? '✅' : '□'} ${member?.name || key}`;
    }).join(' · ');
    return `<div class="comp-detail-bond ${active ? 'active' : 'locked'}">
      <div class="comp-detail-bond-head">
        <b>⚜️ ${tipAttrText(bond.name)}</b>
        <button data-action="trackcompbond" data-bond="${bondId}">${companionFilters.bond === bondId ? '取消追踪' : '追踪'}</button>
      </div>
      <div>${tipAttrText(companionBondModText(bond) || bond.desc || '')}</div>
      <div class="muted">${tipAttrText(memberText)}</div>
      <div class="muted">${tipAttrText(missingText)}</div>
    </div>`;
  }).join('');
}
function companionDetailPanelHtml(entries) {
  if (!companionDetailKey) return '';
  const entry = (entries || buildCompanionEntries()).find(item => item.tpl.key === companionDetailKey);
  if (!entry) return '';
  const { tpl, owned } = entry;
  const q = compQuality(tpl);
  const stars = owned?.stars || 0;
  const awakened = entry.isOwned && typeof companionIsAwakened === 'function' && companionIsAwakened(owned);
  const starText = entry.isOwned ? `${'⭐'.repeat(stars || 1)} ${stars || 1}星${awakened ? ' · 已觉醒' : ''}` : '未获得';
  const traits = companionTraitFlags(tpl);
  const traitText = Object.entries(COMPANION_TRAIT_META).filter(([key]) => traits[key]).map(([, meta]) => meta.label).join(' / ') || '常规';
  const roleBonus = Object.entries((typeof ROLE_BONUS === 'object' && ROLE_BONUS[tpl.role]) || {}).map(([k, v]) => (typeof fmtMod === 'function') ? fmtMod(k, v) : `${k}+${v}`).join(' ');
  const starF = entry.isOwned ? 1 + 0.2 * ((stars || 1) - 1) : 1;
  const ownBonus = Object.entries(tpl.bonus || {}).map(([k, v]) => (typeof fmtMod === 'function') ? fmtMod(k, +(v * starF).toFixed(1)) : `${k}+${v}`).join(' ');
  const status = entry.isActive ? '出战中' : entry.isOwned ? '已拥有' : `${q.name}池未获得`;
  const combatSpecialDesc = (typeof companionCombatSpecialDesc === 'function') ? companionCombatSpecialDesc(tpl.key) : '';
  const combatSpecial = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(tpl.key) : null;
  const uniqueTrait = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(tpl) : null;
  const uniqueSummary = (typeof companionUniqueTraitSummary === 'function') ? companionUniqueTraitSummary(tpl) : '';
  const veteran = (typeof companionVeteranInfo === 'function' && owned) ? companionVeteranInfo(tpl, owned) : null;
  const supportActive = (typeof companionSupportIsSlotted === 'function') ? companionSupportIsSlotted(tpl.key) : false;
  const useGate = companionUseGateInfo(tpl);
  const useDisabled = useGate.allowed ? '' : 'disabled';
  const useTitle = tipAttrText(companionUseTitle(tpl));
  const resonanceInfo = (typeof companionResonanceInfo === 'function') ? companionResonanceInfo(tpl) : null;
  const cost = entry.isOwned ? getUpgradeCost(owned) : null;
  const canUp = cost && !cost.maxed && cost.have >= cost.need;
  const awakenCost = entry.isOwned && typeof getCompanionAwakenCost === 'function' ? getCompanionAwakenCost(owned, tpl) : null;
  const awakenButton = entry.isOwned
    ? `<button class="comp-awaken-btn ${awakenCost?.ready ? 'ready' : ''}" data-action="awakencomp" data-idx="${entry.idx}" ${(awakenCost?.ready && !awakenCost?.awakened) ? '' : 'disabled'}>${awakenCost?.awakened ? '已觉醒 🌟' : '觉醒'}</button>`
    : '';
  const wishButton = `<button data-action="compwish" data-key="${tpl.key}">${entry.isWished ? '取消目标' : '加入目标'}</button>`;
  const supportButton = entry.isOwned && !entry.isActive
    ? `<button class="${supportActive ? 'gold' : ''}" data-action="compsupport" data-key="${tpl.key}" ${(!supportActive && !useGate.allowed) ? 'disabled' : ''} title="${useTitle}">${supportActive ? '取消支援' : '设为支援'}</button>`
    : '';
  const actionHtml = entry.isOwned
    ? `<div class="comp-detail-actions">
        ${entry.isActive ? '<button class="danger" data-action="unequipcomp">休息</button>' : `<button class="primary" data-action="usecomp" data-idx="${entry.idx}" ${useDisabled} title="${useTitle}">出战</button>`}
        ${supportButton}
        <button class="gold" data-action="upgradecomp" data-idx="${entry.idx}" ${canUp ? '' : 'disabled'}>${cost.maxed ? '满星 ⭐5' : `升星 ${stars || 1}/5`}</button>
        ${awakenButton}
        ${wishButton}
        ${companionUseLockNoteHtml(tpl)}
      </div>`
    : `<div class="comp-detail-actions">${wishButton}<span class="muted">抽取到该随从后可出战、派遣，并参与对应羁绊。</span></div>`;
  return `<div class="comp-detail-panel">
    <div class="comp-detail-head">
      <div>
        <div class="comp-detail-title">${companionIconHtml(tpl, 22)} <b>${tipAttrText(tpl.name)}</b><span class="${q.cls}">${q.name}</span>${entry.isWished ? '<span class="comp-wish-badge">收藏目标</span>' : ''}</div>
        <div class="muted">${status} · ${starText} · ${roleTag(tpl.role)} · ${traitText}</div>
      </div>
      <button class="comp-detail-close" data-action="compclosedetail">关闭</button>
    </div>
    <div class="comp-detail-lore">${tipAttrText(tpl.desc || '')}</div>
    ${companionCombatSummaryHtml(tpl, owned, { compact:false })}
    <div class="comp-detail-grid">
      <div class="comp-detail-block">
        <div class="comp-detail-block-title">参战加成</div>
        <div class="muted">专属: ${tipAttrText(ownBonus || '无')}</div>
        <div class="muted">定位: ${tipAttrText(roleBonus || '无')}</div>
        ${entry.isOwned ? companionUpgradePreviewHtml(tpl, owned) : `<div class="comp-upgrade-preview"><div class="comp-upgrade-head"><b>⭐ 培养预览</b><span>${q.name}</span></div><div class="comp-upgrade-note">获得后可用精华升星。</div></div>`}
        ${entry.isOwned ? companionAwakenPreviewHtml(tpl, owned, { compact:true }) : ''}
        ${actionHtml}
      </div>
      <div class="comp-detail-block">
        <div class="comp-detail-block-title">技能说明</div>
        ${uniqueTrait ? `<div class="comp-unique-note">${uniqueTrait.icon || '✦'} 独有性质: ${tipAttrText(uniqueTrait.name)} · ${tipAttrText(uniqueTrait.desc || '')}${uniqueSummary ? `<br><span>${tipAttrText(uniqueSummary)}</span>` : ''}</div>` : ''}
        ${companionLegendSkillHtml(tpl, false)}
        ${entry.isOwned ? companionAwakenSkillHtml(tpl, owned, false) : ''}
        ${combatSpecialDesc ? companionCombatSpecialLineHtml(tpl, owned, { className:'comp-combat-special-note', style:'', extra:combatSpecial?.tags?.length ? `定位标签 ${combatSpecial.tags.map(companionDungeonTagLabel).join(' / ')}` : '' }) : ''}
        ${veteran ? `<div class="comp-veteran-note">${veteran.icon} ${veteran.name}: ${tipAttrText(veteran.desc)}</div>` : ''}
        ${companionDetailSkillListHtml(tpl, owned)}
      </div>
    </div>
    <div class="comp-detail-block">
      <div class="comp-detail-block-title">相关羁绊</div>
      ${resonanceInfo?.rank ? `<div class="comp-resonance-note">⚜️ 出战共鸣 ${resonanceInfo.rank}: ${tipAttrText(resonanceInfo.name)} · ${tipAttrText(resonanceInfo.desc)}<br><span>${tipAttrText(resonanceInfo.bondNames)}</span></div>` : `<div class="comp-resonance-note muted">⚜️ 出战共鸣: 激活包含该随从的羁绊后解锁战斗连携。</div>`}
      <div class="comp-detail-bond-list">${companionDetailBondsHtml(tpl, entries)}</div>
    </div>
  </div>`;
}
function companionCardTrackClass(tpl) {
  if (!tpl) return '';
  let cls = companionIsWishlisted(tpl.key) ? ' comp-card-wished' : '';
  if (companionFilters.bond === 'all') return cls;
  const bond = companionBondById(companionFilters.bond);
  return cls + (bond?.keys.includes(tpl.key) ? ' comp-card-tracked' : '');
}
function companionBondMemberTipHtml(tpl, entry) {
  if (!tpl) return '';
  const q = compQuality(tpl);
  const traits = companionTraitFlags(tpl);
  const traitText = Object.entries(COMPANION_TRAIT_META).filter(([key]) => traits[key]).map(([, meta]) => meta.label).join(' / ') || '常规';
  const stateText = entry?.isOwned ? `已拥有 ${entry.owned?.stars || 1}星` : `未获得 · ${q.name}池`;
  return `<b>${tipAttrText(tpl.name)}</b><br>${q.name} · ${companionRoleLabel(tpl.role)} · ${traitText}<br>${stateText}<br>${tipAttrText(tpl.desc || '')}`;
}
function companionBondRoadmapHtml(entries) {
  if (typeof COMPANION_BONDS === 'undefined' || !COMPANION_BONDS.length) return '';
  const entryMap = new Map((entries || []).map(entry => [entry.tpl.key, entry]));
  const activeCnt = COMPANION_BONDS.filter(bond => bond.keys.every(key => entryMap.get(key)?.isOwned)).length;
  const cards = COMPANION_BONDS.map(bond => {
    const bondId = companionBondId(bond);
    const members = bond.keys.map(key => {
      const entry = entryMap.get(key);
      const tpl = entry?.tpl || COMPANIONS.find(c => c.key === key);
      return { key, entry, tpl, owned:!!entry?.isOwned };
    });
    const ownedCnt = members.filter(m => m.owned).length;
    const pct = Math.max(6, Math.round((ownedCnt / Math.max(1, members.length)) * 100));
    const active = ownedCnt >= members.length;
    const missing = members.filter(m => !m.owned);
    const nextTarget = missing[0]?.tpl;
    const memberHtml = members.map(m => {
      const tip = companionBondMemberTipHtml(m.tpl, m.entry).replace(/"/g, '&quot;');
      const icon = m.tpl ? companionIconHtml(m.tpl, 22) : '🐾';
      return `<span class="comp-bond-member ${m.owned ? 'owned' : 'missing'}" data-tip="${tip}" title="${m.tpl ? tipAttrText(m.tpl.name) : m.key}">${icon}</span>`;
    }).join('');
    const route = active
      ? '全员入队,属性已计入角色面板'
      : `下一目标: ${tipAttrText(nextTarget?.name || missing.map(m => m.key).join('、'))} · ${nextTarget ? `${compQuality(nextTarget).name}/${companionRoleLabel(nextTarget.role)}` : '继续抽取'}`;
    const tracked = companionFilters.bond === bondId;
    const actionText = active ? '查看成员' : tracked ? '追踪中' : '追踪缺口';
    return `<div class="comp-bond-card ${active ? 'active' : ''}" style="--bond-pct:${pct}%">
      <div class="comp-bond-card-head">
        <b>${active ? '✅' : '🔒'} ${tipAttrText(bond.name)}</b>
        <span>${ownedCnt}/${members.length} · ${active ? '已激活' : `差 ${missing.length} 名`}</span>
      </div>
      <div class="comp-bond-members">${memberHtml}</div>
      <div class="comp-bond-progress"><i></i></div>
      <div class="comp-bond-effect">${tipAttrText(companionBondModText(bond) || bond.desc || '')}</div>
      <div class="comp-bond-route">${tipAttrText(route)}</div>
      <div class="comp-bond-actions">
        <button class="${tracked ? 'gold' : 'primary'}" data-action="trackcompbond" data-bond="${bondId}">${actionText}</button>
      </div>
    </div>`;
  }).join('');
  return `<div class="comp-bond-roadmap">
    <div class="comp-bond-roadmap-head">
      <div><b>⚜️ 羁绊路线图</b><div class="muted" style="font-size:10px">集齐成员后立即生效,属性会进入角色面板。</div></div>
      <span>${activeCnt}/${COMPANION_BONDS.length} 激活</span>
    </div>
    <div class="comp-bond-grid">${cards}</div>
  </div>`;
}
function companionSupportPanelHtml(entries) {
  const maxSlots = (typeof companionSupportMaxSlots === 'function') ? companionSupportMaxSlots() : 2;
  const supportEntries = (typeof companionSupportEntries === 'function') ? companionSupportEntries() : [];
  const used = new Set(supportEntries.map(e => e.key));
  const activeKey = getActiveCompanion()?.key;
  const candidates = (entries || []).filter(e => e.isOwned && e.tpl.key !== activeKey && !used.has(e.tpl.key) && companionUseGateInfo(e.tpl).allowed).slice().sort((a, b) => {
    const av = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(a.tpl, a.owned) : null;
    const bv = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(b.tpl, b.owned) : null;
    const aq = compQuality(a.tpl), bq = compQuality(b.tpl);
    return (bv ? 1 : 0) - (av ? 1 : 0) || ((a.tpl.quality === 'white' || a.tpl.quality === 'green') ? -1 : 0) - ((b.tpl.quality === 'white' || b.tpl.quality === 'green') ? -1 : 0) || companionQualityCompare(a, b);
  }).slice(0, 8);
  const slotCards = Array.from({ length:maxSlots }, (_, i) => {
    const entry = supportEntries[i];
    if (!entry) return `<div class="comp-support-slot empty"><b>支援位 ${i + 1}</b><span>空</span></div>`;
    const q = compQuality(entry.tpl);
    const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(entry.tpl.key) : null;
    const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(entry.tpl) : null;
    const veteran = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(entry.tpl, entry.comp) : null;
    return `<div class="comp-support-slot filled">
      <div class="comp-support-head"><b>${companionIconHtml(entry.tpl, 18)} ${tipAttrText(entry.tpl.name)}</b><span class="${q.cls}">${q.name}</span></div>
      ${unique ? `<div class="muted">${unique.icon || '✦'} ${tipAttrText(unique.name)} · ${(entry.comp.stars || 1)}星${veteran ? ` · ${veteran.icon}${veteran.name}` : ''}</div>` : `<div class="muted">${(entry.comp.stars || 1)}星${veteran ? ` · ${veteran.icon}${veteran.name}` : ''}</div>`}
      ${spec ? companionCombatSpecialLineHtml(entry.tpl, entry.comp, { support:true, className:'muted', extra:'支援位触发' }) : ''}
      <button data-action="compsupport" data-key="${entry.tpl.key}">移出支援</button>
    </div>`;
  }).join('');
  const candidateHtml = candidates.map(entry => {
    const q = compQuality(entry.tpl);
    const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(entry.tpl.key) : null;
    const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(entry.tpl) : null;
    const veteran = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(entry.tpl, entry.owned) : null;
    const candidateTip = spec ? companionTipAttr(companionCombatSpecialTipHtml(entry.tpl, entry.owned, { support:true })) : '';
    return `<button class="comp-support-candidate${spec ? ' comp-tip' : ''}" ${spec ? `data-tip="${candidateTip}"` : ''} data-action="compsupport" data-key="${entry.tpl.key}">
      ${companionIconHtml(entry.tpl, 16)}<span>${tipAttrText(entry.tpl.name)}</span><b class="${q.cls}">${q.name}</b><em>${spec?.icon || unique?.icon || '🌟'}${tipAttrText(spec?.name || unique?.name || '专属')}</em>${veteran ? `<i>${veteran.icon}</i>` : ''}
    </button>`;
  }).join('');
  return `<div class="comp-support-panel">
    <div class="comp-support-title">
      <div><b>🛡️ 支援随从</b><div class="muted">支援位不普攻,但会以较低强度触发专属战斗机制；${typeof companionUseRuleText === 'function' ? companionUseRuleText() : '高品质随从随等级解锁。'}</div></div>
      <span>${supportEntries.length}/${maxSlots}</span>
    </div>
    <div class="comp-support-slots">${slotCards}</div>
    ${candidateHtml ? `<div class="comp-support-candidates">${candidateHtml}</div>` : '<div class="muted" style="font-size:10px">暂无可加入支援位的空闲随从。</div>'}
  </div>`;
}
function companionAdvisorPanelHtml(entries) {
  const owned = entries.filter(e => e.isOwned);
  if (!owned.length) {
    return `<div class="comp-advisor-panel">
      <div class="comp-advisor-title"><b>🧭 随从作战顾问</b><span>先抽取随从解锁推荐</span></div>
      <div class="muted" style="font-size:10px">获得随从后,这里会按出战定位、升星进度和羁绊缺口给出培养建议。</div>
    </div>`;
  }
  const busy = typeof companionMissionBusyKeys === 'function' ? companionMissionBusyKeys() : new Set();
  const usableOwned = owned.filter(entry => companionUseGateInfo(entry.tpl).allowed);
  const roleCards = ['tank','dps','heal'].map(role => {
    const best = usableOwned.slice().sort((a,b) => companionAdvisorScore(b, role) - companionAdvisorScore(a, role))[0];
    if (!best) return '';
    const tpl = best.tpl;
    const q = compQuality(tpl);
    const score = companionAdvisorScore(best, role);
    const compIconHtml = companionIconHtml(tpl, 18);
    const busyText = busy.has(tpl.key) ? '<span class="comp-advisor-warn">派遣中</span>' : '';
    const action = best.isActive
      ? '<span class="comp-advisor-state">出战中</span>'
      : `<button class="primary" data-action="usecomp" data-idx="${best.idx}" ${busy.has(tpl.key) ? 'disabled' : ''}>出战</button>`;
    return `<div class="comp-advisor-card">
      <div class="comp-advisor-card-head"><b>${roleTag(role)}</b><span>${Math.round(score)}分</span></div>
      <div class="comp-advisor-main">${compIconHtml}<div><b>${tipAttrText(tpl.name)}</b><div class="muted">${companionAdvisorReason(best, role)} ${busyText}</div></div></div>
      <div class="comp-advisor-actions">${action}</div>
    </div>`;
  }).join('');
  const upgradeCards = owned.map(entry => {
    const cost = getUpgradeCost(entry.owned);
    const q = compQuality(entry.tpl);
    const ratio = cost.maxed ? 0 : cost.have / Math.max(1, cost.need);
    return { entry, cost, q, ratio, score:(ratio * 100) + ({orange:24,purple:18,blue:12,green:6,white:2}[q.key] || 0) };
  }).filter(x => !x.cost.maxed).sort((a,b) => b.score - a.score).slice(0, 3).map(x => {
    const compIconHtml = companionIconHtml(x.entry.tpl, 16);
    const pct = Math.max(6, Math.min(100, Math.round(x.ratio * 100)));
    return `<div class="comp-advisor-upgrade">
      <div>${compIconHtml} <b>${tipAttrText(x.entry.tpl.name)}</b> <span class="${x.q.cls}">${x.q.name}</span></div>
      <div class="comp-advisor-progress"><i style="width:${pct}%"></i></div>
      <div class="muted">${x.cost.have}/${x.cost.need} 精华 · ${x.entry.owned.stars || 1}→${(x.entry.owned.stars || 1) + 1}星 · ${companionAdvisorReason(x.entry, x.entry.tpl.role)}</div>
    </div>`;
  }).join('');
  const ownedMap = new Map(owned.map(e => [e.tpl.key, e]));
  const bondCards = (typeof COMPANION_BONDS !== 'undefined' ? COMPANION_BONDS : []).map(bond => {
    const missing = bond.keys.filter(k => !ownedMap.has(k));
    const ownedCnt = bond.keys.length - missing.length;
    return { bond, missing, ownedCnt };
  }).filter(x => x.missing.length > 0 && x.ownedCnt > 0).sort((a,b) => a.missing.length - b.missing.length || b.ownedCnt - a.ownedCnt).slice(0, 4).map(x => {
    const missingNames = x.missing.map(k => COMPANIONS.find(c => c.key === k)?.name || k).join('、');
    const modTxt = companionBondModText(x.bond);
    return `<div class="comp-advisor-bond">
      <div><b>🔒 ${tipAttrText(x.bond.name)}</b> <span>${x.ownedCnt}/${x.bond.keys.length}</span></div>
      <div class="muted">缺: ${tipAttrText(missingNames)} · ${tipAttrText(modTxt)}</div>
    </div>`;
  }).join('');
  return `<div class="comp-advisor-panel">
    <div class="comp-advisor-title">
      <div><b>🧭 随从作战顾问</b><div class="muted" style="font-size:10px">按当前收藏、星级、定位、特性和派遣占用给出建议。</div></div>
      <span>${owned.length}/${COMPANIONS.length} 已收集</span>
    </div>
    <div class="comp-advisor-grid">${roleCards}</div>
    <div class="comp-advisor-subgrid">
      <div class="comp-advisor-section"><b>⭐ 升星优先</b>${upgradeCards || '<div class="muted" style="font-size:10px">已拥有随从都已满星。</div>'}</div>
      <div class="comp-advisor-section"><b>⚜️ 羁绊追踪</b>${bondCards || '<div class="muted" style="font-size:10px">暂无接近完成的羁绊。</div>'}</div>
    </div>
  </div>`;
}
function companionMissionTimeText(ms){
  if (ms <= 0) return '可领取';
  return fmtCd(Math.ceil(ms / 1000));
}
function companionMissionScoreTipHtml(tpl, comp, mission, score, rewardText) {
  if (!tpl || !comp || !mission) return '';
  const q = compQuality(tpl);
  const stars = Math.max(1, comp.stars || 1);
  const traits = companionTraitFlags(tpl);
  const qScore = ({white:4, green:10, blue:18, purple:28, orange:40})[q.key] || 4;
  const roleScore = tpl.role === mission.role ? 18 : 0;
  const traitScore = traits[mission.trait] ? 14 : 0;
  const skillCount = (tpl.skills || []).length + (tpl.signature ? 1 : 0);
  const skillScore = Math.min(16, skillCount * 3);
  const total = Math.round(score || (typeof companionMissionScore === 'function' ? companionMissionScore(tpl, comp, mission) : 0));
  const traitLabel = COMPANION_TRAIT_META[mission.trait]?.label || mission.trait;
  const rows = [
    `基础指挥桌 +28`,
    `品质 ${q.name} +${qScore}`,
    `星级 ${stars}星 +${stars * 7}`,
    `定位 ${companionRoleLabel(tpl.role)}${roleScore ? ` 匹配 +${roleScore}` : ` / 需要${companionRoleLabel(mission.role)} +0`}`,
    `特性 ${traitLabel}${traitScore ? ` 匹配 +${traitScore}` : ' 未命中 +0'}`,
    `技能槽 ${skillCount}个 +${skillScore}`,
  ].map(x => tipAttrText(x)).join('<br>');
  const result = total >= 75 ? '高完成度:奖励预览按大成功估算' : '普通完成度:仍可完成,但额外奖励较少';
  return `<b>${tipAttrText(tpl.name)} · ${tipAttrText(mission.name)}</b><br>${rows}<br><b>完成度 ${total}%</b><br>${tipAttrText(result)}${rewardText ? `<br>预览: ${tipAttrText(rewardText)}` : ''}`;
}
function companionMissionRewardPreviewHtml(mission) {
  const r = mission?.reward || {};
  const bits = [];
  if (r.gold) bits.push({ icon:'💰', text:`金币 ${r.gold}+等级`, tone:'gold' });
  if (r.essence) bits.push({ icon:'✨', text:`精华 ${r.essence}+等级`, tone:'essence' });
  if (r.honor) bits.push({ icon:'⚔️', text:`荣誉 ${r.honor}+等级`, tone:'honor' });
  if (r.gemBonusChance) bits.push({ icon:'💎', text:`钻石 ${Math.round(r.gemBonusChance * 100)}%+`, tone:'ticket' });
  if (!bits.length) return '';
  const tip = `<b>${tipAttrText(mission.name)}奖励</b><br>${bits.map(b => tipAttrText(`${b.icon} ${b.text}`)).join('<br>')}<br>${tipAttrText('品质、完成度和星级会放大奖励；大成功会额外提高收益。')}`.replace(/"/g, '&quot;');
  return `<div class="comp-mission-reward-preview" data-tip="${tip}">
    ${bits.map(b => `<span class="is-${b.tone}">${b.icon} ${tipAttrText(b.text)}</span>`).join('')}
  </div>`;
}
function companionMissionRosterHtml(activeRuns, slots) {
  const comps = (state.companions || []).map(comp => {
    const tpl = COMPANIONS.find(t => t.key === comp.key);
    return tpl ? { comp, tpl } : null;
  }).filter(Boolean);
  const activeKey = getActiveCompanion()?.key;
  const busyMap = new Map((activeRuns || []).map(run => [run.compKey, run]));
  const free = comps.filter(entry => entry.comp.key !== activeKey && !busyMap.has(entry.comp.key));
  const owned = comps.length;
  const nextNeed = slots >= 4 ? null : Math.max(2, slots * 8);
  const nextText = nextNeed ? `下一栏位: ${owned}/${nextNeed} 随从` : '派遣栏位已满级';
  const chips = comps.slice().sort((a, b) => {
    const stateScore = entry => entry.comp.key === activeKey ? 2 : busyMap.has(entry.comp.key) ? 1 : 0;
    return stateScore(a) - stateScore(b) || (compQuality(b.tpl).mult - compQuality(a.tpl).mult) || ((b.comp.stars || 1) - (a.comp.stars || 1));
  }).slice(0, 10).map(entry => {
    const q = compQuality(entry.tpl);
    const busy = busyMap.get(entry.comp.key);
    const stateLabel = entry.comp.key === activeKey ? '出战' : busy ? '执行中' : '空闲';
    const stateCls = entry.comp.key === activeKey ? 'active' : busy ? 'busy' : 'free';
    const mission = busy ? companionMissionType(busy.key) : null;
    const reason = entry.comp.key === activeKey
      ? '出战随从不能派遣'
      : busy
        ? `正在执行「${mission?.name || '派遣任务'}」`
        : '可执行派遣任务';
    const tip = `<b>${tipAttrText(entry.tpl.name)}</b><br>${q.name} · ${entry.comp.stars || 1}星 · ${companionRoleLabel(entry.tpl.role)}<br>${tipAttrText(reason)}`.replace(/"/g, '&quot;');
    return `<span class="comp-mission-roster-chip ${stateCls}" data-tip="${tip}">${companionIconHtml(entry.tpl, 16)} ${tipAttrText(entry.tpl.name)}<b>${stateLabel}</b></span>`;
  }).join('');
  const hidden = Math.max(0, comps.length - 10);
  return `<div class="comp-mission-roster">
    <div class="comp-mission-roster-head">
      <b>🧾 派遣名册</b>
      <span>空闲 ${free.length}/${owned} · ${nextText}</span>
    </div>
    <div class="comp-mission-roster-chips">${chips}${hidden ? `<span class="comp-mission-roster-chip more">+${hidden}</span>` : ''}</div>
  </div>`;
}
function companionMissionPanelHtml(entries){
  if (typeof COMPANION_MISSION_TYPES === 'undefined' || typeof ensureCompanionMissionState !== 'function') return '';
  const ms = ensureCompanionMissionState();
  const slots = typeof companionMissionSlots === 'function' ? companionMissionSlots() : 1;
  const active = Array.isArray(ms.active) ? ms.active : [];
  const now = Date.now();
  const readyCount = active.filter(run => (run.endAt || 0) <= now).length;
  const available = typeof companionMissionAvailableEntries === 'function' ? companionMissionAvailableEntries() : [];
  const activeCards = active.map(run => {
    const mission = typeof companionMissionType === 'function' ? companionMissionType(run.key) : null;
    const entry = typeof companionMissionCompEntry === 'function' ? companionMissionCompEntry(run.compKey) : null;
    const tpl = entry?.tpl;
    const remain = Math.max(0, (run.endAt || 0) - now);
    const total = Math.max(1, (run.endAt || 0) - (run.startAt || now));
    const progress = Math.max(4, Math.min(100, Math.round(((total - remain) / total) * 100)));
    const q = tpl ? compQuality(tpl) : null;
    const claim = remain <= 0;
    const compIconHtml = tpl ? companionIconHtml(tpl, 18) : '🐾';
    const score = Math.round(run.score || 0);
    const scoreTip = tpl && mission ? companionMissionScoreTipHtml(tpl, entry.comp, mission, score).replace(/"/g, '&quot;') : '';
    return `<div class="comp-mission-active-card ${claim ? 'ready' : ''}">
      <div class="comp-mission-card-head">
        <b>${mission?.icon || '📜'} ${tipAttrText(mission?.name || '派遣任务')}</b>
        <span>${claim ? '完成' : companionMissionTimeText(remain)}</span>
      </div>
      <div class="muted" style="font-size:10px">${compIconHtml} ${tipAttrText(tpl?.name || run.compKey)}${q ? ` · <span class="${q.cls}">${q.name}</span>` : ''} · <span class="comp-mission-score" data-tip="${scoreTip}">完成度 ${score}%</span></div>
      <div class="comp-mission-bar"><i style="width:${progress}%"></i></div>
      <button class="gold" data-action="claimcompmission" data-id="${tipAttrText(run.id)}" ${claim ? '' : 'disabled'}>${claim ? '领取战报' : '执行中'}</button>
    </div>`;
  }).join('');
  const missionCards = COMPANION_MISSION_TYPES.map(mission => {
    const ranked = available.map(entry => ({
      entry,
      score: typeof companionMissionScore === 'function' ? companionMissionScore(entry.tpl, entry.comp, mission) : 50,
    })).sort((a,b)=>b.score-a.score).slice(0, 3);
    const best = ranked[0];
    const bestAction = best ? (() => {
      const q = compQuality(best.entry.tpl);
      const preview = typeof companionMissionReward === 'function' ? companionMissionReward(mission, best.entry.tpl, best.entry.comp, best.score, best.score >= 75) : {};
      const reward = typeof companionMissionRewardText === 'function' ? companionMissionRewardText(preview, q.name) : '';
      const scoreTip = companionMissionScoreTipHtml(best.entry.tpl, best.entry.comp, mission, best.score, reward).replace(/"/g, '&quot;');
      const compIconHtml = companionIconHtml(best.entry.tpl, 18);
      return `<button class="comp-mission-best" data-action="startcompmission" data-mission="${mission.key}" data-comp="${best.entry.comp.key}" data-tip="${scoreTip}" ${active.length >= slots ? 'disabled' : ''}>
        <span>${compIconHtml} 最佳派遣: ${tipAttrText(best.entry.tpl.name)}</span><b>${Math.round(best.score)}%</b>
      </button>`;
    })() : `<button class="comp-mission-best" disabled><span>没有空闲随从</span><b>--</b></button>`;
    const candidateButtons = ranked.length ? ranked.map(({entry, score}) => {
      const q = compQuality(entry.tpl);
      const preview = typeof companionMissionReward === 'function' ? companionMissionReward(mission, entry.tpl, entry.comp, score, score >= 75) : {};
      const reward = typeof companionMissionRewardText === 'function' ? companionMissionRewardText(preview, q.name) : '';
      const compIconHtml = companionIconHtml(entry.tpl, 16);
      const scoreTip = companionMissionScoreTipHtml(entry.tpl, entry.comp, mission, score, reward).replace(/"/g, '&quot;');
      return `<button class="comp-mission-send" data-action="startcompmission" data-mission="${mission.key}" data-comp="${entry.comp.key}" data-tip="${scoreTip}" title="${tipAttrText(reward)}" ${active.length >= slots ? 'disabled' : ''}>
        ${compIconHtml}<span>${tipAttrText(entry.tpl.name)}</span><b>${Math.round(score)}%</b>
      </button>`;
    }).join('') : '<div class="muted" style="font-size:10px">没有空闲随从。出战随从和执行任务中的随从不能派遣。</div>';
    const matchText = `${companionRoleLabel(mission.role)} / ${COMPANION_TRAIT_META[mission.trait]?.label || mission.trait}`;
    return `<div class="comp-mission-card">
      <div class="comp-mission-card-head">
        <b>${mission.icon} ${mission.name}</b>
        <span>${mission.minutes}分钟</span>
      </div>
      <div class="muted" style="font-size:10px;line-height:1.45">${mission.desc}</div>
      <div class="comp-mission-match">推荐: ${tipAttrText(matchText)}</div>
      ${companionMissionRewardPreviewHtml(mission)}
      ${bestAction}
      <div class="comp-mission-candidates">${candidateButtons}</div>
    </div>`;
  }).join('');
  const lastReports = (ms.history || []).slice(0, 4).map(h => {
    const reward = typeof companionMissionRewardText === 'function' ? companionMissionRewardText(h.reward || {}, h.quality) : '';
    const scoreText = h.score ? `${Math.round(h.score)}%` : '--';
    const qCls = h.qualityKey ? `r-${h.qualityKey === 'orange' ? 'legend' : h.qualityKey === 'purple' ? 'epic' : h.qualityKey === 'blue' ? 'rare' : h.qualityKey === 'green' ? 'uncommon' : 'common'}` : '';
    return `<div class="comp-mission-report ${h.success ? 'success' : ''}">
      <div class="comp-mission-report-head">
        <b>${h.success ? '✅ 大成功' : '📜 完成'} · ${tipAttrText(h.name || '派遣')}</b>
        <span>${scoreText}</span>
      </div>
      <div class="comp-mission-report-meta">
        ${tipAttrText(h.comp || '随从')}${h.quality ? ` · <span class="${qCls}">${tipAttrText(h.quality)}</span>` : ''}${h.stars ? ` · ${h.stars}星` : ''}${h.durationMin ? ` · ${h.durationMin}分钟` : ''}
      </div>
      <div class="comp-mission-report-reward">${tipAttrText(reward || '少量资源')}</div>
    </div>`;
  }).join('');
  return `<div class="comp-mission-panel">
    <div class="comp-mission-title">
      <div>
        <b>🗺️ 随从派遣</b>
        <div class="muted" style="font-size:10px">空闲随从可执行离线任务；品质、星级、定位和特性匹配会提高完成度与奖励。</div>
      </div>
      <div class="comp-mission-title-actions">
        <span>${active.length}/${slots} 栏位 · 已完成 ${ms.totalCompleted || 0}</span>
        ${readyCount ? `<button class="gold" data-action="claimallcompmissions">领取全部×${readyCount}</button>` : ''}
      </div>
    </div>
    ${activeCards ? `<div class="comp-mission-active-grid">${activeCards}</div>` : ''}
    ${companionMissionRosterHtml(active, slots)}
    <div class="comp-mission-grid">${missionCards}</div>
    ${lastReports ? `<div class="comp-mission-history"><div class="comp-mission-history-title">最近战报</div>${lastReports}</div>` : ''}
  </div>`;
}
function companionSetFilter(group, value){
  if (!Object.prototype.hasOwnProperty.call(companionFilters, group)) return;
  if (group === 'sort') {
    companionSetSort(value);
    return;
  }
  companionFilters[group] = companionFilters[group] === value ? 'all' : value;
  renderCompanion();
}
function companionSetSort(value){
  if (!COMPANION_SORT_OPTIONS.some(opt => opt.value === value)) return;
  companionFilters.sort = value;
  renderCompanion();
}
function companionShowDetail(key){
  companionDetailKey = key || '';
  companionSheetTab = 'roster';
  renderCompanion();
}
function companionCloseDetail(){
  companionDetailKey = '';
  renderCompanion();
}
function companionTrackBond(id){
  const nextId = companionFilters.bond === id ? 'all' : id;
  companionFilters.bond = nextId;
  const bond = companionBondById(nextId);
  if (bond) {
    const missing = companionBondMissingKeys(bond);
    companionFilters.ownership = missing.length ? 'missing' : 'all';
    companionFilters.quality = 'all';
    companionFilters.role = 'all';
    companionFilters.trait = 'all';
  }
  renderCompanion();
}
function companionClearBondTrack(){
  companionFilters.bond = 'all';
  renderCompanion();
}
function companionSetSearch(value){
  companionFilters.query = String(value || '').trim();
  renderCompanion();
  const input = $('companion-search');
  if (input) {
    input.focus();
    const end = input.value.length;
    if (typeof input.setSelectionRange === 'function') input.setSelectionRange(end, end);
  }
}
function companionClearSearch(){
  companionFilters.query = '';
  renderCompanion();
}
function companionResetFilters(){
  companionFilters = Object.assign({}, COMPANION_FILTER_DEFAULTS);
  renderCompanion();
}
function companionSetSheetTab(tab){
  if (!COMPANION_SHEET_TABS.some(t => t.key === tab)) return;
  companionSheetTab = tab;
  renderCompanion();
}
function companionSheetTabsHtml(entries){
  const owned = (state.companions || []).length;
  const support = Array.isArray(state.companionSupport) ? state.companionSupport.length : 0;
  const bondCount = (typeof activeCompanionBonds === 'function') ? activeCompanionBonds().length : 0;
  const missionReady = state.companionMissions?.active
    ? state.companionMissions.active.filter(m => (m.endAt || 0) <= Date.now()).length
    : 0;
  const badge = {
    roster: `${owned}/${COMPANIONS.length}`,
    draw: (state.gem || 0) >= COMPANION_DRAW_GEM ? Math.floor(state.gem / COMPANION_DRAW_GEM) : '',
    combat: support ? `${support}/2` : '',
    bond: bondCount || '',
    mission: missionReady || '',
  };
  const buttons = COMPANION_SHEET_TABS.map(tab => {
    const active = companionSheetTab === tab.key;
    const b = badge[tab.key];
    return `<button class="comp-sheet-tab ${active ? 'active' : ''}" data-action="compsheettab" data-value="${tab.key}">${tab.icon} ${tab.label}${b !== '' ? `<span>${b}</span>` : ''}</button>`;
  }).join('');
  return `<div class="comp-sheet-tabs">${buttons}</div>`;
}
function companionPanelRenderSig(){
  const compList = (state.companions || []).map(c => `${c.key}:${c.stars||1}:${c.awakened?1:0}:${c.awakenRank||0}:${c.familiarity||0}`).sort().join('|');
  const shards = state.essence || 0;
  const active = `${state.activeCompanion}|${getActiveCompanion()?.key || ''}`;
  const support = Array.isArray(state.companionSupport) ? state.companionSupport.join('|') : '';
  const bonds = (typeof activeCompanionBonds==='function' ? activeCompanionBonds() : []).map(b=>b.name).join('|');
  const filters = `${Object.values(companionFilters).join('|')}#${companionDetailKey || ''}`;
  const wishlist = companionWishlistKeys().join('|');
  const skillSig = (typeof COMPANIONS !== 'undefined' ? COMPANIONS : [])
    .map(c => `${c.key}:${(c.skills || []).length}:${(c.skills || []).filter(s => s._legendSkill).map(s => s.name).join(',')}:${(c.skills || []).filter(s => s._extraSkill).length}:${c.signature?.name || ''}`)
    .join('|');
  const missions = state.companionMissions?.active
    ? state.companionMissions.active.map(m => `${m.id}:${m.endAt}:${m.compKey}`).join('|') + `#${state.companionMissions.totalCompleted || 0}#${Math.floor(Date.now()/30000)}`
    : '';
  return [state.cls||'', state.hero?.lvl||0, state.gem||0, active, support, compList, shards, bonds, filters, wishlist, skillSig, missions, companionSheetTab].join('||');
}
function renderCompanion() {
  $('gem-cost').textContent = `(消耗${COMPANION_DRAW_GEM}💎 · 技能含定位招牌技+专属技，品质/星级决定强度)`;
  const cl = $('companion-list');
  if (!cl) return;
  if (typeof ensureCompanionUseEligibility === 'function') ensureCompanionUseEligibility();
  else if (typeof ensureCompanionSupportState === 'function') ensureCompanionSupportState();
  const renderSig = companionPanelRenderSig();
  if (cl.dataset.renderSig === renderSig && cl.dataset.rendered === '1') return;
  const owned = state.companions.length;
  const entries = buildCompanionEntries();
  const filteredEntries = entries.filter(entry => companionMatchesFilters(entry, companionFilters));
  let html = '';

  // ---- 收藏 / 羁绊概览 ----
  const qLabel = {white:'白',green:'绿',blue:'蓝',purple:'紫',orange:'橙'};
  html += `<div class="ascend-box">
    <div style="font-weight:bold">🐾 随从收藏 <span class="muted" style="font-size:11px">${owned}/${COMPANIONS.length}</span></div>
    <div class="muted" style="font-size:10px;margin-top:2px">收藏被动: 每随从 +0.05%攻击 / +0.08%生命 (当前 +${Math.min(owned*0.05,1.2).toFixed(2)}% / +${Math.min(owned*0.08,1.8).toFixed(2)}%)</div>
    <div class="muted" style="font-size:10px;margin-top:2px;color:#fde68a">🔒 战斗使用: ${tipAttrText(typeof companionUseRuleText === 'function' ? companionUseRuleText() : '高品质随从随等级解锁。')}</div>`;
  // 已满星品质提示
  const ownedM = {}; for(const c of state.companions) ownedM[c.key] = c;
  const fullQ = ['white','green','blue','purple','orange'].filter(qk => {
    const ofQ = COMPANIONS.filter(t => compQuality(t).key === qk);
    return ofQ.length && ofQ.every(t => { const c = ownedM[t.key]; return c && (c.stars||1) >= 5 && (typeof companionIsAwakened !== 'function' || companionIsAwakened(c)); });
  });
  if(fullQ.length) html += `<div class="muted" style="font-size:10px;margin-top:2px;color:var(--accent)">✅ 已完成品质: ${fullQ.map(k=>qLabel[k]).join(' ')} (全员5星且觉醒,不再抽到)</div>`;
  html += `</div>`;

  html += companionSheetTabsHtml(entries);
  if (companionSheetTab === 'draw') {
    html += `<div class="comp-sheet-pane">${companionDrawGuideHtml(entries)}${companionWishlistPanelHtml(entries)}${companionGlossaryPanelHtml()}</div>`;
    cl.innerHTML = html;
    cl.dataset.renderSig = renderSig;
    cl.dataset.rendered = '1';
    return;
  }
  if (companionSheetTab === 'combat') {
    html += `<div class="comp-sheet-pane">${companionSupportPanelHtml(entries)}${companionPowerPanelHtml(entries)}</div>`;
    cl.innerHTML = html;
    cl.dataset.renderSig = renderSig;
    cl.dataset.rendered = '1';
    return;
  }
  if (companionSheetTab === 'bond') {
    html += `<div class="comp-sheet-pane">${companionBondRoadmapHtml(entries)}${companionAdvisorPanelHtml(entries)}</div>`;
    cl.innerHTML = html;
    cl.dataset.renderSig = renderSig;
    cl.dataset.rendered = '1';
    return;
  }
  if (companionSheetTab === 'mission') {
    html += `<div class="comp-sheet-pane">${companionMissionPanelHtml(entries)}</div>`;
    cl.innerHTML = html;
    cl.dataset.renderSig = renderSig;
    cl.dataset.rendered = '1';
    return;
  }

  html += companionFilterPanelHtml(entries);
  html += companionDetailPanelHtml(entries);

  // ---- 出战随从 ----
  const act = getActiveCompanion();
  if (act) {
    const tpl = COMPANIONS.find(c=>c.key===act.key);
    const q = compQuality(tpl);
    const st = computeCompanionStats();
    const role = (typeof ROLE_BONUS==='object'&&ROLE_BONUS[tpl?.role])||{};
    const starF = 1+0.2*((act.stars||1)-1);
    const ownTxt = Object.entries(tpl?.bonus||{}).map(([k,v])=>(typeof fmtMod==='function')?fmtMod(k,+(v*starF).toFixed(1)):k+'+'+v).join(' ');
    const roleTxt = Object.entries(role).map(([k,v])=>(typeof fmtMod==='function')?fmtMod(k,v):k+'+'+v).join(' ');
    const compIconHtml = companionIconHtml(tpl, 18);
    const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(tpl.key) : null;
    const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(tpl) : null;
    const uniqueSummary = (typeof companionUniqueTraitSummary === 'function') ? companionUniqueTraitSummary(tpl) : '';
    const fit = (typeof companionDungeonFitInfo === 'function') ? companionDungeonFitInfo(tpl, (typeof companionCurrentDungeon === 'function' ? companionCurrentDungeon() : null)) : null;
    html += `<div class="shop-item${companionCardTrackClass(tpl)}" style="border-color:var(--${q.cls==='r-legend'?'legend':q.cls==='r-epic'?'epic':'border'})">
      <div class="row"><b>${compIconHtml} ${tpl?.name}</b><span class="pill" style="background:var(--accent);color:#000">出战中</span></div>
      <div class="muted"><span class="${q.cls}">${q.name}</span> · ${'⭐'.repeat(act.stars||1)} · ${roleTag(tpl?.role)} · ${(tpl?.skills?.length||0)}主动${tpl?.signature?'+1专属':''} · 新增品质战技 +${companionQualitySkillCount(tpl)}</div>
      ${companionMetaBadges(tpl)}
      ${companionCombatSummaryHtml(tpl, act, { compact:true })}
      ${companionBondChipsHtml(tpl, entries)}
      <div class="muted" style="font-size:10px">参战属性: 攻${fmt(st?.atk||0)} 防${fmt(st?.def||0)} 血${fmt(st?.hpMax||0)}</div>
      <div class="muted" style="font-size:10px;color:#6ee7b7">专属加成: ${ownTxt||'无'}</div>
      <div class="muted" style="font-size:10px;color:#93c5fd">定位加成: ${roleTxt||'无'}</div>
      ${unique ? `<div class="muted" style="font-size:10px;color:#bae6fd">独有性质: ${unique.icon || '✦'} ${unique.name}${uniqueSummary ? ` · ${uniqueSummary}` : ''}</div>` : ''}
      ${tpl?.signature?`<div class="muted" style="font-size:10px;color:#fcd34d">专属技: ${(typeof skillIcon === 'function') ? skillIcon(tpl.signature.name, 14, tpl.signature.icon||'✨') : (tpl.signature.icon||'✨')} ${tpl.signature.name}${tpl.signature.mode==='passive'?' [被动]':''}</div>`:''}
      ${companionLegendSkillHtml(tpl, true)}
      ${companionAwakenSkillHtml(tpl, act, true)}
      ${spec ? companionCombatSpecialLineHtml(tpl, act, { extra:fit?.score ? `当前副本匹配 ${fit.label}` : '' }) : ''}
      ${companionUpgradePreviewHtml(tpl, act, { compact:true })}
      ${companionAwakenPreviewHtml(tpl, act, { compact:true })}
      <div class="comp-skills">${compSkillChips(tpl, act)}</div>
      <div class="comp-card-actions">
        <button data-action="compdetail" data-key="${tpl.key}">详情</button>
        <button data-action="compwish" data-key="${tpl.key}">${companionIsWishlisted(tpl.key) ? '取消目标' : '加入目标'}</button>
        ${(() => { const ac = typeof getCompanionAwakenCost === 'function' ? getCompanionAwakenCost(act, tpl) : null; return ac ? `<button class="comp-awaken-btn ${ac.ready ? 'ready' : ''}" data-action="awakencomp" data-idx="${state.activeCompanion}" ${(ac.ready && !ac.awakened) ? '' : 'disabled'}>${ac.awakened ? '已觉醒' : '觉醒'}</button>` : ''; })()}
        <button class="danger" data-action="unequipcomp">休息</button>
      </div>
    </div>`;
  }

  // ---- 已拥有随从 ----
  const ownedList = filteredEntries.filter(entry => entry.isOwned);
  ownedList.sort(companionEntryCompare);
  if (ownedList.some(entry => !entry.isActive)) {
    html += `<div class="detail-label" style="margin-top:6px">🐾 已拥有 (${ownedList.filter(entry => !entry.isActive).length})</div>`;
  }
  for (const entry of ownedList) {
    const { owned:c, idx:i, tpl } = entry;
    if (act && i===state.activeCompanion) continue;
    const q = compQuality(tpl);
    const cost = getUpgradeCost(c);
    const canUp = !cost.maxed && cost.have>=cost.need;
    const compIconHtml = companionIconHtml(tpl, 18);
    const supportActive = (typeof companionSupportIsSlotted === 'function') ? companionSupportIsSlotted(tpl.key) : false;
    const spec = (typeof companionCombatSpecial === 'function') ? companionCombatSpecial(tpl.key) : null;
    const unique = (typeof companionUniqueTrait === 'function') ? companionUniqueTrait(tpl) : null;
    const uniqueSummary = (typeof companionUniqueTraitSummary === 'function') ? companionUniqueTraitSummary(tpl) : '';
    const veteran = (typeof companionVeteranInfo === 'function') ? companionVeteranInfo(tpl, c) : null;
    const useGate = companionUseGateInfo(tpl);
    const useTitle = tipAttrText(companionUseTitle(tpl));
    html += `<div class="shop-item${companionCardTrackClass(tpl)}">
      <div class="row"><b>${compIconHtml} ${tpl.name}</b><span class="${q.cls}">${q.name} · ${(tpl.skills?.length||0)}主动${tpl.signature?'+1专属':''} · 品质战技+${companionQualitySkillCount(tpl)}</span></div>
      <div class="muted" style="font-size:10px">${'⭐'.repeat(c.stars||1)} · ${roleTag(tpl.role)} · ${tpl.desc}</div>
      ${companionMetaBadges(tpl)}
      ${companionCombatSummaryHtml(tpl, c, { compact:true })}
      ${companionBondChipsHtml(tpl, entries)}
      ${unique ? `<div class="muted" style="font-size:10px;color:#bae6fd">独有性质: ${unique.icon || '✦'} ${unique.name}${uniqueSummary ? ` · ${uniqueSummary}` : ''}</div>` : ''}
      ${tpl.signature?`<div class="muted" style="font-size:10px;color:#fcd34d">专属技: ${(typeof skillIcon === 'function') ? skillIcon(tpl.signature.name, 14, tpl.signature.icon||'✨') : (tpl.signature.icon||'✨')} ${tpl.signature.name}${tpl.signature.mode==='passive'?' [被动]':''}</div>`:''}
      ${companionLegendSkillHtml(tpl, true)}
      ${companionAwakenSkillHtml(tpl, c, true)}
      ${spec ? companionCombatSpecialLineHtml(tpl, c, { extra:veteran ? `${veteran.icon}${veteran.name}` : '' }) : ''}
      ${companionUpgradePreviewHtml(tpl, c)}
      ${companionAwakenPreviewHtml(tpl, c, { compact:true })}
      ${companionUseLockNoteHtml(tpl)}
      <div class="comp-skills">${compSkillChips(tpl, c)}</div>
      <div class="row">
        <span class="muted" style="font-size:10px">${cost.maxed ? '已满星' : `升星需 ${cost.need}精华 (现有 ${fmt(cost.have)})`}</span>
        <div style="display:flex;flex-wrap:wrap;gap:3px">
          <button data-action="compdetail" data-key="${tpl.key}">详情</button>
          <button data-action="compwish" data-key="${tpl.key}">${entry.isWished ? '取消目标' : '加入目标'}</button>
          <button class="${supportActive ? 'gold' : ''}" data-action="compsupport" data-key="${tpl.key}" ${(!supportActive && !useGate.allowed) ? 'disabled' : ''} title="${useTitle}">${supportActive ? '取消支援' : '支援'}</button>
          <button class="primary" data-action="usecomp" data-idx="${i}" ${useGate.allowed ? '' : 'disabled'} title="${useTitle}">出战</button>
          <button class="gold" data-action="upgradecomp" data-idx="${i}" ${canUp?'':'disabled'}>${cost.maxed?'满星 ⭐5':'升星 '+(c.stars||1)+'/5'}</button>
          ${(() => { const ac = typeof getCompanionAwakenCost === 'function' ? getCompanionAwakenCost(c, tpl) : null; return ac ? `<button class="comp-awaken-btn ${ac.ready ? 'ready' : ''}" data-action="awakencomp" data-idx="${i}" ${(ac.ready && !ac.awakened) ? '' : 'disabled'}>${ac.awakened ? '已觉醒' : '觉醒'}</button>` : ''; })()}
        </div>
      </div>
    </div>`;
  }

  // ---- 图鉴:未获得(灰色)----
  const missingEntries = filteredEntries.filter(entry => !entry.isOwned).sort(companionEntryCompare);
  const missing = missingEntries.map(entry => entry.tpl);
  if (missing.length) {
    html += `<div class="detail-label" style="margin-top:6px">📖 未获得 (${missing.length})</div>
      <div class="comp-missing-grid">`;
    for (const t of missing) {
      const q = compQuality(t);
      const compIconHtml = companionIconHtml(t, 16);
      html += `<div class="comp-missing-card${companionCardTrackClass(t)}" title="${t.name} · ${q.name} · ${roleTag(t.role)} · ${t.desc}">
        <div><b>${compIconHtml} <span class="${q.cls}">${t.name}</span></b></div>
        ${companionMetaBadges(t)}
        ${companionBondChipsHtml(t, entries)}
        ${companionLegendSkillHtml(t, true)}
        <div class="muted" style="font-size:10px">${t.desc}</div>
        <button class="comp-missing-detail" data-action="compdetail" data-key="${t.key}">详情</button>
        <button class="comp-missing-detail" data-action="compwish" data-key="${t.key}">${companionIsWishlisted(t.key) ? '取消目标' : '加入目标'}</button>
      </div>`;
    }
    html += `</div>`;
  }

  if (owned > 0 && !filteredEntries.length) {
    html += '<div class="muted" style="text-align:center;padding:14px">当前标签下没有符合条件的随从</div>';
  }
  if (owned===0 && missing.length===COMPANIONS.length) {
    html += '<div class="muted" style="text-align:center;padding:14px">还没有随从,点击「抽随从」获取!</div>';
  }
  cl.innerHTML = html;
  cl.dataset.renderSig = renderSig;
  cl.dataset.rendered = '1';
}
