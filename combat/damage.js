/* combat/damage.js — 护甲、减益、群体伤害、承伤结算 */
function monsterSunderTakenMult(mon, now){
  if(!mon || !(mon.sunderUntil > (now || Date.now()))) return 1;
  return mon.isBoss ? MONSTER_SUNDER_BOSS_TAKEN_MULT : MONSTER_SUNDER_TAKEN_MULT;
}
function monsterIncomingDamage(mon, amount, now){
  let out = Math.max(0, Math.floor(amount || 0));
  const mult = monsterSunderTakenMult(mon, now);
  if(mult > 1) out = Math.max(1, Math.floor(out * mult));
  return out;
}
/* 目标有效防御。sunder 不再削护甲,改由 monsterIncomingDamage 结算为易伤。 */
function monArmor(mon){
  if(!mon)return 0;
  let def=mon.def;
  if(mon._trickDefBuff&&mon._trickDefBuff>Date.now())def=Math.floor(def*(1+((mon._trickDefPct||50)/100)));
  return def;
}
/* 英雄视角的目标有效护甲(含"破甲"天赋:无视部分护甲) */
function heroTargetDef(mon){ return Math.floor(monArmor(mon)*(1-(state.hero.armorPen||0)/100)); }
function currentMythicPressure(){
  if(state.mode !== 'mythic') return 0;
  const level = Math.max(1, state.mythicState?.level || state.mythicLevel || 1);
  return Math.min(0.18, Math.max(0, level - 1) * 0.012);
}
function monsterArmorPenRate(mon){
  if(!mon) return 0;
  let rate = 0;
  if(mon.isWorldBoss) rate = 0.26;
  else if(mon.isBoss && mon._isEpicRaid) rate = mon._isRaidFinal ? 0.40 : 0.34;
  else if(mon._isEpicRaid) rate = 0.18;
  else if(mon.isBoss && mon.fromDungeon) rate = mon._isRaid ? (mon._isRaidFinal ? 0.32 : 0.26) : 0.20;
  else if(mon.isBoss) rate = 0.16;
  else if(mon.fromDungeon) rate = mon._isRaid ? 0.12 : 0.08;
  else rate = 0.03;
  const lvlGap = Math.max(0, (mon.lvl || 1) - (state.hero.lvl || 1));
  if(lvlGap > 0) rate += Math.min(0.08, lvlGap * 0.01);
  if(mon.fromDungeon) rate += currentMythicPressure() * (mon.isBoss ? 0.8 : 0.45);
  return Math.min(mon.isBoss ? 0.45 : 0.25, rate);
}
function heroDefAgainst(mon){
  const eff = Math.floor((state.hero.def || 0) * (1 - monsterArmorPenRate(mon)));
  return Math.max(0, eff);
}
function heroVersDamageReductionRate(mon){
  const vers = Math.max(0, state.hero.vers || 0);
  if(vers <= 0) return 0;
  let rate = vers * 0.005; // 防御向全能只保留约一半威力,避免中后期“面板一高就不掉血”
  if(mon?.isBoss) rate *= 0.75;
  if(mon?.fromDungeon) rate *= 0.9;
  if(state.mode === 'mythic' && mon?.fromDungeon) rate *= 0.9;
  return Math.min(mon?.isBoss ? 0.18 : 0.22, rate);
}
function heroPassiveRegenMult(mon){
  if(!mon || mon.hp <= 0) return 1;
  if(mon.isWorldBoss) return 0.42;
  if(mon.isBoss && mon._isEpicRaid) return mon._isRaidFinal ? 0.30 : 0.36;
  if(mon._isEpicRaid) return 0.58;
  if(mon.isBoss && mon.fromDungeon) return mon._isRaid ? 0.48 : 0.58;
  if(mon.isBoss) return 0.62;
  if(mon.fromDungeon) return mon._isRaid ? 0.72 : 0.82;
  return 1;
}
function monsterDamageFloor(mon, amount, opts){
  if(!mon) return Math.max(1, Math.floor(amount || 0));
  let floor = 0;
  const hpMax = Math.max(1, state.hero.hpMax || 1);
  if(mon.isWorldBoss) floor = hpMax * 0.028 + mon.lvl * 3;
  else if(mon.isBoss && mon._isEpicRaid) floor = hpMax * (mon._isRaidFinal ? 0.036 : 0.029) + mon.lvl * 2.8;
  else if(mon._isEpicRaid) floor = hpMax * 0.010 + mon.lvl * 1.0;
  else if(mon.isBoss && mon.fromDungeon) floor = hpMax * (mon._isRaidFinal ? 0.024 : (mon._isRaid ? 0.019 : 0.015)) + mon.lvl * 2.2;
  else if(mon.isBoss) floor = hpMax * 0.013 + mon.lvl * 1.5;
  else if(mon.fromDungeon) floor = hpMax * (mon._isRaid ? 0.007 : 0.004) + mon.lvl * 0.7;
  if(opts?.aoe) floor *= 0.85;
  if(opts?.supportHit) floor *= 0.9;
  if(mon.fromDungeon) floor *= 1 + currentMythicPressure();
  return Math.max(1, Math.max(Math.floor(amount || 0), Math.floor(floor)));
}

