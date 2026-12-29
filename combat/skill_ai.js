/* combat/skill_ai.js — 状态与天赋增减伤、自动施法评分与选择 */
function applyMonsterState(mon, stateKey, durMs){
  if(!mon || !stateKey) return;
  if(Array.isArray(stateKey)){
    for(const entry of stateKey){
      if(typeof entry === 'string') applyMonsterState(mon, entry, durMs);
      else if(entry && typeof entry === 'object' && entry.key) applyMonsterState(mon, entry.key, entry.durMs || entry.durationMs || durMs);
    }
    return;
  }
  const now = Date.now();
  if(stateKey === 'sunder'){
    mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + (durMs || 15000));
    return;
  }
  if(stateKey === 'slow'){
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + (durMs || 4500));
    return;
  }
  if(!mon._skillStates) mon._skillStates = {};
  mon._skillStates[stateKey] = now + (durMs || 10000);
}
function talentDamageMult(mon, skillKey){
  let mult = 1;
  for(const fx of talentFxList()){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'executeWindow' && mon && mon.hp > 0 && mon.hp <= mon.hpMax * (fx.threshold || 0.35) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'vsState' && monsterStateActive(mon, fx.state) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'skillAmp' && skillMatches(fx, skillKey) && (!fx.state || monsterStateActive(mon, fx.state)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'whileAura' && (hasTalentAura(fx.auraKey) || (typeof hasSkillAura==='function' && hasSkillAura(fx.auraKey))) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'auraStackAmp' && fx.dmgPctPerStack ){ const st = ensureSpecCoreRuntime(currentSpecCoreForCombat()).stacks || 0; if(st > 0) mult *= 1 + st*fx.dmgPctPerStack/100; }   // 招牌充能层数叠伤
  }
  return mult;
}
function talentTakenMult(mon){
  let mult = 1;
  for(const fx of talentFxList()){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
  }
  return mult;
}
function grantTalentResource(amount){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return;
  state.resource = Math.min(state.resourceMax, state.resource + amount);
  showFloat($('hero-emoji'), '⚡+' + amount, '#fbbf24');
}
function grantNextSkillCrit(count){
  const rt = ensureTalentState();
  rt.flags.nextSkillCrit = (rt.flags.nextSkillCrit || 0) + (count || 1);
  showFloat($('hero-emoji'), '✨必暴', '#fbbf24');
}
function activeArtifactDamageFx(mon, skillKey){
  const out = [];
  for(const fx of (state._artifactFx || [])){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.dmgPct) out.push(fx);
    else if(fx.type === 'executeWindow' && mon && mon.hp > 0 && mon.hp <= mon.hpMax * (fx.threshold || 0.35) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'vsState' && monsterStateActive(mon, fx.state) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'skillAmp' && skillMatches(fx, skillKey) && (!fx.state || monsterStateActive(mon, fx.state)) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) out.push(fx);
  }
  return out;
}
function activeArtifactTakenFx(mon){
  const out = [];
  for(const fx of (state._artifactFx || [])){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.takenPct) out.push(fx);
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && fx.takenPct) out.push(fx);
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && fx.takenPct) out.push(fx);
  }
  return out;
}
function consumeNextSkillCrit(sk){
  if(!sk || sk.type !== 'dmg') return false;
  const rt = ensureTalentState();
  if((rt.flags.nextSkillCrit || 0) <= 0) return false;
  rt.flags.nextSkillCrit -= 1;
  return true;
}
function resetSkillCooldown(skillKey, pct){
  if(!skillKey || !state.skillCooldowns) return;
  const now = Date.now();
  const cur = state.skillCooldowns[skillKey] || 0;
  if(cur <= now) return;
  if(!pct || pct >= 1) delete state.skillCooldowns[skillKey];
  else state.skillCooldowns[skillKey] = Math.max(now, cur - Math.floor((cur - now) * pct));
  markDirty('skills');
}
function spreadDotFromMonster(mon, ratio, dotMs){
  const dots = getMonsterDots(mon);
  if(!mon || dots.length === 0) return;
  const alive = state.currentMonsters.filter(x => x.hp > 0 && x !== mon);
  if(alive.length === 0) return;
  const target = alive[0];
  for(const dot of dots){
    const spread = Math.max(1, Math.floor((dot.dps || 0) * (ratio || 0.5)));
    applyMonsterDot(target, dot.key, spread, dotMs || Math.max(1000, (dot.expire || Date.now()) - Date.now()), { icon: dot.icon, name: dot.name, source: dot.source });
  }
  showMonsterFloat(mon, '☠️蔓延', '#c084fc');
}
function healHeroAmount(amount, icon, color, source, skillLabel){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return { applied:0, overheal:0 };
  amount = Math.max(0, Math.floor(amount * heroDebuffHealMult()));
  if(amount <= 0) return { applied:0, overheal:0 };
  const before = state.hp;
  state.hp = Math.min(state.hero.hpMax, state.hp + amount);
  const applied = state.hp - before;
  const overheal = Math.max(0, amount - applied);
  if(applied > 0) trackHeal(source || 'hero', applied, skillLabel);
  if(applied > 0){
    showFloat($('hero-emoji'), (icon || '') + '+' + applied, color || '#6ee7b7', { variant:'heal', scale:1.06 });
    if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'heal', 240);
    const maxHp = Math.max(1, state.hero.hpMax || 1);
  }
  return { applied, overheal };
}
function normalizeTrackedSkillLabel(skillLabel){
  if(!skillLabel) return '';
  return String(skillLabel)
    .replace(/<[^>]+>/g, '')
    .replace(/^[^A-Za-z0-9\u4e00-\u9fa5]+/u, '')
    .trim();
}
function applyHeroDamage(amount, mon, opts){
  const now = opts?.now || Date.now();
  let amountIn = Math.max(0, Math.floor(amount || 0));
  if(state.heroDebuffs && state.heroDebuffs.brittle && state.heroDebuffs.brittle.expire > now){
    amountIn *= 2;
    delete state.heroDebuffs.brittle;
  }
  const taken = absorbTalentShield(amountIn);
  if(taken <= 0) return 0;
  const defensiveArtifactFx = activeArtifactTakenFx(mon);
  state.hp -= taken;
  const maxHp = Math.max(1, state.hero?.hpMax || 1);
  trackTaken(taken, {
    source: opts?.source || mon?.bossName || mon?.name || '敌人',
    skill: opts?.skillName || opts?.skill || opts?.sourceSkill || '',
    boss: !!mon?.isBoss
  });
  if(state._soulLinkUntil > now && mon && mon.hp > 0){
    const healBack = Math.max(1, Math.floor(taken * 0.25));
    mon.hp = Math.min(mon.hpMax, mon.hp + healBack);
    showMonsterFloat(mon, '🔗+' + healBack, '#a78bfa');
  }
  if(opts?.show !== false){
    const text = typeof opts?.label === 'function' ? opts.label(taken) : (opts?.label || ('-' + taken));
    showFloat($('hero-emoji'), text, opts?.color || '#ff7a7a', {
      variant: opts?.variant || ((mon?.isBoss || taken >= state.hero.hpMax * 0.12) ? 'boss' : 'hit'),
      scale: mon?.isBoss ? 1.08 : 1
    });
  }
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), (mon?.isBoss || taken >= state.hero.hpMax * 0.12) ? 'danger' : 'hit', mon?.isBoss ? 300 : 220);
  return taken;
}
function talentProcKey(fx, suffix){
  return [fx.key || fx.talentKey || fx.name || fx.aura || fx.type, suffix || 'base'].join(':');
}
function skillAiMeta(skillKey, sk){ return (sk && sk.ai) || {}; }
function stateRequirementMet(mon, req){
  if(!req) return true;
  if(Array.isArray(req)) return req.some(x => monsterStateActive(mon, x));
  return monsterStateActive(mon, req);
}
/* 循环优先级: 核心资源没满先攒,满了就放终结技 */
function specCoreSkillScore(skillKey, sk, ctx){
  const sys = currentSpecCoreForCombat();
  if(!sys || !sk) return 0;
  const stacks = ensureSpecCoreRuntime(sys, ctx.now).stacks || 0;
  const full = stacks >= (sys.threshold || sys.max || 6);
  const text = skillTextForReaction(skillKey, sk, {});
  if(coreRegexMatches(sys.spender, text)) return full ? 60 : -8;
  if(coreRegexMatches(sys.generator, text)) return full ? 0 : 18;
  return 0;
}
function autoSkillScore(skillKey, sk, mon, ctx){
  const ai = skillAiMeta(skillKey, sk);
  const summonSkill = sk.type === 'summon' || sk.summonCount;
  const tag = ai.priorityTag || (summonSkill ? 'summon' : 'builder');
  const base = { heal:120, defBuff:110, buff:80, summon:88, setup:78, spender:86, execute:92, aoe:74, dot:72, strike:56, builder:40 }[tag] || 40;
  const dotCount = getMonsterDotCount(mon, ctx.now);
  if(sk.type === 'buff' && sk.buff && state.buffs[sk.buff] > ctx.now) return null;
  if(summonSkill && !canSummonAllies(sk, 'hero', ctx.now)) return null;
  if(ai.useIfBuffMissing && state.buffs[ai.useIfBuffMissing] > ctx.now) return null;
  if(ai.useIfBuffActive && !buffActive(ai.useIfBuffActive, ctx.now)) return null;
  if(ai.onlyOnBoss && !mon.isBoss) return null;
  if(ai.minEnemies && ctx.aliveN < ai.minEnemies) return null;
  if(ai.useIfSelfHpBelow && ctx.hpFrac > ai.useIfSelfHpBelow) return null;
  if(sk.type === 'heal' && !ai.useIfSelfHpBelow && ctx.hpFrac > 0.75) return null;
  if(ai.useIfTargetHpBelow && ctx.targetHpFrac > ai.useIfTargetHpBelow) return null;
  if(ai.avoidIfTargetHpBelow && ctx.targetHpFrac <= ai.avoidIfTargetHpBelow) return null;
  if(ai.useIfTargetHas && !stateRequirementMet(mon, ai.useIfTargetHas)) return null;
  if(ai.useIfTargetMissing && stateRequirementMet(mon, ai.useIfTargetMissing)) return null;
  if(ai.useIfDotCountAtLeast && dotCount < ai.useIfDotCountAtLeast) return null;
  if(ai.useIfDotCountBelow !== undefined && dotCount >= ai.useIfDotCountBelow) return null;
  if(ai.useIfTargetDotKeyPresent && !monsterHasDotKey(mon, ai.useIfTargetDotKeyPresent, ctx.now)) return null;
  if(ai.useIfTargetDotKeyMissing && monsterHasDotKey(mon, ai.useIfTargetDotKeyMissing, ctx.now)) return null;

  let score = base;
  if(mon.isBoss && ai.preferOnBoss) score += 18;
  if(tag === 'heal') score += Math.round((1 - ctx.hpFrac) * 120);
  if(tag === 'defBuff') score += Math.round((1 - ctx.hpFrac) * 105);
  if(tag === 'execute') score += Math.round((1 - ctx.targetHpFrac) * 70);
  if(tag === 'summon'){
    score += (2 - Math.min(2, allySummonOwnerCount('hero', ctx.now))) * 18;
    if(mon.isBoss) score += 16;
    if(ctx.targetHpFrac < 0.2 && !mon.isBoss) score -= 14;
  }
  if(tag === 'setup' && ai.useIfTargetMissing) score += 16;
  if(tag === 'dot' && ai.useIfTargetMissing) score += 12;
  if(tag === 'dot' && ai.useIfTargetDotKeyMissing) score += 12;
  if(tag === 'spender' && ai.useIfTargetHas) score += 16;
  if(tag === 'spender' && ai.useIfTargetDotKeyPresent) score += 16;
  if(tag === 'spender' && ai.useIfDotCountAtLeast) score += dotCount * 8;
  if(tag === 'aoe') score += Math.min(18, ctx.aliveN * 6);
  score += specCoreSkillScore(skillKey, sk, ctx);
  if((sk.mul || 0) >= 6 && mon.isBoss) score += 8;
  if(sk.castTime >= 2 && !mon.isBoss && ctx.targetHpFrac < 0.2) score -= 12;
  if((skillAiMeta(skillKey, sk).priorityTag === 'buff') && ctx.targetHpFrac < 0.35 && !mon.isBoss) score -= 8;
  return score;
}
function autoCastSkillEntries(cls){
  if(!cls || !cls.skills) return [];
  return Object.entries(cls.skills)
    .filter(([skillKey, sk]) => !!state.unlockedSkills[skillKey] && sk && sk.type !== 'passive' && (typeof isSkillAllowedForCurrentSpec !== 'function' || isSkillAllowedForCurrentSpec(skillKey)))
    .sort((a, b) => {
      const la = Number.isFinite(a[1]?.unlockLvl) ? a[1].unlockLvl : 9999;
      const lb = Number.isFinite(b[1]?.unlockLvl) ? b[1].unlockLvl : 9999;
      if (la !== lb) return la - lb;
      return 0;
    });
}
function autoSkillConfig(){
  if(!state.autoSkillConfig) state.autoSkillConfig = { damage:true, burst:true, buff:true, interrupt:false };
  return state.autoSkillConfig;
}
function autoSkillKindEnabled(kind){
  const cfg = autoSkillConfig();
  return cfg[kind] !== false;
}
function autoSkillKind(skillKey, sk){
  if(!sk) return 'damage';
  if(sk.type === 'interrupt') return 'interrupt';
  const ai = skillAiMeta(skillKey, sk);
  const tag = ai.priorityTag || '';
  if(sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) return 'buff';
  if(sk.type === 'buff'){
    const text = `${sk.name || ''} ${sk.desc || ''}`;
    if(tag === 'buff' && /爆发|鲁莽|燃烧|嗜血|狂暴|复仇|黑暗灵魂|杀戮命令|天神下凡|暗影形态/.test(text)) return 'burst';
    return 'buff';
  }
  if(sk.type === 'summon' || sk.summonCount) return 'burst';
  if(sk.type === 'dmg'){
    if(tag === 'execute' || tag === 'spender' || tag === 'aoe') return 'burst';
    if((sk.mul || 0) >= 5 || sk.alwaysCrit || (sk.cd || 0) >= 12) return 'burst';
    return 'damage';
  }
  return 'damage';
}
function autoSkillAllowed(skillKey, sk){
  return autoSkillKindEnabled(autoSkillKind(skillKey, sk));
}
function autoInterruptCandidateRank(skillKey, sk, order){
  if(!sk) return null;
  if(sk.type === 'interrupt') return { skillKey, sk, order, priority:0 };
  if(sk.interruptCast && getCastTime(sk) <= 0) return { skillKey, sk, order, priority:1 };
  return null;
}
function tryAutoInterrupt(autoSkills, now){
  if(!bossCasting || !autoSkillKindEnabled('interrupt')) return false;
  if(bossCasting.interruptPolicy === 'none') return false;
  const ready = [];
  for(let order = 0; order < autoSkills.length; order++){
    const [skKey, sk] = autoSkills[order];
    const candidate = autoInterruptCandidateRank(skKey, sk, order);
    if(!candidate) continue;
    if(state.skillCooldowns[skKey] && state.skillCooldowns[skKey] > now) continue;
    let cost = sk.mp || 0;
    if(state.hero.costReduction > 0) cost = Math.max(1, Math.floor(cost * (1 - state.hero.costReduction / 100)));
    if(state.resource < cost) continue;
    ready.push({ ...candidate, cost, cd:sk.cd || 0 });
  }
  if(!ready.length) return false;
  ready.sort((a, b) => a.priority - b.priority || a.cd - b.cd || a.cost - b.cost || a.order - b.order);
  castSkill(ready[0].skillKey, false);
  return true;
}
function shouldSkipAutoDamageForInterruptReserve(skillKey, sk){
  if(!sk?.interruptCast || !autoSkillKindEnabled('interrupt')) return false;
  if(getCastTime(sk) > 0) return false;
  const now = Date.now();
  if(!bossCasting || bossCasting.interruptPolicy === 'none') return false;
  if(state.skillCooldowns[skillKey] && state.skillCooldowns[skillKey] > now) return false;
  const duration = Math.max(1, bossCasting.duration || 1);
  const elapsed = Math.max(0, now - (bossCasting.startTime || now));
  const remainFrac = Math.max(0, (duration - elapsed) / duration);
  const highValue = bossCasting.interruptPolicy === 'hard' || bossCasting._empowered || bossCasting.threat === 'high' || bossCasting.threat === 'extreme';
  return highValue && remainFrac > 0.28;
}
function runTalentAction(fx, mon, value, ctx, now){
  const artifactTarget = (fx.healPct || fx.shieldPct || fx.type === 'afterHeal' || fx.type === 'lowHp') ? 'hero' : 'monster';
  if(fx.aura) addTalentAura(fx.aura, true);
  if(fx.grantCharge){
    addSpecCoreStacks(currentSpecCoreForCombat(), fx.grantCharge.add || 1, '', now);
  }
  if(fx.resource) grantTalentResource(fx.resource);
  if(fx.healPct) healHeroAmount(Math.floor(state.hero.hpMax * fx.healPct), fx.healIcon || '💚', '#6ee7b7');
  if(fx.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * fx.shieldPct), true);
  if(fx.nextSkillCrit) grantNextSkillCrit(fx.nextSkillCrit);
  if(fx.extraHitMul && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraHitMul));
    extra = absorbMonsterBarrier(mon, extra, fx.icon || '🛡️').remaining;
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){
      mon.hp -= extra;
      trackDmg('hero', extra);
      showMonsterFloat(mon, (fx.extraHitIcon || '⚔️') + '-' + extra, '#fbbf24');
    }
  }
  if(fx.applyDotPct && mon && mon.hp > 0){
    const dot = Math.max(1, Math.floor((value || state.hero.atk) * fx.applyDotPct * (1 + (state.hero.dotBonus || 0)/100)));
    applyMonsterDot(mon, 'talent:' + talentProcKey(fx, 'dot'), dot, fx.dotMs || 5000, { icon: fx.dotIcon || '☠️', name: fx.dotName || '天赋持续伤害', source: fx.name || fx.key || 'talent' });
    showMonsterFloat(mon, fx.dotIcon || '☠️', '#c084fc');
  }
  if(fx.spreadDotPct) spreadDotFromMonster(mon, fx.spreadDotPct, fx.dotMs || 5000);
  if(fx.resetSkill) resetSkillCooldown(fx.resetSkill, fx.resetPct || 1);
  // 套装触发效果
  if(fx.auraKey && typeof applySetAura === 'function') applySetAura(fx.auraKey);
  if(fx.extraDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '🛡️⚔️-' + extra, '#fbbf24'); }
  }
  if(fx.holyDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.holyDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '✨-' + extra, '#fbbf24'); }
  }
  if(fx.extraHitPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraHitPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '👊-' + extra, '#fbbf24'); }
  }
  if(fx.chainDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.chainDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '⚡-' + extra, '#fbbf24'); }
  }
  if(fx.nextCrit && typeof grantNextSkillCrit === 'function') grantNextSkillCrit(fx.nextCrit);
  if(fx.dotPct && mon && mon.hp > 0 && typeof applyMonsterDot === 'function'){
    const dot = Math.max(1, Math.floor((value || state.hero.atk) * fx.dotPct * (1 + (state.hero.dotBonus || 0)/100)));
    applyMonsterDot(mon, 'set:' + (fx._setKey || 'dot'), dot, fx.dotMs || 5000, { icon:'☠️', name:'套装毒伤', source:'set' });
  }
}
function processTalentOnCrit(mon, value, ctx){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'onCrit') continue;
    if(!skillMatches(fx, ctx?.skillKey)) continue;
    if(fx.state && !monsterStateActive(mon, fx.state)) continue;
    if(fx.chance && Math.random() * 100 > fx.chance) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'crit'), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, value, ctx, now);
  }
}
function processTalentOnKill(mon){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'onKill') continue;
    if(fx.requireDot && !monsterStateActive(mon, 'dot')) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'kill'), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, getMonsterDotDps(mon, now) || state.hero.atk, { mon }, now);
  }
}
function processTalentLowHp(mon, now){
  const hpPct = state.hp / Math.max(1, state.hero.hpMax);
  for(const fx of talentFxList()){
    if(fx.type !== 'lowHp') continue;
    if(hpPct > (fx.threshold || 0.35)) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'lowhp'), fx.cooldown || 30000, now)) continue;
    runTalentAction(fx, mon, state.hero.hpMax, { mon }, now);
  }
}
function processTalentAfterSkill(skillKey, sk, mon, value, ctx){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'afterSkill') continue;
    if(!skillMatches(fx, skillKey)) continue;
    if(fx.state && !monsterStateActive(mon, fx.state)) continue;
    if(fx.chance && Math.random() * 100 > fx.chance) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'skill:' + skillKey), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, value, Object.assign({ skillKey, sk }, ctx || {}), now);
  }
}
function processTalentAfterHeal(skillKey, amount, overheal){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'afterHeal') continue;
    if(!skillMatches(fx, skillKey)) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'heal:' + skillKey), fx.cooldown || 0, now)) continue;
    if(fx.overhealShieldPct && overheal > 0) addTalentShield(Math.floor(overheal * fx.overhealShieldPct), true);
    runTalentAction(fx, null, amount, { skillKey, overheal }, now);
  }
}
