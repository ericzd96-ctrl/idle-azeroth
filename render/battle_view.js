/* render/battle_view.js — 敌人列表、伤害面板、战斗区刷新 */
function renderMonList() {
  const wrap = $('mon-list'); if (!wrap) return;
  const all = state.currentMonsters || [];
  const now = Date.now();
  const searching = state.mode === 'world' && state.worldSearch && (state.worldSearch.until || 0) > now && all.length === 0;
  const searchRemain = searching ? Math.max(1, Math.ceil(((state.worldSearch.until || 0) - now) / 1000)) : 0;
  const searchPct = searching ? Math.max(0, Math.min(100, ((now - (state.worldSearch.start || now)) / Math.max(1, state.worldSearch.duration || ((state.worldSearch.until || now) - (state.worldSearch.start || now)))) * 100)) : 0;
  const displayName = (raw) => {
    const s = String(raw || '');
    if (!s) return '敌人';
    const arr = Array.from(s);
    if (arr.length > 1 && /[^\u4e00-\u9fa5A-Za-z0-9]/.test(arr[0])) return arr.slice(1).join('') || s;
    return s;
  };

  // 只渲染真实敌人与“寻找目标”状态；空槽会制造无意义的横线和战场留白。
  const slotCount = Math.max(searching ? 1 : 0, all.length);
  const slots = [];
  for (let i = 0; i < slotCount; i++) slots.push(i < all.length ? all[i] : null);

  // focus 优先第一个活着的怪物
  const focus = all.find(m => m.hp > 0) || all[0] || null;

  // 签名: 槽位内容(含空槽)
  const sig = (searching ? `S${searchRemain}|` : '') + slots.map((m, i) => m ? m._uid + (m === focus ? 'F' : '') + (m.hp > 0 ? 'A' : 'D') : 'E' + i).join('|');
  if (sig !== _monListSig) {
    _monListSig = sig;
    wrap.innerHTML = slots.map((m, i) => {
      if (!m) {
        if (searching && i === 0) {
          return `<div class="mon-row mon-placeholder" data-slot="${i}">
            <div class="m-emoji">🔎</div>
            <div class="m-mid"><div class="m-name">寻找目标<span class="m-lvl">${searchRemain}秒</span></div><div class="bar hp"><i style="width:${searchPct}%"></i><span>${state.worldSearch.text || '正在寻找下一批敌人'}</span></div></div>
          </div>`;
        }
        return `<div class="mon-row mon-placeholder" data-slot="${i}">
          <div class="m-emoji">—</div>
          <div class="m-mid"><div class="m-name">—</div><div class="bar hp"><i style="width:0%"></i><span>—</span></div></div>
        </div>`;
      }
      const isFocus = m === focus;
      const isDead = m.hp <= 0;
      const seg = Array.from(m.name);
      const emoji = seg[0], nm = displayName(m.name);
      const monIconHtml = (typeof entityIcon === 'function') ? entityIcon(nm, 28, emoji) : emoji;
      const summonLine = m._summoned
        ? `<div class="m-sub">由 ${displayName(m._summonerName || '敌人')} 召唤</div>`
        : '';
      const summonCls = m._summoned ? ` summoned${m._summonerIsBoss ? ' boss-add' : ''}` : '';
      return `<div class="mon-row${isFocus?' focus':''}${isDead?' dead':''}${summonCls}" data-uid="${m._uid}">
        <div class="m-emoji"${isFocus?' id="mon-emoji"':''}>${monIconHtml}</div>
        <div class="m-mid">
          <div class="m-name"${isFocus?' id="mon-name"':''}>${nm}<span class="m-lvl">等级${m.lvl}</span><span class="m-debuffs"></span><span class="m-execute"></span></div>
          ${summonLine}
          <div class="m-target"></div>
          <div class="bar hp"><i${isFocus?' id="b-mhp"':''}></i><span${isFocus?' id="t-mhp"':''}></span></div>
        </div>
      </div>`;
    }).join('');
    wrap.querySelectorAll('.mon-row').forEach(row => {
      row.onmouseenter = null;
      row.onmouseleave = null;
      row.onmousemove = null;
      row.style.cursor = '';
      const nameEl = row.querySelector('.m-name');
      if (nameEl) {
        nameEl.onmouseenter = null;
        nameEl.onmouseleave = null;
        nameEl.onmousemove = null;
        nameEl.style.cursor = '';
      }
    });
    if (focus) attachFocusBossHover(focus);
    wrap.querySelectorAll('.mon-row[data-uid]').forEach(row => {
      const mon = all.find(m => m && String(m._uid) === String(row.dataset.uid));
      if (!mon) return;
      attachMonsterHover(row.querySelector('.m-emoji'), mon);
      attachMonsterHover(row.querySelector('.m-name'), mon);
    });
  }

  // 每帧更新血条 + 存活状态 + 减益(仅真实怪物槽位)
  const skipNonFocus = isMobileLayout() && (now - _lastNonFocusMonPaint < 220);
  for (const m of all) {
    const row = wrap.querySelector(`[data-uid="${m._uid}"]`); if (!row) continue;
    const isFocusRow = m === focus;
    if (!isFocusRow && skipNonFocus) continue;
    const isDead = m.hp <= 0;
    const hpFrac = (!isDead && m.hpMax > 0) ? Math.max(0, Math.min(1, m.hp / m.hpMax)) : 0;
    const isBossLike = !!(m.isBoss || m.isWorldBoss || m._isRaid || m._isEpicRaid);
    const isEliteLike = isBossLike || !!m.isRareElite;
    const executeActive = hpFrac > 0 && hpFrac <= 0.20;
    row.classList.toggle('dead', isDead);
    row.classList.toggle('low-hp', hpFrac > 0 && hpFrac <= 0.35);
    row.classList.toggle('critical-hp', hpFrac > 0 && hpFrac <= 0.12);
    row.classList.toggle('execute-window', executeActive);
    row.classList.toggle('execute-boss', executeActive && isBossLike);
    row.classList.toggle('execute-elite', executeActive && isEliteLike && !isBossLike);

    const fill = row.querySelector('.bar > i'); const txt = row.querySelector('.bar > span');
    if (fill) {
      const width = isDead ? '0%' : Math.max(0, m.hp / m.hpMax * 100) + '%';
      if (fill.dataset.w !== width) {
        fill.dataset.w = width;
        fill.style.width = width;
      }
    }
    if (txt) {
      const hpText = isDead ? '已击败' : hpWithShieldText(m.hp, m.hpMax, Math.max(0, m._arcaneShield || 0));
      if (txt.textContent !== hpText) txt.textContent = hpText;
    }
    if (fill) updateHpBarFeedback('monster:' + (m._uid ?? m.name), fill, Math.max(0, m.hp || 0), m.hpMax || 1, { side:isBossLike ? 'boss' : 'monster', reset:isDead });
    const executeEl = row.querySelector('.m-execute');
    if (executeEl) {
      const executeText = executeActive ? (isBossLike ? '首领斩杀' : '斩杀') : '';
      if (executeEl.textContent !== executeText) executeEl.textContent = executeText;
      executeEl.title = executeActive
        ? (isBossLike ? '首领进入斩杀窗口:优先使用收尾技能。' : '目标进入斩杀窗口:优先使用收尾技能。')
        : '';
    }
    const targetEl = row.querySelector('.m-target');
    if(targetEl){
      const recentTarget = (m._lastTargetAt || 0) > now - 3500;
      const targetKind = recentTarget ? (m._lastTargetKind || 'hero') : '';
      const executeTitle = executeActive ? (isBossLike ? '首领已进入斩杀窗口。' : '目标已进入斩杀窗口。') : '';
      row.title = isDead ? '已击败' : [isFocusRow ? '当前攻击目标;点击其他敌人可切换集火' : '点击切换为攻击目标', executeTitle].filter(Boolean).join('\n');
      const wildText = m._wildHpMult ? `野外耐久 ×${Number(m._wildHpMult || 1).toFixed(2)}` : '';
      const protectionMult = (!m.isBoss&&state.mode==='world'&&typeof GameBalanceRules!=='undefined'&&GameBalanceRules.worldMonsterDamageMultiplier)
        ? GameBalanceRules.worldMonsterDamageMultiplier(state.hero.lvl,false) : 1;
      const protectionText = protectionMult < 1 ? `新手减伤 ${Math.round((1-protectionMult)*100)}%` : '';
      const challengeText = m._companionChallengeName ? `${m._companionChallengeName} ${m._companionChallengeRank || ''}` : '';
      const focusText = isFocusRow && !isDead ? '当前目标' : '';
      const executeText = executeActive ? (isBossLike ? '💀 首领斩杀' : '💀 斩杀') : '';
      const idleText = [focusText, executeText, challengeText, wildText, protectionText].filter(Boolean).join(' · ');
      const targetIcon = targetKind === 'companion' ? '🛡️' : targetKind === 'summon' ? '✦' : '🎯';
      const targetName = m._lastTargetName || (targetKind === 'companion' ? '随从' : targetKind === 'summon' ? '召唤物' : '主角');
      const targetText = recentTarget ? `${isFocusRow ? '⚔️ 集火 · ' : ''}${targetIcon} 盯 ${targetName}${executeActive ? ' · 斩杀' : ''}${protectionText ? ` · ${protectionText}` : ''}` : idleText;
      row.classList.toggle('target-hero', recentTarget && targetKind === 'hero');
      row.classList.toggle('target-companion', recentTarget && targetKind === 'companion');
      row.classList.toggle('target-summon', recentTarget && targetKind === 'summon');
      targetEl.classList.toggle('has-target', recentTarget);
      targetEl.classList.toggle('is-execute', executeActive);
      targetEl.classList.toggle('is-hero', recentTarget && targetKind === 'hero');
      targetEl.classList.toggle('is-companion', recentTarget && targetKind === 'companion');
      targetEl.classList.toggle('is-summon', recentTarget && targetKind === 'summon');
      if(targetEl.textContent !== targetText) targetEl.textContent = targetText;
    }

    const de = row.querySelector('.m-debuffs');
    if (!de) continue;
    if (isDead) {
      if (de.dataset.s !== '') { de.innerHTML = ''; de.dataset.s = ''; }
      continue;
    }
    let s = '';
    if (m.slowUntil > now)   s += `<span title="减速:攻速降低">${statusIconHtml('减速', '❄️', 13)}</span>`;
    if (typeof getMonsterDots === 'function') {
      const dots = mainMonsterDots(m, now);
      if (dots.length) {
        const total = dots.reduce((sum, dot) => sum + (dot.dps || 0), 0);
        const names = dots.map(dot => `${dot.icon || '🔥'}${dot.name || '持续伤害'}:${fmt(dot.dps || 0)}/秒`).join(' · ');
        s += `<span title="${names}">${statusIconHtml(dots[0]?.name || '持续伤害', dots[0]?.icon || '🔥', 13)}${dots.length > 1 ? '×' + dots.length : ''}:${fmt(total)}</span>`;
      }
    } else if (m.dot > 0 && m.dotEnd > now) s += `<span title="灼烧/中毒:每秒 ${fmt(m.dot)} 伤害">${statusIconHtml('灼烧/中毒', '🔥', 13)}</span>`;
    if (m.sunderUntil > now) s += `<span title="${m.isBoss ? '易伤:受到伤害提高25%' : '易伤:受到伤害提高18%'}">${statusIconHtml('易伤', '🩸', 13)}</span>`;
    if (m._arcaneShield > 0) s += `<span title="法力护盾:吸收 ${fmt(m._arcaneShield)} 点任意伤害(单次最多75%)">${statusIconHtml('法力护盾', '🔮', 13)}</span>`;
    if (de.dataset.s !== s) { de.innerHTML = s; de.dataset.s = s; }
  }
  if (!skipNonFocus) _lastNonFocusMonPaint = now;
}
function renderAllySummonBar(now){
  const wrap = $('ally-summons'); if(!wrap) return;
  const listEl = $('ally-summon-list');
  const titleEl = $('ally-summon-title');
  const summons = (typeof livingAllySummons === 'function') ? livingAllySummons(now) : [];
  if(!summons.length){
    wrap.style.display = 'none';
    if(listEl) listEl.innerHTML = '';
    if(titleEl) titleEl.textContent = '';
    _allySummonSig = '';
    return;
  }
  wrap.style.display = '';
  if(titleEl) titleEl.textContent = `我方召唤物 ${summons.length}`;
  const sig = summons.map(unit => `${unit._uid}:${unit.baseName}:${unit._ownerName}:${unit.hp > 0 ? 'A' : 'D'}`).join('|');
  if(sig !== _allySummonSig && listEl){
    _allySummonSig = sig;
    listEl.innerHTML = summons.map(unit => {
      const iconHtml = (typeof entityIcon === 'function') ? entityIcon(unit.baseName || unit.name, 18, unit.icon || '🐾') : (unit.icon || '🐾');
      return `<div class="ally-summon-card" data-ally-summon-uid="${unit._uid}">
        <div class="ally-summon-name">${iconHtml}<span>${unit.baseName || unit.name}</span></div>
        <div class="ally-summon-sub">来自 ${unit._ownerName || '我方'} · ${unit._ownerType === 'companion' ? '随从召唤' : '主角召唤'}</div>
        <div class="ally-summon-meta">攻击 ${fmt(unit.atk)} · 防御 ${fmt(unit.def)} · 攻速 ${(unit.spd || 1).toFixed(2)}/秒</div>
        <div class="ally-summon-skill"></div>
        <div class="bar hp"><i></i><span></span></div>
      </div>`;
    }).join('');
    for(const unit of summons){
      const card = listEl.querySelector(`[data-ally-summon-uid="${unit._uid}"]`);
      if(!card) continue;
      bindUnitTip(card, () => allySummonUnitTipHtml(unit));
    }
  }
  if(!listEl) return;
  for(const unit of summons){
    const card = listEl.querySelector(`[data-ally-summon-uid="${unit._uid}"]`);
    if(!card) continue;
    const fill = card.querySelector('.bar > i');
    const txt = card.querySelector('.bar > span');
    const skillEl = card.querySelector('.ally-summon-skill');
    if(fill) fill.style.width = `${Math.max(0, unit.hp / Math.max(1, unit.hpMax) * 100)}%`;
    if(txt) txt.textContent = `${hpWithShieldText(unit.hp, unit.hpMax, 0)} · ${Math.max(0, Math.ceil(((unit.expireAt || now) - now) / 1000))}秒`;
    if(skillEl){
      const skills = Array.isArray(unit._skills) && unit._skills.length ? unit._skills : null;
      const soonest = skills ? skills.reduce((best, skill) => ((skill.readyAt || 0) < (best.readyAt || 0) ? skill : best), skills[0]) : null;
      const nextSkill = soonest || (skills && skills[0]) || null;
      const cdLeft = Math.max(0, Math.ceil((((nextSkill && nextSkill.readyAt) || unit._skillReadyAt || 0) - now) / 1000));
      skillEl.textContent = `下一个释放 ${(nextSkill && nextSkill.icon) || unit._skillIcon || '✨'} ${(nextSkill && nextSkill.name) || unit._skillName || '协同猛袭'} - ${cdLeft}秒`;
    }
  }
}
/* ---------- 伤害统计(战斗日志下方) ---------- */
function updateDmgMeter() {
  const heroDmg = (typeof dmgStats !== 'undefined') ? (dmgStats.hero || 0) : 0;
  const compDmg = (typeof dmgStats !== 'undefined') ? (dmgStats.comp || 0) : 0;
  const total = heroDmg + compDmg;
  const heroHeal = (typeof dmgStats !== 'undefined') ? (dmgStats.heroHeal || 0) : 0;
  const compHeal = (typeof dmgStats !== 'undefined') ? (dmgStats.compHeal || 0) : 0;
  const healTotal = heroHeal + compHeal;
  const elapsed = (typeof dmgStats !== 'undefined' && dmgStats.start)
    ? Math.max(0.001, ((dmgStats.last || dmgStats.start) - dmgStats.start) / 1000)
    : 0.001;
  const dps = Math.round(total / elapsed);

  // 峰值秒伤:按面板刷新间隔采样瞬时秒伤,取历史最大(峰值随 dmgStats 一起重置)
  if (typeof dmgStats !== 'undefined') {
    const nowTs = Date.now();
    if (total < _dmSampleTotal) { _dmSampleTotal = total; _dmSampleTs = nowTs; } // 统计被重置→基线归零
    else if (_dmSampleTs && nowTs > _dmSampleTs) {
      const dt = (nowTs - _dmSampleTs) / 1000;
      if (dt >= 0.15) {
        const inst = (total - _dmSampleTotal) / dt;
        if (inst > (dmgStats.peakDps || 0)) dmgStats.peakDps = inst;
        _dmSampleTotal = total; _dmSampleTs = nowTs;
      }
    } else { _dmSampleTotal = total; _dmSampleTs = nowTs; }
  }

  // 秒伤 文本
  const dpsEl = $('dm-dps');
  if (dpsEl) {
    const trend = dmgMeterTrendMeta(dps, total);
    dpsEl.className = 'dm-dps trend-' + trend.dir;
    dpsEl.textContent = trend.icon ? `秒伤 ${fmt(dps)} ${trend.icon}${trend.label ? ' ' + trend.label : ''}` : '秒伤 ' + fmt(dps);
    dpsEl.title = `当前秒伤 ${fmt(dps)}。${trend.title}`;
  }
  updateDmgRecentSkills();
  updateDmgCombatSummary(total, healTotal);

  // 英雄条
  const heroBar = $('dm-hero-bar');
  const heroVal = $('dm-hero-val');
  if (heroBar && total > 0) heroBar.style.width = (heroDmg / total * 100) + '%';
  else if (heroBar) heroBar.style.width = '0%';
  if (heroVal) heroVal.textContent = fmt(heroDmg);

  // 随从条
  const compBar = $('dm-comp-bar');
  const compVal = $('dm-comp-val');
  if (compBar && total > 0) compBar.style.width = (compDmg / total * 100) + '%';
  else if (compBar) compBar.style.width = '0%';
  if (compVal) compVal.textContent = fmt(compDmg);

  // 总计 + 时间
  const totalEl = $('dm-total');

  // 最高伤害
  const maxEl = $('dm-max-hit');
  if (maxEl) {
    const hm = (typeof dmgStats !== 'undefined') ? (dmgStats.heroMax || 0) : 0;
    const cm = (typeof dmgStats !== 'undefined') ? (dmgStats.compMax || 0) : 0;
    if (hm || cm) {
      const top = Math.max(hm, cm);
      const who = hm >= cm ? '主角' : '随从';
      maxEl.textContent = `${who} ${fmt(top)}`;
      maxEl.title = `主角最高一击 ${fmt(hm)}。随从最高一击 ${fmt(cm)}。`;
    } else {
      maxEl.textContent = '-';
      maxEl.removeAttribute('title');
    }
  }
  updateDmgTopSkill(total);
  const healEl = $('dm-heal-total');
  if (healEl) {
    if (heroHeal || compHeal) {
      const hps = Math.round(healTotal / elapsed);
      healEl.textContent = `${fmt(healTotal)}(${fmt(hps)}/秒)`;
      healEl.title = `主角治疗 ${fmt(heroHeal)}。随从治疗 ${fmt(compHeal)}。`;
    } else {
      healEl.textContent = '-';
      healEl.removeAttribute('title');
    }
  }

  // 击杀数
  const killsEl = $('dm-kills');
  if (killsEl) {
    const k = (typeof dmgStats !== 'undefined') ? (dmgStats.kills || 0) : 0;
    killsEl.textContent = String(k);
  }
  // 峰值秒伤
  const peakEl = $('dm-peak-dps');
  if (peakEl) {
    const pk = (typeof dmgStats !== 'undefined') ? Math.round(dmgStats.peakDps || 0) : 0;
    if (pk) {
      peakEl.textContent = fmt(pk);
      peakEl.title = `峰值秒伤 ${fmt(pk)}。当前秒伤 ${fmt(dps)}。统计时间 ${Math.floor(elapsed)} 秒。`;
    } else {
      peakEl.textContent = '-';
      peakEl.removeAttribute('title');
    }
  }

  // 承受伤害(总 · 每秒 · 最高一次)
  const takenEl = $('dm-taken');
  const tk = (typeof dmgStats !== 'undefined') ? (dmgStats.taken || 0) : 0;
  const tkMax = (typeof dmgStats !== 'undefined') ? (dmgStats.takenMax || 0) : 0;
  const compTk = (typeof dmgStats !== 'undefined') ? (dmgStats.compTaken || 0) : 0;
  const compTkMax = (typeof dmgStats !== 'undefined') ? (dmgStats.compTakenMax || 0) : 0;
  const dtps = tk ? Math.round(tk / elapsed) : 0;
  const compDtps = compTk ? Math.round(compTk / elapsed) : 0;
  if (takenEl) {
    if (tk || compTk) {
      const compText = compTk ? ` · 🐾${fmt(compTk)}(${fmt(compDtps)}/秒)` : '';
      takenEl.textContent = `🦸${fmt(tk)}(${fmt(dtps)}/秒)${compText}`;
      takenEl.title = `主角承伤 ${fmt(tk)}, 每秒 ${fmt(dtps)}, 最高一击 ${fmt(tkMax)}。随从承伤 ${fmt(compTk)}, 每秒 ${fmt(compDtps)}, 最高一击 ${fmt(compTkMax)}。`;
    } else {
      takenEl.textContent = '-';
      takenEl.removeAttribute('title');
    }
  }

  function syncMeterBreakdownRows(container, rows, valueKey, accentColor, fallbackIcon, title) {
    if (!container) return;
    let titleEl = container.querySelector('.meter-breakdown-title');
    if (!titleEl) {
      titleEl = document.createElement('div');
      titleEl.className = 'meter-breakdown-title';
      container.insertBefore(titleEl, container.firstChild);
    }
    const titleText = title ? `${title} · 前${Math.min(5, rows.length || 0)}` : '';
    if (titleEl.textContent !== titleText) titleEl.textContent = titleText;
    const desiredKeys = rows.map(r => `${r.src}|${r.name}`);
    const existing = new Map(Array.from(container.querySelectorAll('[data-meter-key]')).map(el => [el.dataset.meterKey, el]));
    const fragment = document.createDocumentFragment();
    for (const row of rows) {
      const key = `${row.src}|${row.name}`;
      let el = existing.get(key);
      if (!el) {
        el = document.createElement('div');
        el.dataset.meterKey = key;
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '4px';
        el.style.fontSize = '10px';
        el.style.marginBottom = '2px';
        const iconHtml = (typeof skillIcon === 'function') ? skillIcon(row.name, 13, fallbackIcon) : '';
        el.innerHTML = `
          <span class="meter-src" style="width:14px;flex-shrink:0"></span>
          <span class="meter-icon" style="width:14px;flex-shrink:0">${iconHtml}</span>
          <span class="meter-name" style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>
          <span class="meter-val" style="width:52px;text-align:right;flex-shrink:0;font-variant-numeric:tabular-nums"></span>
          <span style="width:36px;flex-shrink:0;background:var(--panel);height:6px;border-radius:3px;overflow:hidden"><i class="meter-bar" style="display:block;height:100%;width:0%;border-radius:3px"></i></span>`;
      }
      fragment.appendChild(el);
      existing.delete(key);
    }
    existing.forEach(el => el.remove());
    container.appendChild(fragment);
    if (!rows.length) {
      container.style.display = 'none';
      return;
    }
    container.style.display = 'block';
    const maxVal = rows[0]?.[valueKey] || 0;
    rows.forEach((row, index) => {
      const key = `${row.src}|${row.name}`;
      const el = Array.from(container.querySelectorAll('[data-meter-key]')).find(node => node.dataset.meterKey === key) || container.querySelectorAll('[data-meter-key]')[index];
      if (!el || el.dataset.meterKey !== key) return;
      const pct = maxVal > 0 ? Math.round((row[valueKey] || 0) / maxVal * 100) : 0;
      const srcEl = el.querySelector('.meter-src');
      const nameEl = el.querySelector('.meter-name');
      const valEl = el.querySelector('.meter-val');
      const barEl = el.querySelector('.meter-bar');
      if (srcEl && srcEl.textContent !== row.src) srcEl.textContent = row.src;
      if (nameEl && nameEl.textContent !== row.name) nameEl.textContent = row.name;
      const valText = fmt(row[valueKey] || 0);
      if (valEl) {
        if (valEl.textContent !== valText) valEl.textContent = valText;
        if (accentColor && valEl.style.color !== accentColor) valEl.style.color = accentColor;
      }
      if (barEl) {
        const width = `${pct}%`;
        if (barEl.style.width !== width) barEl.style.width = width;
        const primary = accentColor || '#6366f1';
        const secondary = accentColor === '#6ee7b7' ? '#a7f3d0' : '#a78bfa';
        const bg = `linear-gradient(90deg,${primary},${secondary})`;
        if (barEl.style.background !== bg) barEl.style.background = bg;
      }
    });
  }

  let damageBreakdownCount = 0;
  let schoolBreakdownCount = 0;
  let healBreakdownCount = 0;
  let takenBreakdownCount = 0;

  // 技能伤害分解(结构稳定,仅更新数值/进度,避免图标闪烁)
  const sdEl = $('dm-skills-breakdown');
  if (sdEl) {
    const hs = (typeof dmgStats !== 'undefined' && dmgStats.heroSkills) ? dmgStats.heroSkills : {};
    const cs = (typeof dmgStats !== 'undefined' && dmgStats.compSkills) ? dmgStats.compSkills : {};
    const allSkills = [];
    for (const [name, dmg] of Object.entries(hs)) allSkills.push({ name, dmg, src: '🦸' });
    for (const [name, dmg] of Object.entries(cs)) allSkills.push({ name, dmg, src: '🐾' });
    allSkills.sort((a, b) => b.dmg - a.dmg);
    const top = allSkills.slice(0, 5);
    damageBreakdownCount = top.length;
    syncMeterBreakdownRows(sdEl, top, 'dmg', '', 'spell_holy_powerinfusion', '伤害来源');
  }
  const schoolEl = $('dm-school-breakdown');
  if (schoolEl) {
    const hs = (typeof dmgStats !== 'undefined' && dmgStats.heroSchoolDamage) ? dmgStats.heroSchoolDamage : {};
    const cs = (typeof dmgStats !== 'undefined' && dmgStats.compSchoolDamage) ? dmgStats.compSchoolDamage : {};
    const allSchools = [];
    for (const [school, dmg] of Object.entries(hs)) allSchools.push({ name:combatSchoolShortName(school), dmg, src:'🦸' });
    for (const [school, dmg] of Object.entries(cs)) allSchools.push({ name:combatSchoolShortName(school), dmg, src:'🐾' });
    allSchools.sort((a, b) => b.dmg - a.dmg);
    const top = allSchools.slice(0, 5);
    schoolBreakdownCount = top.length;
    syncMeterBreakdownRows(schoolEl, top, 'dmg', '#c084fc', 'spell_arcane_blast', '法术系伤害');
  }
  const shEl = $('dm-heal-breakdown');
  if (shEl) {
    const hs = (typeof dmgStats !== 'undefined' && dmgStats.heroHealSkills) ? dmgStats.heroHealSkills : {};
    const cs = (typeof dmgStats !== 'undefined' && dmgStats.compHealSkills) ? dmgStats.compHealSkills : {};
    const allSkills = [];
    for (const [name, heal] of Object.entries(hs)) allSkills.push({ name, heal, src: '🦸' });
    for (const [name, heal] of Object.entries(cs)) allSkills.push({ name, heal, src: '🐾' });
    allSkills.sort((a, b) => b.heal - a.heal);
    const top = allSkills.slice(0, 5);
    healBreakdownCount = top.length;
    syncMeterBreakdownRows(shEl, top, 'heal', '#6ee7b7', 'spell_holy_heal', '治疗来源');
  }
  const stEl = $('dm-taken-breakdown');
  if (stEl) {
    const hs = (typeof dmgStats !== 'undefined' && dmgStats.takenSources) ? dmgStats.takenSources : {};
    const cs = (typeof dmgStats !== 'undefined' && dmgStats.compTakenSources) ? dmgStats.compTakenSources : {};
    const allSources = [];
    for (const [name, taken] of Object.entries(hs)) allSources.push({ name, taken, src: '🦸' });
    for (const [name, taken] of Object.entries(cs)) allSources.push({ name, taken, src: '🐾' });
    allSources.sort((a, b) => b.taken - a.taken);
    const top = allSources.slice(0, 5);
    takenBreakdownCount = top.length;
    syncMeterBreakdownRows(stEl, top, 'taken', '#fb7185', 'ability_warrior_decisivestrike', '承伤来源');
  }
  const detailSummary = $('dm-detail-summary');
  if (detailSummary) {
    const parts = [];
    if (damageBreakdownCount) parts.push(`伤害${damageBreakdownCount}`);
    if (schoolBreakdownCount) parts.push(`法术系${schoolBreakdownCount}`);
    if (healBreakdownCount) parts.push(`治疗${healBreakdownCount}`);
    if (takenBreakdownCount) parts.push(`承伤${takenBreakdownCount}`);
    const text = parts.length ? `来源明细 · ${parts.join(' / ')}` : '来源明细 · 暂无';
    if (detailSummary.textContent !== text) detailSummary.textContent = text;
  }
  if (totalEl) {
    const kills = (typeof dmgStats !== 'undefined') ? (dmgStats.kills || 0) : 0;
    const seconds = Math.floor(elapsed);
    const text = `总${fmt(total)} · ${seconds}s · 击杀${kills}`;
    totalEl.textContent = text;
    totalEl.title = `总伤害 ${fmt(total)}。总治疗 ${fmt(healTotal)}。统计时间 ${seconds} 秒。`;
  }
}

