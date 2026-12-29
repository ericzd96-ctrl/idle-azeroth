/* combat/spec_mechanics.js — 专精核心、姿态、技能链与职业机制 */
function currentSpecSkillChainForCombat(){
  if(typeof currentSpecSkillChain === 'function') return currentSpecSkillChain();
  if(typeof globalThis?.currentSpecSkillChain === 'function') return globalThis.currentSpecSkillChain();
  return null;
}
function currentSpecReactionForCombat(){
  if(typeof currentSpecReactionSystem === 'function') return currentSpecReactionSystem();
  if(typeof globalThis?.currentSpecReactionSystem === 'function') return globalThis.currentSpecReactionSystem();
  return null;
}
function currentSpecProcForCombat(){
  if(typeof currentSpecProcSystem === 'function') return currentSpecProcSystem();
  if(typeof globalThis?.currentSpecProcSystem === 'function') return globalThis.currentSpecProcSystem();
  return null;
}
function currentSpecCoreForCombat(){
  if(typeof currentSpecCoreSystem === 'function') return currentSpecCoreSystem();
  if(typeof globalThis?.currentSpecCoreSystem === 'function') return globalThis.currentSpecCoreSystem();
  return null;
}
function currentSpecStanceForCombat(){
  if(typeof currentSpecStanceSystem === 'function') return currentSpecStanceSystem();
  if(typeof globalThis?.currentSpecStanceSystem === 'function') return globalThis.currentSpecStanceSystem();
  return null;
}
function ensureSpecSkillChainRuntime(chain, now){
  const rt = ensureSkillRuntime();
  if(!rt.specChain) rt.specChain = {};
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  if(rt.specChain.cls !== cls || rt.specChain.spec !== spec || rt.specChain.name !== chain?.name || (rt.specChain.expire && rt.specChain.expire <= now)){
    rt.specChain = { cls, spec, name:chain?.name || '', index:0, history:[], expire:0, lastSkill:'', lastMarker:'' };
  }
  return rt.specChain;
}
function procRegexMatches(re, text){
  if(!re) return false;
  if(re.global || re.sticky) re.lastIndex = 0;
  return re.test(text || '');
}
function stanceRegexMatches(re, text){
  if(!re) return false;
  if(re.global || re.sticky) re.lastIndex = 0;
  return re.test(text || '');
}
function coreRegexMatches(re, text){
  if(!re) return false;
  if(re.global || re.sticky) re.lastIndex = 0;
  return re.test(text || '');
}
function ensureSpecCoreRuntime(sys, now){
  const rt = ensureSkillRuntime();
  if(!rt.specCore) rt.specCore = {};
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  const ts = now || Date.now();
  if(!sys || rt.specCore.cls !== cls || rt.specCore.spec !== spec || rt.specCore.systemKey !== sys.key || (rt.specCore.expire && rt.specCore.expire <= ts)){
    rt.specCore = { cls, spec, systemKey:sys?.key || '', stacks:0, max:sys?.max || 6, expire:0, lastMarker:'' };
    if(!sys) consumeSkillAura('spec_core', { all:true });
  }
  return rt.specCore;
}
function syncSpecCoreAura(sys, core, now){
  const rt = ensureSkillRuntime();
  if(!sys || !core || !(core.stacks > 0)){
    delete rt.auras.spec_core;
    return;
  }
  const max = sys.max || core.max || 6;
  rt.auras.spec_core = {
    key:'spec_core',
    icon:sys.icon || '✦',
    name:sys.name || '专精核心',
    desc:(sys.desc || '当前专精独有核心资源') + ` 当前 ${core.stacks || 0}/${max}。满层收束: ${sys.payoff?.hint || '触发专属爆发效果'}`,
    stacks:Math.max(0, Math.min(max, core.stacks || 0)),
    max,
    duration:sys.durationMs || 18000,
    expire:core.expire || ((now || Date.now()) + (sys.durationMs || 18000)),
  };
}
function currentSpecCoreState(now){
  const sys = currentSpecCoreForCombat();
  if(!sys) return null;
  const core = ensureSpecCoreRuntime(sys, now);
  if(core.expire && core.expire <= (now || Date.now())){
    core.stacks = 0;
    core.expire = 0;
    syncSpecCoreAura(sys, core, now);
  }
  return { sys, core };
}
function addSpecCoreStacks(sys, amount, reason, now){
  if(!sys || !(amount > 0)) return 0;
  const core = ensureSpecCoreRuntime(sys, now);
  const max = sys.max || core.max || 6;
  const before = core.stacks || 0;
  core.stacks = Math.max(0, Math.min(max, before + amount));
  core.max = max;
  core.expire = (now || Date.now()) + (sys.durationMs || 18000);
  syncSpecCoreAura(sys, core, now);
  if(core.stacks !== before && classRuntimeReady(`spec-core-float:${sys.key}`, 700, now || Date.now())){
    showFloat($('hero-emoji'), `${sys.icon || '✦'}${core.stacks}/${max}`, '#fde68a', { variant:'buff', scale:1.01 });
  }
  markDirty('skills','hero');
  return core.stacks;
}
function resetSpecCore(sys, now){
  const core = ensureSpecCoreRuntime(sys, now);
  core.stacks = 0;
  core.expire = 0;
  syncSpecCoreAura(sys, core, now);
}
function calcSpecCoreRuntimeBonus(skillKey, sk, mon, now, dotCount){
  const stateCore = currentSpecCoreState(now);
  if(!stateCore || !sk || sk.type !== 'dmg') return { mult:1, forceCrit:false };
  const { sys, core } = stateCore;
  const stacks = core.stacks || 0;
  if(stacks <= 0) return { mult:1, forceCrit:false };
  const text = skillTextForReaction(skillKey, sk, {});
  const spender = coreRegexMatches(sys.spender, text);
  const passive = sys.passive || {};
  const payoff = sys.payoff || {};
  let mult = 1 + stacks * (passive.damagePctPerStack || 0) * specEngineFxMult('corePassivePct');
  let forceCrit = false;
  if(spender){
    mult *= 1 + stacks * (payoff.damagePctPerStack || 0) * specEngineFxMult('corePayoffPct');
    if(payoff.forceCrit && stacks >= (sys.threshold || sys.max || 6)) forceCrit = true;
  }
  if(payoff.forceCritIfDot && dotCount > 0 && spender) forceCrit = true;
  if(payoff.forceCritIfState && monsterStateActive(mon, payoff.forceCritIfState) && spender) forceCrit = true;
  return { mult, forceCrit };
}
function calcSpecCoreHealMult(skillKey, sk, now){
  const stateCore = currentSpecCoreState(now);
  if(!stateCore || !sk || sk.type !== 'heal') return 1;
  const { sys, core } = stateCore;
  const stacks = core.stacks || 0;
  if(stacks <= 0) return 1;
  const passive = sys.passive || {};
  const payoff = sys.payoff || {};
  const spender = coreRegexMatches(sys.spender, skillTextForReaction(skillKey, sk, { heal:true }));
  return 1 + stacks * (passive.healPctPerStack || 0) * specEngineFxMult('supportPct') + (spender ? stacks * (payoff.healPctPerStack || 0) * specEngineFxMult('corePayoffPct') : 0);
}
function activeSpecStance(now){
  const sys = currentSpecStanceForCombat();
  const rt = ensureSkillRuntime();
  const st = rt.specStance;
  const ts = now || Date.now();
  if(!sys || !st || st.systemKey !== sys.key) return null;
  if(st.expire && st.expire <= ts){
    delete rt.specStance;
    consumeSkillAura('spec_stance', { all:true });
    return null;
  }
  const mode = sys[st.modeKey];
  return mode ? { sys, modeKey:st.modeKey, mode } : null;
}
function grantSpecStance(modeKey, reason, now){
  const sys = currentSpecStanceForCombat();
  const mode = sys && sys[modeKey];
  if(!sys || !mode) return null;
  const rt = ensureSkillRuntime();
  rt.specStance = { systemKey:sys.key, modeKey, expire:(now || Date.now()) + (mode.durationMs || 9000), reason:reason || '' };
  addSkillAura('spec_stance', {
    add:1,
    max:1,
    duration:mode.durationMs || 9000,
    icon:mode.icon || sys.icon || '✦',
    name:mode.name || sys.name || '专精姿态',
    desc:(mode.desc || sys.desc || '短暂改变后续技能效果') + (reason ? ` 触发: ${reason}` : ''),
  });
  markDirty('skills','hero');
  return mode;
}
function chooseSpecStanceMode(skillKey, sk, ctx){
  const sys = currentSpecStanceForCombat();
  if(!sys || !sk) return null;
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  if(sys.sustain && (sk.type === 'heal' || isDefensiveSkill(skillKey, sk) || ctx?.heal || ctx?.buff || stanceRegexMatches(sys.sustain.trigger, text))) return 'sustain';
  if(sys.assault && (sk.type === 'dmg' || ctx?.hit || ctx?.summoned || stanceRegexMatches(sys.assault.trigger, text))) return 'assault';
  return null;
}
function calcSpecStanceRuntimeBonus(skillKey, sk, mon, now, dotCount){
  const active = activeSpecStance(now);
  if(!active || !sk || sk.type !== 'dmg') return { mult:1, forceCrit:false };
  const mode = active.mode;
  let mult = 1 + (mode.damagePct || 0) * specEngineFxMult('stancePct');
  let forceCrit = false;
  if(mode.forceCritIfState && monsterStateActive(mon, mode.forceCritIfState)) forceCrit = true;
  if(mode.forceCritIfDot && dotCount > 0) forceCrit = true;
  return { mult, forceCrit };
}
function calcSpecStanceHealMult(now){
  const active = activeSpecStance(now);
  return active?.mode?.healPct ? (1 + active.mode.healPct * specEngineFxMult('supportPct')) : 1;
}
function applySpecStanceEffects(skillKey, sk, mon, value, ctx){
  const active = activeSpecStance(ctx?.now || Date.now());
  if(!active || !sk) return;
  const now = ctx?.now || Date.now();
  const mode = active.mode;
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  if(target && sk.type === 'dmg' && value > 0){
    const stanceDmgMult = specEngineFxMult('stancePct');
    if(mode.extraHitPct) applySkillFollowupDamage(target, value * mode.extraHitPct * stanceDmgMult, mode.icon || sk.icon || '✦', '#facc15', now);
    if(mode.splashPct && !ctx?.isAOE) splashSkillDamage(target, value * stanceDmgMult, mode.splashPct, mode.icon || sk.icon || '✦', now);
    if(mode.dotPct) applyMonsterDot(target, 'specStance:' + active.sys.key + ':' + active.modeKey, Math.max(1, Math.floor(value * mode.dotPct * stanceDmgMult)), mode.dotMs || 6500, { icon:mode.icon || sk.icon || '✦', name:mode.name || '专精姿态', source:'specStance' });
    if(mode.state){
      if(mode.state === 'slow') target.slowUntil = Math.max(target.slowUntil || 0, now + (mode.stateMs || 4500));
      else applyMonsterState(target, mode.state, mode.stateMs || 7000);
    }
    if(mode.summon) specTacticSummon(mode.summon, now);
  }
  const supportMult = specEngineFxMult('supportPct');
  if(mode.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * mode.shieldPct * supportMult), true, 8500);
  if(mode.healPct && sk.type !== 'heal') healHeroAmount(Math.floor(state.hero.hpMax * Math.min(0.04, mode.healPct * 0.35 * supportMult)), mode.icon || sk.icon || '✦', '#6ee7b7', 'hero', mode.name || '专精姿态');
  if(mode.resource) grantTalentResource(mode.resource + specEngineFxBonus('resource'));
  if(mode.cooldownPct) resetSkillCooldown(skillKey, mode.cooldownPct);
  if(mode.companionShieldPct || mode.companionHealPct) applyCompanionClassSupport({ companionShieldPct:(mode.companionShieldPct || 0) * supportMult, companionHealPct:(mode.companionHealPct || 0) * supportMult }, sk, value, now);
}
function specCoreGainForSkill(sys, skillKey, sk, ctx){
  if(!sys || !sk) return 0;
  const gain = sys.gain || {};
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  let add = 0;
  if(sk.type === 'dmg') add += gain.dmg || 0;
  if(sk.type === 'heal' || ctx?.heal) add += gain.heal || 0;
  if(sk.type === 'buff' || ctx?.buff) add += gain.buff || 0;
  if(sk.type === 'summon' || sk.summonCount || ctx?.summoned) add += gain.summon || 0;
  if(isDefensiveSkill(skillKey, sk)) add += gain.defensive || 0;
  if(sk.dot || /持续|流血|中毒|灼烧|点燃|腐蚀|痛/.test(sk.desc || '')) add += gain.dot || 0;
  if(coreRegexMatches(sys.generator, text)) add += gain.generatorAdd || 0;
  if(add > 0) add *= specEngineFxMult('coreGainPct');
  return Math.max(0, Math.floor(add));
}
function applySpecCorePayoff(sys, target, value, sk, skillKey, ctx, now, stacks){
  const payoff = sys?.payoff || {};
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.04 || 1));
  const dmgMult = specEngineFxMult('corePayoffPct');
  const supportMult = specEngineFxMult('supportPct');
  let fired = false;
  if(target && target.hp > 0){
    if(payoff.state) applyMonsterState(target, payoff.state, payoff.stateMs || 9000);
    if(payoff.damagePct || payoff.damagePctPerStack){
      const pct = (payoff.damagePct || 0) + stacks * (payoff.damagePctPerStack || 0);
      if(pct > 0) fired = applySkillFollowupDamage(target, base * pct * dmgMult, sys.icon || sk?.icon || '✦', '#facc15', now) > 0 || fired;
    }
    if(payoff.extraHitPct) fired = applySkillFollowupDamage(target, base * payoff.extraHitPct * dmgMult, sys.icon || sk?.icon || '✦', '#fde68a', now) > 0 || fired;
    if(payoff.splashPct && !ctx?.isAOE) fired = splashSkillDamage(target, base * dmgMult, payoff.splashPct, sys.icon || sk?.icon || '✦', now) > 0 || fired;
    if(payoff.dotPct) applyMonsterDot(target, 'specCore:' + sys.key, Math.max(1, Math.floor(base * payoff.dotPct * dmgMult)), payoff.dotMs || 8500, { icon:sys.icon || sk?.icon || '✦', name:sys.name || '专精核心', source:'specCore' });
    if(payoff.spreadDotPct) spreadDotFromMonster(target, payoff.spreadDotPct * specEngineFxMult('dotSpreadPct'), payoff.dotMs || 8500);
    if(payoff.consumeDots){
      const removed = consumeMonsterDots(target);
      if(removed > 0) applySkillFollowupDamage(target, removed * (payoff.consumeDotBurst || 1.1) * dmgMult, sys.icon || '☠️', '#c084fc', now);
    }
  }
  if(payoff.healPct) healHeroAmount(Math.floor(state.hero.hpMax * payoff.healPct * supportMult), sys.icon || sk?.icon || '✦', '#6ee7b7', 'hero', sys.name || '专精核心');
  if(payoff.shieldPct) addTalentShield(Math.floor((state.hero.hpMax * payoff.shieldPct + (state.hero.def || 0) * (payoff.defShieldScale || 0.35)) * supportMult), true, payoff.shieldMs || 9500);
  if(payoff.resource) grantTalentResource(payoff.resource + specEngineFxBonus('resource'));
  if(payoff.cooldownPct) resetSkillCooldown(skillKey, payoff.cooldownPct);
  if(payoff.buff) grantSpecTacticBuff(payoff.buff, payoff.buffMs || 4500, now);
  if(payoff.summon) specTacticSummon(payoff.summon, now);
  if(payoff.companionHealPct || payoff.companionShieldPct) applyCompanionClassSupport({ companionHealPct:(payoff.companionHealPct || 0) * supportMult, companionShieldPct:(payoff.companionShieldPct || 0) * supportMult }, sk, base, now);
  if(payoff.grantProc !== false) grantSpecProc(sys.name || '专精核心', now);
  showFloat($('hero-emoji'), `${sys.icon || '✦'}${sys.name || '专精核心'}`, '#facc15', { variant:'buff', scale:1.07 });
  log(`${sys.icon || '✦'} 专精核心「${sys.name}」收束: ${sys.desc}`,'epic');
  markDirty('skills','hero','companion');
  return fired;
}
function processSpecCore(skillKey, sk, mon, value, ctx){
  const sys = currentSpecCoreForCombat();
  if(!sys || !sk) return false;
  const now = ctx?.now || Date.now();
  const core = ensureSpecCoreRuntime(sys, now);
  const marker = `${skillKey}:${now}:${ctx?.isAOE ? 'aoe' : 'one'}:${ctx?.heal ? 'heal' : ''}:${ctx?.buff ? 'buff' : ''}:${ctx?.summoned ? 'summon' : ''}`;
  if(core.lastMarker === marker) return false;
  core.lastMarker = marker;
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const gained = specCoreGainForSkill(sys, skillKey, sk, ctx || {});
  const stacks = addSpecCoreStacks(sys, gained, sk.name || '', now);
  const threshold = sys.threshold || sys.max || 6;
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  const spender = coreRegexMatches(sys.spender, text);
  if(stacks >= threshold && (spender || sys.autoTrigger)){
    const key = `spec-core:${activeHeroClassKey()}:${activeHeroSpecKey()}:${sys.key}`;
    if(classRuntimeReady(key, sys.cooldownMs || 4800, now)){
      applySpecCorePayoff(sys, target, value, sk, skillKey, ctx || {}, now, stacks);
      resetSpecCore(sys, now);
      return true;
    }
  }
  return gained > 0;
}
function processSpecStance(skillKey, sk, ctx){
  const modeKey = chooseSpecStanceMode(skillKey, sk, ctx || {});
  if(!modeKey) return;
  const mode = grantSpecStance(modeKey, sk?.name || '', ctx?.now || Date.now());
  if(mode && typeof showFloat === 'function') showFloat($('hero-emoji'), `${mode.icon || '✦'}${mode.name}`, '#fde68a', { variant:'buff', scale:1.02 });
}
function grantSpecProc(reason, now){
  const proc = currentSpecProcForCombat();
  if(!proc || !proc.key) return null;
  const rt = ensureSkillRuntime();
  rt.specProc = { key:proc.key, expire:(now || Date.now()) + (proc.durationMs || 12000), reason:reason || '' };
  addSkillAura('spec_proc', {
    add:1,
    max:1,
    duration:proc.durationMs || 12000,
    icon:proc.icon || '✦',
    name:proc.name || '临场强化',
    desc:(proc.desc || '下一次对应技能获得强化') + (reason ? ` 触发: ${reason}` : ''),
  });
  showFloat($('hero-emoji'), `${proc.icon || '✦'}${proc.name || '临场强化'}`, '#facc15', { variant:'buff', scale:1.05 });
  showSpecProcFx($('hero-emoji'), proc, 'ready', { target:'hero' });
  markDirty('skills','hero');
  return proc;
}
function peekSpecProcForSkill(skillKey, sk, now){
  const proc = currentSpecProcForCombat();
  const rt = ensureSkillRuntime();
  if(!proc || !rt.specProc || rt.specProc.key !== proc.key) return null;
  if(rt.specProc.expire && rt.specProc.expire <= (now || Date.now())){
    delete rt.specProc;
    consumeSkillAura('spec_proc', { all:true });
    return null;
  }
  const text = skillTextForReaction(skillKey, sk, {});
  return procRegexMatches(proc.spender, text) ? proc : null;
}
function consumeSpecProcForSkill(skillKey, sk, now){
  const proc = peekSpecProcForSkill(skillKey, sk, now);
  if(!proc) return null;
  const rt = ensureSkillRuntime();
  delete rt.specProc;
  consumeSkillAura('spec_proc', { all:true });
  log(`${proc.icon || '✦'} 临场强化「${proc.name}」强化了 ${sk?.name || '技能'}: ${proc.desc}`,'epic');
  showSpecProcFx($('hero-emoji'), proc, 'release', { target:'hero' });
  markDirty('skills','hero');
  return proc;
}
function applySpecProcHitEffects(proc, mon, dmgDone, sk, skillKey, now, ctx){
  if(!proc || !mon || mon.hp <= 0 || !(dmgDone > 0)) return;
  const procMult = specEngineFxMult('procPct');
  const supportMult = specEngineFxMult('supportPct');
  if(proc.extraHitPct) applySkillFollowupDamage(mon, dmgDone * proc.extraHitPct * procMult, proc.icon || sk?.icon || '✦', '#facc15', now);
  if(proc.splashPct && !ctx?.isAOE) splashSkillDamage(mon, dmgDone * procMult, proc.splashPct, proc.icon || sk?.icon || '✦', now);
  if(proc.dotPct) applyMonsterDot(mon, 'specProc:' + proc.key, Math.max(1, Math.floor(dmgDone * proc.dotPct * procMult)), proc.dotMs || 7000, { icon:proc.icon || sk?.icon || '✦', name:proc.name || '临场强化', source:'specProc' });
  if(proc.spreadDotPct) spreadDotFromMonster(mon, proc.spreadDotPct * specEngineFxMult('dotSpreadPct'), proc.dotMs || 8000);
  if(proc.state){
    if(proc.state === 'slow') mon.slowUntil = Math.max(mon.slowUntil || 0, now + (proc.stateMs || 5000));
    else applyMonsterState(mon, proc.state, proc.stateMs || 8000);
  }
  if(proc.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * proc.shieldPct * supportMult), true, 9000);
  if(proc.healPct) healHeroAmount(Math.floor(state.hero.hpMax * proc.healPct * supportMult), proc.icon || '✦', '#6ee7b7', 'hero', proc.name || '临场强化');
  if(proc.resource) grantTalentResource(proc.resource + specEngineFxBonus('resource'));
  if(proc.cooldownPct) resetSkillCooldown(skillKey, proc.cooldownPct);
  if(proc.summon) specTacticSummon(proc.summon, now);
  if(proc.companionShieldPct || proc.companionHealPct) applyCompanionClassSupport({ companionShieldPct:(proc.companionShieldPct || 0) * supportMult, companionHealPct:(proc.companionHealPct || 0) * supportMult }, sk, dmgDone, now);
}
function applySpecProcHealEffects(proc, amount, overheal, sk, skillKey, now){
  if(!proc) return;
  const supportMult = specEngineFxMult('supportPct');
  if(proc.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * proc.shieldPct * supportMult), true, 9000);
  if(proc.healPct) healHeroAmount(Math.floor(state.hero.hpMax * proc.healPct * supportMult), proc.icon || sk?.icon || '✦', '#6ee7b7', 'hero', proc.name || '临场强化');
  if(proc.resource) grantTalentResource(proc.resource + specEngineFxBonus('resource'));
  if(proc.companionShieldPct || proc.companionHealPct) applyCompanionClassSupport({ companionShieldPct:(proc.companionShieldPct || 0) * supportMult, companionHealPct:(proc.companionHealPct || 0) * supportMult }, sk, amount, now);
  if(proc.cooldownPct) resetSkillCooldown(skillKey, proc.cooldownPct);
}
function skillTextForReaction(skillKey, sk, ctx){
  return [
    skillKey || '',
    sk?.name || '',
    sk?.desc || '',
    sk?.type || '',
    ctx?.heal ? '治疗' : '',
    ctx?.buff ? '增益' : '',
    ctx?.summoned ? '召唤' : '',
  ].join(' ');
}
function reactionRegexMatches(re, text){
  if(!re) return false;
  if(re.global || re.sticky) re.lastIndex = 0;
  return re.test(text || '');
}
function ensureMonsterReactionState(mon, rule, now){
  if(!mon || !rule?.key) return null;
  if(!mon._specReactions) mon._specReactions = {};
  const prev = mon._specReactions[rule.key];
  if(!prev || (prev.expire && prev.expire <= now)){
    mon._specReactions[rule.key] = { key:rule.key, icon:rule.icon, name:rule.name, stackName:rule.stackName || rule.name, stacks:0, max:rule.max || 5, expire:0, desc:rule.desc || '' };
  }
  return mon._specReactions[rule.key];
}
function addSpecReactionStack(mon, rule, add, now){
  const r = ensureMonsterReactionState(mon, rule, now);
  if(!r) return 0;
  const max = rule.max || r.max || 5;
  r.stacks = Math.max(0, Math.min(max, (r.stacks || 0) + (add || 1)));
  r.max = max;
  r.icon = rule.icon || r.icon;
  r.name = rule.name || r.name;
  r.stackName = rule.stackName || r.stackName || r.name;
  r.desc = rule.desc || r.desc || '';
  r.expire = now + (rule.durationMs || 12000);
  if(rule.state) applyMonsterState(mon, rule.state, rule.stateMs || 9000);
  return r.stacks;
}
function clearSpecReaction(mon, rule){
  if(mon?._specReactions && rule?.key) delete mon._specReactions[rule.key];
}
function specReactionCompanionPulse(kind, now){
  if(typeof companionTargetable !== 'function' || !companionTargetable() || typeof computeCompanionStats !== 'function') return;
  const st = computeCompanionStats();
  if(!st || (typeof compDowned === 'function' && compDowned())) return;
  if(kind === 'heal') healCompanionAmount(Math.floor(st.hpMax * 0.07), '✦', '#6ee7b7', 'hero', '专精反应');
  addCompanionBarrier(Math.floor(st.hpMax * (kind === 'heal' ? 0.04 : 0.025)), '✦', '#93c5fd');
  markDirty('companion');
}
function detonateSpecReaction(mon, rule, stacks, value, ctx, now){
  if(!mon || mon.hp <= 0 || !rule || !(stacks > 0)) return false;
  const tactic = currentSpecTacticForCombat();
  const kind = tactic?.kind || '';
  const base = Math.max(1, Math.floor(value || state.hero.atk || 1));
  const reactionMult = specEngineFxMult('specReactionPct');
  const supportMult = specEngineFxMult('supportPct');
  const scaledBase = Math.floor(base * (0.45 + stacks * 0.12) * reactionMult);
  const def = Object.assign({}, tactic || {}, {
    icon:rule.icon || tactic?.icon || '✦',
    name:rule.name || tactic?.name || '专精反应',
    kind,
    desc:rule.desc || tactic?.desc || '引爆专精反应。',
  });
  const before = mon.hp;
  applySpecTacticEffect(def, mon, scaledBase, now);
  const dealt = Math.max(0, before - Math.max(0, mon.hp));
  const dotDps = Math.max(1, Math.floor((state.hero.atk || base) * (0.045 + stacks * 0.018) * reactionMult));
  const dotKinds = /fire|void|poison|survival|affliction|chaos|feral|eclipse|bloom/.test(kind);
  if(dotKinds || /灼|毒|痛|裂|野火|星痕|创伤|契印|深裂/.test(rule.name || '')){
    applyMonsterDot(mon, 'specReaction:' + rule.key, dotDps, rule.dotMs || 8500, { icon:rule.icon || '✦', name:rule.name || '专精反应', source:'specReaction' });
  }
  if(rule.state) applyMonsterState(mon, rule.state, rule.stateMs || 9000);
  if(kind === 'frost') applyMonsterState(mon, 'frozen', 3200);
  if(kind === 'marks') applyMonsterState(mon, 'marked', 9000);
  if(kind === 'verdict' || kind === 'divineBulwark' || kind === 'beacon') applyMonsterState(mon, 'judged', 9000);
  if(kind === 'breaker' || kind === 'shadow') applyMonsterState(mon, 'exposed', 7000);
  if(kind === 'survival') applyMonsterState(mon, 'rooted', 4200);
  if(dealt > 0 && (kind === 'flurry' || kind === 'fire' || kind === 'chaos' || kind === 'element' || kind === 'eclipse')) splashSkillDamage(mon, Math.max(dealt, scaledBase), (0.18 + stacks * 0.035) * specEngineFxMult('dotSpreadPct'), rule.icon || '✦', now);
  if(/atonement|holyEcho|tide|beacon|bloom/.test(kind) || ctx?.heal){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.025 + stacks * 0.007) * supportMult), rule.icon || '✦', '#6ee7b7', 'hero', rule.name || '专精反应');
    addTalentShield(Math.floor(state.hero.hpMax * (0.018 + stacks * 0.006) * supportMult), true, 9000);
    specReactionCompanionPulse('heal', now);
  } else if(/bulwark|divineBulwark/.test(kind)){
    addTalentShield(Math.floor((state.hero.hpMax * (0.025 + stacks * 0.008) + (state.hero.def || 0) * 0.35) * supportMult), true, 9000);
    specReactionCompanionPulse('shield', now);
  }
  grantTalentResource(Math.min(10, 2 + stacks) + specEngineFxBonus('resource'));
  grantSpecProc(rule.name || '状态反应', now);
  clearSpecReaction(mon, rule);
  showMonsterFloat(mon, `${rule.icon || '✦'}${rule.stackName || rule.name}爆`, '#facc15', { important:true });
  log(`${rule.icon || '✦'} 专精反应「${rule.name}」引爆: ${rule.desc}`,'epic');
  markDirty('skills','hero','companion');
  return true;
}
function processSpecReaction(skillKey, sk, mon, value, ctx){
  const rule = currentSpecReactionForCombat();
  if(!rule || !sk) return false;
  const now = ctx?.now || Date.now();
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  if(!target) return false;
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  const primes = reactionRegexMatches(rule.primer, text);
  const detonates = reactionRegexMatches(rule.detonator, text);
  if(!primes && !detonates) return false;
  const add = primes ? (detonates ? 2 : 1) : 0;
  const stacks = add > 0 ? addSpecReactionStack(target, rule, add, now) : (target._specReactions?.[rule.key]?.stacks || 0);
  if(stacks > 0 && primes){
    const r = target._specReactions?.[rule.key];
    if(r) showMonsterFloat(target, `${rule.icon || '✦'}${r.stacks}/${r.max}`, '#fde68a', { variant:'buff' });
  }
  if((detonates && stacks >= Math.max(2, Math.ceil((rule.max || 5) * 0.45))) || stacks >= (rule.max || 5)){
    if(classRuntimeReady(`spec-reaction:${activeHeroClassKey()}:${activeHeroSpecKey()}:${rule.key}`, rule.cooldownMs || 3200, now)){
      return detonateSpecReaction(target, rule, stacks, value, ctx || {}, now);
    }
  }
  markDirty('stage');
  return true;
}
function skillChainStepMatches(step, skillKey, sk, ctx){
  if(!step || !step.match) return false;
  const text = [
    skillKey || '',
    sk?.name || '',
    sk?.desc || '',
    sk?.type || '',
    ctx?.heal ? '治疗' : '',
    ctx?.buff ? '增益' : '',
    ctx?.summoned ? '召唤' : '',
  ].join(' ');
  if(step.match.global || step.match.sticky) step.match.lastIndex = 0;
  return step.match.test(text);
}
function setSpecFlowAura(chain, index, done){
  const steps = chain?.steps || [];
  consumeSkillAura('spec_flow', { all:true });
  if(!chain || index <= 0) return;
  const next = done ? '连段完成,战术效果已触发' : ('下一段: ' + (steps[index]?.label || '收束'));
  const doneText = steps.slice(0, index).map(x => x.label).join(' → ');
  addSkillAura('spec_flow', {
    add:index,
    max:Math.max(1, steps.length || 3),
    duration:done ? 5200 : (chain.durationMs || 9000),
    icon:chain.icon || '✦',
    name:(chain.name || '专精连段') + (done ? '·完成' : ''),
    desc:`已完成: ${doneText || '起手'}。${next}。完成奖励: ${chain.finish || '触发专精战术效果'}。`,
  });
}
function applySpecSkillChainPayoff(chain, mon, value, ctx, now){
  const tactic = currentSpecTacticForCombat();
  const kind = chain.kind || tactic?.kind || '';
  const def = Object.assign({}, tactic || {}, {
    icon:chain.icon || tactic?.icon || '✦',
    name:chain.name || tactic?.name || '专精连段',
    kind,
    desc:chain.finish || tactic?.desc || '完成专精连段,触发额外战斗效果。',
  });
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.05 || 1));
  const fired = applySpecTacticEffect(def, target, Math.floor(base * (chain.payoffMul || 1.18) * specEngineFxMult('chainPayoffPct')), now);
  if(tactic?.meterKey) addSkillAura(tactic.meterKey, { add:1, max:tactic.meterMax || 5, duration:15000, icon:tactic.icon, name:tactic.meterName || tactic.name, desc:tactic.desc });
  if(target && target.hp > 0 && chain.extraHitPct) applySkillFollowupDamage(target, base * chain.extraHitPct * specEngineFxMult('chainPayoffPct'), chain.icon || '✦', '#facc15', now);
  if(ctx?.heal || (ctx?.buff && /圣言|潮汐|道标|林地|赎罪|合唱|治疗|护盾/.test(chain.name || ''))){
    addTalentShield(Math.floor(state.hero.hpMax * 0.025 * specEngineFxMult('supportPct')), true, 8500);
    specTacticCompanionSupport('heal', now);
  }
  grantSpecProc(chain.name || '技能连段', now);
  grantTalentResource((chain.resource || 4) + specEngineFxBonus('resource'));
  if(target && target.hp > 0 && typeof triggerMonsterSpecAdaptationPressure === 'function') triggerMonsterSpecAdaptationPressure(target, now);
  return fired;
}
function processSpecSkillChain(skillKey, sk, mon, value, ctx){
  const chain = currentSpecSkillChainForCombat();
  const steps = chain?.steps || [];
  if(!sk || steps.length < 2) return false;
  const now = ctx?.now || Date.now();
  const rt = ensureSpecSkillChainRuntime(chain, now);
  const marker = `${skillKey}:${now}:${ctx?.isAOE ? 'aoe' : 'one'}:${ctx?.heal ? 'heal' : ''}:${ctx?.buff ? 'buff' : ''}:${ctx?.summoned ? 'summon' : ''}`;
  if(rt.lastMarker === marker) return false;
  rt.lastMarker = marker;
  const expected = Math.max(0, Math.min(rt.index || 0, steps.length - 1));
  const expectedMatch = skillChainStepMatches(steps[expected], skillKey, sk, ctx);
  const firstMatch = skillChainStepMatches(steps[0], skillKey, sk, ctx);
  if(!expectedMatch && !(expected > 0 && firstMatch)) return false;

  if(expected > 0 && rt.lastSkill === skillKey && expectedMatch && chain.requireDistinct !== false) return false;
  const nextIndex = expectedMatch ? expected + 1 : 1;
  rt.index = nextIndex;
  rt.expire = now + (chain.durationMs || 9000);
  rt.lastSkill = skillKey;
  rt.history = expectedMatch ? (rt.history || []).concat(steps[expected].label) : [steps[0].label];

  if(nextIndex >= steps.length){
    if(classRuntimeReady(`spec-chain:${activeHeroClassKey()}:${activeHeroSpecKey()}:${chain.name}`, chain.cooldownMs || 6500, now)){
      setSpecFlowAura(chain, steps.length, true);
      const fired = applySpecSkillChainPayoff(chain, mon, value, ctx || {}, now);
      showFloat($('hero-emoji'), `${chain.icon || '✦'}${chain.name}`, '#facc15', { variant:'buff', scale:1.08 });
      log(`${chain.icon || '✦'} 技能连段「${chain.name}」完成: ${chain.finish || '触发专精战术效果'}`,'epic');
      markDirty('skills','hero','companion');
      rt.index = 0;
      rt.history = [];
      rt.expire = 0;
      return fired;
    }
    rt.index = 0;
    rt.history = [];
    rt.expire = 0;
    return false;
  }

  setSpecFlowAura(chain, nextIndex, false);
  showFloat($('hero-emoji'), `${chain.icon || '✦'}${nextIndex}/${steps.length}`, '#fde68a', { variant:'buff', scale:1.02 });
  markDirty('skills');
  return true;
}
function grantSpecTacticBuff(buffKey, durMs, now){
  if(!buffKey) return;
  if(!state.buffs) state.buffs = {};
  state.buffs[buffKey] = Math.max(state.buffs[buffKey] || 0, (now || Date.now()) + (durMs || 4500));
  recomputeStats();
}
function specTacticCompanionSupport(kind, now){
  if(typeof companionTargetable !== 'function' || !companionTargetable() || typeof computeCompanionStats !== 'function') return;
  const st = computeCompanionStats();
  if(!st || (typeof compDowned === 'function' && compDowned())) return;
  if(kind === 'heal'){
    healCompanionAmount(Math.floor(st.hpMax * 0.11), '🌟', '#fde68a', 'hero', '专精战术');
    addCompanionBarrier(Math.floor(st.hpMax * 0.06), '🛡️', '#93c5fd');
  }else{
    addCompanionBarrier(Math.floor(st.hpMax * 0.045), '🛡️', '#93c5fd');
  }
  markDirty('companion');
}
function specTacticSummon(kind, now){
  if(typeof summonAlliedUnits !== 'function') return false;
  const demon = kind === 'demon';
  const beast = kind === 'beast';
  if(!demon && !beast) return false;
  return summonAlliedUnits({
    name:demon ? '恶魔传送门' : '兽群围猎',
    icon:demon ? '😈' : '🐾',
    type:'summon',
    summonCount:1,
    summonCap:demon ? 2 : 2,
    summonTheme:demon ? 'demon' : 'beast',
    summonDuration:demon ? 18000 : 16000,
    summonPower:demon ? 0.58 : 0.50,
    summonSkillSlots:2,
    summonSplashPct:demon ? 0.12 : 0.08,
    summonBonusVsBoss:0.16
  }, now, { id:'spec-tactic:' + kind, source:'hero', name:'专精战术', icon:demon ? '😈' : '🐾', lvl:state.hero.lvl, atk:state.hero.atk, def:state.hero.def, hpMax:state.hero.hpMax, crit:state.hero.crit, critd:state.hero.critd });
}
function applySpecTacticEffect(def, mon, value, now){
  const base = Math.max(1, Math.floor(value || state.hero.atk || 1));
  const heroMax = Math.max(1, state.hero.hpMax || 1);
  const kind = def?.kind || '';
  let fired = false;
  const hit = (pct, icon, color) => {
    if(!mon || mon.hp <= 0) return 0;
    const dealt = applySkillFollowupDamage(mon, base * pct, icon || def.icon || '✦', color || '#fbbf24', now);
    fired = fired || dealt > 0;
    return dealt;
  };
  if(kind === 'breaker'){
    if(mon){ applyMonsterState(mon, 'sunder', 9000); applyMonsterState(mon, 'exposed', 7000); }
    hit(0.34, def.icon, '#fbbf24');
  }else if(kind === 'berserk'){
    grantSpecTacticBuff('s_frenzy', 5200, now);
    healHeroAmount(Math.floor(heroMax * 0.045), '😡', '#fda4af', 'hero', def.name);
    hit(0.24, def.icon, '#fb7185');
    fired = true;
  }else if(kind === 'bulwark'){
    addTalentShield(Math.floor(heroMax * 0.065 + (state.hero.def || 0) * 0.9), false, 9000);
    hit(0.18 + Math.min(0.22, (state.hero.def || 0) / Math.max(1, state.hero.atk || 1) * 0.08), def.icon, '#93c5fd');
    fired = true;
  }else if(kind === 'arcane'){
    hit(0.38, def.icon, '#c4b5fd');
    state.resource = Math.min(state.resourceMax || state.resource || 0, (state.resource || 0) + 12);
    fired = true;
  }else if(kind === 'fire'){
    if(mon) applyMonsterDot(mon, 'specTactic:fire', Math.max(1, Math.floor(state.hero.atk * 0.22)), 8000, { icon:def.icon, name:def.name, source:'spec' });
    const dealt = hit(0.20, def.icon, '#fb923c');
    if(dealt > 0) splashSkillDamage(mon, dealt, 0.35, def.icon, now);
    fired = true;
  }else if(kind === 'frost'){
    if(mon) applyMonsterState(mon, 'frozen', 3600);
    addTalentShield(Math.floor(heroMax * 0.04), true, 8000);
    hit(0.26, def.icon, '#93c5fd');
    fired = true;
  }else if(kind === 'atonement'){
    addTalentShield(Math.floor(heroMax * 0.052), true, 9000);
    specTacticCompanionSupport('shield', now);
    hit(0.18, def.icon, '#fef3c7');
    fired = true;
  }else if(kind === 'holyEcho'){
    healHeroAmount(Math.floor(heroMax * 0.09), def.icon, '#fde68a', 'hero', def.name);
    addTalentShield(Math.floor(heroMax * 0.035), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  }else if(kind === 'void'){
    if(mon) applyMonsterDot(mon, 'specTactic:void', Math.max(1, Math.floor(state.hero.atk * 0.20)), 9000, { icon:def.icon, name:def.name, source:'spec' });
    hit(0.30 + Math.min(0.24, getMonsterDotCount(mon, now) * 0.05), def.icon, '#c084fc');
    if(mon) spreadDotFromMonster(mon, 0.45, 8500);
    fired = true;
  }else if(kind === 'poison'){
    if(mon) applyMonsterDot(mon, 'specTactic:poison', Math.max(1, Math.floor(state.hero.atk * 0.18)), 9000, { icon:def.icon, name:def.name, source:'spec' });
    hit(0.22 + Math.min(0.28, getMonsterDotCount(mon, now) * 0.07), def.icon, '#bef264');
    fired = true;
  }else if(kind === 'flurry'){
    grantSpecTacticBuff('s_haste', 4800, now);
    const dealt = hit(0.28, def.icon, '#fbbf24');
    if(dealt > 0) splashSkillDamage(mon, dealt, 0.40, def.icon, now);
    fired = true;
  }else if(kind === 'shadow'){
    if(mon) applyMonsterState(mon, 'exposed', 9000);
    grantSpecTacticBuff('r_dance', 4200, now);
    hit(0.26, def.icon, '#a78bfa');
    fired = true;
  }else if(kind === 'beast'){
    specTacticSummon('beast', now);
    addSkillAura('h_beastBond', { add:1, max:5, duration:15000 });
    hit(0.24 + Math.min(0.16, activeAllySummonCount(now) * 0.04), def.icon, '#86efac');
    fired = true;
  }else if(kind === 'marks'){
    if(mon) applyMonsterState(mon, 'marked', 11000);
    hit(mon?.isBoss ? 0.36 : 0.42, def.icon, '#facc15');
    fired = true;
  }else if(kind === 'survival'){
    if(mon){ applyMonsterState(mon, 'rooted', 5000); applyMonsterDot(mon, 'specTactic:wildfire', Math.max(1, Math.floor(state.hero.atk * 0.19)), 8000, { icon:def.icon, name:def.name, source:'spec' }); }
    hit(0.21 + Math.min(0.20, getMonsterDotCount(mon, now) * 0.05), def.icon, '#fb923c');
    fired = true;
  }else if(kind === 'element'){
    const dealt = hit(0.32, def.icon, '#67e8f9');
    if(mon) mon.slowUntil = Math.max(mon.slowUntil || 0, now + 4500);
    if(dealt > 0) splashSkillDamage(mon, dealt, 0.30, def.icon, now);
    fired = true;
  }else if(kind === 'enhance'){
    grantSpecTacticBuff('windfury', 4200, now);
    hit(0.30, def.icon, '#5eead4');
    fired = true;
  }else if(kind === 'tide'){
    healHeroAmount(Math.floor(heroMax * 0.075), def.icon, '#67e8f9', 'hero', def.name);
    addTalentShield(Math.floor(heroMax * 0.032), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  }else if(kind === 'beacon'){
    healHeroAmount(Math.floor(heroMax * 0.082), def.icon, '#fde68a', 'hero', def.name);
    specTacticCompanionSupport('heal', now);
    fired = true;
  }else if(kind === 'divineBulwark'){
    grantSpecTacticBuff('pa_devotion', 5200, now);
    addTalentShield(Math.floor(heroMax * 0.055), true, 9000);
    hit(0.24, def.icon, '#fde68a');
    fired = true;
  }else if(kind === 'verdict'){
    if(mon) applyMonsterState(mon, 'judged', 9000);
    hit(0.40, def.icon, '#fde68a');
    fired = true;
  }else if(kind === 'affliction'){
    if(mon) applyMonsterDot(mon, 'specTactic:agony', Math.max(1, Math.floor(state.hero.atk * 0.21)), 10000, { icon:def.icon, name:def.name, source:'spec' });
    if(mon) spreadDotFromMonster(mon, 0.50, 9000);
    hit(0.22 + Math.min(0.28, getMonsterDotCount(mon, now) * 0.06), def.icon, '#c084fc');
    fired = true;
  }else if(kind === 'demon'){
    specTacticSummon('demon', now);
    hit(0.26 + Math.min(0.18, activeAllySummonCount(now) * 0.04), def.icon, '#f0abfc');
    fired = true;
  }else if(kind === 'chaos'){
    const dealt = hit(0.44, def.icon, '#fb7185');
    if(dealt > 0) splashSkillDamage(mon, dealt, 0.32, def.icon, now);
    if(mon) applyMonsterDot(mon, 'specTactic:chaos', Math.max(1, Math.floor(state.hero.atk * 0.14)), 7500, { icon:def.icon, name:def.name, source:'spec' });
    fired = true;
  }else if(kind === 'eclipse'){
    const dealt = hit(0.34, def.icon, '#c4b5fd');
    if(dealt > 0) splashSkillDamage(mon, dealt, 0.28, '🌠', now);
    fired = true;
  }else if(kind === 'feral'){
    if(mon) applyMonsterDot(mon, 'specTactic:rip', Math.max(1, Math.floor(state.hero.atk * 0.20)), 9000, { icon:def.icon, name:def.name, source:'spec' });
    hit(0.25 + Math.min(0.25, getMonsterDotCount(mon, now) * 0.06), def.icon, '#fb923c');
    fired = true;
  }else if(kind === 'bloom'){
    healHeroAmount(Math.floor(heroMax * 0.075), def.icon, '#86efac', 'hero', def.name);
    addTalentShield(Math.floor(heroMax * 0.042), true, 9500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  }
  return fired;
}
function maybeTriggerSpecTacticalWindow(skillKey, sk, mon, value, ctx, now, phase){
  const def = currentSpecTacticForCombat();
  if(!def || !sk) return false;
  const auraKey = def.meterKey;
  const max = def.meterMax || 5;
  const stacks = skillAuraStacks(auraKey);
  const activeSkill = sk.type === 'dmg' || sk.type === 'heal' || isDefensiveSkill(skillKey, sk) || sk.type === 'summon' || ctx?.summoned;
  if(!activeSkill) return false;
  const enough = stacks >= Math.max(1, max - 1);
  const spender = (sk.name || '').match(/斩杀|致死|巨人|弹幕|涌动|炎爆|流星|冰枪|彗星|虚空|疫病|奉毒|君王|杀戮|瞄准|元素冲击|裂地|裁决|混乱|星涌|凶猛|治疗|圣光|潮汐|道标|盾|壁垒/);
  if(!enough && !(phase === 'pre' && spender && stacks >= Math.max(2, max - 2))) return false;
  const key = `spec-tactic:${activeHeroClassKey()}:${activeHeroSpecKey()}`;
  if(!classRuntimeReady(key, def.cdMs || (mon?.isBoss ? 9000 : 12000), now)) return false;
  addSkillAura('spec_tactic', { add:1, max:1, duration:def.duration || 5200, icon:def.icon, name:def.name, desc:def.desc });
  const fired = applySpecTacticEffect(def, mon, value, now);
  showFloat($('hero-emoji'), `${def.icon || '✦'}${def.name}`, '#facc15', { variant:'buff', scale:1.05 });
  log(`${def.icon || '✦'} 专精战术「${def.name}」触发: ${def.desc}`, fired ? 'good' : 'info');
  markDirty('skills','hero','companion');
  return true;
}
function applyCompanionClassSupport(fx, sk, amount, now){
  if(!fx || typeof companionTargetable !== 'function' || !companionTargetable() || typeof computeCompanionStats !== 'function') return;
  const st = computeCompanionStats();
  if(!st || compDowned()) return;
  if(fx.companionHealPct){
    healCompanionAmount(Math.floor(st.hpMax * fx.companionHealPct), sk?.icon || '💚', '#6ee7b7', 'hero', sk?.name || '职业支援');
  }
  if(fx.companionShieldPct){
    addCompanionBarrier(Math.floor(st.hpMax * fx.companionShieldPct), sk?.icon || '🛡️', '#93c5fd');
  }
  if(fx.companionBuff){
    if(!state._compBuffs) state._compBuffs = {};
    state._compBuffs[fx.companionBuff] = now + (fx.companionBuffMs || 8000);
    markDirty('companion');
  }
}
function applySpecIdentityMechanicAfterSkill(skillKey, sk, mon, value, ctx){
  if(!sk) return;
  const now = ctx?.now || Date.now();
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  const name = sk.name || '';
  const dmgSkill = sk.type === 'dmg' && mon && mon.hp > 0;
  const healSkill = sk.type === 'heal' || ctx?.heal;
  const summonSkill = sk.type === 'summon' || sk.summonCount || ctx?.summoned;
  const defensiveSkill = isDefensiveSkill(skillKey, sk);
  const dots = dmgSkill ? getMonsterDotCount(mon, now) : 0;

  maybeTriggerSpecTacticalWindow(skillKey, sk, mon, value, ctx, now, 'pre');
  if(cls === 'warrior' && spec === 'arms' && dmgSkill){
    if(/破甲|压制|碎颅|灭战者|致死/.test(name)) addSkillAura('w_sunder', { add:/灭战者|碎颅/.test(name)?2:1, max:5, duration:15000 });
    if(/致死|巨人|斩杀|灭战者/.test(name) && skillAuraStacks('w_sunder') >= 5 && classRuntimeReady('spec-arms-exec', 1600, now)){
      const spent = consumeSkillAura('w_sunder', { all:true });
      applySkillFollowupDamage(mon, value * (0.18 + spent * 0.08), '🪓', '#fbbf24', now);
    }
  } else if(cls === 'warrior' && spec === 'fury'){
    if(dmgSkill && /怒|嗜血|浴血|奥丁|乱舞/.test(name)){
      const st = addSkillAura('w_rage', { add:1, max:5, duration:12000 });
      if(st >= 5 && classRuntimeReady('spec-fury-rampage', 2200, now)){
        applySkillFollowupDamage(mon, value * 0.42, '😡', '#fb7185', now);
        healHeroAmount(Math.floor(state.hero.hpMax * 0.035), '🩸', '#fda4af', 'hero', '暴怒续战');
        consumeSkillAura('w_rage', { all:true });
      }
    }
  } else if(cls === 'mage' && spec === 'arcane' && (dmgSkill || ctx?.buff)){
    if(/奥术|阿鲁尼斯|大法师/.test(name)) addSkillAura('arcaneCharge', { add:1, max:4, duration:12000 });
    if(dmgSkill && /弹幕|涌动/.test(name) && skillAuraStacks('arcaneCharge') >= 3 && classRuntimeReady('spec-arcane-dump', 1400, now)){
      const spent = consumeSkillAura('arcaneCharge', { all:true });
      applySkillFollowupDamage(mon, value * (0.20 + spent * 0.10), '🔷', '#c4b5fd', now);
      state.resource = Math.min(state.resourceMax || state.resource, state.resource + 8 + spent * 3);
    }
  } else if(cls === 'mage' && spec === 'fire' && dmgSkill){
    if(sk.dot || dots > 0 || /火|炎|燃|流星|凤凰|炸弹|烈焰/.test(name)) addSkillAura('m_heat', { add:1, max:5, duration:12000 });
    if(/炎爆|流星|烈焰风暴|大灾/.test(name) && skillAuraStacks('m_heat') >= 5 && classRuntimeReady('spec-fire-ignite', 1800, now)){
      consumeSkillAura('m_heat', { all:true });
      applySkillFollowupDamage(mon, value * (0.35 + dots * 0.08), '🔥', '#fb923c', now);
      spreadDotFromMonster(mon, 0.45, 7000);
    }
  } else if(cls === 'mage' && spec === 'frost' && dmgSkill){
    if(/冰|霜|雪|寒|彗星/.test(name)) addSkillAura('m_frost', { add:1, max:5, duration:12000 });
    if(monsterStateActive(mon, 'frozen') && /冰枪|彗星|宝珠|冰风暴/.test(name) && classRuntimeReady('spec-frost-shatter', 1300, now)){
      const stacks = Math.max(1, skillAuraStacks('m_frost'));
      applySkillFollowupDamage(mon, value * Math.min(0.55, 0.14 + stacks * 0.07), '❄️', '#93c5fd', now);
      addTalentShield(Math.floor(state.hero.hpMax * 0.018 * Math.min(5, stacks)), true);
      if(stacks >= 5) consumeSkillAura('m_frost', { all:true });
    }
  } else if(cls === 'priest' && spec === 'discipline'){
    if(dmgSkill && /惩击|惩罚|教派|分歧/.test(name) && classRuntimeReady('spec-disc-atonement', 1200, now)){
      const shield = Math.floor((value || state.hero.atk) * 0.16);
      addTalentShield(shield, true);
      if(companionTargetable()){ const st = computeCompanionStats(); if(st) addCompanionBarrier(Math.floor(st.hpMax * 0.035), '⚖️', '#fef3c7'); }
    }
    if(defensiveSkill) addSkillAura('p_grace', { add:2, max:5, duration:15000 });
  } else if(cls === 'priest' && spec === 'holy'){
    if(healSkill){
      const st = addSkillAura('p_grace', { add:1, max:5, duration:15000 });
      if(st >= 5 && classRuntimeReady('spec-holy-echo', 1800, now)){
        healHeroAmount(Math.floor(state.hero.hpMax * 0.08), '✨', '#fde68a', 'hero', '圣言回响');
        if(companionTargetable()){ const cs = computeCompanionStats(); if(cs) healCompanionAmount(Math.floor(cs.hpMax * 0.12), '✨', '#fde68a', 'hero', '圣言回响'); }
        addTalentShield(Math.floor(state.hero.hpMax * 0.05), true);
        consumeSkillAura('p_grace', { all:true });
      }
    } else if(dmgSkill && classRuntimeReady('spec-holy-smite', 2200, now)) healHeroAmount(Math.floor(state.hero.hpMax * 0.025), '✨', '#fde68a', 'hero', '圣光回响');
  } else if(cls === 'priest' && spec === 'shadow' && dmgSkill){
    if(sk.dot || /暗|虚空|疫病|鞭笞|冲撞/.test(name)) addSkillAura('p_insanity', { add:1, max:6, duration:12000 });
    if(/虚空|疫病|冲撞/.test(name) && skillAuraStacks('p_insanity') >= 6 && classRuntimeReady('spec-shadow-void', 1800, now)){
      consumeSkillAura('p_insanity', { all:true });
      applySkillFollowupDamage(mon, value * (0.36 + dots * 0.07), '🌑', '#c084fc', now);
      spreadDotFromMonster(mon, 0.5, 8000);
    }
  } else if(cls === 'rogue' && spec === 'assassination' && dmgSkill){
    if(sk.dot || /毒|毁伤|锁喉|割裂/.test(name)) addSkillAura('r_venom', { add:/毁伤|君王/.test(name)?2:1, max:5, duration:12000 });
    if(/奉毒|君王/.test(name) && skillAuraStacks('r_venom') >= 5 && classRuntimeReady('spec-assn-venom', 1500, now)){
      consumeSkillAura('r_venom', { all:true });
      applySkillFollowupDamage(mon, value * (0.30 + dots * 0.10), '🐍', '#bef264', now);
    }
  } else if(cls === 'rogue' && spec === 'combat' && dmgSkill){
    const st = addSkillAura('r_combo', { add:/剑刃|冲刺|邪恶|背刺/.test(name)?1:0, max:5, duration:12000 });
    if(/正中|杀戮|切割/.test(name) && st >= 5 && classRuntimeReady('spec-combat-flurry', 1500, now)){
      consumeSkillAura('r_combo', { all:true });
      applySkillFollowupDamage(mon, value * 0.48, '⚔️', '#fbbf24', now);
    }
  } else if(cls === 'rogue' && spec === 'subtlety' && dmgSkill){
    if(/暗|幽|袖剑|背刺|绞喉/.test(name)) addSkillAura('r_combo', { add:1, max:5, duration:12000 });
    if((buffActive('shadowstep', now) || monsterStateActive(mon, 'exposed')) && classRuntimeReady('spec-sub-shadow', 1500, now)){
      applySkillFollowupDamage(mon, value * 0.28, '🌑', '#a78bfa', now);
    }
  } else if(cls === 'hunter' && spec === 'bm'){
    if(summonSkill || /宠物|野兽|倒刺|杀戮|兽群/.test(name)) addSkillAura('h_beastBond', { add:summonSkill?2:1, max:5, duration:15000 });
    if(/印记/.test(name) && mon) applyMonsterState(mon, 'marked', 12000);   // 兽王印记也给宠物提供撕咬目标
    if(dmgSkill && activeAllySummonCount(now) > 0 && classRuntimeReady('spec-bm-bite', 1400, now)){
      const stacks = Math.max(1, skillAuraStacks('h_beastBond'));
      applySkillFollowupDamage(mon, value * Math.min(0.55, 0.12 + stacks * 0.07), '🐾', '#86efac', now);
    }
  } else if(cls === 'hunter' && spec === 'marks' && dmgSkill){
    if(/印记|精确|瞄准|二连|百发/.test(name)){
      applyMonsterState(mon, 'marked', 10000);
      addSkillAura('h_frenzy', { add:/二连|百发/.test(name)?2:1, max:5, duration:12000 });
    }
    if(monsterStateActive(mon, 'marked') && /瞄准|精确|杀戮|奇美拉/.test(name) && classRuntimeReady('spec-marks-pierce', 1500, now)){
      applySkillFollowupDamage(mon, value * (mon.isBoss ? 0.38 : 0.28), '🎯', '#facc15', now);
    }
  } else if(cls === 'hunter' && spec === 'survival' && dmgSkill){
    if(sk.dot || /炸弹|陷阱|钉刺|野火|屠戮|猫鼬/.test(name)) addSkillAura('h_frenzy', { add:1, max:5, duration:12000 });
    if((sk.dot || /炸弹|陷阱|钉刺|野火/.test(name)) && classRuntimeReady('spec-surv-bomb', 1500, now)) applySkillFollowupDamage(mon, value * (0.18 + dots * 0.08), '💣', '#fb923c', now);
  } else if(cls === 'shaman' && spec === 'element' && dmgSkill){
    if(/闪电|熔岩|震击|风暴|元素/.test(name)) addSkillAura('stormCharge', { add:1, max:4, duration:12000 });
    if(/元素冲击|风暴守护|熔岩/.test(name) && classRuntimeReady('spec-ele-overload', 1400, now)){
      const stacks = Math.max(1, skillAuraStacks('stormCharge'));
      applySkillFollowupDamage(mon, value * Math.min(0.55, 0.12 + stacks * 0.08), '⛈️', '#67e8f9', now);
    }
  } else if(cls === 'shaman' && spec === 'enhancement'){
    if(dmgSkill || summonSkill) addSkillAura('sh_maelstrom', { add:summonSkill?2:1, max:5, duration:12000 });
    if(dmgSkill && /裂地|熔岩|风暴|毁灭/.test(name) && classRuntimeReady('spec-enh-wind', 1500, now)){
      const stacks = Math.max(1, skillAuraStacks('sh_maelstrom'));
      applySkillFollowupDamage(mon, value * Math.min(0.55, 0.10 + stacks * 0.08), '🌀', '#5eead4', now);
      if(stacks >= 5) consumeSkillAura('sh_maelstrom', { all:true });
    }
  } else if(cls === 'shaman' && spec === 'restoration' && healSkill){
    const st = addSkillAura('sh_totem', { add:1, max:5, duration:15000 });
    if(st >= 5 && classRuntimeReady('spec-resto-tide', 1800, now)){
      healHeroAmount(Math.floor(state.hero.hpMax * 0.075), '🌊', '#67e8f9', 'hero', '潮汐图腾');
      if(companionTargetable()){ const cs = computeCompanionStats(); if(cs){ healCompanionAmount(Math.floor(cs.hpMax * 0.12), '🌊', '#67e8f9', 'hero', '潮汐图腾'); addCompanionBarrier(Math.floor(cs.hpMax * 0.06), '🪬', '#67e8f9'); } }
      consumeSkillAura('sh_totem', { all:true });
    }
  } else if(cls === 'paladin' && spec === 'ret' && dmgSkill){
    if(/审判|十字军|公正|灰烬/.test(name)) addSkillAura('pa_holyPower', { add:/公正|灰烬/.test(name)?2:1, max:5, duration:15000 });
    if(/裁决|清算|愤怒之锤/.test(name) && skillAuraStacks('pa_holyPower') >= 5 && classRuntimeReady('spec-ret-verdict', 1500, now)){
      consumeSkillAura('pa_holyPower', { all:true });
      applySkillFollowupDamage(mon, value * 0.52, '⚜️', '#fde68a', now);
    }
  } else if(cls === 'paladin' && spec === 'holy' && healSkill){
    if(classRuntimeReady('spec-hpal-beacon', 1300, now) && companionTargetable()){ const cs = computeCompanionStats(); if(cs){ healCompanionAmount(Math.floor(cs.hpMax * 0.10), '🌟', '#fde68a', 'hero', '圣光道标'); addCompanionBarrier(Math.floor(cs.hpMax * 0.05), '🌟', '#fde68a'); } }
  } else if(cls === 'warlock' && spec === 'affliction' && dmgSkill){
    if(sk.dot || /痛|腐蚀|鬼影/.test(name)) addSkillAura('wl_shard', { add:1, max:5, duration:12000 });
    if(/狂涌|腐蚀之种|鬼影/.test(name) && dots >= 2 && classRuntimeReady('spec-aff-harvest', 1600, now)){
      applySkillFollowupDamage(mon, value * (0.24 + dots * 0.08), '💜', '#c084fc', now);
      spreadDotFromMonster(mon, 0.55, 8000);
    }
  } else if(cls === 'warlock' && spec === 'demonology'){
    if(summonSkill || /古尔丹|恶魔|恐惧|内爆/.test(name)) addSkillAura('wl_shard', { add:summonSkill?2:1, max:5, duration:12000 });
    if(dmgSkill && activeAllySummonCount(now) > 0 && classRuntimeReady('spec-demo-demon', 1500, now)) applySkillFollowupDamage(mon, value * 0.36, '😈', '#f0abfc', now);
  } else if(cls === 'warlock' && spec === 'destruction' && dmgSkill){
    if(/献祭|烧尽|燃烧|火焰|雨/.test(name)) addSkillAura('wl_ember', { add:1, max:5, duration:12000 });
    if(/混乱|大灾变|灵魂之火/.test(name) && skillAuraStacks('wl_ember') >= 5 && classRuntimeReady('spec-destro-chaos', 1600, now)){
      consumeSkillAura('wl_ember', { all:true });
      applySkillFollowupDamage(mon, value * 0.55, '🔥', '#fb7185', now);
    }
  } else if(cls === 'druid' && spec === 'balance' && dmgSkill){
    if(/月火|阳炎|星火|愤怒/.test(name)) addSkillAura('d_astral', { add:1, max:5, duration:12000 });
    if(/星涌|星辰|新月/.test(name) && classRuntimeReady('spec-balance-stars', 1500, now)){
      const stacks = Math.max(1, skillAuraStacks('d_astral'));
      applySkillFollowupDamage(mon, value * Math.min(0.55, 0.12 + stacks * 0.08), '🌠', '#c4b5fd', now);
      if(stacks >= 5) consumeSkillAura('d_astral', { all:true });
    }
  } else if(cls === 'druid' && spec === 'feral' && dmgSkill){
    if(/斜掠|撕碎|横扫/.test(name)) addSkillAura('d_combo', { add:/撕碎/.test(name)?2:1, max:5, duration:12000 });
    if(/割裂|凶猛|野性狂怒/.test(name) && skillAuraStacks('d_combo') >= 5 && classRuntimeReady('spec-feral-bite', 1500, now)){
      consumeSkillAura('d_combo', { all:true });
      applySkillFollowupDamage(mon, value * (0.35 + dots * 0.08), '🐾', '#fb923c', now);
    }
  } else if(cls === 'druid' && spec === 'resto' && healSkill){
    const st = addSkillAura('d_harmony', { add:1, max:5, duration:15000 });
    if(st >= 5 && classRuntimeReady('spec-druid-bloom', 1800, now)){
      healHeroAmount(Math.floor(state.hero.hpMax * 0.08), '🌿', '#86efac', 'hero', '繁花滋养');
      addTalentShield(Math.floor(state.hero.hpMax * 0.05), true);
      if(companionTargetable()){ const cs = computeCompanionStats(); if(cs){ healCompanionAmount(Math.floor(cs.hpMax * 0.13), '🌺', '#86efac', 'hero', '繁花滋养'); addCompanionBarrier(Math.floor(cs.hpMax * 0.06), '🌺', '#86efac'); } }
      consumeSkillAura('d_harmony', { all:true });
    }
  }
  maybeTriggerSpecTacticalWindow(skillKey, sk, mon, value, ctx, now, 'post');
  if(dmgSkill) triggerMonsterSpecAdaptationPressure(mon, now);
}
function applyClassMechanicAfterSkill(skillKey, sk, mon, value, ctx){
  if(!sk) return;
  const now = ctx?.now || Date.now();
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  const fx = skillFxMeta(skillKey, sk);
  applyCompanionClassSupport(fx, sk, value, now);
  applySpecStanceEffects(skillKey, sk, mon, value, ctx || {});
  applySpecIdentityMechanicAfterSkill(skillKey, sk, mon, value, ctx);
  processSpecSkillChain(skillKey, sk, mon, value, ctx || {});
  processSpecReaction(skillKey, sk, mon, value, ctx || {});
  processSpecCore(skillKey, sk, mon, value, ctx || {});
  processSpecStance(skillKey, sk, ctx || {});
  if(mon && mon.hp > 0 && fx.extraHitPctIfSummon && activeAllySummonCount(now) > 0){
    applySkillFollowupDamage(mon, value * fx.extraHitPctIfSummon, sk.icon || '🐾', '#7dd3fc', now);
  }
  if(cls === 'hunter'){
    if(sk.type === 'summon' || sk.summonCount || /宠物|野兽|杀戮|兽群/.test(sk.name || '')){
      addSkillAura('h_beastBond', { add:1, max:5, duration:15000 });
    }
    if(mon && mon.hp > 0 && activeAllySummonCount(now) > 0 && sk.type === 'dmg' && classRuntimeReady('hunter-pack:' + skillKey, 1800, now)){
      const stacks = skillAuraStacks('h_beastBond');
      if(stacks > 0) applySkillFollowupDamage(mon, value * Math.min(0.45, 0.08 * stacks), '🐾', '#7dd3fc', now);
    }
  } else if(cls === 'warrior'){
    if(spec === 'prot' && (isDefensiveSkill(skillKey, sk) || /盾|壁垒|挑战|雷霆/.test(sk.name || ''))){
      const stacks = addSkillAura('w_block', { add:1, max:5, duration:12000 });
      if(stacks >= 5 && classRuntimeReady('warrior-block-shield', 3500, now)){
        addTalentShield(Math.floor(state.hero.hpMax * 0.045 + state.hero.def * 0.8), true);
        consumeSkillAura('w_block', { all:true });
        showFloat($('hero-emoji'), '🧱盾反护体', '#93c5fd', { variant:'shield', scale:1.04 });
      }
    }
  } else if(cls === 'paladin'){
    if(/审判|十字军|圣光|祝福|圣盾|守护|裁决|正义/.test(sk.name || '')) addSkillAura('pa_bulwark', { add:1, max:5, duration:15000 });
    if((spec === 'holy' || spec === 'prot') && (sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) && classRuntimeReady('paladin-devotion:' + skillKey, 1200, now)){
      const stacks = Math.max(1, skillAuraStacks('pa_bulwark'));
      healHeroAmount(Math.floor(state.hero.hpMax * Math.min(0.08, 0.012 * stacks)), '✨', '#fef3c7', 'hero', '圣光壁垒');
      if(companionTargetable()){
        const st = computeCompanionStats();
        if(st) addCompanionBarrier(Math.floor(st.hpMax * Math.min(0.08, 0.012 * stacks)), '✨', '#fef3c7');
      }
    }
  } else if(cls === 'priest'){
    if(sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) addSkillAura('p_grace', { add:1, max:5, duration:15000 });
    if((spec === 'holy' || spec === 'discipline') && companionTargetable() && (sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) && classRuntimeReady('priest-grace:' + skillKey, 1000, now)){
      const st = computeCompanionStats();
      if(st){
        healCompanionAmount(Math.floor(st.hpMax * 0.045 + (value || 0) * 0.12), sk.icon || '✨', '#fef3c7', 'hero', '恩典');
        addCompanionBarrier(Math.floor(st.hpMax * 0.035), sk.icon || '🛡️', '#fef3c7');
      }
    }
  } else if(cls === 'shaman'){
    if(/闪电|震击|风暴|熔岩|治疗|大地|灵魂|嗜血|风怒/.test(sk.name || '')) addSkillAura('sh_totem', { add:1, max:5, duration:15000 });
    if(spec === 'restoration' && (sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) && companionTargetable() && classRuntimeReady('shaman-totem:' + skillKey, 1200, now)){
      const st = computeCompanionStats();
      if(st){
        healCompanionAmount(Math.floor(st.hpMax * 0.055), sk.icon || '🌊', '#67e8f9', 'hero', '图腾共鸣');
        addCompanionBarrier(Math.floor(st.hpMax * 0.035), '🪬', '#67e8f9');
      }
    }
  } else if(cls === 'druid'){
    if(/月火|星火|愤怒|回春|成长|宁静|树皮|根须|横扫|撕咬/.test(sk.name || '')) addSkillAura('d_harmony', { add:1, max:5, duration:15000 });
    if(spec === 'resto' && (sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) && companionTargetable() && classRuntimeReady('druid-harmony:' + skillKey, 1200, now)){
      const st = computeCompanionStats();
      if(st){
        healCompanionAmount(Math.floor(st.hpMax * 0.06), sk.icon || '🌿', '#86efac', 'hero', '自然调和');
        addCompanionBarrier(Math.floor(st.hpMax * 0.035), '🌿', '#86efac');
      }
    }
  } else if(cls === 'warlock'){
    if(mon && mon.hp > 0 && sk.type === 'dmg' && getMonsterDotCount(mon, now) >= 2 && classRuntimeReady('warlock-agony:' + skillKey, 1600, now)){
      addSkillAura(spec === 'destruction' ? 'wl_ember' : 'wl_shard', { add:1, max:5, duration:12000 });
      if(spec === 'affliction') spreadDotFromMonster(mon, 0.35, 7000);
    }
  } else if(cls === 'mage'){
    if(mon && mon.hp > 0 && sk.type === 'dmg'){
      if(spec === 'fire' && getMonsterDotCount(mon, now) > 0 && classRuntimeReady('mage-heat:' + skillKey, 1400, now)) addSkillAura('m_heat', { add:1, max:5, duration:12000 });
      if(spec === 'frost' && monsterStateActive(mon, 'frozen') && classRuntimeReady('mage-shatter:' + skillKey, 1400, now)) applySkillFollowupDamage(mon, value * 0.18, '🧊', '#93c5fd', now);
    }
  }
}
function applyClassMechanicOnTakeDamage(mon, taken, rawAmount, now){
  if(!(taken > 0)) return;
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  if(cls === 'warrior' && spec === 'prot' && mon && mon.hp > 0){
    const stacks = addSkillAura('w_block', { add:1, max:5, duration:12000 });
    const wallActive = buffActive('shield', now) || buffActive('w_ironwall', now) || buffActive('w_shieldBlock', now);
    const reflectPct = (0.16 + stacks * 0.025) * (wallActive ? 1.45 : 1);
    const reflect = Math.min(mon.hp, Math.floor(taken * reflectPct + state.hero.def * (wallActive ? 0.65 : 0.42)));
    if(reflect > 0 && classRuntimeReady('warrior-prot-reflect', 650, now)){
      mon.hp -= reflect;
      trackDmg('hero', reflect, false, '盾牌反震');
      showMonsterFloat(mon, '🧱' + reflect, '#fbbf24');
    }
    if(stacks >= 5 && classRuntimeReady('warrior-prot-bulwark', 3500, now)){
      addTalentShield(Math.floor(state.hero.hpMax * 0.05 + state.hero.def * 0.8), true);
      consumeSkillAura('w_block', { all:true });
    }
  }
  if(cls === 'paladin' && spec === 'prot' && classRuntimeReady('paladin-prot-recover', 1500, now)){
    const blessed = buffActive('kings', now) || buffActive('sacredShield', now) || buffActive('divine', now) || buffActive('pa_devotion', now);
    const stacks = skillAuraStacks('pa_bulwark');
    if(blessed || stacks > 0){
      healHeroAmount(Math.floor(state.hero.hpMax * Math.min(0.055, 0.012 + stacks * 0.008)), '✨', '#fef3c7', 'hero', '圣光回涌');
      addTalentShield(Math.floor(state.hero.hpMax * Math.min(0.06, 0.015 + stacks * 0.006)), true);
      addSkillAura('pa_bulwark', { add:1, max:5, duration:15000 });
    }
  }
  if(cls === 'priest' && spec === 'discipline'){
    const stacks = addSkillAura('p_grace', { add:1, max:5, duration:15000 });
    if(classRuntimeReady('priest-disc-reactive-shield', 1600, now)){
      addTalentShield(Math.floor(state.hero.hpMax * (0.018 + Math.min(5, stacks) * 0.006)), true);
      if(companionTargetable()){
        const st = computeCompanionStats();
        if(st) addCompanionBarrier(Math.floor(st.hpMax * (0.025 + Math.min(5, stacks) * 0.006)), '⚖️', '#fef3c7');
      }
    }
  }
  if(cls === 'priest' && spec === 'holy' && state.hp > 0 && state.hp <= state.hero.hpMax * 0.45 && classRuntimeReady('priest-holy-desperate-prayer', 9000, now)){
    healHeroAmount(Math.floor(state.hero.hpMax * 0.075), '✨', '#fde68a', 'hero', '守护圣言');
    addSkillAura('p_grace', { add:2, max:5, duration:15000 });
  }
  if(cls === 'shaman' && spec === 'restoration'){
    const stacks = addSkillAura('sh_totem', { add:1, max:5, duration:15000 });
    if(stacks >= 3 && classRuntimeReady('shaman-resto-earth-tide', 2800, now)){
      addTalentShield(Math.floor(state.hero.hpMax * 0.035), true);
      if(companionTargetable()){
        const st = computeCompanionStats();
        if(st) healCompanionAmount(Math.floor(st.hpMax * 0.055), '🌊', '#67e8f9', 'hero', '潮汐守护');
      }
    }
  }
  if(cls === 'druid' && spec === 'resto'){
    const stacks = addSkillAura('d_harmony', { add:1, max:5, duration:15000 });
    if(stacks >= 3 && classRuntimeReady('druid-resto-ironbark-bloom', 3200, now)){
      healHeroAmount(Math.floor(state.hero.hpMax * 0.045), '🌿', '#86efac', 'hero', '树皮新芽');
      addTalentShield(Math.floor(state.hero.hpMax * 0.025), true);
    }
  }
  if(cls === 'warrior' && spec === 'fury' && classRuntimeReady('warrior-fury-painrage', 1800, now)){
    addSkillAura('w_rage', { add:1, max:5, duration:12000 });
  }
}
