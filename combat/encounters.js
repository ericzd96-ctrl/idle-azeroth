/* combat/encounters.js — 伤害公式、怪物技巧、首领阶段、世界首领与副本环境 */

/* ---------- 伤害 ---------- */
/* 护甲减伤:乘法+递减+封顶75%。护甲常数随"防守方等级"缩放,使低级攻击无法轻易无视高级护甲,
   反过来高级护甲也永远 floor 不到 0(怪在任何装备水平下都还能打疼你)。取代旧的减法 atk-def*0.5。 */
function armorMitig(def,defLvl){const K=50+(defLvl||1)*40;const d=Math.max(0,def||0);return Math.min(0.75,d/(d+K));}
/* 等级差伤害修正:攻方等级高于守方→增伤,低于→减伤。每级±3%,封顶 0.4~1.6 倍。
   这让"20级装备打60级怪"不再可行——越级时你的伤害被压到 0.4 倍、对方伤害放大到 1.6 倍。 */
/* 满级以后的等级只按 1/3 计:高难内容的血量和攻击已按强度提高,不再用等级差重复惩罚。 */
function lvlForDmg(l){const v=l||1;return v<=MAX_LEVEL?v:MAX_LEVEL+(v-MAX_LEVEL)/3;}
function lvlDmgMult(atkLvl,defLvl){return Math.max(0.4,Math.min(1.6,1+(lvlForDmg(atkLvl)-lvlForDmg(defLvl))*0.03));}
function calcDmg(atk,def,crit,critd,forceCrit,defLvl,atkLvl,opts){
  const isCrit=forceCrit||Math.random()*100<(crit||0);
  let base=Math.max(1,atk*(1-armorMitig(def,defLvl)));
  if(atkLvl!==undefined)base*=lvlDmgMult(atkLvl,defLvl);   // 传了攻方等级才启用等级差修正
  base*=(opts&&opts.tightVar)?(0.95+Math.random()*0.1):(0.85+Math.random()*0.3);   // tightVar:收口浮动到 ±5%(BOSS技能用,避免随机尖峰)
  if(isCrit)base*=(critd/100);
  return {dmg:Math.max(1,Math.floor(base)),crit:isCrit};
}
function getAliveMonsters(){return state.currentMonsters.filter(m=>m.hp>0);}
function worldSearchRemainingMs(now){
  if(state.mode !== 'world' || !state.worldSearch) return 0;
  return Math.max(0, (state.worldSearch.until || 0) - (now || Date.now()));
}
function worldMonsterSearchDelayMs(){
  // 野外搜寻下一批敌人固定 1 秒(2026-07-17,原为 1350~2000ms 且终局地图最多 ~2950ms);战斗加速可进一步缩短
  const speed = Math.max(1, state.battleSpeed || 1);
  return Math.max(250, Math.floor(1000 / speed));
}
function startWorldMonsterSearch(reason){
  if(!state || state.mode !== 'world') return false;
  if(getAliveMonsters().length > 0) return false;
  const now = Date.now();
  const delay = worldMonsterSearchDelayMs();
  const map = typeof getMap === 'function' ? getMap() : null;
  const sub = map?.sub?.[state.currentSubzone] || null;
  state.worldSearch = {
    start: now,
    until: now + delay,
    duration: delay,
    reason: reason || 'clear',
    text: sub ? `在${sub.name}寻找下一批敌人` : '寻找下一批敌人'
  };
  if(typeof markDirty === 'function') markDirty('stage', 'map');
  return true;
}
function waitOrResolveWorldMonsterSearch(now){
  if(!state?.worldSearch) return false;
  if(state.mode !== 'world'){
    state.worldSearch = null;
    return false;
  }
  if(worldSearchRemainingMs(now) > 0){
    if(typeof markDirty === 'function') markDirty('stage');
    return true;
  }
  state.worldSearch = null;
  spawnMonster();
  lastHeroAtk = now;
  lastMonAtk = now;
  if(typeof markDirty === 'function') markDirty('stage', 'map');
  return true;
}
function syncMonsterShieldAura(mon){
  if(!mon) return;
  if((mon._arcaneShield || 0) > 0){
    setMonsterTrickAura(mon, 'shield', { name:'护盾', icon:'🛡️', desc:'' }, 0, { desc:`护盾可吸收 ${fmt(mon._arcaneShield)} 点任意伤害(单次最多吸收75%)` });
  }else if(mon._trickAuras){
    delete mon._trickAuras.shield;
  }
}
function absorbMonsterBarrier(mon, amount, icon){
  amount = Math.max(0, Math.floor(amount || 0));
  if(!mon || amount <= 0) return { remaining:0, absorbed:0 };
  amount = monsterIncomingDamage(mon, amount);
  if(!(mon._arcaneShield > 0)) return { remaining:amount, absorbed:0 };
  const absorbed = shieldAbsorbAmount(mon._arcaneShield, amount);
  mon._arcaneShield -= absorbed;
  const remaining = amount - absorbed;
  if(absorbed > 0){
    showMonsterFloat(mon, (icon || '🛡️') + '-' + absorbed, '#93c5fd', { variant:'shield-break', scale:1.02 });
    pulseMonsterEl(mon, 'shield', 260);
  }
  syncMonsterShieldAura(mon);
  return { remaining, absorbed };
}
function getMonsterBossData(mon){
  if(!mon || !mon.isBoss) return null;
  if(mon.isRareElite && typeof RARE_ELITES !== 'undefined'){
    return RARE_ELITES.find(b => b.key === mon.rareKey) || null;
  }
  if(mon.isWorldBoss && typeof WORLD_BOSSES !== 'undefined'){
    return WORLD_BOSSES.find(b => b.key === mon.wbKey) || null;
  }
  if(state.mode === 'boss'){
    return getMap()?.boss || null;
  }
  if(state.mode === 'dungeon' || state.mode === 'mythic'){
    const dg = DUNGEONS.find(d=>d.key===(state.dungeonState||state.mythicState)?.key);
    if(dg) return (dg.bosses||[]).find(b=>b.name===mon.bossName) || null;
  }
  return null;
}
function ensureMonsterTrickAuras(mon){
  if(!mon) return {};
  if(!mon._trickAuras) mon._trickAuras = {};
  return mon._trickAuras;
}
function setMonsterTrickAura(mon, key, trick, expire, extra){
  if(!mon || !key || !trick) return;
  const auras = ensureMonsterTrickAuras(mon);
  auras[key] = Object.assign({
    key,
    name: trick.name || key,
    icon: trick.icon || '⚡',
    desc: trick.desc || '',
    expire: expire || 0
  }, extra || {});
}
function syncMonsterDoubleAura(mon){
  if(!mon || !mon._trickAuras) return;
  if((mon._nextAtkDouble || 0) > 0){
    const aura = mon._trickAuras.nextDouble;
    if(aura) aura.stacks = mon._nextAtkDouble;
  }else{
    delete mon._trickAuras.nextDouble;
  }
}
function monsterDamageReduction(mon, now){
  if(!mon) return 0;
  const ts = now || Date.now();
  let dr = mon.dmgReduction || 0;
  if(mon._monsterDrBuffUntil && mon._monsterDrBuffUntil > ts) dr = Math.max(dr, mon._monsterDrBuffPct || 0.2);
  return dr;
}
function monsterLeechRate(mon, now){
  if(!mon) return 0;
  const ts = now || Date.now();
  let rate = mon.lifeSteal || 0;
  if(mon._trickLeech && mon._trickLeech > ts) rate = Math.max(rate, (mon._trickLeechPct || 20) / 100);
  return rate;
}
function monsterCritRate(mon, now){
  if(!mon) return 5;
  const ts = now || Date.now();
  let rate = mon.critChance ? mon.critChance * 100 : 5;
  if(mon._trickCrit && mon._trickCrit > ts) rate = Math.max(rate, mon._trickCritPct || 100);
  return rate;
}
function monsterSpeedMult(mon, now){
  if(!mon) return 1;
  const ts = now || Date.now();
  let mult = 1;
  if(mon.spdBuffUntil && mon.spdBuffUntil > ts) mult *= 1.5;
  if(mon._trickSpdBuff && mon._trickSpdBuff > ts) mult *= 1 + ((mon._trickSpdPct || 50) / 100);
  return mult;
}
function monsterAttackValue(mon, now){
  if(!mon) return 0;
  const ts = now || Date.now();
  let atk = mon.atk;
  if(mon._trickAtkBuff && mon._trickAtkBuff > ts) atk = Math.floor(atk * (1 + ((mon._trickAtkPct || 50) / 100)));
  return atk;
}
function monsterHasActiveAura(mon, key, now){
  if(!mon?._trickAuras) return false;
  const aura = mon._trickAuras[key];
  if(!aura) return false;
  const ts = now || Date.now();
  if(aura.expire && aura.expire > ts) return true;
  if(key === 'nextDouble') return (mon._nextAtkDouble || 0) > 0;
  if(key === 'shield') return (mon._arcaneShield || 0) > 0;
  return false;
}
function summonMonsterAlly(mon, skill, now){
  const theme = skill.summonTheme || 'generic';
  const cfg = MON_SUPPORT_SUMMONS[theme] || MON_SUPPORT_SUMMONS.generic;
  const living = (state.currentMonsters || []).filter(x => x && x.hp > 0);
  const ownAdds = living.filter(x => x._summonerId === mon._uid).length;
  const maxAdds = mon.isBoss ? 3 : 2;
  const count = Math.max(0, Math.min(skill.summonCount || 1, maxAdds - ownAdds, (mon.isBoss ? 6 : 4) - living.length));
  if(count <= 0) return 0;
  for(let i = 0; i < count; i++){
    const summonName = (cfg.icon || '👹') + choice(cfg.names || ['爪牙']);
    const lvl = Math.max(1, mon.lvl - (skill.summonLvlOffset || 2));
    const add = makeMonster(summonName, lvl, false, 'common');
    add.hpMax = Math.max(20, Math.floor(mon.hpMax * (skill.summonHpPct || 0.18)));
    add.hp = add.hpMax;
    add.atk = Math.max(1, Math.floor(mon.atk * (skill.summonAtkPct || 0.35)));
    add.def = Math.max(0, Math.floor(mon.def * (skill.summonDefPct || 0.45)));
    add.baseGold = 0; add.baseXp = 0; add.goldReward = 0; add.honorReward = 0; add.dropRate = 0; add.gemChance = 0;
    add.maxRarity = 'common';
    add._summoned = true;
    add._summonerId = mon._uid;
    add._summonerName = mon.bossName || mon.name || '敌人';
    add._summonerIsBoss = !!mon.isBoss;
    add._monSupportSkills = [];
    add._supportSkillCooldowns = {};
    state.currentMonsters.push(add);
  }
  if(typeof markDirty === 'function') markDirty('stage');
  return count;
}
function canUseMonsterSupportSkill(mon, skill, now){
  if(!mon || !skill) return false;
  if(skill.healPct && mon.hp >= mon.hpMax * 0.92) return false;
  if(skill.shieldPct && mon._arcaneShield > mon.hpMax * Math.max(0.08, (skill.shieldPct || 0) * 0.6)) return false;
  if(skill.atkBuffSecs && monsterHasActiveAura(mon, 'atk', now)) return false;
  if(skill.spdBuffSecs && monsterHasActiveAura(mon, 'spd', now)) return false;
  if(skill.defBuffSecs && monsterHasActiveAura(mon, 'def', now)) return false;
  if(skill.drBuffSecs && monsterHasActiveAura(mon, 'dr', now)) return false;
  if(skill.leechBuffSecs && monsterHasActiveAura(mon, 'leech', now)) return false;
  if(skill.critBuffSecs && monsterHasActiveAura(mon, 'crit', now)) return false;
  if(skill.summonCount){
    const living = (state.currentMonsters || []).filter(x => x && x.hp > 0);
    const ownAdds = living.filter(x => x._summonerId === mon._uid).length;
    if(ownAdds >= (mon.isBoss ? 3 : 2)) return false;
  }
  return true;
}
function heroHasDebuff(key, now){
  const ts = now || Date.now();
  return !!(state.heroDebuffs && state.heroDebuffs[key] && state.heroDebuffs[key].expire > ts);
}
function monsterCombatSkillWeight(mon, skill, now){
  let score = 10 + (skill.mul || 1) * 2;
  if(skill.dot && !heroHasDebuff('burn', now)) score += 10;
  if(skill.slow && !heroHasDebuff('chill', now)) score += 9;
  if(skill.weaken && !heroHasDebuff('weaken', now)) score += 10;
  if(skill.silence && !heroHasDebuff('silence', now)) score += 14;
  if(skill.disarm && !heroHasDebuff('disarm', now)) score += 14;
  if(skill.fear && !heroHasDebuff('fear', now)) score += 13;
  if(skill.freeze && !heroHasDebuff('freeze', now)) score += 13;
  if(skill.cripple && !heroHasDebuff('cripple', now)) score += 11;
  if(skill.decay && !heroHasDebuff('decay', now)) score += 11;
  if(skill.decay2 && !heroHasDebuff('decay2', now)) score += 13;
  if(skill.brittle && !heroHasDebuff('brittle', now)) score += 12;
  if(skill.soulLink && !heroHasDebuff('soulLink', now)) score += 12;
  if(skill.revenge && !heroHasDebuff('vulnerable', now)) score += 11;
  if(skill.manaDrain && state.resource > state.resourceMax * 0.35) score += 8;
  if(skill.stun) score += 7;
  if(mon._lastSkillName === skill.name) score -= 4;
  return score;
}
function getReadyMonsterCombatSkill(mon, now){
  const pool = mon?._monSkills?.length ? mon._monSkills : (mon?._monSkill ? [mon._monSkill] : []);
  if(!pool.length) return null;
  const scored = pool.map(skill => ({ skill, weight: monsterCombatSkillWeight(mon, skill, now) }));
  return pickWeightedSkill(scored);
}
function getReadyMonsterSupportSkill(mon, now){
  const pool = mon?._monSupportSkills || [];
  if(!pool.length) return null;
  const ready = pool.filter(skill => {
    const expire = mon._supportSkillCooldowns?.[skill.name] || 0;
    return expire <= now && canUseMonsterSupportSkill(mon, skill, now);
  });
  if(!ready.length) return null;
  const scored = ready.map(skill => {
    let score = 10;
    if(skill.healPct && mon.hp < mon.hpMax * 0.55) score += 40;
    if(skill.shieldPct && (!mon._arcaneShield || mon._arcaneShield < mon.hpMax * 0.08)) score += 24;
    if(skill.summonCount) score += 12;
    if(skill.drBuffSecs && mon.hp < mon.hpMax * 0.7) score += 18;
    if(skill.atkBuffSecs || skill.critBuffSecs || skill.spdBuffSecs) score += mon.isBoss ? 16 : 8;
    return { skill, weight: score };
  });
  return pickWeightedSkill(scored);
}
function isPassiveMonsterSupportTrick(skill){
  if(!skill) return false;
  return !!(skill.passiveTrigger || skill.type === 'support' || skill.type === 'buff' || skill.type === 'summon' || skill.type === 'heal' ||
    skill.healPct || skill.shieldPct || skill.summonCount || skill.atkBuffSecs || skill.spdBuffSecs ||
    skill.defBuffSecs || skill.drBuffSecs || skill.critBuffSecs || skill.leechBuffSecs || skill.nextDouble);
}
function monsterSkillDangerLevel(skill){
  if(!skill) return 0;
  if(skill.threat === 'extreme') return 2;
  if(skill.threat === 'high') return 2;
  if(skill.threat === 'medium') return 1;
  let score = 0;
  if((skill.mul || 0) >= 5) score += 2;
  else if((skill.mul || 0) >= 3) score += 1;
  if(skill.aoe) score += 1;
  if(skill.alwaysCrit) score += 1;
  if(skill.stun || skill.silence || skill.disarm || skill.fear || skill.freeze) score += 2;
  if(skill.summonCount || skill.spdBuff || skill.atkBuffSecs || skill.drBuffSecs || skill.defBuffSecs) score += 1;
  return score >= 4 ? 2 : score >= 2 ? 1 : 0;
}
function buildInterruptedBossResidual(skill){
  if(!skill || skill.interruptPolicy !== 'soft') return null;
  const out = {
    name:`${skill.name}·余波`,
    icon:skill.icon || '✨',
    type:'support',
    desc:'被打断后仍留下部分余波',
  };
  let hasEffect = false;
  if(skill.healPct){ out.healPct = +(bossSkillHealPct(skill.healPct) * 0.45).toFixed(3); hasEffect = true; }
  if(skill.shieldPct){ out.shieldPct = +(skill.shieldPct * 0.5).toFixed(3); hasEffect = true; }
  if(skill.atkBuffSecs){ out.atkBuffSecs = Math.max(3, Math.floor(skill.atkBuffSecs * 0.55)); out.atkBuffPct = Math.max(10, Math.floor((skill.atkBuffPct || 30) * 0.55)); hasEffect = true; }
  if(skill.spdBuffSecs){ out.spdBuffSecs = Math.max(3, Math.floor(skill.spdBuffSecs * 0.55)); out.spdBuffPct = Math.max(10, Math.floor((skill.spdBuffPct || 25) * 0.55)); hasEffect = true; }
  if(skill.defBuffSecs){ out.defBuffSecs = Math.max(3, Math.floor(skill.defBuffSecs * 0.55)); out.defBuffPct = Math.max(10, Math.floor((skill.defBuffPct || 25) * 0.55)); hasEffect = true; }
  if(skill.drBuffSecs){ out.drBuffSecs = Math.max(3, Math.floor(skill.drBuffSecs * 0.55)); out.drBuffPct = +Math.max(0.08, (skill.drBuffPct || 0.2) * 0.55).toFixed(2); hasEffect = true; }
  if(skill.critBuffSecs){ out.critBuffSecs = Math.max(3, Math.floor(skill.critBuffSecs * 0.55)); out.critBuffPct = Math.max(10, Math.floor((skill.critBuffPct || 25) * 0.55)); hasEffect = true; }
  if(skill.leechBuffSecs){ out.leechBuffSecs = Math.max(3, Math.floor(skill.leechBuffSecs * 0.55)); out.leechBuffPct = Math.max(8, Math.floor((skill.leechBuffPct || 18) * 0.55)); hasEffect = true; }
  if(skill.summonCount){
    if((skill.summonCount || 0) >= 2){
      out.summonCount = 1;
      out.summonTheme = skill.summonTheme;
      hasEffect = true;
    } else if(!hasEffect){
      out.shieldPct = 0.08;
      hasEffect = true;
    }
  }
  return hasEffect ? out : null;
}
function applyMonsterSupportSkill(mon, skill, now, opts){
  if(!mon || !skill) return false;
  if(!mon._supportSkillCooldowns) mon._supportSkillCooldowns = {};
  mon._supportSkillCooldowns[skill.name] = now + (skill.cd || 14000);
  let used = false;
  if(opts?.announce !== false){
    log(`${skill.icon || '✨'} ${mon.bossName || mon.name} 释放了 ${skill.name}!`,'bad');
    showMonsterFloat(mon, (skill.icon || '✨') + skill.name + '!', '#93c5fd', { variant:'boss', scale:1.08 });
    pulseMonsterEl(mon, 'bosscast', 300);
  }
  if(skill.healPct){
    const heal = bossSkillHealAmount(mon, skill.healPct);
    mon.hp = Math.min(mon.hpMax, mon.hp + heal);
    showMonsterFloat(mon, '💚+' + heal, '#6ee7b7', { variant:'heal', scale:1.05 });
    pulseMonsterEl(mon, 'heal', 240);
    used = true;
  }
  if(skill.shieldPct){
    const shield = Math.max(1, Math.floor(mon.hpMax * skill.shieldPct));
    mon._arcaneShield = (mon._arcaneShield || 0) + shield;
    syncMonsterShieldAura(mon);
    showMonsterFloat(mon, '🛡️+' + shield, '#93c5fd', { variant:'shield', scale:1.04 });
    pulseMonsterEl(mon, 'shield', 260);
    used = true;
  }
  if(skill.atkBuffSecs){
    mon._trickAtkBuff = now + skill.atkBuffSecs * 1000;
    mon._trickAtkPct = skill.atkBuffPct || 30;
    setMonsterTrickAura(mon, 'atk', skill, mon._trickAtkBuff);
    used = true;
  }
  if(skill.spdBuffSecs){
    mon._trickSpdBuff = now + skill.spdBuffSecs * 1000;
    mon._trickSpdPct = skill.spdBuffPct || 35;
    setMonsterTrickAura(mon, 'spd', skill, mon._trickSpdBuff);
    used = true;
  }
  if(skill.defBuffSecs){
    mon._trickDefBuff = now + skill.defBuffSecs * 1000;
    mon._trickDefPct = skill.defBuffPct || 35;
    setMonsterTrickAura(mon, 'def', skill, mon._trickDefBuff);
    used = true;
  }
  if(skill.drBuffSecs){
    mon._monsterDrBuffUntil = now + skill.drBuffSecs * 1000;
    mon._monsterDrBuffPct = skill.drBuffPct || 0.25;
    setMonsterTrickAura(mon, 'dr', skill, mon._monsterDrBuffUntil);
    used = true;
  }
  if(skill.leechBuffSecs){
    mon._trickLeech = now + skill.leechBuffSecs * 1000;
    mon._trickLeechPct = skill.leechBuffPct || 18;
    setMonsterTrickAura(mon, 'leech', skill, mon._trickLeech);
    used = true;
  }
  if(skill.critBuffSecs){
    mon._trickCrit = now + skill.critBuffSecs * 1000;
    mon._trickCritPct = skill.critBuffPct || 35;
    setMonsterTrickAura(mon, 'crit', skill, mon._trickCrit);
    used = true;
  }
  if(skill.nextDouble){   // 普攻追击:接下来 N 次普通攻击会追加一次打击
    mon._nextAtkDouble = (mon._nextAtkDouble || 0) + skill.nextDouble;
    setMonsterTrickAura(mon, 'nextDouble', skill, 0, { stacks:mon._nextAtkDouble, desc:`接下来 ${mon._nextAtkDouble} 次普攻会追加一次打击` });
    used = true;
  }
  if(skill.summonCount){
    const summoned = summonMonsterAlly(mon, skill, now);
    if(summoned > 0){
      log(`👥 ${mon.bossName || mon.name} 召来了 ${summoned} 个援军!`,'bad');
      used = true;
    }
  }
  return used;
}
function applyDungeonBossPhase(mon, phase, now){
  if(!mon || !phase) return false;
  const mod = phase.mod || {};
  if(state.dungeonState) state.dungeonState.bossPhasesTriggered = (state.dungeonState.bossPhasesTriggered || 0) + 1;
  const skill = {
    name: phase.name,
    icon: phase.icon || '⚔️',
    shieldPct: mod.shieldPct,
    atkBuffSecs: mod.atkBuffSecs,
    atkBuffPct: mod.atkBuffPct,
    spdBuffSecs: mod.spdBuffSecs,
    spdBuffPct: mod.spdBuffPct,
    defBuffSecs: mod.defBuffSecs,
    defBuffPct: mod.defBuffPct,
    critBuffSecs: mod.critBuffSecs,
    critBuffPct: mod.critBuffPct,
    leechBuffSecs: mod.leechBuffSecs,
    leechBuffPct: mod.leechBuffPct,
    summonCount: mod.summonCount,
    summonTheme: mod.summonTheme,
    cd: 60000,
  };
  applyMonsterSupportSkill(mon, skill, now, { announce:false });
  if(mod.phaseDamagePct){
    const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.phaseDamagePct));
    applyHeroDamage(dmg, mon, { label:t=>(phase.icon || '⚔️') + '-' + t, color:'#fb7185', now });
    if(typeof processTalentLowHp === 'function') processTalentLowHp(mon, now);
  }
  if(mod.heroDebuff && typeof applyHeroDebuff === 'function'){
    applyHeroDebuff(mod.heroDebuff, mod.heroDebuffMs || 6000);
  }
  if(mod.manaDrainPct && state.resourceMax){
    const drain = Math.min(state.resource || 0, Math.floor(state.resourceMax * mod.manaDrainPct));
    if(drain > 0){
      state.resource = Math.max(0, state.resource - drain);
      showFloat($('hero-emoji'), '💧-' + drain, '#93c5fd', { variant:'status', scale:1.04 });
    }
  }
  showMonsterFloat(mon, `${phase.icon || '⚔️'}${phase.name}`, '#fb7185', { variant:'boss', scale:1.12, important:true });
  showBossPhaseFx(mon, phase.name, { icon:phase.icon || '⚔️', desc:phase.desc || '', type:'phase', danger:!!mod.phaseDamagePct || !!mod.heroDebuff });
  pulseMonsterEl(mon, 'bosscast', 320);
  log(`⚔️ 契约阶段: ${mon.bossName || mon.name} 触发 ${phase.icon || ''}${phase.name}! ${phase.desc || ''}`, 'bad');
  return true;
}
function checkDungeonBossPhases(mon, now){
  if(state.mode !== 'dungeon' || !mon?.isBoss || !state.dungeonState || !mon.bossName) return;
  const ds = state.dungeonState;
  if(!(ds.contractLevel > 0) || typeof getDungeonBossPhases !== 'function') return;
  const dg = DUNGEONS.find(d => d.key === ds.key);
  if(!dg) return;
  const phases = getDungeonBossPhases(dg, mon.bossName, ds.contractLevel);
  if(!phases.length) return;
  const hpFrac = mon.hpMax > 0 ? mon.hp / mon.hpMax : 1;
  let seen = mon._dungeonBossPhaseSeen;
  if(mon._councilGroupKey){
    ds._councilBossPhaseSeen = ds._councilBossPhaseSeen || {};
    seen = ds._councilBossPhaseSeen[mon._councilGroupKey] || {};
    ds._councilBossPhaseSeen[mon._councilGroupKey] = seen;
  }else{
    mon._dungeonBossPhaseSeen = mon._dungeonBossPhaseSeen || {};
    seen = mon._dungeonBossPhaseSeen;
  }
  for(const phase of phases){
    if(hpFrac <= phase.threshold && !seen[phase.phaseKey]){
      seen[phase.phaseKey] = 1;
      applyDungeonBossPhase(mon, phase, now);
    }
  }
}
function applyWorldBossContractPhase(mon, phase, encounter, now){
  if(!mon || !phase || !encounter) return false;
  const mod = phase.mod || {};
  encounter.bossPhasesTriggered = (encounter.bossPhasesTriggered || 0) + 1;
  const skill = {
    name: phase.name,
    icon: phase.icon || '⚔️',
    shieldPct: mod.shieldPct,
    atkBuffSecs: mod.atkBuffSecs,
    atkBuffPct: mod.atkBuffPct,
    spdBuffSecs: mod.spdBuffSecs,
    spdBuffPct: mod.spdBuffPct,
    defBuffSecs: mod.defBuffSecs,
    defBuffPct: mod.defBuffPct,
    critBuffSecs: mod.critBuffSecs,
    critBuffPct: mod.critBuffPct,
    leechBuffSecs: mod.leechBuffSecs,
    leechBuffPct: mod.leechBuffPct,
    summonCount: mod.summonCount,
    summonTheme: mod.summonTheme,
    cd: 60000,
  };
  applyMonsterSupportSkill(mon, skill, now, { announce:false });
  if(mod.phaseDamagePct){
    const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.phaseDamagePct));
    applyHeroDamage(dmg, mon, { label:t=>(phase.icon || '⚔️') + '-' + t, color:'#fb7185', now });
    if(typeof processTalentLowHp === 'function') processTalentLowHp(mon, now);
  }
  if(mod.heroDebuff && typeof applyHeroDebuff === 'function'){
    applyHeroDebuff(mod.heroDebuff, mod.heroDebuffMs || 6000);
  }
  if(mod.manaDrainPct && state.resourceMax){
    const drain = Math.min(state.resource || 0, Math.floor(state.resourceMax * mod.manaDrainPct));
    if(drain > 0){
      state.resource = Math.max(0, state.resource - drain);
      showFloat($('hero-emoji'), '💧-' + drain, '#93c5fd', { variant:'status', scale:1.04 });
    }
  }
  showMonsterFloat(mon, `${phase.icon || '⚔️'}${phase.name}`, '#fb7185', { variant:'boss', scale:1.12, important:true });
  showBossPhaseFx(mon, phase.name, { icon:phase.icon || '⚔️', desc:phase.desc || '', type:'phase', danger:!!mod.phaseDamagePct || !!mod.heroDebuff });
  pulseMonsterEl(mon, 'bosscast', 320);
  log(`🌌 世界Boss阶段: ${mon.bossName || mon.name} 触发 ${phase.icon || ''}${phase.name}! ${phase.desc || ''}`, 'bad');
  return true;
}
function checkWorldBossContractPhases(mon, now){
  if(state.mode !== 'worldboss' || !mon?.isWorldBoss || !state.worldBoss?.activeEncounter || !mon.bossName) return;
  const encounter = state.worldBoss.activeEncounter;
  if(!Array.isArray(encounter.phases) || !encounter.phases.length) return;
  const hpFrac = mon.hpMax > 0 ? mon.hp / mon.hpMax : 1;
  mon._worldBossPhaseSeen = mon._worldBossPhaseSeen || {};
  for(const phase of encounter.phases){
    if(hpFrac <= phase.threshold && !mon._worldBossPhaseSeen[phase.phaseKey]){
      mon._worldBossPhaseSeen[phase.phaseKey] = 1;
      applyWorldBossContractPhase(mon, phase, encounter, now);
    }
  }
}
function applyWorldBossAssaultEffects(encounter, mon, now){
  if(state.mode !== 'worldboss' || !encounter?.assaults?.length || !mon) return;
  const beforeHits = encounter.assaultHits || 0;
  for(const assault of encounter.assaults){
    const mod = assault.mod || {};
    const prefix = `wb:${assault.key}`;
    if(mod.drainTickMs && now - (encounter[`${prefix}:drain`] || 0) > mod.drainTickMs){
      encounter[`${prefix}:drain`] = now;
      const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 0) * (mod.resourceDrainPct || 0.1)));
      if(drain > 0){
        state.resource = Math.max(0, state.resource - drain);
        showFloat($('hero-emoji'), `${assault.icon || '💧'}-${drain}`, '#93c5fd', { variant:'status', scale:1.04 });
        encounter.assaultHits = (encounter.assaultHits || 0) + 1;
      }
    }
    if(mod.poisonTickMs && now - (encounter[`${prefix}:poison`] || 0) > mod.poisonTickMs){
      encounter[`${prefix}:poison`] = now;
      const dps = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.poisonDpsPct || 0.015)));
      applyHeroDebuff('burn', mod.poisonMs || 4200, { dps });
      showFloat($('hero-emoji'), `${assault.icon || '☣️'}侵蚀`, '#a3e635', { variant:'status', scale:1.04 });
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.ceilingTickMs && now - (encounter[`${prefix}:ceiling`] || 0) > mod.ceilingTickMs){
      encounter[`${prefix}:ceiling`] = now;
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.ceilingDamagePct || 0.05)));
      applyHeroDamage(dmg, mon, { label:t=>(assault.icon || '🌠') + '-' + t, color:'#f59e0b', now });
      if(mod.stunMs){
        state.heroStunUntil = Math.max(state.heroStunUntil || 0, now + mod.stunMs);
        showFloat($('hero-emoji'), '💫震荡', '#fde047', { variant:'status', scale:1.04 });
      }
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.shieldTickMs && now - (encounter[`${prefix}:shield`] || 0) > mod.shieldTickMs){
      encounter[`${prefix}:shield`] = now;
      for(const target of (state.currentMonsters || [])){
        if(!target || target.hp <= 0) continue;
        const shield = Math.max(1, Math.floor(target.hpMax * (mod.monsterShieldPct || 0.04)));
        target._arcaneShield = (target._arcaneShield || 0) + shield;
        syncMonsterShieldAura(target);
        showMonsterFloat(target, `${assault.icon || '🔷'}盾`, '#93c5fd');
      }
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.weakenTickMs && now - (encounter[`${prefix}:weaken`] || 0) > mod.weakenTickMs){
      encounter[`${prefix}:weaken`] = now;
      applyHeroDebuff('weaken', mod.weakenMs || 5000);
      showFloat($('hero-emoji'), `${assault.icon || '🌫️'}虚弱`, '#fca5a5', { variant:'status', scale:1.04 });
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.silenceTickMs && now - (encounter[`${prefix}:silence`] || 0) > mod.silenceTickMs){
      encounter[`${prefix}:silence`] = now;
      applyHeroDebuff('silence', mod.silenceMs || 1200);
      showFloat($('hero-emoji'), `${assault.icon || '🔒'}沉默`, '#c4b5fd', { variant:'status', scale:1.04 });
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.heroDebuff && now - (encounter[`${prefix}:heroDebuff`] || 0) > (mod.heroDebuffTickMs || mod.ceilingTickMs || 13000)){
      encounter[`${prefix}:heroDebuff`] = now;
      applyHeroDebuff(mod.heroDebuff, mod.heroDebuffMs || 4800);
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
    if(mod.executePulsePct && mon.isBoss && mon.hpMax > 0 && mon.hp / mon.hpMax <= (mod.executeBelow || 0.35) && now - (encounter[`${prefix}:execute`] || 0) > 9000){
      encounter[`${prefix}:execute`] = now;
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.executePulsePct));
      applyHeroDamage(dmg, mon, { label:t=>(assault.icon || '⚔️') + '-' + t, color:'#fb7185', now });
      encounter.assaultHits = (encounter.assaultHits || 0) + 1;
    }
  }
  if((encounter.assaultHits || 0) !== beforeHits && typeof markDirty === 'function') markDirty('hero', 'stage');
}
function advanceWorldBossPressure(encounter, mon, now){
  const nightmareLevel = Math.max(0, Math.floor(encounter?.nightmareLevel || encounter?.contractLevel || 0));
  if(state.mode !== 'worldboss' || !nightmareLevel || !mon?.isWorldBoss) return;
  const interval = Math.max(5600, 15500 - nightmareLevel * 1450);
  if(now - (encounter.lastPressureAt || 0) < interval) return;
  encounter.lastPressureAt = now;
  encounter.pressure = Math.min(18, (encounter.pressure || 0) + 1);
  encounter.maxPressure = Math.max(encounter.maxPressure || 0, encounter.pressure);
  mon.atk = Math.max(1, Math.floor(mon.atk * (1 + 0.020 * nightmareLevel)));
  mon.def = Math.max(1, Math.floor(mon.def * (1 + 0.014 * nightmareLevel)));
  const shield = Math.max(1, Math.floor(mon.hpMax * (0.018 + nightmareLevel * 0.008)));
  mon._arcaneShield = (mon._arcaneShield || 0) + shield;
  syncMonsterShieldAura(mon);
  const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (0.016 + nightmareLevel * 0.007)));
  applyHeroDamage(dmg, mon, { label:t=>'🔥-' + t, color:'#fb7185', now });
  if(encounter.pressure % 2 === 0) applyHeroDebuff('weaken', 3000 + nightmareLevel * 650);
  showMonsterFloat(mon, `🔥压迫${encounter.pressure}`, '#fb7185', { variant:'boss', scale:1.08 });
  log(`🔥 世界Boss压迫升至 ${encounter.pressure}: ${mon.bossName || mon.name} 的攻击、防御与护盾进一步提升`, 'bad');
  if(typeof markDirty === 'function') markDirty('hero', 'stage');
}