function updateBattleVisuals() {
  if (!state.cls) return;
  const c = getCls();
  const h = state.hero;
  const now = Date.now();

  const recap = state.lastDeathRecap;
  const recapEl = $('death-recap');
  if (recapEl) {
    recapEl.hidden = !recap || !!recap.dismissed;
    if (recap && recapEl.dataset.recapAt !== String(recap.at)) {
      recapEl.dataset.recapAt = String(recap.at);
      $('death-recap-cause').textContent = recap.cause || '战斗失败';
      $('death-recap-detail').textContent = `${recap.source || '敌人'}最后造成 ${fmt(recap.lastHit || 0)} 伤害 · 本场承伤 ${fmt(recap.taken || 0)} / 治疗 ${fmt(recap.heal || 0)}`;
      $('death-recap-advice').textContent = state.hero.lvl < 4
        ? `打开背包点「一键穿最优」，再挑战当前区域。${recap.advice || ''}`
        : (recap.advice || '调整装备和技能后再试。');
    }
  }

  const autoStatusEl = $('auto-skill-status');
  if (autoStatusEl) {
    let autoText = '自动施法：已关闭';
    if (state.autoSkill) {
      const recent = state._lastAutoSkillCast;
      if (recent && now - recent.at < 20000) {
        autoText = `自动施法：最近释放 ${recent.name}（${Math.floor((now - recent.at) / 1000)} 秒前）`;
      } else {
        const autoSkills = (typeof autoCastSkillEntries === 'function' ? autoCastSkillEntries(c) : [])
          .filter(([key, sk]) => sk.type !== 'interrupt' && (typeof autoSkillAllowed !== 'function' || autoSkillAllowed(key, sk)));
        if (!autoSkills.length) autoText = '自动施法：当前没有已解锁且启用的技能';
        else {
          const affordable = autoSkills.filter(([, sk]) => state.resource >= (sk.mp || 0));
          if (!affordable.length) {
            const minCost = Math.min(...autoSkills.map(([, sk]) => sk.mp || 0));
            autoText = `自动施法：等待${c.resource} ${fmt(state.resource)}/${fmt(minCost)}`;
          } else if (affordable.every(([key]) => state.skillCooldowns[key] > now)) autoText = '自动施法：等待技能冷却';
          else autoText = '自动施法：等待合适目标或攻击时机';
        }
      }
    }
    if (autoStatusEl.textContent !== autoText) autoStatusEl.textContent = autoText;
  }

  // 残血暗角:生命 <25% 时给战斗区加红色脉冲暗角
  const _st = $('stage');
  if (_st) {
    const _ratio = (h && h.hpMax > 0) ? state.hp / h.hpMax : 1;
    _st.classList.toggle('low-hp', _ratio > 0 && _ratio < 0.25);
  }

  // 头部 stats(签名缓存, 避免每帧 innerHTML)
  const race = RACES[state.race];
  const cls = getCls();
  const accountTitle = (typeof account!=='undefined' && account?.title) || '';
  const curTitle = accountTitle || state.title || '';
  const progLvl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
  const hNameSig = `${state.name}|${curTitle}|${state.cls}|${state.hero.lvl}|${progLvl}`;
  if (_hNameLastSig !== hNameSig) {
    _hNameLastSig = hNameSig;
    const titleHtml = curTitle ? `<span class="pill" style="background:var(--gold);color:#000;font-weight:bold" title="成就称号">${curTitle}</span> ` : '';
    const heroChip = (typeof uiIcon === 'function') ? uiIcon('hero', 'xs', '角色') : (race?.icon || '👤');
    const progHtml = progLvl > state.hero.lvl ? `<span class="pill" style="background:rgba(125,211,252,.18);color:#7dd3fc">终局${progLvl}</span>` : '';
    $('h-name').innerHTML = `${heroChip} <b>${state.name||'冒险者'}</b> ${titleHtml}<span class="pill">${classIcon(state.cls, 16, cls?.icon||'')} 等级${state.hero.lvl}</span>${progHtml}`;
  }
  $('h-name').title = '点击切换角色';
  setHeaderResourceText('h-gold', 'gold', state.gold);
  setHeaderResourceText('h-gem', 'gem', state.gem);
  setHeaderResourceText('h-honor', 'honor', state.honor);
  setHeaderResourceText('h-essence', 'essence', state.essence || 0);
  document.querySelectorAll('.advanced-resource').forEach(el => { el.hidden = state.hero.lvl < Number(el.dataset.minLevel || 1); });
  if ($('btn-speed')) {
    const bs = state.battleSpeed || 1;
    const lbl = `⏩ ${bs}倍`;
    const title = `战斗倍速 ${bs}倍: 同步加速普攻、读条、技能冷却和找怪节奏。`;
    if ($('btn-speed').textContent !== lbl) $('btn-speed').textContent = lbl;
    if ($('btn-speed').title !== title) $('btn-speed').title = title;
    $('btn-speed').classList.toggle('gold', bs > 1);
  }

  // XP / HP / 资源条
  setBar($('b-xp'), h.lvl >= MAX_LEVEL ? 100 : h.xp / xpNeeded(h.lvl) * 100,
    h.lvl >= MAX_LEVEL ? '已满' : `${fmt(h.xp)}/${fmt(xpNeeded(h.lvl))}`);
  const heroShield = Math.max(0, state?.talentState?.shield || 0);
  setBar($('b-hp'), state.hp/h.hpMax*100, hpWithShieldText(state.hp, h.hpMax, heroShield));
  setBar($('b-hp2'), state.hp/h.hpMax*100, hpWithShieldText(state.hp, h.hpMax, heroShield));
  updateHpBarFeedback('hero:header', $('b-hp'), state.hp, h.hpMax, { side:'hero' });
  updateHpBarFeedback('hero:stage', $('b-hp2'), state.hp, h.hpMax, { side:'hero' });
  setBar($('b-mp'), state.resource/state.resourceMax*100,
    `${c.resource} ${fmt(state.resource)}/${fmt(state.resourceMax)}`);
  updateResourceBarFeedback(c, state.resource, state.resourceMax);

  // 怪物信息(竖排敌人列表)
  const monPaintGap = isMobileLayout() ? 120 : 80;
  if (now - _lastMonListPaint >= monPaintGap || isDirty('stage')) {
    renderMonList();
    _lastMonListPaint = now;
  }

  // 等级、英雄表情
  $('s-lvl').textContent = h.lvl;
  $('hero-lvl-tag').textContent = h.lvl;
  // 战斗头像:用当前专精图标,未选专精回退职业 emoji(每帧调用,故按签名缓存,避免重建 <img> 闪烁)
  const heEl = $('hero-emoji');
  const avKey = state.specialization ? (state.cls + ':' + state.specialization) : ('emoji:' + state.cls);
  if (heEl.dataset.av !== avKey) {
    heEl.dataset.av = avKey;
    heEl.innerHTML = state.specialization
      ? specIcon(state.cls, state.specialization, 56, c.icon)
      : classIcon(state.cls, 56, c.icon);
  }

  // 关卡信息(签名缓存, 避免每帧重建 DOM)
  const zoneSig = (() => {
    const base = `${state.mode}|${state.currentMap}|${state.currentSubzone}`;
    if (state.mode === 'world') {
      const sk = `${state.currentMap}-${state.currentSubzone}`;
      return base + `|${state.subzoneKills[sk]||0}|${state.subzoneCleared[sk]||''}`;
    }
    if (state.mode === 'dungeon') {
      const ds = state.dungeonState || {};
      const roomSig = (ds.combatRooms || []).map(r => r.key).join(',');
      const timerSig = ds.timer ? `${ds.timer.expired ? 1 : 0}:${ds.timer.overtimeStacks || 0}:${ds.timer.overtimePulses || 0}` : '';
      return base + `|${ds.wave}|${ds.key}|${ds.alertLevel || 0}|${roomSig}|${timerSig}`;
    }
    if (state.mode === 'mythic') return base + `|${state.mythicState?.wave}|${state.mythicState?.key}|${state.mythicState?.level}`;
    if (state.mode === 'tower') return base + `|${state.towerState?.floor}|${state.towerState?.coinThisRun}`;
    if (state.mode === 'boss') return base;
    if (state.mode === 'travel') return base + `|${state.travel?.mapKey}`;
    return base;
  })();
  if (_lastZoneSig !== zoneSig) {
    _lastZoneSig = zoneSig;
  if (state.mode === 'travel') {
    const t = state.travel;
    const map = MAPS.find(m => m.key === (t && t.mapKey));
    const travelIconHtml = (typeof uiIcon === 'function') ? uiIcon('travel', 'sm', '旅行') : '🐴';
    const mapIconHtml = map ? symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01') : '';
    $('h-zone').innerHTML = `${travelIconHtml} 旅行中...`;
    $('zone-name').innerHTML = `${travelIconHtml} 前往 ${map ? `${mapIconHtml} ${map.name}` : '...'}`;
    $('progress-text').innerHTML = `<b>正在骑马赶路...</b>`;
  } else if (state.mode === 'world') {
    const map = getMap();
    const sub = map.sub[state.currentSubzone];
    const mapIconHtml = symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01');
    if (!sub) { $('h-zone').innerHTML = `${mapIconHtml} ${map.name}`; $('zone-name').innerHTML = `${mapIconHtml} ${map.name}`; $('progress-text').innerHTML = ''; }
    else {
      const subKey = `${state.currentMap}-${state.currentSubzone}`;
      const subKills = state.subzoneKills[subKey] || 0;
      const cleared = state.subzoneCleared[subKey];
      // 顶部一行只留"有变化"的信息: 声望/警戒为 0 时不占位, 明细看悬浮提示与地图页。
      // 寻找目标倒计时不再放这里(怪物列表占位行已有), 避免这一行每秒重渲染/换行把下面内容顶得上下跳
      const renownBonus = (typeof worldRenownBonuses === 'function') ? worldRenownBonuses(map.key) : null;
      const renownTag = (!renownBonus || renownBonus.rank > 0 || renownBonus.alert > 0)
        ? worldRenownTagHtml(map, { metaVisible:false })
        : '';
      $('h-zone').innerHTML = `${mapIconHtml} ${map.name} · ${sub.name}`;
      $('zone-name').innerHTML = `${mapIconHtml} ${map.name} · ${sub.name} (等级${sub.lvl[0]}-${sub.lvl[1]})`;
      const killGoal = typeof subzoneKillGoal === 'function' ? subzoneKillGoal(state.currentMap, state.currentSubzone) : 50;
      $('progress-text').innerHTML = `探索进度 <b>${Math.min(subKills,killGoal)}</b> / ${killGoal} ${cleared?'✅':''}${renownTag ? ` · ${renownTag}` : ''}`;
      bindInlineTipElements($('progress-text'));
    }
  } else if (state.mode === 'boss') {
    const map = getMap();
    const mapIconHtml = symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01');
    const bossBattleIconHtml = statusIconHtml('首领战', '⚔️', 16);
    $('h-zone').innerHTML = `${mapIconHtml} ${map.name} · ${bossBattleIconHtml}首领战`;
    $('zone-name').innerHTML = `${bossBattleIconHtml} ${mapIconHtml} ${map.name} · 首领战`;
    $('progress-text').innerHTML = `<b>${map.boss.name}</b>`;
    bindInlineTipElements($('progress-text'));
  } else if (state.mode === 'dungeon') {
    const dg = DUNGEONS.find(d => d.key === state.dungeonState.key);
    if (!dg) return;
    const bossList = dg.bosses || [];
    const killedBosses = bossList.filter(b => b.wave < state.dungeonState.wave).length;
    const curBoss = bossList.find(b => b.wave === state.dungeonState.wave);
    const isRaid = dg.type === 'raid';
    const typeTag = isRaid ? '<span style=\"color:#fbbf24\">[团本]</span>' : '<span style=\"color:#6ee7b7\">[5人本]</span>';
    const dungeonIconHtml = (typeof dungeonIcon === 'function') ? dungeonIcon(dg.key, dg.name, 16, dg.icon) : dg.icon;
    const contract = (state.dungeonState.contractLevel > 0 && typeof dungeonContractInfo === 'function') ? dungeonContractInfo(state.dungeonState.contractLevel) : null;
    const contractTag = contract ? ` <span style="color:#fcd34d">${contract.icon || '📜'}${contract.name}</span>` : '';
    const alert = (typeof dungeonAlertInfo === 'function') ? dungeonAlertInfo(state.dungeonState) : null;
    const timerStatus = (typeof dungeonTimerStatus === 'function') ? dungeonTimerStatus(state.dungeonState) : null;
    const mechanicTags = dungeonProgressMechanicTags(state.dungeonState, contract, alert, timerStatus);
    const councilMembers = curBoss && typeof getDungeonBossCouncilMembers === 'function' ? getDungeonBossCouncilMembers(curBoss) : [];
    const liveCouncil = councilMembers.length > 1 ? (state.currentMonsters || []).filter(m => m && m.hp > 0 && m._councilGroupName === curBoss.name).length : 0;
    const councilTag = liveCouncil ? ` · <span style="color:#fcd34d">👥${liveCouncil}/${councilMembers.length}</span>` : '';
    $('h-zone').innerHTML = `${dungeonIconHtml} ${dg.name}`;
    $('zone-name').innerHTML = `${dungeonIconHtml} ${dg.name} ${typeTag}${contractTag}`;
    let bossExtra = '';
    if (curBoss?.passive) {
      const p = curBoss.passive;
      const tags = [];
      if (p.dodgeChance) tags.push(`${statusIconHtml('闪避', '💨', 12)}闪避+${p.dodgeChance*100}%`);
      if (p.critChance) tags.push(`${statusIconHtml('暴击', '💥', 12)}暴击+${p.critChance*100}%`);
      if (p.dmgReduction) tags.push(`${statusIconHtml('减伤', '🛡️', 12)}减伤+${p.dmgReduction*100}%`);
      if (p.atkBonus) tags.push(`${statusIconHtml('攻击', '⚔️', 12)}攻击+${p.atkBonus*100}%`);
      if (tags.length) bossExtra += ' <span style=\"font-size:10px;color:#6ee7b7\">'+tags.join(' ')+'</span>';
    }
    const bossTag = curBoss ? ` ⚔️<b style=\"color:var(--legend)\">${curBoss.name}</b>${bossExtra}` : '';
    $('progress-text').innerHTML = `波次 ${state.dungeonState.wave}/${dg.waves} · 首领 ${killedBosses}/${bossList.length}${bossTag}${councilTag}${mechanicTags ? ` · ${mechanicTags}` : ''}`;
    bindInlineTipElements($('progress-text'));
  } else if (state.mode === 'mythic') {
    const ms = state.mythicState;
    const dg = DUNGEONS.find(d => d.key === ms.key);
    if (!dg) return;
    const bossList = dg.bosses || [];
    const killedBosses = bossList.filter(b => b.wave < ms.wave).length;
    const curBoss = bossList.find(b => b.wave === ms.wave);
    let bossExtra = '';
    if (curBoss?.passive) {
      const p = curBoss.passive;
      const tags = [];
      if (p.dodgeChance) tags.push(`${statusIconHtml('闪避', '💨', 12)}闪避+${p.dodgeChance*100}%`);
      if (p.critChance) tags.push(`${statusIconHtml('暴击', '💥', 12)}暴击+${p.critChance*100}%`);
      if (p.dmgReduction) tags.push(`${statusIconHtml('减伤', '🛡️', 12)}减伤+${p.dmgReduction*100}%`);
      if (p.atkBonus) tags.push(`${statusIconHtml('攻击', '⚔️', 12)}攻击+${p.atkBonus*100}%`);
      if (tags.length) bossExtra += ' <span style=\"font-size:10px;color:#6ee7b7\">'+tags.join(' ')+'</span>';
    }
    const bossTag = curBoss ? ` ⚔️<b style="color:var(--legend)">${curBoss.name}</b>${bossExtra}` : '';
    const affixStr = (ms.affixes && ms.affixes.length > 0)
      ? ' '+ms.affixes.map(a => `<span style="background:rgba(239,68,68,0.12);color:#f87171;padding:0 4px;border-radius:3px;font-size:10px;margin:0 1px;cursor:help"
        onmouseenter="showAffixTip(event,'${a.name}','${a.desc}')"
        onmouseleave="hideAffixTip()">${symbolIconHtml(a.icon, 12, a.name, 'spell_holy_powerinfusion')}</span>`).join('')
      : '';
    const mythicIconHtml = (typeof uiIcon === 'function') ? uiIcon('ascend', 'sm', '大秘境') : '🌟';
    $('h-zone').innerHTML = `${mythicIconHtml} 大秘境 +${ms.level||state.mythicLevel}`;
    $('zone-name').innerHTML = `${mythicIconHtml} 大秘境 +${ms.level||state.mythicLevel} · ${dg.name}${affixStr}`;
    $('progress-text').innerHTML = `波次 ${ms.wave}/${dg.waves} · 首领 ${killedBosses}/${bossList.length}${bossTag}`;
  } else if (state.mode === 'tower') {
    const ts = state.towerState;
    if (ts) {
      const type = (typeof towerMonsterType === 'function') ? towerMonsterType(ts.floor) : 'normal';
      const typeTag = type==='boss'?` ${symbolIconHtml('👑', 14, '首领', 'achievement_boss_lichking')}首领`:type==='elite'?` ${symbolIconHtml('🗡️', 14, '精英', 'ability_rogue_eviscerate')}精英`:'';
      const towerIconHtml = symbolIconHtml('⛰️', 16, '无尽塔', 'achievement_dungeon_naxxramas');
      $('h-zone').innerHTML = `${towerIconHtml} 无尽塔 · 第${ts.floor}层`;
      $('zone-name').innerHTML = `${towerIconHtml} 无尽塔 · 第${ts.floor}层${typeTag}`;
      $('progress-text').innerHTML = `本次 +${ts.coinThisRun||0}🏅 · 最高 ${state.tower?.highest||0} 层`;
    }
    }
  }

  // 随从显示(arena下方)
  const comp=getActiveCompanion();
  if(comp&&state.mode!=='travel'){
    const tpl=COMPANIONS.find(c=>c.key===comp.key);
    const q=(typeof compQuality==='function')?compQuality(tpl):{name:'',mult:1};
    const st=computeCompanionStats();if(!st)return;
    const compHp=state._compHp??st.hpMax;
    const compDown=(state._compDownUntil||0)>Date.now();
    const reviveLeft=compDown?Math.ceil(((state._compDownUntil)-Date.now())/1000):0;
    $('comp-mini').style.display='';
    $('comp-mini').style.opacity=compDown?'0.5':'1';
    const statusTag=compDown?` · <span style="color:#fde047">💫倒下 ${reviveLeft}秒</span>`:'';
    const sigBadge = tpl?.signature ? ` · <span style="color:#fcd34d">${(typeof skillIcon === 'function') ? skillIcon(tpl.signature.name, 14, tpl.signature.icon||'✨') : (tpl.signature.icon||'✨')}专属</span>` : '';
    const compIconHtml = companionIconHtml(tpl, 18);
    const compMiniName = $('comp-mini-name');
    const headSig = [
      tpl?.key || comp.key,
      q.cls || '',
      q.name || '',
      comp.stars || 1,
      fmt(st.atk),
      fmt(st.def),
      compDown ? `down:${reviveLeft}` : 'up',
      !!tpl?.signature
    ].join('|');
    if (_compMiniHeadSig !== headSig && compMiniName) {
      _compMiniHeadSig = headSig;
      const _affLv = (typeof companionAffinityLevel==='function') ? companionAffinityLevel(comp) : 1;
      compMiniName.innerHTML=`${compIconHtml} ${tpl?.name} · <span class="${q.cls||''}">${q.name}</span> ${'⭐'.repeat(comp.stars||1)}${_affLv>1?` ❤${_affLv}`:''}${sigBadge} · 攻${fmt(st.atk)} 防${fmt(st.def)}${statusTag}`;
    }
    setBar($('b-comp-hp'),Math.max(0,compHp)/st.hpMax*100,compDown?`倒下 ${reviveLeft}秒`:hpWithShieldText(compHp, st.hpMax, Math.max(0, state._compBarrier || 0)));
    updateHpBarFeedback('companion:active', $('b-comp-hp'), Math.max(0, compHp), st.hpMax, { side:'companion', reset:compDown });
    const intentEl = $('comp-intent-line');
    if(intentEl){
      const it = (typeof companionIntentUiState === 'function') ? companionIntentUiState(now) : null;
      const txt = it ? `${it.icon} ${it.label} · ${it.desc}` : '';
      intentEl.style.display = txt ? '' : 'none';
      if(intentEl.textContent !== txt) intentEl.textContent = txt;
    }
    const coordinateEl = $('comp-coordinate-line');
    if(coordinateEl){
      const co = (typeof companionCoordinateUiState === 'function') ? companionCoordinateUiState(now) : null;
      if(co){
        const leftTxt = co.ready ? '就绪' : Math.ceil(co.leftMs / 1000) + '秒';
        const pct = co.ready ? 100 : Math.max(0, Math.min(100, Math.round((1 - co.leftMs / Math.max(1, co.cdMs || 1)) * 100)));
        coordinateEl.classList.toggle('ready', !!co.ready);
        coordinateEl.classList.toggle('pulse', !!((state._compCoordinateLastAt || 0) > now - 1800));
        const coordinateSig = [co.name, leftTxt, pct, co.ready ? 1 : 0].join('|');
        if(coordinateEl._sig !== coordinateSig){
          coordinateEl._sig = coordinateSig;
          coordinateEl.innerHTML = `<span>${co.icon} ${tipAttrText(co.name)}</span><b>${leftTxt}</b><i style="width:${pct}%"></i>`;
        }
      }else coordinateEl.innerHTML = '';
    }
    const reactionEl = $('comp-reaction-line');
    if(reactionEl){
      const rx = (typeof companionReactionUiState === 'function') ? companionReactionUiState(now) : null;
      if(rx){
        const leftTxt = rx.ready ? '就绪' : Math.ceil(rx.leftMs / 1000) + '秒';
        const pct = rx.ready ? 100 : Math.max(0, Math.min(100, Math.round((1 - rx.leftMs / Math.max(1, rx.cdMs || 1)) * 100)));
        reactionEl.classList.toggle('ready', !!rx.ready);
        reactionEl.classList.toggle('pulse', !!rx.recent);
        const reactionSig = [rx.name, rx.icon, leftTxt, pct, rx.ready ? 1 : 0, rx.recent ? 1 : 0].join('|');
        if(reactionEl._sig !== reactionSig){
          reactionEl._sig = reactionSig;
          reactionEl.innerHTML = `<span>${rx.icon} ${tipAttrText(rx.name)}</span><b>${leftTxt}</b><i style="width:${pct}%"></i>`;
        }
      }else reactionEl.innerHTML = '';
    }
    const resonanceEl = $('comp-resonance-line');
    if(resonanceEl){
      const rs = (typeof companionResonanceUiState === 'function') ? companionResonanceUiState(now) : null;
      resonanceEl.style.display = rs ? '' : 'none';
      if(rs){
        const leftTxt = rs.ready ? '就绪' : Math.ceil(rs.leftMs / 1000) + '秒';
        const pct = rs.ready ? 100 : Math.max(0, Math.min(100, Math.round((1 - rs.leftMs / Math.max(1, rs.cdMs || 1)) * 100)));
        resonanceEl.classList.toggle('ready', !!rs.ready);
        resonanceEl.classList.toggle('pulse', !!rs.recent);
        const resonanceSig = [rs.name, rs.rank, leftTxt, pct, rs.ready ? 1 : 0, rs.recent ? 1 : 0].join('|');
        if(resonanceEl._sig !== resonanceSig){
          resonanceEl._sig = resonanceSig;
          resonanceEl.innerHTML = `<span>${rs.icon} ${tipAttrText(rs.name)} ${rs.rank}</span><b>${leftTxt}</b><i style="width:${pct}%"></i>`;
        }
      }else resonanceEl.innerHTML = '';
    }
    // 随从技能 冷却 展示:仅在随从/技能数变化时重建(避免每帧churn打断 title 悬浮),每帧只刷新剩余CD
    const csEl=$('comp-skills');
    if(csEl){
      const sig=comp.key+':'+((st.skills&&st.skills.length)||0);
      if(csEl._sig!==sig){
        csEl._sig=sig;
        const passiveSig = tpl?.signature?.mode==='passive'
          ? `<span class="comp-cd-passive" data-tip="${companionSkillTipHtml(Object.assign({_signature:true}, tpl.signature)).replace(/"/g,'&quot;')}" style="font-size:13px;cursor:help;color:#fcd34d">${(typeof skillIcon === 'function') ? skillIcon(tpl.signature.name, 16, tpl.signature.icon||'✨') : (tpl.signature.icon||'✨')}</span>`
          : '';
        csEl.innerHTML=passiveSig+((st.skills)||[]).map((s,i)=>{
          const tip=companionSkillTipHtml(s).replace(/"/g,'&quot;');
          const color = s._signature ? 'color:#fcd34d;' : '';
          const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(s.name, 16, s.icon) : s.icon;
          return `<span class="comp-cd-skill" data-i="${i}" data-tip="${tip}" style="font-size:13px;cursor:help;${color}">${skillIconHtml}<sub class="cs-cd" style="font-size:9px;color:#fbbf24"></sub></span>`;
        }).join('');
      }
      // 用自定义 #compare-tip 而非原生 title:原生 title 的悬浮计时会被每帧 CD/透明度更新打断,导致"偶尔不显示"
      if(!csEl._tipBound){
        csEl._tipBound=true;
        const showTip=e=>{const sp=e.target.closest('.comp-cd-skill,.comp-cd-passive');if(!sp)return;const tip=$('compare-tip');if(!tip)return;tip.querySelector('.compare-head').innerHTML=sp.dataset.tip||'';tip.querySelector('.compare-body').innerHTML='';tip.style.display='block';positionTip(tip,e);};
        csEl.addEventListener('mouseover',e=>{if(!tooltipHoverEnabled())return;showTip(e);});
        csEl.addEventListener('mousemove',e=>{if(!tooltipHoverEnabled())return;if(e.target.closest('.comp-cd-skill,.comp-cd-passive'))positionTip($('compare-tip'),e);});
        csEl.addEventListener('mouseleave',()=>{if(!tooltipHoverEnabled())return;if(!_tipPinned){const tip=$('compare-tip');if(tip)tip.style.display='none';}});
        csEl.addEventListener('click', e => {
          const sp = e.target.closest('.comp-cd-skill,.comp-cd-passive');
          if (!sp) return;
          e.stopPropagation();
          if (_tipPinned && _tipPinnedOwner === sp) { unpinTip(); }
          else { if (_tipPinned) unpinTip(); showTip(e); _tipPinned = true; _tipPinnedOwner = sp; }
        });
      }
      // 每帧只在值变化时写 DOM(避免无谓 churn)
      csEl.querySelectorAll('.comp-cd-skill').forEach(span=>{
        const i=+span.dataset.i;const left=(typeof companionSkillCdLeft==='function')?companionSkillCdLeft(i):0;
        const op=left>0?'0.45':'1';if(span.style.opacity!==op)span.style.opacity=op;
        const sub=span.querySelector('.cs-cd');if(sub){const txt=left>0?Math.ceil(left/1000)+'秒':'';if(sub.textContent!==txt)sub.textContent=txt;}
      });
    }
    const showCompDetail = function(e){
      const nowTs = now;
      const compBuffs = [];
      if (state._compBuffs) {
        for (const [k, expire] of Object.entries(state._compBuffs)) {
          if (!(expire > nowTs)) continue;
          const fx = (typeof BUFF_FX === 'object' && BUFF_FX[k]) ? BUFF_FX[k] : null;
          compBuffs.push((fx?.icon || '✨') + (fx?.name || k) + ' ' + Math.ceil((expire - nowTs) / 1000) + '秒');
        }
      }
      const compDebuffs = [];
      if (typeof DEBUFF_FX === 'object' && state._compDebuffs) {
        for (const k in state._compDebuffs) {
          const d = state._compDebuffs[k];
          if (!(d.expire > nowTs)) continue;
          const fx = DEBUFF_FX[k]; if (!fx) continue;
          compDebuffs.push((fx.icon || '☠️') + fx.name + ' ' + Math.ceil((d.expire - nowTs) / 1000) + '秒');
        }
      }
      const compBarrier = state._compBarrier || 0;
      const sig = tpl?.signature;
      const intent = (typeof companionIntentUiState === 'function') ? companionIntentUiState(nowTs) : null;
      const coordinate = (typeof companionCoordinateUiState === 'function') ? companionCoordinateUiState(nowTs) : null;
      const special = (typeof companionCombatSpecialUiState === 'function') ? companionCombatSpecialUiState(nowTs) : null;
      const reaction = (typeof companionReactionUiState === 'function') ? companionReactionUiState(nowTs) : null;
      const resonance = (typeof companionResonanceUiState === 'function') ? companionResonanceUiState(nowTs) : null;
      const compIconHtml = companionIconHtml(tpl, 18);
      const html=`<b>${compIconHtml} ${tpl?.name}</b><div>${q.name} ${'⭐'.repeat(comp.stars||1)} · ${tpl?.role==='tank'?'🛡️坦克':tpl?.role==='heal'?'💚辅助':'⚔️输出'}</div>
        <div>攻击${fmt(st.atk)} 防御${fmt(st.def)} 生命${fmt(st.hpMax)} 攻速${st.spd?.toFixed(2)}/秒</div>
        <div class="muted">参战强度已按品质、星级与定位折算</div>
        <div class="muted">定位:${tpl?.role==='tank'?'🛡️纯坦克 扛压吸仇恨/减伤结界/自疗':tpl?.role==='dps'?'⚔️纯输出 自带攻击攻速狂热/技能爆发':'💚辅助 加速+增伤+续航(助毕业DPS提速过本)'}</div>
        ${intent?`<div style="color:#bae6fd">当前意图: ${intent.icon} ${intent.label} · ${tipAttrText(intent.desc)}</div>`:''}
        ${coordinate?`<div style="color:#7dd3fc">协同追击: ${coordinate.ready?'就绪':'冷却 '+Math.ceil(coordinate.leftMs/1000)+'秒'}</div><div class="muted">${tipAttrText(coordinate.desc)}</div>`:''}
        ${special?`<div style="color:#fcd34d">专属战斗: ${special.icon || '🌟'} ${special.name} · ${special.ready?'就绪':'冷却 '+Math.ceil(special.leftMs/1000)+'秒'}</div>${companionCombatSpecialTipHtml(tpl, comp, { state:special })}`:''}
        ${reaction?`<div style="color:#fcd34d">战友反应: ${reaction.icon} ${reaction.name} · ${reaction.ready?'就绪':'冷却 '+Math.ceil(reaction.leftMs/1000)+'秒'}</div><div class="muted">${reaction.desc}</div>`:''}
        ${resonance?`<div style="color:#fcd34d">羁绊共鸣: ${resonance.icon} ${resonance.name} ${resonance.rank} · ${resonance.ready?'就绪':'冷却 '+Math.ceil(resonance.leftMs/1000)+'秒'}</div><div class="muted">${tipAttrText(resonance.desc)} 来源:${tipAttrText(resonance.bondNames)}</div>`:''}
        ${sig?`<div style="color:#fcd34d">专属技: ${(typeof skillIcon === 'function') ? skillIcon(sig.name, 14, sig.icon||'✨') : (sig.icon||'✨')} ${sig.name} · ${sig.desc||''}${sig.mode==='passive'?' (被动)':''}</div>`:''}
        ${compBarrier>0?`<div style="color:#93c5fd">护盾: ${fmt(compBarrier)}</div>`:''}
        ${compBuffs.length?`<div>增益: ${compBuffs.join(' · ')}</div>`:''}
        ${compDebuffs.length?`<div style="color:#fca5a5">减益: ${compDebuffs.join(' · ')}</div>`:''}`;
      const tip=$('compare-tip');tip.querySelector('.compare-head').innerHTML=html;tip.querySelector('.compare-body').innerHTML='';
      tip.style.display='block';positionTip(tip,e);
    };
    const compMini = $('comp-mini');
    compMiniName.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showCompDetail(e); };
    compMiniName.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; };
    compMiniName.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
    addTouchPin(compMiniName, showCompDetail);
    if (compMini) {
      compMini.onmouseenter = e => { if (!tooltipHoverEnabled()) return; showCompDetail(e); };
      compMini.onmouseleave = () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; };
      compMini.onmousemove = e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); };
      addTouchPin(compMini, showCompDetail);
    }
  }else{
    $('comp-mini').style.display='none';
    _compMiniHeadSig = '';
  }
  renderAllySummonBar(now);

  // 技能栏(只在dirty时重建, 否则只更新CD;拖拽排序进行中不重建以免打断)
  updateBossIntentLine(now);
  if ((!$('skill-bar')?.children?.length || isDirty('skills')) && !skillDragging) renderSkillBar();
  else updateSkillBarCd();
  updateCombatNextAction(now);

  // 增益图标条
  const buffPaintGap = isMobileLayout() ? 220 : 140;
  if (now - _lastBuffBarPaint >= buffPaintGap || isDirty('stage') || isDirty('hero') || isDirty('companion')) {
    renderBuffBar();
    _lastBuffBarPaint = now;
  }

  // 神器招牌技能冷却(每帧更新)
  renderArtifactSkillBar(now);

  // stage 样式 / 离开按钮显隐
  const stage = $('stage');
  if (state.mode === 'world' || state.mode === 'travel') {
    stage.classList.remove('dungeon');
    $('btn-leave').style.display = 'none';
  } else {
    stage.classList.add('dungeon');
    const leaveMeta = {
      dungeon: ['离开副本', '离开当前副本: 进度丢失,保留已获得战利品和副本冷却。'],
      mythic: ['离开大秘境', '离开当前大秘境: 进度丢失,已获得装备保留。'],
      boss: ['撤离首领', '撤离地图首领战: 返回野外,下次需要重新开始挑战。'],
      worldboss: ['撤离世界Boss', '撤离世界Boss战: CD不重置,之后可以重新挑战。'],
      tower: ['撤离无尽塔', '撤离无尽塔: 本次进度结束,已得荣誉和最高层保留。'],
    }[state.mode] || ['离开战斗', '离开当前特殊战斗并返回世界。'];
    const leaveBtn = $('btn-leave');
    leaveBtn.style.display = '';
    const leaveText = `🚪 ${leaveMeta[0]}`;
    if (leaveBtn.textContent.trim() !== leaveText) leaveBtn.textContent = leaveText;
    if (leaveBtn.title !== leaveMeta[1]) leaveBtn.title = leaveMeta[1];
  }

  // 伤害统计(每帧就地刷新)
  const meterPaintGap = isMobileLayout() ? 260 : 180;
  if (now - _lastDmgMeterPaint >= meterPaintGap || isDirty('stage')) {
    updateDmgMeter();
    _lastDmgMeterPaint = now;
  }
}
