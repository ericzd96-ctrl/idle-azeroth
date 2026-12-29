/* combat/feedback.js — 精通文案、战斗飘字、施法与反应演出 */
/* =========================================================
   combat.js — 战斗、伤害、技能、怪物、物品、装备
   ========================================================= */

/* ---------- 精通(mastery)被动:按专精映射到一种效果原型,数值随精通点数提升(2026-06-16) ---------- */

/* ---------- Buff 中文名映射(供 UI 显示,覆盖所有来源:玩家技能/随从/硬编码) ---------- */
const BUFF_NAMES = {
  // 玩家技能 + BUFF_FX (效果已减1/3)
  s_burst:       { icon:'💢', name:'爆发',     desc:'攻击+33%·暴伤+20' },
  s_empower:     { icon:'🔥', name:'法术爆发', desc:'暴击+17·暴伤+34' },
  s_frenzy:      { icon:'😡', name:'狂热',     desc:'攻击+20%·攻速+20%' },
  s_mitigate:    { icon:'🧱', name:'减伤',     desc:'受到伤害-34%' },
  s_barrier:     { icon:'🪨', name:'护盾',     desc:'受到伤害-40%' },
  s_haste:       { icon:'💨', name:'急速',     desc:'攻速+33%' },
  s_lifesurge:   { icon:'🩸', name:'生命洪流', desc:'吸血+20·攻击+13%' },
  s_avatar:      { icon:'⚡', name:'天神下凡', desc:'攻+27%·减伤25%' },
  // 职业技能 buff (来自 skills_ext.js BUFF_FX / SKILL_AURA_LIBRARY)
  w_reckless:    { icon:'😡', name:'鲁莽',     desc:'攻击+27%·暴伤+20' },
  w_ironwall:    { icon:'🛡️', name:'钢铁壁垒', desc:'受到伤害-45%' },
  w_shieldBlock: { icon:'🧱', name:'盾牌格挡', desc:'防御+22%·减伤18%' },
  m_combust:     { icon:'🔥', name:'燃烧',     desc:'暴击+17·暴伤+34' },
  m_iceblock:    { icon:'❄️', name:'寒冰护体', desc:'受到伤害-40%' },
  p_grace:       { icon:'✨', name:'恩典',     desc:'防御+12%·暴击+4·回复+5' },
  p_voidform:    { icon:'🌑', name:'暗影形态', desc:'攻击+22%·暴击+10·暴伤+20' },
  r_dance:       { icon:'🔪', name:'剑刃乱舞', desc:'攻击+20%·攻速+18%·暴伤+15' },
  h_burst:       { icon:'🎯', name:'杀戮命令', desc:'攻击+28%·暴击+10·暴伤+22' },
  h_beastBond:   { icon:'🐾', name:'兽群羁绊', desc:'攻击+14%·攻速+10%' },
  sh_frenzy:     { icon:'⚡', name:'嗜血',     desc:'攻击+18%·攻速+25%' },
  sh_ancestral:  { icon:'🪬', name:'先祖护持', desc:'攻速+12%·回复+4·减伤10%' },
  pa_wrath:      { icon:'⚖️', name:'复仇之怒', desc:'攻击+28%·暴击+12·暴伤+24' },
  pa_devotion:   { icon:'⚜️', name:'虔诚祝福', desc:'攻击+13%·防御+18%·回复+6·减伤16%' },
  wl_dark:       { icon:'👁️', name:'黑暗灵魂', desc:'暴击+20·暴伤+38' },
  d_zerk:        { icon:'🐻', name:'狂暴',     desc:'攻击+20%·攻速+20%·暴击+8' },
  d_lifebloom:   { icon:'🌿', name:'生命绽放', desc:'防御+10%·回复+7' },
  // 硬编码 buff (效果已减1/3)
  shield:        { icon:'🛡️', name:'盾墙',     desc:'受到伤害-33%' },
  divine:        { icon:'✨', name:'神圣守护', desc:'受到伤害-45%' },
  bark:          { icon:'🌳', name:'树皮术',   desc:'受到伤害-40%' },
  iceBarrier:    { icon:'🧊', name:'寒冰屏障', desc:'受到伤害-40%' },
  earthShield:   { icon:'🪨', name:'大地之盾', desc:'受到伤害-33%' },
  evasion:       { icon:'💨', name:'闪避',     desc:'受到伤害-34%' },
  bestial:       { icon:'🐻', name:'野兽狂怒', desc:'攻击×1.27' },
  shadowstep:    { icon:'🌑', name:'暗影步',   desc:'攻击×1.33' },
  battleShout:   { icon:'📯', name:'战斗怒吼', desc:'攻击×1.20' },
  kings:         { icon:'👑', name:'王者祝福', desc:'攻+13%·防+13%' },
  berserk:       { icon:'😡', name:'狂暴',     desc:'攻×1.27·攻速×1.20' },
  windfury:      { icon:'⚡', name:'风怒',     desc:'攻速×1.40' },
  rapidFire:     { icon:'🏹', name:'急速射击', desc:'攻速×1.40' },
  bloodlust:     { icon:'🩸', name:'嗜血',     desc:'攻速×1.47' },
  timeWarp:      { icon:'🌀', name:'时间扭曲', desc:'攻速×1.53' },
  sacredShield:  { icon:'🟡', name:'圣盾',     desc:'防御×1.27·回复+3' },
  seraphim:      { icon:'😇', name:'炽天使',   desc:'攻×1.40·全能+7' },
  demonForm:     { icon:'😈', name:'恶魔形态', desc:'攻×1.33·吸血+10' },
};
const MASTERY_TYPE = {
  dmgAmp:    { per:0.6,  fmt:n=>`直接伤害更高。` },
  dotAmp:    { per:1.2,  fmt:n=>`持续伤害更高。` },
  leechAmp:  { per:0.3,  fmt:n=>`吸血效果更强。` },
  dr:        { per:0.25, fmt:n=>`受到伤害更低。` },
  healAmp:   { per:0.8,  fmt:n=>`治疗和护盾更强。` },
  critdAmp:  { per:1.5,  fmt:n=>`暴击伤害更高。` },
  bleedOnCrit:{ per:0.5, fmt:n=>`暴击会追加流血。` },
  reactionAmp:{ per:0.75, fmt:n=>`状态反应和资源返还更强。` },
  echoAmp:   { per:0.85, fmt:n=>`技能余波和爆发更强。` },
  supportEcho:{ per:0.75, fmt:n=>`治疗、护盾和支援更强。` },
  guardianEcho:{ per:0.55, fmt:n=>`护盾、反击和减伤更强。` },
};
// 专精 → 精通效果(同名 key 的不同职业共享同一原型,如 prot=减伤 / holy=治疗,语义一致)
const MASTERY_SPEC = { arms:'echoAmp', fury:'echoAmp', prot:'guardianEcho', arcane:'reactionAmp', fire:'reactionAmp', frost:'echoAmp', discipline:'supportEcho', holy:'supportEcho', shadow:'reactionAmp', assassination:'echoAmp', combat:'echoAmp', subtlety:'echoAmp', bm:'echoAmp', marks:'reactionAmp', survival:'reactionAmp', element:'reactionAmp', enhancement:'echoAmp', restoration:'supportEcho', ret:'reactionAmp', affliction:'reactionAmp', demonology:'echoAmp', destruction:'reactionAmp', balance:'reactionAmp', feral:'echoAmp', resto:'supportEcho' };
const SPEC_MASTERY_ENGINE = {
  warrior:{
    arms:{ icon:'🪓', name:'创伤压制', desc:'精通强化破甲处决链: 核心收束、连段奖励、裂甲反应和裂伤余波随精通提高。', bonus:{ corePayoffPct:0.42, chainPayoffPct:0.34, specReactionPct:0.28, echoDmgPct:0.22, coreGainPct:0.10 } },
    fury:{ icon:'😡', name:'无尽狂怒', desc:'精通强化暴怒循环: 临场强化、狂乱姿态、核心收束和怒火余波随精通提高。', bonus:{ procPct:0.36, stancePct:0.28, corePayoffPct:0.34, echoDmgPct:0.28, resource:0.018 } },
    prot:{ icon:'🛡️', name:'盾墙纪律', desc:'精通强化盾反壁垒: 护盾治疗联动、姿态、核心护盾和承伤减免随精通提高。', bonus:{ supportPct:0.38, stancePct:0.24, corePayoffPct:0.25, mechanicShieldPct:0.34, takenPct:0.10 } },
  },
  mage:{
    arcane:{ icon:'🔷', name:'法网坍缩', desc:'精通强化奥术倾泻: 状态反应、核心收束、核心叠层和奥术裂纹随精通提高。', bonus:{ reactionDmgPct:0.32, specReactionPct:0.34, corePayoffPct:0.36, coreGainPct:0.14, echoResource:0.018 } },
    fire:{ icon:'🔥', name:'点燃主宰', desc:'精通强化火焰铺场: 反应 DOT、DOT 扩散、核心爆发和火痕余波随精通提高。', bonus:{ reactionDotPct:0.40, echoDotPct:0.34, dotSpreadPct:0.34, corePayoffPct:0.30, specReactionPct:0.32 } },
    frost:{ icon:'❄️', name:'碎冰晶核', desc:'精通强化冻结碎裂: 余波伤害、姿态护盾、核心收束和碎冰临场强化随精通提高。', bonus:{ echoDmgPct:0.34, echoDurationPct:0.22, stancePct:0.22, corePayoffPct:0.30, mechanicShieldPct:0.22 } },
  },
  priest:{
    discipline:{ icon:'⚖️', name:'赎罪棱镜', desc:'精通强化戒律赎罪: 支援护盾、专精反应、核心治疗和临场护盾随精通提高。', bonus:{ supportPct:0.42, specReactionPct:0.24, corePayoffPct:0.24, procPct:0.20, mechanicShieldPct:0.36 } },
    holy:{ icon:'✨', name:'圣言回响', desc:'精通强化神圣合唱: 治疗护盾联动、核心治疗、姿态治疗和圣辉余波随精通提高。', bonus:{ supportPct:0.46, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.32, echoDurationPct:0.18 } },
    shadow:{ icon:'🌑', name:'虚空织疫', desc:'精通强化暗影疫病: 状态反应、DOT 扩散、核心爆发和暗影余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDotPct:0.34, dotSpreadPct:0.36, corePayoffPct:0.30, echoDmgPct:0.20 } },
  },
  rogue:{
    assassination:{ icon:'🐍', name:'毒液定式', desc:'精通强化毒药处刑: 毒爆反应、DOT 扩散、核心收束和毒雾余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDotPct:0.32, echoDotPct:0.34, dotSpreadPct:0.30, corePayoffPct:0.28 } },
    combat:{ icon:'⚔️', name:'乱舞节拍', desc:'精通强化战斗连击: 连段奖励、临场强化、姿态和裂伤余波随精通提高。', bonus:{ chainPayoffPct:0.40, procPct:0.28, stancePct:0.24, echoDmgPct:0.24, resource:0.016 } },
    subtlety:{ icon:'🌑', name:'暗幕穿刺', desc:'精通强化敏锐伏击: 临场强化、核心收束、破绽反应和暗影余波随精通提高。', bonus:{ procPct:0.38, corePayoffPct:0.32, specReactionPct:0.28, echoDmgPct:0.24, coreGainPct:0.10 } },
  },
  hunter:{
    bm:{ icon:'🐾', name:'兽群统御', desc:'精通强化兽群指挥: 召唤协击、临场强化、核心围猎和猎群余波随精通提高。', bonus:{ procPct:0.28, corePayoffPct:0.32, chainPayoffPct:0.26, echoDmgPct:0.26, supportPct:0.18 } },
    marks:{ icon:'🎯', name:'弱点测距', desc:'精通强化射击窗口: 标记反应、核心穿透、临场强化和奥术/物理余波随精通提高。', bonus:{ specReactionPct:0.34, corePayoffPct:0.36, procPct:0.26, reactionDmgPct:0.24, coreGainPct:0.10 } },
    survival:{ icon:'💣', name:'野火网络', desc:'精通强化生存陷阱: DOT 扩散、状态反应、核心野火和毒/火余波随精通提高。', bonus:{ dotSpreadPct:0.36, specReactionPct:0.32, corePayoffPct:0.28, reactionDotPct:0.28, echoDotPct:0.24 } },
  },
  shaman:{
    element:{ icon:'⛈️', name:'元素过载', desc:'精通强化元素导线: 过载反应、核心弹射、连段奖励和导电余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDmgPct:0.30, corePayoffPct:0.32, chainPayoffPct:0.24, echoDmgPct:0.20 } },
    enhancement:{ icon:'🌀', name:'风怒漩涡', desc:'精通强化增强节奏: 临场强化、姿态追击、核心风怒和导电余波随精通提高。', bonus:{ procPct:0.34, stancePct:0.28, corePayoffPct:0.30, echoDmgPct:0.22, resource:0.018 } },
    restoration:{ icon:'🌊', name:'潮汐回流', desc:'精通强化恢复潮汐: 治疗护盾联动、核心治疗、姿态和生命余波随精通提高。', bonus:{ supportPct:0.46, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
  },
  paladin:{
    holy:{ icon:'🌟', name:'道标折射', desc:'精通强化神圣道标: 治疗护盾联动、核心治疗、圣辉余波和临场强化随精通提高。', bonus:{ supportPct:0.44, corePayoffPct:0.24, procPct:0.18, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
    prot:{ icon:'🛡️', name:'奉献壁垒', desc:'精通强化防骑壁垒: 祝福护盾、姿态、核心反击和承伤减免随精通提高。', bonus:{ supportPct:0.38, stancePct:0.26, corePayoffPct:0.28, mechanicShieldPct:0.34, takenPct:0.10 } },
    ret:{ icon:'⚜️', name:'圣能清算', desc:'精通强化惩戒裁决: 核心收束、审判反应、连段奖励和圣辉余波随精通提高。', bonus:{ corePayoffPct:0.38, specReactionPct:0.30, chainPayoffPct:0.28, echoDmgPct:0.22, coreGainPct:0.10 } },
  },
  warlock:{
    affliction:{ icon:'💜', name:'痛苦账本', desc:'精通强化痛苦收割: DOT 扩散、持续反应、核心收割和暗影余波随精通提高。', bonus:{ dotSpreadPct:0.40, reactionDotPct:0.36, specReactionPct:0.34, corePayoffPct:0.28, echoDotPct:0.28 } },
    demonology:{ icon:'😈', name:'军团统御', desc:'精通强化恶魔军团: 召唤协击、临场强化、核心恶魔和护盾联动随精通提高。', bonus:{ procPct:0.30, corePayoffPct:0.32, chainPayoffPct:0.24, supportPct:0.22, echoDmgPct:0.20 } },
    destruction:{ icon:'🔥', name:'混乱余烬', desc:'精通强化毁灭裂隙: 核心混乱、DOT 扩散、火痕余波和临场强化随精通提高。', bonus:{ corePayoffPct:0.40, dotSpreadPct:0.30, echoDmgPct:0.26, procPct:0.24, reactionDmgPct:0.22 } },
  },
  druid:{
    balance:{ icon:'🌗', name:'星蚀轨道', desc:'精通强化日月循环: 核心星落、连段奖励、星痕反应和自然余波随精通提高。', bonus:{ corePayoffPct:0.34, chainPayoffPct:0.30, specReactionPct:0.28, echoDmgPct:0.22, dotSpreadPct:0.22 } },
    feral:{ icon:'🐾', name:'血爪猎杀', desc:'精通强化野性流血: 核心撕咬、DOT 扩散、临场强化和裂伤余波随精通提高。', bonus:{ corePayoffPct:0.36, dotSpreadPct:0.28, procPct:0.26, echoDotPct:0.24, specReactionPct:0.24 } },
    resto:{ icon:'🌿', name:'生命调和', desc:'精通强化恢复林地: 治疗护盾联动、核心治疗、姿态和生命余波随精通提高。', bonus:{ supportPct:0.48, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
  },
};
const SPEC_MASTERY_LABELS = {
  coreGainPct:'核心叠层',
  corePassivePct:'核心被动',
  corePayoffPct:'核心收束',
  chainPayoffPct:'连段奖励',
  specReactionPct:'专精反应',
  procPct:'临场强化',
  stancePct:'战斗法则',
  dotSpreadPct:'DOT扩散',
  supportPct:'治疗/护盾',
  echoDmgPct:'余波伤害',
  echoDotPct:'余波DOT',
  echoDurationPct:'余波持续',
  reactionDmgPct:'元素反应',
  reactionDotPct:'反应DOT',
  mechanicShieldPct:'机制护盾',
  echoResource:'余波返还',
  reactionResource:'反应返还',
};
function masterySpecType(){ return MASTERY_SPEC[state.specialization] || null; }
function masteryFor(type){ return masterySpecType()===type ? (state.hero.mastery||0) : 0; }
function masteryDmgMult(){ return 1 + masteryFor('dmgAmp')*MASTERY_TYPE.dmgAmp.per/100; }       // 输出伤害增幅
function currentSpecMasteryEngine(){
  if(typeof state === 'undefined' || !state) return null;
  return SPEC_MASTERY_ENGINE[state.cls]?.[state.specialization] || null;
}
function specMasteryEngineBonus(field){
  const p = currentSpecMasteryEngine();
  const mastery = state?.hero?.mastery || 0;
  if(!p || !p.bonus) return 0;
  if(p.bonus[field]) return mastery * p.bonus[field];
  const b = p.bonus;
  if(field === 'markDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.specReactionPct || 0, b.echoDmgPct || 0, b.procPct || 0) * 0.55;
  if(field === 'markDotPct') return mastery * Math.max(b.reactionDotPct || 0, b.echoDotPct || 0, b.dotSpreadPct || 0) * 0.55;
  if(field === 'markSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.55;
  if(field === 'markDurationPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0) * 0.45;
  if(field === 'markSpreadPct') return mastery * (b.dotSpreadPct || 0) * 0.45;
  if(field === 'markSplashPct') return mastery * Math.max(b.chainPayoffPct || 0, b.specReactionPct || 0) * 0.35;
  if(field === 'markResource') return mastery * (b.resource || 0);
  if(field === 'weaveDmgPct') return mastery * Math.max(b.chainPayoffPct || 0, b.procPct || 0, b.corePayoffPct || 0) * 0.45;
  if(field === 'weaveDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.45;
  if(field === 'weaveSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.45;
  if(field === 'weaveResource') return mastery * (b.resource || 0);
  if(field === 'rhythmDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.40;
  if(field === 'rhythmDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.40;
  if(field === 'rhythmSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.40;
  if(field === 'rhythmChargePct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.30;
  if(field === 'rhythmResource') return mastery * (b.resource || 0);
  if(field === 'controlDmgPct') return mastery * Math.max(b.specReactionPct || 0, b.corePayoffPct || 0, b.procPct || 0) * 0.42;
  if(field === 'controlSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.42;
  if(field === 'controlDurationPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0) * 0.38;
  if(field === 'controlResource') return mastery * (b.resource || 0);
  if(field === 'weaknessDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.procPct || 0, b.specReactionPct || 0) * 0.44;
  if(field === 'weaknessDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'weaknessSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'weaknessRevealPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'weaknessResource') return mastery * (b.resource || 0);
  if(field === 'prepDmgPct') return mastery * Math.max(b.chainPayoffPct || 0, b.corePayoffPct || 0, b.procPct || 0) * 0.46;
  if(field === 'prepDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.46;
  if(field === 'prepSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.46;
  if(field === 'prepGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.36;
  if(field === 'prepResource') return mastery * (b.resource || 0);
  if(field === 'overloadDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.43;
  if(field === 'overloadDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.43;
  if(field === 'overloadSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.43;
  if(field === 'overloadGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.32;
  if(field === 'overloadResource') return mastery * (b.resource || 0);
  if(field === 'resourceDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.procPct || 0, b.chainPayoffPct || 0) * 0.40;
  if(field === 'resourceDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.40;
  if(field === 'resourceSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.40;
  if(field === 'resourceGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.35;
  if(field === 'resourceReturn') return mastery * (b.resource || 0);
  if(field === 'harvestDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.45;
  if(field === 'harvestDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.45;
  if(field === 'harvestSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.45;
  if(field === 'harvestGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.35;
  if(field === 'harvestResource') return mastery * (b.resource || 0);
  if(field === 'pactDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.42;
  if(field === 'pactDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.42;
  if(field === 'pactSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.42;
  if(field === 'pactGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.32;
  if(field === 'pactResource') return mastery * (b.resource || 0);
  if(field === 'fieldDmgPct') return mastery * Math.max(b.specReactionPct || 0, b.chainPayoffPct || 0, b.corePayoffPct || 0) * 0.44;
  if(field === 'fieldDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'fieldSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'fieldGainPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0, b.procPct || 0) * 0.34;
  if(field === 'fieldResource') return mastery * (b.resource || 0);
  if(field === 'chargeDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.44;
  if(field === 'chargeDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'chargeSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'chargeGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'chargeResource') return mastery * (b.resource || 0);
  if(field === 'runeDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.specReactionPct || 0) * 0.44;
  if(field === 'runeDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'runeSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'runeGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'runeResource') return mastery * (b.resource || 0);
  return 0;
}
function masteryTakenMult(){ return 1 - Math.min(30, masteryFor('dr')*MASTERY_TYPE.dr.per + masteryFor('guardianEcho')*0.18 + specMasteryEngineBonus('takenPct'))/100; } // 受击减伤(封顶30%)
function masterySimpleFocus(p){
  const b = p?.bonus || {};
  if(b.takenPct) return '护盾、减伤和反击更强';
  if((b.supportPct || 0) >= 0.4 || (b.mechanicShieldPct || 0) >= 0.32) return '治疗、护盾和支援更强';
  if(b.dotSpreadPct || b.reactionDotPct || b.echoDotPct) return '持续伤害、扩散和引爆更强';
  if(b.procPct || b.stancePct || b.resource) return '爆发窗口、循环节奏和资源返还更强';
  if(b.corePayoffPct || b.chainPayoffPct || b.specReactionPct) return '核心技能、连段和收束爆发更强';
  return '本专精的核心玩法更强';
}
function masteryDescText(){
  const p = currentSpecMasteryEngine();
  if(p){
    return `${p.icon || '✦'} ${p.name}: ${masterySimpleFocus(p)}。`;
  }
  const n = state?.hero?.mastery || 0;
  const t=masterySpecType(); return t ? MASTERY_TYPE[t].fmt(n) : '未选择专精';
}
function masteryReactionMult(){ return 1 + masteryFor('reactionAmp')*MASTERY_TYPE.reactionAmp.per/100; }
function masteryEchoMult(){ return 1 + masteryFor('echoAmp')*MASTERY_TYPE.echoAmp.per/100 + masteryFor('guardianEcho')*MASTERY_TYPE.guardianEcho.per/100; }
function masterySupportEchoMult(){ return 1 + masteryFor('supportEcho')*MASTERY_TYPE.supportEcho.per/100 + masteryFor('guardianEcho')*0.35/100; }
function masteryEchoDurationMult(){ return 1 + masteryFor('echoAmp')*0.004 + masteryFor('supportEcho')*0.003; }
function masteryMechanicResourceBonus(){ return Math.floor((masteryFor('reactionAmp') + masteryFor('echoAmp')) / 18); }

function monsterFloatAnchor(mon){
  if(mon && mon._uid != null && typeof document !== 'undefined'){
    let iconEl = document.querySelector(`#mon-list [data-uid="${String(mon._uid).replace(/"/g, '\\"')}"] .m-emoji`);
    if(!iconEl && typeof renderMonList === 'function'){
      renderMonList();
      iconEl = document.querySelector(`#mon-list [data-uid="${String(mon._uid).replace(/"/g, '\\"')}"] .m-emoji`);
    }
    if(iconEl) return iconEl;
  }
  return $('mon-emoji');
}
function showMonsterFloat(mon, text, color, opts){ showFloat(monsterFloatAnchor(mon), text, color, opts); }
function pulseMonsterEl(mon, kind, duration){ if(typeof pulseCombatEl === 'function') pulseCombatEl(monsterFloatAnchor(mon), kind, duration); }
function normalizeSkillFxSchool(school){
  const safe = String(school || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  return /^(fire|frost|arcane|nature|shadow|holy|physical|heal|shield)$/.test(safe) ? safe : '';
}
function skillVisualSchool(skillKey, sk, actor){
  if(!sk) return 'physical';
  const explicitSchool = normalizeSkillFxSchool(sk.school);
  if(explicitSchool) return explicitSchool;
  if(sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  if(sk.type === 'buff' && /盾|护|壁|屏障|格挡|防御|守护|shield|barrier/i.test(`${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`)) return 'shield';
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''} ${sk.buff || ''}`.toLowerCase();
  if(/治疗|恢复|愈合|回春|生命绽放|活血|圣疗|heal|mend|renew|rejuvenation|lifebloom/.test(text)) return 'heal';
  if(/盾|护盾|屏障|壁垒|守护|格挡|防御|保护|shield|barrier|guard|ward|protection/.test(text) || sk.shieldPct) return 'shield';
  if(/惩击|圣言|圣光|圣火|神圣|审判|制裁|祝福|holy|smite|light|judgement|justice/.test(text)) return 'holy';
  if(/月火|星火|星涌|星辰|星落|月神|moonfire|starfire|starsurge|starfall/.test(text)) return 'arcane';
  if(/献祭|烧尽|混乱之箭|火球|炎爆|烈焰震击|凤凰|fire|flame|burn|ignite|immolate|incinerate|chaosbolt|pyro|meteor|wildfire|bomb/.test(text)) return 'fire';
  if(/火|炎|焰|灼|燃|熔|爆|炸弹|流星|陨石|龙息|野火/.test(text) || sk.dotSkill) return 'fire';
  if(/冰|霜|寒|雪|冻结|冰枪|冰风暴|凛风|frost|ice|freeze|blizzard|chill/.test(text) || sk.freeze) return 'frost';
  if(/奥术|奥能|法力|魔网|星|星辰|星落|时序|时间|相位|传送|折跃|arcane|mana|time|phase|star|warp/.test(text) || sk.manaDrain || sk.mirror) return 'arcane';
  if(/自然|闪电|雷|风暴|大地|治疗波|月火|阳炎|根须|毒|毒液|瘟毒|图腾|nature|storm|lightning|earth|wrath|poison|venom|totem/.test(text)) return 'nature';
  if(/暗影|虚空|死亡|邪|恶魔|痛苦|腐蚀|吸血|灵魂|恐惧|凋零|诅咒|末日|毁灭|处刑|禁令|敕令|点名|shadow|void|death|fel|soul|fear|decay|curse|doom/.test(text) || sk.fear || sk.soulLink || sk.soulDrain || sk.plague || sk.decay || sk.decay2) return 'shadow';
  if(/圣|光|神圣|审判|制裁|祝福|holy|light|judgement|justice/.test(text)) return 'holy';
  if(actor === 'boss' && (sk.threat === 'high' || sk.threat === 'extreme' || sk._empowered)) return 'shadow';
  if(/射击|瞄准|箭|斩|击|猛击|冲锋|撕咬|爪|刃|拳|踢|物理|shot|strike|slash|cleave|charge|bite|claw|kick/.test(text)) return 'physical';
  return 'physical';
}
function skillSupportVisualSchool(skillKey, sk, actor){
  if(!sk) return skillVisualSchool(skillKey, sk, actor);
  if(sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''} ${sk.buff || ''}`.toLowerCase();
  if(sk.shieldPct || /盾|护盾|屏障|壁垒|守护|格挡|防御|shield|barrier|guard|ward/.test(text)) return 'shield';
  if(sk.type === 'buff' || sk.type === 'support' || sk.type === 'summon' || sk.summonCount){
    const inferred = skillVisualSchool(skillKey, sk, actor);
    return inferred === 'physical' ? 'holy' : inferred;
  }
  return skillVisualSchool(skillKey, sk, actor);
}
function skillFxLayer(){
  if(typeof document === 'undefined' || document.hidden) return null;
  return $('float-layer') || $('stage');
}
function skillFxPoint(el){
  const stage = $('stage');
  if(!stage || !el) return null;
  const r = el.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  return { x:r.left - sr.left + r.width / 2, y:r.top - sr.top + r.height / 2, w:r.width, h:r.height };
}
function skillFxClass(school, extra){
  const safe = normalizeSkillFxSchool(school) || 'physical';
  return `${extra || ''} school-${safe}`.trim();
}
function skillFxActorClass(actor){
  const safe = String(actor || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  return safe ? ` actor-${safe}` : '';
}
function skillFxActiveCount(layer){
  if(!layer || !layer.querySelectorAll) return 0;
  return layer.querySelectorAll('.skill-cast-ring,.skill-fx-trail,.skill-fx-burst,.skill-fx-label,.skill-impact-tag').length;
}
function combatFxProfile(){
  const mode = typeof combatFxMode === 'function' ? combatFxMode() : 'standard';
  const mobile = typeof isMobilePerfMode === 'function' && isMobilePerfMode();
  if(mode === 'minimal') return { mode, cap:mobile ? 2 : 3, basicGap:220, basicCap:1 };
  if(mode === 'cinematic') return { mode, cap:mobile ? 8 : 16, basicGap:mobile ? 80 : 55, basicCap:mobile ? 4 : 7 };
  return { mode:'standard', cap:mobile ? 4 : 8, basicGap:mobile ? 150 : 120, basicCap:mobile ? 2 : 3 };
}
function skillFxShouldThrottle(layer, opts){
  if(opts?.force) return false;
  const profile = combatFxProfile();
  if(skillFxActiveCount(layer) < profile.cap) return false;
  return !(opts?.important || opts?.actor === 'boss' || opts?.pulse === 'crit' || opts?.pulse === 'danger');
}
function skillFxLabelText(sk){
  if(!sk) return '';
  const name = String(sk.name || '').trim();
  if(!name) return '';
  const icon = String(sk.icon || '').trim();
  return (icon ? icon : '') + name;
}
function skillImpactMeta(opts){
  const forcedTag = String(opts?.impactTag || '').trim();
  const forcedGrade = String(opts?.impactGrade || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  const amount = Math.max(0, Math.floor(opts?.amount || 0));
  const max = Math.max(1, Math.floor(opts?.targetMax || 0));
  const ratio = max > 0 ? amount / max : 0;
  let grade = forcedGrade || 'normal';
  let tag = forcedTag;
  if(!forcedGrade){
    if(opts?.actor === 'boss' && (opts?.empowered || opts?.threat === 'extreme' || ratio >= 0.20)) grade = 'danger';
    else if(opts?.crit) grade = ratio >= 0.16 ? 'huge' : 'crit';
    else if(ratio >= 0.22) grade = 'huge';
    else if(ratio >= 0.12) grade = 'heavy';
  }
  if(!tag){
    if(opts?.empowered) tag = '灭团技';
    else if(opts?.actor === 'boss' && (opts?.threat === 'high' || opts?.threat === 'extreme' || grade === 'danger')) tag = '高危';
    else if(grade === 'huge') tag = '重击';
    else if(grade === 'heavy') tag = '强击';
    else if(grade === 'crit') tag = '暴击';
  }
  return { grade, tag };
}
const _skillCastCueCooldown = {};
const _combatRecentSkillCasts = [];
const _combatRecentSkillCastCooldown = {};
function mergeCombatStatusText(prev, next){
  const a = String(prev || '').trim();
  const b = String(next || '').trim();
  if(!b) return a;
  if(!a) return b.slice(0, 18);
  const parts = a.split(/[、,，]/).map(x => x.trim()).filter(Boolean);
  if(!parts.includes(b)) parts.push(b);
  return parts.slice(0, 3).join('、').slice(0, 18);
}
function combatSkillStatusText(sk, target){
  if(!sk) return '';
  const parts = [];
  const add = txt => { if(txt && !parts.includes(txt)) parts.push(txt); };
  if(sk.freeze) add('冻结');
  if(sk.fear) add('恐惧');
  if(sk.stun) add('眩晕');
  if(sk.silence) add('沉默');
  if(sk.disarm) add('缴械');
  if(sk.slow) add('减速');
  if(sk.manaDrain && target !== 'companion') add('抽蓝');
  if(sk.brittle) add('易爆');
  if(sk.vulnerable || sk.sunder || sk.revenge) add('易伤');
  if(sk.weaken) add('虚弱');
  if(sk.cripple) add('残废');
  if(sk.decay || sk.decay2 || sk.wither) add('凋零');
  if(sk.dot || sk.dotSkill || sk.plague || sk.bleed) add('持续');
  if(sk.soulDrain) add('吸取');
  if(sk.soulLink) add('灵魂链');
  if(sk.bomb) add('炸弹');
  if(sk.summonCount) add('召唤');
  if(sk.shieldPct) add('护盾');
  return parts.slice(0, 3).join('、');
}
function combatSkillImpactTargetLabel(targetEl, sourceEl){
  if(!targetEl) return '';
  if(targetEl === sourceEl) return '自身';
  const id = targetEl.id || '';
  if(id === 'hero-emoji') return '主角';
  if(id === 'comp-mini') return '随从';
  if(id === 'mon-emoji' || targetEl.classList?.contains('m-emoji')) return '敌人';
  if(targetEl.closest?.('#mon-list')) return '敌人';
  return '';
}
function combatRecentSkillType(sk, school, actor){
  if(!sk) return 'skill';
  if(sk.type === 'heal' || school === 'heal' || sk.heal || sk.healPct) return 'heal';
  if(school === 'shield' || sk.shieldPct) return 'shield';
  if(sk.type === 'buff' || sk.type === 'support') return 'buff';
  if(sk.type === 'summon' || sk.summonCount) return 'summon';
  if(actor === 'boss' && (sk.threat === 'high' || sk.threat === 'extreme' || sk._empowered)) return 'danger';
  if(sk.type === 'dmg' || sk.mul) return 'dmg';
  return 'skill';
}
function recordCombatSkillCast(sk, opts){
  if(!sk || !sk.name) return;
  const now = Date.now();
  const actor = String(opts?.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
  const school = String(opts?.school || skillVisualSchool(opts?.skillKey, sk, actor)).replace(/[^a-z0-9_-]/gi, '') || 'physical';
  const key = actor + ':' + sk.name;
  if((_combatRecentSkillCastCooldown[key] || 0) > now) return;
  _combatRecentSkillCastCooldown[key] = now + (actor === 'boss' ? 420 : 650);
  _combatRecentSkillCasts.unshift({
    actor,
    school,
    type:combatRecentSkillType(sk, school, actor),
    threat:String(sk.threat || ''),
    interruptPolicy:String(sk.interruptPolicy || ''),
    empowered:!!sk._empowered,
    aoe:!!sk.aoe,
    icon:String(sk.icon || ''),
    name:String(sk.name || ''),
    hits:0,
    damage:0,
    heal:0,
    shield:0,
    taken:0,
    maxAmount:0,
    crits:0,
    target:'',
    status:'',
    impactTs:0,
    ts:now
  });
  _combatRecentSkillCasts.splice(5);
}
function recordCombatSkillImpact(sk, opts){
  if(!sk || !sk.name) return;
  const now = Date.now();
  const actor = String(opts?.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
  const school = String(opts?.school || skillVisualSchool(opts?.skillKey, sk, actor)).replace(/[^a-z0-9_-]/gi, '') || 'physical';
  const name = String(sk.name || '');
  let item = _combatRecentSkillCasts.find(x => x.actor === actor && x.school === school && x.name === name && now - (x.ts || 0) < 1300);
  if(!item){
    recordCombatSkillCast(sk, { actor, school, skillKey:opts?.skillKey });
    item = _combatRecentSkillCasts.find(x => x.actor === actor && x.school === school && x.name === name);
  }
  if(!item) return;
  item.hits = Math.min(99, (item.hits || 0) + 1);
  item.impactTs = now;
  if(opts?.target) item.target = String(opts.target).slice(0, 12);
  if(opts?.status) item.status = mergeCombatStatusText(item.status, opts.status);
  item.ts = Math.max(item.ts || 0, now - 120);
}
function recordCombatSkillAmount(actor, kind, skillLabel, amount, opts){
  amount = Math.max(0, Math.floor(amount || 0));
  const name = String(skillLabel || '').trim();
  if(!name || amount <= 0) return;
  const now = Date.now();
  const safeActor = String(actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
  const safeKind = String(kind || 'damage').replace(/[^a-z0-9_-]/gi, '') || 'damage';
  const school = normalizeSkillFxSchool(opts?.school) || (safeKind === 'heal' ? 'heal' : safeKind === 'shield' ? 'shield' : (safeActor === 'boss' ? 'shadow' : 'physical'));
  let item = _combatRecentSkillCasts.find(x => x.actor === safeActor && x.name === name && now - (x.ts || 0) < 2400);
  if(!item && opts?.force){
    const fake = { name, icon:opts?.icon || '', type:safeKind === 'heal' ? 'heal' : safeKind === 'shield' ? 'buff' : 'dmg', school, threat:opts?.threat || '' };
    recordCombatSkillCast(fake, { actor:safeActor, school });
    item = _combatRecentSkillCasts.find(x => x.actor === safeActor && x.name === name);
  }
  if(!item) return;
  if(safeKind === 'heal'){
    item.heal = (item.heal || 0) + amount;
    item.type = 'heal';
  }else if(safeKind === 'shield'){
    item.shield = (item.shield || 0) + amount;
    if(item.type !== 'heal') item.type = 'shield';
  }else if(safeKind === 'taken'){
    item.taken = (item.taken || 0) + amount;
    item.damage = (item.damage || 0) + amount;
    if(safeActor === 'boss') item.type = 'danger';
  }else{
    item.damage = (item.damage || 0) + amount;
    if(item.type === 'skill') item.type = 'dmg';
  }
  if(opts?.crit) item.crits = (item.crits || 0) + 1;
  item.maxAmount = Math.max(item.maxAmount || 0, amount);
  if(opts?.target) item.target = String(opts.target).slice(0, 12);
  if(opts?.status) item.status = mergeCombatStatusText(item.status, opts.status);
  item.ts = now;
}
function recordCombatSkillStatus(actor, skillLabel, status, opts){
  const name = String(skillLabel || '').trim();
  const statusText = String(status || '').trim();
  if(!name || !statusText) return;
  const now = Date.now();
  const safeActor = String(actor || 'enemy').replace(/[^a-z0-9_-]/gi, '') || 'enemy';
  const school = normalizeSkillFxSchool(opts?.school) || (safeActor === 'boss' ? 'shadow' : 'physical');
  let item = _combatRecentSkillCasts.find(x => x.actor === safeActor && x.name === name && now - (x.ts || 0) < 2400);
  if(!item && opts?.force){
    const fake = { name, icon:opts?.icon || '', type:opts?.type || (safeActor === 'boss' ? 'danger' : 'skill'), school, threat:opts?.threat || '' };
    recordCombatSkillCast(fake, { actor:safeActor, school });
    item = _combatRecentSkillCasts.find(x => x.actor === safeActor && x.name === name);
  }
  if(!item) return;
  item.status = mergeCombatStatusText(item.status, statusText);
  if(opts?.target) item.target = String(opts.target).slice(0, 12);
  if(safeActor === 'boss' && item.type === 'skill') item.type = 'danger';
  item.ts = now;
}
function combatRecentSkillCasts(){
  return _combatRecentSkillCasts.slice();
}
function combatSkillCue(sk, opts){
  if(typeof document === 'undefined' || document.hidden || opts?.cue === false || !sk) return;
  if(typeof combatCueLanePush !== 'function') return;
  const name = String(sk.name || '').trim();
  if(!name) return;
  const actor = String(opts?.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
  const school = String(opts?.school || skillVisualSchool(opts?.skillKey, sk, actor)).replace(/[^a-z0-9_-]/gi, '') || 'physical';
  const type = sk.type === 'heal' ? 'heal' : (skillSupportVisualSchool(opts?.skillKey, sk, actor) === 'shield' ? 'shield' : '');
  const kind = opts?.kind || (actor === 'boss' ? 'danger' : type || actor);
  const now = Date.now();
  const key = actor + ':' + name + ':' + kind;
  const gap = actor === 'boss' ? 520 : actor === 'companion' ? 1150 : 850;
  if((_skillCastCueCooldown[key] || 0) > now) return;
  _skillCastCueCooldown[key] = now + gap;
  const titleMap = { hero:'主角释放', companion:'随从释放', boss:'首领施放' };
  const schoolNames = { fire:'火焰', frost:'冰霜', arcane:'奥术', nature:'自然', shadow:'暗影', holy:'神圣', heal:'治疗', shield:'护盾', physical:'物理' };
  const schoolText = !['physical','heal','shield'].includes(school) ? (' · ' + (schoolNames[school] || school)) : '';
  const detail = (sk.icon || '') + name + schoolText;
  combatCueLanePush(titleMap[actor] || '技能释放', detail, kind);
  if(actor === 'boss' && (sk.threat === 'high' || sk.threat === 'extreme' || sk._empowered)){
    combatCueLanePush('危险技能', detail, 'boss');
  }
  recordCombatSkillCast(sk, { actor:opts?.actor, school, skillKey:opts?.skillKey });
}
function skillButtonEl(skillKey){
  if(typeof document === 'undefined' || !skillKey) return null;
  const buttons = document.querySelectorAll('.skill-btn[data-skill]');
  for(const btn of buttons){
    if(btn?.dataset?.skill === skillKey) return btn;
  }
  return null;
}
const SKILL_BUTTON_SCHOOL_CLASSES = ['school-fire','school-frost','school-arcane','school-nature','school-shadow','school-holy','school-physical','school-heal','school-shield'];
function skillButtonResultLabel(sk, school){
  if(!sk) return '释放';
  if(sk.type === 'interrupt' || sk.interruptCast) return '打断';
  if(sk.type === 'heal' || school === 'heal' || sk.heal || sk.healPct) return '治疗';
  if(school === 'shield' || sk.shieldPct || /盾|护盾|壁垒|守护|防御|shield|barrier/i.test(`${sk.name || ''} ${sk.desc || ''}`)) return '护盾';
  if(sk.type === 'summon' || sk.summonCount) return '召唤';
  if(sk.type === 'buff' || sk.type === 'support') return '增益';
  if(sk.aoe) return '范围';
  if(sk.consumeRage || sk.alwaysCrit || sk.mul >= 4) return '爆发';
  if(sk.stun || sk.slow || sk.freeze || sk.fear || sk.silence || sk.disarm) return '控制';
  if(sk.dot || sk.dotSkill || sk.plague || sk.bleed) return '持续';
  return '命中';
}
function showSkillButtonCastFx(skillKey, sk, opts){
  if(typeof document === 'undefined' || document.hidden || !skillKey) return;
  const btn = skillButtonEl(skillKey);
  if(!btn) return;
  const school = String(opts?.school || skillVisualSchool(skillKey, sk, 'hero')).replace(/[^a-z0-9_-]/gi, '') || 'physical';
  const label = opts?.label || skillButtonResultLabel(sk, school);
  btn.classList.remove('skill-cast-success', ...SKILL_BUTTON_SCHOOL_CLASSES);
  btn.querySelectorAll('.skill-result-badge').forEach(x => x.remove());
  void btn.offsetWidth;
  btn.classList.add('skill-cast-success', `school-${school}`);
  const badge = document.createElement('em');
  badge.className = `skill-result-badge school-${school}`;
  badge.textContent = label;
  badge.title = `${sk?.name || '技能'}: ${label}`;
  btn.appendChild(badge);
  setTimeout(() => {
    const b = skillButtonEl(skillKey);
    if(b){
      b.classList.remove('skill-cast-success', ...SKILL_BUTTON_SCHOOL_CLASSES);
      b.querySelectorAll('.skill-result-badge').forEach(x => x.remove());
    }
  }, opts?.duration || 620);
}
function showSkillDeniedFx(skillKey, reason, opts){
  if(typeof document === 'undefined' || document.hidden) return;
  const btn = skillButtonEl(skillKey);
  const kind = String(reason || 'locked').replace(/[^a-z0-9_-]/gi, '') || 'locked';
  const labelMap = {
    cooldown:'冷却中',
    resource:'资源不足',
    locked:'未解锁',
    spec:'专精不符',
    summon:'召唤已满',
    silence:'被沉默'
  };
  const label = opts?.label || labelMap[kind] || '不能用';
  const color = kind === 'resource' ? '#fca5a5' : kind === 'cooldown' ? '#fbbf24' : '#c4b5fd';
  if(btn){
    btn.classList.remove('skill-denied', 'skill-denied-resource', 'skill-denied-cooldown', 'skill-denied-locked', 'skill-denied-spec', 'skill-denied-summon', 'skill-denied-silence');
    void btn.offsetWidth;
    btn.classList.add('skill-denied', `skill-denied-${kind}`);
    showFloat(btn, label, color, { variant:'bad', scale:.92, dy:-22 });
    setTimeout(() => {
      const b = skillButtonEl(skillKey);
      if(b) b.classList.remove('skill-denied', `skill-denied-${kind}`);
    }, 520);
  }
  if(kind === 'resource'){
    const wrap = $('b-mp-wrap');
    if(wrap){
      wrap.classList.remove('resource-denied-flash');
      void wrap.offsetWidth;
      wrap.classList.add('resource-denied-flash');
      showFloat(wrap, label, color, { variant:'bad', scale:.95, dy:-18 });
      setTimeout(() => { const w = $('b-mp-wrap'); if(w) w.classList.remove('resource-denied-flash'); }, 620);
    }
  }else if(btn && kind === 'cooldown'){
    const overlay = btn.querySelector('.cd-overlay');
    if(overlay){
      overlay.classList.remove('cd-denied-flash');
      void overlay.offsetWidth;
      overlay.classList.add('cd-denied-flash');
      setTimeout(() => overlay.classList.remove('cd-denied-flash'), 620);
    }
  }
}
let _lastBasicAttackFxTs = 0;
let _activeBasicAttackFx = 0;
function showBasicAttackFx(sourceEl, targetEl, opts){
  const layer = skillFxLayer();
  const a = skillFxPoint(sourceEl);
  const b = skillFxPoint(targetEl);
  if(!layer || !a || !b) return;
  const now = Date.now();
  const important = !!(opts?.crit || opts?.dangerous);
  const profile = combatFxProfile();
  const mobile = typeof isMobilePerfMode === 'function' && isMobilePerfMode();
  /* 特效精简: 普攻轨迹/火花仅在华丽档保留, 标准/精简档由伤害飘字承载 */
  if(profile.mode !== 'cinematic') return;
  if(!opts?.force && now - _lastBasicAttackFxTs < (important ? Math.min(90, profile.basicGap) : profile.basicGap)) return;
  if(_activeBasicAttackFx >= (important ? profile.basicCap + 1 : profile.basicCap)) return;
  _lastBasicAttackFxTs = now;
  const actor = String(opts?.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.max(14, Math.sqrt(dx * dx + dy * dy));
  const scale = Math.max(.72, Math.min(1.35, opts?.scale || 1));
  const duration = Math.max(220, opts?.duration || (important ? 360 : 280));
  const angle = Math.atan2(dy, dx);
  const trail = document.createElement('div');
  trail.className = `basic-attack-trail basic-attack-${actor}${opts?.crit ? ' crit' : ''}${opts?.dangerous ? ' dangerous' : ''}`;
  trail.style.left = a.x + 'px';
  trail.style.top = a.y + 'px';
  trail.style.width = Math.min(dist, mobile ? 92 : 132) + 'px';
  trail.style.transform = `rotate(${angle}rad) scaleY(${scale})`;
  trail.style.setProperty('--basic-attack-duration', duration + 'ms');
  layer.appendChild(trail);
  let spark = null;
  if(important || profile.mode === 'cinematic'){
    spark = document.createElement('div');
    spark.className = `basic-attack-spark basic-attack-${actor}${opts?.crit ? ' crit' : ''}${opts?.dangerous ? ' dangerous' : ''}`;
    const size = Math.round((important ? 24 : 18) * scale);
    spark.style.left = (b.x - size / 2) + 'px';
    spark.style.top = (b.y - size / 2) + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';
    spark.style.setProperty('--basic-attack-duration', duration + 'ms');
    spark.style.setProperty('--basic-attack-angle', (angle * 180 / Math.PI) + 'deg');
    layer.appendChild(spark);
  }
  _activeBasicAttackFx++;
  setTimeout(() => {
    trail.remove();
    if(spark) spark.remove();
    _activeBasicAttackFx = Math.max(0, _activeBasicAttackFx - 1);
  }, duration + 90);
}
function showSkillCastFx(sourceEl, sk, opts){
  const layer = skillFxLayer();
  const p = skillFxPoint(sourceEl);
  if(!layer || !p) return;
  const school = opts?.school || skillVisualSchool(opts?.skillKey, sk, opts?.actor);
  const profile = combatFxProfile();
  const important = opts?.important || opts?.actor === 'boss' || sk?.threat === 'high' || sk?.threat === 'extreme' || sk?._empowered;
  /* 特效精简: 施法光环/技能名闪光仅在华丽档保留, 标准/精简档由技能链行与日志承载 */
  if(profile.mode !== 'cinematic'){
    combatSkillCue(sk, { actor:opts?.actor, school, skillKey:opts?.skillKey, cue:opts?.cue, kind:opts?.cueKind });
    return;
  }
  if(skillFxShouldThrottle(layer, opts)){
    combatSkillCue(sk, { actor:opts?.actor, school, skillKey:opts?.skillKey, cue:opts?.cue, kind:opts?.cueKind });
    if(typeof pulseCombatEl === 'function') pulseCombatEl(sourceEl, opts?.pulse || (opts?.actor === 'boss' ? 'bosscast' : 'artifact'), opts?.pulseDuration || 220);
    return;
  }
  const size = opts?.size || (opts?.small ? 26 : (profile.mode === 'cinematic' ? 42 : 34));
  const ring = document.createElement('div');
  ring.className = skillFxClass(school, 'skill-cast-ring') + skillFxActorClass(opts?.actor);
  ring.style.left = (p.x - size / 2) + 'px';
  ring.style.top = (p.y - size / 2) + 'px';
  ring.style.width = size + 'px';
  ring.style.height = size + 'px';
  ring.style.setProperty('--skill-fx-duration', (opts?.duration || 420) + 'ms');
  layer.appendChild(ring);
  const labelText = opts?.label === false || (profile.mode !== 'cinematic' && !important) ? '' : (opts?.label || skillFxLabelText(sk));
  if(labelText){
    const label = document.createElement('div');
    const actor = String(opts?.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
    label.className = skillFxClass(school, `skill-fx-label actor-${actor}`);
    label.textContent = labelText;
    label.style.left = p.x + 'px';
    label.style.top = (p.y - size * 0.72 - 16) + 'px';
    label.style.setProperty('--skill-fx-duration', (opts?.labelDuration || opts?.duration || 520) + 'ms');
    layer.appendChild(label);
    setTimeout(() => label.remove(), opts?.labelDuration || opts?.duration || 520);
  }
  combatSkillCue(sk, { actor:opts?.actor, school, skillKey:opts?.skillKey, cue:opts?.cue, kind:opts?.cueKind });
  if(typeof pulseCombatEl === 'function') pulseCombatEl(sourceEl, opts?.pulse || (opts?.actor === 'boss' ? 'bosscast' : 'artifact'), opts?.pulseDuration || 220);
  setTimeout(() => ring.remove(), opts?.duration || 420);
}
function showSkillImpactFx(sourceEl, targetEl, sk, opts){
  const layer = skillFxLayer();
  const a = skillFxPoint(sourceEl);
  const b = skillFxPoint(targetEl);
  if(!layer || !a || !b) return;
  const school = opts?.school || skillVisualSchool(opts?.skillKey, sk, opts?.actor);
  const scale = opts?.scale || 1;
  const impact = skillImpactMeta(opts);
  const profile = combatFxProfile();
  const important = opts?.important || opts?.actor === 'boss' || opts?.pulse === 'danger' || impact.grade === 'danger' || impact.grade === 'huge';
  if(opts?.record !== false) recordCombatSkillImpact(sk, {
    actor:opts?.actor,
    school,
    skillKey:opts?.skillKey,
    target:opts?.target || combatSkillImpactTargetLabel(targetEl, sourceEl)
  });
  /* 特效精简: 技能轨迹/爆点/打击斩仅在华丽档保留, 标准/精简档保留伤害飘字与技能链行 */
  if(profile.mode !== 'cinematic') return;
  if(skillFxShouldThrottle(layer, opts)){
    if(typeof pulseCombatEl === 'function') pulseCombatEl(targetEl, opts?.pulse || (opts?.actor === 'boss' ? 'danger' : 'hit'), opts?.pulseDuration || 220);
    return;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.max(12, Math.sqrt(dx * dx + dy * dy));
  if(opts?.trail !== false && dist > 18 && (profile.mode === 'cinematic' || important)){
    const trail = document.createElement('div');
    trail.className = skillFxClass(school, 'skill-fx-trail') + skillFxActorClass(opts?.actor);
    trail.style.left = a.x + 'px';
    trail.style.top = a.y + 'px';
    trail.style.width = dist + 'px';
    trail.style.transform = `rotate(${Math.atan2(dy, dx)}rad) scaleY(${Math.max(0.65, Math.min(1.2, scale))})`;
    trail.style.setProperty('--skill-fx-duration', (opts?.duration || 520) + 'ms');
    layer.appendChild(trail);
    setTimeout(() => trail.remove(), opts?.duration || 520);
  }
  const burst = document.createElement('div');
  burst.className = skillFxClass(school, `skill-fx-burst impact-${impact.grade || 'normal'}`) + skillFxActorClass(opts?.actor);
  const size = Math.round((opts?.burstSize || (profile.mode === 'cinematic' ? 34 : 28)) * scale);
  burst.style.left = (b.x - size / 2) + 'px';
  burst.style.top = (b.y - size / 2) + 'px';
  burst.style.width = size + 'px';
  burst.style.height = size + 'px';
  burst.style.setProperty('--skill-fx-duration', (opts?.duration || 560) + 'ms');
  layer.appendChild(burst);
  if(impact.tag && opts?.tag !== false && (profile.mode === 'cinematic' || important)){
    const tag = document.createElement('div');
    tag.className = skillFxClass(school, `skill-impact-tag impact-${impact.grade || 'normal'}`) + skillFxActorClass(opts?.actor);
    tag.textContent = impact.tag;
    tag.style.left = b.x + 'px';
    tag.style.top = (b.y - size * 0.72 - 12) + 'px';
    tag.style.setProperty('--skill-fx-duration', (opts?.tagDuration || opts?.duration || 560) + 'ms');
    layer.appendChild(tag);
    setTimeout(() => tag.remove(), opts?.tagDuration || opts?.duration || 560);
  }
  if(typeof showCombatHitSlam === 'function' && (profile.mode === 'cinematic' || impact.grade === 'danger' || opts?.actor === 'boss')) showCombatHitSlam(targetEl, school, {
    school,
    force:true,
    important:opts?.actor === 'boss' || opts?.pulse === 'crit' || impact.grade === 'huge' || impact.grade === 'danger',
    duration:opts?.duration || 560,
    scale:impact.grade === 'huge' || impact.grade === 'danger' ? Math.min(1.45, scale * 1.08) : scale
  });
  skillImpactStageFx(targetEl, school, impact, opts);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(targetEl, opts?.pulse || (opts?.actor === 'boss' ? 'danger' : 'hit'), opts?.pulseDuration || 220);
  setTimeout(() => burst.remove(), opts?.duration || 560);
}
function showCombatHitSlam(targetEl, kind, opts){
  if(!targetEl || typeof document === 'undefined' || document.hidden) return;
  const layer = skillFxLayer();
  const p = skillFxPoint(targetEl);
  if(!layer || !p) return;
  const safeKind = String(kind || 'hit').replace(/[^a-z0-9_-]/gi, '') || 'hit';
  const profile = combatFxProfile();
  /* 特效精简: 打击斩闪光仅在华丽档保留 */
  if(profile.mode !== 'cinematic') return;
  const school = normalizeSkillFxSchool(opts?.school || safeKind);
  const scale = Math.max(.72, Math.min(1.45, opts?.scale || 1));
  const important = !!opts?.important || safeKind === 'danger' || safeKind === 'boss' || safeKind === 'crit';
  const mobile = typeof isMobilePerfMode === 'function' && isMobilePerfMode();
  const width = Math.round(Math.max(42, Math.min(mobile ? 96 : 138, Math.max(p.w, p.h) * (important ? 1.75 : 1.45) * scale)));
  const height = Math.round(Math.max(20, Math.min(58, Math.max(p.w, p.h) * (important ? .68 : .52) * scale)));
  const angle = typeof opts?.angle === 'number' ? opts.angle : (safeKind === 'crit' ? -14 : safeKind === 'danger' || safeKind === 'boss' ? 9 : -8);
  const el = document.createElement('div');
  el.className = `impact-slam impact-slam-${safeKind}${school ? ' school-' + school : ''}`;
  el.style.left = (p.x - width / 2) + 'px';
  el.style.top = (p.y - height / 2) + 'px';
  el.style.width = width + 'px';
  el.style.height = height + 'px';
  el.style.setProperty('--impact-slam-angle', angle + 'deg');
  el.style.setProperty('--impact-slam-duration', (opts?.duration || (important ? 430 : 340)) + 'ms');
  layer.appendChild(el);
  setTimeout(() => el.remove(), (opts?.duration || (important ? 430 : 340)) + 90);
}
function showSkillSelfFx(sourceEl, sk, opts){
  /* 特效精简: 施法光环/粒子已移除, 技能信息由战斗日志与技能链行承载 */
  return;
  if(!sourceEl) return;
  const school = opts?.school || skillSupportVisualSchool(opts?.skillKey, sk, opts?.actor);
  showSkillImpactFx(sourceEl, sourceEl, sk, Object.assign({
    trail:false,
    school,
    scale:opts?.small ? 0.72 : 0.9,
    burstSize:opts?.small ? 28 : 36,
    pulse:school === 'heal' ? 'heal' : school === 'shield' ? 'shield' : 'artifact',
    duration:opts?.duration || 520
  }, opts || {}));
}
function showMonsterDeathFx(mon){
  if(!mon || mon._deathFxShown || typeof document === 'undefined' || document.hidden) return;
  const profile = combatFxProfile();
  const boss = !!(mon.isBoss || mon.isWorldBoss || mon._isRaid || mon._isEpicRaid);
  const elite = boss || !!(mon.isRareElite || mon._roomReward || mon._bossTacticReward || mon._bossWeakpointReward);
  /* 特效精简: 死亡碎裂特效仅在华丽档保留 */
  if(profile.mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const anchor = monsterFloatAnchor(mon);
  const p = skillFxPoint(anchor);
  if(!layer || !p) return;
  mon._deathFxShown = true;
  const size = Math.round(Math.max(42, Math.min(132, Math.max(p.w, p.h) + (boss ? 82 : elite ? 54 : 34))));
  const el = document.createElement('div');
  el.className = `monster-death-fx ${boss ? 'boss' : elite ? 'elite' : 'trash'}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  for(let i=0;i<(boss ? 10 : elite ? 8 : 6);i++){
    const shard = document.createElement('span');
    shard.style.setProperty('--death-shard-angle', (i * (360 / (boss ? 10 : elite ? 8 : 6)) + (boss ? 9 : 0)) + 'deg');
    shard.style.setProperty('--death-shard-distance', Math.round(size * (boss ? 0.48 : elite ? 0.40 : 0.32)) + 'px');
    el.appendChild(shard);
  }
  layer.appendChild(el);
  if(boss){
    if(typeof stageShakeFx === 'function') stageShakeFx();
    if(typeof stageFlashFx === 'function') stageFlashFx('boss');
  }
  setTimeout(() => el.remove(), boss ? 980 : elite ? 820 : 680);
}
function showManualFocusFx(mon){
  if(!mon || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 集火光环仅在华丽档保留, 集火飘字保留 */
  if(combatFxProfile().mode !== 'cinematic'){
    showMonsterFloat(mon, '🎯集火', '#facc15', { variant:'status', scale:1.06, important:true });
    return;
  }
  const layer = skillFxLayer();
  const anchor = monsterFloatAnchor(mon);
  const p = skillFxPoint(anchor);
  if(!layer || !p) return;
  const size = Math.round(Math.max(46, Math.min(116, Math.max(p.w, p.h) + (mon.isBoss ? 46 : 30))));
  const el = document.createElement('div');
  el.className = `manual-focus-fx${mon.isBoss ? ' boss' : ''}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const tag = document.createElement('b');
  tag.textContent = '集火';
  el.appendChild(tag);
  layer.appendChild(el);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(anchor, mon.isBoss ? 'crit' : 'artifact', 320);
  showMonsterFloat(mon, '🎯集火', '#facc15', { variant:'status', scale:1.06, important:true });
  setTimeout(() => el.remove(), mon.isBoss ? 980 : 820);
}
const _guardianFxCooldown = {};
function showGuardianTriggerFx(targetEl, kind, amount, opts){
  if(!targetEl || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 护盾/治疗光环仅在华丽档保留, 数值由飘字承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  amount = Math.max(0, Math.floor(amount || 0));
  const max = Math.max(1, opts?.max || state.hero?.hpMax || 1);
  const important = !!opts?.important || amount >= max * 0.08;
  if(opts?.quiet && !important && amount < max * 0.05) return;
  if(!important && amount < max * 0.025) return;
  const key = `${kind || 'guard'}:${opts?.target || targetEl.id || 'target'}`;
  const now = Date.now();
  const gap = important ? 240 : 520;
  if((_guardianFxCooldown[key] || 0) > now) return;
  _guardianFxCooldown[key] = now + gap;
  const layer = skillFxLayer();
  const p = skillFxPoint(targetEl);
  if(!layer || !p) return;
  const safeKind = String(kind || 'guard').replace(/[^a-z0-9_-]/gi, '') || 'guard';
  const size = Math.round(Math.max(42, Math.min(112, Math.max(p.w, p.h) + (important ? 44 : 30))));
  const el = document.createElement('div');
  el.className = `guardian-trigger-fx guardian-${safeKind}${important ? ' important' : ''}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const tag = document.createElement('b');
  tag.textContent = opts?.label || (safeKind === 'heal' ? '治疗' : '护盾');
  el.appendChild(tag);
  layer.appendChild(el);
  setTimeout(() => el.remove(), important ? 980 : 760);
}
const _defenseOutcomeFxCooldown = {};
function showDefenseOutcomeFx(targetEl, kind, opts){
  if(!targetEl || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 闪避/吸收/重击光环仅在华丽档保留, 数值由飘字承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const safeKind = String(kind || 'hit').replace(/[^a-z0-9_-]/gi, '') || 'hit';
  const amount = Math.max(0, Math.floor(opts?.amount || 0));
  const max = Math.max(1, opts?.max || state.hero?.hpMax || 1);
  const important = !!opts?.important || safeKind === 'dodge' || safeKind === 'absorb' || safeKind === 'danger' || amount >= max * 0.12;
  if(opts?.quiet && !important) return;
  if(safeKind === 'hit' && !important) return;
  const key = `${safeKind}:${opts?.target || targetEl.id || 'target'}`;
  const now = Date.now();
  const gap = safeKind === 'danger' ? 260 : safeKind === 'dodge' ? 420 : 560;
  if((_defenseOutcomeFxCooldown[key] || 0) > now) return;
  _defenseOutcomeFxCooldown[key] = now + gap;
  const layer = skillFxLayer();
  const p = skillFxPoint(targetEl);
  if(!layer || !p) return;
  const size = Math.round(Math.max(42, Math.min(124, Math.max(p.w, p.h) + (important ? 48 : 32))));
  const el = document.createElement('div');
  el.className = `defense-outcome-fx defense-${safeKind}${important ? ' important' : ''}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  if(opts?.sourceEl){
    const sp = skillFxPoint(opts.sourceEl);
    if(sp){
      const angle = Math.atan2(p.y - sp.y, p.x - sp.x) * 180 / Math.PI;
      el.style.setProperty('--defense-angle', angle + 'deg');
    }
  }
  const tag = document.createElement('b');
  tag.textContent = opts?.label || (safeKind === 'dodge' ? '闪避' : safeKind === 'absorb' ? '吸收' : '重击');
  el.appendChild(tag);
  layer.appendChild(el);
  setTimeout(() => el.remove(), safeKind === 'danger' ? 680 : 760);
}
const _statusSigilFxCooldown = {};
function statusSigilMeta(key, opts){
  const text = String(key || '');
  const monsterMeta = (typeof MONSTER_STATE_META === 'object' && MONSTER_STATE_META[text]) || null;
  const debuffMeta = (typeof DEBUFF_FX === 'object' && DEBUFF_FX[text]) || null;
  const meta = opts?.meta || monsterMeta || debuffMeta || {};
  let kind = opts?.kind || text || 'control';
  if(/burn|dot|poison|bleed|fever|trauma|void|doom|decay/i.test(text)) kind = 'dot';
  else if(/brittle/i.test(text)) kind = 'brittle';
  else if(/root|bind/i.test(text)) kind = 'rooted';
  else if(/freeze|frozen|frost|chill|slow/i.test(text)) kind = 'freeze';
  else if(/silence|disarm|fear|stun|cripple/i.test(text)) kind = text.includes('silence') ? 'silence' : 'control';
  else if(/sunder|vulnerable|exposed|marked|judged|hunt|brand/i.test(text)) kind = 'vulnerable';
  return {
    kind,
    icon: opts?.icon || meta.icon || (kind === 'dot' ? '☠️' : kind === 'freeze' ? '🧊' : kind === 'silence' ? '🔇' : kind === 'vulnerable' ? '🩸' : kind === 'rooted' ? '🌿' : kind === 'brittle' ? '💥' : '✦'),
    label: opts?.label || meta.name || (kind === 'dot' ? '持续' : kind === 'freeze' ? '冻结' : kind === 'silence' ? '沉默' : kind === 'vulnerable' ? '破绽' : kind === 'rooted' ? '束缚' : kind === 'brittle' ? '易爆' : '控制')
  };
}
function showStatusSigilFx(targetEl, key, opts){
  if(!targetEl || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 状态符文闪光仅在华丽档保留, 状态保留在目标行的减益图标里 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const meta = statusSigilMeta(key, opts);
  const target = opts?.target || targetEl.id || 'target';
  const throttleKey = `${target}:${key || meta.kind}`;
  const now = Date.now();
  const gap = opts?.important ? 360 : 650;
  if((_statusSigilFxCooldown[throttleKey] || 0) > now) return;
  _statusSigilFxCooldown[throttleKey] = now + gap;
  const layer = skillFxLayer();
  const p = skillFxPoint(targetEl);
  if(!layer || !p) return;
  const size = Math.round(Math.max(36, Math.min(94, Math.max(p.w, p.h) + (opts?.important ? 36 : 24))));
  const safeKind = String(meta.kind || 'control').replace(/[^a-z0-9_-]/gi, '') || 'control';
  const el = document.createElement('div');
  el.className = `status-sigil status-sigil-${safeKind}${opts?.important ? ' important' : ''}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const span = document.createElement('span');
  span.textContent = String(meta.icon || '✦').slice(0, 3);
  span.title = meta.label || '';
  el.appendChild(span);
  layer.appendChild(el);
  setTimeout(() => el.remove(), opts?.important ? 820 : 660);
}
const _specProcFxCooldown = {};
function showSpecProcFx(targetEl, proc, mode, opts){
  if(!targetEl || !proc || typeof document === 'undefined' || document.hidden) return;
  const safeMode = String(mode || 'ready').replace(/[^a-z0-9_-]/gi, '') || 'ready';
  const key = `${safeMode}:${proc.key || proc.name || 'proc'}:${opts?.target || targetEl.id || 'hero'}`;
  const now = Date.now();
  if((_specProcFxCooldown[key] || 0) > now) return;
  _specProcFxCooldown[key] = now + (safeMode === 'release' ? 420 : 760);
  /* 特效精简: 专属强化闪光仅在华丽档保留, 信息由飘字/增益图标/日志承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const p = skillFxPoint(targetEl);
  if(!layer || !p) return;
  const size = Math.round(Math.max(48, Math.min(122, Math.max(p.w, p.h) + (safeMode === 'release' ? 54 : 42))));
  const el = document.createElement('div');
  el.className = `spec-proc-fx spec-proc-${safeMode}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const label = document.createElement('b');
  label.textContent = safeMode === 'release' ? '释放' : '强化';
  el.appendChild(label);
  const icon = document.createElement('i');
  icon.textContent = proc.icon || '✦';
  el.appendChild(icon);
  for(let i=0;i<6;i++){
    const spark = document.createElement('span');
    spark.style.setProperty('--spec-proc-angle', (i * 60 + (safeMode === 'release' ? 22 : 0)) + 'deg');
    el.appendChild(spark);
  }
  layer.appendChild(el);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(targetEl, safeMode === 'release' ? 'crit' : 'artifact', safeMode === 'release' ? 340 : 280);
  setTimeout(() => el.remove(), safeMode === 'release' ? 860 : 760);
}
const _companionSpecialFxCooldown = {};
function companionSpecialFxType(spec){
  const type = spec?.type || '';
  if(type === 'guard' || type === 'barrier' || type === 'cleanse' || type === 'rescue') return 'guard';
  if(type === 'control' || type === 'tempo') return 'control';
  if(type === 'dot') return 'dot';
  if(type === 'execute') return 'execute';
  if(type === 'summon') return 'summon';
  if(type === 'aoe') return 'aoe';
  if(type === 'mark') return 'mark';
  return 'special';
}
function showCompanionSpecialFx(tpl, spec, mon, ctx){
  if(!spec || typeof document === 'undefined' || document.hidden) return;
  const support = !!ctx?.support;
  const sourceEl = $('comp-mini') || $('hero-emoji');
  const targetEl = mon ? monsterFloatAnchor(mon) : $('hero-emoji');
  if(!sourceEl) return;
  const key = `${support ? 'support' : 'active'}:${tpl?.key || spec.name || 'special'}:${ctx?.slot || ''}`;
  const now = Date.now();
  if((_companionSpecialFxCooldown[key] || 0) > now) return;
  _companionSpecialFxCooldown[key] = now + (support ? 900 : 620);
  /* 特效精简: 随从专属施法闪光仅在华丽档保留, 信息由战斗日志承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const sp = skillFxPoint(sourceEl);
  const tp = skillFxPoint(targetEl || sourceEl);
  if(!layer || !sp) return;
  const fxType = companionSpecialFxType(spec);
  const sourceSize = Math.round(Math.max(42, Math.min(116, Math.max(sp.w, sp.h) + (support ? 26 : 44))));
  const cast = document.createElement('div');
  cast.className = `comp-special-fx comp-special-cast comp-special-${fxType}${support ? ' support' : ''}`;
  cast.style.left = (sp.x - sourceSize / 2) + 'px';
  cast.style.top = (sp.y - sourceSize / 2) + 'px';
  cast.style.width = sourceSize + 'px';
  cast.style.height = sourceSize + 'px';
  const icon = document.createElement('i');
  icon.textContent = spec.icon || tpl?.emoji || '🌟';
  cast.appendChild(icon);
  const label = document.createElement('b');
  label.textContent = support ? '支援' : '专属';
  cast.appendChild(label);
  layer.appendChild(cast);
  const spawned = [cast];
  if(tp && targetEl && targetEl !== sourceEl){
    const dx = tp.x - sp.x;
    const dy = tp.y - sp.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if(len > 12){
      const trail = document.createElement('div');
      trail.className = `comp-special-fx comp-special-trail comp-special-${fxType}${support ? ' support' : ''}`;
      trail.style.left = sp.x + 'px';
      trail.style.top = sp.y + 'px';
      trail.style.width = Math.max(18, len) + 'px';
      trail.style.setProperty('--comp-special-angle', Math.atan2(dy, dx) + 'rad');
      layer.appendChild(trail);
      spawned.push(trail);
    }
    const burstSize = Math.round(Math.max(36, Math.min(108, Math.max(tp.w, tp.h) + (support ? 24 : 42))));
    const burst = document.createElement('div');
    burst.className = `comp-special-fx comp-special-burst comp-special-${fxType}${support ? ' support' : ''}`;
    burst.style.left = (tp.x - burstSize / 2) + 'px';
    burst.style.top = (tp.y - burstSize / 2) + 'px';
    burst.style.width = burstSize + 'px';
    burst.style.height = burstSize + 'px';
    layer.appendChild(burst);
    spawned.push(burst);
  }
  if(typeof pulseCombatEl === 'function') pulseCombatEl(sourceEl, support ? 'comp' : 'artifact', support ? 260 : 360);
  if(!support && typeof stageFlashFx === 'function' && (mon?.isBoss || fxType === 'execute')) stageFlashFx(fxType === 'execute' ? 'crit' : 'artifact');
  setTimeout(() => spawned.forEach(el => el.remove()), support ? 720 : 900);
}
let _lastAllySummonStrikeFxTs = 0;
let _activeAllySummonStrikeFx = 0;
function showAllySummonStrikeFx(unit, target, skill, opts){
  /* 特效精简: 宠物攻击特效已移除, 伤害数字保留 */
  return;
  if(!unit || !target || typeof document === 'undefined' || document.hidden) return;
  const sourceEl = typeof allySummonAnchor === 'function' ? allySummonAnchor(unit) : null;
  const targetEl = monsterFloatAnchor(target);
  const layer = skillFxLayer();
  const a = skillFxPoint(sourceEl);
  const b = skillFxPoint(targetEl);
  if(!layer || !a || !b) return;
  const now = Date.now();
  const important = !!(opts?.skill || opts?.crit || target.isBoss);
  const mobile = typeof isMobilePerfMode === 'function' && isMobilePerfMode();
  if(now - _lastAllySummonStrikeFxTs < (important ? 70 : 140)) return;
  if(mobile && _activeAllySummonStrikeFx >= (important ? 5 : 3)) return;
  _lastAllySummonStrikeFxTs = now;
  _activeAllySummonStrikeFx++;
  const fxSkill = skill || { name:unit.baseName || unit.name || '召唤物', icon:unit.icon || '🐾' };
  const school = skillVisualSchool(null, fxSkill, unit._ownerType === 'companion' ? 'companion' : 'hero');
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.max(16, Math.sqrt(dx * dx + dy * dy));
  const angle = Math.atan2(dy, dx);
  const small = !important;
  const ringSize = Math.round(Math.max(24, Math.min(54, Math.max(a.w, a.h) + (small ? 8 : 18))));
  const ring = document.createElement('div');
  ring.className = skillFxClass(school, `ally-summon-strike ally-summon-cast${important ? ' important' : ''}`);
  ring.style.left = (a.x - ringSize / 2) + 'px';
  ring.style.top = (a.y - ringSize / 2) + 'px';
  ring.style.width = ringSize + 'px';
  ring.style.height = ringSize + 'px';
  layer.appendChild(ring);
  const trail = document.createElement('div');
  trail.className = skillFxClass(school, `ally-summon-strike ally-summon-trail${important ? ' important' : ''}`);
  trail.style.left = a.x + 'px';
  trail.style.top = a.y + 'px';
  trail.style.width = Math.min(dist, mobile ? 96 : 150) + 'px';
  trail.style.setProperty('--ally-summon-angle', angle + 'rad');
  layer.appendChild(trail);
  const burstSize = Math.round((important ? 34 : 22) * (opts?.crit ? 1.16 : 1));
  const burst = document.createElement('div');
  burst.className = skillFxClass(school, `ally-summon-strike ally-summon-burst${important ? ' important' : ''}${opts?.crit ? ' crit' : ''}`);
  burst.style.left = (b.x - burstSize / 2) + 'px';
  burst.style.top = (b.y - burstSize / 2) + 'px';
  burst.style.width = burstSize + 'px';
  burst.style.height = burstSize + 'px';
  if(important){
    const icon = document.createElement('i');
    icon.textContent = fxSkill.icon || unit.icon || '✨';
    burst.appendChild(icon);
  }
  layer.appendChild(burst);
  setTimeout(() => {
    ring.remove();
    trail.remove();
    burst.remove();
    _activeAllySummonStrikeFx = Math.max(0, _activeAllySummonStrikeFx - 1);
  }, important ? 720 : 520);
}
function showBossPhaseFx(mon, label, opts){
  if(!mon || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 阶段转换光环仅在华丽档保留, 信息由战斗日志承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const anchor = monsterFloatAnchor(mon);
  const p = skillFxPoint(anchor);
  if(!layer || !p) return;
  const boss = !!(mon.isBoss || mon.isWorldBoss || mon._isRaid || mon._isEpicRaid);
  const type = opts?.type || 'phase';
  const school = opts?.school || skillVisualSchool(null, { name:label || '', icon:opts?.icon || '', desc:opts?.desc || '', threat:opts?.danger ? 'high' : '' }, 'boss');
  const size = Math.round(Math.max(58, Math.min(150, Math.max(p.w, p.h) + (boss ? 78 : 52))));
  const el = document.createElement('div');
  el.className = `boss-phase-fx ${type} school-${school}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const text = document.createElement('b');
  text.textContent = String((opts?.icon || '') + (label || '阶段转换')).slice(0, 18);
  el.appendChild(text);
  for(let i=0;i<8;i++){
    const mark = document.createElement('span');
    mark.style.setProperty('--boss-phase-angle', (i * 45) + 'deg');
    el.appendChild(mark);
  }
  layer.appendChild(el);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(anchor, opts?.danger ? 'danger' : 'bosscast', 420);
  if(typeof stageFlashFx === 'function') stageFlashFx(opts?.danger ? 'danger' : 'boss');
  if(typeof stageEdgeFx === 'function' && opts?.danger) stageEdgeFx('danger', { intensity:1 });
  setTimeout(() => el.remove(), opts?.duration || 1080);
}
function showInterruptFx(mon, kind, label){
  if(!mon || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 打断光环仅在华丽档保留, 信息由战斗日志承载 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const anchor = monsterFloatAnchor(mon);
  const p = skillFxPoint(anchor);
  if(!layer || !p) return;
  const type = kind || 'success';
  const count = type === 'perfect' ? 10 : 7;
  const size = Math.round(Math.max(52, Math.min(122, Math.max(p.w, p.h) + (type === 'perfect' ? 70 : 46))));
  const el = document.createElement('div');
  el.className = `interrupt-fx ${type}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const text = document.createElement('b');
  text.textContent = type === 'immune' ? '不可断' : (type === 'perfect' ? '完美打断' : '打断');
  if(label) text.title = String(label);
  el.appendChild(text);
  for(let i=0;i<count;i++){
    const shard = document.createElement('span');
    shard.style.setProperty('--interrupt-angle', (i * (360 / count) + (type === 'immune' ? 18 : 0)) + 'deg');
    shard.style.setProperty('--interrupt-distance', Math.round(size * (type === 'perfect' ? 0.48 : 0.36)) + 'px');
    el.appendChild(shard);
  }
  layer.appendChild(el);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(anchor, type === 'immune' ? 'shield' : 'interrupt', 360);
  if(type === 'perfect' && typeof stageFlashFx === 'function') stageFlashFx('interrupt');
  setTimeout(() => el.remove(), type === 'perfect' ? 940 : 760);
}
const EXECUTE_WINDOW_THRESHOLD = 0.20;
let executeWindowFxSeen = new Set();
let heroSurvivalCueBand = '';
let heroSurvivalCueAt = 0;
let companionSurvivalCueBand = '';
let companionSurvivalCueAt = 0;
function monsterExecuteFxId(mon){
  if(!mon) return '';
  if(mon._uid != null) return 'uid:' + mon._uid;
  return [mon.bossName || mon.name || 'monster', mon._spawnAt || '', mon.lvl || 0].join(':');
}
function showMonsterExecuteWindowFx(mon){
  if(!mon || typeof document === 'undefined' || document.hidden) return;
  /* 特效精简: 斩杀窗口光环仅在华丽档保留, 斩杀阶段由敌人血条(低于20%)直接体现 */
  if(combatFxProfile().mode !== 'cinematic') return;
  const layer = skillFxLayer();
  const anchor = monsterFloatAnchor(mon);
  const p = skillFxPoint(anchor);
  if(!layer || !p) return;
  const boss = !!(mon.isBoss || mon.isWorldBoss || mon._isRaid || mon._isEpicRaid);
  const elite = boss || !!(mon.isRareElite);
  const size = Math.round(Math.max(48, Math.min(126, Math.max(p.w, p.h) + (boss ? 66 : elite ? 48 : 34))));
  const el = document.createElement('div');
  el.className = `execute-window-fx ${boss ? 'boss' : elite ? 'elite' : 'trash'}`;
  el.style.left = (p.x - size / 2) + 'px';
  el.style.top = (p.y - size / 2) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  const text = document.createElement('b');
  text.textContent = '斩杀';
  el.appendChild(text);
  for(let i=0;i<(boss ? 8 : 6);i++){
    const blade = document.createElement('span');
    blade.style.setProperty('--execute-angle', (i * (360 / (boss ? 8 : 6)) + 12) + 'deg');
    el.appendChild(blade);
  }
  layer.appendChild(el);
  if(typeof pulseCombatEl === 'function') pulseCombatEl(anchor, boss ? 'danger' : 'crit', boss ? 420 : 320);
  if(boss && typeof stageEdgeFx === 'function') stageEdgeFx('danger', { intensity:.82 });
  setTimeout(() => el.remove(), boss ? 980 : 760);
}
function checkMonsterExecuteWindowFx(){
  if(!state || !Array.isArray(state.currentMonsters)) return;
  for(const mon of state.currentMonsters){
    if(!mon || mon.hp <= 0 || !(mon.hpMax > 0)) continue;
    const id = monsterExecuteFxId(mon);
    if(!id) continue;
    const frac = mon.hp / mon.hpMax;
    if(frac > EXECUTE_WINDOW_THRESHOLD + 0.08){
      executeWindowFxSeen.delete(id);
      continue;
    }
    if(frac > 0 && frac <= EXECUTE_WINDOW_THRESHOLD && !executeWindowFxSeen.has(id)){
      executeWindowFxSeen.add(id);
      showMonsterExecuteWindowFx(mon);
    }
  }
}
function combatSurvivalSkillKind(skillKey, sk){
  if(!sk) return '';
  if(sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  if(typeof isDefensiveSkill === 'function' && isDefensiveSkill(skillKey, sk)) return 'defensive';
  const text = `${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`;
  if(/治疗|恢复|圣疗|愈合|链疗|宁静|生命/.test(text)) return 'heal';
  if(/减伤|护盾|盾|屏障|壁垒|防御|格挡|闪避|圣盾|守护|树皮|冰箱|庇护/.test(text)) return 'defensive';
  return '';
}
function combatSkillReadyForCue(skillKey, sk, now){
  if(!sk) return false;
  const cdLeft = Math.max(0, (state.skillCooldowns?.[skillKey] || 0) - now);
  if(cdLeft > 0) return false;
  let cost = Math.max(0, sk.mp || 0);
  if(state.hero?.costReduction > 0 && cost > 0) cost = Math.max(1, Math.floor(cost * (1 - state.hero.costReduction / 100)));
  if(sk.consumeRage && getCls()?.resKey === 'rage') cost = Math.min(Math.max(10, cost), Math.max(10, state.resource || 0));
  return (state.resource || 0) >= cost;
}
function bestCombatSurvivalCueSkill(now){
  const c = getCls();
  let best = null;
  for(const key of (state.selectedSkills || [])){
    const sk = c?.skills?.[key];
    const kind = combatSurvivalSkillKind(key, sk);
    if(!kind || !combatSkillReadyForCue(key, sk, now)) continue;
    const score = (kind === 'heal' ? 100 : 80) + (sk.healPct || 0) * 120 + (sk.shieldPct || 0) * 100 - Math.max(0, sk.cd || 0);
    if(!best || score > best.score) best = { key, sk, kind, score };
  }
  return best;
}
function checkHeroSurvivalCue(now){
  if(!state?.hero || !(state.hero.hpMax > 0) || state.hp <= 0) return;
  const pct = Math.max(0, Math.min(1, state.hp / state.hero.hpMax));
  let band = '';
  if(pct <= 0.12) band = 'critical';
  else if(pct <= 0.20) band = 'danger';
  else if(pct <= 0.35) band = 'warn';
  if(!band){ heroSurvivalCueBand = ''; return; }
  if(heroSurvivalCueBand === band && now - heroSurvivalCueAt < 8500) return;
  heroSurvivalCueBand = band;
  heroSurvivalCueAt = now;
  const skill = bestCombatSurvivalCueSkill(now);
  const hpPct = Math.max(1, Math.round(pct * 100));
  const title = band === 'critical' ? `濒死 ${hpPct}%` : (band === 'danger' ? `危险 ${hpPct}%` : `低血 ${hpPct}%`);
  const detail = skill?.sk?.name ? `按 ${skill.sk.name}` : (band === 'warn' ? '准备保命' : '开治疗/减伤');
  combatCueLanePush(title, detail, band === 'warn' ? 'shield' : 'danger');
  if(typeof stageEdgeFx === 'function') stageEdgeFx(band === 'warn' ? 'shield' : 'critical', { intensity:band === 'critical' ? 1.2 : .88 });
}
function checkCompanionSurvivalCue(now){
  if(typeof computeCompanionStats !== 'function' || typeof compDowned !== 'function') return;
  const st = computeCompanionStats();
  if(!st || !(st.hpMax > 0) || compDowned() || state?._compHp == null || state._compHp <= 0){
    companionSurvivalCueBand = '';
    return;
  }
  const pct = Math.max(0, Math.min(1, state._compHp / st.hpMax));
  let band = '';
  if(pct <= 0.15) band = 'critical';
  else if(pct <= 0.30) band = 'danger';
  else if(pct <= 0.55) band = 'warn';
  if(!band){ companionSurvivalCueBand = ''; return; }
  if(companionSurvivalCueBand === band && now - companionSurvivalCueAt < 10000) return;
  companionSurvivalCueBand = band;
  companionSurvivalCueAt = now;
  const hpPct = Math.max(1, Math.round(pct * 100));
  const title = band === 'critical' ? `护卫濒危 ${hpPct}%` : (band === 'danger' ? `护卫告急 ${hpPct}%` : `护卫低血 ${hpPct}%`);
  const skill = bestCombatSurvivalCueSkill(now);
  const detail = skill?.kind === 'heal' ? `可用 ${skill.sk.name}` : (band === 'warn' ? '留意治疗' : '治疗/护盾支援');
  combatCueLanePush(title, detail, band === 'warn' ? 'companion' : 'danger');
  if(typeof stageEdgeFx === 'function') stageEdgeFx(band === 'warn' ? 'shield' : 'danger', { intensity:band === 'critical' ? 1.05 : .78 });
}
function bossCastIsDamage(cast){
  return !!(cast && typeof cast.mul === 'number' && cast.mul > 0 && cast.type !== 'heal' && cast.type !== 'buff' && cast.type !== 'support' && !cast.summonCount);
}
function bossTelegraphTargets(cast, mon, now){
  if(!cast) return [];
  if(!bossCastIsDamage(cast)) return mon ? [{ el:monsterFloatAnchor(mon), label:'自施', kind:'self' }] : [];
  if(cast.aoe){
    const out = [{ el:$('hero-emoji'), label:'全体', kind:'aoe' }];
    if(typeof companionTargetable === 'function' && companionTargetable()) out.push({ el:$('comp-mini'), label:'全体', kind:'aoe' });
    if(typeof livingAllySummons === 'function' && typeof allySummonAnchor === 'function'){
      for(const unit of livingAllySummons(now || Date.now()).slice(0, 2)) out.push({ el:allySummonAnchor(unit), label:'全体', kind:'aoe' });
    }
    return out;
  }
  const target = cast._target;
  if(target?.kind === 'companion') return [{ el:$('comp-mini'), label:'点名', kind:'target' }];
  if(target?.kind === 'summon' && target.unit && typeof allySummonAnchor === 'function') return [{ el:allySummonAnchor(target.unit), label:'点名', kind:'target' }];
  return [{ el:$('hero-emoji'), label:'点名', kind:'target' }];
}
function clearBossCastTargetBadges(){
  if(typeof document === 'undefined') return;
  document.querySelectorAll('.boss-cast-targeted,.boss-cast-aoe-target').forEach(el => {
    el.classList.remove('boss-cast-targeted', 'boss-cast-aoe-target', 'boss-cast-danger-target');
    delete el.dataset.bossCastTarget;
  });
}
function updateBossCastTargetBadges(cast, mon, opts){
  if(typeof document === 'undefined' || document.hidden) return;
  clearBossCastTargetBadges();
  if(!cast) return;
  const now = opts?.now || Date.now();
  const targets = bossTelegraphTargets(cast, mon, now).filter(x => x && x.el).slice(0, 4);
  if(!targets.length) return;
  const dangerous = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme';
  for(const t of targets){
    const el = t.el;
    el.classList.add('boss-cast-targeted');
    if(t.kind === 'aoe') el.classList.add('boss-cast-aoe-target');
    if(dangerous) el.classList.add('boss-cast-danger-target');
    el.dataset.bossCastTarget = t.kind === 'aoe' ? '范围' : (dangerous ? '点名!' : '点名');
  }
}
function showBossTargetTelegraph(cast, mon, opts){
  if(!cast || typeof document === 'undefined' || document.hidden) return;
  const layer = skillFxLayer();
  if(!layer) return;
  const now = opts?.now || Date.now();
  const targets = bossTelegraphTargets(cast, mon, now).filter(x => x && x.el);
  if(!targets.length) return;
  const dangerous = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme';
  const duration = opts?.duration || Math.max(700, Math.min(2600, cast.duration || 900));
  const school = skillVisualSchool(null, cast, 'boss');
  for(const t of targets.slice(0, 4)){
    const p = skillFxPoint(t.el);
    if(!p) continue;
    const size = Math.round(Math.max(38, Math.min(92, Math.max(p.w, p.h) + (dangerous ? 28 : 18))));
    const el = document.createElement('div');
    el.className = `boss-target-telegraph ${dangerous ? 'danger' : ''} ${t.kind || 'target'} school-${school}`;
    el.style.left = (p.x - size / 2) + 'px';
    el.style.top = (p.y - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.setProperty('--boss-telegraph-duration', duration + 'ms');
    const tag = document.createElement('span');
    tag.textContent = t.label || '点名';
    el.appendChild(tag);
    layer.appendChild(el);
    if(typeof pulseCombatEl === 'function') pulseCombatEl(t.el, dangerous ? 'danger' : 'bosscast', Math.min(420, duration));
    setTimeout(() => el.remove(), duration + 120);
  }
}
function showBossCastStartFx(cast, mon, opts){
  if(!cast || !mon || typeof document === 'undefined' || document.hidden) return;
  const sourceEl = monsterFloatAnchor(mon);
  if(!sourceEl) return;
  const school = bossCastIsDamage(cast) ? skillVisualSchool(null, cast, 'boss') : skillSupportVisualSchool(null, cast, 'boss');
  const dangerous = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme';
  showSkillCastFx(sourceEl, cast, {
    actor:'boss',
    school,
    pulse:dangerous ? 'danger' : 'bosscast',
    duration:opts?.instant ? 360 : 540,
    label:!opts?.instant,
    important:dangerous
  });
}
function showBossCastFinalTelegraph(cast, mon, opts){
  if(!cast || !mon || typeof document === 'undefined' || document.hidden) return;
  const layer = skillFxLayer();
  const sourceEl = monsterFloatAnchor(mon);
  const source = skillFxPoint(sourceEl);
  if(!layer || !source) return;
  const now = opts?.now || Date.now();
  const targets = bossTelegraphTargets(cast, mon, now).filter(x => x && x.el);
  if(!targets.length) return;
  const dangerous = !!(opts?.urgent || cast._empowered || cast.threat === 'high' || cast.threat === 'extreme');
  const school = skillVisualSchool(null, cast, 'boss');
  const duration = dangerous ? 820 : 640;
  if(typeof pulseCombatEl === 'function') pulseCombatEl(sourceEl, 'bosscast', dangerous ? 420 : 320);
  if(dangerous && typeof stageEdgeFx === 'function') stageEdgeFx('critical', { intensity:.72 });
  for(const t of targets.slice(0, 4)){
    const target = skillFxPoint(t.el);
    if(!target) continue;
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const dist = Math.max(12, Math.sqrt(dx * dx + dy * dy));
    const line = document.createElement('div');
    line.className = `boss-cast-lock-line ${dangerous ? 'danger' : ''} school-${school}`;
    line.style.left = source.x + 'px';
    line.style.top = source.y + 'px';
    line.style.width = dist + 'px';
    line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    line.style.setProperty('--boss-lock-duration', duration + 'ms');
    layer.appendChild(line);
    const size = Math.round(Math.max(42, Math.min(106, Math.max(target.w, target.h) + (dangerous ? 34 : 24))));
    const lock = document.createElement('div');
    lock.className = `boss-cast-lock-on ${dangerous ? 'danger' : ''} ${t.kind || 'target'} school-${school}`;
    lock.style.left = (target.x - size / 2) + 'px';
    lock.style.top = (target.y - size / 2) + 'px';
    lock.style.width = size + 'px';
    lock.style.height = size + 'px';
    lock.style.setProperty('--boss-lock-duration', duration + 'ms');
    const tag = document.createElement('span');
    tag.textContent = dangerous ? '快打断' : (t.kind === 'aoe' ? '范围' : '命中');
    lock.appendChild(tag);
    layer.appendChild(lock);
    if(typeof pulseCombatEl === 'function') pulseCombatEl(t.el, dangerous ? 'danger' : 'bosscast', dangerous ? 460 : 340);
    setTimeout(() => {
      line.remove();
      lock.remove();
    }, duration + 120);
  }
}
function showBossCastRhythmFx(cast, mon, opts){
  if(!cast || !mon || !bossCastIsDamage(cast) || typeof document === 'undefined' || document.hidden) return;
  const layer = skillFxLayer();
  if(!layer) return;
  const now = opts?.now || Date.now();
  const duration = Math.max(1, cast.duration || 0);
  const pct = typeof opts?.pct === 'number' ? opts.pct : Math.min(100, Math.max(0, (now - (cast.startTime || now)) / duration * 100));
  const remainMs = typeof opts?.remainMs === 'number' ? opts.remainMs : Math.max(0, duration - (now - (cast.startTime || now)));
  const dangerous = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme';
  const finalBeat = remainMs <= (dangerous ? 950 : 700) || pct >= (dangerous ? 68 : 82);
  if(pct < (dangerous ? 18 : 34) && !finalBeat) return;
  const maxBeats = dangerous ? 5 : 3;
  if((cast._rhythmFxCount || 0) >= maxBeats) return;
  const interval = finalBeat ? (dangerous ? 260 : 420) : (dangerous ? 460 : 680);
  if((cast._nextRhythmFxAt || 0) > now) return;
  cast._nextRhythmFxAt = now + interval;
  cast._rhythmFxCount = (cast._rhythmFxCount || 0) + 1;
  const targets = bossTelegraphTargets(cast, mon, now).filter(x => x && x.el).slice(0, 4);
  if(!targets.length) return;
  const school = skillVisualSchool(null, cast, 'boss');
  const label = finalBeat
    ? (cast.interruptPolicy === 'none' ? '硬吃' : '快断')
    : (cast.aoe ? '范围' : '点名');
  const fxDuration = finalBeat ? (dangerous ? 520 : 460) : 420;
  for(const t of targets){
    const p = skillFxPoint(t.el);
    if(!p) continue;
    const size = Math.round(Math.max(34, Math.min(86, Math.max(p.w, p.h) + (finalBeat ? 26 : 16))));
    const el = document.createElement('div');
    el.className = `boss-cast-rhythm ${dangerous ? 'danger' : ''} ${finalBeat ? 'final' : ''} ${t.kind || 'target'} school-${school}`;
    el.style.left = (p.x - size / 2) + 'px';
    el.style.top = (p.y - size / 2) + 'px';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.setProperty('--boss-rhythm-duration', fxDuration + 'ms');
    const tag = document.createElement('span');
    tag.textContent = label;
    el.appendChild(tag);
    layer.appendChild(el);
    if(typeof pulseCombatEl === 'function') pulseCombatEl(t.el, finalBeat || dangerous ? 'danger' : 'bosscast', finalBeat ? 300 : 220);
    setTimeout(() => el.remove(), fxDuration + 100);
  }
}
function showEnemyInstantSkillFx(mon, targetEl, skill, opts){
  if(!mon || !skill || !targetEl || typeof document === 'undefined' || document.hidden) return;
  const sourceEl = monsterFloatAnchor(mon);
  if(!sourceEl) return;
  const danger = monsterSkillDangerLevel(skill) > 0 || !!mon.isBoss || (opts?.taken || 0) >= (state?.hero?.hpMax || 1) * 0.08;
  const actor = mon.isBoss ? 'boss' : 'enemy';
  const school = skillVisualSchool(null, skill, actor);
  const targetMax = opts?.targetMax || (targetEl?.id === 'comp-mini'
    ? (computeCompanionStats()?.hpMax || state?.hero?.hpMax || 0)
    : (state?.hero?.hpMax || 0));
  showSkillCastFx(sourceEl, skill, {
    actor,
    school,
    small:true,
    pulse:danger ? 'danger' : 'bosscast',
    duration:danger ? 420 : 320,
    label:danger ? undefined : false,
    cue:false
  });
  showSkillImpactFx(sourceEl, targetEl, skill, {
    actor,
    school,
    amount:opts?.taken || 0,
    targetMax,
    scale:danger ? 0.9 : 0.72,
    pulse:danger ? 'danger' : 'hit',
    duration:danger ? 520 : 430,
    record:opts?.record !== false,
    trail:true
  });
}
function showEnemySupportSkillFx(mon, skill, opts){
  if(!mon || !skill || typeof document === 'undefined' || document.hidden) return;
  const sourceEl = monsterFloatAnchor(mon);
  if(!sourceEl) return;
  const actor = mon.isBoss ? 'boss' : 'enemy';
  const school = skillSupportVisualSchool(null, skill, actor);
  const important = !!(mon.isBoss || skill.summonCount || skill.shieldPct || skill.healPct);
  showSkillCastFx(sourceEl, skill, {
    actor,
    school,
    small:!important,
    pulse:school === 'heal' ? 'heal' : school === 'shield' ? 'shield' : 'bosscast',
    duration:important ? 520 : 420,
    label:important,
    cue:false
  });
  showSkillSelfFx(sourceEl, skill, {
    actor,
    school,
    small:!important,
    pulse:school === 'heal' ? 'heal' : school === 'shield' ? 'shield' : 'bosscast',
    duration:important ? 560 : 460,
    record:opts?.record !== false
  });
}
