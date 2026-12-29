/* combat/encounters.js — 伤害公式、怪物技巧、首领阶段、世界首领与副本环境 */

/* ---------- 伤害 ---------- */
/* 护甲减伤:乘法+递减+封顶75%。护甲常数随"防守方等级"缩放,使低级攻击无法轻易无视高级护甲,
   反过来高级护甲也永远 floor 不到 0(怪在任何装备水平下都还能打疼你)。取代旧的减法 atk-def*0.5。 */
function armorMitig(def,defLvl){const K=50+(defLvl||1)*40;const d=Math.max(0,def||0);return Math.min(0.75,d/(d+K));}
/* 等级差伤害修正:攻方等级高于守方→增伤,低于→减伤。每级±3%,封顶 0.4~1.6 倍。
   这让"20级装备打60级怪"不再可行——越级时你的伤害被压到 0.4 倍、对方伤害放大到 1.6 倍。 */
function lvlDmgMult(atkLvl,defLvl){return Math.max(0.4,Math.min(1.6,1+((atkLvl||1)-(defLvl||1))*0.03));}
function calcDmg(atk,def,crit,critd,forceCrit,defLvl,atkLvl,opts){
  const isCrit=forceCrit||Math.random()*100<(crit||0);
  let base=Math.max(1,atk*(1-armorMitig(def,defLvl)));
  if(atkLvl!==undefined)base*=lvlDmgMult(atkLvl,defLvl);   // 传了攻方等级才启用等级差修正
  base*=(opts&&opts.tightVar)?(0.95+Math.random()*0.1):(0.85+Math.random()*0.3);   // tightVar:收口浮动到 ±5%(BOSS技能用,避免随机尖峰)
  if(isCrit)base*=(critd/100);
  return {dmg:Math.max(1,Math.floor(base)),crit:isCrit};
}
function getPrimaryMonster(){return state.currentMonsters[0];}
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
function bossTrickList(bossData){
  if(!bossData) return [];
  if(Array.isArray(bossData.tricks) && bossData.tricks.length) return bossData.tricks;
  if(Array.isArray(bossData.passive?.tricks) && bossData.passive.tricks.length) return bossData.passive.tricks;
  const skillTricks = [];
  for(const sk of (bossData.skills || [])){
    if(Array.isArray(sk?.tricks) && sk.tricks.length) skillTricks.push(...sk.tricks);
  }
  return skillTricks;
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
function bossTrickAvailable(mon, trick, hpFrac, now){
  if(!trick) return false;
  if(typeof trick.hpBelow === 'number' && hpFrac > trick.hpBelow) return false;
  if(typeof trick.hpAbove === 'number' && hpFrac < trick.hpAbove) return false;
  if(isPassiveMonsterSupportTrick(trick) && !canUseMonsterSupportSkill(mon, trick, now || Date.now())) return false;
  return true;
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
const BOSS_CAST_THREAT_META = {
  low: { label:'压制', bar:'linear-gradient(90deg,#fbbf24,#f59e0b)', text:'#fde68a' },
  medium: { label:'危险', bar:'linear-gradient(90deg,#fb923c,#f97316)', text:'#fdba74' },
  high: { label:'高危', bar:'linear-gradient(90deg,#ef4444,#dc2626)', text:'#fca5a5' },
  extreme: { label:'致命', bar:'linear-gradient(90deg,#b91c1c,#7f1d1d)', text:'#fecaca' },
};
function bossCastThreatMeta(skill){
  return BOSS_CAST_THREAT_META[skill?.threat] || BOSS_CAST_THREAT_META.low;
}
function bossInterruptTag(skill){
  if(skill?.interruptPolicy === 'hard') return '必断';
  if(skill?.interruptPolicy === 'soft') return '断后削弱';
  if(skill?.interruptPolicy === 'none') return '不可断';
  return '可断';
}
function bossCastBarStyle(skill, threatMeta){
  if(skill?.interruptPolicy === 'hard') return 'linear-gradient(90deg,#ef4444,#7f1d1d)';
  if(skill?.interruptPolicy === 'soft') return 'linear-gradient(90deg,#fbbf24,#f97316)';
  if(skill?.interruptPolicy === 'none') return 'linear-gradient(90deg,#60a5fa,#2563eb)';
  return threatMeta?.bar || BOSS_CAST_THREAT_META.low.bar;
}
const BOSS_CAST_WRAP_FX_CLASSES = ['cast-low','cast-medium','cast-high','cast-extreme','cast-empowered','cast-interruptible','cast-uninterruptible','cast-final'];
const BOSS_CAST_FILL_FX_CLASSES = ['cast-striped','cast-final-fill'];
function updateBossCastBarFx(cast, pct, remainMs){
  const wrap = document.getElementById('boss-cast-bar-wrap');
  const fill = document.getElementById('boss-b-cast');
  if(!wrap || !fill) return;
  const threat = cast?.threat || 'low';
  const finalWindow = pct >= 65 || remainMs <= 900;
  wrap.classList.toggle('cast-low', threat === 'low');
  wrap.classList.toggle('cast-medium', threat === 'medium');
  wrap.classList.toggle('cast-high', threat === 'high');
  wrap.classList.toggle('cast-extreme', threat === 'extreme');
  wrap.classList.toggle('cast-empowered', !!cast?._empowered && cast.interruptPolicy !== 'none');
  wrap.classList.toggle('cast-interruptible', cast?.interruptPolicy !== 'none');
  wrap.classList.toggle('cast-uninterruptible', cast?.interruptPolicy === 'none');
  wrap.classList.toggle('cast-final', finalWindow);
  fill.classList.toggle('cast-striped', cast?.interruptPolicy !== 'none' || threat === 'high' || threat === 'extreme' || !!cast?._empowered);
  fill.classList.toggle('cast-final-fill', finalWindow);
}
function clearBossCastBarFx(){
  const wrap = document.getElementById('boss-cast-bar-wrap');
  const fill = document.getElementById('boss-b-cast');
  if(wrap) wrap.classList.remove(...BOSS_CAST_WRAP_FX_CLASSES);
  if(fill) fill.classList.remove(...BOSS_CAST_FILL_FX_CLASSES);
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
    if(opts?.announce !== false) recordCombatSkillAmount(mon.isBoss ? 'boss' : 'enemy', 'heal', skill.name, heal, {
      target:'自身',
      force:true,
      icon:skill.icon || '',
      school:'heal',
      threat:mon.isBoss ? 'high' : ''
    });
    used = true;
  }
  if(skill.shieldPct){
    const shield = Math.max(1, Math.floor(mon.hpMax * skill.shieldPct));
    mon._arcaneShield = (mon._arcaneShield || 0) + shield;
    syncMonsterShieldAura(mon);
    showMonsterFloat(mon, '🛡️+' + shield, '#93c5fd', { variant:'shield', scale:1.04 });
    pulseMonsterEl(mon, 'shield', 260);
    if(opts?.announce !== false) recordCombatSkillAmount(mon.isBoss ? 'boss' : 'enemy', 'shield', skill.name, shield, {
      target:'自身',
      force:true,
      icon:skill.icon || '',
      school:'shield',
      threat:mon.isBoss ? 'high' : ''
    });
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
  if(used && opts?.announce !== false) showEnemySupportSkillFx(mon, skill);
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
function applyDungeonEnvironmentEffects(ds, mon, now){
  if(state.mode !== 'dungeon' || !ds?.environments?.length || !mon) return;
  const beforeHits = ds.environmentHits || 0;
  for(const env of ds.environments){
    const mod = env.mod || {};
    const prefix = `env:${env.key}`;
    if(mod.trapTickMs && now - (ds[`${prefix}:trap`] || 0) > mod.trapTickMs){
      ds[`${prefix}:trap`] = now;
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.trapDamagePct || 0.05)));
      applyHeroDamage(dmg, mon, { label:t=>(env.icon || '🪤') + '-' + t, color:'#fb7185', now });
      ds.environmentHits = (ds.environmentHits || 0) + 1;
    }
    if(mod.poisonTickMs && now - (ds[`${prefix}:poison`] || 0) > mod.poisonTickMs){
      ds[`${prefix}:poison`] = now;
      const dps = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.poisonDpsPct || 0.015)));
      applyHeroDebuff('burn', mod.poisonMs || 4000, { dps });
      showFloat($('hero-emoji'), `${env.icon || '☣️'}毒雾`, '#a3e635', { variant:'status', scale:1.04 });
      ds.environmentHits = (ds.environmentHits || 0) + 1;
    }
    if(mod.drainTickMs && now - (ds[`${prefix}:drain`] || 0) > mod.drainTickMs){
      ds[`${prefix}:drain`] = now;
      const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 0) * (mod.resourceDrainPct || 0.1)));
      if(drain > 0){
        state.resource = Math.max(0, state.resource - drain);
        showFloat($('hero-emoji'), `${env.icon || '💧'}-${drain}`, '#93c5fd', { variant:'status', scale:1.04 });
        ds.environmentHits = (ds.environmentHits || 0) + 1;
      }
    }
    if(mod.ceilingTickMs && now - (ds[`${prefix}:ceiling`] || 0) > mod.ceilingTickMs){
      ds[`${prefix}:ceiling`] = now;
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.ceilingDamagePct || 0.06)));
      applyHeroDamage(dmg, mon, { label:t=>(env.icon || '🪨') + '-' + t, color:'#f59e0b', now });
      if(mod.stunMs){
        state.heroStunUntil = Math.max(state.heroStunUntil || 0, now + mod.stunMs);
        showFloat($('hero-emoji'), '💫震荡', '#fde047', { variant:'status', scale:1.04 });
      }
      ds.environmentHits = (ds.environmentHits || 0) + 1;
    }
    if(mod.shieldTickMs && now - (ds[`${prefix}:shield`] || 0) > mod.shieldTickMs){
      ds[`${prefix}:shield`] = now;
      for(const target of (state.currentMonsters || [])){
        if(!target || target.hp <= 0) continue;
        const shield = Math.max(1, Math.floor(target.hpMax * (mod.monsterShieldPct || 0.04)));
        target._arcaneShield = (target._arcaneShield || 0) + shield;
        syncMonsterShieldAura(target);
        showMonsterFloat(target, `${env.icon || '🔷'}盾`, '#93c5fd');
      }
      ds.environmentHits = (ds.environmentHits || 0) + 1;
    }
    if(mod.weakenTickMs && now - (ds[`${prefix}:weaken`] || 0) > mod.weakenTickMs){
      ds[`${prefix}:weaken`] = now;
      applyHeroDebuff('weaken', mod.weakenMs || 5000);
      showFloat($('hero-emoji'), `${env.icon || '🌫️'}虚弱`, '#fca5a5', { variant:'status', scale:1.04 });
      ds.environmentHits = (ds.environmentHits || 0) + 1;
    }
  }
  if((ds.environmentHits || 0) !== beforeHits && typeof markDirty === 'function') markDirty('hero', 'stage');
}

