/* combat/battle_loop.js — 战斗主循环、击杀结算、经验与解锁 */

/* ---------- 战斗主循环 ---------- */
let lastHeroAtk=0,lastMonAtk=0,lastRegen=0,dotTick=0,lastBossSkill=0,bossSkillIdx=0,lastAutoCast=0,burnTick=0;
// 神器招牌技能: 入门节点解锁后, 战斗中按自身CD自动释放(不占技能栏)
function tickArtifactSkill(now){
  if(typeof artifactSkillRank!=='function'||typeof artifactSkillDef!=='function')return;
  const rank=artifactSkillRank();if(rank<=0)return;
  const spec=(typeof activeArtifactSpec==='function')?activeArtifactSpec():null;
  const def=artifactSkillDef(state.cls,spec);if(!def||!def.mul)return;
  if(state.artifactSkillCd&&state.artifactSkillCd>now)return;
  const alive=getAliveMonsters();if(!alive.length)return;
  const focus=state.currentMonsters[0];if(!focus||focus.hp<=0)return;
  const cdMul=(typeof castSpeedMul==='function')?castSpeedMul():(state.battleSpeed||1);
  const relicBoost=(typeof artifactRelicSkillBoost==='function')?artifactRelicSkillBoost():{dmgPct:0,cdPct:0};   // 印记遗物强化招牌技
  state.artifactSkillCd=now+(def.cd||20)*(1-(relicBoost.cdPct||0)/100)*1000/Math.max(0.1,cdMul);
  const tier=Math.max(0,Math.min(def.mul.length-1,rank-1));
  const mul=def.mul[tier]*(1+(relicBoost.dmgPct||0)/100);
  const targets=def.aoe?alive:[focus];
  let total=0,anyCrit=false;
  for(const t of targets){
    if(t.hp<=0)continue;
    const base=state.hero.atk*mul*((typeof masteryDmgMult==='function')?masteryDmgMult():1);
    const d=calcDmg(base,heroTargetDef(t),state.hero.crit,state.hero.critd,false,t.lvl,state.hero.lvl);
    let dd=d.dmg;const dr=monsterDamageReduction(t,now);if(dr)dd=Math.max(1,Math.floor(dd*(1-dr)));dd=monsterIncomingDamage(t,dd,now);
    t.hp-=dd;total+=dd;anyCrit=anyCrit||d.crit;
    trackDmg('hero',dd,d.crit,def.name);
    showMonsterFloat(t,(def.icon||'✦')+'-'+dd,d.crit?'#fbbf24':'#f59e0b',{variant:d.crit?'crit':'hit',scale:d.crit?1.18:1.06,important:true});
    if(def.sunder)t.sunderUntil=now+15000;
    if(d.crit)processTalentOnCrit(t,dd,{skillKey:null});
  }
  if(def.selfShieldPct&&typeof addTalentShield==='function')addTalentShield(Math.floor(state.hero.hpMax*def.selfShieldPct*(1+tier*0.5)));
  if(def.healPct&&typeof healHeroAmount==='function'){const h=Math.floor(state.hero.hpMax*def.healPct*(1+tier*0.4));healHeroAmount(h,def.icon||'✦','#6ee7b7');}
  log(`${def.icon||'✦'} 神器·${def.name}! ${def.aoe?('群体 '+total+' 伤害'):(total+' 伤害')}${def.sunder?' · 易伤':''}`,'epic');
}