/* ---------- 英雄受到的减益(boss 等施加) ---------- */
const DEBUFF_FX = {
  burn:       { name:'灼烧/中毒', icon:'☠️', dot:true },        // 每秒持续伤害(dps 存在实例里)
  weaken:     { name:'虚弱',     icon:'💔', atkMul:0.85 },      // 攻击-15%
  vulnerable: { name:'易伤',     icon:'🩸', takenMul:1.2 },     // 受到伤害+20%
  chill:      { name:'冰缚',     icon:'🥶', spdMul:0.85 },      // 攻速-15%
  silence:    { name:'沉默',     icon:'🔇', desc:'无法施放技能' },
  disarm:     { name:'缴械',     icon:'⚔️', atkMul:0.75, desc:'无法普通攻击,攻击降低25%' },
  fear:       { name:'恐惧',     icon:'👻', desc:'无法行动' },
  freeze:     { name:'冻结',     icon:'🧊', spdMul:0.7, desc:'无法行动,攻速降低30%' },
  cripple:    { name:'残废',     icon:'🦿', atkMul:0.85, spdMul:0.8, desc:'攻击降低15%,攻速降低20%' },
  decay:      { name:'衰老',     icon:'👴', healMul:0.7, regMul:0.7, desc:'受到治疗和生命回复降低30%' },
  decay2:     { name:'凋零',     icon:'🌑', healMul:0.45, regMul:0.35, desc:'受到治疗降低55%,生命回复降低65%' },
  brittle:    { name:'易爆',     icon:'💥', desc:'下次受到的伤害翻倍' },
  soulLink:   { name:'灵魂链接', icon:'🔗', desc:'受到伤害时会为敌人恢复生命' },
};
function applyHeroDebuff(key, durMs, opts){
  if(!DEBUFF_FX[key])return;
  if(!state.heroDebuffs)state.heroDebuffs={};
  const d=state.heroDebuffs[key]||{};
  d.expire=Date.now()+durMs;
  if(opts&&opts.dps!=null)d.dps=opts.dps;
  state.heroDebuffs[key]=d;
  const fx=DEBUFF_FX[key];
  showStatusSigilFx($('hero-emoji'), key, {
    target:'hero',
    meta:fx,
    important:['silence','fear','freeze','brittle','vulnerable','decay2'].includes(key)
  });
  if(fx.atkMul||fx.spdMul)recomputeStats();   // 影响面板属性的立即重算
  markDirty('hero');
}
function heroDebuffTakenMult(){
  const now=Date.now();let m=1;
  if(state.heroDebuffs){for(const k in state.heroDebuffs){const d=state.heroDebuffs[k];if(d.expire>now){const fx=DEBUFF_FX[k];if(fx&&fx.takenMul)m*=fx.takenMul;}}}
  if(state.mode === 'dungeon' && state.dungeonState?.environments?.some(env => env?.mod?.vulnerableTaken)) m *= 1.10;
  if(state.mode === 'dungeon' && state.dungeonState?.affixes?.length) {
    for(const affix of state.dungeonState.affixes) m *= 1 + (affix?.mod?.takenMult || 0);
  }
  return m;
}
function heroDebuffHealMult(){
  if(!state.heroDebuffs)return 1;const now=Date.now();let m=1;
  for(const k in state.heroDebuffs){const d=state.heroDebuffs[k];if(d.expire>now){const fx=DEBUFF_FX[k];if(fx&&fx.healMul)m*=fx.healMul;}}
  return m;
}
function heroDebuffRegenMult(){
  if(!state.heroDebuffs)return 1;const now=Date.now();let m=1;
  for(const k in state.heroDebuffs){const d=state.heroDebuffs[k];if(d.expire>now){const fx=DEBUFF_FX[k];if(fx&&fx.regMul)m*=fx.regMul;}}
  return m;
}
function applyCompanionDebuff(key, durMs, opts){
  if(!DEBUFF_FX[key]) return;
  if(!state._compDebuffs) state._compDebuffs = {};
  const d = state._compDebuffs[key] || {};
  d.expire = Date.now() + durMs;
  if(opts && opts.dps != null) d.dps = opts.dps;
  state._compDebuffs[key] = d;
  showStatusSigilFx($('comp-mini'), key, {
    target:'companion',
    meta:DEBUFF_FX[key],
    important:['silence','fear','freeze','brittle','vulnerable','decay2'].includes(key)
  });
  markDirty('companion');
}
function companionDebuffTakenMult(){
  if(!state._compDebuffs) return 1;
  const now=Date.now(); let m=1;
  for(const k in state._compDebuffs){const d=state._compDebuffs[k]; if(d.expire>now){const fx=DEBUFF_FX[k]; if(fx&&fx.takenMul)m*=fx.takenMul;}}
  return m;
}
function companionDebuffHealMult(){
  if(!state._compDebuffs) return 1;
  const now=Date.now(); let m=1;
  for(const k in state._compDebuffs){const d=state._compDebuffs[k]; if(d.expire>now){const fx=DEBUFF_FX[k]; if(fx&&fx.healMul)m*=fx.healMul;}}
  return m;
}
function companionDebuffRegenMult(){
  if(!state._compDebuffs) return 1;
  const now=Date.now(); let m=1;
  for(const k in state._compDebuffs){const d=state._compDebuffs[k]; if(d.expire>now){const fx=DEBUFF_FX[k]; if(fx&&fx.regMul)m*=fx.regMul;}}
  return m;
}
function companionDebuffStatMults(){
  const out = { atk:1, spd:1, def:1 };
  const now = Date.now();
  if(state._compDebuffs){
    for(const k in state._compDebuffs){
      const d = state._compDebuffs[k];
      if(!(d.expire > now)) continue;
      const fx = DEBUFF_FX[k];
      if(!fx) continue;
      if(fx.atkMul) out.atk *= fx.atkMul;
      if(fx.spdMul) out.spd *= fx.spdMul;
    }
  }
  if((state._compFrenzyUntil || 0) > now){
    out.atk *= 1.3;
    out.def *= 0.5;
  }
  return out;
}
function companionBuffActive(buffKey, now){
  const ts = now || Date.now();
  return !!(state._compBuffs && state._compBuffs[buffKey] > ts);
}
function applyCompanionBuffEffects(stats){
  const now = Date.now();
  if(companionBuffActive('shield', now)) stats.def = Math.floor(stats.def * 1.33);
  if(companionBuffActive('divine', now)) stats.def = Math.floor(stats.def * 1.53);
  if(companionBuffActive('bark', now)) stats.def = Math.floor(stats.def * 1.40);
  if(companionBuffActive('earthShield', now)) stats.def = Math.floor(stats.def * 1.33);
  if(companionBuffActive('battleShout', now)) stats.atk = Math.floor(stats.atk * 1.20);
  if(companionBuffActive('bestial', now)) stats.atk = Math.floor(stats.atk * 1.27);
  if(companionBuffActive('shadowstep', now)) stats.atk = Math.floor(stats.atk * 1.33);
  if(companionBuffActive('kings', now)){ stats.atk = Math.floor(stats.atk * 1.13); stats.def = Math.floor(stats.def * 1.13); }
  if(companionBuffActive('berserk', now)){ stats.atk = Math.floor(stats.atk * 1.27); stats.spd = +(stats.spd * 1.20).toFixed(2); }
  if(companionBuffActive('windfury', now)) stats.spd = +(stats.spd * 1.40).toFixed(2);
  if(companionBuffActive('rapidFire', now)) stats.spd = +(stats.spd * 1.40).toFixed(2);
  if(companionBuffActive('sacredShield', now)){ stats.def = Math.floor(stats.def * 1.27); stats.reg = (stats.reg || 0) + 3; }
  if(typeof BUFF_FX === 'object'){
    for(const k in BUFF_FX){
      if(!companionBuffActive(k, now)) continue;
      const fx = BUFF_FX[k];
      if(fx.atkMul) stats.atk = Math.floor(stats.atk * fx.atkMul);
      if(fx.defMul) stats.def = Math.floor(stats.def * fx.defMul);
      if(fx.spdMul) stats.spd = +(stats.spd * fx.spdMul).toFixed(2);
      if(fx.critAdd) stats.crit += fx.critAdd;
      if(fx.critdAdd) stats.critd += fx.critdAdd;
    }
  }
  return stats;
}
function healCompanionAmount(amount, icon, color, source, skillLabel){
  const st = computeCompanionStats();
  if(!st || compDowned()) return { applied:0, overheal:0 };
  amount = Math.max(0, Math.floor((amount || 0) * companionDebuffHealMult()));
  if(amount <= 0) return { applied:0, overheal:0 };
  const before = state._compHp || 0;
  state._compHp = Math.min(st.hpMax, before + amount);
  const applied = state._compHp - before;
  const overheal = Math.max(0, amount - applied);
  if(applied > 0) trackHeal(source || 'comp', applied, skillLabel);
  if(applied > 0){
    showFloat($('comp-mini'), (icon || '') + '+' + applied, color || '#6ee7b7', { variant:'heal', scale:1.04 });
    if(typeof pulseCombatEl === 'function') pulseCombatEl($('comp-mini'), 'heal', 240);
    if(before / Math.max(1, st.hpMax || 1) <= 0.32 && state._compHp / Math.max(1, st.hpMax || 1) >= 0.42) combatCueToast('随从稳住', '+' + fmt(applied), 'heal');
  }
  markDirty('companion');
  return { applied, overheal };
}
function companionHealTarget(){
  const st = computeCompanionStats();
  const heroFrac = state.hp / Math.max(1, state.hero.hpMax || 1);
  const compFrac = (!st || compDowned()) ? 1 : ((state._compHp || 0) / Math.max(1, st.hpMax || 1));
  const tactic = companionTacticKey();
  if(tactic === 'guard' && st && !compDowned() && compFrac < 0.95) return 'companion';
  if(tactic === 'support' && heroFrac < 0.92) return 'hero';
  if(st && !compDowned() && compFrac <= heroFrac && compFrac < 0.88) return 'companion';
  return 'hero';
}
function applyCompanionDamage(amount, mon, opts){
  const now = opts?.now || Date.now();
  let taken = Math.max(0, Math.floor(amount || 0));
  if((state._compBarrier || 0) > 0 && taken > 0){
    const absorb = shieldAbsorbAmount(state._compBarrier, taken);
    state._compBarrier -= absorb;
    taken -= absorb;
    showFloat($('comp-mini'), '🛡️-' + absorb, '#93c5fd', { variant:'shield-break', scale:1.02 });
    if(typeof pulseCombatEl === 'function') pulseCombatEl($('comp-mini'), 'shield', 260);
    const compStats = computeCompanionStats();
    const maxHp = Math.max(1, compStats?.hpMax || state.hero?.hpMax || 1);
    showDefenseOutcomeFx($('comp-mini'), 'absorb', {
      target:'companion',
      amount:absorb,
      max:maxHp,
      important:absorb >= Math.max(1, amount * 0.55) || absorb >= Math.max(1, maxHp * 0.08),
      label:'吸收'
    });
  }
  if(state._compDebuffs && state._compDebuffs.brittle && state._compDebuffs.brittle.expire > now){
    taken *= 2;
    delete state._compDebuffs.brittle;
  }
  taken = Math.max(1, Math.floor(taken * companionDebuffTakenMult()));
  state._compHp = Math.max(0, (state._compHp || 0) - taken);
  trackCompanionTaken(taken, {
    source: opts?.source || mon?.bossName || mon?.name || '敌人',
    skill: opts?.skillName || opts?.skill || opts?.sourceSkill || '',
    boss: !!mon?.isBoss
  });
  if(opts?.skillName || opts?.skill || opts?.sourceSkill){
    recordCombatSkillAmount(mon?.isBoss ? 'boss' : 'enemy', 'taken', opts?.skillName || opts?.skill || opts?.sourceSkill, taken, {
      target:'随从',
      force:true,
      icon:opts?.icon || '',
      school:normalizeSkillFxSchool(opts?.school) || (mon?.isBoss ? 'shadow' : 'physical'),
      threat:mon?.isBoss ? 'high' : ''
    });
  }
  if((state._compSoulLinkUntil || 0) > now && mon && mon.hp > 0){
    const healBack = Math.max(1, Math.floor(taken * 0.25));
    mon.hp = Math.min(mon.hpMax, mon.hp + healBack);
    showMonsterFloat(mon, '🔗+' + healBack, '#a78bfa');
  }
  if(opts?.show !== false){
    const text = typeof opts?.label === 'function' ? opts.label(taken) : (opts?.label || ('-' + taken));
    showFloat($('comp-mini'), text, opts?.color || '#ff9aa0', {
      variant: opts?.variant || ((mon?.isBoss || taken >= ((computeCompanionStats()?.hpMax || 1) * 0.12)) ? 'boss' : 'comp'),
      scale: mon?.isBoss ? 1.07 : 1
    });
  }
  const compMaxHp = Math.max(1, computeCompanionStats()?.hpMax || state.hero?.hpMax || 1);
  if(mon?.isBoss || taken >= compMaxHp * 0.12 || state._compHp <= compMaxHp * 0.24){
    showDefenseOutcomeFx($('comp-mini'), 'danger', {
      target:'companion',
      sourceEl:mon ? monsterFloatAnchor(mon) : null,
      amount:taken,
      max:compMaxHp,
      important:true,
      label:mon?.isBoss ? '首领命中' : '重击'
    });
    if(typeof combatHeavyImpactFx === 'function'){
      combatHeavyImpactFx($('comp-mini'), mon?.isBoss ? 'boss' : 'danger', {
        target:'companion',
        critical:state._compHp <= compMaxHp * 0.18 || taken >= compMaxHp * 0.20,
        intensity:Math.min(1.25, 0.66 + taken / compMaxHp * 2.2),
        school:mon?.isBoss ? 'shadow' : 'physical',
        flash:mon?.isBoss ? 'danger' : ''
      });
    }
  }
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('comp-mini'), (mon?.isBoss || taken >= compMaxHp * 0.12) ? 'danger' : 'comp', mon?.isBoss ? 300 : 220);
  if(state._compHp <= 0) downCompanion(now);
  markDirty('companion');
  return taken;
}
function addCompanionBarrier(amount, icon, color){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return 0;
  const compStats = computeCompanionStats();
  const maxHp = Math.max(1, compStats?.hpMax || state.hero?.hpMax || 1);
  state._compBarrier = (state._compBarrier || 0) + amount;
  trackShield('comp', amount, icon || '护盾');
  showFloat($('comp-mini'), (icon || '🛡️') + '+' + amount, color || '#93c5fd', { variant:'shield', scale:1.04 });
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('comp-mini'), 'shield', 260);
  showGuardianTriggerFx($('comp-mini'), 'shield', amount, {
    target:'companion',
    max:maxHp,
    important:amount >= Math.max(1, maxHp * 0.055),
    label:'护盾'
  });
  markDirty('companion');
  return amount;
}
function clearDebuffGroup(target){
  const store = target === 'companion' ? state._compDebuffs : state.heroDebuffs;
  if(!store) return false;
  const now = Date.now();
  const keys = Object.keys(store).filter(k => store[k] && store[k].expire > now);
  if(!keys.length) return false;
  const priority = ['freeze','fear','stun','silence','disarm','decay2','decay','cripple','weaken','burn','brittle','soulLink','vulnerable'];
  keys.sort((a,b)=>{
    const pa = priority.indexOf(a), pb = priority.indexOf(b);
    return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb);
  });
  delete store[keys[0]];
  if(target === 'hero') recomputeStats();
  markDirty(target === 'hero' ? 'hero' : 'companion');
  return true;
}
function companionSkillDamageMult(sk, mon, now){
  let mult = 1;
  if(!sk || !mon) return mult;
  if(sk.bonusVsBoss && mon.isBoss) mult *= 1 + sk.bonusVsBoss;
  if(sk.bonusVsDot && getMonsterDotCount(mon, now) > 0) mult *= 1 + sk.bonusVsDot;
  if(sk.bonusVsSlow && mon.slowUntil > now) mult *= 1 + sk.bonusVsSlow;
  if(sk.bonusVsSunder && mon.sunderUntil > now) mult *= 1 + sk.bonusVsSunder;
  if(sk.bonusVsState && monsterStateActive(mon, sk.bonusVsState)) mult *= 1 + (sk.bonusStatePct || 0.3);
  if(sk.executeBonus && mon.hp > 0 && mon.hp <= mon.hpMax * (sk.executeThreshold || 0.35)) mult *= 1 + sk.executeBonus;
  if(sk.buffAmp && sk.buffAmp.key && companionBuffActive(sk.buffAmp.key, now)) mult *= 1 + (sk.buffAmp.pct || 0);
  mult *= companionTacticDmgMult();
  return mult;
}
function applyCompanionSplash(mon, dmg, pct, icon, color, opts){
  pct = Math.max(0, pct || 0);
  if(pct <= 0 || !Array.isArray(state.currentMonsters)) return;
  const sourceEl = opts?.sourceEl || null;
  const school = opts?.school || skillVisualSchool(null, opts?.skill, 'companion');
  let fxCount = 0;
  for(const target of state.currentMonsters){
    if(target === mon || target.hp <= 0) continue;
    let splash = Math.max(1, Math.floor(dmg * pct));
    splash = absorbMonsterBarrier(target, splash, icon || '💥').remaining;
    if(splash <= 0) continue;
    target.hp -= splash;
    trackDmg('comp', splash, false, opts?.skill?.name || '随从溅射', { school });
    showMonsterFloat(target, (icon || '💥') + '-' + splash, color || '#fca5a5', allySideFloatOpts({ variant:'comp' }));
    if(sourceEl && fxCount < 4){
      showSkillImpactFx(sourceEl, monsterFloatAnchor(target), opts?.skill || { name:'随从溅射', icon:icon || '💥' }, {
        actor:'companion',
        school,
        trail:fxCount < 2,
        scale:.62,
        pulse:'comp',
        duration:430
      });
      fxCount++;
    }
  }
}
function applyCompanionBuffAura(sk, now){
  if(!sk?.buff) return;
  const dur = (sk.duration || 15000) + (state.hero.buffDuration || 0) * 1000;
  if(sk.buffTarget === 'hero'){
    state.buffs[sk.buff] = now + dur;
    recomputeStats();
    markDirty('hero');
  }else if(sk.buffTarget === 'both'){
    state.buffs[sk.buff] = now + dur;
    recomputeStats();
    markDirty('hero');
    if(!state._compBuffs) state._compBuffs = {};
    state._compBuffs[sk.buff] = now + dur;
    markDirty('companion');
  }else{
    if(!state._compBuffs) state._compBuffs = {};
    state._compBuffs[sk.buff] = now + dur;
    markDirty('companion');
  }
}
function applyCompanionSupportSkill(sk, st, now){
  const targetMode = companionSkillTarget(sk);
  const healMult = companionTacticHealMult();
  const shieldMult = companionTacticShieldMult();
  const applyHealPct = pct => {
    if(!(pct > 0)) return;
    pct *= healMult;
    if(targetMode === 'companion') healCompanionAmount(Math.floor(st.hpMax * pct), st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
    else if(targetMode === 'hero') {
      const amt = Math.floor(state.hero.hpMax * pct);
      healHeroAmount(amt, st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
    } else if(targetMode === 'both') {
      const heroAmt = Math.floor(state.hero.hpMax * pct);
      healHeroAmount(heroAmt, st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
      healCompanionAmount(Math.floor(st.hpMax * pct), st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
    } else {
      const t = companionHealTarget();
      if(t === 'companion') healCompanionAmount(Math.floor(st.hpMax * pct), st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
      else {
        const amt = Math.floor(state.hero.hpMax * pct);
        healHeroAmount(amt, st.emoji, '#6ee7b7', 'comp', sk.name || '支援治疗');
      }
    }
  };
  const applyShieldPct = pct => {
    if(!(pct > 0)) return;
    pct *= shieldMult;
    if(targetMode === 'companion') addCompanionBarrier(Math.floor(st.hpMax * pct), sk.icon || '🛡️', '#93c5fd');
    else if(targetMode === 'hero') addTalentShield(Math.floor(state.hero.hpMax * pct), true);
    else if(targetMode === 'both') {
      addTalentShield(Math.floor(state.hero.hpMax * pct), true);
      addCompanionBarrier(Math.floor(st.hpMax * pct), sk.icon || '🛡️', '#93c5fd');
    } else if(companionHealTarget() === 'companion') addCompanionBarrier(Math.floor(st.hpMax * pct), sk.icon || '🛡️', '#93c5fd');
    else addTalentShield(Math.floor(state.hero.hpMax * pct), true);
  };
  if(sk.healPct) applyHealPct(sk.healPct);
  if(sk.shieldPct) applyShieldPct(sk.shieldPct);
  if(sk.cleanse){
    if(targetMode === 'both'){
      const c1 = clearDebuffGroup('hero');
      const c2 = clearDebuffGroup('companion');
      if(c1) showFloat($('hero-emoji'), '✨净化', '#fef08a');
      if(c2) showFloat($('comp-mini'), '✨净化', '#fef08a');
    } else {
      const target = targetMode === 'companion' ? 'companion' : targetMode === 'hero' ? 'hero' : companionHealTarget();
      if(clearDebuffGroup(target)) showFloat(target === 'hero' ? $('hero-emoji') : $('comp-mini'), '✨净化', '#fef08a');
    }
  }
}
function dealDmgToAll(atk,def,crit,critd,mul,forceCrit){
  let total=0;
  for(const mon of state.currentMonsters){if(mon.hp<=0)continue;const d=calcDmg(atk*mul,heroTargetDef(mon),crit,critd,forceCrit,mon.lvl,state.hero.lvl);let dd=d.dmg;const dr=monsterDamageReduction(mon);if(dr)dd=Math.max(1,Math.floor(dd*(1-dr)));dd=monsterIncomingDamage(mon,dd);mon.hp-=dd;total+=dd;trackDmg('hero',dd);}
  return total;
}
/* 仇恨锁定:把仇恨值最高的存活敌人放到 index 0(英雄/随从/单体技能都打 [0] = 当前焦点) */
function focusHighestThreat(){
  const alive=state.currentMonsters.filter(m=>m.hp>0);
  if(alive.length<=1)return;
  let best=alive[0];
  for(const m of alive)if((m.threat||0)>(best.threat||0))best=m;
  const i=state.currentMonsters.indexOf(best);
  if(i>0){state.currentMonsters.splice(i,1);state.currentMonsters.unshift(best);}
}
/* 手动指定攻击目标(点击敌人):把它的仇恨拉到最高,焦点立即切过去 */
function setManualFocus(uid){
  const m=state.currentMonsters.find(x=>x._uid===uid&&x.hp>0);if(!m)return;
  const prev=state.currentMonsters.find(x=>x&&x.hp>0) || null;
  let mx=0;for(const o of state.currentMonsters)if(o.hp>0)mx=Math.max(mx,o.threat||0);
  m.threat=mx+100;
  focusHighestThreat();
  if(prev !== m) showManualFocusFx(m);
  return m;
}
/* 结算所有死亡敌人(AOE 可能一次放倒多只);世界模式整波清空后才刷新下一波 */
function reapDeadMonsters(){
  let guard=0;
  while(guard++<16){
    const dead=state.currentMonsters.find(m=>m.hp<=0);
    if(!dead)break;
    if(typeof trackKill==='function')trackKill();
    const i=state.currentMonsters.indexOf(dead);
    if(i!==0){state.currentMonsters.splice(i,1);state.currentMonsters.unshift(dead);} // 满足 onMonsterDeath 的 [0]===mon 守卫
    onMonsterDeath(dead);
    if(state.mode!=='world')break; // 其它模式由 onMonsterDeath 自行刷新(单怪)
  }
}

/* 受击减伤增益(旧硬编码减伤 + BUFF_FX.dr)→ 返回受伤倍率(<1) */
function buffDamageReductionMult(){
  if(!state.buffs)return 1;
  const now=Date.now();let m=1;
  const legacy = { shield:0.33, divine:0.45, bark:0.40, iceBarrier:0.40, earthShield:0.33, evasion:0.34 };
  for(const k in legacy){if(state.buffs[k]>now)m*=(1-legacy[k]);}
  if(typeof BUFF_FX==='object'){
    for(const k in BUFF_FX){const fx=BUFF_FX[k];if(fx.dr&&state.buffs[k]>now)m*=(1-fx.dr);}
  }
  return m;
}
function resolveMonsterDamageTaken(mon, rawDamage, opts){
  let taken = Math.max(1, Math.floor(rawDamage || 0));
  const versRate = heroVersDamageReductionRate(mon);
  if(versRate > 0) taken = Math.max(1, Math.floor(taken * (1 - versRate)));
  if(typeof passiveDamageTakenMult === 'function') taken = Math.max(1, Math.floor(taken * passiveDamageTakenMult()));
  taken = Math.max(1, Math.floor(taken * buffDamageReductionMult()));
  taken = Math.max(1, Math.floor(taken * heroDebuffTakenMult()));
  taken = Math.max(1, Math.floor(taken * masteryTakenMult()));
  taken = Math.max(1, Math.floor(taken * talentTakenMult(mon)));
  return monsterDamageFloor(mon, taken, opts);
}
