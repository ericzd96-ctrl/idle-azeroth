/* render/skill_panel.js — 技能、天赋、技能栏与下一步提示 */

function renderSkills() {
  const c = getCls(); if (!c) return;
  if (typeof syncAllowedSkillUnlocks === 'function') syncAllowedSkillUnlocks();
  if (typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
  const skl = $('skill-list');
  skl.innerHTML = `<div class="muted" style="margin-bottom:6px;font-size:11px">手动技能栏 <b style="color:var(--accent)">${state.selectedSkills.length}</b>/8 · 自动施法会从已解锁且启用的技能中择机释放，不受手动技能栏限制；资源不足或冷却中会等待。打断/控制默认关闭。</div>`;
  const mech = (typeof CLASS_COMBAT_MECHANICS === 'object') ? CLASS_COMBAT_MECHANICS[state.cls] : null;
  if (mech) {
    const mechDiv = document.createElement('div');
    mechDiv.className = 'skill-item';
    mechDiv.style.borderColor = 'rgba(251,191,36,.55)';
    mechDiv.innerHTML = `
      <div class="row"><b style="color:#fde68a">${mech.icon || '✦'} 职业机制: ${mech.name}</b><span class="pill">核心玩法</span></div>
      <div class="muted" style="font-size:11px;line-height:1.45">${mech.desc}</div>`;
    skl.appendChild(mechDiv);
  }
  const specProfile = (typeof currentSpecSkillProfile === 'function') ? currentSpecSkillProfile() : null;
  if (specProfile) {
    const specDiv = document.createElement('div');
    specDiv.className = 'skill-item';
    specDiv.style.borderColor = 'rgba(96,165,250,.55)';
    specDiv.innerHTML = `
      <div class="row"><b style="color:#bfdbfe">${specProfile.icon || '🎯'} 当前专精: ${specProfile.name}</b><span class="pill">专精技能池</span></div>
      <div class="muted" style="font-size:11px;line-height:1.45">${specProfile.desc}</div>`;
    skl.appendChild(specDiv);
    const rule = (typeof currentSpecCombatRule === 'function') ? currentSpecCombatRule() : null;
    if (rule) {
      const meter = (typeof currentSpecCombatMeter === 'function') ? currentSpecCombatMeter() : null;
      const tactic = (typeof currentSpecTacticalWindow === 'function') ? currentSpecTacticalWindow() : null;
      const meterHtml = meter ? `
        <div class="bar xp" style="height:14px;margin:7px 0 4px"><i style="width:${meter.pct || 0}%;background:linear-gradient(90deg,#f472b6,#facc15)"></i><span>${meter.icon || '✦'} ${meter.name}: ${meter.stacks || 0}/${meter.max || 0}</span></div>
        <div class="muted" style="font-size:10px;line-height:1.35">${meter.hint || ''} · 高等级怪物、首领和副本敌人会获得“专精适应”,在你接近满层爆发时触发反制护盾/急速。</div>` : '';
      const tacticHtml = tactic ? `<div class="muted" style="font-size:10px;line-height:1.45;margin-top:5px;color:#fde68a">${tactic.icon || '✦'} 战术窗口: ${tactic.name} · ${tactic.desc}</div>` : '';
      const ruleDiv = document.createElement('div');
      ruleDiv.className = 'skill-item';
      ruleDiv.style.borderColor = 'rgba(244,114,182,.55)';
      ruleDiv.innerHTML = `
        <div class="row"><b style="color:#fbcfe8">${rule.icon || '✦'} 专精特色: ${rule.name}</b><span class="pill">实战规则</span></div>
        <div class="muted" style="font-size:11px;line-height:1.45">${rule.desc}</div>
        ${meterHtml}${tacticHtml}`;
      skl.appendChild(ruleDiv);
    }
  } else {
    const hintDiv = document.createElement('div');
    hintDiv.className = 'skill-item';
    hintDiv.style.borderColor = 'rgba(148,163,184,.35)';
    hintDiv.innerHTML = `<div class="muted" style="font-size:11px;line-height:1.45">未选择专精时只显示少量入门技能。选择专精后,技能页会切换为该专精独有技能池。</div>`;
    skl.appendChild(hintDiv);
  }
  for (const [skKey, sk] of classSkillEntriesSorted(c)) {
    const unlocked = !!state.unlockedSkills[skKey];
    const isSel = state.selectedSkills.includes(skKey);
    const cdSec = getSkillCd(sk);
    const div = document.createElement('div');
    div.className = 'skill-item';
    div.style.borderColor = isSel ? 'var(--accent)' : '';
    const lockInfo = sk.unlockLvl ? `(等级${sk.unlockLvl})` : '(天赋解锁)';
    const baseDesc = sk._baseDesc || sk.desc || '';
    const detailDesc = sk._detailDesc || '';
    const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(sk.name, 18, skillVisualFallback(sk)) : sk.icon;
    const castLabel = sk.castTime > 0 ? `${sk.castTime}秒读条` : '瞬发';
    const autoTags = skillAutoRoleTagsHtml(skKey, sk);
    div.innerHTML = `
      <div class="row">
        <b style="color:${unlocked?'inherit':'var(--muted)'}">${skillIconHtml} ${sk.name}</b>
        <span class="pill">${unlocked?'已解锁':lockInfo}</span>
      </div>
      <div class="muted">${baseDesc}</div>
      ${autoTags}
      ${detailDesc ? `<div class="muted" style="margin-top:4px;color:#cbd5e1;font-size:11px;line-height:1.45">联动: ${detailDesc}</div>` : ''}
      <div class="row">
        <span class="muted">${c.resource} ${sk.mp} · 冷却 ${cdSec}秒 · ${castLabel}</span>
        ${unlocked ? `<button class="${isSel?'success':''}" data-action="selectskill" data-key="${skKey}">${isSel?'取消':'选用'}</button>` : ''}
      </div>`;
    skl.appendChild(div);
  }
}

function skillAutoRoleTagsHtml(skillKey, sk) {
  if (!sk) return '';
  const tags = [];
  const kind = (typeof autoSkillKind === 'function') ? autoSkillKind(skillKey, sk) : (sk.type === 'interrupt' ? 'interrupt' : 'damage');
  const kindMap = {
    damage:['伤害', 'dmg'],
    burst:['爆发', 'burst'],
    buff:['Buff/治疗/减伤', 'buff'],
    interrupt:['打断/控制', 'interrupt']
  };
  const km = kindMap[kind] || kindMap.damage;
  tags.push({ text:`自动:${km[0]}`, cls:km[1] });
  const castTime = (typeof getCastTime === 'function') ? getCastTime(sk) : (sk.castTime || 0);
  if (sk.type === 'interrupt') tags.push({ text:'应急打断', cls:'interrupt' });
  else if (sk.interruptCast && castTime <= 0) tags.push({ text:'应急控制打断', cls:'interrupt' });
  else if (sk.interruptCast) tags.push({ text:'读条控制:命中可断', cls:'control' });
  if (typeof bossCastResponseKind === 'function') {
    const response = bossCastResponseKind(skillKey, sk);
    if (response === 'heal') tags.push({ text:'读条保命:治疗', cls:'heal' });
    else if (response === 'defensive') tags.push({ text:'读条保命:减伤', cls:'defensive' });
  }
  if (!tags.length) return '';
  return `<div class="skill-role-tags">${tags.map(t => `<span class="skill-role-tag ${t.cls}">${tipAttrText(t.text)}</span>`).join('')}</div>`;
}

function skillButtonRoleTag(skillKey, sk) {
  if (!sk) return { label:'技', cls:'skill', title:'技能' };
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`;
  if (sk.type === 'interrupt' || sk.interruptCast) return { label:'断', cls:'interrupt', title:'打断/控场' };
  const response = (typeof bossCastResponseKind === 'function') ? bossCastResponseKind(skillKey, sk) : '';
  if (response === 'heal' || sk.type === 'heal' || sk.heal || sk.healPct) return { label:'疗', cls:'heal', title:'治疗' };
  if (response === 'defensive' || sk.shieldPct || /护盾|减伤|格挡|屏障|壁垒|守护|防御/.test(text)) return { label:'护', cls:'defensive', title:'护盾/减伤' };
  if (sk.stun || sk.freeze || sk.fear || sk.silence || sk.disarm || /眩晕|冰冻|恐惧|沉默|缴械|变羊|制裁/.test(text)) return { label:'控', cls:'control', title:'控场' };
  if (sk.type === 'summon' || sk.summonCount) return { label:'召', cls:'summon', title:'召唤' };
  if (sk.type === 'buff' || /祝福|增益|强化|爆发增幅|提高/.test(text)) return { label:'增', cls:'buff', title:'增益' };
  if (sk.type === 'dmg' && ((sk.mul || 0) >= 3 || sk.consumeRage || sk.alwaysCrit || (sk.cd || 0) >= 12 || /爆发|终结|处决|斩杀|炎爆|混乱|审判|瞄准/.test(text))) return { label:'爆', cls:'burst', title:'爆发伤害' };
  if (sk.type === 'dmg' || sk.mul) return { label:'伤', cls:'damage', title:'伤害' };
  return { label:'技', cls:'skill', title:'技能' };
}

function getTalentRow(t, idx) {
  if (typeof t.req === 'number' && t.req > 0) {
    for (let i = TALENT_ROW_REQ.length - 1; i >= 0; i--) {
      if (t.req >= TALENT_ROW_REQ[i]) return i;
    }
  }
  if (idx >= 4) return 2;
  if (idx >= 2) return 1;
  return 0;
}
const TALENT_ROW_REQ = [0, 5, 10, 15, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56];

function bossCastResponseKind(skillKey, sk) {
  if (!sk) return '';
  if (sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  if (typeof isDefensiveSkill === 'function' && isDefensiveSkill(skillKey, sk)) return 'defensive';
  const text = `${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`;
  if (/治疗|恢复|圣疗|愈合|链疗|宁静|生命/.test(text)) return 'heal';
  if (/减伤|护盾|盾|屏障|壁垒|防御|格挡|闪避|圣盾|守护|树皮|冰箱|庇护/.test(text)) return 'defensive';
  return '';
}

function skillUiCost(skillKey, sk, cls) {
  if (!sk) return 0;
  const c = cls || (typeof getCls === 'function' ? getCls() : null);
  let cost = Math.max(0, sk.mp || 0);
  if (state.hero?.costReduction > 0 && cost > 0) cost = Math.max(1, Math.floor(cost * (1 - state.hero.costReduction / 100)));
  if (sk.consumeRage && c?.resKey === 'rage') cost = Math.min(Math.max(10, cost), Math.max(10, state.resource || 0));
  return cost;
}

function bossCastUsableSkillState(entry, now) {
  if (!entry?.sk) return { left:Infinity, cost:0, ready:false };
  const left = Math.max(0, (state.skillCooldowns?.[entry.key] || 0) - now);
  const cost = skillUiCost(entry.key, entry.sk);
  return { left, cost, ready:left <= 0 && (state.resource || 0) >= cost };
}

function bossCastBestSkill(entries, now) {
  let ready = null, soonestLeft = Infinity;
  for (const x of entries) {
    const use = bossCastUsableSkillState(x, now);
    if (use.left < soonestLeft) soonestLeft = use.left;
    if (use.ready && !ready) ready = x;
  }
  return { ready, soonestLeft };
}

function bossCastFinalActionText(ui, action) {
  if (!ui) return action || '观察';
  const readyName = ui.ready?.sk?.name || '';
  const responseName = ui.responseReady?.sk?.name || '';
  if (ui.canInterrupt && readyName) return `按 ${readyName}`;
  if (!ui.canInterrupt && responseName) return `开 ${responseName}`;
  if (ui.urgent && responseName) return `顶 ${responseName}`;
  if (ui.canInterrupt && ui.interruptCount) return ui.urgent ? '打断未好' : '等打断';
  return ui.urgent ? '硬吃保命' : '观察硬吃';
}

function bossCastUiState(now) {
  if (typeof bossCasting === 'undefined' || !bossCasting) return null;
  const duration = Math.max(1, bossCasting.duration || 1);
  const elapsed = Math.max(0, now - (bossCasting.startTime || now));
  const remainMs = Math.max(0, duration - elapsed);
  const finalWindow = elapsed / duration >= 0.70 || remainMs <= 1000;
  const threatMeta = (typeof bossCastThreatMeta === 'function') ? bossCastThreatMeta(bossCasting) : { label:'危险', text:'#fecaca' };
  const interruptText = (typeof bossInterruptTag === 'function') ? bossInterruptTag(bossCasting) : '可断';
  const canInterrupt = bossCasting.interruptPolicy !== 'none';
  const urgent = canInterrupt && (bossCasting.interruptPolicy === 'hard' || bossCasting._empowered || bossCasting.threat === 'high' || bossCasting.threat === 'extreme');
  const c = getCls();
  const selected = Array.isArray(state.selectedSkills) ? state.selectedSkills : [];
  const entries = selected.map(key => ({ key, sk:c?.skills?.[key] })).filter(x => x.sk);
  const interruptSkills = entries.filter(x => x.sk.type === 'interrupt' || x.sk.interruptCast);
  const responseSkills = entries
    .map(x => Object.assign({}, x, { kind:bossCastResponseKind(x.key, x.sk) }))
    .filter(x => x.kind);
  const manualInterrupt = bossCastBestSkill(interruptSkills, now);
  const manualResponse = bossCastBestSkill(responseSkills, now);
  const autoEntries = (state.autoSkill && typeof autoCastSkillEntries === 'function') ? autoCastSkillEntries(c) : [];
  const autoInterruptSkills = (canInterrupt && state.autoSkill && typeof autoSkillKindEnabled === 'function' && autoSkillKindEnabled('interrupt'))
    ? autoEntries
      .map(([key, sk], order) => ({ key, sk, order, auto:true, candidate:(typeof autoInterruptCandidateRank === 'function') ? autoInterruptCandidateRank(key, sk, order) : null }))
      .filter(x => x.candidate)
      .sort((a, b) => a.candidate.priority - b.candidate.priority || (a.sk.cd || 0) - (b.sk.cd || 0) || a.order - b.order)
    : [];
  const autoResponseSkills = state.autoSkill
    ? autoEntries
      .map(([key, sk]) => Object.assign({ key, sk, auto:true }, { kind:bossCastResponseKind(key, sk) }))
      .filter(x => x.kind && (typeof autoSkillAllowed !== 'function' || autoSkillAllowed(x.key, x.sk)))
    : [];
  const autoInterrupt = bossCastBestSkill(autoInterruptSkills, now);
  const autoResponse = bossCastBestSkill(autoResponseSkills, now);
  const ready = manualInterrupt.ready || autoInterrupt.ready;
  const responseReady = manualResponse.ready || autoResponse.ready;
  const soonestLeft = Math.min(manualInterrupt.soonestLeft, autoInterrupt.soonestLeft);
  const responseSoonestLeft = Math.min(manualResponse.soonestLeft, autoResponse.soonestLeft);
  const interruptCount = interruptSkills.length + autoInterruptSkills.length;
  const responseCount = responseSkills.length + autoResponseSkills.length;
  const responseText = responseReady
    ? `${responseReady.auto ? '自动' : ''}${responseReady.kind === 'heal' ? '治疗' : '减伤'}: ${responseReady.sk.name}`
    : responseCount
      ? (responseSoonestLeft <= 0 ? '保命技能缺资源' : `保命技能还差 ${Math.ceil(responseSoonestLeft / 1000)}秒`)
      : '保留资源,准备硬吃';
  const action = !canInterrupt
    ? `不可打断,${responseText}`
    : ready
      ? `${ready.auto ? '自动' : ''}${urgent ? '立刻打断' : '可打断'}: ${ready.sk.name}`
      : interruptCount
        ? (urgent ? `打断未就绪,${responseText}` : (soonestLeft <= 0 ? '打断缺资源' : `打断未就绪,还差 ${Math.ceil(soonestLeft / 1000)}秒`))
        : `没有可用打断,${responseText}`;
  const finalAction = bossCastFinalActionText({ canInterrupt, urgent, ready, responseReady, interruptCount }, action);
  return { cast:bossCasting, duration, elapsed, remainMs, finalWindow, threatMeta, interruptText, canInterrupt, urgent, ready, responseReady, interruptCount, responseCount, soonestLeft, responseSoonestLeft, action, finalAction };
}

function bossCastSkillPrompt(skillKey, sk, now, cdMs) {
  const ui = bossCastUiState(now);
  if (!ui || !sk) return null;
  const cost = skillUiCost(skillKey, sk);
  const ready = (cdMs || 0) <= 0 && (state.resource || 0) >= cost;
  if (ui.canInterrupt && (sk.type === 'interrupt' || sk.interruptCast)) {
    const hard = ui.urgent || ui.cast?.interruptPolicy === 'hard';
    const label = ready ? (hard ? '必断' : '可断') : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
    const cls = ready ? (hard ? 'interrupt-hot' : 'interrupt-soft') : 'interrupt-wait';
    const recommended = ready && ui.ready?.key === skillKey;
    const action = ready
      ? (hard ? '现在点击:打断读条并制造破绽窗口' : '现在点击:打断或削弱这次读条')
      : (cdMs > 0 ? `暂时不能用:还差 ${Math.ceil(cdMs / 1000)}秒` : '暂时不能用:资源不足');
    const tip = `${ui.cast.icon || ''}${ui.cast.name || '施法'} · ${ui.threatMeta.label} · ${ui.interruptText} · ${action}`;
    return { label, cls, tip, final:ui.finalWindow, urgent:hard, recommended, timerPct:Math.max(0, Math.min(100, ui.remainMs / Math.max(1, ui.duration) * 100)) };
  }
  const kind = bossCastResponseKind(skillKey, sk);
  const needsBackup = !ui.canInterrupt || !ui.ready || ui.urgent;
  if (!kind || !needsBackup || (!ui.urgent && ui.canInterrupt && ui.interruptCount > 0)) return null;
  const label = ready ? (kind === 'heal' ? '治疗' : '减伤') : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
  const cls = ready ? (kind === 'heal' ? 'heal-hot' : 'defensive-hot') : 'defensive-wait';
  const recommended = ready && ui.responseReady?.key === skillKey;
  const action = ready
    ? (kind === 'heal' ? '现在点击:用治疗覆盖这次读条' : '现在点击:用减伤/护盾覆盖这次读条')
    : (cdMs > 0 ? `暂时不能用:还差 ${Math.ceil(cdMs / 1000)}秒` : '暂时不能用:资源不足');
  const tip = `${ui.cast.icon || ''}${ui.cast.name || '施法'} · ${ui.threatMeta.label} · ${ui.interruptText} · ${action}`;
  return { label, cls, tip, final:ui.finalWindow, urgent:ui.urgent, recommended, timerPct:Math.max(0, Math.min(100, ui.remainMs / Math.max(1, ui.duration) * 100)) };
}
function vulnerabilityWindowState(now) {
  const mon = state?.currentMonsters?.find(m => m && m.hp > 0 && (m.sunderUntil || 0) > now && (m.stunUntil || 0) > now);
  if (!mon) return null;
  const sunderLeft = Math.max(0, (mon.sunderUntil || 0) - now);
  const stunLeft = Math.max(0, (mon.stunUntil || 0) - now);
  const left = Math.min(sunderLeft, stunLeft);
  if (left <= 0) return null;
  return { mon, left, sunderLeft, stunLeft, pct:Math.max(0, Math.min(100, left / 2200 * 100)) };
}
function vulnerabilitySkillIsBurst(sk) {
  if (!sk || sk.type !== 'dmg') return false;
  return (sk.mul || 0) >= 3 || sk.consumeRage || sk.alwaysCrit || sk.bonusVsSunder || /斩杀|爆发|处决|大招|终结|审判|混乱|炎爆|瞄准|灭杀/.test(`${sk.name || ''} ${sk.desc || ''}`);
}
function vulnerabilityBurstScore(sk) {
  if (!sk) return 0;
  const text = `${sk.name || ''} ${sk.desc || ''}`;
  return (sk.mul || 1) * 100
    + Math.min(24, sk.cd || 0) * 3
    + (sk.consumeRage ? 90 : 0)
    + (sk.alwaysCrit ? 55 : 0)
    + (sk.bonusVsSunder ? 60 : 0)
    + (/斩杀|处决|终结|灭杀/.test(text) ? 70 : 0)
    + (/爆发|炎爆|混乱|瞄准|审判/.test(text) ? 38 : 0);
}
function vulnerabilityRecommendedBurstKey(now) {
  if (!vulnerabilityWindowState(now)) return '';
  const c = getCls();
  let bestKey = '', bestScore = -Infinity;
  for (const key of (state.selectedSkills || [])) {
    const sk = c?.skills?.[key];
    if (!vulnerabilitySkillIsBurst(sk)) continue;
    const cdMs = Math.max(0, (state.skillCooldowns?.[key] || 0) - now);
    const cost = skillUiCost(key, sk, c);
    if (cdMs > 0 || (state.resource || 0) < cost) continue;
    const score = vulnerabilityBurstScore(sk);
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  return bestKey;
}
function vulnerabilitySkillPrompt(skillKey, sk, now, cdMs) {
  if (!sk || sk.type !== 'dmg') return null;
  const win = vulnerabilityWindowState(now);
  if (!win) return null;
  if (!vulnerabilitySkillIsBurst(sk)) return null;
  const cost = skillUiCost(skillKey, sk);
  const ready = (cdMs || 0) <= 0 && (state.resource || 0) >= cost;
  const recommended = ready && vulnerabilityRecommendedBurstKey(now) === skillKey;
  const label = ready ? '爆发' : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
  const cls = ready ? 'vuln-burst-hot' : 'vuln-burst-wait';
  const target = win.mon.bossName || win.mon.name || '目标';
  const tip = ready
    ? `${target} 正在硬直且易伤,${recommended ? '推荐优先按这个爆发技能。' : '现在打出高伤害技能。'}窗口剩余 ${(win.left / 1000).toFixed(1)} 秒。`
    : `${target} 处于破绽窗口,但该技能${cdMs > 0 ? '还在冷却' : '资源不足'}。窗口剩余 ${(win.left / 1000).toFixed(1)} 秒。`;
  return { label, cls, tip, final:win.left <= 900, recommended, timerPct:win.pct };
}
function executeWindowState() {
  const mon = state?.currentMonsters?.find(m => m && m.hp > 0);
  if (!mon || !(mon.hpMax > 0)) return null;
  const pct = Math.max(0, mon.hp / mon.hpMax);
  const threshold = mon.isBoss || mon.isWorldBoss ? 0.4 : 0.35;
  if (pct > threshold) return null;
  return {
    mon,
    pct,
    threshold,
    urgency:Math.max(0, Math.min(100, (threshold - pct) / Math.max(0.01, threshold) * 100))
  };
}
function executeSkillIsFinisher(skillKey, sk) {
  if (!sk || sk.type !== 'dmg') return false;
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  return sk.consumeRage || sk.executeBonus || sk.ai?.priorityTag === 'execute' || sk.ai?.useIfTargetHpBelow || /斩杀|处决|终结|收割|灭杀|杀戮射击|暗言术·灭|死亡标记|终极审判|湮灭|喉切/.test(text);
}
function executeSkillScore(skillKey, sk) {
  if (!sk) return 0;
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  return (sk.mul || 1) * 100
    + (sk.executeBonus || 0) * 3
    + (sk.consumeRage ? 110 : 0)
    + (sk.alwaysCrit ? 42 : 0)
    + ((sk.ai?.priorityTag === 'execute') ? 95 : 0)
    + ((sk.ai?.useIfTargetHpBelow || 0) > 0 ? 55 : 0)
    + (/斩杀|处决|灭杀|湮灭|喉切/.test(text) ? 70 : 0)
    + (/终结|收割|杀戮射击|暗言术·灭|死亡标记|终极审判/.test(text) ? 50 : 0);
}
function executeSkillThreshold(sk, win) {
  if (sk?.executeThreshold) return sk.executeThreshold;
  if (sk?.ai?.useIfTargetHpBelow) return sk.ai.useIfTargetHpBelow;
  if (sk?.executeBonus) return 0.35;
  return win?.threshold || 0.35;
}
function executeRecommendedSkillKey(now) {
  const win = executeWindowState();
  if (!win) return '';
  const c = getCls();
  let bestKey = '', bestScore = -Infinity;
  for (const key of (state.selectedSkills || [])) {
    const sk = c?.skills?.[key];
    if (!executeSkillIsFinisher(key, sk)) continue;
    if (win.pct > executeSkillThreshold(sk, win)) continue;
    const cdMs = Math.max(0, (state.skillCooldowns?.[key] || 0) - now);
    const cost = skillUiCost(key, sk, c);
    if (cdMs > 0 || (state.resource || 0) < cost) continue;
    const score = executeSkillScore(key, sk);
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  return bestKey;
}
function executeSkillPrompt(skillKey, sk, now, cdMs) {
  if (!executeSkillIsFinisher(skillKey, sk)) return null;
  const win = executeWindowState();
  if (!win) return null;
  const threshold = executeSkillThreshold(sk, win);
  if (win.pct > threshold) return null;
  const cost = skillUiCost(skillKey, sk);
  const ready = (cdMs || 0) <= 0 && (state.resource || 0) >= cost;
  const recommended = ready && executeRecommendedSkillKey(now) === skillKey;
  const target = win.mon.bossName || win.mon.name || '目标';
  const hpText = Math.max(1, Math.round(win.pct * 100));
  const label = ready ? '斩杀' : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
  const cls = ready ? 'execute-hot' : 'execute-wait';
  const tip = ready
    ? `${target} 生命约 ${hpText}%,${recommended ? '推荐用这个收尾技能。' : '可以交斩杀/终结技能。'}`
    : `${target} 已进入斩杀窗口,但该技能${cdMs > 0 ? '还在冷却' : '资源不足'}。`;
  return { label, cls, tip, final:win.pct <= 0.18, recommended, timerPct:win.urgency };
}

function survivalWindowState() {
  const h = state?.hero;
  if (!h || !(h.hpMax > 0)) return null;
  const pct = Math.max(0, Math.min(1, (state.hp || 0) / h.hpMax));
  if (pct > 0.35) return null;
  const shield = Math.max(0, state?.talentState?.shield || 0);
  return {
    pct,
    shield,
    critical:pct <= 0.12,
    final:pct <= 0.20,
    severity:Math.max(0, Math.min(100, (0.35 - pct) / 0.35 * 100))
  };
}
function survivalSkillScore(skillKey, sk, win) {
  const kind = bossCastResponseKind(skillKey, sk);
  if (!kind) return -Infinity;
  const text = `${skillKey || ''} ${sk?.name || ''} ${sk?.desc || ''} ${sk?.buff || ''}`;
  const healPower = (sk?.healPct || 0) * 130 + (sk?.heal || 0) * 0.03;
  const shieldPower = (sk?.shieldPct || 0) * 115 + (/护盾|屏障|壁垒|守护|圣盾/.test(text) ? 32 : 0);
  const defensivePower = (/减伤|防御|格挡|闪避|盾墙|树皮|冰箱|庇护/.test(text) ? 44 : 0) + Math.max(0, 24 - (sk?.cd || 0)) * 1.5;
  const lowHpBias = win?.critical ? 95 : (win?.final ? 55 : 20);
  return (kind === 'heal' ? 160 : 120)
    + (kind === 'heal' ? healPower + lowHpBias : shieldPower + defensivePower + lowHpBias * 0.72)
    + (/圣疗|宁静|生命|愈合|治疗/.test(text) ? 30 : 0)
    + (/盾|壁垒|守护|圣盾/.test(text) ? 24 : 0);
}
function survivalRecommendedSkillKey(now) {
  const win = survivalWindowState();
  if (!win) return '';
  const c = getCls();
  let bestKey = '', bestScore = -Infinity;
  for (const key of (state.selectedSkills || [])) {
    const sk = c?.skills?.[key];
    if (!sk || !bossCastResponseKind(key, sk)) continue;
    const cdMs = Math.max(0, (state.skillCooldowns?.[key] || 0) - now);
    const cost = skillUiCost(key, sk, c);
    if (cdMs > 0 || (state.resource || 0) < cost) continue;
    const score = survivalSkillScore(key, sk, win);
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  return bestKey;
}
function survivalSkillPrompt(skillKey, sk, now, cdMs) {
  const win = survivalWindowState();
  if (!win || !sk) return null;
  const kind = bossCastResponseKind(skillKey, sk);
  if (!kind) return null;
  const cost = skillUiCost(skillKey, sk);
  const ready = (cdMs || 0) <= 0 && (state.resource || 0) >= cost;
  const recommended = ready && survivalRecommendedSkillKey(now) === skillKey;
  const hpText = Math.max(1, Math.round(win.pct * 100));
  const label = ready
    ? (win.critical ? '急救' : (kind === 'heal' ? '治疗' : '保命'))
    : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
  const cls = ready ? (kind === 'heal' ? 'heal-hot' : 'defensive-hot') : (kind === 'heal' ? 'heal-wait' : 'defensive-wait');
  const action = ready
    ? (kind === 'heal'
      ? `${recommended ? '推荐现在点击。' : '现在可以点击。'}恢复生命,避免被下一次伤害带走。`
      : `${recommended ? '推荐现在点击。' : '现在可以点击。'}开启减伤或护盾,稳住血线。`)
    : (cdMs > 0 ? `暂时不能用:还差 ${Math.ceil(cdMs / 1000)}秒。` : '暂时不能用:资源不足。');
  return {
    label,
    cls,
    tip:`生命约 ${hpText}%。${action}`,
    final:win.final,
    urgent:win.critical,
    recommended,
    timerPct:win.severity
  };
}
function skillPromptReasonMeta(prompt, source) {
  if (!prompt) return null;
  const ready = !/秒|缺资源/.test(String(prompt.label || ''));
  const waitText = String(prompt.label || '').includes('缺资源') ? '缺资源' : '等冷却';
  const base = source === 'boss'
    ? (prompt.cls === 'interrupt-hot' || prompt.cls === 'interrupt-soft' || String(prompt.label || '').includes('断')
      ? { kind:'interrupt', text:ready ? '断读条' : waitText }
      : { kind:'defense', text:ready ? '抗读条' : waitText })
    : source === 'vuln'
      ? { kind:'burst', text:ready ? '打破绽' : waitText }
      : source === 'execute'
        ? { kind:'execute', text:ready ? '收尾' : waitText }
        : source === 'survival'
          ? { kind:String(prompt.cls || '').includes('heal') ? 'heal' : 'defense', text:ready ? (prompt.urgent ? '救命' : '稳血') : waitText }
          : source === 'advice'
            ? { kind:String(prompt.cls || '').includes('heal') ? 'heal' : 'defense', text:ready ? '建议用' : waitText }
            : null;
  if (!base) return null;
  return {
    kind:base.kind,
    text:base.text,
    hot:!!prompt.recommended || !!prompt.final || !!prompt.urgent,
    title:prompt.tip || base.text
  };
}
function skillPromptReasonForPrompts(bossPrompt, vulnPrompt, executePrompt, survivalPrompt, advicePrompt) {
  return skillPromptReasonMeta(bossPrompt, 'boss')
    || skillPromptReasonMeta(vulnPrompt, 'vuln')
    || skillPromptReasonMeta(executePrompt, 'execute')
    || skillPromptReasonMeta(survivalPrompt, 'survival')
    || skillPromptReasonMeta(advicePrompt, 'advice');
}

function combatNextActionEntry(key, now) {
  const c = (typeof getCls === 'function') ? getCls() : null;
  const sk = c?.skills?.[key];
  if (!key || !sk) return null;
  const cdMs = Math.max(0, (state.skillCooldowns?.[key] || 0) - now);
  const cost = skillUiCost(key, sk, c);
  return {
    key,
    sk,
    cdMs,
    cost,
    ready:cdMs <= 0 && (state.resource || 0) >= cost
  };
}
function combatNextActionMeta(now) {
  const ui = (typeof bossCastUiState === 'function') ? bossCastUiState(now) : null;
  if (ui) {
    const castName = `${ui.cast?.icon || ''}${ui.cast?.name || '首领读条'}`;
    const remain = `${Math.max(0.1, ui.remainMs / 1000).toFixed(1)}秒`;
    const interruptEntry = combatNextActionEntry(ui.ready?.key, now);
    const responseEntry = combatNextActionEntry(ui.responseReady?.key, now);
    if (interruptEntry?.ready) {
      return {
        tone:ui.urgent ? 'danger' : 'warn',
        label:ui.urgent ? '必须打断' : '可打断',
        detail:`${castName} · 剩 ${remain}`,
        action:`按 ${interruptEntry.sk.name}`,
        title:`${castName} 正在读条,建议立刻使用 ${interruptEntry.sk.name}。`,
        key:interruptEntry.key,
        ready:true,
        final:ui.finalWindow
      };
    }
    if (responseEntry?.ready) {
      const kind = bossCastResponseKind(responseEntry.key, responseEntry.sk);
      return {
        tone:kind === 'heal' ? 'heal' : (ui.urgent ? 'danger' : 'defense'),
        label:ui.canInterrupt ? '打断未好' : '不可打断',
        detail:`${castName} · 剩 ${remain}`,
        action:`开 ${responseEntry.sk.name}`,
        title:`${castName} 暂时不能用打断处理,建议使用 ${responseEntry.sk.name} 覆盖伤害。`,
        key:responseEntry.key,
        ready:true,
        final:ui.finalWindow
      };
    }
    const waitText = ui.canInterrupt && Number.isFinite(ui.soonestLeft) && ui.soonestLeft > 0
      ? `打断 ${Math.ceil(ui.soonestLeft / 1000)}秒`
      : (ui.responseCount ? '留保命' : '看血线');
    return {
      tone:ui.urgent ? 'danger' : (ui.canInterrupt ? 'warn' : 'defense'),
      label:ui.canInterrupt ? (ui.urgent ? '等打断' : '盯读条') : '硬吃',
      detail:`${castName} · 剩 ${remain}`,
      action:waitText,
      title:ui.action || '观察首领读条,准备打断、治疗或减伤。',
      final:ui.finalWindow
    };
  }
  const vuln = (typeof vulnerabilityWindowState === 'function') ? vulnerabilityWindowState(now) : null;
  if (vuln) {
    const entry = combatNextActionEntry(vulnerabilityRecommendedBurstKey(now), now);
    const target = vuln.mon?.bossName || vuln.mon?.name || '目标';
    return {
      tone:'burst',
      label:'破绽窗口',
      detail:`${target} · ${Math.max(0.1, vuln.left / 1000).toFixed(1)}秒`,
      action:entry?.ready ? `按 ${entry.sk.name}` : '补高伤技',
      title:entry?.ready ? `${target} 正在硬直且易伤,建议使用 ${entry.sk.name}。` : `${target} 处于破绽窗口,优先释放高伤害技能。`,
      key:entry?.ready ? entry.key : '',
      ready:!!entry?.ready,
      final:vuln.left <= 900
    };
  }
  const exec = (typeof executeWindowState === 'function') ? executeWindowState() : null;
  if (exec) {
    const entry = combatNextActionEntry(executeRecommendedSkillKey(now), now);
    const target = exec.mon?.bossName || exec.mon?.name || '目标';
    return {
      tone:'execute',
      label:'斩杀窗口',
      detail:`${target} · ${Math.max(1, Math.round(exec.pct * 100))}%`,
      action:entry?.ready ? `按 ${entry.sk.name}` : '打终结',
      title:entry?.ready ? `${target} 进入斩杀线,建议使用 ${entry.sk.name}。` : `${target} 进入斩杀线,优先使用终结技能。`,
      key:entry?.ready ? entry.key : '',
      ready:!!entry?.ready,
      final:exec.pct <= 0.18
    };
  }
  const survival = (typeof survivalWindowState === 'function') ? survivalWindowState() : null;
  if (survival) {
    const entry = combatNextActionEntry(survivalRecommendedSkillKey(now), now);
    const kind = entry ? bossCastResponseKind(entry.key, entry.sk) : '';
    return {
      tone:kind === 'heal' ? 'heal' : (survival.critical ? 'danger' : 'defense'),
      label:survival.critical ? '急救' : '稳血线',
      detail:`生命 ${Math.max(1, Math.round(survival.pct * 100))}%`,
      action:entry?.ready ? `按 ${entry.sk.name}` : '开保命',
      title:entry?.ready ? `当前生命偏低,建议使用 ${entry.sk.name}。` : '当前生命偏低,优先治疗、护盾或减伤。',
      key:entry?.ready ? entry.key : '',
      ready:!!entry?.ready,
      final:survival.final
    };
  }
  const rec = (typeof combatAdviceRecommendedEntry === 'function') ? combatAdviceRecommendedEntry(now) : null;
  if (rec) {
    return {
      tone:rec.kind === 'heal' ? 'heal' : 'defense',
      label:rec.kind === 'heal' ? '建议治疗' : '建议减伤',
      detail:rec.reason || '压力抬升',
      action:rec.ready ? `按 ${rec.sk.name}` : (Number.isFinite(rec.left) && rec.left > 0 ? `等 ${Math.ceil(rec.left / 1000)}秒` : '缺资源'),
      title:rec.ready ? `建议现在使用 ${rec.sk.name}: ${rec.reason || '处理当前压力'}。` : `${rec.sk?.name || '建议技能'} 暂时不能使用,先留资源并观察血线。`,
      key:rec.ready ? rec.key : '',
      ready:!!rec.ready
    };
  }
  return null;
}
function updateCombatNextAction(now) {
  const el = $('combat-next-action');
  if (!el) return;
  const meta = combatNextActionMeta(now || Date.now());
  if (!meta) {
    if (_combatNextActionSig !== '') {
      _combatNextActionSig = '';
      el.style.display = 'none';
      el.replaceChildren();
      el.removeAttribute('title');
    }
    return;
  }
  const sig = `${meta.tone}:${meta.label}:${meta.detail}:${meta.action}:${meta.key || ''}:${meta.ready ? 1 : 0}:${meta.final ? 1 : 0}`;
  if (sig === _combatNextActionSig && el.style.display !== 'none') return;
  _combatNextActionSig = sig;
  el.className = `combat-next-action ${meta.tone || 'safe'}${meta.final ? ' final' : ''}`;
  el.title = meta.title || `${meta.label}: ${meta.action}`;
  const actionHtml = meta.ready && meta.key
    ? `<button type="button" data-action="pressurecast" data-skill="${escapeDmgMeterText(meta.key)}" title="${escapeDmgMeterText((meta.title || meta.action) + ' 点击立即施放。')}">${escapeDmgMeterText(meta.action)}</button>`
    : `<i>${escapeDmgMeterText(meta.action || '')}</i>`;
  el.innerHTML = `<b>${escapeDmgMeterText(meta.label || '下一步')}</b><span>${escapeDmgMeterText(meta.detail || '')}</span>${actionHtml}`;
  el.style.display = 'flex';
}

function updateBossIntentLine(now) {
  const el = $('boss-intent-line');
  if (!el) return;
  const ui = bossCastUiState(now);
  if (!ui) {
    el.style.display = 'none';
    el.textContent = '';
    el.removeAttribute('title');
    return;
  }
  const readyToStop = !!ui.ready;
  el.classList.toggle('urgent', ui.canInterrupt && ui.urgent && readyToStop);
  el.classList.toggle('wait', ui.canInterrupt && ui.urgent && !readyToStop);
  el.classList.toggle('soft', ui.canInterrupt && !ui.urgent);
  el.classList.toggle('none', !ui.canInterrupt);
  el.style.display = '';
  const cast = ui.cast;
  const remain = (ui.remainMs / 1000).toFixed(1);
  const castName = `${cast.icon || '💀'} ${cast.name || '施法'}`;
  const html = `<span class="intent-token cast">${castName}</span><span class="intent-token threat">${ui.threatMeta.label}</span><span class="intent-token rule">${ui.interruptText}</span><span class="intent-token time">${remain}s</span><span class="intent-action">${ui.action}</span>`;
  el.title = `${cast.name || '施法'}: ${ui.action}`;
  if (el.innerHTML !== html) el.innerHTML = html;
}

function renderTalents() {
  const c = getCls(); if (!c) return;
  if (typeof renderLoadouts === 'function') renderLoadouts();
  $('talent-points').textContent = state.talentPoints;
  const rb = $('btn-reset-talents'); if (rb) rb.textContent = state.freeRespecUsed ? '洗点 50💎' : '洗点 (首次免费)';
  const tl = $('talent-list');
  tl.innerHTML = '';

  // 专精选择横幅
  const specBar = document.createElement('div');
  specBar.style.cssText = 'display:flex;gap:4px;margin-bottom:8px';
  for (const tree of c.trees) {
    const isSpec = state.specialization === tree.key;
    const btn = document.createElement('button');
    btn.className = isSpec ? 'epic' : '';
    btn.style.cssText = `flex:1;padding:8px 4px;font-size:13px;${isSpec?'font-weight:bold':''}`;
    btn.innerHTML = `${specIcon(state.cls, tree.key, 18, tree.icon)} ${tree.name}`;
    btn.addEventListener('click', () => {
      if (state.specialization === tree.key) return; // 不能取消,只能切换
      state.specialization = tree.key;
      if (typeof syncAllowedSkillUnlocks === 'function') syncAllowedSkillUnlocks({ logNew:true });
      if (typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
      recomputeStats();
      markDirty('talents', 'skills', 'stage', 'hero');
    });
    specBar.appendChild(btn);
  }
  tl.appendChild(specBar);

  if (state.specialization) {
    const specTree = c.trees.find(t=>t.key===state.specialization);
    tl.appendChild(Object.assign(document.createElement('div'), {
      className: 'muted',
      style: 'text-align:center;margin-bottom:8px;font-size:11px',
      innerHTML: `🎯 精通(${state.hero.mastery||0}): ${(typeof masteryDescText==='function')?masteryDescText():(specTree?.masteryDesc||'')}`
    }));
  }

  // 渲染三棵树
  for (const tree of c.trees) {
    const isActive = tree.key === state.specialization;
    if (state.specialization && !isActive) continue;   // 已选专精:仅显示该专精的天赋树
    const sumInTree = Object.values(state.talents[tree.key] || {}).reduce((a,b)=>a+b, 0);
    const treeDiv = document.createElement('div');
    treeDiv.className = 'wow-tree' + (isActive ? ' active' : ' locked');

    // 树头
    const head = document.createElement('div');
    head.className = 'wow-tree-head';
    head.innerHTML = `<b>${specIcon(state.cls, tree.key, 18, tree.icon)} ${tree.name}</b><span class="pill">${sumInTree}</span>`;
    treeDiv.appendChild(head);

    if (!isActive && !state.specialization) {
      // 未选专精: 提示
      const hint = document.createElement('div');
      hint.className = 'muted';
      hint.style.cssText = 'text-align:center;padding:8px;font-size:11px';
      hint.textContent = '请先选择专精';
      treeDiv.appendChild(hint);
    } else if (!isActive) {
      // 其他专精: 灰色显示
      const locked = document.createElement('div');
      locked.className = 'muted';
      locked.style.cssText = 'text-align:center;padding:6px;font-size:11px';
      locked.textContent = '已选择其他专精';
      treeDiv.appendChild(locked);
    }

    // 按行分组渲染天赋
    const talentsByRow = {};
    for (let i = 0; i < tree.talents.length; i++) {
      const t = tree.talents[i];
      const row = getTalentRow(t, i);
      if (!talentsByRow[row]) talentsByRow[row] = [];
      talentsByRow[row].push({...t, idx: i});
    }

    const maxRow = Math.max(...Object.keys(talentsByRow).map(Number));
    for (let row = 0; row <= maxRow; row++) {
      const rowTalents = talentsByRow[row] || [];
      if (rowTalents.length === 0) continue;   // 跳过无天赋的空行(某些树有 req 断档,否则只渲染"需X点"标签=空内容)
      const rowDiv = document.createElement('div');
      rowDiv.className = 'wow-row';
      rowDiv.dataset.row = row;

      // 行标签
      const rowLabel = document.createElement('div');
      rowLabel.className = 'wow-row-label';
      rowLabel.textContent = `需${TALENT_ROW_REQ[row] || 0}点`;
      rowDiv.appendChild(rowLabel);

      const nodes = document.createElement('div');
      nodes.className = 'wow-nodes';

      for (const t of rowTalents) {
        const cur = isActive ? ((state.talents[tree.key]||{})[t.key] || 0) : 0;
        const maxed = cur >= t.max;
        const reqMet = isActive && (!t.req || sumInTree >= t.req);
        const canBuy = isActive && !maxed && reqMet && state.talentPoints > 0;
        const reqBadge = (!reqMet && isActive && t.req) ? `<span class="ranks">需${t.req}点</span>` : '';
        const node = document.createElement('div');
        node.className = 'wow-node' +
          (maxed ? ' maxed' : '') +
          (canBuy ? ' can-buy' : '') +
          (!isActive ? ' inactive' : '') +
          (!reqMet && isActive ? ' locked' : '');

        node.innerHTML = `
          <div class="wow-node-icon">${t.name[0]}</div>
          <div class="wow-node-info">
            <div class="wow-node-name">${t.name} <span class="ranks">${cur}/${t.max}</span>${reqBadge}</div>
            <div class="wow-node-desc">${t.desc}</div>
          </div>`;

        if (canBuy) {
          node.style.cursor = 'pointer';
          node.addEventListener('click', () => buyTalent(tree.key, t.key));
        }
        nodes.appendChild(node);
      }
      rowDiv.appendChild(nodes);
      treeDiv.appendChild(rowDiv);
    }
    tl.appendChild(treeDiv);
  }
}

function renderSkillBar() {
  const bar = $('skill-bar');
  if (!bar) return;
  const c = getCls(); if (!c) return;
  if (typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
  const now = Date.now();

  if (state.selectedSkills.length === 0) {
    bar.innerHTML = '<div class="muted" style="font-size:11px;text-align:center;padding:4px">未设置手动技能栏(自动施法仍会使用全部已解锁技能)</div>';
    return;
  }

  bar.innerHTML = state.selectedSkills.map(key => {
    const sk = c.skills[key];
    if (!sk) return '';
    const cdEnd = state.skillCooldowns[key] || 0;
    const cdMs = Math.max(0, cdEnd - now);
    const onCd = cdMs > 0;
    const useCost = skillUiCost(key, sk, c);
    const hasMp = (state.resource || 0) >= useCost;
    const cdTotalMs = Math.max(1, Math.round((getSkillCd(sk) * 1000) / ((typeof castSpeedMul === 'function') ? castSpeedMul() : 1)));
    const cdAngle = onCd ? Math.round((1 - Math.min(1, cdMs / cdTotalMs)) * 360) : 360;
    const useStateClass = onCd ? '' : (hasMp ? 'action-ready' : 'resource-starved');
    const bossPrompt = bossCastSkillPrompt(key, sk, now, cdMs);
    const vulnPrompt = bossPrompt ? null : vulnerabilitySkillPrompt(key, sk, now, cdMs);
    const executePrompt = (bossPrompt || vulnPrompt) ? null : executeSkillPrompt(key, sk, now, cdMs);
    const survivalPrompt = (bossPrompt || vulnPrompt || executePrompt) ? null : survivalSkillPrompt(key, sk, now, cdMs);
    const advicePrompt = (bossPrompt || vulnPrompt || executePrompt || survivalPrompt) ? null : combatAdviceSkillPrompt(key, sk, now, cdMs);
    const actionPrompt = bossPrompt || vulnPrompt || executePrompt || survivalPrompt || advicePrompt;
    const promptReason = skillPromptReasonForPrompts(bossPrompt, vulnPrompt, executePrompt, survivalPrompt, advicePrompt);
    const proc = (typeof currentSpecProcSystem === 'function') ? currentSpecProcSystem() : null;
    const activeProc = proc && state.skillRuntime && state.skillRuntime.specProc && state.skillRuntime.specProc.key === proc.key && (!state.skillRuntime.specProc.expire || state.skillRuntime.specProc.expire > now);
    const procText = `${key} ${sk.name || ''} ${sk.desc || ''} ${sk.type || ''}`;
    if (proc && proc.spender && (proc.spender.global || proc.spender.sticky)) proc.spender.lastIndex = 0;
    const procMatch = !!(activeProc && proc && proc.spender && proc.spender.test(procText));
    const core = (typeof currentSpecCoreSystem === 'function') ? currentSpecCoreSystem() : null;
    const coreAura = state.skillRuntime && state.skillRuntime.auras && state.skillRuntime.auras.spec_core;
    const coreReady = !!(core && coreAura && coreAura.stacks >= (core.threshold || core.max || 6));
    if (core && core.spender && (core.spender.global || core.spender.sticky)) core.spender.lastIndex = 0;
    const coreMatch = !!(coreReady && core && core.spender && core.spender.test(procText));
    const baseDesc = sk._baseDesc || sk.desc || '';
    const detailDesc = sk._detailDesc ? `\n联动: ${sk._detailDesc}` : '';
    const procDesc = procMatch ? `\n临场强化: ${proc.name} · ${proc.desc}` : '';
    const coreDesc = coreMatch ? `\n专精核心: ${core.name} 已满层,释放该技能会收束: ${core.desc}` : '';
    const engineText = (typeof specEngineDescText === 'function') ? specEngineDescText() : '';
    const engineDesc = engineText ? `\n专精引擎强化: ${engineText}` : '';
    const elementTip = (typeof skillElementReactionTip === 'function') ? skillElementReactionTip(key, sk) : '';
    const elementDesc = elementTip ? `\n状态反应: ${elementTip}` : '';
    const echoTip = (typeof skillEchoTip === 'function') ? skillEchoTip(key, sk) : '';
    const echoDesc = echoTip ? `\n技能余波: ${echoTip}` : '';
    const markTip = (typeof skillMarkTip === 'function') ? skillMarkTip(key, sk) : '';
    const markDesc = markTip ? `\n技能判词: ${markTip}` : '';
    const weaveTip = (typeof skillWeaveTip === 'function') ? skillWeaveTip(key, sk) : '';
    const weaveDesc = weaveTip ? `\n技能织法: ${weaveTip}` : '';
    const rhythmTip = (typeof skillRhythmTip === 'function') ? skillRhythmTip(key, sk) : '';
    const rhythmDesc = rhythmTip ? `\n战斗律动: ${rhythmTip}` : '';
    const controlTip = (typeof skillControlTip === 'function') ? skillControlTip(key, sk) : '';
    const controlDesc = controlTip ? `\n控场清算: ${controlTip}` : '';
    const weaknessTip = (typeof skillWeaknessTip === 'function') ? skillWeaknessTip(key, sk) : '';
    const weaknessDesc = weaknessTip ? `\n弱点洞察: ${weaknessTip}` : '';
    const prepTip = (typeof skillPrepTip === 'function') ? skillPrepTip(key, sk) : '';
    const prepDesc = prepTip ? `\n技能蓄势: ${prepTip}` : '';
    const overloadTip = (typeof skillOverloadTip === 'function') ? skillOverloadTip(key, sk) : '';
    const overloadDesc = overloadTip ? `\n技能过载: ${overloadTip}` : '';
    const resourceTip = (typeof skillResourceTip === 'function') ? skillResourceTip(key, sk) : '';
    const resourceDesc = resourceTip ? `\n资源回路: ${resourceTip}` : '';
    const harvestTip = (typeof skillHarvestTip === 'function') ? skillHarvestTip(key, sk) : '';
    const harvestDesc = harvestTip ? `\n斩获连锁: ${harvestTip}` : '';
    const pactTip = (typeof skillPactTip === 'function') ? skillPactTip(key, sk) : '';
    const pactDesc = pactTip ? `\n契约代价: ${pactTip}` : '';
    const fieldTip = (typeof skillFieldTip === 'function') ? skillFieldTip(key, sk) : '';
    const fieldDesc = fieldTip ? `\n战场领域: ${fieldTip}` : '';
    const chargeTip = (typeof skillChargeTip === 'function') ? skillChargeTip(key, sk) : '';
    const chargeDesc = chargeTip ? `\n技能充能: ${chargeTip}` : '';
    const runeTip = (typeof skillRuneTip === 'function') ? skillRuneTip(key, sk) : '';
    const runeDesc = runeTip ? `\n符文铭刻: ${runeTip}` : '';
    const costText = useCost !== Math.max(0, sk.mp || 0) ? `${useCost}(基础${sk.mp || 0})` : `${sk.mp || 0}`;
    const baseTip = `${sk.name} · ${baseDesc}${detailDesc}${procDesc}${coreDesc}${engineDesc}${elementDesc}${echoDesc}${markDesc}${weaveDesc}${rhythmDesc}${controlDesc}${weaknessDesc}${prepDesc}${overloadDesc}${resourceDesc}${harvestDesc}${pactDesc}${fieldDesc}${chargeDesc}${runeDesc}\n${c.resource} ${costText} · 冷却 ${getSkillCd(sk)}秒`;
    const tip = `${baseTip}${bossPrompt ? `\nBoss读条: ${bossPrompt.tip}` : ''}${vulnPrompt ? `\n破绽窗口: ${vulnPrompt.tip}` : ''}${executePrompt ? `\n斩杀窗口: ${executePrompt.tip}` : ''}${survivalPrompt ? `\n保命窗口: ${survivalPrompt.tip}` : ''}${advicePrompt ? `\n战斗建议: ${advicePrompt.tip}` : ''}`.replace(/"/g, '&quot;');
    const baseTipAttr = baseTip.replace(/"/g, '&quot;');
    const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(sk.name, 18, sk.icon) : sk.icon;
    const roleTag = skillButtonRoleTag(key, sk);
    const bossPromptClass = bossPrompt ? `boss-cast-prompt ${bossPrompt.cls || ''} ${bossPrompt.final ? 'boss-cast-final' : ''}` : '';
    const recommendClass = bossPrompt?.recommended ? 'boss-cast-recommended' : '';
    const vulnPromptClass = vulnPrompt ? `vuln-window-prompt ${vulnPrompt.cls || ''} ${vulnPrompt.final ? 'vuln-window-final' : ''}` : '';
    const vulnRecommendClass = vulnPrompt?.recommended ? 'vuln-window-recommended' : '';
    const executePromptClass = executePrompt ? `execute-window-prompt ${executePrompt.cls || ''} ${executePrompt.final ? 'execute-window-final' : ''}` : '';
    const executeRecommendClass = executePrompt?.recommended ? 'execute-window-recommended' : '';
    const survivalPromptClass = survivalPrompt ? `survival-window-prompt ${survivalPrompt.cls || ''} ${survivalPrompt.final ? 'survival-window-final' : ''}` : '';
    const survivalRecommendClass = survivalPrompt?.recommended ? 'survival-window-recommended' : '';
    const advicePromptClass = advicePrompt ? `advice-window-prompt ${advicePrompt.cls || ''}` : '';
    const adviceRecommendClass = advicePrompt?.recommended ? 'advice-window-recommended' : '';
    const skillWindowPrompt = vulnPrompt || executePrompt || survivalPrompt || advicePrompt;
    return `<button class="skill-btn skill-role-${roleTag.cls} ${onCd?'on-cd':''} ${useStateClass} ${bossPromptClass} ${recommendClass} ${vulnPromptClass} ${vulnRecommendClass} ${executePromptClass} ${executeRecommendClass} ${survivalPromptClass} ${survivalRecommendClass} ${advicePromptClass} ${adviceRecommendClass}" data-skill="${key}" data-cd-active="${onCd?'1':'0'}" data-resource-ready="${hasMp?'1':'0'}" data-cd-total="${cdTotalMs}" draggable="true" title="${tip}" data-base-title="${baseTipAttr}"
      style="--cd-angle:${cdAngle}deg;${bossPrompt ? `--boss-cast-pct:${Math.round(bossPrompt.timerPct || 0)}%;` : ''}${skillWindowPrompt ? `--skill-window-pct:${Math.round(skillWindowPrompt.timerPct || 0)}%;` : ''}${coreMatch&&!onCd?'border-color:#38bdf8;box-shadow:0 0 0 1px rgba(56,189,248,.50),0 0 14px rgba(56,189,248,.18)':(procMatch&&!onCd?'border-color:#facc15;box-shadow:0 0 0 1px rgba(250,204,21,.45)':(!onCd&&hasMp?'border-color:var(--accent)':''))}">
      <span class="sk-name">${skillIconHtml} ${sk.name}</span>
      <span class="sk-role ${roleTag.cls}" title="${roleTag.title}">${roleTag.label}</span>
      <span class="mp-cost">${coreMatch?'✹ ':(procMatch?'✦ ':'')}${useCost}${c.resKey==='rage'?'怒':c.resKey==='energy'?'能':'蓝'}</span>
      ${onCd?`<div class="cd-overlay" style="--cd-angle:${cdAngle}deg">${(cdMs/1000).toFixed(1)}秒</div>`:''}
      ${actionPrompt ? `<span class="sk-alert">${actionPrompt.label}</span>` : ''}
      ${promptReason ? `<span class="sk-reason reason-${promptReason.kind}${promptReason.hot ? ' hot' : ''}" title="${String(promptReason.title || promptReason.text).replace(/"/g, '&quot;')}">${promptReason.text}</span>` : ''}
      ${bossPrompt ? '<span class="boss-cast-timer"></span>' : ''}
      ${skillWindowPrompt ? '<span class="skill-window-timer"></span>' : ''}
    </button>`;
  }).join('');
}

function updateSkillBarCd() {
  const bar = $('skill-bar'); if (!bar) return;
  const now = Date.now();
  const c = getCls();
  bar.querySelectorAll('.skill-btn').forEach(btn => {
    const key = btn.dataset.skill;
    if (!key) return;
    const sk = c?.skills?.[key];
    const cdEnd = state.skillCooldowns[key] || 0;
    const cdMs = Math.max(0, cdEnd - now);
    const cdTotalMs = Math.max(1, Number(btn.dataset.cdTotal) || (sk ? Math.round((getSkillCd(sk) * 1000) / ((typeof castSpeedMul === 'function') ? castSpeedMul() : 1)) : 1000));
    const cdAngle = cdMs > 0 ? Math.round((1 - Math.min(1, cdMs / cdTotalMs)) * 360) : 360;
    btn.style.setProperty('--cd-angle', cdAngle + 'deg');
    const cdTxt = (cdMs / 1000).toFixed(1) + '秒';
    const overlay = btn.querySelector('.cd-overlay');
    const wasOnCd = btn.dataset.cdActive === '1' || btn.classList.contains('on-cd');
    const useCost = skillUiCost(key, sk, c);
    const hasResource = (state.resource || 0) >= useCost;
    const wasResourceReady = btn.dataset.resourceReady === '1';
    btn.dataset.resourceReady = hasResource ? '1' : '0';
    if (cdMs > 0) {
      btn.dataset.cdActive = '1';
      btn.classList.add('on-cd');
      btn.classList.remove('action-ready', 'resource-starved');
      if (overlay) {
        overlay.textContent = cdTxt;
        overlay.style.setProperty('--cd-angle', cdAngle + 'deg');
      }
      else { const d=document.createElement('div');d.className='cd-overlay';d.textContent=cdTxt;d.style.setProperty('--cd-angle', cdAngle + 'deg');btn.appendChild(d); }
    } else {
      btn.dataset.cdActive = '0';
      btn.classList.remove('on-cd');
      btn.classList.toggle('action-ready', hasResource);
      btn.classList.toggle('resource-starved', !hasResource);
      if (overlay) overlay.remove();
      if (wasOnCd) {
        btn.classList.remove('skill-ready-flash');
        void btn.offsetWidth;
        btn.classList.add('skill-ready-flash');
        setTimeout(() => btn.classList.remove('skill-ready-flash'), 820);
      }
      if (hasResource && !wasResourceReady && !wasOnCd) {
        btn.classList.remove('skill-resource-flash');
        void btn.offsetWidth;
        btn.classList.add('skill-resource-flash');
        setTimeout(() => btn.classList.remove('skill-resource-flash'), 760);
      }
    }
    const bossPrompt = sk ? bossCastSkillPrompt(key, sk, now, cdMs) : null;
    const vulnPrompt = (!bossPrompt && sk) ? vulnerabilitySkillPrompt(key, sk, now, cdMs) : null;
    const executePrompt = (!bossPrompt && !vulnPrompt && sk) ? executeSkillPrompt(key, sk, now, cdMs) : null;
    const survivalPrompt = (!bossPrompt && !vulnPrompt && !executePrompt && sk) ? survivalSkillPrompt(key, sk, now, cdMs) : null;
    const advicePrompt = (!bossPrompt && !vulnPrompt && !executePrompt && !survivalPrompt && sk) ? combatAdviceSkillPrompt(key, sk, now, cdMs) : null;
    const prompt = bossPrompt || vulnPrompt || executePrompt || survivalPrompt || advicePrompt;
    const promptReason = skillPromptReasonForPrompts(bossPrompt, vulnPrompt, executePrompt, survivalPrompt, advicePrompt);
    btn.classList.toggle('interrupt-hot', bossPrompt?.cls === 'interrupt-hot');
    btn.classList.toggle('interrupt-soft', bossPrompt?.cls === 'interrupt-soft');
    btn.classList.toggle('interrupt-wait', bossPrompt?.cls === 'interrupt-wait');
    btn.classList.toggle('defensive-hot', bossPrompt?.cls === 'defensive-hot' || survivalPrompt?.cls === 'defensive-hot' || advicePrompt?.cls === 'defensive-hot');
    btn.classList.toggle('heal-hot', bossPrompt?.cls === 'heal-hot' || survivalPrompt?.cls === 'heal-hot' || advicePrompt?.cls === 'heal-hot');
    btn.classList.toggle('heal-wait', survivalPrompt?.cls === 'heal-wait' || advicePrompt?.cls === 'heal-wait');
    btn.classList.toggle('defensive-wait', bossPrompt?.cls === 'defensive-wait' || survivalPrompt?.cls === 'defensive-wait' || advicePrompt?.cls === 'defensive-wait');
    btn.classList.toggle('boss-cast-prompt', !!bossPrompt);
    btn.classList.toggle('boss-cast-final', !!bossPrompt?.final);
    btn.classList.toggle('boss-cast-recommended', !!bossPrompt?.recommended);
    btn.classList.toggle('vuln-window-prompt', !!vulnPrompt);
    btn.classList.toggle('vuln-window-final', !!vulnPrompt?.final);
    btn.classList.toggle('vuln-window-recommended', !!vulnPrompt?.recommended);
    btn.classList.toggle('vuln-burst-hot', vulnPrompt?.cls === 'vuln-burst-hot');
    btn.classList.toggle('vuln-burst-wait', vulnPrompt?.cls === 'vuln-burst-wait');
    btn.classList.toggle('execute-window-prompt', !!executePrompt);
    btn.classList.toggle('execute-window-final', !!executePrompt?.final);
    btn.classList.toggle('execute-window-recommended', !!executePrompt?.recommended);
    btn.classList.toggle('execute-hot', executePrompt?.cls === 'execute-hot');
    btn.classList.toggle('execute-wait', executePrompt?.cls === 'execute-wait');
    btn.classList.toggle('survival-window-prompt', !!survivalPrompt);
    btn.classList.toggle('survival-window-final', !!survivalPrompt?.final);
    btn.classList.toggle('survival-window-recommended', !!survivalPrompt?.recommended);
    btn.classList.toggle('advice-window-prompt', !!advicePrompt);
    btn.classList.toggle('advice-window-recommended', !!advicePrompt?.recommended);
    btn.style.setProperty('--boss-cast-pct', bossPrompt ? `${Math.round(bossPrompt.timerPct || 0)}%` : '0%');
    btn.style.setProperty('--skill-window-pct', (vulnPrompt || executePrompt || survivalPrompt || advicePrompt) ? `${Math.round((vulnPrompt || executePrompt || survivalPrompt || advicePrompt).timerPct || 0)}%` : '0%');
    let badge = btn.querySelector('.sk-alert');
    if(prompt){
      if(!badge){
        badge = document.createElement('span');
        badge.className = 'sk-alert';
        btn.appendChild(badge);
      }
      if(badge.textContent !== prompt.label) badge.textContent = prompt.label;
    }else if(badge){
      badge.remove();
    }
    let reason = btn.querySelector('.sk-reason');
    if(promptReason){
      const cls = `sk-reason reason-${promptReason.kind}${promptReason.hot ? ' hot' : ''}`;
      if(!reason){
        reason = document.createElement('span');
        btn.appendChild(reason);
      }
      reason.className = cls;
      reason.textContent = promptReason.text;
      reason.title = promptReason.title || promptReason.text;
    }else if(reason){
      reason.remove();
    }
    let timer = btn.querySelector('.boss-cast-timer');
    if(bossPrompt){
      if(!timer){
        timer = document.createElement('span');
        timer.className = 'boss-cast-timer';
        btn.appendChild(timer);
      }
    }else if(timer){
      timer.remove();
    }
    let winTimer = btn.querySelector('.skill-window-timer');
    if(vulnPrompt || executePrompt || survivalPrompt || advicePrompt){
      if(!winTimer){
        winTimer = document.createElement('span');
        winTimer.className = 'skill-window-timer';
        btn.appendChild(winTimer);
      }
    }else if(winTimer){
      winTimer.remove();
    }
    const baseTitle = btn.dataset.baseTitle || btn.title || '';
    const nextTitle = bossPrompt
      ? `${baseTitle}\nBoss读条: ${bossPrompt.tip}`
      : (vulnPrompt ? `${baseTitle}\n破绽窗口: ${vulnPrompt.tip}` : (executePrompt ? `${baseTitle}\n斩杀窗口: ${executePrompt.tip}` : (survivalPrompt ? `${baseTitle}\n保命窗口: ${survivalPrompt.tip}` : (advicePrompt ? `${baseTitle}\n战斗建议: ${advicePrompt.tip}` : baseTitle))));
    if(btn.title !== nextTitle) btn.title = nextTitle;
  });
}