function applyDungeonTimerPressure(ds, mon, now){
  const timer = ds?.timer;
  if(state.mode !== 'dungeon' || !timer || !mon) return;
  const remaining = dungeonTimerRemaining(ds, now);
  if(remaining > 0) return;
  if(!timer.expired){
    timer.expired = true;
    timer.overtimeStartedAt = now;
    timer.lastOvertimePulse = now - 12000;
    log('⏳ 限时挑战已超时!副本压迫开始叠加', 'bad');
  }
  if(now - (timer.lastOvertimePulse || 0) < 15000) return;
  timer.lastOvertimePulse = now;
  timer.overtimeStacks = Math.min(12, (timer.overtimeStacks || 0) + 1);
  timer.overtimePulses = (timer.overtimePulses || 0) + 1;
  const stack = timer.overtimeStacks;
  const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (0.035 + stack * 0.004)));
  applyHeroDamage(dmg, mon, { label:t=>'⏳-' + t, color:'#fb7185', now });
  if(typeof applyHeroDebuff === 'function') applyHeroDebuff('vulnerable', 4500);
  for(const target of (state.currentMonsters || [])){
    if(!target || target.hp <= 0) continue;
    target.atk = Math.floor(target.atk * 1.03);
    const shield = Math.max(1, Math.floor(target.hpMax * (0.015 + stack * 0.002)));
    target._arcaneShield = (target._arcaneShield || 0) + shield;
    syncMonsterShieldAura(target);
    showMonsterFloat(target, `⏳压迫${stack}`, '#fb7185');
  }
  if(typeof markDirty === 'function') markDirty('hero', 'stage');
}
function applyCouncilBossMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  const groups = {};
  for(const m of (state.currentMonsters || [])){
    if(m && m.hp > 0 && m._councilGroupKey){
      if(!groups[m._councilGroupKey]) groups[m._councilGroupKey] = [];
      groups[m._councilGroupKey].push(m);
    }
  }
  for(const key in groups){
    const members = groups[key];
    if(members.length <= 1) continue;
    const lead = members[0];
    if(lead._councilGroupName === '双子皇帝' && now - ((state._councilTwinHeal || {})[key] || 0) > 12000){
      state._councilTwinHeal = state._councilTwinHeal || {};
      state._councilTwinHeal[key] = now;
      let low = members[0];
      for(const m of members) if((m.hp / Math.max(1, m.hpMax)) < (low.hp / Math.max(1, low.hpMax))) low = m;
      const heal = Math.max(1, Math.floor(low.hpMax * 0.045));
      low.hp = Math.min(low.hpMax, low.hp + heal);
      showMonsterFloat(low, `👑双生+${heal}`, '#facc15', { variant:'heal', scale:1.04 });
      log('👑 双子皇帝仍互相支援,恢复了伤势', 'bad');
    } else if(/议会|综合体|猎群/.test(lead._councilGroupName || '') && now - ((state._councilCoordination || {})[key] || 0) > 14000){
      state._councilCoordination = state._councilCoordination || {};
      state._councilCoordination[key] = now;
      for(const m of members){
        const shield = Math.max(1, Math.floor(m.hpMax * 0.025));
        m._arcaneShield = (m._arcaneShield || 0) + shield;
        syncMonsterShieldAura(m);
        showMonsterFloat(m, '⚖️协同', '#facc15');
      }
    }
  }
}