function applyDungeonCataclysmSpawnScaling(mon, ds, isBoss){
  if(!mon || !Array.isArray(ds?.cataclysms) || !ds.cataclysms.length) return;
  let hpPct = 0, atkPct = 0, defPct = 0;
  for(const cat of ds.cataclysms){
    const mod = cat.mod || {};
    const p = Math.max(1, cat.pressure || 1);
    hpPct += (isBoss ? (mod.bossHp || 0.025) : (mod.trashHp || 0.025)) * p;
    atkPct += (isBoss ? (mod.bossDmg || 0.018) : (mod.trashDmg || 0.018)) * p;
    defPct += (isBoss ? (mod.bossDef || 0.014) : (mod.trashDef || 0.014)) * p;
  }
  hpPct = Math.min(0.42, hpPct);
  atkPct = Math.min(0.28, atkPct);
  defPct = Math.min(0.24, defPct);
  if(hpPct > 0){ mon.hpMax = Math.max(1, Math.floor(mon.hpMax * (1 + hpPct))); mon.hp = mon.hpMax; }
  if(atkPct > 0) mon.atk = Math.max(1, Math.floor(mon.atk * (1 + atkPct)));
  if(defPct > 0) mon.def = Math.max(0, Math.floor(mon.def * (1 + defPct)));
  mon._cataclysms = ds.cataclysms;
  mon._cataclysmDesc = `环境灾变强化: 生命+${Math.round(hpPct*100)}%, 攻击+${Math.round(atkPct*100)}%, 防御+${Math.round(defPct*100)}%`;
  setMonsterTrickAura(mon, 'cataclysmScaling', { name:'环境灾变', icon:'🌪️', desc:mon._cataclysmDesc }, 0, { stacks:ds.cataclysms.length, desc:mon._cataclysmDesc });
}
function cataclysmDamage(cat, mon, now, fallback){
  const p = Math.max(1, cat?.pressure || 1);
  return Math.max(1, Math.floor((state.hero.hpMax || 1) * ((cat?.mod?.dmgPct || fallback || 0.035) * p) + (mon?.lvl || 1) * 1.4));
}
function applyDungeonCataclysmEffects(ds, mon, now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic') || !Array.isArray(ds?.cataclysms) || !ds.cataclysms.length || !mon) return;
  const beforeHits = ds.cataclysmHits || 0;
  for(const cat of ds.cataclysms){
    const mod = cat.mod || {};
    const cd = Math.max(9000, Math.floor((cat.cdMs || 19000) / Math.max(0.75, Math.min(1.5, cat.pressure || 1))));
    const key = `cat:${cat.key}`;
    if(now - (ds[key] || 0) < cd) continue;
    ds[key] = now;
    ds.cataclysmHits = (ds.cataclysmHits || 0) + 1;
    const p = Math.max(1, cat.pressure || 1);
    const live = (state.currentMonsters || []).filter(x => x && x.hp > 0);
    applyHeroDamage(cataclysmDamage(cat, mon, now, 0.035), mon, { label:t=>(cat.icon || '🌪️') + '-' + t, color:'#fb7185', now, variant:'boss' });
    if(mod.burnDpsPct) applyHeroDebuff('burn', mod.burnMs || 4500, { dps:Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.burnDpsPct * p)) });
    if(mod.debuff){
      if(mod.debuff === 'root') state.heroStunUntil = Math.max(state.heroStunUntil || 0, now + (mod.debuffMs || 1100));
      else applyHeroDebuff(mod.debuff, mod.debuffMs || 4200);
    }
    if(mod.drainPct){
      const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 0) * mod.drainPct * Math.min(1.8, p)));
      if(drain > 0){ state.resource = Math.max(0, state.resource - drain); showFloat($('hero-emoji'), `${cat.icon || '🌪️'}-${drain}`, '#93c5fd', { variant:'status', scale:1.04 }); }
    }
    if(mod.silenceMs && Math.random() < Math.min(0.85, 0.34 + p * 0.12)) applyHeroDebuff('silence', mod.silenceMs);
    if(mod.shieldPct){
      for(const target of live){
        const shield = Math.max(1, Math.floor(target.hpMax * mod.shieldPct * p));
        target._arcaneShield = (target._arcaneShield || 0) + shield;
        syncMonsterShieldAura(target);
        showMonsterFloat(target, `${cat.icon || '🌪️'}盾`, '#93c5fd');
      }
    }
    if(mod.healPct){
      for(const target of live){
        const heal = Math.max(1, Math.floor(target.hpMax * mod.healPct * p));
        target.hp = Math.min(target.hpMax, target.hp + heal);
        showMonsterFloat(target, `${cat.icon || '🌿'}+${heal}`, '#86efac', { variant:'heal' });
      }
    }
    if(mod.hastePct){
      for(const target of live){
        target._trickSpdBuff = Math.max(target._trickSpdBuff || 0, now + 5200);
        target._trickSpdPct = Math.max(target._trickSpdPct || 0, Math.round(mod.hastePct * 100 * p));
        setMonsterTrickAura(target, 'cataclysmHaste', { name:cat.name, icon:cat.icon || '🌪️', desc:'灾变加速: 攻击速度提高' }, target._trickSpdBuff);
      }
    }
    if(mod.summonTheme && live.filter(x => x._summoned).length < 4){
      const base = live.find(x => x.isBoss) || mon;
      summonMonsterAlly(base, { summonCount:1, summonTheme:mod.summonTheme, summonHpPct:mod.summonHpPct || 0.14, summonAtkPct:0.31 + Math.min(0.15, p * 0.03), summonDefPct:0.36 }, now);
    }
    for(const target of live){
      setMonsterTrickAura(target, 'cataclysmActive:' + cat.key, { name:cat.name, icon:cat.icon || '🌪️', desc:cat.desc || '环境灾变正在影响战斗' }, now + 6500, { desc:cat.desc || '环境灾变正在影响战斗' });
    }
    log(`${cat.icon || '🌪️'} 环境灾变「${cat.name}」爆发: ${cat.desc}`, 'bad');
    break;
  }
  if((ds.cataclysmHits || 0) !== beforeHits && typeof markDirty === 'function') markDirty('hero', 'stage');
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
const DUNGEON_BOSS_SPECTACLE_LIBRARY = [
  { key:'councilConvergence', icon:'⚖️', name:'议会共振', cd:18000, match:/议会|综合体|猎群|双子|夫妇|与|皇帝/, desc:'多人首领会周期性联手点名,并为存活成员叠加护盾。' },
  { key:'oldGodGaze', icon:'👁️', name:'古神凝视', cd:16000, match:/克苏恩|古神|恩佐斯|尤格|眼|虚空|低语|疯狂|梦魇|腐化/, desc:'凝视玩家造成精神冲击,附加恐惧或易伤。' },
  { key:'twilightMeteor', icon:'☄️', name:'暮光陨星', cd:15000, match:/龙|瓦里奥那|塞拉图斯|暮光|黑龙|红龙|蓝龙|绿龙|青铜|龙息|飞龙|奈法|奥妮克希亚/, desc:'召唤陨星砸落,造成高额伤害并留下灼烧。' },
  { key:'arcanePrison', icon:'🔮', name:'奥术牢笼', cd:17000, match:/奥术|魔网|法师|档案|星界|群星|蓝龙|艾利桑德|麦迪文|符文|魔法/, desc:'抽取资源并生成奥术护盾,拖慢玩家爆发窗口。' },
  { key:'bloodRite', icon:'🩸', name:'鲜血仪式', cd:16500, match:/鲜血|血|吸血|王子|贵族|女王|心脏|献祭|屠夫/, desc:'以玩家生命为祭恢复首领,并施加易伤。' },
  { key:'plagueSwarm', icon:'🦠', name:'瘟疫虫群', cd:19000, match:/毒|瘟疫|腐|虫|蛛|螳螂|克拉希克|范克瑞斯|孢子|感染|软泥/, desc:'释放毒性虫群,持续掉血并可能召唤污染爪牙。' },
  { key:'stormOverload', icon:'⚡', name:'风暴过载', cd:14000, match:/雷|风暴|闪电|风|诺库德|奥丁|莱杉|电|云|天神/, desc:'风暴链击打断节奏,造成伤害并短暂沉默。' },
  { key:'forgePlating', icon:'🛡️', name:'熔炉装甲', cd:20000, match:/钢铁|机械|泰坦|构造|黑石|熔炉|护甲|机器人|攻城|巨像|守卫/, desc:'首领展开装甲板,获得护盾和短时减伤。' },
  { key:'necroticWinter', icon:'🧊', name:'凋零寒冬', cd:17500, match:/巫妖|冰|霜|亡|天灾|死亡|寒|墓|骨|克尔苏加德|阿尔萨斯/, desc:'寒冬侵蚀治疗和行动,并可能唤起亡者。' },
  { key:'felRift', icon:'😈', name:'邪能裂隙', cd:18500, match:/恶魔|邪能|军团|伊利丹|基尔加丹|阿克蒙德|地狱|萨格拉斯|末日/, desc:'撕开邪能裂隙,造成灼烧并召唤恶魔爪牙。' },
  { key:'shadowMirror', icon:'🪞', name:'暗影镜像', cd:21000, match:/影|暗|镜|幻象|潜行|刺客|暮光|虚空|幽魂|灵魂/, desc:'制造镜像迷阵,让玩家进入易爆并给首领套上减伤。' },
  { key:'flameDetonation', icon:'🌋', name:'熔火爆发', cd:15500, match:/火|炎|熔|岩浆|拉格纳罗斯|凤凰|燃烧|烈焰|灰烬/, desc:'引爆熔火脉冲,造成爆发伤害和持续灼烧。' },
  { key:'tidalCrush', icon:'🌊', name:'深潮碾压', cd:17500, match:/水|海|潮|娜迦|鱼|深渊|海潮|潮汐|水元素/, desc:'深潮压迫玩家,造成伤害并降低攻速。' },
  { key:'earthShatter', icon:'⛰️', name:'大地崩裂', cd:18000, match:/石|土|山|地|岩|元素|巨人|裂地|地震/, desc:'震碎地面缴械玩家,并召唤元素残片。' },
  { key:'executionBrand', icon:'🎯', name:'处刑点名', cd:22000, match:/./, desc:'所有副本首领都会周期性点名玩家,制造必须硬吃的压力。' }
];
function dungeonBossSpectacleText(bossData){
  if(!bossData) return '';
  const parts = [bossData.name || '', bossData.emoji || ''];
  for(const sk of (bossData.skills || [])) parts.push(sk?.name || '', sk?.desc || '', sk?.type || '');
  for(const sk of (bossData.tricks || bossData.passive?.tricks || [])) parts.push(sk?.name || '', sk?.desc || '');
  return parts.join(' ');
}
function getDungeonBossSpectacleMechanics(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const mech of DUNGEON_BOSS_SPECTACLE_LIBRARY){
    if(mech.match.test(text)) out.push(mech);
  }
  const generic = DUNGEON_BOSS_SPECTACLE_LIBRARY.find(m => m.key === 'executionBrand');
  if(generic && !out.some(m => m.key === generic.key)) out.push(generic);
  return out.slice(0, 5);
}
function dungeonBossSpectacleDmg(pct, mon, flat){
  const hp = Math.max(1, state.hero.hpMax || 1);
  const lvl = Math.max(1, mon?.lvl || 1);
  return Math.max(1, Math.floor(hp * pct + lvl * (flat || 1.5)));
}
function dungeonBossSpectacleMark(mon, mech, now, extraDesc){
  setMonsterTrickAura(mon, 'spectacle:' + mech.key, { name:mech.name, icon:mech.icon, desc:extraDesc || mech.desc }, now + 6500, { desc:extraDesc || mech.desc });
  showMonsterFloat(mon, `${mech.icon}${mech.name}`, '#f0abfc', { variant:'boss', scale:1.06 });
}
function dungeonBossSpectacleCounter(){
  const ds = state.dungeonState || state.mythicState;
  if(ds) ds.bossMechanicsTriggered = (ds.bossMechanicsTriggered || 0) + 1;
}
function triggerDungeonBossSpectacle(mon, mech, now){
  if(!mon || mon.hp <= 0 || !mech) return false;
  dungeonBossSpectacleCounter();
  const aliveBosses = (state.currentMonsters || []).filter(x => x && x.hp > 0 && x.isBoss);
  if(mech.key === 'councilConvergence'){
    const group = mon._councilGroupKey ? aliveBosses.filter(x => x._councilGroupKey === mon._councilGroupKey) : aliveBosses;
    for(const m of group){
      const shield = Math.max(1, Math.floor(m.hpMax * 0.035));
      m._arcaneShield = (m._arcaneShield || 0) + shield;
      syncMonsterShieldAura(m);
      showMonsterFloat(m, '⚖️共振盾', '#fde68a');
    }
    applyHeroDamage(dungeonBossSpectacleDmg(0.035, mon, 1.2), mon, { label:t=>'⚖️-' + t, color:'#fde68a', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('vulnerable', 3500);
  }else if(mech.key === 'oldGodGaze'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.048, mon, 1.8), mon, { label:t=>'👁️-' + t, color:'#c084fc', now });
    if(typeof applyHeroDebuff === 'function'){
      const feared = Math.random() < 0.45;
      applyHeroDebuff(feared ? 'fear' : 'vulnerable', feared ? 1200 : 4500);
    }
  }else if(mech.key === 'twilightMeteor'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.060, mon, 2.1), mon, { label:t=>'☄️-' + t, color:'#fb7185', now, variant:'boss' });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('burn', 5200, { dps:dungeonBossSpectacleDmg(0.010, mon, 0.35) });
  }else if(mech.key === 'arcanePrison'){
    const drain = Math.max(6, Math.floor((state.resourceMax || 100) * 0.16));
    state.resource = Math.max(0, (state.resource || 0) - drain);
    mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.055));
    syncMonsterShieldAura(mon);
    applyHeroDamage(dungeonBossSpectacleDmg(0.030, mon, 1.1), mon, { label:t=>'🔮-' + t, color:'#a78bfa', now });
    showFloat($('hero-emoji'), '🔮-' + drain, '#a78bfa', { variant:'hit', scale:1.03 });
  }else if(mech.key === 'bloodRite'){
    const dmg = applyHeroDamage(dungeonBossSpectacleDmg(0.046, mon, 1.4), mon, { label:t=>'🩸-' + t, color:'#ef4444', now });
    const heal = Math.max(1, Math.floor((dmg || 1) * 0.65 + mon.hpMax * 0.018));
    mon.hp = Math.min(mon.hpMax, mon.hp + heal);
    showMonsterFloat(mon, '🩸+' + heal, '#fda4af', { variant:'heal', scale:1.04 });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('vulnerable', 5000);
  }else if(mech.key === 'plagueSwarm'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.026, mon, 0.9), mon, { label:t=>'🦠-' + t, color:'#a3e635', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('burn', 7000, { dps:dungeonBossSpectacleDmg(0.012, mon, 0.4) });
    summonMonsterAlly(mon, { summonCount:1, summonTheme:'nature', summonHpPct:0.16, summonAtkPct:0.32, summonDefPct:0.35 }, now);
  }else if(mech.key === 'stormOverload'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.043, mon, 1.6), mon, { label:t=>'⚡-' + t, color:'#67e8f9', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('silence', 1400);
    mon.spdBuffUntil = Math.max(mon.spdBuffUntil || 0, now + 5000);
  }else if(mech.key === 'forgePlating'){
    mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.075));
    mon._monsterDrBuffUntil = now + 6500;
    mon._monsterDrBuffPct = Math.max(mon._monsterDrBuffPct || 0, 0.26);
    mon._trickDefBuff = now + 6500;
    mon._trickDefPct = Math.max(mon._trickDefPct || 0, 40);
    syncMonsterShieldAura(mon);
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('cripple', 4200);
  }else if(mech.key === 'necroticWinter'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.035, mon, 1.3), mon, { label:t=>'🧊-' + t, color:'#93c5fd', now });
    if(typeof applyHeroDebuff === 'function'){
      const frozen = Math.random() < 0.5;
      applyHeroDebuff(frozen ? 'freeze' : 'decay2', frozen ? 1100 : 5200);
    }
    summonMonsterAlly(mon, { summonCount:1, summonTheme:'undead', summonHpPct:0.18, summonAtkPct:0.34, summonDefPct:0.42 }, now);
  }else if(mech.key === 'felRift'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.050, mon, 1.8), mon, { label:t=>'😈-' + t, color:'#fb923c', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('burn', 6200, { dps:dungeonBossSpectacleDmg(0.011, mon, 0.35) });
    summonMonsterAlly(mon, { summonCount:1, summonTheme:'demon', summonHpPct:0.19, summonAtkPct:0.39, summonDefPct:0.38 }, now);
  }else if(mech.key === 'shadowMirror'){
    mon._monsterDrBuffUntil = now + 6000;
    mon._monsterDrBuffPct = Math.max(mon._monsterDrBuffPct || 0, 0.22);
    mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.035));
    syncMonsterShieldAura(mon);
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('brittle', 7000);
  }else if(mech.key === 'flameDetonation'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.055, mon, 1.9), mon, { label:t=>'🌋-' + t, color:'#f97316', now, variant:'boss' });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('burn', 5800, { dps:dungeonBossSpectacleDmg(0.013, mon, 0.45) });
    summonMonsterAlly(mon, { summonCount:1, summonTheme:'fire', summonHpPct:0.15, summonAtkPct:0.36, summonDefPct:0.30 }, now);
  }else if(mech.key === 'tidalCrush'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.042, mon, 1.4), mon, { label:t=>'🌊-' + t, color:'#38bdf8', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('chill', 5600);
  }else if(mech.key === 'earthShatter'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.044, mon, 1.5), mon, { label:t=>'⛰️-' + t, color:'#d6d3d1', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('disarm', 1300);
    summonMonsterAlly(mon, { summonCount:1, summonTheme:'elemental', summonHpPct:0.17, summonAtkPct:0.32, summonDefPct:0.50 }, now);
  }else{
    applyHeroDamage(dungeonBossSpectacleDmg(0.040, mon, 1.4), mon, { label:t=>'🎯-' + t, color:'#facc15', now });
    if(typeof applyHeroDebuff === 'function') applyHeroDebuff('brittle', 4500);
  }
  dungeonBossSpectacleMark(mon, mech, now);
  showBossPhaseFx(mon, mech.name, { icon:mech.icon || '🎭', desc:mech.desc || '', type:'mechanic', danger:mech.danger !== false, school:mech.theme === 'fire' ? 'fire' : mech.theme === 'frost' ? 'frost' : mech.theme === 'shadow' ? 'shadow' : '' });
  log(`${mech.icon} ${mon.bossName || mon.name} 触发首领机制: ${mech.name}!`, 'bad');
  if(typeof markDirty === 'function') markDirty('hero', 'stage');
  return true;
}
function applyDungeonBossSpectacleMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  let triggered = 0;
  for(const mon of (state.currentMonsters || [])){
    if(!mon || mon.hp <= 0 || !mon.isBoss) continue;
    const bossData = getMonsterBossData(mon) || { name:mon.bossName || mon.name, emoji:mon.emoji || '👹' };
    const mechanics = getDungeonBossSpectacleMechanics(bossData);
    if(!mechanics.length) continue;
    if(!mon._spectacleLast) mon._spectacleLast = {};
    const seedText = mon._uid != null ? mon._uid : (mon.name || '');
    const seed = Math.abs(String(seedText).split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0));
    for(let i = 0; i < mechanics.length; i++){
      const mech = mechanics[i];
      const cd = Math.max(9000, mech.cd || 18000);
      if(!mon._spectacleLast[mech.key]){
        mon._spectacleLast[mech.key] = (mon._spawnAt || now) + 4500 + ((seed + i * 1739) % 6500) - cd;
      }
      if(now - mon._spectacleLast[mech.key] < cd) continue;
      mon._spectacleLast[mech.key] = now;
      triggerDungeonBossSpectacle(mon, mech, now);
      triggered++;
      break;
    }
    if(triggered >= 2) break;
  }
}