function tickBattle(now){
  if(state.mode==='travel'){lastHeroAtk=now;lastMonAtk=now;return;}
  if(state.hp<=0){onHeroDeath();return;}
  if(pruneTalentAuras(now)) recomputeStats();
  pruneSkillAuras(now);
  if(state.talentState && state.talentState.shield > 0 && state.talentState.shieldExpire && now > state.talentState.shieldExpire){ state.talentState.shield = 0; state.talentState.shieldExpire = 0; markDirty('hero'); }   // 护盾到期消失
  pruneAllySummons(now);
  reapDeadMonsters();                                   // 先结算上一拍可能死亡的敌人(含 AOE 群杀)
  if(getAliveMonsters().length===0){
    if(state.mode === 'world'){
          if(waitOrResolveWorldMonsterSearch(now)) return;
      startWorldMonsterSearch('empty');
      lastHeroAtk=now;lastMonAtk=now;
      return;
    }
    spawnMonster();lastHeroAtk=now;lastMonAtk=now;return;
  }
  focusHighestThreat();                                 // 锁定仇恨最高的敌人为焦点([0])
  let mon=state.currentMonsters[0];
  checkMonsterExecuteWindowFx();
  checkHeroSurvivalCue(now);
  checkCompanionSurvivalCue(now);
  applyCouncilBossMechanics(now);
  applyDungeonBossSpectacleMechanics(now);
  applyDungeonBossDirectorMechanics(now);
  applyDungeonBossTacticMechanics(now);
  applyDungeonBossWeakpointMechanics(now);
  applyDungeonBossGrandMechanics(now);
  const spdMul=state.battleSpeed||1;                    // 战斗倍速(1x / 2x)
  const regenInterval=1000/spdMul;

  if(now-lastRegen>regenInterval){
    const regenMult = heroDebuffRegenMult() * heroPassiveRegenMult(mon);
    state.hp=Math.min(state.hero.hpMax,state.hp+Math.max(0,Math.floor(state.hero.reg*regenMult)));
    const c=getCls();
    if(c.resKey==='rage')state.resource=Math.max(0,state.resource-3);
    else if(c.resKey==='energy')state.resource=Math.min(state.resourceMax,state.resource+7);
    else{
      const combatManaRegen = Math.max(1, Math.floor(
        1 +
        Math.max(0, (state._attrs?.spi || 0)) * 0.05 +
        Math.max(0, state.hero.reg || 0) * 0.35
      ));
      state.resource=Math.min(state.resourceMax,state.resource+combatManaRegen);
    }
    lastRegen=now;
  }
  const dotInterval = 1000 / spdMul;
  for(const m of state.currentMonsters){
    if(m.hp <= 0) continue;
    const dotDmg = tickMonsterDots(m, now, dotInterval);
    if(dotDmg > 0 && m === mon) showMonsterFloat(mon, '☠️-' + dotDmg, '#f97316');
  }
  tickArtifactSkill(now);                               // 神器招牌技能自动释放
  // 英雄身上的灼烧/中毒(boss debuff)持续掉血
  {const bd=state.heroDebuffs&&state.heroDebuffs.burn;
   if(bd&&bd.expire>now&&now-burnTick>1000/spdMul){burnTick=now;const bdmg=Math.max(1,bd.dps||1);applyHeroDamage(bdmg,mon,{label:t=>'☠️-'+t,color:'#a3e635',now});processTalentLowHp(mon,now);if(state.hp<=0){onHeroDeath();return;}}}
  // 大秘境词缀:血池治疗
  for (const m of state.currentMonsters) {
    if (m._sanguineHeal > 0 && m._sanguineEnd > now && now - (m._lastSanguineTick || 0) > 1000) {
      m._lastSanguineTick = now;
      const healAmt = Math.min(m._sanguineHeal, Math.floor(m.hpMax * 0.03));
      m.hp = Math.min(m.hpMax, m.hp + healAmt);
      m._sanguineHeal -= healAmt;
    }
  }

  // 大秘境/副本词缀:周期性效果
  const ms = state.mythicState || state.dungeonState;
  if (ms && ms.affixes && (state.mode === 'mythic' || state.mode === 'dungeon')) {
    for (const af of ms.affixes) {
      const mod = af.mod || {};
      const prefix = `affix:${af.key || af.name || 'rule'}`;
      // 火山:每8秒
      if (mod.volcanic && now - (ms.lastVolcanic||0) > 8000) {
        ms.lastVolcanic = now;
        const vdmg = Math.max(1, Math.floor(state.hero.hpMax * 0.08 + rng(0, 50)));
        applyHeroDamage(vdmg, mon, { label:t=>'🌋-'+t, color:'#ff7a7a', now });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      // 折磨:每5秒
      if (mod.afflicted && now - (ms.lastAfflicted||0) > 5000) {
        ms.lastAfflicted = now;
        const admg = Math.max(1, Math.floor(state.hero.hpMax * 0.05));
        applyHeroDamage(admg, mon, { label:t=>'😈-'+t, color:'#c084fc', now });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.trapTickMs && now - (ms[`${prefix}:trap`] || 0) > mod.trapTickMs) {
        ms[`${prefix}:trap`] = now;
        const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.trapDamagePct || 0.05)));
        applyHeroDamage(dmg, mon, { label:t=>(af.icon || '🪤') + '-' + t, color:'#fb7185', now });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.poisonTickMs && now - (ms[`${prefix}:poison`] || 0) > mod.poisonTickMs) {
        ms[`${prefix}:poison`] = now;
        const dps = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.poisonDpsPct || 0.01)));
        applyHeroDebuff('burn', mod.poisonMs || 4200, { dps });
        showFloat($('hero-emoji'), `${af.icon || '☣️'}毒雾`, '#a3e635', { variant:'status', scale:1.04 });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.ceilingTickMs && now - (ms[`${prefix}:ceiling`] || 0) > mod.ceilingTickMs) {
        ms[`${prefix}:ceiling`] = now;
        const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.ceilingDamagePct || 0.05)));
        applyHeroDamage(dmg, mon, { label:t=>(af.icon || '🪨') + '-' + t, color:'#f59e0b', now });
        if (mod.stunMs) {
          state.heroStunUntil = Math.max(state.heroStunUntil || 0, now + mod.stunMs);
          showFloat($('hero-emoji'), '💫震荡', '#fde047', { variant:'status', scale:1.04 });
        }
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      // 奥术:每15秒给BOSS盾
      if (mod.arcane && mon.isBoss && now - (ms.lastArcane||0) > 15000) {
        ms.lastArcane = now;
        mon._arcaneShield = (mon._arcaneShield||0) + Math.floor(mon.hpMax * 0.15);
        showMonsterFloat(mon, '🔮盾', '#a78bfa');
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.drainTickMs && now - (ms[`${prefix}:drain`] || 0) > mod.drainTickMs) {
        ms[`${prefix}:drain`] = now;
        const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 0) * (mod.resourceDrainPct || 0.08)));
        if (drain > 0) {
          state.resource = Math.max(0, state.resource - drain);
          showFloat($('hero-emoji'), `${af.icon || '💧'}-${drain}`, '#93c5fd', { variant:'status', scale:1.04 });
          ms.affixHits = (ms.affixHits || 0) + 1;
        }
      }
      if (mod.shieldTickMs && now - (ms[`${prefix}:shield`] || 0) > mod.shieldTickMs) {
        ms[`${prefix}:shield`] = now;
        for (const target of (state.currentMonsters || [])) {
          if (!target || target.hp <= 0) continue;
          const shield = Math.max(1, Math.floor(target.hpMax * (mod.monsterShieldPct || 0.03)));
          target._arcaneShield = (target._arcaneShield || 0) + shield;
          syncMonsterShieldAura(target);
          showMonsterFloat(target, `${af.icon || '🔷'}盾`, '#93c5fd');
        }
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.weakenTickMs && now - (ms[`${prefix}:weaken`] || 0) > mod.weakenTickMs) {
        ms[`${prefix}:weaken`] = now;
        applyHeroDebuff('weaken', mod.weakenMs || 4200);
        showFloat($('hero-emoji'), `${af.icon || '🌫️'}虚弱`, '#fca5a5', { variant:'status', scale:1.04 });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      if (mod.executePulsePct && mon.isBoss && mon.hpMax > 0 && mon.hp / mon.hpMax <= (mod.executeBelow || 0.35) && now - (ms[`${prefix}:execute`] || 0) > 9000) {
        ms[`${prefix}:execute`] = now;
        const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.executePulsePct));
        applyHeroDamage(dmg, mon, { label:t=>(af.icon || '⚔️') + '-' + t, color:'#fb7185', now });
        ms.affixHits = (ms.affixHits || 0) + 1;
      }
      // 契约试炼:首领长时间战斗后狂暴
      if (mod.bossEnrage && mon.isBoss && !mon._trialEnraged && now - (mon._spawnAt || now) > 40000) {
        mon._trialEnraged = true;
        mon.atk = Math.floor(mon.atk * 1.35);
        showMonsterFloat(mon, '⏱️狂暴', '#fb7185');
      }
    }
  }
  if (state.mode === 'dungeon' && state.dungeonState?.environments?.length) {
    applyDungeonEnvironmentEffects(state.dungeonState, mon, now);
  }
  if ((state.mode === 'dungeon' || state.mode === 'mythic') && (state.dungeonState || state.mythicState)?.cataclysms?.length) {
    applyDungeonCataclysmEffects(state.dungeonState || state.mythicState, mon, now);
  }
  if (state.mode === 'dungeon' && state.dungeonState?.combatRooms?.length) {
    applyDungeonCombatRoomEffects(state.dungeonState, mon, now);
  }
  if (state.mode === 'dungeon' && state.dungeonState?.timer) {
    applyDungeonTimerPressure(state.dungeonState, mon, now);
  }
  if (state.mode === 'worldboss' && mon?.isWorldBoss && state.worldBoss?.activeEncounter) {
    applyWorldBossAssaultEffects(state.worldBoss.activeEncounter, mon, now);
    advanceWorldBossPressure(state.worldBoss.activeEncounter, mon, now);
  }
  if ((state.mode === 'world' || state.mode === 'boss') && mon?._rareMutations?.length) {
    applyWorldZoneThreatEffects(mon, now);
  }
  if ((state.mode === 'world' || state.mode === 'boss') && mon?._worldRenownAlert) {
    applyWorldRenownAlertEffects(mon, now);
  }

  // 玩家攻击(锁定焦点 = 仇恨最高者)
  const spd=state.hero.spd||1;
  const heroInterval=1000/(spd*spdMul*hasteFactor());   // 极速也提升攻击速度
  if((now-lastHeroAtk>heroInterval||now-lastHeroAtk>5000)&&!(state.heroStunUntil>now)&&!(state.heroDisarmUntil>now)){   // 被控制或缴械时无法普通攻击

    let ap=state.hero.atk;
    if(state.hero.executeBonus>0&&mon.hp<mon.hpMax*0.3)ap=Math.floor(ap*(1+state.hero.executeBonus/100));
    if(state.hero.vers>0)ap=Math.floor(ap*(1+state.hero.vers/100));
    ap=Math.floor(ap*masteryDmgMult());   // 精通:伤害增幅(dmgAmp 专精)
    const autoArtifactFx = activeArtifactDamageFx(mon, null);
    if(autoArtifactFx.length) artifactProcVisual(autoArtifactFx[0], mon, { now, target:'monster', tag:'auto' });
    ap=Math.floor(ap*talentDamageMult(mon,null));
    const d=calcDmg(ap,heroTargetDef(mon),state.hero.crit,state.hero.critd,false,mon.lvl,state.hero.lvl);
    let actualDmg = d.dmg;
    const dodged = mon.dodgeChance && Math.random() < mon.dodgeChance;   // BOSS 闪避
    if (dodged) actualDmg = 0;
    if (!dodged) actualDmg = absorbMonsterBarrier(mon, actualDmg, d.crit ? '💥' : '⚔️').remaining;
    {const dr=monsterDamageReduction(mon, now);if(dr&&actualDmg>0)actualDmg=Math.max(1,Math.floor(actualDmg*(1-dr)));}   // 怪物减伤
    mon.hp-=actualDmg;trackDmg('hero',actualDmg,d.crit&&!dodged,'⚔️普攻');
    if(!dodged && actualDmg > 0){const _targetEl=monsterFloatAnchor(mon);showBasicAttackFx($('hero-emoji'), _targetEl, { actor:'hero', crit:d.crit, scale:d.crit ? 1.12 : 1 });if(d.crit&&typeof showCombatHitSlam==='function')showCombatHitSlam(_targetEl,'crit',{school:'physical',important:true,scale:1.08,duration:390});}
    if(dodged) showDefenseOutcomeFx(monsterFloatAnchor(mon), 'dodge', { target:mon._uid || mon.name, sourceEl:$('hero-emoji'), label:'闪避' });
    if(!dodged && actualDmg > 0) companionCoordinateTrigger(mon, actualDmg, { now, crit:d.crit, skill:false });
    if(!dodged&&state.hero.extraAtk>0&&Math.random()*100<state.hero.extraAtk){const d2=calcDmg(ap,heroTargetDef(mon),state.hero.crit,state.hero.critd,false,mon.lvl,state.hero.lvl);let dd2=absorbMonsterBarrier(mon, d2.dmg, '🎯').remaining;const dr=monsterDamageReduction(mon, now);if(dr&&dd2>0)dd2=Math.max(1,Math.floor(dd2*(1-dr)));mon.hp-=dd2;trackDmg('hero',dd2,d2.crit);companionCoordinateTrigger(mon, dd2, { now, crit:d2.crit, skill:false });showMonsterFloat(mon,'🎯+'+dd2,'#fbbf24',{variant:d2.crit?'crit':'hit',scale:d2.crit?1.18:1.02});}
    showMonsterFloat(mon,dodged?'闪避':('-'+actualDmg),dodged?'#9ca3af':(d.crit?'#fbbf24':'#fff'),{variant:dodged?'avoid':(d.crit?'crit':'hit'),scale:d.crit?1.22:1});
    pulseMonsterEl(mon, d.crit ? 'crit' : 'hit', d.crit ? 280 : 220);
    if(!dodged&&d.crit&&masteryFor('bleedOnCrit')>0){const bleed=Math.floor(actualDmg*masteryFor('bleedOnCrit')*MASTERY_TYPE.bleedOnCrit.per/100);if(bleed>0){applyMonsterDot(mon,'mastery:bleed',bleed,5000,{icon:'🩸',name:'流血',source:'mastery'});showMonsterFloat(mon,'🩸流血','#dc2626');}}   // 精通:暴击流血
    if(!dodged&&state.hero.stunChance&&Math.random()*100<state.hero.stunChance){mon.stunUntil=now+1500;showMonsterFloat(mon,'💫击晕','#fde047');}   // 趣味天赋:几率击晕敌人
    if(typeof progressionOnDamage==='function') progressionOnDamage(actualDmg);
    if(!dodged&&typeof passiveOnHit==='function')passiveOnHit(mon,actualDmg,ap);
    if(!dodged&&d.crit&&typeof passiveOnCrit==='function')passiveOnCrit(mon,actualDmg);
    if(!dodged&&d.crit)processTalentOnCrit(mon,actualDmg,{skillKey:null});
    if(!dodged&&state.hero.leech>0){const leechHeal=Math.floor(d.dmg*state.hero.leech*0.5/100);if(leechHeal>0){state.hp=Math.min(state.hero.hpMax,state.hp+leechHeal);showFloat($('hero-emoji'),'🩸+'+leechHeal,'#6ee7b7',{variant:'heal',scale:1.04});if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'),'heal',220);}}   // 吸血:每点=0.5%实际吸取,有浮动数字可见
    lastHeroAtk=now;
    if(getCls().resKey==='rage')state.resource=Math.min(state.resourceMax,state.resource+(d.crit?12:8));
    // 智能自动施法:读取当前职业全部已解锁技能;技能栏仅作为手动快捷栏
    if(state.autoSkill){
      const now2=Date.now();const aliveN=getAliveMonsters().length;
      const hpFrac=state.hp/Math.max(1,state.hero.hpMax);
      const targetHpFrac=mon&&mon.hp>0?mon.hp/Math.max(1,mon.hpMax):1;
      const autoSkills=autoCastSkillEntries(getCls());
      const interruptedNow = tryAutoInterrupt(autoSkills, now2);
      if(interruptedNow){
        lastAutoCast=now2;
      }else if(casting){
        // 读条期间:瞬发 buff 保持原逻辑;所有防御/减伤 buff 也可穿插,不打断当前读条。
        for(const [skKey, sk] of autoSkills){
          if(!sk||sk.type!=='buff')continue;
          if(!autoSkillAllowed(skKey, sk))continue;
          if(getCastTime(sk)>0 && !isDefensiveSkill(skKey, sk))continue;
          if(state.skillCooldowns[skKey]&&state.skillCooldowns[skKey]>now2)continue;
          let cost=sk.mp;if(state.hero.costReduction>0)cost=Math.max(1,Math.floor(sk.mp*(1-state.hero.costReduction/100)));
          if(state.resource<cost)continue;
          if(autoSkillScore(skKey,sk,mon,{now:now2,aliveN,hpFrac,targetHpFrac})==null)continue;   // buff已生效会返回null,避免重复上
          castSkill(skKey,false);
          break;   // 一拍只穿插一个,避免同帧连放
        }
      } else {
      const ready=[];
      for(let order=0;order<autoSkills.length;order++){
        const [skKey, sk] = autoSkills[order];
        if(state.skillCooldowns[skKey]&&state.skillCooldowns[skKey]>now2)continue;
        if(!sk||sk.type==='interrupt')continue;
        if(shouldSkipAutoDamageForInterruptReserve(skKey, sk))continue;
        if(!autoSkillAllowed(skKey, sk))continue;
        let cost=sk.mp;if(state.hero.costReduction>0)cost=Math.max(1,Math.floor(sk.mp*(1-state.hero.costReduction/100)));
        if(state.resource<cost)continue;
        const score=autoSkillScore(skKey,sk,mon,{now:now2,aliveN,hpFrac,targetHpFrac});
        if(score==null)continue;
        ready.push({skKey,sk,score,order});
      }
      if(ready.length){
        ready.sort((a,b)=>b.score-a.score||a.order-b.order);
        const top=ready[0];
        const topTag=(top.sk.ai&&top.sk.ai.priorityTag)||'builder';
        const emergencyHeal=(topTag==='heal'&&hpFrac<0.45)||(topTag==='defBuff'&&hpFrac<0.4);
        const GCD=900/spdMul;                                                  // 全局冷却(倍速下同步缩短)
        if(emergencyHeal||now2-lastAutoCast>=GCD){
          startCast(top.skKey,false);
          lastAutoCast=now2;
        }
      }
      }
    }
  }
  if(getAliveMonsters().length===0){reapDeadMonsters();lastHeroAtk=now;lastMonAtk=now;return;}
  if(mon.hp<=0){focusHighestThreat();mon=state.currentMonsters[0];}  // 焦点已死则切换到下一仇恨目标(战利品下一拍 reap 结算)
  if(!mon)return;

  // 怪物攻击(每只敌人独立计时、独立出手,并各自累积仇恨)
  let anyHit=false;
  let totalDmg=0;
  for(const m of state.currentMonsters){
    if(m.hp<=0)continue;
    if(m.stunUntil&&m.stunUntil>now)continue;   // 被英雄击晕的敌人无法攻击
    let interval=(m.atkInterval||(m.isBoss?1400:1700))/spdMul/monsterSpeedMult(m, now);
    if(m.slowUntil&&m.slowUntil>now)interval=Math.floor(interval*1.5);
    const last=m._lastAtk||0;
    if(!(now-last>interval||now-last>6000))continue;   // 还没到这只怪的下一次出手
    m._lastAtk=now;
    const supportSkill = getReadyMonsterSupportSkill(m, now);
    if(supportSkill && now-(m._lastSupportSkill||0)>1800){
      m._lastSupportSkill=now;
      if(applyMonsterSupportSkill(m,supportSkill,now)) continue;
    }
    let matk=monsterAttackValue(m, now);if(m._affixes&&m._affixes.some(a=>a.mod.raging)&&m.hp<m.hpMax*0.3)matk=Math.floor(matk*1.5);
    const critRate=monsterCritRate(m, now);
    // 双倍攻击
    let doubleAtk=m._nextAtkDouble&&m._nextAtkDouble>0;if(doubleAtk){m._nextAtkDouble--;syncMonsterDoubleAura(m);}
    // 小怪技能(每3秒一次,瞬发低倍率,可带debuff)
    let kindFloat=null,kindColor='#f59e0b',kindLog=null,kindSkill=null;
    if(!m.isBoss&&(m._monSkills?.length||m._monSkill)&&now-(m._lastSkill||0)>3000){
      m._lastSkill=now;const sk=getReadyMonsterCombatSkill(m, now);
      if(sk){
      matk=Math.floor(matk*sk.mul);kindFloat=sk.name+'!';kindColor='#fbbf24';
      kindSkill=sk;
      kindLog=[m.name+' 释放 '+sk.name+'!','bad'];
      m._lastSkillName = sk.name;
      }
    }
    m.threat=(m.threat||0)+matk*0.6;
    // —— 仇恨分配:英雄 / 随从 / 我方召唤物 共同分担敌方火力——
    const target = pickMonsterAttackTarget(now);
    m._lastTargetKind = target.kind;
    m._lastTargetName = target.kind==='companion' ? '随从' : (target.kind==='summon' ? (target.unit?.baseName || target.unit?.name || '召唤物') : '主角');
    m._lastTargetAt = now;
    if(target.kind==='companion'){
      const cst=computeCompanionStats();
      const cd=calcDmg(matk,cst?cst.def:0,critRate,(m.critMult?m.critMult*100:150),false,state.hero.lvl,m.lvl);
      const tc=applyCompanionDamage(Math.max(1,cd.dmg),m,{label:t=>(kindFloat?kindFloat+' ':'')+'-'+t,color:'#ff9aa0',now,skillName:kindSkill?.name || '',icon:kindSkill?.icon || '',school:kindSkill ? skillVisualSchool(null, kindSkill, 'boss') : ''});
      if(tc > 0) showBasicAttackFx(monsterFloatAnchor(m), $('comp-mini'), { actor:'monster', crit:cd.crit, dangerous:m.isBoss || !!kindSkill, scale:m.isBoss ? 1.12 : 1 });
      if(kindSkill && tc > 0) showEnemyInstantSkillFx(m, $('comp-mini'), kindSkill, { taken:tc });
      if(typeof pulseCombatEl === 'function') pulseCombatEl($('comp-mini'), (m.isBoss || tc >= ((computeCompanionStats()?.hpMax || 1) * 0.12)) ? 'danger' : 'comp', m.isBoss ? 300 : 220);
      if(kindSkill)skillEffects(kindSkill,m,tc,now,{allowFallback:false,target:'companion'});
      continue;   // 这只怪打了随从,英雄本拍不挨打、不进怒气
    }
    if(target.kind==='summon' && target.unit){
      const sd=calcDmg(matk,target.unit.def || 0,critRate,(m.critMult?m.critMult*100:150),false,state.hero.lvl,m.lvl);
      applyAllySummonDamage(target.unit,Math.max(1,sd.dmg),m,{label:t=>(kindFloat?kindFloat+' ':'')+'-'+t,color:'#ffb4c1',now});
      if(typeof allySummonAnchor === 'function') showBasicAttackFx(monsterFloatAnchor(m), allySummonAnchor(target.unit), { actor:'monster', crit:sd.crit, dangerous:m.isBoss || !!kindSkill, scale:m.isBoss ? 1.1 : .96 });
      if(kindSkill && typeof allySummonAnchor === 'function') showEnemyInstantSkillFx(m, allySummonAnchor(target.unit), kindSkill, { taken:sd.dmg });
      continue;
    }
    // —— 命中英雄(原逻辑) ——
    if(state.hero.dodge&&Math.random()*100<state.hero.dodge){showFloat($('hero-emoji'),'闪避','#9ca3af',{variant:'avoid'});showDefenseOutcomeFx($('hero-emoji'),'dodge',{target:'hero',sourceEl:monsterFloatAnchor(m),label:'闪避'});continue;}   // 英雄"闪避"天赋
    if(kindFloat)showFloat($('hero-emoji'),kindFloat,kindColor,{variant:(kindSkill&&monsterSkillDangerLevel(kindSkill)>0)?'boss':'status',scale:(kindSkill&&monsterSkillDangerLevel(kindSkill)>1)?1.12:1.04});
    if(kindLog)log(kindLog[0],kindLog[1]);
    const d=calcDmg(matk,heroDefAgainst(m),critRate,(m.critMult?m.critMult*100:150),false,state.hero.lvl,m.lvl);let taken=d.dmg;
    if(state.mode==='world'&&!m.isBoss&&typeof GameBalanceRules!=='undefined'&&GameBalanceRules.worldMonsterDamageMultiplier){
      taken=Math.max(1,Math.floor(taken*GameBalanceRules.worldMonsterDamageMultiplier(state.hero.lvl,false)));
    }
    // BOSS 普攻几率击晕英雄(1.5秒无法攻击/施法)
    if(m.stunChance&&Math.random()<m.stunChance){state.heroStunUntil=now+1500;showFloat($('hero-emoji'),'💫晕眩','#fde047');log('💫 你被 '+m.name+' 击晕了!','bad');}
    taken=resolveMonsterDamageTaken(m,taken);
    taken=applyHeroDamage(taken,m,{label:t=>'-'+t,color:'#ff7a7a',now,skillName:kindSkill?.name || '',icon:kindSkill?.icon || '',school:kindSkill ? skillVisualSchool(null, kindSkill, 'boss') : ''});
    if(taken > 0) showBasicAttackFx(monsterFloatAnchor(m), $('hero-emoji'), { actor:'monster', crit:d.crit, dangerous:m.isBoss || !!kindSkill || taken >= state.hero.hpMax * 0.10, scale:m.isBoss ? 1.14 : 1 });
    if(kindSkill && taken > 0) showEnemyInstantSkillFx(m, $('hero-emoji'), kindSkill, { taken });
    if(kindSkill)skillEffects(kindSkill,m,taken,now,{allowFallback:false});
    processTalentLowHp(m,now);
    totalDmg+=taken;
    if(state.hero.reflectDmg>0){const reflect=Math.min(m.hp,Math.floor(d.dmg*state.hero.reflectDmg/100));if(reflect>0){m.hp-=reflect;showMonsterFloat(m,'🛡️'+reflect,'#fbbf24');trackDmg('hero',reflect,false,'反伤');}}
    if(typeof passiveOnTakeDamage==='function')passiveOnTakeDamage(m,taken);
    anyHit=true;
    // 双倍攻击技巧: 再来一刀
    if(doubleAtk){
      const d2d=calcDmg(matk,heroDefAgainst(m),critRate,(m.critMult?m.critMult*100:150),false,state.hero.lvl,m.lvl);let t2=d2d.dmg;
      t2=resolveMonsterDamageTaken(m,t2);
      t2=applyHeroDamage(t2,m,{label:t=>'⚡-'+t,color:'#fbbf24',now,skillName:'双倍攻击'});processTalentLowHp(m,now);totalDmg+=t2;
    }
  }
  if(anyHit){
    if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), totalDmg >= state.hero.hpMax * 0.14 ? 'danger' : 'hit', totalDmg >= state.hero.hpMax * 0.14 ? 300 : 220);
    const ls=monsterLeechRate(mon, now);
    if(ls>0&&totalDmg>0){const heal=Math.floor(totalDmg*ls);mon.hp=Math.min(mon.hpMax,mon.hp+heal);showMonsterFloat(mon,'🩸+'+heal,'#ef4444');}
    lastMonAtk=now;
    if(getCls().resKey==='rage')state.resource=Math.min(state.resourceMax,state.resource+5);
  }
  // BOSS技能(带读条)— 使用技能自身CD, 支持副本/大秘境/地图BOSS
  if(mon.isBoss&&!bossCasting){let bossData=getMonsterBossData(mon);
    if(!bossData){const map=MAPS.find(m=>m.key===state.currentMap);if(map?.boss)bossData=map.boss;}
    // 阶段技能:按 BOSS 当前血量% 过滤可用技能(sk.hpBelow=血量跌破该比例才解锁的阶段技;sk.hpAbove=仅高血量时使用的开场技);首次跨过新阶段线→立即施放该阶段技并播报
    const _directorSkills=(typeof getDungeonBossDirectorSkills === 'function') ? getDungeonBossDirectorSkills(bossData) : [];
    const _allBossSkills=(bossData?.skills||[]).filter(sk => !isPassiveMonsterSupportTrick(sk)).concat(_directorSkills);
    const _hpFrac=mon.hpMax>0?mon.hp/mon.hpMax:1;
    checkDungeonBossPhases(mon, now);
    checkWorldBossContractPhases(mon, now);
    let _forcedPhaseSk=null;
    for(const _s of _allBossSkills){ if(typeof _s.hpBelow==='number'&&_hpFrac<=_s.hpBelow){ mon._phasesSeen=mon._phasesSeen||{}; if(!mon._phasesSeen[_s.name]){ mon._phasesSeen[_s.name]=1; _forcedPhaseSk=_s; } } }
    if(_forcedPhaseSk){ log('⚔️ '+(mon.bossName||mon.name)+' 进入新阶段 —— '+(_forcedPhaseSk.icon||'')+_forcedPhaseSk.name+'!','bad'); if(typeof showMonsterFloat==='function')showMonsterFloat(mon,'⚔️ 阶段转换!','#f59e0b'); if(typeof showBossPhaseFx==='function')showBossPhaseFx(mon,_forcedPhaseSk.name,{icon:_forcedPhaseSk.icon||'⚔️',desc:_forcedPhaseSk.desc||'',type:'phase',danger:_forcedPhaseSk.threat==='high'||_forcedPhaseSk.threat==='extreme'||isEmpoweredBossCast(_forcedPhaseSk)}); lastBossSkill=0; }
    const _phasePool=(()=>{ const e=_allBossSkills.filter(_s=>{ if(typeof _s.hpBelow==='number'&&_hpFrac>_s.hpBelow)return false; if(typeof _s.hpAbove==='number'&&_hpFrac<_s.hpAbove)return false; return true; }); return e.length?e:_allBossSkills; })();
    const _queuedSk=(mon._queuedBossSkills&&mon._queuedBossSkills.length)?mon._queuedBossSkills.shift():null;
    const _pickSk=_queuedSk||_forcedPhaseSk||_phasePool[bossSkillIdx%Math.max(1,_phasePool.length)];
    const rawCd=(_pickSk&&_pickSk.cd)||10;
    const skillCd=Math.max(2,Math.floor(rawCd*0.42));   // 读条技更频繁:CD压缩58%,但最低2秒间隔
    if(_allBossSkills.length&&now-lastBossSkill>skillCd*1000&&!(mon._silencedUntil>now)){const sk=_pickSk;let castTime=sk.castTime!==undefined?sk.castTime:2;const instantChance=typeof mon.instantCastChance==='number'?mon.instantCastChance:(mon.instantCast?0.35:0);let instant=instantChance>0&&Math.random()<instantChance;if(instant&&isEmpoweredBossCast(sk))instant=false;/* 大伤害/灭团技(蓄力大招)绝不瞬发,必须读条可打断 */if(instant)castTime=0;bossCasting={casterUid:mon._uid,bossName:mon.bossName||mon.name,name:sk.name,icon:sk.icon,type:sk.type,heal:sk.heal,healPct:sk.healPct,mul:sk.mul,dotSkill:sk.dotSkill,dotSecs:sk.dotSecs,alwaysCrit:sk.alwaysCrit,lifeSteal:sk.lifeSteal,dot:sk.dot,slow:sk.slow,stun:sk.stun,weaken:sk.weaken,sunder:sk.sunder,spdBuff:sk.spdBuff,spdBuffSecs:sk.spdBuffSecs,spdBuffPct:sk.spdBuffPct,atkBuffSecs:sk.atkBuffSecs,atkBuffPct:sk.atkBuffPct,defBuffSecs:sk.defBuffSecs,defBuffPct:sk.defBuffPct,drBuffSecs:sk.drBuffSecs,drBuffPct:sk.drBuffPct,shieldPct:sk.shieldPct,critBuffSecs:sk.critBuffSecs,critBuffPct:sk.critBuffPct,leechBuffSecs:sk.leechBuffSecs,leechBuffPct:sk.leechBuffPct,summonCount:sk.summonCount,summonTheme:sk.summonTheme,aoe:sk.aoe,silence:sk.silence,disarm:sk.disarm,fear:sk.fear,freeze:sk.freeze,cripple:sk.cripple,decay:sk.decay,wither:sk.wither,manaDrain:sk.manaDrain,bomb:sk.bomb,plague:sk.plague,bleed:sk.bleed,brittle:sk.brittle,soulDrain:sk.soulDrain,soulLink:sk.soulLink,revenge:sk.revenge,vulnerable:sk.vulnerable,frenzy:sk.frenzy,decay2:sk.decay2,mirror:sk.mirror,threat:sk.threat,interruptPolicy:sk.interruptPolicy,_empowered:isEmpoweredBossCast(sk),startTime:now,duration:castTime*1000};const _bt=bossCastTargetInfo(sk,now);bossCasting._targetDesc=_bt.desc;bossCasting._target=_bt.target;showBossTargetTelegraph(bossCasting,mon,{now,duration:instant?700:undefined});showBossCastStartFx(bossCasting,mon,{instant});const _emp=!instant&&isEmpoweredBossCast(sk)&&sk.interruptPolicy!=='none';const _aoeLog=(sk.type!=='heal'&&sk.type!=='buff'&&!sk.summonCount&&typeof sk.mul==='number'&&sk.mul>0)?(sk.aoe?' [🌀群体]':' [🎯单体]'):'';if(_emp || sk.threat==='high' || sk.threat==='extreme')combatEventBanner(_emp?'必须打断':'高危读条',(sk.icon||'')+sk.name,'danger');log('💀 '+(mon.bossName||mon.name)+(instant?' 瞬发 ':' 开始施放 ')+sk.name+_aoeLog+'!'+(instant?'(无法打断)':(_emp?' ⚡蓄力大招—打断可造成破绽!':'')),'bad');lastBossSkill=now;bossSkillIdx++;}
    // BOSS技巧(独立冷却,避免开场和支援技能一起连发)
    const tricks=bossTrickList(bossData).filter(trick => bossTrickAvailable(mon, trick, _hpFrac, now));
    const supportRecently = (mon._lastSupportSkill || 0) > 0 && now - mon._lastSupportSkill < 4500;
    const trickReady = tricks.length && now >= (mon._nextTrickAt || 0) && !supportRecently && !(mon._silencedUntil > now);
    if(tricks.length&&trickReady){
      const trick=tricks[Math.floor(Math.random()*tricks.length)];
      const passiveSupport = isPassiveMonsterSupportTrick(trick);
      log('⚡ '+mon.bossName+(passiveSupport?' 被动触发 ':' 使用技巧 ')+(trick.icon||'')+trick.name+'!','bad');
      mon._lastTrick=now;
      const enrageWindow = mon.hp < mon.hpMax * 0.35;
      mon._nextTrickAt = now + rng(enrageWindow ? 9000 : 12000, enrageWindow ? 12000 : 16000);
      if(passiveSupport){
        applyMonsterSupportSkill(mon, trick, now, { announce:false });
      } else {
        if(trick.nextDouble){
          mon._nextAtkDouble=(mon._nextAtkDouble||0)+trick.nextDouble;
          setMonsterTrickAura(mon,'nextDouble',trick,0,{stacks:mon._nextAtkDouble, desc: trick.nextDouble>1 ? `接下来 ${trick.nextDouble} 次攻击会追加打击` : '下一次攻击会追加打击'});
        }
        if(trick.atkBuff){
          mon._trickAtkBuff=now+trick.atkBuff*1000;
          mon._trickAtkPct=trick.atkBuffPct||50;
          setMonsterTrickAura(mon,'atk',trick,mon._trickAtkBuff);
        }
        if(trick.spdBuff){
          mon._trickSpdBuff=now+trick.spdBuff*1000;
          mon._trickSpdPct=trick.spdBuffPct||50;
          setMonsterTrickAura(mon,'spd',trick,mon._trickSpdBuff);
        }
        if(trick.defBuff){
          mon._trickDefBuff=now+trick.defBuff*1000;
          mon._trickDefPct=trick.defBuffPct||50;
          setMonsterTrickAura(mon,'def',trick,mon._trickDefBuff);
        }
        if(trick.healPct)mon.hp=Math.min(mon.hpMax,mon.hp+bossSkillHealAmount(mon, trick.healPct));
        if(trick.leechBuff){
          mon._trickLeech=now+trick.leechBuff*1000;
          mon._trickLeechPct=trick.leechBuffPct||20;
          setMonsterTrickAura(mon,'leech',trick,mon._trickLeech);
        }
        if(trick.critBuff){
          mon._trickCrit=now+trick.critBuff*1000;
          mon._trickCritPct=trick.critBuffPct||100;
          setMonsterTrickAura(mon,'crit',trick,mon._trickCrit);
        }
      }
    }}
  if(state.hp<=0)onHeroDeath();
}

