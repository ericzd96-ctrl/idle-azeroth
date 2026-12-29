/* combat/meter.js — 伤害统计(战斗画面的秒伤条、技能占比与死亡回顾共用) */

/* 随从的攻击/技能/回复计时 */
let lastCompAtk=0,lastCompSkill=0,compSkillIdx=0,lastCompRegen=0;

let dmgStats=defaultDmgStats();
function defaultDmgStats(){
  return { hero:0, comp:0, heroMax:0, compMax:0, heroSkills:{}, compSkills:{}, heroHeal:0, compHeal:0,
    taken:0, takenMax:0, takenHits:0, lastTakenAmount:0, lastTakenSource:'', lastTakenSkill:'', kills:0, start:0, last:0 };
}
function resetDmgStats(){ dmgStats=defaultDmgStats(); markDirty('stage'); }
function meterTick(amt){
  const n=Math.floor(amt||0); if(n<=0) return 0;
  dmgStats.last=Date.now(); if(!dmgStats.start) dmgStats.start=dmgStats.last;
  return n;
}
function trackDmg(src,amt,isCrit,skillLabel){
  const n=meterTick(amt); if(!n) return;
  dmgStats[src]+=n;
  dmgStats[src+'Max']=Math.max(dmgStats[src+'Max'],n);
  const label=normalizeTrackedSkillLabel(skillLabel);
  if(label) dmgStats[src+'Skills'][label]=(dmgStats[src+'Skills'][label]||0)+n;
}
function trackHeal(src,amt){ dmgStats[src+'Heal']+=meterTick(amt); }
function trackTaken(amt,meta){
  const n=meterTick(amt); if(!n) return;
  dmgStats.taken+=n; dmgStats.takenHits++;
  dmgStats.takenMax=Math.max(dmgStats.takenMax,n);
  dmgStats.lastTakenAmount=n;
  dmgStats.lastTakenSource=meta?.source||'敌人';
  dmgStats.lastTakenSkill=meta?.skill||'';
}
function trackKill(){ companionAffinityGain(1); dmgStats.kills++; }
