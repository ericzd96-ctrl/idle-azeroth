/* combat/companion_combat.js — 随从战斗行为、抽取、升星与觉醒 */
/* 随从当前可否被怪攻击:出战、存活、未阵亡 */
function companionTargetable(){return !!getActiveCompanion()&&(state._compHp||0)>0&&!compDowned();}
function companionSkillTarget(sk){
  if(sk?.healTarget) return sk.healTarget;
  if(sk?.buffTarget) return sk.buffTarget;
  return 'smart';
}
function companionIntentState(st, tpl, mon, now){
  if(!st || !tpl) return { key:'idle', label:'待命', icon:'…', desc:'暂无出战随从' };
  const heroFrac = state.hp / Math.max(1, state.hero.hpMax || 1);
  const compFrac = (state._compHp || 0) / Math.max(1, st.hpMax || 1);
  if(compDowned()) return { key:'down', label:'倒下', icon:'💫', desc:'等待复活后继续参战' };
  if(tpl.role === 'heal' && (heroFrac < 0.62 || compFrac < 0.55)) return { key:'rescue', label:'救场', icon:'💚', desc:'优先治疗、护盾或净化' };
  if(tpl.role === 'tank' && (heroFrac < 0.70 || compFrac < 0.72 || companionTacticKey() === 'guard')) return { key:'guard', label:'护卫', icon:'🛡️', desc:'提高吸仇恨并准备替主角承伤' };
  if(mon && mon.hp > 0 && mon.hp <= mon.hpMax * 0.35) return { key:'execute', label:'终结', icon:'⚔️', desc:'优先斩杀与爆发技能' };
  if(mon && ((mon.slowUntil||0)>now || (mon.sunderUntil||0)>now || getMonsterDotCount(mon, now)>0 || monsterStateCount(mon, now)>0)) return { key:'exploit', label:'追击', icon:'🎯', desc:'利用减速、破甲、持续伤害或标记追击' };
  const ready = (st.skills || []).filter((sk, i) => (compSkillCd[i] || 0) <= now).sort((a,b)=>companionSkillPriority(b,st,mon,now)-companionSkillPriority(a,st,mon,now))[0];
  if(ready) return { key:'ready', label:ready.name || '技能', icon:ready.icon || '✨', desc:companionSkillTarget(ready)==='hero'?'准备支援主角':'准备释放随从技能' };
  return { key:'attack', label:'压制', icon:tpl.emoji || '🐾', desc:'普攻压制当前目标' };
}
function companionIntentUiState(now){
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  const st = computeCompanionStats();
  const mon = state.currentMonsters && state.currentMonsters[0];
  const intent = companionIntentState(st, tpl, mon, now || Date.now());
  return Object.assign({}, intent, { target:mon?.name || '', tactic:companionTacticMeta().label || '均衡' });
}
function companionCoordinateLeftMs(now){ return Math.max(0, (state._compCoordinateUntil || 0) - (now || Date.now())); }
function companionCoordinateUiState(now){
  const left = companionCoordinateLeftMs(now || Date.now());
  return { icon:'🤝', name:'协同追击', leftMs:left, ready:left<=0, cdMs:COMPANION_COORDINATE_CD_MS, desc:'主角造成关键命中、暴击、控制或标记时，随从按定位追加一次追击、护盾或治疗。' };
}
function companionCoordinateTrigger(mon, dmgDone, opts){
  const now = opts?.now || Date.now();
  if(!mon || mon.hp <= 0 || !(dmgDone > 0) || companionCoordinateLeftMs(now) > 0 || !companionTargetable()) return false;
  const comp = getActiveCompanion(); const tpl = comp && COMPANIONS.find(c=>c.key===comp.key); const st = computeCompanionStats();
  if(!tpl || !st) return false;
  const meaningful = !!(opts?.crit || opts?.skill || opts?.state || opts?.control || mon.hp <= mon.hpMax * 0.38 || getMonsterDotCount(mon, now)>0 || (mon.sunderUntil||0)>now || (mon.slowUntil||0)>now || monsterStateCount(mon, now)>0);
  if(!meaningful && Math.random() > 0.32) return false;
  let fired = false;
  let label = '协同追击';
  if(tpl.role === 'heal'){
    const danger = state.hp < state.hero.hpMax * 0.82;
    const heal = Math.floor(state.hero.hpMax * (danger ? 0.045 : 0.026) * companionTacticHealMult());
    const hr = healHeroAmount(heal, '🤝', '#6ee7b7', 'comp', label);
    if(danger) addTalentShield(Math.floor(state.hero.hpMax * 0.024 * companionTacticShieldMult()), true, 9000);
    fired = hr.applied > 0 || danger;
  }else if(tpl.role === 'tank'){
    const shield = Math.floor(state.hero.hpMax * 0.032 * companionTacticShieldMult());
    addTalentShield(shield, false, 9000);
    state._compGuardUntil = Math.max(state._compGuardUntil || 0, now + 4500);
    fired = shield > 0;
  }else{
    const bonus = (opts?.crit ? 0.34 : 0.22) + (mon.hp <= mon.hpMax * 0.35 ? 0.16 : 0);
    const raw = st.atk * (1.00 + bonus) * companionTacticDmgMult();
    const dd = calcDmg(raw, monArmor(mon), st.crit + (opts?.crit ? 8 : 0), st.critd + 12, false, mon.lvl, state.hero.lvl, { tightVar:true });
    const cap = Math.max(1, Math.floor(mon.hpMax * (mon.isBoss ? 0.045 : 0.075)));
    const dealt = absorbMonsterBarrier(mon, Math.min(dd.dmg, cap), '🤝').remaining;
    if(dealt > 0){ mon.hp -= dealt; trackDmg('comp', dealt, dd.crit, label); showMonsterFloat(mon, '🤝-' + dealt, '#7dd3fc', allySideFloatOpts({ variant:dd.crit?'crit':'comp', scale:dd.crit?1.12:1.05, important:true })); fired = true; }
  }
  if(!fired) return false;
  state._compCoordinateUntil = now + COMPANION_COORDINATE_CD_MS;
  state._compCoordinateLastAt = now;
  log(`${tpl.emoji || '🐾'} ${tpl.name} 响应你的攻击，触发${label}`,'good');
  markDirty('stage','companion','hero');
  return true;
}
function companionSkillPriority(sk, st, mon, now){
  const heroFrac = state.hp / Math.max(1, state.hero.hpMax || 1);
  const compFrac = (state._compHp || 0) / Math.max(1, st.hpMax || 1);
  const targetMode = companionSkillTarget(sk);
  const comp = getActiveCompanion();
  const summonSkill = sk.type === 'summon' || sk.summonCount;
  let score = 0;
  if(summonSkill){
    const ownerId = comp ? `comp:${comp.key}` : 'companion';
    if(!canSummonAllies(sk, ownerId, now)) return -999;
    score = 132 + (sk.summonCount || 1) * 20;
    if(mon?.isBoss) score += 18;
    if(st.role === 'dps') score += 8;
    if(st.role === 'tank') score += 12;
    if(sk.healPct || sk.shieldPct || sk.buff) score += 20;
    if(companionTacticKey() === 'assault') score += 12;
    if(companionTacticKey() === 'support' && (sk.healPct || sk.shieldPct || sk.buff)) score += 18;
    return score;
  }
  if(sk.type === 'heal'){
    const targetFrac = targetMode === 'companion' ? compFrac : targetMode === 'hero' ? heroFrac : Math.min(heroFrac, compFrac);
    score = 180 + (1 - targetFrac) * 200 + ((sk.heal || 0) + (sk.healPct || 0)) * 120 + (sk.cleanse ? 26 : 0) + (sk.shieldPct ? 18 : 0);
    if(targetFrac > 0.92) score -= 90;
    if(st.role === 'heal') score += 25;
    if(companionTacticKey() === 'support') score += 42;
    if(companionTacticKey() === 'guard' && targetMode !== 'hero') score += 20;
    if(companionTacticKey() === 'assault' && targetFrac > 0.55) score -= 36;
    return score;
  }
  if(sk.type === 'buff'){
    const buffKey = sk.buff;
    const targetHero = targetMode === 'hero';
    const active = buffKey ? (targetHero ? ((state.buffs?.[buffKey] || 0) > now) : companionBuffActive(buffKey, now)) : false;
    score = 110 + ((sk.duration || 0) / 1000) + (sk.shieldPct ? 24 : 0) + (sk.healPct ? 20 : 0) + (sk.cleanse ? 32 : 0);
    if(active) score -= 120;
    if(st.role === 'tank' && !targetHero && compFrac < 0.8) score += 30;
    if(st.role === 'heal' && targetHero && heroFrac < 0.8) score += 25;
    if(st.role === 'dps' && !targetHero && mon?.isBoss) score += 18;
    if(targetMode === 'both') score += 14;
    if(companionTacticKey() === 'support') score += 34;
    if(companionTacticKey() === 'guard' && !targetHero) score += 24;
    if(companionTacticKey() === 'assault' && !(sk.buff && (sk.buff === 'battleShout' || sk.buff === 'bestial' || sk.buff === 'shadowstep'))) score -= 20;
    return score;
  }
  score = (sk.mul || 1) * 18 + (sk.alwaysCrit ? 18 : 0);
  if(sk.dot && !(mon?._dots && Object.keys(mon._dots).length)) score += 16;
  if(sk.dotPct && getMonsterDotCount(mon, now) === 0) score += 16;
  if(sk.slow && !(mon?.slowUntil > now)) score += 10;
  if((sk.debuff === 'sunder' || /破甲/.test(sk.name || '')) && !(mon?.sunderUntil > now)) score += 16;
  if(sk.stun && !(mon?.stunUntil > now)) score += 8;
  if(sk.stateKey && !monsterStateActive(mon, sk.stateKey)) score += 14;
  if(sk.bonusVsDot && getMonsterDotCount(mon, now) > 0) score += 18;
  if(sk.bonusVsSlow && mon?.slowUntil > now) score += 16;
  if(sk.bonusVsSunder && mon?.sunderUntil > now) score += 18;
  if(sk.bonusVsState && monsterStateActive(mon, sk.bonusVsState)) score += 18;
  if(sk.bonusVsBoss && mon?.isBoss) score += 18;
  if(sk.splashPct || sk.aoePct) score += state.currentMonsters.filter(x=>x.hp>0).length >= 3 ? 18 : -6;
  if(mon?.isBoss) score += 10;
  if(mon && mon.hp > 0 && mon.hp <= mon.hpMax * (sk.executeThreshold || 0.35)) score += (sk.executeBonus ? 22 : (sk.alwaysCrit ? 12 : 6));
  if(companionTacticKey() === 'assault') score += 36;
  if(companionTacticKey() === 'guard' && (sk.stun || sk.slow || sk.debuff === 'sunder' || /破甲/.test(sk.name || ''))) score += 12;
  if(companionTacticKey() === 'support') score -= 18;
  if(st.role === 'tank' && (sk.stun || sk.slow || sk.debuff === 'sunder')) score += 18;
  if(st.role === 'dps' && mon && mon.hp > 0 && mon.hp <= mon.hpMax * 0.38) score += 22;
  if(st.role === 'heal' && (sk.heal || sk.healPct || sk.shieldPct)) score += 10;
  return score;
}
function companionReactionDesc(key){
  return '主角或随从低血量时，随从进行一次小额治疗和护盾支援。';
}
function companionReactionTrigger(now, st, tpl, mon){
  if(!st || !tpl || !mon || mon.hp <= 0 || companionReactionLeftMs(now) > 0) return false;
  const key = companionTacticKey();
  const meta = companionTacticMeta(key);
  const heroMax = Math.max(1, state.hero.hpMax || 1);
  const heroFrac = state.hp / heroMax;
  const compMax = Math.max(1, st.hpMax || 1);
  const compFrac = (state._compHp || 0) / compMax;
  let fired = false;
  const name = meta.reaction || '战友反应';
  const icon = meta.icon || tpl.emoji || '🐾';
  if(key === 'assault'){
    const executeLine = mon.isBoss ? 0.55 : 0.40;
    if(mon.hp <= mon.hpMax * executeLine){
      const raw = st.atk * (mon.isBoss ? 2.2 : 2.55) * companionTacticDmgMult();
      const dd = calcDmg(raw, monArmor(mon), st.crit + 10, st.critd + 20, mon.hp <= mon.hpMax * 0.22, mon.lvl, state.hero.lvl, { tightVar:true });
      const capPct = mon.hp <= mon.hpMax * 0.22 ? (mon.isBoss ? 0.12 : 0.20) : (mon.isBoss ? 0.08 : 0.14);
      const capped = Math.min(dd.dmg, Math.max(1, Math.floor(mon.hpMax * capPct)));
      const dealt = absorbMonsterBarrier(mon, capped, icon).remaining;
      if(dealt > 0){
        mon.hp -= dealt;
        trackDmg('comp', dealt, dd.crit, name);
        showMonsterFloat(mon, icon + '-' + dealt, '#fbbf24', allySideFloatOpts({ variant:dd.crit ? 'crit' : 'comp', scale:dd.crit ? 1.16 : 1.08, important:true }));
        fired = true;
      }
    }
  }else if(key === 'guard'){
    if(heroFrac <= 0.50 || compFrac <= 0.46){
      const heroShield = Math.floor(heroMax * 0.065 * companionTacticShieldMult());
      const compShield = Math.floor(compMax * 0.10 * companionTacticShieldMult());
      if(heroShield > 0) addTalentShield(heroShield, false, 12000);
      if(compShield > 0) addCompanionBarrier(compShield, icon, '#93c5fd');
      fired = heroShield > 0 || compShield > 0;
    }
  }else if(key === 'support'){
    const hasDebuff = !!(state.heroDebuffs && Object.values(state.heroDebuffs).some(d => d && d.expire > now));
    if(heroFrac <= 0.60 || hasDebuff){
      const amount = Math.floor(heroMax * 0.075 * companionTacticHealMult());
      const hr = healHeroAmount(amount, icon, '#6ee7b7', 'comp', name);
      const cleansed = hasDebuff && clearDebuffGroup('hero');
      fired = (hr.applied > 0) || cleansed;
      if(cleansed) showFloat($('hero-emoji'), icon + '净化', '#93c5fd', { variant:'heal', scale:1.04 });
    }
  }else if(heroFrac <= 0.42 || compFrac <= 0.42){
    let applied = 0;
    if(heroFrac <= compFrac){
      applied += healHeroAmount(Math.floor(heroMax * 0.035), icon, '#6ee7b7', 'comp', name).applied;
      applied += addTalentShield(Math.floor(heroMax * 0.035), false, 10000);
    }else{
      applied += healCompanionAmount(Math.floor(compMax * 0.045), icon, '#6ee7b7', 'comp', name).applied;
      applied += addCompanionBarrier(Math.floor(compMax * 0.045), icon, '#93c5fd');
    }
    fired = applied > 0;
  }
  if(!fired) return false;
  state._compReactionUntil = now + COMPANION_REACTION_CD_MS;
  state._compReactionLastAt = now;
  state._compReactionName = name;
  log(`${tpl.emoji || icon} ${tpl.name} 触发战友反应「${name}」`,'good');
  markDirty('stage','companion','hero');
  return true;
}
function companionResonanceTrigger(now, st, tpl, mon){
  if(!st || !tpl || !mon || mon.hp <= 0 || companionResonanceLeftMs(now) > 0) return false;
  const info = companionResonanceInfo(tpl);
  const rank = info.rank || 0;
  if(rank <= 0) return false;
  const role = tpl.role || 'dps';
  let fired = false;
  if(role === 'tank'){
    const heroShield = Math.floor((state.hero.hpMax || 1) * (0.026 + rank * 0.012) * companionTacticShieldMult());
    const compShield = Math.floor((st.hpMax || 1) * (0.040 + rank * 0.015) * companionTacticShieldMult());
    if(heroShield > 0) addTalentShield(heroShield, false, 12000);
    if(compShield > 0) addCompanionBarrier(compShield, '⚜️', '#fcd34d');
    fired = heroShield > 0 || compShield > 0;
  }else if(role === 'heal'){
    const heal = Math.floor((state.hero.hpMax || 1) * (0.030 + rank * 0.012) * companionTacticHealMult());
    const shield = Math.floor((state.hero.hpMax || 1) * (0.018 + rank * 0.008) * companionTacticShieldMult());
    const hr = healHeroAmount(heal, '⚜️', '#6ee7b7', 'comp', info.name);
    if(shield > 0) addTalentShield(shield, true, 10000);
    fired = hr.applied > 0 || shield > 0;
  }else{
    const raw = st.atk * (1.20 + rank * 0.32) * companionTacticDmgMult();
    const dd = calcDmg(raw, monArmor(mon), st.crit + rank * 4, st.critd + rank * 8, false, mon.lvl, state.hero.lvl, { tightVar:true });
    const capPct = (mon.isBoss ? 0.026 : 0.040) + rank * (mon.isBoss ? 0.012 : 0.016);
    const capped = Math.min(dd.dmg, Math.max(1, Math.floor(mon.hpMax * capPct)));
    const dealt = absorbMonsterBarrier(mon, capped, '⚜️').remaining;
    if(dealt > 0){
      mon.hp -= dealt;
      trackDmg('comp', dealt, dd.crit, info.name);
      showMonsterFloat(mon, '⚜️-' + dealt, '#fcd34d', allySideFloatOpts({ variant:dd.crit ? 'crit' : 'comp', scale:dd.crit ? 1.14 : 1.06, important:true }));
      fired = true;
    }
  }
  if(!fired) return false;
  state._compResonanceUntil = now + COMPANION_RESONANCE_CD_MS;
  state._compResonanceLastAt = now;
  state._compResonanceName = info.name;
  log(`⚜️ ${tpl.name} 触发${info.name}: ${info.bondNames}`,'good');
  markDirty('stage','companion','hero');
  return true;
}
function companionCombatSpecialDesc(key){
  const spec = companionCombatSpecial(key);
  return spec ? `${spec.name}:${spec.desc}` : '';
}
function companionCombatSpecialUiState(now){
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  if(!tpl) return null;
  const spec = companionCombatSpecial(tpl.key);
  if(!spec) return null;
  const until = (state._compSpecialCd && state._compSpecialCd[tpl.key]) || 0;
  return { icon:spec.icon || '🌟', name:spec.name || '专属战斗', desc:companionCombatSpecialDesc(tpl.key), leftMs:Math.max(0, until - (now || Date.now())), ready:until <= (now || Date.now()), recent:(state._compSpecialLastAt || 0) > (now || Date.now()) - 1800 };
}
function companionSpecialReady(key, now, cdMs){
  if(!state._compSpecialCd) state._compSpecialCd = {};
  if((state._compSpecialCd[key] || 0) > now) return false;
  state._compSpecialCd[key] = now + cdMs;
  state._compSpecialLastAt = now;
  return true;
}
function companionSpecialCooldownMs(tpl, comp, support){
  const spec = companionCombatSpecial(tpl?.key);
  if(!spec) return 999999;
  const veteran = companionVeteranInfo(tpl, comp);
  const mult = (veteran?.cdMult || 1) * companionUniqueCooldownMult(tpl, support) * (support ? 1.25 : 1);
  return Math.max(10000, Math.floor((spec.cd || 30000) * mult));
}
function companionSpecialShouldTrigger(spec, tpl, mon, now, support){
  if(!spec || !tpl || !mon || mon.hp <= 0) return false;
  const heroFrac = state.hp / Math.max(1, state.hero.hpMax || 1);
  const targetLow = mon.hp <= mon.hpMax * 0.35;
  const hasDebuff = !!(state.heroDebuffs && Object.values(state.heroDebuffs).some(d => d && d.expire > now));
  const multi = (state.currentMonsters || []).filter(x => x && x.hp > 0).length >= 2;
  if(spec.type === 'guard') return heroFrac < (support ? 0.66 : 0.74) || mon.isBoss || companionTacticKey() === 'guard';
  if(spec.type === 'barrier') return heroFrac < 0.82 || hasDebuff || mon.isBoss;
  if(spec.type === 'rescue') return heroFrac < (tpl.key === 'anduin' ? 0.34 : 0.54) || hasDebuff;
  if(spec.type === 'cleanse') return hasDebuff || heroFrac < 0.76;
  if(spec.type === 'execute') return targetLow || mon.isBoss || monsterStateCount(mon, now) > 0 || getMonsterDotCount(mon, now) > 0;
  if(spec.type === 'mark') return mon.isBoss || targetLow || !monsterStateActive(mon, `compMark:${tpl.key}`);
  if(spec.type === 'control') return mon.isBoss || !(mon.stunUntil > now) || !(mon.slowUntil > now);
  if(spec.type === 'aoe') return multi || mon.isBoss;
  if(spec.type === 'dot') return mon.isBoss || targetLow || getMonsterDotCount(mon, now) < 2;
  if(spec.type === 'summon') return multi || mon.isBoss || targetLow;
  if(spec.type === 'tempo') return mon.isBoss || companionCoordinateLeftMs(now) > 2500 || targetLow;
  return mon.isBoss || targetLow;
}
function dealCompanionSpecialDamage(mon, st, tpl, spec, now, mult, capPct, opts){
  if(!mon || !st || !spec) return 0;
  const dd = calcDmg(st.atk * (mult || 1) * companionTacticDmgMult(), monArmor(mon), st.crit + (opts?.critAdd || 0), st.critd + (opts?.critdAdd || 0), !!opts?.forceCrit, mon.lvl, state.hero.lvl, { tightVar:true });
  const cap = Math.max(1, Math.floor(mon.hpMax * (capPct || (mon.isBoss ? 0.05 : 0.08))));
  const dealt = absorbMonsterBarrier(mon, Math.min(dd.dmg, cap), spec.icon || tpl.emoji || '🌟').remaining;
  if(dealt > 0){
    mon.hp -= dealt;
    trackDmg('comp', dealt, dd.crit, spec.name);
    showMonsterFloat(mon, (spec.icon || tpl.emoji || '🌟') + '-' + dealt, opts?.color || '#fbbf24', allySideFloatOpts({ variant:dd.crit ? 'crit' : 'comp', scale:dd.crit ? 1.14 : 1.06, important:true }));
  }
  return dealt;
}
function applyCompanionCombatSpecialEffect(now, st, tpl, comp, mon, ctx){
  const spec = companionCombatSpecial(tpl?.key);
  if(!spec || !companionSpecialShouldTrigger(spec, tpl, mon, now, !!ctx?.support)) return false;
  const cdKey = ctx?.support ? `support:${ctx.slot}:${tpl.key}` : tpl.key;
  const cdMs = companionSpecialCooldownMs(tpl, comp, !!ctx?.support);
  if(!companionSpecialReady(cdKey, now, cdMs)) return false;
  const power = (ctx?.power || 1) * companionUniqueSpecialPower(tpl, !!ctx?.support) * (ctx?.support ? COMPANION_SUPPORT_POWER : 1) * (companionVeteranInfo(tpl, comp)?.supportMult && ctx?.support ? companionVeteranInfo(tpl, comp).supportMult : 1);
  const healPower = companionUniqueHealMult(tpl);
  const shieldPower = companionUniqueShieldMult(tpl);
  const heroMax = Math.max(1, state.hero.hpMax || 1);
  const compMax = Math.max(1, st.hpMax || 1);
  const supportText = ctx?.support ? '支援' : '触发';
  let fired = false;
  if(spec.type === 'guard'){
    state._compGuardUntil = Math.max(state._compGuardUntil || 0, now + Math.floor(6000 * Math.max(0.65, power)));
    addTalentShield(Math.floor(heroMax * 0.050 * companionTacticShieldMult() * power * shieldPower), false, 12000);
    if(!ctx?.support) addCompanionBarrier(Math.floor(compMax * 0.080 * companionTacticShieldMult() * shieldPower), spec.icon, '#93c5fd');
    mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + 9000);
    fired = true;
  }else if(spec.type === 'barrier'){
    addTalentShield(Math.floor(heroMax * 0.070 * companionTacticShieldMult() * power * shieldPower), false, 12000);
    if(!ctx?.support) addCompanionBarrier(Math.floor(compMax * 0.060 * companionTacticShieldMult() * shieldPower), spec.icon, '#93c5fd');
    if(clearDebuffGroup('hero')) showFloat($('hero-emoji'), spec.icon + '净化', '#93c5fd', { variant:'heal', scale:1.04 });
    if(spec.tags?.includes('sunder')) mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + 9000);
    fired = true;
  }else if(spec.type === 'rescue'){
    const pct = tpl.key === 'anduin' ? 0.22 : tpl.key === 'velen' ? 0.18 : tpl.key === 'alexstrasza' ? 0.20 : 0.12;
    const hr = healHeroAmount(Math.floor(heroMax * pct * companionTacticHealMult() * power * healPower), spec.icon, '#6ee7b7', 'comp', spec.name);
    addTalentShield(Math.floor(heroMax * (pct * 0.55) * companionTacticShieldMult() * power * shieldPower), false, 14000);
    clearDebuffGroup('hero');
    if(tpl.key === 'alexstrasza') dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.10 * power, mon.isBoss ? 0.030 : 0.055, { color:'#fb923c' });
    fired = hr.applied > 0 || true;
  }else if(spec.type === 'cleanse'){
    const hr = healHeroAmount(Math.floor(heroMax * 0.090 * companionTacticHealMult() * power * healPower), spec.icon, '#6ee7b7', 'comp', spec.name);
    const cleansed = clearDebuffGroup('hero');
    if(cleansed) showFloat($('hero-emoji'), spec.icon + '净化', '#93c5fd', { variant:'heal', scale:1.04 });
    if(spec.tags?.includes('summon') && typeof summonAlliedUnits === 'function'){
      summonAlliedUnits({ name:spec.name, icon:spec.icon, type:'summon', summonCount:1, summonCap:1, summonTheme:'beast', summonDuration:16000, summonPower:0.45 * power }, now, { id:`support:${tpl.key}`, source:'companion', name:tpl.name, icon:tpl.emoji, lvl:state.hero.lvl, atk:st.atk, def:st.def, hpMax:st.hpMax, crit:st.crit, critd:st.critd, quality:compQuality(tpl).key, stars:comp.stars || 1, summonSkillSlots:2 });
    }
    fired = hr.applied > 0 || cleansed;
  }else if(spec.type === 'execute'){
    const low = mon.hp <= mon.hpMax * 0.35;
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, (low ? 2.20 : 1.55) * power, mon.isBoss ? (low ? 0.075 : 0.050) : (low ? 0.130 : 0.085), { critAdd:12, critdAdd:24, forceCrit:low, color:'#fbbf24' });
    if(tpl.key === 'maiev' || tpl.key === 'horde_grunt') mon.stunUntil = Math.max(mon.stunUntil || 0, now + (mon.isBoss ? 600 : 1200));
    if(tpl.key === 'berserker' || tpl.key === 'grommash') state._compFrenzyUntil = Math.max(state._compFrenzyUntil || 0, now + 6000);
    fired = dealt > 0;
  }else if(spec.type === 'mark'){
    const markKey = `compMark:${tpl.key}`;
    applyMonsterState(mon, markKey, 9000);
    mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + 9000);
    if(spec.tags?.includes('dot')) applyMonsterDot(mon, `comp-special:${tpl.key}`, Math.max(1, Math.floor(st.atk * 0.13 * power)), 7000, { icon:spec.icon, name:spec.name, source:tpl.name });
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.10 * power, mon.isBoss ? 0.035 : 0.060, { critAdd:6, color:'#fde68a' });
    fired = dealt > 0 || true;
  }else if(spec.type === 'control'){
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.45 * power, mon.isBoss ? 0.045 : 0.075, { critAdd:6, color:'#93c5fd' });
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + 5000);
    mon.stunUntil = Math.max(mon.stunUntil || 0, now + (mon.isBoss ? 700 : 1400));
    if(spec.tags?.includes('sunder')) mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + 9000);
    if(spec.tags?.includes('dot')) applyMonsterDot(mon, `comp-special:${tpl.key}`, Math.max(1, Math.floor(st.atk * 0.10 * power)), 7000, { icon:spec.icon, name:spec.name, source:tpl.name });
    fired = dealt > 0 || true;
  }else if(spec.type === 'aoe'){
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.70 * power, mon.isBoss ? 0.055 : 0.085, { critAdd:8, color:'#fb923c' });
    if(dealt > 0) applyCompanionSplash(mon, dealt, 0.42, spec.icon, '#fca5a5');
    applyMonsterDot(mon, `comp-special:${tpl.key}`, Math.max(1, Math.floor(st.atk * 0.12 * power)), 7000, { icon:spec.icon, name:spec.name, source:tpl.name });
    if(spec.tags?.includes('stun')) mon.stunUntil = Math.max(mon.stunUntil || 0, now + (mon.isBoss ? 500 : 1200));
    fired = dealt > 0;
  }else if(spec.type === 'dot'){
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.18 * power, mon.isBoss ? 0.040 : 0.065, { critAdd:4, color:'#c4b5fd' });
    applyMonsterDot(mon, `comp-special:${tpl.key}`, Math.max(1, Math.floor(st.atk * 0.22 * power)), 8000, { icon:spec.icon, name:spec.name, source:tpl.name });
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + 4500);
    if(!ctx?.support && spec.tags?.includes('shield')) addCompanionBarrier(Math.floor(compMax * 0.055 * shieldPower), spec.icon, '#93c5fd');
    fired = dealt > 0 || true;
  }else if(spec.type === 'summon'){
    let summoned = 0;
    if(typeof summonAlliedUnits === 'function'){
      const theme = tpl.key === 'shaman_app' || tpl.key === 'rexxar' || tpl.key === 'rehgar' ? 'beast' : 'soldier';
      summoned = summonAlliedUnits({ name:spec.name, icon:spec.icon, type:'summon', summonCount:1, summonCap:ctx?.support ? 1 : 2, summonTheme:theme, summonDuration:20000, summonPower:0.62 * power, summonSkillSlow:true, summonSkillStateKey:`compMark:${tpl.key}`, summonSkillStateMs:7000 }, now, { id:`${ctx?.support ? 'support' : 'comp'}:${tpl.key}`, source:'companion', name:tpl.name, icon:tpl.emoji, lvl:state.hero.lvl, atk:st.atk, def:st.def, hpMax:st.hpMax, crit:st.crit, critd:st.critd, quality:compQuality(tpl).key, stars:comp.stars || 1, summonSkillSlots:2 });
    }
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + 4000);
    fired = summoned > 0 || dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.0 * power, mon.isBoss ? 0.025 : 0.045, { color:'#7dd3fc' }) > 0;
  }else if(spec.type === 'tempo'){
    const reduce = ctx?.support ? 2500 : 6500;
    state._compCoordinateUntil = Math.max(0, (state._compCoordinateUntil || 0) - reduce);
    addTalentShield(Math.floor(heroMax * 0.040 * companionTacticShieldMult() * power * shieldPower), true, 10000);
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + 3500);
    const dealt = dealCompanionSpecialDamage(mon, st, tpl, spec, now, 1.22 * power, mon.isBoss ? 0.035 : 0.055, { critAdd:8, color:'#67e8f9' });
    fired = dealt > 0 || true;
  }
  if(!fired) return false;
  state._compSpecialName = spec.name;
  if(ctx?.support){
    state._compSupportLastAt = now;
    state._compSupportName = spec.name;
  }
  showCompanionSpecialFx(tpl, spec, mon, ctx);
  log(`${spec.icon || tpl.emoji || '🐾'} ${tpl.name}${ctx?.support ? '支援' : '触发'}专属战斗「${spec.name}」`,'good');
  markDirty('stage','companion','hero');
  return true;
}
function companionCombatSpecialTick(now, st, tpl, mon){
  if(!st || !tpl || !mon || mon.hp <= 0 || compDowned()) return false;
  const comp = getActiveCompanion();
  return applyCompanionCombatSpecialEffect(now, st, tpl, comp, mon, { support:false, power:1 });
}
function tickCompanionSupport(now, mon){
  if(!mon || mon.hp <= 0) return false;
  let fired = false;
  for(const entry of companionSupportEntries()){
    const st = computeCompanionTemplateStats(entry.comp, entry.tpl, { support:true });
    if(!st) continue;
    fired = applyCompanionCombatSpecialEffect(now, st, entry.tpl, entry.comp, mon, { support:true, slot:entry.slot, power:1 }) || fired;
  }
  return fired;
}
/* 按定位的吸引仇恨概率:坦克多、治疗少、输出居中 */
function compAggroChance(){const comp=getActiveCompanion();if(!comp)return 0;const tpl=COMPANIONS.find(c=>c.key===comp.key);const role=tpl&&tpl.role;const base=role==='tank'?0.88:role==='heal'?0.15:0.20;return Math.max(0.05,Math.min(0.95,base+(tpl?.aggroBonus||0)+(companionTacticMeta().aggro||0))); }
/* 随从倒下:清血、进入10秒复活计时(2026-06-27:15→10,缩短无奶职业的暴露窗口) */
function downCompanion(now){
  state._compHp=0;state._compDownUntil=now+10000;
  const comp=getActiveCompanion();const tpl=comp&&COMPANIONS.find(c=>c.key===comp.key);
  showFloat($('comp-mini'),'💫倒下','#fde047');
  const e=$('comp-mini');if(e){e.classList.add('shake');setTimeout(()=>{const x=$('comp-mini');if(x)x.classList.remove('shake');},200);}
  log((tpl?tpl.name:'随从')+' 倒下了! 10秒后归来','bad');
}
function tickCompanion(now){const comp=getActiveCompanion();if(!comp)return;const st=computeCompanionStats();if(!st)return;const tpl=COMPANIONS.find(c=>c.key===comp.key);
  // 复活计时:倒地满15秒 → 以 50% 血归来
  if(!compDowned()&&(state._compDownUntil||0)>0){state._compDownUntil=0;state._compHp=Math.floor(st.hpMax*0.6);const tpl=COMPANIONS.find(c=>c.key===comp.key);showFloat($('comp-mini'),'✨归来','#6ee7b7');log((tpl?tpl.name:'随从')+' 重新投入战斗!','good');}
  // 缓慢回血:存活且未满,每秒回复 3% 最大生命(受减益影响;2026-06-27:2%→3% 支撑更高仇恨)
  if(!compDowned()&&(state._compHp||0)>0&&state._compHp<st.hpMax&&now-lastCompRegen>1000){lastCompRegen=now;state._compHp=Math.min(st.hpMax,state._compHp+Math.max(1,Math.ceil(st.hpMax*0.03*companionDebuffRegenMult())));}
  // DOT: 每秒结算随从身上的持续伤害
  const cbd=state._compDebuffs&&state._compDebuffs.burn;
  if(!compDowned()&&cbd&&cbd.expire>now){
    if(!state._compLastDotTick||now-state._compLastDotTick>1000){state._compLastDotTick=now;applyCompanionDamage(Math.max(1,cbd.dps||1),state.currentMonsters[0],{label:t=>'☠️-'+t,color:'#a3e635',now});}
  }
  if(compDowned())return;   // 阵亡期间不攻击/不施法/不奶
  if((state._compStunUntil||0)>now) return;
  const mon=state.currentMonsters[0];if(!mon)return;
  companionReactionTrigger(now, st, tpl, mon);
  companionCombatSpecialTick(now, st, tpl, mon);
  companionResonanceTrigger(now, st, tpl, mon);
  if(compSkillCd._owner!==comp.key)compSkillCd={_owner:comp.key};   // 换随从:重置技能冷却
  const interval=1000/(st.spd||0.5);if((state._compDisarmUntil||0)<=now&&(now-lastCompAtk>interval||now-lastCompAtk>5000)){let cm=state.currentMonsters[0];if(cm&&cm.hp>0){const cd=calcDmg(st.atk,monArmor(cm),st.crit,st.critd,false,cm.lvl,state.hero.lvl);const dealt=absorbMonsterBarrier(cm, cd.dmg, st.emoji).remaining;cm.hp-=dealt;if(dealt>0){trackDmg('comp',dealt,cd.crit,'普攻');showMonsterFloat(cm,st.emoji+'-'+dealt,'#a0d0ff',allySideFloatOpts({variant:cd.crit?'crit':'comp',scale:cd.crit?1.12:1}));const _targetEl=monsterFloatAnchor(cm);showBasicAttackFx($('comp-mini'),_targetEl,{actor:'companion',crit:cd.crit,scale:cd.crit?1.08:.9});if(cd.crit&&typeof showCombatHitSlam==='function')showCombatHitSlam(_targetEl,'crit',{school:'physical',important:true,scale:.98,duration:360});}applyCompanionSignatureHit(companionSignature(tpl), st, cm, dealt, now);}lastCompAtk=now;
    // 技能:每个技能按自己的 cd 独立冷却,就绪即放(GCD 0.9秒,避免一次性全放;优先治疗>buff>伤害)
    if((state._compSilenceUntil||0)<=now&&now-lastCompSkill>COMPANION_SKILL_GCD_MS){
      const ready=[];for(let i=0;i<st.skills.length;i++){if((compSkillCd[i]||0)<=now)ready.push(i);}
      ready.sort((a,b)=>companionSkillPriority(st.skills[b],st,mon,now)-companionSkillPriority(st.skills[a],st,mon,now)||a-b);
      const i=ready[0];
      if(i!==undefined){const sk=st.skills[i];
        const compCastEl = $('comp-mini');
        const compFxSchool = sk.type === 'dmg' ? skillVisualSchool(null, sk, 'companion') : skillSupportVisualSchool(null, sk, 'companion');
        if(compCastEl) showSkillCastFx(compCastEl, sk, { actor:'companion', small:true, pulse:'comp', school:compFxSchool });
        if(sk.type==='dmg'){
          const dmgMult = companionSkillDamageMult(sk, mon, now);
          const compSkillAtk = st.atk + Math.max(0, Math.floor((state.hero.atk || 0) * (sk.heroAtkPct || 0)));
          const _penArmor=Math.floor(monArmor(mon)*(1-Math.min(0.6,sk.armorPen||0)));const sd=calcDmg(compSkillAtk*sk.mul*dmgMult*COMPANION_SKILL_DMG_BONUS,_penArmor,st.crit,st.critd,sk.alwaysCrit,mon.lvl,state.hero.lvl);const dealt=absorbMonsterBarrier(mon, sd.dmg, sk.icon || st.emoji).remaining;mon.hp-=dealt;if(dealt>0){trackDmg('comp',dealt,sd.crit,sk.name,{school:compFxSchool});showMonsterFloat(mon,st.emoji+sk.icon+'-'+dealt,'#c0a0ff',allySideFloatOpts({variant:sd.crit?'crit':'comp',scale:sd.crit?1.12:1,important:true}));if(compCastEl)showSkillImpactFx(compCastEl,monsterFloatAnchor(mon),sk,{actor:'companion',amount:dealt,targetMax:mon.hpMax,crit:sd.crit,scale:sd.crit?0.96:0.82,pulse:sd.crit?'crit':'comp'});}
          if(dealt > 0 && sk.extraHitPct){
            let extra = Math.max(1, Math.floor(dealt * sk.extraHitPct));
            extra = absorbMonsterBarrier(mon, extra, sk.icon || st.emoji).remaining;
            if(extra > 0){
              mon.hp -= extra;
              trackDmg('comp', extra, false, (sk.name || '随从技能') + '追击', {school:compFxSchool});
              showMonsterFloat(mon, (sk.icon || st.emoji) + '追击-' + extra, '#fcd34d', allySideFloatOpts({ variant:'comp', scale:1.08, important:true }));
              if(compCastEl) showSkillImpactFx(compCastEl, monsterFloatAnchor(mon), sk, { actor:'companion', school:compFxSchool, trail:false, scale:.68, pulse:'comp', duration:400 });
            }
          }
          if(sk.hits > 1 && dealt > 0){
            let combo = 0;
            for(let h = 1; h < sk.hits; h++){
              let ex = Math.floor(dealt * 0.55);
              ex = absorbMonsterBarrier(mon, ex, sk.icon || st.emoji).remaining;
              if(ex > 0){ mon.hp -= ex; combo += ex; }
            }
            if(combo > 0){
              trackDmg('comp', combo, false, (sk.name||'随从技能') + '连击', {school:compFxSchool});
              showMonsterFloat(mon, (sk.icon||st.emoji) + 'x' + sk.hits + '-' + combo, '#fcd34d', allySideFloatOpts({ variant:'comp', scale:1.05 }));
            }
          }
          if(sk.armorPen && dealt > 0){ showMonsterFloat(mon, '🛡️透甲', '#e2e8f0', allySideFloatOpts({ variant:'comp', scale:.9 })); }
          if(sk.interrupt && bossCasting && bossCasting.casterUid === mon._uid && bossCasting.interruptPolicy !== 'none'){
            doInterrupt();
            showMonsterFloat(mon, '🦶打断', '#fde047', { variant:'control', scale:1.04 });
          }
          if(sk.silence){
            mon._silencedUntil = Math.max(mon._silencedUntil||0, Date.now() + (sk.silenceMs || 5000));
            showMonsterFloat(mon, '🔇沉默', '#c4b5fd', { variant:'control', scale:1.04 });
            if(typeof log === 'function') log(`🔇 ${st.name} 沉默了 ${mon.bossName||mon.name}, 它暂时无法施法!`, 'good');
          }
          if(sk.selfDamagePct && (state._compHp||0) > 0){
            applyCompanionDamage(Math.max(1, Math.floor(st.hpMax * sk.selfDamagePct)), mon, { label: t => '💥-' + t, now });
          }
          const dotPct = sk.dotPct || (sk.dot ? 0.12 : 0);
          if(dotPct > 0) applyMonsterDot(mon,`comp:${comp.key}:${i}`,Math.max(1,Math.floor(dealt*dotPct)),sk.dotMs||6000,{icon:sk.icon,name:sk.name,source:st.name});
          if(sk.slow) mon.slowUntil=Math.max(mon.slowUntil||0,Date.now()+(sk.slowMs||4000));
          if(sk.stun) mon.stunUntil=Math.max(mon.stunUntil||0,Date.now()+(sk.stunMs||1500));
          if(sk.debuff==='sunder'||/破甲/.test(sk.name||'')) mon.sunderUntil=Math.max(mon.sunderUntil||0,Date.now()+(sk.sunderMs||15000));
          if(sk.stateKey) applyMonsterState(mon, sk.stateKey, sk.stateMs || 9000);
          if(sk.splashPct) applyCompanionSplash(mon, dealt, sk.splashPct, sk.icon || '💥', '#fca5a5', { sourceEl:compCastEl, school:compFxSchool, skill:sk });
          if(sk.aoePct) applyCompanionSplash(mon, dealt, sk.aoePct, sk.icon || '💥', '#fca5a5', { sourceEl:compCastEl, school:compFxSchool, skill:sk });
          applyCompanionSignatureHit(companionSignature(tpl), st, mon, dealt, now);
          if(sk.heal){
            const targetMode = companionSkillTarget(sk);
            const healTarget = targetMode === 'hero' ? 'hero' : targetMode === 'companion' ? 'companion' : targetMode === 'both' ? 'both' : companionHealTarget();
            if(healTarget==='both'){
              healCompanionAmount(Math.floor(st.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult()),st.emoji,'#6ee7b7','comp',sk.name);
              healHeroAmount(Math.floor(state.hero.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult()), st.emoji, '#6ee7b7', 'comp', sk.name);
              if(compCastEl){showSkillImpactFx(compCastEl,$('comp-mini'),sk,{actor:'companion',school:'heal',trail:false,scale:.66,pulse:'heal'});showSkillImpactFx(compCastEl,$('hero-emoji'),sk,{actor:'companion',school:'heal',trail:false,scale:.72,pulse:'heal'});}
            } else if(healTarget==='companion'){
              const healAmt=Math.floor(st.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
              healCompanionAmount(healAmt,st.emoji,'#6ee7b7','comp',sk.name);
              if(compCastEl)showSkillSelfFx(compCastEl,sk,{actor:'companion',school:'heal',small:true,pulse:'heal'});
            } else {
              const healAmt=Math.floor(state.hero.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
              healHeroAmount(healAmt, st.emoji, '#6ee7b7', 'comp', sk.name);
              if(compCastEl)showSkillImpactFx(compCastEl,$('hero-emoji'),sk,{actor:'companion',school:'heal',trail:false,scale:.72,pulse:'heal'});
            }
          }
          if(sk.lifeSteal) healCompanionAmount(Math.floor(dealt*sk.lifeSteal), '🩸', '#6ee7b7', 'comp', sk.name);
        }
        else if(sk.type==='heal'){
          const targetMode = companionSkillTarget(sk);
          const healTarget = targetMode === 'hero' ? 'hero' : targetMode === 'companion' ? 'companion' : targetMode === 'both' ? 'both' : companionHealTarget();
          if(healTarget==='both'){
            const ch=Math.floor(st.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
            const hh=Math.floor(state.hero.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
            const cr=healCompanionAmount(ch, st.emoji, '#6ee7b7', 'comp', sk.name);
            const hr=healHeroAmount(hh, st.emoji, '#6ee7b7', 'comp', sk.name);
            if(compCastEl){showSkillImpactFx(compCastEl,$('comp-mini'),sk,{actor:'companion',school:'heal',trail:false,scale:.66,pulse:'heal'});showSkillImpactFx(compCastEl,$('hero-emoji'),sk,{actor:'companion',school:'heal',trail:false,scale:.72,pulse:'heal'});}
            log(sk.name+'! 为主角和随从恢复 '+(hr.applied+cr.applied)+' 生命','good');
          }
          else if(healTarget==='companion'){
            const h=Math.floor(st.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
            const hr=healCompanionAmount(h, st.emoji, '#6ee7b7', 'comp', sk.name); if(compCastEl)showSkillSelfFx(compCastEl,sk,{actor:'companion',school:'heal',small:true,pulse:'heal'}); log(sk.name+'! 为随从恢复 '+hr.applied+' 生命','good');
          }
          else {
            const h=Math.floor(state.hero.hpMax*sk.heal*COMPANION_HEAL_SCALE*companionTacticHealMult());
            const hr=healHeroAmount(h, st.emoji, '#6ee7b7', 'comp', sk.name);if(compCastEl)showSkillImpactFx(compCastEl,$('hero-emoji'),sk,{actor:'companion',school:'heal',trail:false,scale:.72,pulse:'heal'});log(sk.name+'! +'+hr.applied+' 生命','good');
          }
          applyCompanionSupportSkill(sk, st, now);
        }
        else if(sk.type==='buff'){
          applyCompanionBuffAura(sk, now);
          applyCompanionSupportSkill(sk, st, now);
          if(compCastEl) showSkillSelfFx(compCastEl, sk, { actor:'companion', school:compFxSchool, small:true, pulse:compFxSchool==='shield'?'shield':'artifact' });
          log(sk.name+'!','good');
        }
        else if(sk.type==='summon' || sk.summonCount){
          const qualityKey = compQuality(tpl).key;
          const summonSkillSlots = Math.min(4, Math.max(2, ({ white:2, green:2, blue:3, purple:4, orange:4 }[qualityKey] || 2) + ((comp.stars || 1) >= 5 ? 1 : 0)));
          const summoned = summonAlliedUnits(sk, now, { id:`comp:${comp.key}`, source:'companion', name:tpl?.name || st.name, icon:tpl?.emoji || st.emoji, lvl:state.hero.lvl, atk:st.atk, def:st.def, hpMax:st.hpMax, crit:st.crit, critd:st.critd, quality:qualityKey, stars:comp.stars || 1, summonSkillSlots });
          if(sk.buff) applyCompanionBuffAura(sk, now);
          applyCompanionSupportSkill(sk, st, now);
          if(summoned > 0){ if(compCastEl)showSkillSelfFx(compCastEl, sk, { actor:'companion', school:compFxSchool, small:true, pulse:'artifact' }); log(sk.name+'! 召唤了 '+summoned+' 个单位助战','good'); }
        }
        compSkillCd[i]=now+companionEffectiveSkillCdMs(sk);lastCompSkill=now;
      }
    }
  }}
function companionDraw(){
  if((state.gem||0)<COMPANION_DRAW_GEM)return log(`钻石不足,抽取需要 ${COMPANION_DRAW_GEM}💎`,'bad');
  // 过滤奖池: 某品质全部拥有且满星 → 排除
  const qualityKeys = ['white','green','blue','purple','orange'];
  const ownedMap = {}; for(const c of state.companions) ownedMap[c.key] = c;
  const fullQuality = new Set();
  for(const qk of qualityKeys){
    const ofQ = COMPANIONS.filter(t => compQuality(t).key === qk);
    if(ofQ.length && ofQ.every(t => { const c = ownedMap[t.key]; return c && (c.stars||1) >= 5 && companionIsAwakened(c); })){
      fullQuality.add(qk);
    }
  }
  const pool = COMPANIONS.filter(t => !fullQuality.has(compQuality(t).key));
  if(!pool.length) return log('🎰 所有品质随从均已满星并觉醒!','good');
  state.gem -= COMPANION_DRAW_GEM;
  // 加权随机
  let total=0;const w=pool.map(c=>{const x=compQuality(c).weight;total+=x;return x;});
  let r=Math.random()*total;let tpl=pool[0];
  for(let i=0;i<pool.length;i++){r-=w[i];if(r<=0){tpl=pool[i];break;}}
  const q=compQuality(tpl);
  const existing=state.companions.find(c=>c.key===tpl.key);
  if(existing){
    // 重复 → 按品质返还精华(升星材料)
    const gain=companionDuplicateEssence(q);
    state.essence=(state.essence||0)+gain;
    log(`🎰 抽到重复! ${tpl.emoji}${tpl.name}(${q.name})→+${gain}精华`,'info');
  }else{
    state.companions.push({key:tpl.key,stars:1});
    log(`🎰 获得随从! ${tpl.emoji}${tpl.name}【${q.name}】`,(q.key==='orange'||q.key==='purple')?'legend':'good');
    recomputeStats();
  }
  markDirty('companion','hero');
}
function upgradeCompanion(idx){
  const comp=state.companions[idx];if(!comp)return;
  const tpl=COMPANIONS.find(c=>c.key===comp.key);
  if((comp.stars||1)>=5)return log('已满星','bad');
  const q = compQuality(tpl);
  const need=companionUpgradeNeed(comp, q);
  const have=state.essence||0;
  if(have<need)return log(`精华不足(${have}/${need})`,'bad');
  state.essence-=need;
  comp.stars=(comp.stars||1)+1;
  log(`⭐ ${tpl?.name} 升到 ${comp.stars} 星!`,'good');
  recomputeStats();markDirty('companion','hero');
}
function getUpgradeCost(comp){
  const stars=comp.stars||1;
  if(stars>=5)return {type:'满星',need:0,have:0,maxed:true};
  const tpl = COMPANIONS.find(c=>c.key===comp.key);
  const q = compQuality(tpl);
  return {type:'升星',need:companionUpgradeNeed(comp, q),have:state.essence||0,maxed:false};
}
function getCompanionAwakenCost(comp, tpl){
  if(!comp || !tpl) return null;
  const q = compQuality(tpl);
  const base = companionAwakenCostBase(q.key);
  const cost = {
    type:'觉醒',
    quality:q,
    awakened:companionIsAwakened(comp),
    locked:(comp.stars || 1) < 5,
    gold:base.gold || 0,
    essence:base.essence || 0,
    gem:base.gem || 0,
    honor:base.honor || 0,
    statPct:base.statPct || 0.1,
  };
  cost.ready = !cost.awakened && !cost.locked &&
    (state.gold || 0) >= cost.gold &&
    (state.essence || 0) >= cost.essence &&
    (state.gem || 0) >= cost.gem &&
    (state.honor || 0) >= cost.honor;
  return cost;
}
function companionAwakenCostText(cost){
  if(!cost) return '';
  const bits = [];
  if(cost.gold) bits.push(`金币 ${typeof fmt === 'function' ? fmt(cost.gold) : cost.gold}`);
  if(cost.essence) bits.push(`精华 ${cost.essence}`);
  if(cost.gem) bits.push(`钻石 ${cost.gem}`);
  if(cost.honor) bits.push(`荣誉 ${cost.honor}`);
  return bits.join(' · ');
}
function awakenCompanion(idx){
  const comp=state.companions[idx];if(!comp)return;
  const tpl=COMPANIONS.find(c=>c.key===comp.key);if(!tpl)return;
  const cost = getCompanionAwakenCost(comp, tpl);
  if(cost.awakened) return log(`${tpl.name} 已觉醒`,'bad');
  if(cost.locked) return log(`${tpl.name} 需要先升到5星才能觉醒`,'bad');
  if(!cost.ready) return log(`觉醒资源不足: ${companionAwakenCostText(cost)}`,'bad');
  state.gold -= cost.gold;
  state.essence = (state.essence || 0) - cost.essence;
  state.gem = (state.gem || 0) - cost.gem;
  state.honor = (state.honor || 0) - cost.honor;
  comp.awakened = true;
  comp.awakenRank = 1;
  comp.familiarity = Math.max(comp.familiarity || 0, 100);
  const skill = companionAwakenSkillDef(tpl);
  log(`🌟 ${tpl.name} 完成觉醒! 熟悉度+100,属性+${Math.round(cost.statPct*100)}%,解锁「${skill?.name || '觉醒专属技'}」`,'legend');
  if(state.activeCompanion === idx) initCompanionHp();
  recomputeStats();markDirty('companion','hero','stage');
}
function companionUpgradeNeed(comp, q){
  const stars = comp?.stars || 1;
  const mult = ({ white:0.55, green:0.70, blue:0.86, purple:1, orange:1 })[q?.key] || 1;
  return Math.max(2, Math.ceil(stars * 8 * mult)) * 10;   // 精华
}
function companionDuplicateEssence(q){
  return ({white:10,green:20,blue:30,purple:50,orange:80})[q?.key] || 10;
}