function onMonsterDeath(mon){
  if(!mon||mon.hp>0)return; // 已经处理过了
  if(state.currentMonsters[0]!==mon)return; // 不是当前怪物,已刷新
  if(bossCasting && (bossCasting.casterUid === mon._uid || bossCasting.bossName === mon.bossName || bossCasting.bossName === mon.name)){
    hideBossCastBar();
    bossCasting = null;
  }
  const deathName = mon.bossName || mon.name || '敌人';
  showMonsterDeathFx(mon);
  combatEventBanner(mon.isBoss ? '首领击败' : '击杀', deathName, mon.isBoss ? 'boss' : 'kill');
  combatKillRecapCue(mon);
  // 大秘境词缀:崩裂/血池
  if (mon._affixes) {
    for (const af of mon._affixes) {
      if (af.mod.bursting) {
        const burstDmg = Math.max(1, Math.floor(state.hp * 0.05));
        state.hp -= burstDmg;
        trackTaken(burstDmg, { source:'大秘境词缀', skill:'崩裂' });
        showFloat($('hero-emoji'), '💥-'+burstDmg, '#ef4444');
      }
      if (af.mod.sanguine) {
        for (const other of state.currentMonsters) {
          if (other !== mon && other.hp > 0) {
            other._sanguineHeal = (other._sanguineHeal || 0) + Math.floor(other.hpMax * 0.03);
            other._sanguineEnd = Date.now() + 3000;
          }
        }
      }
    }
  }
  // 声望/图鉴/副本专精按目标与场景计算;其余系统的经验/金币/掉率先相加再乘一次
  const bonus=(typeof progressionCombatBonus==='function')?progressionCombatBonus(mon.name):{xpMult:1,goldMult:1,dropMult:1};
  const resBonus=collectResourceBonus();
  bonus.xpMult  *= 1 + resBonus.xpMult/100;
  bonus.goldMult*= 1 + resBonus.goldMult/100;
  bonus.dropMult*= 1 + resBonus.dropMult/100;
  const olp=overLevelPenalty(mon);   // 越级惩罚(对级=1)
  let xp=calcXP(mon);xp=Math.floor(xp*bonus.xpMult);
  const worldLocalBonus = (state.mode === 'world' || state.mode === 'boss') && typeof worldRenownBonuses === 'function'
    ? worldRenownBonuses((typeof getMap === 'function' ? getMap()?.key : state.currentMap))
    : null;
  if(worldLocalBonus){
    bonus.goldMult *= worldLocalBonus.goldMult || 1;
    bonus.dropMult *= worldLocalBonus.dropMult || 1;
  }
  let goldEarned=Math.floor(mon.goldReward*bonus.goldMult*olp);
  if(xp>0)log('✅ 击败 '+mon.name+',+'+goldEarned+'💰 +'+xp+'XP','good');
  else log('✅ 击败 '+mon.name+',+'+goldEarned+'💰 (灰色:无经验)','info');
  state.gold+=goldEarned;state.honor+=mon.honorReward;
  combatLootCue('击杀收益', [`+${goldEarned}金币`, xp>0?`+${xp}经验`:'无经验', mon.honorReward?`+${mon.honorReward}荣誉`:''], { kind:'gold', anchor:monsterFloatAnchor(mon), color:'#fde68a', float:goldEarned>0 || xp>0 });
  if(typeof progressionOnGoldGain==='function') progressionOnGoldGain(goldEarned);
  if(typeof eventsOnGoldGain==='function') eventsOnGoldGain(goldEarned);
  if(typeof eventsOnKill==='function') eventsOnKill(mon);
  if(xp>0)gainXP(xp);state.killsTotal+=1;
  processTalentOnKill(mon);
  if(typeof passiveOnKill==='function')passiveOnKill(mon);
  if(xp>0&&typeof artifactGainAp==='function') artifactGainAp(xp);
  const councilStillFighting = !!(mon._councilGroupKey && state.currentMonsters.some(x => x && x !== mon && x.hp > 0 && x._councilGroupKey === mon._councilGroupKey));
  if(mon._councilGroupKey) handleCouncilMemberDeath(mon, councilStillFighting);
  if(mon.isBoss && (state.mode === 'dungeon' || state.mode === 'mythic')) finalizeDungeonBossChallenges(mon, councilStillFighting);
  if(Math.random()<(councilStillFighting ? 0 : mon.gemChance)){const gems=mon.isBoss?rng(3,8):1;state.gem+=gems;log('💎 +'+gems+' 钻石','loot');combatLootCue('稀有掉落', [`+${gems}钻石`], { kind:'loot', important:true, anchor:monsterFloatAnchor(mon), color:'#93c5fd', scale:1.04 });}
  // boss 掉宝石/精华
  if(mon.isBoss&&!councilStillFighting&&typeof bossGemDrop==='function'&&state.mode!=='mythic') bossGemDrop(mon.fromDungeon);
  // 普通怪有低概率掉精华
  else if(typeof bossGemDrop==='function'&&Math.random()<0.03){if(typeof ensureMats==='function')ensureMats();state.essence+=1;}
  // 钩子: 图鉴/声望/成就
  if(typeof progressionOnKill==='function') progressionOnKill(mon);
  // 坐骑掉落钩子(副本/大秘境 BOSS)
  if(mon.isBoss&&!councilStillFighting&&(state.mode==='dungeon'||state.mode==='mythic')&&typeof mountOnDungeonBossKill==='function') mountOnDungeonBossKill();
  if(typeof midgameMountRollOnKill==='function') midgameMountRollOnKill(mon);
  // 掉率受声望加成 (一次性提升), 副本/大秘境BOSS必掉1件
  const adjDrop=(mon.isBoss&&(state.mode==='dungeon'||state.mode==='mythic'))?(councilStillFighting ? 0 : 1):Math.min(1,mon.dropRate*bonus.dropMult*olp);
  if(Math.random()<adjDrop){
    const dKey=mon.fromDungeon?((state.dungeonState||state.mythicState)?.key):null;
    const _dgTier=(dKey&&typeof gearTierForDungeon==='function')?gearTierForDungeon(dKey):0;
    const _minR=_dgTier>=1?'epic':null;   // 英雄本及以上(英雄/史诗5人本/团本/史诗团本)只掉紫装以上
    const it=(mon._isRaid && dKey)
      ? rollItem('epic',mon.lvl,dKey,mon.isBoss?mon.bossName:null,{ exactRarity: !!mon._isEpicRaid, minRarity:_minR })
      : rollItem(_dgTier>=1?'legend':mon.maxRarity,mon.lvl,dKey,mon.isBoss?mon.bossName:null,{ minRarity:_minR });
    if((state.mode==='dungeon'||state.mode==='mythic')&&(state.dungeonState||state.mythicState))(state.dungeonState||state.mythicState).loot.push(it);addToInventory(it);if(typeof eventsOnItemGet==='function') eventsOnItemGet(it);if(it.rarity==='legend'&&typeof progressionOnLegendary==='function') progressionOnLegendary();const c=it.rarity==='legend'?'legend':(it.rarity==='epic'?'epic':'loot');log('🎁 掉落 '+it.name+(it.epicRaid?' [史诗团本]':''),c);combatLootCue('装备掉落', [it.name + (it.epicRaid?' [史诗团本]':'')], { kind:it.rarity==='legend'?'legend':(it.rarity==='epic'?'epic':'loot'), important:it.rarity==='legend'||it.rarity==='epic'||mon.isBoss, anchor:monsterFloatAnchor(mon), color:it.rarity==='legend'?'#fb923c':(it.rarity==='epic'?'#c084fc':'#fde68a'), scale:1.05 });
  }
  if(mon._isRaid && mon.fromDungeon && !councilStillFighting){
    const dKey2=(state.dungeonState||state.mythicState)?.key;
    if(mon._isEpicRaid){
      if(mon._isRaidFinal){
        const extraEpic=rollItem('epic',mon.lvl,dKey2,mon.bossName,{ exactRarity:true });
        if((state.dungeonState||state.mythicState)) (state.dungeonState||state.mythicState).loot.push(extraEpic);
        addToInventory(extraEpic);
        if(typeof eventsOnItemGet==='function') eventsOnItemGet(extraEpic);
        log('🎁 史诗团本尾王额外掉落 '+extraEpic.name+' [史诗团本]','epic');
        combatLootCue('额外掉落', [extraEpic.name + ' [史诗团本]'], { kind:'epic', important:true, anchor:monsterFloatAnchor(mon), color:'#c084fc', scale:1.06 });
      }
      const dg2=DUNGEONS.find(d=>d.key===dKey2);
      const bossCount=Math.max(1,dg2?.bosses?.length||1);
      const bossIndex=Math.max(0,(dg2?.bosses||[]).findIndex(b=>b.name===mon.bossName));
      const legendChance=typeof epicRaidLegendChance==='function' ? epicRaidLegendChance(bossIndex,bossCount) : 0.02;
      if(Math.random()<legendChance){
        const legend=rollItem('legend',mon.lvl,dKey2,mon.bossName,{ exactRarity:true });
        if((state.dungeonState||state.mythicState)) (state.dungeonState||state.mythicState).loot.push(legend);
        addToInventory(legend);
        log('🎉 史诗团本BOSS额外掉落 '+legend.name+' [史诗团本]', 'legend');
        combatLootCue('传说掉落', [legend.name + ' [史诗团本]'], { kind:'legend', important:true, anchor:monsterFloatAnchor(mon), color:'#fb923c', scale:1.08 });
        if(typeof progressionOnLegendary==='function') progressionOnLegendary();
      }
    }else if(mon._isRaidFinal&&Math.random()<0.06){
      const legend=rollItem('legend',mon.lvl,dKey2,mon.bossName,{ exactRarity:true });
      if((state.dungeonState||state.mythicState)) (state.dungeonState||state.mythicState).loot.push(legend);
      addToInventory(legend);
      log('🎉 团本关底BOSS额外掉落 '+legend.name,'legend');
      combatLootCue('传说掉落', [legend.name], { kind:'legend', important:true, anchor:monsterFloatAnchor(mon), color:'#fb923c', scale:1.08 });
      if(typeof progressionOnLegendary==='function') progressionOnLegendary();
    }
  }
  // 世界Boss 击杀
  if(mon.isWorldBoss){if(typeof onWorldBossKill==='function') onWorldBossKill(mon);return;}
  if(mon.isRareElite){if(typeof onRareEliteKill==='function') onRareEliteKill(mon);return;}
  if(mon._roomReward && !mon._roomExpired){
    const ds = state.dungeonState || state.mythicState;
    if(mon._roomReward.type === 'relic'){
      const gain = Math.max(8, Math.floor((state.resourceMax || 100) * 0.22));
      state.resource = Math.min(state.resourceMax || 100, (state.resource || 0) + gain);
      if(typeof grantNextSkillCrit === 'function') grantNextSkillCrit(1);
      log(`🔮 击破失控圣物: 资源 +${gain},下个技能必暴`, 'epic');
      showFloat($('hero-emoji'), `🔮+${gain}`, '#c4b5fd', { variant:'status', scale:1.05 });
      if(ds) ds.roomObjectivesBroken = (ds.roomObjectivesBroken || 0) + 1;
    }else if(mon._roomReward.type === 'portal'){
      log('🌀 你关闭了不稳定传送门,阻止了额外援军', 'good');
      if(ds) ds.roomObjectivesBroken = (ds.roomObjectivesBroken || 0) + 1;
    }else if(mon._roomReward.type === 'altar'){
      log('🩸 鲜血祭坛被摧毁,首领失去周期治疗', 'good');
      if(ds) ds.roomObjectivesBroken = (ds.roomObjectivesBroken || 0) + 1;
    }else if(mon._roomReward.type === 'treasure'){
      const bonusGold = Math.max(1, Math.floor((mon.goldReward || 1) * ((mon._roomReward.goldPct || 0.15) + 1)));
      state.gold += bonusGold;
      log(`🎁 宝箱守卫倒下,额外金币 +${bonusGold}`, 'loot');
      combatLootCue('宝箱收益', [`+${bonusGold}金币`], { kind:'gold', important:true, anchor:monsterFloatAnchor(mon), color:'#fde68a', scale:1.04 });
      if(ds){
        ds.roomBonusGold = (ds.roomBonusGold || 0) + bonusGold;
        ds.roomObjectivesBroken = (ds.roomObjectivesBroken || 0) + 1;
      }
    }
    markDirty('hero');
  }
  if(mon._bossWeakpointReward && !mon._roomExpired){
    applyDungeonBossWeakpointReward(mon);
  }
  if(mon._bossTacticReward){
    const ds = state.dungeonState || state.mythicState;
    if(mon._bossTacticReward.type === 'arcaneRune'){
      const boss = (state.currentMonsters || []).find(x => x && x.hp > 0 && x._uid === mon._summonerId);
      const gain = Math.max(10, Math.floor((state.resourceMax || 100) * 0.18));
      state.resource = Math.min(state.resourceMax || 100, (state.resource || 0) + gain);
      if(boss){
        boss.stunUntil = Math.max(boss.stunUntil || 0, Date.now() + 1200);
        boss.sunderUntil = Math.max(boss.sunderUntil || 0, Date.now() + 6500);
        showMonsterFloat(boss, '🔮符文反噬', '#c4b5fd', { variant:'boss', scale:1.08 });
      }
      if(typeof grantNextSkillCrit === 'function') grantNextSkillCrit(1);
      if(ds) ds.bossTacticObjectivesBroken = (ds.bossTacticObjectivesBroken || 0) + 1;
      if(boss) noteDungeonBossChallenge(boss, 'objective');
      log(`🔮 奥术符文核心被击破: 资源 +${gain},首领遭到反噬`, 'epic');
      markDirty('hero', 'stage');
    }
  }
  if(mon._summoned && mon._summonerIsBoss){
    noteDungeonBossChallenge(mon, 'addKill');
  }
  if(mon._summoned){
    const di = state.currentMonsters.indexOf(mon);
    if(di >= 0) state.currentMonsters.splice(di, 1);
    focusHighestThreat();
    markDirty('stage');
    return;
  }
  if(state.mode==='dungeon' && state.currentMonsters.length > 1){
    const di = state.currentMonsters.indexOf(mon);
    if(di >= 0) state.currentMonsters.splice(di, 1);
    if(state.currentMonsters.some(x => x && x.hp > 0 && !x._summoned)){
      if(mon.isBoss && state.dungeonState) state.dungeonState._pendingBossWaveClear = true;
      focusHighestThreat();
      markDirty('stage');
      return;
    }
  }
  if(state.mode==='dungeon'){const ds=state.dungeonState;const dg=DUNGEONS.find(d=>d.key===ds.key);const lastBoss=(dg.bosses||[])[dg.bosses.length-1];const defeatedBoss=!!mon.isBoss||!!ds._pendingBossWaveClear;ds._pendingBossWaveClear=false;if(typeof advanceDungeonAlert==='function')advanceDungeonAlert(ds,defeatedBoss);ds.wave+=1;if(lastBoss&&ds.wave>lastBoss.wave){onDungeonClear(dg);return;}spawnDungeonMonster();}
  else if(state.mode==='mythic'){const ms=state.mythicState;const dg=DUNGEONS.find(d=>d.key===ms.key);const lastBoss=(dg.bosses||[])[dg.bosses.length-1];if(mon.isBoss)onMythicBossKill();ms.wave+=1;if(lastBoss&&ms.wave>lastBoss.wave){onMythicClear();return;}spawnDungeonMonster();}
  else if(state.mode==='tower'){if(typeof onTowerMonsterKill==='function') onTowerMonsterKill(mon);}
  else if(state.mode==='boss'){if(mon.isBoss){const map=getMap();log('👑 '+map.boss.name+' 已被击败!','legend');if(typeof playSfx==='function')playSfx('victory');if(typeof grantWorldRenown==='function') grantWorldRenown(map.key, 35 + Math.floor((map.boss.lvl || mon.lvl || 1) / 2), '地图首领', { bossKill:true, alert:Math.max(3, Math.floor((map.boss.lvl || mon.lvl || 1) / 14)) });
    if(map.boss.lvl>=60){
      // 60+ BOSS: 必爆紫装 + 15%概率橙装
      const purple=rollItemOfRarity('epic',mon.lvl);addToInventory(purple);if(typeof eventsOnItemGet==='function')eventsOnItemGet(purple);log('🎁 必掉 '+purple.name,'epic');combatLootCue('首领掉落', [purple.name], { kind:'epic', important:true, anchor:monsterFloatAnchor(mon), color:'#c084fc', scale:1.06 });
      if(Math.random()<0.15){const orange=rollItemOfRarity('legend',mon.lvl);addToInventory(orange);if(typeof eventsOnItemGet==='function')eventsOnItemGet(orange);log('🎉 额外掉落 '+orange.name,'legend');combatLootCue('传说掉落', [orange.name], { kind:'legend', important:true, anchor:monsterFloatAnchor(mon), color:'#fb923c', scale:1.08 });}
    }else{
      // 60以下: 必爆蓝装 + 15%概率紫装
      const blue=rollItemOfRarity('rare',mon.lvl);addToInventory(blue);if(typeof eventsOnItemGet==='function')eventsOnItemGet(blue);log('🎁 必掉 '+blue.name,'loot');combatLootCue('首领掉落', [blue.name], { kind:'loot', important:true, anchor:monsterFloatAnchor(mon), color:'#93c5fd', scale:1.05 });
      if(Math.random()<0.15){const purple=rollItemOfRarity('epic',mon.lvl);addToInventory(purple);if(typeof eventsOnItemGet==='function')eventsOnItemGet(purple);log('🎉 额外掉落 '+purple.name,'epic');combatLootCue('额外掉落', [purple.name], { kind:'epic', important:true, anchor:monsterFloatAnchor(mon), color:'#c084fc', scale:1.06 });}
    }
    state.mode='world';markDirty('map');}spawnMonster();}
  else{const subKey=state.currentMap+'-'+state.currentSubzone;state.subzoneKills[subKey]=(state.subzoneKills[subKey]||0)+1;if(state.subzoneKills[subKey]>=subzoneKillGoal(state.currentMap,state.currentSubzone)&&!state.subzoneCleared[subKey]){state.subzoneCleared[subKey]=true;const map=getMap();const sub=map.sub[state.currentSubzone];state.gold+=sub.lvl[1]*30;log('🌟 ['+sub.name+'] 探索完成! +'+sub.lvl[1]*30+'💰','epic');combatLootCue('探索完成', [`+${sub.lvl[1]*30}金币`], { kind:'gold', important:true, anchor:monsterFloatAnchor(mon), color:'#fde68a', scale:1.06 });const it3=rollItem('rare',sub.lvl[1],state.currentMap);addToInventory(it3);combatLootCue('区域装备', [it3.name], { kind:'loot', important:true, anchor:monsterFloatAnchor(mon), color:'#93c5fd', scale:1.05 });if(typeof eventsOnItemGet==='function') eventsOnItemGet(it3);if(typeof eventsOnSubzoneClear==='function') eventsOnSubzoneClear();if(typeof progressionOnSubzoneClear==='function') progressionOnSubzoneClear(state.currentMap,state.currentSubzone);markDirty('map');}
    // 多敌:仅移除这一只,整波清空后才刷新下一波
    const di=state.currentMonsters.indexOf(mon);if(di>=0)state.currentMonsters.splice(di,1);
    if(state.currentMonsters.length===0)startWorldMonsterSearch('clear');}
  // 注:不再每次击杀都 markDirty('inventory') —— 否则背包每杀一只就整体重建,
  // 导致鼠标悬停装备时按钮闪烁、点击落空。掉落时 addToInventory 已各自 markDirty。
}

