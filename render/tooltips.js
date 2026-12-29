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
// 神器招牌技能 — 战斗界面独立的图标 + 冷却条(每帧更新CD, 仅签名变化时重建DOM)
let _artiSkillSig = '';
function renderArtifactSkillBar(now) {
  const el = $('artifact-skill-bar'); if (!el) return;
  const rank = (typeof artifactSkillRank === 'function') ? artifactSkillRank() : 0;
  if (rank <= 0) { if (el.style.display !== 'none') { el.style.display = 'none'; el.innerHTML = ''; _artiSkillSig = ''; } return; }
  const spec = (typeof activeArtifactSpec === 'function') ? activeArtifactSpec() : null;
  const def = (typeof artifactSkillDef === 'function') ? artifactSkillDef(state.cls, spec) : null;
  if (!def || !def.mul) { if (el.style.display !== 'none') { el.style.display = 'none'; el.innerHTML = ''; _artiSkillSig = ''; } return; }
  const id = (typeof artifactIdentity === 'function') ? artifactIdentity(state.cls, spec) : { color: '#c79c6e' };
  const sig = `${state.cls}:${spec}:${def.name}:${rank}`;
  if (sig !== _artiSkillSig) {
    _artiSkillSig = sig;
    el.style.display = 'flex';
    const iconHtml = (typeof symbolIcon === 'function') ? symbolIcon(def.icon, 16, def.name) : def.icon;
    const tip = `${def.name}｜${(typeof artifactSkillDescText === 'function') ? artifactSkillDescText(def) : ''}`.replace(/"/g, '&quot;');
    el.innerHTML = `<div class="arti-skill-chip" title="${tip}" style="display:flex;align-items:center;gap:6px;padding:3px 10px;background:var(--panel-2);border:1px solid ${id.color};border-radius:14px">
      <span style="font-size:15px;line-height:1">${iconHtml}</span>
      <span style="display:flex;flex-direction:column;line-height:1.2">
        <b style="font-size:11px;color:${id.color}">神器·${def.name} <span style="opacity:.55;font-weight:normal">${rank}/3</span></b>
        <span style="display:flex;align-items:center;gap:5px">
          <span style="width:56px;height:5px;background:rgba(255,255,255,.12);border-radius:3px;overflow:hidden"><i class="arti-cd-fill" style="display:block;height:100%;width:0%;background:${id.color};transition:width .12s linear"></i></span>
          <span class="arti-cd-txt" style="font-size:10px;min-width:30px"></span>
        </span>
      </span>
    </div>`;
  }
  // 每帧更新冷却
  const readyAt = state.artifactSkillCd || 0;
  const remain = Math.max(0, readyAt - now);
  const spdMul = (typeof castSpeedMul === 'function') ? castSpeedMul() : (state.battleSpeed || 1);
  const fullMs = (def.cd || 20) * 1000 / Math.max(0.1, spdMul);
  const fill = el.querySelector('.arti-cd-fill');
  const txt = el.querySelector('.arti-cd-txt');
  const chip = el.querySelector('.arti-skill-chip');
  if (remain <= 0) {
    if (fill) fill.style.width = '100%';
    if (txt) { txt.textContent = '就绪'; txt.style.color = '#34d399'; }
    if (chip) chip.style.boxShadow = `0 0 7px ${id.color}`;
  } else {
    const frac = Math.max(0, Math.min(1, 1 - remain / fullMs));
    if (fill) fill.style.width = (frac * 100).toFixed(0) + '%';
    if (txt) { txt.textContent = (remain / 1000).toFixed(1) + 's'; txt.style.color = 'var(--muted)'; }
    if (chip) chip.style.boxShadow = 'none';
  }
}
function renderBuffBar() {
  const bar = $('buff-bar'); if (!bar) return;
  const now = Date.now();
  const meta = buffMetaForClass();
  const hiddenSkillAuras = new Set([
    'skill_reaction','skill_echo','skill_weave','skill_rhythm','skill_control','skill_weakness',
    'skill_prep','skill_overload','skill_resource','skill_harvest','skill_pact','skill_field',
    'skill_charge','skill_rune','spec_flow','spec_core','spec_proc','spec_stance','spec_tactic'
  ]);
  // 英雄增益
  const buffs = [];
  for (const k in (state.buffs || {})) {
    const exp = state.buffs[k];
    if (!(exp > now)) continue;
    const m = meta[k] || (typeof BUFF_NAMES!=='undefined' && BUFF_NAMES[k]) || { icon: '✨', name: k, desc: '', dr: false };
    buffs.push({ kind: m.dr ? 'dr' : 'buff', icon: m.icon, name: m.name, desc: m.desc, left: Math.ceil((exp - now) / 1000) });
  }
  if (typeof TALENT_AURA_LIBRARY === 'object' && state.talentAuras) {
    for (const k in state.talentAuras) {
      const exp = state.talentAuras[k];
      if (!(exp > now)) continue;
      const m = TALENT_AURA_LIBRARY[k];
      if (!m) continue;
      buffs.push({ kind: 'buff', icon: m.icon || '✨', name: m.name || k, desc: m.desc || '', left: Math.ceil((exp - now) / 1000) });
    }
  }
  if (typeof SKILL_AURA_LIBRARY === 'object' && state.skillRuntime && state.skillRuntime.auras) {
    for (const [k, aura] of Object.entries(state.skillRuntime.auras)) {
      if (!aura) continue;
      if (hiddenSkillAuras.has(k)) continue;
      const m = SKILL_AURA_LIBRARY[k] || (k === 'spec_tactic' ? aura : null);
      if (!m) continue;
      const left = aura.expire ? Math.ceil((aura.expire - now) / 1000) : 0;
      if (aura.expire && aura.expire <= now) continue;
      const stacks = aura.stacks > 1 ? ` · ${aura.stacks}层` : '';
      buffs.push({ kind: 'buff', icon: aura.icon || m.icon || '✨', name: (aura.name || m.name || k) + stacks, base: (aura.name || m.name || k), stacks: aura.stacks > 1 ? aura.stacks : 0, desc: aura.desc || m.desc || '', left });
    }
  }
  buffs.sort((a, b) => a.left - b.left);
  // 吸收护盾(天赋/神器),显示当前可吸收量而非倒计时
  const shieldAmt = Math.floor(Math.max(0, state?.talentState?.shield || 0));
  if (shieldAmt > 0) {
    buffs.unshift({ kind: 'dr', icon: '🛡️', name: '吸收护盾', base: '吸收护盾', desc: '抵消即将受到的伤害', valText: fmt(shieldAmt), left: 0 });
  }
  const enemyBuffs = focusBuffs(now).map(b => ({ kind: 'enemy-buff', icon: b.icon, name: '敌·' + b.name, base: '敌·' + (b.base || b.name), stacks: b.stacks || 0, desc: b.desc, left: b.left }));
  const debuffs = focusDebuffs(now).map(d => ({ kind: 'debuff', icon: d.icon, name: '敌·' + d.name, desc: d.desc, left: d.left }));
  const heroDe = [];
  if (typeof DEBUFF_FX === 'object' && state.heroDebuffs) {
    for (const k in state.heroDebuffs) {
      const d = state.heroDebuffs[k]; if (!(d.expire > now)) continue;
      const fx = DEBUFF_FX[k] || { name: k, icon: '☠️' };
      let desc = fx.name;
      if (k === 'burn') desc = `每秒受到 ${fmt(d.dps || 1)} 持续伤害`;
      else if (fx.desc) desc = fx.desc;
      else if (fx.atkMul) desc = `攻击降低 ${Math.round((1 - fx.atkMul) * 100)}%`;
      else if (fx.spdMul) desc = `攻速降低 ${Math.round((1 - fx.spdMul) * 100)}%`;
      else if (fx.takenMul) desc = `受到伤害 +${Math.round((fx.takenMul - 1) * 100)}%`;
      else if (fx.healMul || fx.regMul) desc = fx.name;
      heroDe.push({ kind: 'self-de', icon: fx.icon, name: '你·' + fx.name, desc, left: Math.ceil((d.expire - now) / 1000) });
    }
  }
  if (state.heroStunUntil > now && !(state.heroDebuffs?.fear?.expire > now) && !(state.heroDebuffs?.freeze?.expire > now)) heroDe.push({ kind:'self-de', icon:'💫', name:'你·眩晕', desc:'无法攻击与施法', left:Math.ceil((state.heroStunUntil-now)/1000) });
  if (state.heroSilenceUntil > now) heroDe.push({ kind:'self-de', icon:'🔇', name:'你·沉默', desc:'无法施放技能', left:Math.ceil((state.heroSilenceUntil-now)/1000) });
  if (state.heroDisarmUntil > now) heroDe.push({ kind:'self-de', icon:'⚔️❌', name:'你·缴械', desc:'无法普通攻击', left:Math.ceil((state.heroDisarmUntil-now)/1000) });
  const selfStates = buffs.concat(heroDe);
  const specMeter = (typeof currentSpecCombatMeter === 'function') ? currentSpecCombatMeter() : null;
  if (specMeter) {
    const tactic = (typeof currentSpecTacticalWindow === 'function') ? currentSpecTacticalWindow() : null;
    const chain = (typeof currentSpecSkillChain === 'function') ? currentSpecSkillChain() : null;
    const reaction = (typeof currentSpecReactionSystem === 'function') ? currentSpecReactionSystem() : null;
    const proc = (typeof currentSpecProcSystem === 'function') ? currentSpecProcSystem() : null;
    const core = (typeof currentSpecCoreSystem === 'function') ? currentSpecCoreSystem() : null;
    const stance = (typeof currentSpecStanceSystem === 'function') ? currentSpecStanceSystem() : null;
    const chainDesc = chain ? ` · 连段: ${chain.name},按顺序放技能可获得奖励` : '';
    const reactionDesc = reaction ? ` · 状态反应: ${reaction.name},打对应状态会追加效果` : '';
    const procDesc = proc ? ` · 临场强化: ${proc.name},下一次合适技能会变强` : '';
    const coreDesc = core ? ` · 核心: ${core.name},满层后用指定技能收束` : '';
    const stanceDesc = stance ? ` · 法则: ${stance.name},短时间改变技能效果` : '';
    const engineText = (typeof specEngineDescText === 'function') ? specEngineDescText() : '';
    const engineDesc = engineText ? ` · 精通强化: ${engineText}` : '';
    const universalDesc = ' · 技能细节看技能按钮说明。';
    selfStates.unshift({
      kind: 'spec-meter',
      icon: specMeter.icon || '✦',
      name: specMeter.name,
      base: '专精机制:' + specMeter.key,
      desc: (specMeter.hint || '') + ` · 当前 ${specMeter.stacks || 0}/${specMeter.max || 0}` + (tactic ? ` · 战术窗口: ${tactic.name},短时间强化对应玩法` : '') + chainDesc + reactionDesc + procDesc + coreDesc + stanceDesc + engineDesc + universalDesc,
      valText: `${specMeter.stacks || 0}/${specMeter.max || 0}`,
      stacks: specMeter.stacks || 0,
      left: 0
    });
  }
  const enemyStates = enemyBuffs.concat(debuffs);

  if (!bar.querySelector('.buff-side.self')) {
    bar.innerHTML = '<div class="buff-side self"><div class="buff-side-title">你</div><div class="buff-side-list"></div></div><div class="buff-side enemy"><div class="buff-side-title">敌</div><div class="buff-side-list"></div></div>';
  }
  diffBuffSide(bar.querySelector('.buff-side.self .buff-side-list'), selfStates, '暂无状态');
  diffBuffSide(bar.querySelector('.buff-side.enemy .buff-side-list'), enemyStates, '暂无状态');
  updateBuffChipTexts(bar.querySelector('.buff-side.self .buff-side-list'), selfStates);
  updateBuffChipTexts(bar.querySelector('.buff-side.enemy .buff-side-list'), enemyStates);
}

/* 差分更新一个 buff-side-list: 按 key 增删 chip, 不重建已有 chip */
function diffBuffSide(listEl, items, emptyText) {
  const existing = new Map();
  listEl.querySelectorAll('.buff-chip').forEach(chip => { existing.set(chip.dataset.key, chip); });
  const desiredKeys = new Set();
  const fragment = document.createDocumentFragment();

  for (const b of items) {
    const key = b.kind + '|' + (b.base || b.name || '');
    if (desiredKeys.has(key)) continue; // 跳过重复key, 防止创建重复chip
    desiredKeys.add(key);
    let chip = existing.get(key);
    if (chip) {
      // 已有 chip 保留(移到 fragment 保持顺序)
      fragment.appendChild(chip);
      existing.delete(key);
    } else {
      // 新建 chip
      chip = document.createElement('div');
      chip.className = 'buff-chip ' + b.kind;
      chip.dataset.key = key;
      const tip = `${b.name}${b.desc ? ' · ' + b.desc : ''}${b.left > 0 ? ' · 剩余' + b.left + '秒' : ''}`;
      chip.dataset.tip = tip.replace(/"/g, '&quot;');
      const icDiv = document.createElement('div'); icDiv.className = 'b-ic';
      icDiv.innerHTML = statusIconHtml(b.name?.replace(/^敌·|^你·/, ''), b.icon, 16);
      chip.appendChild(icDiv);
      const tDiv = document.createElement('div'); tDiv.className = 'b-t';
      tDiv.textContent = b.valText != null ? b.valText : (b.left > 0 ? b.left + 's' : '∞');
      chip.appendChild(tDiv);
      const sDiv = document.createElement('div'); sDiv.className = 'b-s';
      sDiv.textContent = b.stacks > 1 ? b.stacks + '层' : '';
      chip.appendChild(sDiv);
      fragment.appendChild(chip);
    }
  }
  // 移除不再需要的 chip
  existing.forEach(chip => chip.remove());
  // 插入排序后的 chip
  listEl.appendChild(fragment);

  // 空状态文本
  let emptyEl = listEl.querySelector('.buff-empty');
  if (items.length === 0) {
    if (!emptyEl) { emptyEl = document.createElement('div'); emptyEl.className = 'buff-empty'; listEl.appendChild(emptyEl); }
    emptyEl.textContent = emptyText;
  } else if (emptyEl) {
    emptyEl.remove();
  }
}

/* 每帧增量更新: 倒计时 + 层数 + tooltip */
function updateBuffChipTexts(bar, allItems) {
  if (!bar) return;
  const chips = Array.from(bar.querySelectorAll('.buff-chip'));
  const allT = bar.querySelectorAll('.buff-chip .b-t');
  const allS = bar.querySelectorAll('.buff-chip .b-s');
  for (let i = 0; i < Math.min(allT.length, allItems.length); i++) {
    const txt = allItems[i].valText != null ? allItems[i].valText : (allItems[i].left > 0 ? allItems[i].left + 's' : '∞');
    if (allT[i].textContent !== txt) allT[i].textContent = txt;
  }
  for (let i = 0; i < Math.min(allS.length, allItems.length); i++) {
    const stxt = allItems[i].stacks > 1 ? allItems[i].stacks + '层' : '';
    if (allS[i].textContent !== stxt) allS[i].textContent = stxt;
  }
  // 同步更新 data-tip(只在内容变化时)
  for (let i = 0; i < Math.min(chips.length, allItems.length); i++) {
    const b = allItems[i];
    const tip = `${b.name}${b.desc ? ' · ' + b.desc : ''}${b.left > 0 ? ' · 剩余' + b.left + '秒' : ''}`.replace(/"/g, '&quot;');
    if (chips[i].dataset.tip !== tip) chips[i].dataset.tip = tip;
  }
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
function dungeonProgressMechanicTags(ds, contract, alert, timerStatus) {
  if (!ds) return '';
  const tags = [];
  if (contract) {
    tags.push(inlineTipSpanHtml({
      name:`契约:${contract.name}`,
      icon:contract.icon || '📜',
      desc:contract.desc || '当前副本契约',
      meta:`生命×${Number(contract.hp || 1).toFixed(2)} 攻击×${Number(contract.atk || 1).toFixed(2)} 防御×${Number(contract.def || 1).toFixed(2)}`
    }, { fallbackIcon:'inv_scroll_03', color:'#f6c453' }));
  }
  if (alert && alert.level > 0) {
    tags.push(inlineTipSpanHtml({
      name:`警戒 ${alert.level}`,
      icon:'🚨',
      desc:'契约副本每清一波和击败首领都会提高警戒。警戒越高,后续敌人越强,也更容易出现戒备队长。',
      meta:alert.label || ''
    }, { fallbackIcon:'achievement_bg_returnxflags_def_wsg', color:'#fb7185' }));
  }
  if (timerStatus) {
    tags.push(inlineTipSpanHtml({
      name:timerStatus.expired ? '时序脉冲' : '限时挑战',
      icon:'⏳',
      desc:timerStatus.expired ? '限时挑战超时后,每15秒叠加一次压迫脉冲,提高后续敌人压力。' : '在限定时间内通关可获得额外奖励;超时后会进入时序脉冲。',
      meta:timerStatus.text || ''
    }, { fallbackIcon:'inv_misc_pocketwatch_01', color:timerStatus.expired ? '#fb7185' : '#67e8f9' }));
  }
  const themeAffixes = Array.isArray(ds.themeAffixes) ? ds.themeAffixes : [];
  for (const affix of themeAffixes.slice(0, 2)) {
    tags.push(inlineTipSpanHtml({
      name:affix.name || '主题压力',
      icon:affix.icon || '🧭',
      desc:affix.desc || '该副本按主题固定生效的战斗规则。',
      meta:(typeof dungeonAffixMeta === 'function') ? dungeonAffixMeta(affix) : '主题'
    }, { fallbackIcon:'spell_arcane_starfire', color:'#67e8f9' }));
  }
  const rooms = Array.isArray(ds.combatRooms) ? ds.combatRooms : [];
  for (const room of rooms.slice(0, 3)) {
    const matchedTags = (room.matchedTags || []).map(dungeonTraitTagLabel).join('/');
    tags.push(inlineTipSpanHtml({
      name:room.name || '战斗房间',
      icon:room.icon || '🎲',
      desc:`${room.desc || '额外战斗房间规则'}${matchedTags ? ` 路线匹配: ${matchedTags}` : ''}`,
      meta:room.routeMatched ? '路线匹配' : '房间'
    }, { fallbackIcon:'inv_misc_dice_02', color:'#f9a8d4' }));
  }
  const cataclysms = Array.isArray(ds.cataclysms) ? ds.cataclysms : [];
  for (const cat of cataclysms.slice(0, 3)) {
    tags.push(inlineTipSpanHtml({
      name:cat.name || '环境灾变',
      icon:cat.icon || '🌪️',
      desc:cat.desc || '副本环境周期性爆发,并强化本次敌人强度。',
      meta:cat.meta || '灾变'
    }, { fallbackIcon:'spell_nature_earthquake', color:'#fb7185', meta:cat.meta, metaVisible:!!cat.meta }));
  }
  return tags.length ? `<span class="stage-mechanic-tags">${tags.join('')}</span>` : '';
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
  if (mon._bossWeakpoint) {
    html += monsterMechanicSectionHtml('当前机制目标', '#fde68a', [{
      icon:'💠',
      name:mon._bossWeakpointName || 'Boss弱点',
      desc:'击破后会让首领露出破绽、奖励资源，并让你的下一次关键输出更容易打穿。'
    }], 'inv_misc_gem_diamond_02');
  }
  if (mon._directorAdd) {
    html += monsterMechanicSectionHtml('导演机制', '#f9a8d4', [{
      icon:'🎬',
      name:mon._directorReason || '战斗导演增援',
      desc:'这是首领额外导演机制召来的单位，不尽快处理会持续抬高战斗压力。'
    }], 'achievement_boss_illidan');
  }
  const cataclysms = Array.isArray(mon._cataclysms) ? mon._cataclysms : [];
  if (cataclysms.length) {
    html += monsterMechanicSectionHtml('环境灾变', '#fb7185', cataclysms, 'spell_nature_earthquake', cat => ({
      icon:cat.icon || '🌪️',
      name:cat.name || '环境灾变',
      meta:cat.meta || '',
      desc:cat.desc || '副本环境周期性爆发,并强化本次敌人强度。'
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
  const challengeList = mon._bossChallenges?.length
    ? mon._bossChallenges
    : ((typeof getDungeonBossChallengeSeals === 'function') ? getDungeonBossChallengeSeals(bossData) : []);
  if (challengeList.length) {
    html += monsterMechanicSectionHtml('Boss挑战', '#fde68a', challengeList, 'achievement_bg_killxenemies_generalsroom', ch => ({
      icon:ch.icon,
      name:ch.name,
      meta:[(typeof ch.target === 'number' && ch.target > 1) ? `${Math.min(ch.progress || 0, ch.target)}/${ch.target}` : '', (typeof bossChallengeMetaText === 'function') ? bossChallengeMetaText(ch) : '', (ch.completed || ch.failed) ? (ch.completed ? '已完成' : '失败') : ''].filter(Boolean).join(' · '),
      desc:ch.desc || '额外挑战目标'
    }));
  }
  const tacticList = (typeof getDungeonBossTactics === 'function') ? getDungeonBossTactics(bossData) : [];
  if (tacticList.length) html += monsterMechanicSectionHtml('战术机制', '#fca5a5', tacticList, 'ability_warrior_battleshout');
  const weakpointList = (typeof getDungeonBossWeakpoints === 'function') ? getDungeonBossWeakpoints(bossData) : [];
  if (weakpointList.length) html += monsterMechanicSectionHtml('弱点窗口', '#fde68a', weakpointList, 'inv_misc_gem_diamond_02', wp => ({
    icon:wp.icon,
    name:wp.name,
    meta:typeof wp.threshold === 'number' ? `${Math.round(wp.threshold * 100)}%触发` : '',
    desc:wp.desc || '血线机制弱点'
  }));
  const spectacleList = (typeof getDungeonBossSpectacleMechanics === 'function') ? getDungeonBossSpectacleMechanics(bossData) : [];
  if (spectacleList.length) html += monsterMechanicSectionHtml('额外戏剧机制', '#f0abfc', spectacleList, 'spell_shadow_shadowfury');
  const directorList = (typeof getDungeonBossDirectorEvents === 'function') ? getDungeonBossDirectorEvents(bossData) : [];
  if (directorList.length) html += monsterMechanicSectionHtml('导演事件', '#93c5fd', directorList, 'achievement_boss_illidan');
  const grandList = (typeof getDungeonBossGrandMechanics === 'function') ? getDungeonBossGrandMechanics(bossData, 6) : [];
  if (grandList.length) html += monsterMechanicSectionHtml('终局词条', '#67e8f9', grandList, 'spell_arcane_arcanetorrent');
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
      if (p.tricks?.length) {
        html += '<div style="margin-top:3px;color:#93c5fd">被动触发:</div>';
        p.tricks.forEach(s => {
          html += bossSkillLineHtml(s, { iconSize:16, tagColor:'#93c5fd', showCast:false });
        });
      }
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
function allySummonThemeName(theme) {
  const map = {
    beast:'野兽召唤',
    undead:'亡灵召唤',
    demon:'恶魔召唤',
    phoenix:'凤凰召唤',
    nature:'自然召唤',
    fire:'火焰召唤',
    void:'虚空召唤',
    soldier:'守卫召唤',
    generic:'通用召唤'
  };
  return map[theme] || '召唤单位';
}
function allySummonEffectTexts(skill) {
  if (!skill) return [];
  const lines = [];
  if ((skill.mul || 0) > 0) lines.push(`伤害倍率 ${Number(skill.mul || 1).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')}倍`);
  if (skill.dotPct > 0) lines.push(`每秒造成 ${compPct(skill.dotPct)}% 本次伤害，持续 ${compSecs(skill.dotMs || 6000)} 秒`);
  if (skill.slow) lines.push(`减速 ${compSecs(skill.slowMs || 4000)} 秒`);
  if (skill.stun) lines.push(`击晕 ${compSecs(skill.stunMs || 1200)} 秒`);
  if (skill.sunder) lines.push(`易伤 ${compSecs(skill.sunderMs || 12000)} 秒`);
  if (skill.stateKey) lines.push(`施加 ${compStateName(skill.stateKey)} ${compSecs(skill.stateMs || 7000)} 秒`);
  if (skill.splashPct > 0) lines.push(`溅射 ${compPct(skill.splashPct)}% 伤害`);
  if (skill.bonusVsBoss) lines.push(`对首领额外 +${compPct(skill.bonusVsBoss)}% 伤害`);
  if (skill.bonusVsDot) lines.push(`对持续伤害目标额外 +${compPct(skill.bonusVsDot)}% 伤害`);
  if (skill.bonusVsSlow) lines.push(`对减速目标额外 +${compPct(skill.bonusVsSlow)}% 伤害`);
  if (skill.bonusVsState) lines.push(`对${compStateName(skill.bonusVsState)}目标额外 +${compPct(skill.bonusStatePct || 0.3)}% 伤害`);
  if (skill.executeBonus) lines.push(`对 ${compPct(skill.executeThreshold || 0.35)}% 以下目标额外 +${compPct(skill.executeBonus)}% 伤害`);
  if (skill.healSelfPct > 0) lines.push(`回复自身 ${compPct(skill.healSelfPct)}% 最大生命`);
  return lines;
}
function allySummonPassiveTexts(unit) {
  if (!unit) return [];
  const lines = [];
  if (unit.damageTakenMult && unit.damageTakenMult < 1) lines.push(`承受伤害降低 ${compPct(1 - unit.damageTakenMult)}%`);
  if (unit.leechPct > 0) lines.push(`攻击回复 ${compPct(unit.leechPct)}% 造成伤害`);
  if (unit.splashPct > 0) lines.push(`普攻溅射 ${compPct(unit.splashPct)}% 伤害`);
  if (unit.bonusVsBoss) lines.push(`对首领额外 +${compPct(unit.bonusVsBoss)}% 伤害`);
  if (unit.bonusVsDot) lines.push(`对持续伤害目标额外 +${compPct(unit.bonusVsDot)}% 伤害`);
  if (unit.bonusVsSlow) lines.push(`对减速目标额外 +${compPct(unit.bonusVsSlow)}% 伤害`);
  if (unit.bonusVsState) lines.push(`对${compStateName(unit.bonusVsState)}目标额外 +${compPct(unit.bonusStatePct || 0.3)}% 伤害`);
  if (unit.executeBonus) lines.push(`对 ${compPct(unit.executeThreshold || 0.35)}% 以下目标额外 +${compPct(unit.executeBonus)}% 伤害`);
  if (unit.retaliatePct > 0) lines.push(`受击反击 ${compPct(unit.retaliatePct)}% 本次伤害`);
  if (unit.reviveOnce) lines.push(`首次倒下时复苏 ${compPct(unit.revivePct || 0.35)}% 最大生命`);
  if (unit.frenzyThreshold > 0) {
    const frenzy = [];
    if (unit.frenzyAtkBonus > 0) frenzy.push(`伤害 +${compPct(unit.frenzyAtkBonus)}%`);
    if ((unit.frenzySpdMul || 1) > 1) frenzy.push(`攻速 +${compPct((unit.frenzySpdMul || 1) - 1)}%`);
    lines.push(`生命低于 ${compPct(unit.frenzyThreshold)}% 时狂暴${frenzy.length ? `（${frenzy.join(' · ')}）` : ''}`);
  }
  return lines;
}
function allySummonSkillLineHtml(skill, opts) {
  if (!skill) return '';
  const cfg = opts || {};
  const iconHtml = (typeof skillIcon === 'function') ? skillIcon(skill.name, cfg.iconSize || 15, skill.icon || '✨') : (skill.icon || '✨');
  const readyText = cfg.readyText ? ` <span style="font-size:10px;color:${cfg.readyColor || '#cbd5f5'}">${cfg.readyText}</span>` : '';
  const desc = `${Number(skill.mul || 1).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')}倍伤害`;
  const effectLines = allySummonEffectTexts(skill);
  const detailHtml = effectLines.length
    ? `<div style="margin-top:2px;color:${cfg.tagColor || '#c4b5fd'};font-size:10px;line-height:1.45;word-break:break-word">${effectLines.join(' · ')}</div>`
    : '';
  return `<div style="margin:3px 0 6px;padding-bottom:5px;border-bottom:1px dashed rgba(148,163,184,.18)">
    <div style="color:${cfg.leadColor || 'var(--text)'};line-height:1.5;word-break:break-word">${iconHtml} ${skill.name}${readyText}</div>
    <div style="font-size:10px;color:var(--muted);line-height:1.45;word-break:break-word">${skill.desc || desc}</div>
    ${detailHtml}
  </div>`;
}
function allySummonUnitTipHtml(unit) {
  if (!unit) return '<b>召唤物</b>';
  const now = Date.now();
  const iconHtml = (typeof entityIcon === 'function') ? entityIcon(unit.baseName || unit.name, 18, unit.icon || '🐾') : (unit.icon || '🐾');
  const remainSecs = Math.max(0, Math.ceil(((unit.expireAt || now) - now) / 1000));
  const activeSkills = Array.isArray(unit._skills) && unit._skills.length
    ? unit._skills
    : [{
        name:unit._skillName || '协同猛袭',
        icon:unit._skillIcon || unit.icon || '✨',
        mul:unit._skillMul || 1.75,
        desc:`主动技能 · 冷却 ${compSecs(unit._skillCdMs || 7800)} 秒`,
        dotPct:unit._skillDotPct || 0,
        dotMs:unit._skillDotMs || 7000,
        slow:!!unit._skillSlow,
        slowMs:unit._skillSlowMs || 4000,
        stun:!!unit._skillStun,
        stunMs:unit._skillStunMs || 1200,
        sunder:!!unit._skillSunder,
        sunderMs:unit._skillSunderMs || 12000,
        stateKey:unit._skillStateKey || '',
        stateMs:unit._skillStateMs || 7000,
        splashPct:unit._skillSplashPct || 0,
        healSelfPct:unit._skillHealSelfPct || 0,
        readyAt:unit._skillReadyAt || 0
      }];
  const basicSkill = {
    name:'普攻特性',
    icon:unit.icon || '🐾',
    mul:1,
    desc:`普通攻击 · 攻速 ${(unit.spd || 1).toFixed(2)}/秒`,
    dotPct:unit.dotPct || 0,
    dotMs:unit.dotMs || 5000,
    slow:!!unit.slow,
    slowMs:unit.slowMs || 3000
  };
  const basicEffects = (basicSkill.dotPct > 0 || basicSkill.slow) ? allySummonSkillLineHtml(basicSkill, {
    leadColor:'#93c5fd',
    tagColor:'#93c5fd',
    readyText:'常驻'
  }) : '';
  const activeEffects = activeSkills.map(skill => {
    const skillCdSecs = Math.max(0, Math.ceil(((skill.readyAt || 0) - now) / 1000));
    return allySummonSkillLineHtml(skill, {
      leadColor:'#f9a8d4',
      tagColor:'#d8b4fe',
      readyText:skillCdSecs > 0 ? `冷却 ${skillCdSecs}s` : '技能就绪',
      readyColor:skillCdSecs > 0 ? '#fbbf24' : '#86efac'
    });
  }).join('');
  const passiveTexts = allySummonPassiveTexts(unit);
  const passiveHtml = passiveTexts.length
    ? passiveTexts.map(line => `<div class="muted" style="margin:3px 0 0;line-height:1.45;word-break:break-word">${line}</div>`).join('')
    : '<div class="muted" style="margin:3px 0 0">暂无额外被动特性</div>';
  const growthLine = unit._skillUnlockText
    ? `<div class="muted" style="margin-top:3px">${unit._skillUnlockText}</div>`
    : '';
  return `<b>${iconHtml} ${unit.baseName || unit.name} · 等级${unit.lvl || 1}</b>
    <div>${allySummonThemeName(unit._theme)} · ${unit._ownerType === 'companion' ? '随从召唤' : '主角召唤'}</div>
    <div class="muted">由 ${unit._ownerName || '我方'} 的 ${unit._ownerSkill || '召唤技能'} 呼出 · 剩余 ${remainSecs} 秒</div>
    <div>生命 ${hpWithShieldText(unit.hp || 0, unit.hpMax || 0, 0)}</div>
    <div>攻击 ${fmt(unit.atk || 0)} · 防御 ${fmt(unit.def || 0)} · 攻速 ${(unit.spd || 1).toFixed(2)}/秒</div>
    <div>暴击 ${fmtPctValue(unit.crit || 0, 0)} · 暴伤 ${fmtPctValue(unit.critd || 0, 0)} · 承伤权重 ${fmtPctValue((unit.aggro || 0) * 100, 0)}</div>
    <div style="margin-top:4px;color:#93c5fd">战斗特性:</div>
    ${basicEffects || '<div class="muted" style="margin:3px 0 6px">普攻无额外附加效果</div>'}
    ${passiveHtml}
    <div style="margin-top:4px;color:#f9a8d4">召唤技能:</div>
    ${activeEffects}${growthLine}`;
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
