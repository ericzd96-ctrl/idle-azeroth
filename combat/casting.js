/* combat/casting.js — 读条、施放、打断与战斗状态重置 */

/* ---------- 技能 ---------- */
let casting=null;
let bossCasting=null;
function hideHeroCastBar(){
  const cb=document.getElementById('hero-cast-bar-wrap');
  if(cb)cb.style.visibility='hidden';
}
function hideBossCastBar(){
  const cb=document.getElementById('boss-cast-bar-wrap');
  if(cb)cb.style.visibility='hidden';
  clearBossCastBarFx();
  clearBossCastTargetBadges();
}
function bossCastingMonster(cast){
  if(!cast) return null;
  const list = state?.currentMonsters || [];
  if(cast.casterUid != null){
    const exact = list.find(m => m && m.hp > 0 && m._uid === cast.casterUid);
    if(exact) return exact;
  }
  return list.find(m => m && m.hp > 0 && m.isBoss && (!cast.bossName || m.bossName === cast.bossName || m.name === cast.bossName)) || null;
}
/* 切换角色或重置时调用,清理 combat 模块变量,避免下个角色继承上一个的状态 */
function resetCombatState(){
  casting=null;
  bossCasting=null;
  lastHeroAtk=0;lastMonAtk=0;lastRegen=0;dotTick=0;lastBossSkill=0;bossSkillIdx=0;burnTick=0;
  if(state){
    clearAllBuffs();
    state.heroStunUntil=0;state.heroSilenceUntil=0;state.heroDisarmUntil=0;
    state.worldSearch=null;
    state._compBarrier=0;state._compStunUntil=0;state._compSilenceUntil=0;state._compDisarmUntil=0;state._compSoulLinkUntil=0;state._compFrenzyUntil=0;state._compDecayUntil=0;state._compLastDotTick=0;
    state._brittleUntil=0;state._soulLinkUntil=0;state._decayUntil=0;
    state._allySummons=[];
    state.artifactSkillCd=0;                            // 神器招牌技能冷却
    state.skillCooldowns={};                             // 英雄技能冷却(全部刷新)
    state.talentState={cds:{},flags:{},shield:0};
  }
  if(typeof lastCompAtk==='number')lastCompAtk=0;
  if(typeof lastCompSkill==='number')lastCompSkill=0;
  if(typeof compSkillIdx==='number')compSkillIdx=0;
  if(typeof lastCompRegen==='number')lastCompRegen=0;
  if(state){state._compHp=null;state._compDownUntil=0;}   // 随从血量/阵亡态:下个角色重新满血
  if(typeof resetDmgStats==='function')resetDmgStats();
  if(typeof killStreak==='number')killStreak=0;
  if(typeof executeWindowFxSeen!=='undefined' && executeWindowFxSeen?.clear) executeWindowFxSeen.clear();
  if(typeof heroSurvivalCueBand!=='undefined'){heroSurvivalCueBand='';heroSurvivalCueAt=0;}
  if(typeof companionSurvivalCueBand!=='undefined'){companionSurvivalCueBand='';companionSurvivalCueAt=0;}
  compSkillCd={};
  hideHeroCastBar();
  hideBossCastBar();
}
function hasteFactor(){return 1+((state.hero&&state.hero.haste)||0)/100;}        // 极速倍率(>=1):提攻速/读条/CD
function castSpeedMul(){return (state.battleSpeed||1)*hasteFactor();}             // 读条速度&技能CD 提速 = 战斗倍速 × 极速
function castDmgBonus(sk){return 1+((sk&&sk.castTime)||0)*0.3;}                   // 法系补偿:带读条的技能按读条时长加伤(读条=投资,换更高爆发)
function getCastTime(sk){if(sk.type==='interrupt')return 0;if(sk.castTime!==undefined)return sk.castTime;return 0;}
const DEFENSIVE_SKILL_BUFFS = new Set(['shield','divine','bark','iceBarrier','earthShield','evasion','s_mitigate','s_barrier','s_avatar','w_ironwall','m_iceblock','sacredShield']);
function isDefensiveSkill(skillKey, sk){
  if(!sk || sk.type !== 'buff') return false;
  const buffKey = sk.buff || skillKey;
  if(DEFENSIVE_SKILL_BUFFS.has(buffKey)) return true;
  const fx = (typeof BUFF_FX !== 'undefined' && buffKey) ? BUFF_FX[buffKey] : null;
  if(fx && ((fx.dr || 0) > 0 || (fx.defMul || 1) > 1 || (fx.dmgReduction || 0) > 0)) return true;
  const text = `${sk.name || ''} ${sk.desc || ''}`;
  return /减伤|受伤|受到伤害|防御|护盾|盾墙|圣盾|壁垒|护体|树皮|闪避|守护|皮肤/.test(text);
}
function canWeaveSkillDuringCast(skillKey, sk){
  return sk && (sk.type === 'interrupt' || isDefensiveSkill(skillKey, sk));
}
function cancelHeroCast(){
  if(!casting) return;
  casting = null;
  hideHeroCastBar();
}
function getSkillCd(sk){let base;if(sk.cd)base=sk.cd;else if(sk.type==='buff')base=40;else if(sk.type==='heal')base=16;else{const mul=sk.mul||1;if(mul>=8)base=35;else if(mul>=6)base=24;else if(mul>=5)base=18;else if(mul>=4)base=13;else if(mul>=3)base=9;else base=7;}if(state.hero.cdReduction>0)base=Math.max(3,Math.floor(base*(1-state.hero.cdReduction/100)));return base;}
function startCast(skillKey,manual){
  const c=getCls();const sk=c.skills[skillKey];if(!sk)return;
  if(typeof isSkillAllowedForCurrentSpec==='function'&&!isSkillAllowedForCurrentSpec(skillKey)){if(manual){showSkillDeniedFx(skillKey, 'spec');log('该技能不属于当前专精','bad');}return;}
  const now=Date.now();
  if(state.heroSilenceUntil>now){if(manual){showSkillDeniedFx(skillKey, 'silence');log('你被沉默了,无法施法','bad');}return;}
  const castTime=getCastTime(sk);if(castTime<=0){castSkill(skillKey,manual);return;}
  if(state.skillCooldowns[skillKey]&&state.skillCooldowns[skillKey]>now){if(manual){const left=Math.ceil((state.skillCooldowns[skillKey]-now)/1000);showSkillDeniedFx(skillKey, 'cooldown', { label:'冷却 '+left+'秒' });log(sk.name+' 冷却中','bad');}return;}
  let cost=sk.mp;if(state.hero.costReduction>0)cost=Math.max(1,Math.floor(sk.mp*(1-state.hero.costReduction/100)));
  if(state.resource<cost){if(manual){showSkillDeniedFx(skillKey, 'resource', { label:c.resource+'不足' });log(c.resource+'不足','bad');}return;}
  casting={skillKey,startTime:now,duration:castTime*1000/castSpeedMul(),manual:!!manual};log('施放 '+sk.name+'...','info');   // 读条受 倍速×极速 影响
}
function skillEffects(wc,mon,taken,now,opts){
  const target = opts?.target === 'companion' ? 'companion' : 'hero';
  const targetEl = target === 'companion' ? $('comp-mini') : $('hero-emoji');
  const applyDebuff = target === 'companion' ? applyCompanionDebuff : applyHeroDebuff;
  const enemyName = mon?.bossName || mon?.name || '敌人';
  const statusText = combatSkillStatusText(wc, target);
  if(statusText && opts?.recordStatus !== false){
    recordCombatSkillStatus(mon?.isBoss ? 'boss' : 'enemy', wc.name || opts?.skillName || '敌方技能', statusText, {
      target:target === 'companion' ? '随从' : (wc.shieldPct || wc.summonCount ? '自身' : '主角'),
      force:true,
      icon:wc.icon || '',
      school:skillVisualSchool(null, wc, mon?.isBoss ? 'boss' : 'enemy'),
      threat:mon?.isBoss ? (wc.threat || 'high') : (wc.threat || '')
    });
  }
  if(wc.dot){applyDebuff('burn',6000,{dps:Math.max(1,Math.floor(taken*0.12))});log('☠️ '+enemyName+(wc.icon||'')+(target==='companion'?'让随从中毒了!':'让你中毒了!'),'bad');}
  if(wc.slow){applyDebuff('chill',5000);log('❄️ '+enemyName+(wc.icon||'')+(target==='companion'?'减速了随从!':'减速了你!'),'bad');}
  if(wc.stun){
    const dur=wc.stun===true?2000:wc.stun;
    if(target==='companion') state._compStunUntil=now+dur;
    else { state.heroStunUntil=now+dur; cancelHeroCast(); }
    showFloat(targetEl,'💫眩晕','#fde047');log('💫 '+enemyName+(wc.icon||'')+(target==='companion'?'击晕了随从!':'击晕了你!'),'bad');
  }
  if(wc.silence){const dur=wc.silence===true?4000:wc.silence;if(target==='companion')state._compSilenceUntil=now+dur;else{state.heroSilenceUntil=now+dur;cancelHeroCast();}applyDebuff('silence',dur);log('🔇 '+enemyName+(wc.icon||'')+(target==='companion'?'沉默了随从!':'沉默了你!'),'bad');}
  if(wc.disarm){const dur=wc.disarm===true?3000:wc.disarm;if(target==='companion')state._compDisarmUntil=now+dur;else state.heroDisarmUntil=now+dur;applyDebuff('disarm',dur);log('⚔️❌ '+enemyName+(wc.icon||'')+(target==='companion'?'缴械了随从!':'缴械了你!'),'bad');}
  if(wc.fear){const dur=wc.fear===true?2500:wc.fear;if(target==='companion')state._compStunUntil=now+dur;else{state.heroStunUntil=now+dur;cancelHeroCast();}applyDebuff('fear',dur);showFloat(targetEl,'👻恐惧','#a78bfa');log('👻 '+enemyName+(wc.icon||'')+(target==='companion'?'恐惧了随从!':'恐惧了你!'),'bad');}
  if(wc.freeze){const dur=wc.freeze===true?2500:wc.freeze;if(target==='companion')state._compStunUntil=now+dur;else{state.heroStunUntil=now+dur;cancelHeroCast();}applyDebuff('freeze',dur);log('🧊 '+enemyName+(wc.icon||'')+(target==='companion'?'冻结了随从!':'冻结了你!'),'bad');}
  if(wc.cripple){applyDebuff('cripple',5000);log('🦿 '+enemyName+(wc.icon||'')+(target==='companion'?'残废了随从!':'残废了你!'),'bad');}
  if(wc.decay){applyDebuff('decay',8000);log('👴 '+enemyName+(wc.icon||'')+(target==='companion'?'让随从衰老了!':'让你衰老了!'),'bad');}
  if(wc.wither){
    if(target==='companion'){
      const st = computeCompanionStats();
      const wdmg=Math.max(1,Math.floor((state._compHp || st?.hpMax || 1)*0.15));
      applyCompanionDamage(wdmg,mon,{label:t=>'🥀-'+t,color:'#9ca3af',now});
    }else{
      const wdmg=Math.max(1,Math.floor(state.hp*0.15));
      applyHeroDamage(wdmg,mon,{label:t=>'🥀-'+t,color:'#9ca3af',now});processTalentLowHp(mon,now);
    }
    log('🥀 '+enemyName+(wc.icon||'')+(target==='companion'?'枯萎了随从的生命!':'枯萎了你的生命!'),'bad');
  }
  if(wc.manaDrain && target==='hero'){state.resource=Math.max(0,state.resource-(wc.manaDrain===true?50:wc.manaDrain));log('💧 '+enemyName+(wc.icon||'')+'吸取了你的能量!','bad');}
  if(wc.bomb){
    const bdmg=Math.floor((target==='companion'?(computeCompanionStats()?.hpMax||state.hero.hpMax):state.hero.hpMax)*0.3);
    setTimeout(()=>{
      if(target==='companion'){
        if(companionTargetable()) applyCompanionDamage(bdmg,mon,{label:t=>'💣-'+t,color:'#ef4444',now:Date.now()});
      }else if(state.hp>0){
        applyHeroDamage(bdmg,mon,{label:t=>'💣-'+t,color:'#ef4444',now:Date.now()});processTalentLowHp(mon,Date.now());
      }
      log('💣 '+enemyName+'的自爆印记爆炸了!','bad');
    },5000);
    log('💣 '+enemyName+(wc.icon||'')+(target==='companion'?'给随从施加了自爆印记(5秒后爆炸)!':'给你施加了自爆印记(5秒后爆炸)!'),'bad');
  }
  if(wc.plague){applyDebuff('burn',6000,{dps:Math.max(1,Math.floor(taken*0.15))});log('🦠 '+enemyName+(wc.icon||'')+(target==='companion'?'散播了暗影瘟疫给随从!':'散播了暗影瘟疫!'),'bad');}
  if(wc.bleed){applyDebuff('burn',8000,{dps:Math.max(1,Math.floor(taken*0.1))});log('🩸 '+enemyName+(wc.icon||'')+(target==='companion'?'让随从流血了!':'让你流血了!'),'bad');}
  if(wc.brittle){applyDebuff('brittle',6000);log('💥 '+enemyName+(wc.icon||'')+(target==='companion'?'让随从变得易爆(下次受伤翻倍)!':'让你变得易爆(下次受伤翻倍)!'),'bad');}
  if(wc.soulDrain){
    mon._trickLeech=now+8000;
    mon._trickLeechPct=Math.max(mon._trickLeechPct||0, 30);
    setMonsterTrickAura(mon,'leech',wc,mon._trickLeech,{name:wc.name||'灵魂虹吸',desc:wc.desc||'短时间内获得吸血'});
    log('🧛 '+enemyName+(wc.icon||'')+(target==='companion'?'开始吸取随从的精力!':'开始吸取你的精力!'),'bad');
  }
  if(wc.soulLink){if(target==='companion')state._compSoulLinkUntil=now+8000;else state._soulLinkUntil=now+8000;applyDebuff('soulLink',8000);log('🔗 '+enemyName+(wc.icon||'')+(target==='companion'?'链接了随从的灵魂!':'链接了你的灵魂!'),'bad');}
  if(wc.revenge){applyDebuff('vulnerable',6000);log('🎯 '+enemyName+(wc.icon||'')+(target==='companion'?'标记了随从!':'标记了你!'),'bad');}
  if(wc.frenzy){
    if(target==='companion') state._compFrenzyUntil=now+8000;
    else { state.hero.atk=Math.floor(state.hero.atk*1.3);state.hero.def=Math.floor(state.hero.def*0.5);setTimeout(()=>recomputeStats(),8100); }
    log('🤯 '+enemyName+(wc.icon||'')+(target==='companion'?'让随从陷入了狂乱!':'让你陷入了狂乱!'),'bad');
  }
  if(wc.decay2){if(target==='companion')state._compDecayUntil=now+8000;else state._decayUntil=now+8000;applyDebuff('decay2',8000);log('🌑 '+enemyName+(wc.icon||'')+(target==='companion'?'凋零了随从的回复能力!':'凋零了你的回复能力!'),'bad');}
  if(wc.mirror){log('🪞 '+enemyName+(wc.icon||'')+(target==='companion'?'制造了随从的镜像!':'制造了你的镜像!'),'bad');}
  if(wc.weaken){applyDebuff('weaken',5000);log('💔 '+enemyName+(wc.icon||'')+(target==='companion'?'削弱了随从!':'削弱了你!'),'bad');}
  if(wc.sunder){applyDebuff('vulnerable',5000);log('🩸 '+enemyName+(wc.icon||'')+(target==='companion'?'打出了随从的易伤!':'打出了易伤!'),'bad');}
  if(wc.spdBuff){mon.spdBuffUntil=now+8000;setMonsterTrickAura(mon,'spd',wc,mon.spdBuffUntil,{desc:wc.desc||'攻速提升'});log('⚡ '+enemyName+'攻速提升了!','bad');}
  if(wc.vulnerable){applyDebuff('vulnerable',6000);log('🩸 '+enemyName+(wc.icon||'')+(target==='companion'?'压出了随从的破绽!':'让你变得易伤!'),'bad');}
  if(wc.shieldPct && mon && target==='hero'){
    const shield = Math.max(1, Math.floor(mon.hpMax * wc.shieldPct));
    mon._arcaneShield = (mon._arcaneShield || 0) + shield;
    syncMonsterShieldAura(mon);
    showMonsterFloat(mon, '🛡️+' + shield, '#93c5fd', { variant:'shield', scale:1.04 });
  }
  if(wc.summonCount && mon && target==='hero'){
    const summoned = summonMonsterAlly(mon, wc, now);
    if(summoned > 0) log(`👥 ${enemyName} 的 ${wc.name || '技能'} 召来了 ${summoned} 个援军!`,'bad');
  }
  if(opts?.allowFallback!==false && !wc.dot&&!wc.slow&&!wc.stun&&!wc.weaken&&!wc.sunder&&!wc.silence&&!wc.disarm&&!wc.fear&&!wc.freeze&&!wc.cripple&&!wc.decay&&!wc.wither&&!wc.manaDrain&&!wc.bomb&&!wc.plague&&!wc.bleed&&!wc.brittle&&!wc.soulDrain&&!wc.soulLink&&!wc.revenge&&!wc.frenzy&&!wc.decay2&&!wc.mirror&&!wc.vulnerable&&!wc.shieldPct&&!wc.summonCount)applyDebuff('vulnerable',5000);
  if(target==='companion') markDirty('companion');
}
function tickCast(now){
  // 英雄施法
  if(casting){
    const elapsed=now-casting.startTime;const pct=Math.min(100,elapsed/casting.duration*100);
    const remainMs=Math.max(0,casting.duration-elapsed);
    const c=getCls();const sk=c?.skills[casting.skillKey||''];
    $('hero-cast-bar-wrap').style.visibility='visible';
    $('hero-cast-name').textContent=(sk?.icon||'')+' '+(sk?.name||'施法中');
    $('hero-cast-time').textContent=remainMs>0?(remainMs/1000).toFixed(1)+'s':'';
    $('hero-b-cast').style.width=pct+'%';
    if(elapsed>=casting.duration){
      hideHeroCastBar();
      const wasCasting=casting;casting=null;
      castSkill(wasCasting.skillKey,wasCasting.manual);
    }
  }
  // Boss施法
  if(bossCasting){
    if(!$('mon-emoji') && typeof renderMonList === 'function') renderMonList();
    const elapsed=now-bossCasting.startTime;const pct=Math.min(100,elapsed/bossCasting.duration*100);
    const remainMs=Math.max(0,bossCasting.duration-elapsed);
    const threatMeta = bossCastThreatMeta(bossCasting);
    const interruptText = bossInterruptTag(bossCasting);
    // 施法条直接标注"对谁释放"(替代战斗日志,避免日志刷太快看不到):🎯单体/🌀群体/✨自身
    const _isDmgCast = (typeof bossCasting.mul==='number' && bossCasting.mul>0) && bossCasting.type!=='heal' && bossCasting.type!=='buff' && !bossCasting.summonCount;
    const _td = bossCasting._targetDesc || (_isDmgCast ? (bossCasting.aoe?'全体':'你') : '自身');
    const tgtTag = (bossCasting.aoe?'🌀':(_isDmgCast?'🎯':'✨'))+'对'+_td;
    $('boss-cast-bar-wrap').style.visibility='visible';
    $('boss-cast-name').textContent='💀 '+(bossCasting.bossName||'BOSS')+' - '+(bossCasting.icon||'')+' '+(bossCasting.name||'施法')+'【'+tgtTag+' / '+threatMeta.label+' / '+interruptText+(bossCasting._empowered&&bossCasting.interruptPolicy!=='none'?' / ⚡可破绽':'')+'】';
    $('boss-cast-name').style.color = threatMeta.text;
    $('boss-cast-time').textContent=remainMs>0?(remainMs/1000).toFixed(1)+'s':'';
    const bossCastFill = $('boss-b-cast');
    const bossCastFillStyle = bossCastBarStyle(bossCasting, threatMeta);
    bossCastFill.style.background = bossCastFillStyle;
    bossCastFill.style.setProperty('--boss-cast-fill', bossCastFillStyle);
    bossCastFill.style.width=pct+'%';
    updateBossCastBarFx(bossCasting, pct, remainMs);
    updateBossCastTargetBadges(bossCasting, bossCastingMonster(bossCasting), { now });
    if(_isDmgCast){
      const castMon = bossCastingMonster(bossCasting);
      if(castMon) showBossCastRhythmFx(bossCasting, castMon, { now, remainMs, pct });
    }
    if(_isDmgCast && !bossCasting._finalTelegraphShown){
      const urgent = bossCasting._empowered || bossCasting.threat === 'high' || bossCasting.threat === 'extreme';
      if(pct >= (urgent ? 56 : 76) || remainMs <= (urgent ? 1100 : 760)){
        const castMon = bossCastingMonster(bossCasting);
        if(castMon) showBossCastFinalTelegraph(bossCasting, castMon, { now, remainMs, pct, urgent });
        bossCasting._finalTelegraphShown = true;
      }
    }
    if(elapsed>=bossCasting.duration){
      hideBossCastBar();
      const bc=bossCasting;bossCasting=null;const mon=bossCastingMonster(bc);if(!mon||mon.hp<=0)return;
      const critRate = monsterCritRate(mon, now);
      const bossCastEl = monsterFloatAnchor(mon);
      if(bossCastEl) showSkillCastFx(bossCastEl, bc, { actor:'boss', pulse:'bosscast', duration:460 });
      if(bc.type==='heal'){const h=bossSkillHealAmount(mon, bc.heal||0.2);mon.hp=Math.min(mon.hpMax,mon.hp+h);showMonsterFloat(mon,'💚+'+h,'#6ee7b7');if(bossCastEl)showSkillSelfFx(bossCastEl,bc,{actor:'boss',school:'heal',pulse:'heal',duration:520});bossCastResultCue(bc,'support',(bc.icon||'')+(bc.name||'治疗')+' · 自身恢复 '+fmt(h),{intensity:.78});}
      else if(bc.type==='buff'||bc.type==='support'||bc.type==='summon'||(bc.summonCount && !bc.mul)){
        log(`💀 ${mon.bossName || mon.name} 释放了 ${bc.name}!`,'bad');
        showMonsterFloat(mon, (bc.icon || '✨') + bc.name + '!', '#fda4af');
        applyMonsterSupportSkill(mon, bc, now, { announce:false });
        if(bossCastEl){const bossSupportSchool=skillSupportVisualSchool(null,bc,'boss');showSkillSelfFx(bossCastEl,bc,{actor:'boss',school:bossSupportSchool,pulse:bossSupportSchool==='shield'?'shield':'bosscast',duration:520});}
        bossCastResultCue(bc,'support',(bc.icon||'')+(bc.name||'强化')+' · 首领获得增益',{intensity:.82});
      } else{
        const mul=bc.mul||2;
        // DoT 类技能:不一次出伤,把这一发摊成持续灼烧(给治疗/吸血留反应空间);不暴击、读条可打断
        if(bc.dotSkill){
          const secs=bc.dotSecs||6;
          const refHit=calcDmg(Math.floor(monsterAttackValue(mon,now)*mul),heroDefAgainst(mon),0,0,false,state.hero.lvl,mon.lvl,{tightVar:true}).dmg;
          const dps=Math.max(1,Math.floor(refHit/secs*1.3));   // 摊成 secs 秒、总量略高于单次burst(可被治疗化解)
          applyHeroDebuff('burn',secs*1000,{dps});
          log(`💀 ${mon.bossName || mon.name} 释放了 ${bc.name}!持续 ${secs} 秒灼烧(每秒约 ${dps})`,'bad');
          showMonsterFloat(mon,(bc.icon||'☠️')+bc.name+'!','#a3e635');
          if(bossCastEl) showSkillImpactFx(bossCastEl, $('hero-emoji'), bc, { actor:'boss', amount:dps*secs, targetMax:state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, impactTag:'持续', scale:1.08, pulse:'danger' });
          if(companionTargetable()){const _cst=computeCompanionStats();applyCompanionDebuff('burn',secs*1000,{dps:Math.max(1,Math.floor(dps*0.5))});if(bossCastEl)showSkillImpactFx(bossCastEl,$('comp-mini'),bc,{actor:'boss',amount:Math.floor(dps*secs*0.5),targetMax:_cst?.hpMax||state.hero.hpMax,threat:bc.threat,empowered:bc._empowered,impactTag:'持续',scale:0.86,pulse:'danger'});}
          trackBossCastOutcome(bc, mon, { target:'持续伤害', damage:dps*secs, kind:'dot' });
          bossCastResultCue(bc,'dot',(bc.icon||'')+(bc.name||'持续伤害')+' · 总量约 -'+fmt(dps*secs),{intensity:bc._empowered?1.12:.96});
          if(state.hp<=0)onHeroDeath();
          return;
        }
        log(`💀 ${mon.bossName || mon.name} 释放了 ${bc.name}!`,'bad');
        showMonsterFloat(mon, (bc.icon || '✨') + bc.name + '!', '#fda4af');
        const _flat=bc.alwaysCrit?1.4:1;   // 原 alwaysCrit 改为固定 ×1.4(去掉暴击随机尖峰,保留"大招更痛")
        const rawAtk=Math.floor(monsterAttackValue(mon, now)*mul*_flat);
        if(bc.aoe){
          // AOE: 同时命中英雄和随从
          let taken=calcDmg(rawAtk,heroDefAgainst(mon),0,0,false,state.hero.lvl,mon.lvl,{tightVar:true}).dmg;
          taken=resolveMonsterDamageTaken(mon,taken,{aoe:true});
          taken=applyHeroDamage(taken,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ff4444',now,skillName:bc.name});
          if(bossCastEl) showSkillImpactFx(bossCastEl, $('hero-emoji'), bc, { actor:'boss', amount:taken, targetMax:state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, scale:1.08, pulse:'danger' });
          processTalentLowHp(mon,now);
          if(typeof passiveOnTakeDamage==='function')passiveOnTakeDamage(mon,taken);
          if(bc.lifeSteal)mon.hp=Math.min(mon.hpMax,mon.hp+Math.floor(taken*bc.lifeSteal));
          skillEffects(bc,mon,taken,now);
          if(bc._empowered&&state.hp>0){applyHeroDebuff('weaken',4000);log('⚠️ 没能打断蓄力大招,陷入虚弱!下次记得打断','bad');}
          let castTotalDamage = taken;
          let castTargets = ['英雄'];
          if(companionTargetable()){
            const cst=computeCompanionStats();
            const cd=calcDmg(rawAtk,cst?cst.def:mon.def,0,0,false,state.hero.lvl,mon.lvl,{tightVar:true});
            const ct=applyCompanionDamage(cd.dmg,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ff9aa0',now});
            if(bossCastEl) showSkillImpactFx(bossCastEl, $('comp-mini'), bc, { actor:'boss', amount:ct, targetMax:cst?.hpMax || state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, scale:0.9, pulse:'danger' });
            skillEffects(bc,mon,ct,now,{target:'companion'});
            castTotalDamage += ct;
            castTargets.push('随从');
          }
          for(const unit of livingAllySummons(now)){
            const sd=calcDmg(rawAtk,unit.def || 0,0,0,false,state.hero.lvl,mon.lvl,{tightVar:true});
            applyAllySummonDamage(unit,sd.dmg,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ffb4c1',now});
            if(bossCastEl && typeof allySummonAnchor === 'function') showSkillImpactFx(bossCastEl, allySummonAnchor(unit), bc, { actor:'boss', amount:sd.dmg, targetMax:unit.hpMax || state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, trail:false, scale:0.74, pulse:'danger', tag:false });
            castTotalDamage += sd.dmg;
            if(!castTargets.includes('召唤物')) castTargets.push('召唤物');
          }
          trackBossCastOutcome(bc, mon, { target:castTargets.join('+'), damage:castTotalDamage, kind:'aoe' });
          bossCastResultCue(bc,bossCastResultKind(bc,castTotalDamage),(bc.icon||'')+(bc.name||'群体技能')+' · '+castTargets.join('+')+' -'+fmt(castTotalDamage),{intensity:bc._empowered?1.18:1});
          if(state.hp<=0)onHeroDeath();
        }else{
          // 复用开始施法时预选的目标(施法条已据此显示"对谁");若该目标已失效则重新选
          let target = bc._target;
          if(!target || (target.kind==='companion' && !companionTargetable()) || (target.kind==='summon' && !(target.unit && target.unit.hp>0))) target = pickMonsterAttackTarget(now);
          if(target.kind==='companion'){
            const cst=computeCompanionStats();
            const d2=calcDmg(rawAtk,cst?cst.def:mon.def,0,0,false,state.hero.lvl,mon.lvl,{tightVar:true});
            const ct=applyCompanionDamage(d2.dmg,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ff9aa0',now});
            if(bossCastEl) showSkillImpactFx(bossCastEl, $('comp-mini'), bc, { actor:'boss', amount:ct, targetMax:cst?.hpMax || state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, scale:0.96, pulse:'danger' });
            if(bc.lifeSteal)mon.hp=Math.min(mon.hpMax,mon.hp+Math.floor(d2.dmg*bc.lifeSteal));
            log('🛡️ 随从替你承受了 '+bc.icon+'!','info');
            skillEffects(bc,mon,ct,now,{target:'companion'});
            trackBossCastOutcome(bc, mon, { target:'随从', damage:ct, kind:'single' });
            bossCastResultCue(bc,bossCastResultKind(bc,ct),(bc.icon||'')+(bc.name||'单体技能')+' · 随从 -'+fmt(ct),{intensity:bc._empowered?1.12:.9});
          }else if(target.kind==='summon'&&target.unit){
            const unit = target.unit;
            const d3=calcDmg(rawAtk,unit.def || 0,0,0,false,state.hero.lvl,mon.lvl,{tightVar:true});
            applyAllySummonDamage(unit,d3.dmg,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ffb4c1',now});
            if(bossCastEl && typeof allySummonAnchor === 'function') showSkillImpactFx(bossCastEl, allySummonAnchor(unit), bc, { actor:'boss', amount:d3.dmg, targetMax:unit.hpMax || state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, scale:0.82, pulse:'danger' });
            if(bc.lifeSteal)mon.hp=Math.min(mon.hpMax,mon.hp+Math.floor(d3.dmg*bc.lifeSteal));
            log(`🛡️ ${unit.baseName || unit.name} 挡下了 ${bc.icon || '✨'}!`,'info');
            trackBossCastOutcome(bc, mon, { target:unit.baseName || unit.name || '召唤物', damage:d3.dmg, kind:'single' });
            bossCastResultCue(bc,'covered',(bc.icon||'')+(bc.name||'单体技能')+' · '+(unit.baseName || unit.name || '召唤物')+'挡下 -'+fmt(d3.dmg),{intensity:.82});
          }else{
            let taken=calcDmg(rawAtk,heroDefAgainst(mon),0,0,false,state.hero.lvl,mon.lvl,{tightVar:true}).dmg;
            taken=resolveMonsterDamageTaken(mon,taken);
            taken=applyHeroDamage(taken,mon,{label:t=>'💀'+bc.icon+'-'+t,color:'#ff4444',now,skillName:bc.name});
            if(bossCastEl) showSkillImpactFx(bossCastEl, $('hero-emoji'), bc, { actor:'boss', amount:taken, targetMax:state.hero.hpMax, threat:bc.threat, empowered:bc._empowered, scale:1.08, pulse:'danger' });
            processTalentLowHp(mon,now);
            if(typeof passiveOnTakeDamage==='function')passiveOnTakeDamage(mon,taken);
            if(bc.lifeSteal)mon.hp=Math.min(mon.hpMax,mon.hp+Math.floor(taken*bc.lifeSteal));
            skillEffects(bc,mon,taken,now);
            if(bc._empowered&&state.hp>0){applyHeroDebuff('weaken',4000);log('⚠️ 没能打断蓄力大招,陷入虚弱!下次记得打断','bad');}
            trackBossCastOutcome(bc, mon, { target:'英雄', damage:taken, kind:'single' });
            bossCastResultCue(bc,bossCastResultKind(bc,taken),(bc.icon||'')+(bc.name||'单体技能')+' · 英雄 -'+fmt(taken),{intensity:bc._empowered?1.18:1});
          }
          if(state.hp<=0)onHeroDeath();}}}}
}
function castSkill(skillKey,manual){
  const c=getCls();const sk=c.skills[skillKey];if(!sk)return;
  if(typeof isSkillAllowedForCurrentSpec==='function'&&!isSkillAllowedForCurrentSpec(skillKey)){if(manual){showSkillDeniedFx(skillKey, 'spec');log('该技能不属于当前专精','bad');}return;}
  const ai=skillAiMeta(skillKey, sk);
  const summonSkill = sk.type==='summon' || sk.summonCount;
  if(!state.unlockedSkills[skillKey]){if(manual){showSkillDeniedFx(skillKey, 'locked');log('技能未解锁','bad');}return;}
  const now=Date.now();
  if(sk.type==='interrupt'){
    if(state.skillCooldowns[skillKey]&&state.skillCooldowns[skillKey]>now){if(manual){const left=Math.ceil((state.skillCooldowns[skillKey]-now)/1000);showSkillDeniedFx(skillKey, 'cooldown', { label:'冷却 '+left+'秒' });log(sk.name+' 冷却中('+left+'秒)','bad');}return;}
    let cost=sk.mp||0;if(state.hero.costReduction>0)cost=Math.max(1,Math.floor(cost*(1-state.hero.costReduction/100)));
    if(state.resource<cost){if(manual){showSkillDeniedFx(skillKey, 'resource', { label:c.resource+'不足' });log(c.resource+'不足','bad');}return;}
    const ok=doInterrupt(skillKey);
    if(!ok)return;
    if(cost>0)state.resource-=cost;
    const cdSec=sk.cd||10;state.skillCooldowns[skillKey]=now+cdSec*1000/castSpeedMul();
    showSkillButtonCastFx(skillKey, sk, { school:skillSupportVisualSchool(skillKey, sk, 'hero') });
    if (!manual) state._lastAutoSkillCast = { name:sk.name, at:now };
    markDirty('skills','hero');
    return;
  }
  if(state.skillCooldowns[skillKey]&&state.skillCooldowns[skillKey]>now){if(manual){const left=Math.ceil((state.skillCooldowns[skillKey]-now)/1000);showSkillDeniedFx(skillKey, 'cooldown', { label:'冷却 '+left+'秒' });log(sk.name+' 冷却中('+left+'秒)','bad');}return;}
  if(summonSkill && !canSummonAllies(sk, 'hero', now)){if(manual){showSkillDeniedFx(skillKey, 'summon');log('召唤物已在场上限','bad');}return;}
  const pendingSpecProc = peekSpecProcForSkill(skillKey, sk, now);
  let cost=sk.mp;if(state.hero.costReduction>0)cost=Math.max(1,Math.floor(sk.mp*(1-state.hero.costReduction/100)));
  if(pendingSpecProc && pendingSpecProc.costPct !== undefined) cost = Math.max(0, Math.floor(cost * pendingSpecProc.costPct));
  if(sk.consumeRage){cost=Math.min(state.resource,10);}   // 斩杀:至少需10怒,但会消耗全部
  if(state.resource<cost){if(manual){showSkillDeniedFx(skillKey, 'resource', { label:c.resource+'不足' });log(c.resource+'不足','bad');}return;}
  if(!sk.consumeRage)state.resource-=cost;   // 斩杀在伤害计算时消耗全部怒气
  const cdSec=getSkillCd(sk);state.skillCooldowns[skillKey]=now+cdSec*1000/castSpeedMul();   // CD 受 倍速×极速 影响
  if (!manual) state._lastAutoSkillCast = { name:sk.name, at:now };
  const talentForceCrit = consumeNextSkillCrit(sk);
  const specProc = consumeSpecProcForSkill(skillKey, sk, now);
  const heroCastEl = $('hero-emoji');
  const heroFxSchool = sk.type === 'dmg' ? skillVisualSchool(skillKey, sk, 'hero') : skillSupportVisualSchool(skillKey, sk, 'hero');
  showSkillButtonCastFx(skillKey, sk, { school:heroFxSchool });
  if(heroCastEl) showSkillCastFx(heroCastEl, sk, { skillKey, actor:'hero', small:sk.type!=='dmg', school:heroFxSchool });
  if(sk.type==='dmg'){const mon=state.currentMonsters[0];if(!mon)return;
    // 斩杀:消耗所有怒气,每点怒气+1%伤害
    let rageBonus=1;
    if(sk.consumeRage&&c.resKey==='rage'&&state.resource>0){rageBonus=1+state.resource/100;log('💀 消耗 '+state.resource+' 怒气,伤害 +'+(state.resource)+'%','good');state.resource=0;}
    const isAOE=((sk.aoe || sk.mul>=4)&&getAliveMonsters().length>1);
    let dmgDone=0;
    const cb=castDmgBonus(sk)*masteryDmgMult()*rageBonus*(1+(specProc?.damagePct || 0));   // 读条技能补偿 + 精通 + 怒气 + 临场强化
    const baseForceCrit = sk.alwaysCrit || talentForceCrit || !!specProc?.forceCrit;
    if(isAOE){
      let fxCount = 0;
      for(const target of state.currentMonsters){
        if(target.hp<=0) continue;
        const rt=calcSkillRuntimeBonus(skillKey, sk, target, now);
        const forceCrit = baseForceCrit || rt.forceCrit;
        const artifactDamageFx = activeArtifactDamageFx(target, skillKey);
        if(artifactDamageFx.length) artifactProcVisual(artifactDamageFx[0], target, { now, target:'monster', tag:'skill:' + skillKey });
        const d=calcDmg(state.hero.atk*sk.mul*cb*talentDamageMult(target,skillKey)*rt.mult,heroTargetDef(target),state.hero.crit,state.hero.critd,forceCrit,target.lvl,state.hero.lvl);
        let dd=d.dmg;
        {const dr=monsterDamageReduction(target, now);if(dr)dd=Math.max(1,Math.floor(dd*(1-dr)));}
        dd=absorbMonsterBarrier(target,dd,sk.icon||'✨').remaining;   // 技能也被敌方护盾吸收(不再穿盾)
        target.hp-=dd;dmgDone+=dd;trackDmg('hero',dd,d.crit,sk.name,{school:heroFxSchool});trackVulnerabilityWindowHit(target,dd,sk.name,{crit:d.crit||forceCrit,aoe:true});showMonsterFloat(target,(sk.icon||'✨')+'-'+dd,d.crit?'#fbbf24':'#a335ee',{variant:d.crit?'crit':'hit',scale:d.crit?1.14:1,important:true});
        if(heroCastEl){
          const targetEl = monsterFloatAnchor(target);
          const strong = fxCount < 4;
          showSkillImpactFx(heroCastEl, targetEl, sk, { skillKey, actor:'hero', amount:dd, targetMax:target.hpMax, crit:d.crit || forceCrit, scale:strong ? (d.crit ? 1.08 : 0.96) : 0.72, trail:strong, pulse:d.crit ? 'crit' : 'hit', tag:strong });
          fxCount++;
        }
        companionCoordinateTrigger(target, dd, { now, crit:d.crit, skill:true, state:!!(sk.stateKey || sk.debuff), control:!!(sk.slow || sk.stun || sk.interruptCast || sk.debuff === 'sunder') });
        if(d.crit||forceCrit)processTalentOnCrit(target,dd,{skillKey});
        if(sk.lifeSteal){const heal=Math.floor(dd*sk.lifeSteal);healHeroAmount(heal,'🩸','#6ee7b7');}
        if(sk.slow){target.slowUntil=Date.now()+4000;showStatusSigilFx(monsterFloatAnchor(target),'slow',{target:target._uid || target.name || 'monster',kind:'freeze',icon:'❄️',label:'减速',important:!!target.isBoss});}
        if(sk.debuff==='sunder'){target.sunderUntil=Date.now()+15000;showStatusSigilFx(monsterFloatAnchor(target),'sunder',{target:target._uid || target.name || 'monster',kind:'vulnerable',icon:'🩸',label:'易伤',important:!!target.isBoss});}
        const applyState=(!skillFxMeta(skillKey, sk).applyTargetState && ai.applyTargetState && !['dot','slow','sunder'].includes(ai.applyTargetState)) ? ai.applyTargetState : null;
        if(applyState) applyMonsterState(target, applyState, ai.stateDurationMs || 10000);
        applyHeroSkillControlInterrupt(sk, target, now);
        applySkillHitEffects(skillKey, sk, target, dd, { now, isAOE:true });
        applySpecProcHitEffects(specProc, target, dd, sk, skillKey, now, { isAOE:true });
      }
      log(sk.name+'! AOE '+dmgDone+' 总伤害','good');
    }
    else if(mon.dodgeChance&&Math.random()<mon.dodgeChance){showMonsterFloat(mon,'闪避','#9ca3af',{variant:'avoid'});showDefenseOutcomeFx(monsterFloatAnchor(mon),'dodge',{target:mon._uid || mon.name,sourceEl:heroCastEl,label:'闪避'});log(sk.name+' 被 '+mon.name+' 闪避!','bad');}
    else{
      const rt=calcSkillRuntimeBonus(skillKey, sk, mon, now);
      const forceCrit = baseForceCrit || rt.forceCrit;
      const artifactDamageFx = activeArtifactDamageFx(mon, skillKey);
      if(artifactDamageFx.length) artifactProcVisual(artifactDamageFx[0], mon, { now, target:'monster', tag:'skill:' + skillKey });
      const d=calcDmg(state.hero.atk*sk.mul*cb*talentDamageMult(mon,skillKey)*rt.mult,heroTargetDef(mon),state.hero.crit,state.hero.critd,forceCrit,mon.lvl,state.hero.lvl);
      let dd=d.dmg;
      {const dr=monsterDamageReduction(mon, now);if(dr)dd=Math.max(1,Math.floor(dd*(1-dr)));}
      dd=absorbMonsterBarrier(mon,dd,sk.icon||'✨').remaining;   // 技能也被敌方护盾吸收(不再穿盾)
      mon.hp-=dd;dmgDone=dd;trackDmg('hero',dd,d.crit,sk.name,{school:heroFxSchool});trackVulnerabilityWindowHit(mon,dd,sk.name,{crit:d.crit||forceCrit,aoe:false});
      companionCoordinateTrigger(mon, dd, { now, crit:d.crit || forceCrit, skill:true, state:!!(sk.stateKey || sk.debuff), control:!!(sk.slow || sk.stun || sk.interruptCast || sk.debuff === 'sunder') });
      showMonsterFloat(mon,(sk.icon||'✨')+'-'+dd,(d.crit||forceCrit)?'#fbbf24':'#a335ee',{variant:(d.crit||forceCrit)?'crit':'hit',scale:(d.crit||forceCrit)?1.16:1,important:true});
      if(heroCastEl) showSkillImpactFx(heroCastEl, monsterFloatAnchor(mon), sk, { skillKey, actor:'hero', amount:dd, targetMax:mon.hpMax, crit:d.crit || forceCrit, scale:(d.crit||forceCrit)?1.14:1, pulse:(d.crit||forceCrit)?'crit':'hit' });
      log(sk.name+'! '+dd+' 伤害'+(forceCrit?' (必暴)':''),'good');
      if(d.crit||forceCrit)processTalentOnCrit(mon,dd,{skillKey});
      if(sk.lifeSteal){const heal=Math.floor(dmgDone*sk.lifeSteal);healHeroAmount(heal,'🩸','#6ee7b7');}
      if(sk.slow){mon.slowUntil=Date.now()+4000;showStatusSigilFx(monsterFloatAnchor(mon),'slow',{target:mon._uid || mon.name || 'monster',kind:'freeze',icon:'❄️',label:'减速',important:!!mon.isBoss});}
      if(sk.debuff==='sunder'){mon.sunderUntil=Date.now()+15000;showStatusSigilFx(monsterFloatAnchor(mon),'sunder',{target:mon._uid || mon.name || 'monster',kind:'vulnerable',icon:'🩸',label:'易伤',important:!!mon.isBoss});}   // 破甲:15秒防御-30%
      const applyState=(!skillFxMeta(skillKey, sk).applyTargetState && ai.applyTargetState && !['dot','slow','sunder'].includes(ai.applyTargetState)) ? ai.applyTargetState : null;
      if(applyState) applyMonsterState(mon, applyState, ai.stateDurationMs || 10000);
      applyHeroSkillControlInterrupt(sk, mon, now);
      applySkillHitEffects(skillKey, sk, mon, dmgDone, { now, isAOE:false });
      applySpecProcHitEffects(specProc, mon, dmgDone, sk, skillKey, now, { isAOE:false });
    }
    // 技能伤害也吸血(英雄吸血属性,每点=0.5%实际伤害);与技能自带 lifeSteal 叠加
    if(state.hero.leech>0 && dmgDone>0){
      const leechHeal=Math.floor(dmgDone*state.hero.leech*0.5/100);
      if(leechHeal>0){state.hp=Math.min(state.hero.hpMax,state.hp+leechHeal);showFloat($('hero-emoji'),'🩸+'+leechHeal,'#6ee7b7',{variant:'heal',scale:1.04});if(typeof pulseCombatEl==='function')pulseCombatEl($('hero-emoji'),'heal',220);}
    }
    processTalentAfterSkill(skillKey, sk, mon, dmgDone, { cost });
  }else if(sk.type==='heal'){
    const healMult=(1+(state.hero.healBonus||0)/100)*calcSpecIdentityHealMult(skillKey, sk, now)*(1+(specProc?.healPct || 0));
    const h=Math.floor(state.hero.hpMax*sk.heal*healMult);
    const hr=healHeroAmount(h, sk.icon, '#6ee7b7', 'hero', sk.name);
    if(heroCastEl) showSkillSelfFx(heroCastEl, sk, { skillKey, actor:'hero', school:'heal', pulse:'heal' });
    log(sk.name+'! 恢复 '+hr.applied+' 生命','good');
    applySkillHealEffects(skillKey, sk, hr.applied, hr.overheal);
    applySpecProcHealEffects(specProc, hr.applied, hr.overheal, sk, skillKey, now);
    processTalentAfterHeal(skillKey, hr.applied, hr.overheal);
    processTalentAfterSkill(skillKey, sk, null, hr.applied, { overheal:hr.overheal, cost });
  }
  else if(summonSkill){
    const owner = { id:'hero', source:'hero', name:'你', icon:sk.icon || getCls()?.icon || '🧙', lvl:state.hero.lvl, atk:state.hero.atk, def:state.hero.def, hpMax:state.hero.hpMax, crit:state.hero.crit, critd:state.hero.critd };
    const summoned = summonAlliedUnits(sk, now, owner);
    if(summoned > 0){
      if(heroCastEl) showSkillSelfFx(heroCastEl, sk, { skillKey, actor:'hero', school:heroFxSchool, pulse:'artifact' });
      log(`${sk.icon || '🐾'} ${sk.name}! 召唤了 ${summoned} 个单位助战`,'good');
      applySpecProcHealEffects(specProc, 0, 0, sk, skillKey, now);
      applyClassMechanicAfterSkill(skillKey, sk, state.currentMonsters[0] || null, 0, { cost, summoned, now });
      processTalentAfterSkill(skillKey, sk, state.currentMonsters[0] || null, 0, { cost, summoned });
    }
  }
  else if(sk.type==='buff'){const dur=sk.duration+(state.hero.buffDuration||0)*1000;state.buffs[sk.buff]=Date.now()+dur;recomputeStats();if(heroCastEl)showSkillSelfFx(heroCastEl, sk, { skillKey, actor:'hero', school:heroFxSchool, pulse:heroFxSchool==='shield'?'shield':'artifact' });log(sk.name+'!','good');applySpecProcHealEffects(specProc, 0, 0, sk, skillKey, now);applyClassMechanicAfterSkill(skillKey, sk, state.currentMonsters[0] || null, 0, { cost, buff:true, now });}
  if(sk.type==='buff') processTalentAfterSkill(skillKey, sk, state.currentMonsters[0] || null, 0, { cost });
}
/* BOSS 施法目标(用于施法条提前显示"对谁释放";单体伤害在开始施法时预选,结算时复用) */
function bossCastTargetInfo(sk, now){
  if(sk.summonCount||sk.type==='summon') return { desc:'援军', target:null };
  if(sk.type==='heal'||sk.type==='buff'||sk.type==='support') return { desc:'自身', target:null };
  if(sk.aoe) return { desc:'全体', target:null };
  const t = pickMonsterAttackTarget(now);
  const desc = t.kind==='companion' ? '随从' : (t.kind==='summon' ? ((t.unit&&(t.unit.baseName||t.unit.name))||'召唤物') : '你');
  return { desc, target:t };
}
/* 蓄力大招判定:高威胁的伤害类施法值得"必须反应"——打断可换破绽 */
function isEmpoweredBossCast(sk){
  if(!sk) return false;
  if(sk.type==='heal'||sk.type==='buff'||sk.type==='support'||sk.type==='summon') return false;
  if(sk.interruptPolicy==='hard') return true;
  const mul=sk.mul||0;
  if(sk.aoe && mul>=2.2) return true;
  if(mul>=3) return true;
  return false;
}
function applyHeroSkillControlInterrupt(sk, mon, now){
  if(!sk) return;
  const castMon = sk.interruptCast && bossCasting ? bossCastingMonster(bossCasting) : null;
  if(sk.interruptCast && bossCasting){
    const ok = doInterrupt();
    if(ok && castMon && castMon.hp > 0 && typeof showMonsterFloat === 'function'){
      showMonsterFloat(castMon, '顺带打断', '#bfdbfe', { variant:'control', scale:1.04 });
    }
  }
  if(!sk.stun || !mon || mon.hp <= 0) return;
  const baseDur = sk.stunMs || 1500;
  const dur = mon.isBoss ? Math.min(baseDur, 900) : baseDur;
  mon.stunUntil = Math.max(mon.stunUntil || 0, now + dur);
  if(typeof showMonsterFloat === 'function') showMonsterFloat(mon, '击晕', '#fde047', { variant:'control', scale:1.02 });
}
function doInterrupt(skillKey){
  if(!bossCasting){if(skillKey)showSkillDeniedFx(skillKey, 'locked', { label:'无读条' });if(skillKey)trackInterruptResult('miss',{skillKey,skillName:(getCls()?.skills?.[skillKey]?.name)||'打断',castName:'无读条'});log('没有正在施放的法术','info');return false;}
  const bossName=bossCasting.bossName||'BOSS';
  const mon=bossCastingMonster(bossCasting);
  if(bossCasting.interruptPolicy === 'none'){
    if(skillKey)showSkillDeniedFx(skillKey, 'locked', { label:'不可断' });
    trackInterruptResult('immune',{skillKey,skillName:(getCls()?.skills?.[skillKey]?.name)||'打断',bossName,castName:bossCasting.name,empowered:!!bossCasting._empowered,soft:false});
    log('🧱 '+bossName+' 的 '+bossCasting.name+' 无法被打断!','bad');
    bossCastResultCue(bossCasting, 'immune', (bossCasting.icon || '') + (bossCasting.name || '施法') + ' · 换治疗/减伤处理', { intensity:1.05 });
    if(mon) showMonsterFloat(mon,'🧱不可断','#fca5a5',{variant:'boss',scale:1.04});
    if(mon) showInterruptFx(mon, 'immune', bossCasting.name);
    return false;
  }
  log('🦶 打断了 '+bossName+' 的 '+bossCasting.icon+' '+bossCasting.name+'!','good');if(typeof playSfx==='function')playSfx('interrupt');
  combatEventBanner('打断成功', (bossCasting.icon || '') + (bossCasting.name || '施法'), 'interrupt');
  if(skillKey){
    const heroSkill=getCls()?.skills?.[skillKey];
    const heroEl=$('hero-emoji');
    const bossEl=mon?monsterFloatAnchor(mon):null;
    const school=skillSupportVisualSchool(skillKey,heroSkill,'hero');
    if(heroEl)showSkillCastFx(heroEl,heroSkill||{name:'打断',icon:'🦶'}, { skillKey, actor:'hero', small:true, school, pulse:'artifact', duration:360 });
    if(heroEl&&bossEl)showSkillImpactFx(heroEl,bossEl,heroSkill||{name:'打断',icon:'🦶'}, { skillKey, actor:'hero', school, scale:.82, pulse:'control', duration:420 });
  }
  if(mon) showInterruptFx(mon, bossCasting._empowered ? 'perfect' : 'success', bossCasting.name);
  let softResidual = false;
  if(bossCasting.interruptPolicy === 'soft' && mon && mon.hp > 0){
    const residual = buildInterruptedBossResidual(bossCasting);
    if(residual){
      softResidual = true;
      applyMonsterSupportSkill(mon, residual, Date.now(), { announce:false });
      log('⚠️ 施法被打断，但仍留下了部分余波','bad');
      showMonsterFloat(mon,'⚠️余波','#fda4af',{variant:'boss',scale:1.04});
    }
  }
  const empowered = bossCasting._empowered;
  bossCastResultCue(bossCasting, empowered?'perfect':(softResidual?'soft':'interrupt'), (bossCasting.icon || '') + (bossCasting.name || '施法') + (softResidual ? ' · 仍有余波' : ' · 已阻止'), { intensity:empowered?1.08:.86 });
  trackInterruptResult(empowered?'perfect':(softResidual?'soft':'success'),{skillKey,skillName:(getCls()?.skills?.[skillKey]?.name)||(skillKey?'打断':'顺带打断'),bossName,castName:bossCasting.name,empowered,soft:softResidual});
  hideBossCastBar();
  bossCasting=null;
  // 打断蓄力大招的奖励:让 BOSS 露出破绽(硬直 + 破甲),AI 会自动抓窗口爆发
  if(empowered && mon && mon.hp>0){
    const now=Date.now();
    mon.stunUntil=Math.max(mon.stunUntil||0, now+2200);
    mon.sunderUntil=Math.max(mon.sunderUntil||0, now+6000);
    log('💥 完美打断!'+bossName+' 露出破绽:硬直 + 破甲,抓紧爆发!','epic');
    combatEventBanner('完美打断', '破绽窗口开启', 'interrupt');
    if(typeof showMonsterFloat==='function') showMonsterFloat(mon,'💥破绽!','#fde047',{variant:'boss',scale:1.14});
  }
  if(mon && mon.hp > 0 && mon.isBoss) noteDungeonBossChallenge(mon, 'interrupt');
  return true;
}
