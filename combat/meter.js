/* combat/meter.js — 伤害统计、连杀与战斗提示 */

/* ---------- 随从 ---------- */
let lastCompAtk=0,lastCompSkill=0,compSkillIdx=0,lastCompRegen=0;
/* ---------- 伤害统计(战斗日志下面的伤害条) ---------- */
function defaultDmgStats(){return {hero:0,comp:0,start:0,last:0,heroMax:0,compMax:0,heroCrits:0,compCrits:0,heroHits:0,compHits:0,heroHeal:0,compHeal:0,heroHealMax:0,compHealMax:0,heroHealSkills:{},compHealSkills:{},lastHeroHealAmount:0,lastHeroHealAt:0,lastHeroHealSkill:'',lastCompHealAmount:0,lastCompHealAt:0,lastCompHealSkill:'',heroShield:0,compShield:0,heroShieldMax:0,compShieldMax:0,lastHeroShieldAmount:0,lastHeroShieldAt:0,lastHeroShieldSkill:'',lastCompShieldAmount:0,lastCompShieldAt:0,lastCompShieldSkill:'',kills:0,heroSkills:{},compSkills:{},heroSchoolDamage:{},compSchoolDamage:{},taken:0,takenMax:0,takenHits:0,compTaken:0,compTakenMax:0,compTakenHits:0,takenSources:{},compTakenSources:{},recentTakenHits:[],killTs:0,killFast:0,killSlow:0,peakDps:0,lastTakenAmount:0,lastTakenAt:0,lastTakenSource:'',lastTakenSkill:'',lastTakenBoss:false,maxTakenSource:'',maxTakenSkill:'',lastCompTakenAmount:0,lastCompTakenAt:0,lastCompTakenSource:'',lastCompTakenSkill:'',lastCompTakenBoss:false,maxCompTakenSource:'',maxCompTakenSkill:'',interruptSuccesses:0,interruptFails:0,lastInterruptAt:0,lastInterruptResult:'',lastInterruptSkill:'',lastInterruptBoss:'',lastInterruptCast:'',lastInterruptEmpowered:false,lastInterruptSoft:false,bossCastHits:0,bossCastTotalDamage:0,bossCastHistory:[],lastBossCastAt:0,lastBossCastName:'',lastBossCastBoss:'',lastBossCastTarget:'',lastBossCastDamage:0,lastBossCastKind:'',lastBossCastThreat:'',lastBossCastEmpowered:false,vulnWindowHits:0,vulnWindowDamage:0,lastVulnWindowHitAt:0,lastVulnWindowSkill:'',lastVulnWindowTarget:'',lastVulnWindowDamage:0,lastVulnWindowCrit:false,lastVulnWindowAoe:false};}
let dmgStats=defaultDmgStats();
function takenSourceLabel(meta){const src=normalizeTrackedSkillLabel(meta?.source)||'敌人';const skill=normalizeTrackedSkillLabel(meta?.skill);return skill&&skill!==src?`${src}·${skill}`:src;}
function pushRecentTakenHit(target,amt,meta,at){
  if(typeof dmgStats==='undefined'||!dmgStats)return;
  if(!Array.isArray(dmgStats.recentTakenHits))dmgStats.recentTakenHits=[];
  const source=normalizeTrackedSkillLabel(meta?.source)||'敌人';
  const skill=normalizeTrackedSkillLabel(meta?.skill)||'';
  dmgStats.recentTakenHits.unshift({target,amount:Math.max(0,Math.floor(amt||0)),at:at||Date.now(),source,skill,boss:!!meta?.boss});
  dmgStats.recentTakenHits.splice(4);
}
function trackVulnerabilityWindowHit(mon,amt,skillLabel,meta){
  const now=Date.now();
  if(!mon||amt<=0||!((mon.sunderUntil||0)>now)||!((mon.stunUntil||0)>now))return;
  if(typeof dmgStats==='undefined'||!dmgStats)return;
  const damage=Math.floor(amt||0);
  if(!dmgStats.start)dmgStats.start=now;dmgStats.last=now;
  dmgStats.vulnWindowHits=(dmgStats.vulnWindowHits||0)+1;
  dmgStats.vulnWindowDamage=(dmgStats.vulnWindowDamage||0)+damage;
  dmgStats.lastVulnWindowHitAt=now;
  dmgStats.lastVulnWindowSkill=normalizeTrackedSkillLabel(skillLabel)||'技能';
  dmgStats.lastVulnWindowTarget=normalizeTrackedSkillLabel(mon.bossName||mon.name)||'目标';
  dmgStats.lastVulnWindowDamage=damage;
  dmgStats.lastVulnWindowCrit=!!meta?.crit;
  dmgStats.lastVulnWindowAoe=!!meta?.aoe;
}
function trackBossCastOutcome(cast,mon,meta){
  if(typeof dmgStats==='undefined'||!dmgStats)return;
  const damage=Math.max(0,Math.floor(meta?.damage||0));
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;
  dmgStats.bossCastHits=(dmgStats.bossCastHits||0)+1;
  dmgStats.bossCastTotalDamage=(dmgStats.bossCastTotalDamage||0)+damage;
  dmgStats.lastBossCastAt=t;
  dmgStats.lastBossCastName=normalizeTrackedSkillLabel(cast?.name)||'首领技能';
  dmgStats.lastBossCastBoss=normalizeTrackedSkillLabel(cast?.bossName||mon?.bossName||mon?.name)||'BOSS';
  dmgStats.lastBossCastTarget=normalizeTrackedSkillLabel(meta?.target)||'目标';
  dmgStats.lastBossCastDamage=damage;
  dmgStats.lastBossCastKind=normalizeTrackedSkillLabel(meta?.kind)||'cast';
  dmgStats.lastBossCastThreat=normalizeTrackedSkillLabel(cast?.threat)||'';
  dmgStats.lastBossCastEmpowered=!!cast?._empowered;
  if(!Array.isArray(dmgStats.bossCastHistory)) dmgStats.bossCastHistory=[];
  dmgStats.bossCastHistory.unshift({at:t,boss:dmgStats.lastBossCastBoss,name:dmgStats.lastBossCastName,target:dmgStats.lastBossCastTarget,damage,kind:dmgStats.lastBossCastKind,empowered:!!cast?._empowered,threat:normalizeTrackedSkillLabel(cast?.threat)||''});
  dmgStats.bossCastHistory.splice(3);
}
function trackInterruptResult(result,meta){
  if(typeof dmgStats==='undefined'||!dmgStats)return;
  const ok=result==='success'||result==='perfect'||result==='soft';
  dmgStats.lastInterruptAt=Date.now();
  dmgStats.lastInterruptResult=result||'miss';
  dmgStats.lastInterruptSkill=normalizeTrackedSkillLabel(meta?.skillName)||'打断';
  dmgStats.lastInterruptBoss=normalizeTrackedSkillLabel(meta?.bossName)||'BOSS';
  dmgStats.lastInterruptCast=normalizeTrackedSkillLabel(meta?.castName)||'施法';
  dmgStats.lastInterruptEmpowered=!!meta?.empowered;
  dmgStats.lastInterruptSoft=!!meta?.soft;
  if(ok)dmgStats.interruptSuccesses=(dmgStats.interruptSuccesses||0)+1;
  else dmgStats.interruptFails=(dmgStats.interruptFails||0)+1;
}
function trackTaken(amt,meta){
  amt=Math.floor(amt||0);if(amt<=0)return;
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;dmgStats.taken=(dmgStats.taken||0)+amt;dmgStats.takenHits=(dmgStats.takenHits||0)+1;dmgStats.lastTakenAmount=amt;dmgStats.lastTakenAt=t;dmgStats.lastTakenSource=meta?.source||dmgStats.lastTakenSource||'敌人';dmgStats.lastTakenSkill=meta?.skill||'';dmgStats.lastTakenBoss=!!meta?.boss;const k=takenSourceLabel(meta);dmgStats.takenSources[k]=(dmgStats.takenSources[k]||0)+amt;if(amt>(dmgStats.takenMax||0)){dmgStats.takenMax=amt;dmgStats.maxTakenSource=dmgStats.lastTakenSource;dmgStats.maxTakenSkill=dmgStats.lastTakenSkill;}
  pushRecentTakenHit('主角',amt,meta,t);
  const maxHp=Math.max(1,state?.hero?.hpMax||1);
  if(amt>=maxHp*(meta?.boss?0.10:0.16)) combatCueToast(meta?.boss?'首领重击':'受到重创', `${takenSourceLabel(meta)} · ${fmt(amt)}`, 'danger');
}
function trackCompanionTaken(amt,meta){
  amt=Math.floor(amt||0);if(amt<=0)return;
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;dmgStats.compTaken=(dmgStats.compTaken||0)+amt;dmgStats.compTakenHits=(dmgStats.compTakenHits||0)+1;dmgStats.lastCompTakenAmount=amt;dmgStats.lastCompTakenAt=t;dmgStats.lastCompTakenSource=meta?.source||dmgStats.lastCompTakenSource||'敌人';dmgStats.lastCompTakenSkill=meta?.skill||'';dmgStats.lastCompTakenBoss=!!meta?.boss;const k=takenSourceLabel(meta);dmgStats.compTakenSources[k]=(dmgStats.compTakenSources[k]||0)+amt;if(amt>(dmgStats.compTakenMax||0)){dmgStats.compTakenMax=amt;dmgStats.maxCompTakenSource=dmgStats.lastCompTakenSource;dmgStats.maxCompTakenSkill=dmgStats.lastCompTakenSkill;}
  pushRecentTakenHit('随从',amt,meta,t);
  const st=typeof computeCompanionStats==='function'?computeCompanionStats():null;
  const maxHp=Math.max(1,st?.hpMax||1);
  if(amt>=maxHp*(meta?.boss?0.10:0.16)) combatCueToast(meta?.boss?'随从承压':'随从受创', `${takenSourceLabel(meta)} · ${fmt(amt)}`, 'danger');
}
/* ---- 战斗手感 polish:屏震 / 连杀提示 ---- */
let _lastShakeTs=0, _lastStageFlashTs=0, _lastCombatBannerTs=0, killStreak=0;
const _stageEdgeFxCooldown = {};
const _combatCueCooldown = {};
function stageShakeFx(){
  if(typeof document==='undefined'||document.hidden)return;
  const profile=combatFxProfile();
  /* 特效精简: 屏幕震动仅华丽档保留, 标准/精简档不再震动 */
  if(profile.mode!=='cinematic')return;
  const now=Date.now();if(now-_lastShakeTs<500)return;_lastShakeTs=now;
  const st=document.getElementById('stage');if(!st)return;
  st.classList.remove('shake-fx');void st.offsetWidth;st.classList.add('shake-fx');
  setTimeout(()=>{const s=document.getElementById('stage');if(s)s.classList.remove('shake-fx');},240);
}
function stageFlashFx(kind){
  /* 特效精简: 全屏闪光已移除 */
  return;
  if(typeof document==='undefined'||document.hidden)return;
  const now=Date.now();if(now-_lastStageFlashTs<120)return;_lastStageFlashTs=now;
  const st=document.getElementById('stage');if(!st)return;
  const el=document.createElement('div');
  el.className='stage-flash '+(kind||'crit');
  st.appendChild(el);
  setTimeout(()=>el.remove(),720);
}
function stageEdgeFx(kind, opts){
  if(typeof document==='undefined'||document.hidden)return;
  const key=kind||'danger';
  const profile=combatFxProfile();
  /* 特效精简: 屏幕边缘彩色闪光仅华丽档保留; 精简档只留危险/暴击弱提示, 标准档关闭 */
  if(profile.mode==='standard')return;
  if(profile.mode==='minimal'&&!['danger','critical'].includes(key))return;
  const now=Date.now();
  const gap=key==='danger'||key==='critical'?260:420;
  if((_stageEdgeFxCooldown[key]||0)>now)return;
  _stageEdgeFxCooldown[key]=now+gap;
  const st=document.getElementById('stage');if(!st)return;
  const el=document.createElement('div');
  el.className='stage-edge-fx '+key;
  const baseOpacity=profile.mode==='cinematic'?0.72:profile.mode==='minimal'?0.34:0.46;
  el.style.setProperty('--stage-edge-opacity', String(Math.max(0.26, Math.min(.82, baseOpacity * (opts?.intensity || 1)))));
  st.appendChild(el);
  setTimeout(()=>el.remove(),820);
}
const _heavyImpactFxCooldown = {};
function combatHeavyImpactFx(targetEl, kind, opts){
  if(typeof document==='undefined'||document.hidden||!targetEl)return;
  const safeKind=String(kind||'danger').replace(/[^a-z0-9_-]/gi,'')||'danger';
  const targetKey=opts?.target || targetEl.id || 'target';
  const now=Date.now();
  const gap=opts?.gap || (opts?.critical ? 420 : 620);
  const key=safeKind+':'+targetKey;
  if((_heavyImpactFxCooldown[key]||0)>now)return;
  _heavyImpactFxCooldown[key]=now+gap;
  const intensity=Math.max(.55,Math.min(1.35,opts?.intensity||1));
  if(typeof showCombatHitSlam==='function')showCombatHitSlam(targetEl,safeKind,{
    school:opts?.school || (safeKind==='crit'?'physical':'shadow'),
    important:true,
    scale:opts?.scale || (.95+intensity*.18),
    angle:opts?.angle,
    duration:opts?.duration || (opts?.critical?500:430)
  });
  if(opts?.shake!==false)stageShakeFx();
  stageEdgeFx(opts?.edge || (opts?.critical?'critical':'danger'),{intensity});
  if(opts?.flash)stageFlashFx(opts.flash);
}
const _skillImpactStageFxCooldown = {};
function skillImpactStageFx(targetEl, school, impact, opts){
  if(typeof document==='undefined'||document.hidden||!targetEl||!impact)return;
  const actor=String(opts?.actor||'').replace(/[^a-z0-9_-]/gi,'')||'hero';
  const grade=String(impact.grade||'normal');
  const amount=Math.max(0,Math.floor(opts?.amount||0));
  const max=Math.max(1,Math.floor(opts?.targetMax||0));
  const ratio=max>0?amount/max:0;
  const bossDanger=actor==='boss'&&(opts?.empowered||opts?.threat==='high'||opts?.threat==='extreme'||grade==='danger');
  const heavy=grade==='huge'||grade==='danger'||(opts?.crit&&ratio>=0.08)||ratio>=0.16;
  const support=(school==='heal'||school==='shield')&&(ratio>=0.12||grade==='heavy'||grade==='huge');
  if(!bossDanger&&!heavy&&!support)return;
  const targetKey=targetEl.id||targetEl.dataset?.uid||targetEl.className||'target';
  const key=[actor,school,grade,targetKey,bossDanger?'danger':support?'support':'heavy'].join(':');
  const now=Date.now();
  const gap=bossDanger?340:(support?520:480);
  if((_skillImpactStageFxCooldown[key]||0)>now)return;
  _skillImpactStageFxCooldown[key]=now+gap;
  if(bossDanger){
    stageShakeFx();
    stageEdgeFx(opts?.empowered?'critical':'danger',{intensity:opts?.empowered?1.18:1});
    stageFlashFx('danger');
    return;
  }
  if(support){
    stageEdgeFx(school==='shield'?'shield':'heal',{intensity:.72});
    return;
  }
  if(opts?.crit||grade==='huge'){
    stageShakeFx();
    stageFlashFx(opts?.crit?'crit':'boss');
  }
}
function combatCueLanePush(title, detail, kind){
  /* 特效精简: 战斗提示碎片(✦大暴击/战利品等)已移除, 信息保留在战斗日志 */
  return;
  if(typeof document==='undefined'||document.hidden)return;
  const lane=document.getElementById('combat-cue-lane');
  if(!lane)return;
  const safeKind=String(kind||'info').replace(/[^a-z0-9_-]/gi,'')||'info';
  const item=document.createElement('div');
  item.className='combat-cue-chip '+safeKind;
  const iconMap={ crit:'✦', hit:'✹', danger:'!', boss:'!!', interrupt:'X', heal:'+', shield:'◆', kill:'✓', gold:'$', loot:'🎁', epic:'紫', legend:'橙', hero:'我', companion:'伴', skill:'✦', info:'•' };
  const icon=document.createElement('b');
  icon.textContent=iconMap[safeKind]||iconMap.info;
  item.appendChild(icon);
  const text=document.createElement('span');
  text.textContent=String(title||'战斗事件')+(detail?' · '+String(detail):'');
  item.appendChild(text);
  lane.prepend(item);
  while(lane.children.length>4) lane.lastElementChild.remove();
  setTimeout(()=>item.classList.add('fade'),2200);
  setTimeout(()=>item.remove(),2900);
}
let _lastCombatLootCueTs = 0;
function combatLootCue(title, parts, opts){
  if(typeof document==='undefined'||document.hidden)return;
  const now = Date.now();
  const detail = (Array.isArray(parts) ? parts : [parts]).filter(Boolean).join(' · ');
  if(!detail)return;
  const important = !!opts?.important;
  if(!important && now - _lastCombatLootCueTs < 650)return;
  _lastCombatLootCueTs = now;
  combatCueLanePush(title || '战利品', detail, opts?.kind || 'loot');
  if(opts?.float !== false){
    const anchor = opts?.anchor || $('hero-emoji');
    if(anchor) showFloat(anchor, detail, opts?.color || '#fde68a', { variant:'loot', scale:opts?.scale || .98, dy:opts?.dy || -24 });
  }
}
function combatEventBanner(title, detail, kind){
  /* 特效精简: 击杀/危险大横幅与全屏闪光已移除, 信息保留在战斗日志 */
  return;
  if(typeof document==='undefined'||document.hidden)return;
  const now=Date.now();
  const important = kind === 'boss' || kind === 'danger' || kind === 'interrupt';
  if(!important && now - _lastCombatBannerTs < 700) return;
  _lastCombatBannerTs = now;
  if(important)stageFlashFx(kind);
  const st=document.getElementById('stage');if(!st)return;
  const el=document.createElement('div');
  el.className='combat-event-banner '+(kind||'kill');
  const titleEl=document.createElement('b');
  titleEl.textContent=String(title||'战斗事件');
  el.appendChild(titleEl);
  if(detail){
    const detailEl=document.createElement('span');
    detailEl.textContent=String(detail);
    el.appendChild(detailEl);
  }
  st.appendChild(el);
  combatCueLanePush(title, detail, kind||'kill');
  setTimeout(()=>el.remove(), important ? 1250 : 900);
}
function bossCastResultKind(cast, amount, fallback){
  if(fallback) return fallback;
  const threat = cast?.threat || 'low';
  if((amount || 0) <= 0) return 'handled';
  if(cast?.interruptPolicy === 'none') return 'covered';
  if(cast?._empowered || threat === 'high' || threat === 'extreme' || cast?.interruptPolicy === 'hard') return 'missed';
  return 'hit';
}
function bossCastResultCue(cast, kind, detail, opts){
  if(typeof document==='undefined'||document.hidden)return;
  const safeKind = String(kind || 'hit').replace(/[^a-z0-9_-]/gi,'') || 'hit';
  const titleMap = {
    interrupt:'读条已打断',
    perfect:'完美打断',
    soft:'打断余波',
    immune:'不可打断',
    covered:'不可断承受',
    missed:'高危命中',
    hit:'技能命中',
    dot:'持续伤害',
    support:'首领强化',
    handled:'读条化解'
  };
  const toneMap = {
    interrupt:'interrupt',
    perfect:'interrupt',
    soft:'danger',
    immune:'danger',
    covered:'shield',
    missed:'danger',
    hit:'boss',
    dot:'danger',
    support:'boss',
    handled:'interrupt'
  };
  const title = opts?.title || titleMap[safeKind] || '读条结果';
  const castName = [cast?.icon || '', cast?.name || '首领技能'].join('');
  const text = detail || castName;
  const st = document.getElementById('stage');
  if(st){
    const el = document.createElement('div');
    el.className = 'combat-cast-result ' + safeKind;
    const b = document.createElement('b');
    b.textContent = title;
    el.appendChild(b);
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);
    st.appendChild(el);
    setTimeout(()=>el.remove(), safeKind === 'missed' || safeKind === 'perfect' ? 1200 : 980);
  }
  const cueKind = toneMap[safeKind] || 'boss';
  combatCueLanePush(title, text, cueKind);
  if(safeKind === 'missed' || safeKind === 'immune' || safeKind === 'soft'){
    stageEdgeFx('critical', { intensity:opts?.intensity || 1 });
    stageFlashFx('danger');
    if(safeKind === 'missed') stageShakeFx();
  }else if(safeKind === 'covered'){
    stageEdgeFx('shield', { intensity:.75 });
  }else if(safeKind === 'interrupt' || safeKind === 'perfect' || safeKind === 'handled'){
    stageFlashFx('interrupt');
  }
}
function combatCueToast(title, detail, kind){
  /* 特效精简: 战斗提示弹条已移除, 信息保留在战斗日志 */
  return;
  if(typeof document==='undefined'||document.hidden)return;
  const now=Date.now();
  const key=kind||'info';
  const gap=key==='danger'?1100:key==='crit'?1000:1400;
  if((_combatCueCooldown[key]||0)>now)return;
  _combatCueCooldown[key]=now+gap;
  const st=document.getElementById('stage');if(!st)return;
  const el=document.createElement('div');
  el.className='combat-cue-toast '+key;
  const b=document.createElement('b');
  b.textContent=String(title||'战斗提示');
  el.appendChild(b);
  if(detail){
    const span=document.createElement('span');
    span.textContent=String(detail);
    el.appendChild(span);
  }
  st.appendChild(el);
  combatCueLanePush(title, detail, key);
  setTimeout(()=>el.remove(),950);
}
const _combatMomentCooldown = {};
function combatMomentCue(kind, title, detail, opts){
  if(typeof document==='undefined'||document.hidden)return;
  const key=String(kind||'info').replace(/[^a-z0-9_-]/gi,'')||'info';
  const now=Date.now();
  const gap=opts?.gap || (key==='crit'?2200:key==='heal'||key==='shield'?2600:2400);
  if((_combatMomentCooldown[key]||0)>now)return;
  _combatMomentCooldown[key]=now+gap;
  if(key==='crit'||key==='hit')stageFlashFx('crit');
  if(key==='heal'||key==='shield')stageEdgeFx(key,{intensity:.72});
  combatEventBanner(title, detail, key);
}
function combatMomentMaxHp(src){
  if(src==='hero')return Math.max(1,state?.hero?.hpMax||1);
  const st=(typeof computeCompanionStats==='function')?computeCompanionStats():null;
  return Math.max(1,st?.hpMax||state?._compHpMax||state?.hero?.hpMax||1);
}
function maybeCombatDamageMoment(src, amt, isCrit, cleanLabel, prevMax){
  if(!prevMax || amt<=prevMax)return;
  const hitCount=dmgStats[src==='hero'?'heroHits':'compHits']||0;
  if(hitCount<4)return;
  const hpRef=combatMomentMaxHp(src);
  const recordJump=amt>=Math.max(prevMax*1.28,prevMax+Math.max(10,hpRef*.025));
  const heavyHit=amt>=hpRef*.18;
  if(!recordJump&&!heavyHit)return;
  const owner=src==='hero'?'主角':'随从';
  const title=isCrit?`${owner}大暴击`:`${owner}爆发`;
  combatMomentCue(isCrit?'crit':'hit',title,(cleanLabel?cleanLabel+' · ':'')+fmt(amt),{gap:isCrit?2100:2600});
}
function maybeCombatSupportMoment(src, kind, amt, cleanLabel, prevMax){
  if(!prevMax || amt<=prevMax)return;
  const hpRef=combatMomentMaxHp(src);
  const recordJump=amt>=Math.max(prevMax*1.25,prevMax+Math.max(10,hpRef*.025));
  const bigSave=amt>=hpRef*(kind==='heal'?0.14:0.16);
  if(!recordJump&&!bigSave)return;
  const owner=src==='hero'?'主角':'随从';
  const title=kind==='heal'?`${owner}大治疗`:`${owner}厚护盾`;
  combatMomentCue(kind,title,(cleanLabel?cleanLabel+' · ':'')+fmt(amt),{gap:2800});
}
function killStreakToast(n){
  if(typeof document==='undefined'||document.hidden)return;
  /* 特效精简: 连杀庆祝浮字仅在华丽档保留, 击杀信息保留在战斗日志 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const st=document.getElementById('stage');if(!st)return;
  const el=document.createElement('div');el.className='killstreak-toast';el.textContent='🔥 连杀 '+n+'!';
  st.appendChild(el);setTimeout(()=>el.remove(),1100);
  combatEventBanner('连杀 '+n, '战斗节奏提升', 'kill');
}
let _lastKillRecapCueTs = 0;
function combatKillRecapCue(mon){
  if(typeof document==='undefined'||document.hidden||!mon)return;
  const now=Date.now();
  const important=!!(mon.isBoss||mon.isWorldBoss||mon.isRareElite||mon._isRaid||mon._isEpicRaid||mon._roomReward);
  const elapsedSec=mon._spawnAt?Math.max(.1,(now-mon._spawnAt)/1000):0;
  const streak=typeof killStreak==='number'?killStreak:0;
  const fast=elapsedSec>0&&elapsedSec<=(important?18:2.4);
  if(!important&&!(fast&&streak>=3&&streak%3===0))return;
  if(!important&&now-_lastKillRecapCueTs<1500)return;
  _lastKillRecapCueTs=now;
  const hp=Math.max(1,mon.hpMax||mon.hp||1);
  const killDps=elapsedSec?Math.round(hp/elapsedSec):0;
  const heroDmg=dmgStats?.hero||0;
  const compDmg=dmgStats?.comp||0;
  const total=Math.max(1,heroDmg+compDmg);
  const leader=compDmg>heroDmg?'随从':'主角';
  const leaderPct=Math.round(Math.max(heroDmg,compDmg)/total*100);
  const healShield=(dmgStats?.heroHeal||0)+(dmgStats?.compHeal||0)+(dmgStats?.heroShield||0)+(dmgStats?.compShield||0);
  const taken=(dmgStats?.taken||0)+(dmgStats?.compTaken||0);
  const cover=healShield-taken;
  const parts=[];
  if(elapsedSec)parts.push(`耗时 ${elapsedSec<10?elapsedSec.toFixed(1):Math.round(elapsedSec)}秒`);
  if(killDps)parts.push(`击杀DPS ${fmt(killDps)}`);
  if(heroDmg||compDmg)parts.push(`${leader}主导 ${leaderPct}%`);
  if(taken||healShield)parts.push(cover>=0?`覆盖 +${fmt(cover)}`:`缺口 -${fmt(Math.abs(cover))}`);
  if(!parts.length)return;
  const title=important?(mon.isBoss?'首领小结':'精英小结'):'速杀小结';
  combatCueToast(title, parts.slice(0,3).join(' · '), important?'boss':'kill');
}
function normalizeCombatSchoolKey(school){const key=String(school||'').replace(/[^a-z0-9_-]/gi,'');return /^(fire|frost|arcane|nature|shadow|holy|physical|heal|shield)$/.test(key)?key:'';}
function trackDmg(src,amt,isCrit,skillLabel,meta){
  amt=Math.floor(amt||0);if(amt<=0)return;
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;
  dmgStats[src]=(dmgStats[src]||0)+amt;
  const maxKey=src==='hero'?'heroMax':'compMax';
  const prevMax=dmgStats[maxKey]||0;
  if(amt>dmgStats[maxKey])dmgStats[maxKey]=amt;
  const hitKey=src==='hero'?'heroHits':'compHits';
  dmgStats[hitKey]=(dmgStats[hitKey]||0)+1;
  const cleanLabel=normalizeTrackedSkillLabel(skillLabel);
  const school=normalizeCombatSchoolKey(meta?.school);
  if(school){
    const schoolKey=src==='hero'?'heroSchoolDamage':'compSchoolDamage';
    if(!dmgStats[schoolKey])dmgStats[schoolKey]={};
    dmgStats[schoolKey][school]=(dmgStats[schoolKey][school]||0)+amt;
  }
  if(isCrit){
    const critKey=src==='hero'?'heroCrits':'compCrits';
    dmgStats[critKey]=(dmgStats[critKey]||0)+1;
    if(src==='hero'){stageShakeFx();stageFlashFx('crit');}
    if(amt<=prevMax)combatCueToast(src==='hero'?'暴击':'随从暴击',(cleanLabel?cleanLabel+' · ':'')+fmt(amt),'crit');
  }
  if(amt>prevMax&&prevMax>0){
    combatCueToast(src==='hero'?'爆发一击':'随从爆发',(cleanLabel?cleanLabel+' · ':'')+fmt(amt),isCrit?'crit':'hit');
    maybeCombatDamageMoment(src,amt,isCrit,cleanLabel,prevMax);
  }
  if(cleanLabel && cleanLabel !== '普攻'){
    recordCombatSkillAmount(src==='comp' ? 'companion' : 'hero', 'damage', cleanLabel, amt, {
      school,
      crit:isCrit,
      target:'敌人'
    });
  }
  if(cleanLabel){const skKey=src==='hero'?'heroSkills':'compSkills';dmgStats[skKey][cleanLabel]=(dmgStats[skKey][cleanLabel]||0)+amt;}
}
function trackHeal(src,amt,skillLabel){
  amt=Math.floor(amt||0);if(amt<=0)return;
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;
  const isHero=src==='hero';
  const totalKey=isHero?'heroHeal':'compHeal';
  const maxKey=isHero?'heroHealMax':'compHealMax';
  const skKey=isHero?'heroHealSkills':'compHealSkills';
  const prevMax=dmgStats[maxKey]||0;
  dmgStats[totalKey]=(dmgStats[totalKey]||0)+amt;
  if(amt>(dmgStats[maxKey]||0))dmgStats[maxKey]=amt;
  const cleanLabel=normalizeTrackedSkillLabel(skillLabel);
  if(isHero){dmgStats.lastHeroHealAmount=amt;dmgStats.lastHeroHealAt=t;dmgStats.lastHeroHealSkill=cleanLabel||'';}
  else{dmgStats.lastCompHealAmount=amt;dmgStats.lastCompHealAt=t;dmgStats.lastCompHealSkill=cleanLabel||'';}
  if(amt>prevMax)maybeCombatSupportMoment(src,'heal',amt,cleanLabel,prevMax);
  if(cleanLabel){
    recordCombatSkillAmount(isHero ? 'hero' : 'companion', 'heal', cleanLabel, amt, {
      school:'heal',
      target:isHero ? '主角' : '随从'
    });
  }
  if(cleanLabel)dmgStats[skKey][cleanLabel]=(dmgStats[skKey][cleanLabel]||0)+amt;
}
function trackShield(src,amt,skillLabel){
  amt=Math.floor(amt||0);if(amt<=0)return;
  const t=Date.now();if(!dmgStats.start)dmgStats.start=t;dmgStats.last=t;
  const isHero=src==='hero';
  const totalKey=isHero?'heroShield':'compShield';
  const maxKey=isHero?'heroShieldMax':'compShieldMax';
  const prevMax=dmgStats[maxKey]||0;
  dmgStats[totalKey]=(dmgStats[totalKey]||0)+amt;
  if(amt>(dmgStats[maxKey]||0))dmgStats[maxKey]=amt;
  const cleanLabel=normalizeTrackedSkillLabel(skillLabel);
  if(isHero){dmgStats.lastHeroShieldAmount=amt;dmgStats.lastHeroShieldAt=t;dmgStats.lastHeroShieldSkill=cleanLabel||'';}
  else{dmgStats.lastCompShieldAmount=amt;dmgStats.lastCompShieldAt=t;dmgStats.lastCompShieldSkill=cleanLabel||'';}
  if(amt>prevMax)maybeCombatSupportMoment(src,'shield',amt,cleanLabel,prevMax);
  if(cleanLabel){
    recordCombatSkillAmount(isHero ? 'hero' : 'companion', 'shield', cleanLabel, amt, {
      school:'shield',
      target:isHero ? '主角' : '随从'
    });
  }
}
function trackKill(){if(typeof companionAffinityGain==='function')companionAffinityGain(1);const now=Date.now();if(dmgStats.killTs){const dt=(now-dmgStats.killTs)/1000;if(dt>0&&dt<600){if(!dmgStats.killFast||dt<dmgStats.killFast)dmgStats.killFast=dt;if(dt>(dmgStats.killSlow||0))dmgStats.killSlow=dt;}}dmgStats.killTs=now;dmgStats.kills=(dmgStats.kills||0)+1;killStreak++;if(killStreak>=5&&killStreak%5===0)killStreakToast(killStreak);}
function resetDmgStats(){dmgStats=defaultDmgStats();if(typeof killStreak==='number')killStreak=0;if(typeof markDirty==='function')markDirty('stage');}
let compSkillCd={};   // 随从每个技能的独立冷却就绪时间戳(键=技能下标;_owner 记录当前随从,换随从自动重置)
const COMP_SKILL_DEFAULT_CD=8;   // 随从技能默认CD(秒,技能未写 cd 时)
const COMPANION_SKILL_CD_MULT=0.62;   // 随从技能冷却缩短:实际CD=配置CD×62%
const COMPANION_SKILL_GCD_MS=750;     // 随从技能公共间隔,避免同一帧把所有技能打空
const COMPANION_COORDINATE_CD_MS = 9000;  // 主角命中后随从协同追击
const COMPANION_GUARD_CD_MS = 14000;      // 坦克随从主动护卫
const COMPANION_SUPPORT_SLOTS = 2;        // 支援随从栏位:不上场普攻,低频触发弱化专属
const COMPANION_SUPPORT_POWER = 0.55;     // 支援位强度折算,保留功能价值但不替代主战
const COMPANION_COMBAT_QUALITY = { white:0.82, green:1.12, blue:1.42, purple:1.72, orange:2.18 };
const COMPANION_ROLE_PROFILE = {
  tank: { atk:0.78, def:1.34, hp:0.74, spd:0.78, reg:0.66, critd:0.86 },
  dps:  { atk:1.12, def:0.82, hp:0.56, spd:0.92, reg:0.46, critd:1.05 },
  heal: { atk:0.72, def:0.94, hp:0.62, spd:0.82, reg:0.66, critd:0.88 },
};
const COMPANION_REACTION_CD_MS = 45000;
const COMPANION_STAR_GROWTH = 0.22;   // 每星成长
const COMPANION_SKILL_DMG_BONUS = 2.05;  // 随从技能伤害全局加成