function clearAllBuffs(){
  if(!state) return;
  state.buffs = {};
  state.talentAuras = {};
  state.skillRuntime = { auras:{} };
  state.heroDebuffs = {};
  state._compDebuffs = {};
  state._compBuffs = {};
  state._allySummons = [];
}
function combatNum(n){
  return typeof fmt === 'function' ? fmt(Math.floor(n || 0)) : String(Math.floor(n || 0));
}
function combatDeathRecap(){
  if(typeof dmgStats === 'undefined' || !dmgStats) return;
  const taken = dmgStats.taken || 0;
  if(taken <= 0) return;
  const elapsed = dmgStats.start ? Math.max(1, ((dmgStats.last || Date.now()) - dmgStats.start) / 1000) : 1;
  const heal = (dmgStats.heroHeal || 0) + (dmgStats.compHeal || 0);
  const hMax = Math.max(1, state?.hero?.hpMax || 1);
  const dtps = Math.round(taken / elapsed);
  const hps = Math.round(heal / elapsed);
  const net = Math.max(0, dtps - hps);
  const maxHit = dmgStats.takenMax || 0;
  const lastHit = dmgStats.lastTakenAmount || 0;
  const lastName = [dmgStats.lastTakenSource, dmgStats.lastTakenSkill].filter(Boolean).join(' · ') || '未知来源';
  let cause = '战斗压力过高';
  let advice = '观察压力行,把减伤或治疗留给危险读条。';
  if(maxHit >= hMax * 0.45 || lastHit >= hMax * 0.35){
    cause = '大额爆发致死';
    advice = '优先打断必断读条,不可断时提前开减伤/护盾。';
  }else if(net >= hMax * 0.045){
    cause = '持续承伤压垮';
    advice = '提高防御、治疗覆盖或降低战斗倍速观察机制。';
  }else if(heal < taken * 0.22 && taken >= hMax * 0.7){
    cause = '治疗覆盖不足';
    advice = '换上治疗/护盾随从,或把保命技能加入手动栏。';
  }else if((dmgStats.takenHits || 0) >= 8 && maxHit < hMax * 0.22){
    cause = '小伤害叠加致死';
    advice = '清理召唤物、优先击杀带机制的精英,别只追求爆发输出。';
  }
  const detail = `${cause}。承伤 ${combatNum(taken)}(${combatNum(dtps)}/秒),治疗 ${combatNum(heal)}(${combatNum(hps)}/秒),最高一击 ${combatNum(maxHit)},最后一击 ${combatNum(lastHit)} 来自 ${lastName}。建议: ${advice}`;
  state.lastDeathRecap = {
    at:Date.now(),
    cause,
    advice,
    source:lastName,
    taken,
    dtps,
    heal,
    hps,
    maxHit,
    lastHit,
    detail,
    tone:cause.includes('爆发') ? 'danger' : (cause.includes('治疗') ? 'heal' : 'warn')
  };
  if(typeof markDirty === 'function') markDirty('stage');
  log(`📉 死亡回放: ${detail}`,'bad');
}
function onHeroDeath(){
  log('☠️ 你倒下了…','bad');if(typeof playSfx==='function')playSfx('down');killStreak=0;state._compHp=null;state._compDownUntil=0;   // 复活后随从满血归来
  combatDeathRecap();
  clearAllBuffs();
  state._compBarrier = 0;
  state.heroStunUntil = 0;
  state.heroSilenceUntil = 0;
  state.heroDisarmUntil = 0;
  state._compStunUntil = 0;
  state._compSilenceUntil = 0;
  state._compDisarmUntil = 0;
  state._compSoulLinkUntil = 0;
  state._compFrenzyUntil = 0;
  state._compDecayUntil = 0;
  state._compLastDotTick = 0;
  state._brittleUntil = 0;
  state._soulLinkUntil = 0;
  state._decayUntil = 0;
  state._allySummons = [];
  state.talentState = { cds:{}, flags:{}, shield:0 };
  recomputeStats();
  if(state.mode !== 'roguelike'){
    const loss=Math.floor(state.gold*0.05);
    state.gold=Math.max(0,state.gold-loss);
  }
  state.hp=state.hero.hpMax;state.resource=state.resourceMax;
  if(state.mode==='dungeon'){showDungeonFail();return;}
  if(state.mode==='mythic'){onMythicFail();return;}
  if(state.mode==='tower'){if(typeof onTowerFail==='function') onTowerFail(); spawnMonster(); return;}
  if(state.mode==='boss'){log('🚪 BOSS 战失败,撤退到主城','bad');state.mode='world';markDirty('map');}
  if(state.mode==='worldboss'){
    if(state._currentRareElite && typeof leaveRareEliteEncounter==='function'){
      log('💀 稀有精英挑战失败,撤回营地重整','bad');
      leaveRareEliteEncounter();
    }else{
      log('💀 世界Boss 战失败! 还可再战(CD不重置)','bad');
      if(typeof leaveWorldBoss==='function')leaveWorldBoss();else{state.mode='world';state.currentMonsters=[];}
    }
    markDirty('map','events');
    return;
  }
  spawnMonster();
}

function gainXP(amt){
  if(state.hero.lvl>=MAX_LEVEL){if(typeof paragonGainXp==='function')paragonGainXp(amt);state.hero.xp=0;return;}
  const activeGate = (typeof currentXpGate==='function') ? currentXpGate() : null;
  if(activeGate && state.hero.lvl >= activeGate.level){
    const now = Date.now();
    if(!state._xpGateWarnAt || now - state._xpGateWarnAt > 6000){
      log(`⛔ 经验被锁定：击败 ${activeGate.name} 后才能突破 Lv.${activeGate.level}`, 'bad');
      state._xpGateWarnAt = now;
    }
    markDirty('hero');
    return;
  }
  state.hero.xp+=amt;
  while(state.hero.lvl<MAX_LEVEL&&state.hero.xp>=xpNeeded(state.hero.lvl)){
    const gate = (typeof currentXpGate==='function') ? currentXpGate() : null;
    if(gate && state.hero.lvl >= gate.level) break;
    state.hero.xp-=xpNeeded(state.hero.lvl);state.hero.lvl+=1;
    for(const k of['str','agi','int','spi','sta'])state.attrs[k]+=1;
    state.talentPoints+=1;recomputeStats();state.hp=state.hero.hpMax;
    const c=getCls();state.resource=c.resKey==='rage'?0:state.resourceMax;
    checkSkillUnlocks();log('🎉 升到 Lv.'+state.hero.lvl+'! 全属性+1 +1天赋点','good');if(typeof playSfx==='function')playSfx('levelup');
    /* 新手引导: 第一次拿到天赋点时指路(每存档一次) */
    if(!state._talentHintShown && state.talentPoints >= 1 && state.hero.lvl <= 5){
      state._talentHintShown = true;
      log('💡 提示: 天赋点别忘了用 — 打开【天赋】页选一个专精, 先点满左侧核心节点性价比最高!', 'info');
    }
    markDirty('hero','shop','talents','skills','map','dungeon');
  }
  if(state.hero.lvl>=MAX_LEVEL)state.hero.xp=0;
}
function xpNeeded(lvl){if(lvl>=MAX_LEVEL)return Infinity;return Math.floor((30+lvl*lvl*5+lvl*10)*(typeof XP_CURVE_MULT==='number'?XP_CURVE_MULT:1));}
function subzoneKillGoal(mapKey, subIndex){
  if (['elwynn','tirisfal','durotar'].includes(mapKey)) return [20,30,40][subIndex] || 50;
  return 50;
}
function checkSkillUnlocks(){
  const c=getCls();if(!c)return;
  const entries=(typeof classSkillEntriesForCurrentSpec==='function')?classSkillEntriesForCurrentSpec(c):Object.entries(c.skills);
  for(const[key,sk]of entries){if(sk.unlockLvl&&state.hero.lvl>=sk.unlockLvl&&!state.unlockedSkills[key]){state.unlockedSkills[key]=true;if(state.selectedSkills.length===0&&(typeof isSkillAllowedForCurrentSpec!=='function'||isSkillAllowedForCurrentSpec(key)))state.selectedSkills.push(key);log('✨ 学会了 ['+sk.name+']','good');markDirty('skills');}}
  if (state.hero.lvl === 1 && state.selectedSkills.length <= 1 && !state.selectedSkills.some(key => c.skills[key]?.type === 'dmg')) {
    const starter = entries.find(([key, sk]) => sk.type === 'dmg' && state.unlockedSkills[key] && (typeof isSkillAllowedForCurrentSpec !== 'function' || isSkillAllowedForCurrentSpec(key)));
    if (starter) { state.selectedSkills.push(starter[0]); markDirty('skills'); }
  }
  if(typeof pruneSelectedSkillsForCurrentSpec==='function')pruneSelectedSkillsForCurrentSpec();
  if(typeof passiveCheckUnlocks==='function'){passiveCheckUnlocks();markDirty('skills');}
  checkDungeonUnlocks();
}
/* 新副本/团本按 reqLvl 跨级解锁时一次性提示(副本页易被遗忘)。
   state.dungeonAnnounceLvl=0 视作未初始化→静默对齐当前等级,杜绝老存档/高级新号回填刷屏。 */
function checkDungeonUnlocks(){
  if(typeof DUNGEONS==='undefined'||!Array.isArray(DUNGEONS))return;
  const lvl=state.hero.lvl||1;
  if(!state.dungeonAnnounceLvl){state.dungeonAnnounceLvl=lvl;return;}
  if(lvl<=state.dungeonAnnounceLvl)return;
  const opened=DUNGEONS.filter(d=>d.reqLvl>state.dungeonAnnounceLvl&&d.reqLvl<=lvl)
                       .sort((a,b)=>(a.reqLvl||0)-(b.reqLvl||0));
  for(const d of opened) log(`🔓 新${d.type==='raid'?'团本':'副本'}开放:【${d.name}】(Lv.${d.reqLvl}) — 去 ⚔️副本 挑战`,'legend');
  if(opened.length)markDirty('dungeon');
  state.dungeonAnnounceLvl=lvl;
}
