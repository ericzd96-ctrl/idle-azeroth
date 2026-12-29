/* combat/stats.js — 属性重算(来源规则见 stat_rules.js) */

/* ---------- 属性重算 ---------- */
function recomputeStats() {
  const c = getCls(); if (!c) return;
  const lvl = state.hero.lvl; const base = c.baseStats;

  // 来源追踪(供 UI 展示各来源贡献明细)
  state._statSources = {};
  let _srcSnap = {};
  const _snapSrc = () => { _srcSnap = {atkPct, hpPct, defPct, spdPct, critdPct, crit:critFlat, leech, vers, mastery, haste, regFlat, extraAtk}; };
  const _saveSrc = (name) => {
    const cur = {atkPct, hpPct, defPct, spdPct, critdPct, crit:critFlat, leech, vers, mastery, haste, regFlat, extraAtk};
    const d = {}; let has = false;
    for (const k of Object.keys(_srcSnap)) {
      const v = +(cur[k] - (_srcSnap[k]||0)).toFixed(1);
      if (Math.abs(v) > 0.005) { d[k] = v; has = true; }
    }
    if (has) state._statSources[name] = d;
  };
  let attrs = { str:0, agi:0, int:0, spi:0, sta:0 };
  for (const k of Object.keys(attrs)) attrs[k] = c.baseAttrs[k] + state.attrs[k];

  let attrPct = { str:0, agi:0, int:0, spi:0, sta:0 };
  let atkPct=0, critdPct=0, hpPct=0, defPct=0, spdPct=0, mpPct=0;
  let critFlat=0, regFlat=0, leech=0, vers=0, mastery=5, haste=0;
  let cdReduction=0, buffDuration=0, extraAtk=0, healBonus=0, dotBonus=0;
  let costReduction=0, executeBonus=0, reflectDmg=0;
  let armorPen=0, dodge=0, stunChance=0;   // 趣味天赋:破甲/闪避/击晕
  const talentFx = [];
  // 所有百分比/扁平加成共用这一个入口;xpMult/goldMult/dropMult 不是属性,由 collectResourceBonus 消费
  const addMod = (k, v) => {
    switch (k) {
      case 'atkPct': atkPct+=v; break;        case 'hpPct': hpPct+=v; break;
      case 'defPct': defPct+=v; break;        case 'spdPct': spdPct+=v; break;
      case 'critdPct': critdPct+=v; break;    case 'mpPct': mpPct+=v; break;
      case 'crit': critFlat+=v; break;        case 'regFlat': regFlat+=v; break;
      case 'strPct': attrPct.str+=v; break;   case 'agiPct': attrPct.agi+=v; break;
      case 'intPct': attrPct.int+=v; break;   case 'spiPct': attrPct.spi+=v; break;
      case 'staPct': attrPct.sta+=v; break;   case 'leech': leech+=v; break;
      case 'vers': vers+=v; break;            case 'mastery': mastery+=v; break;
      case 'haste': haste+=v; break;          case 'cdReduction': cdReduction+=v; break;
      case 'buffDuration': buffDuration+=v; break; case 'extraAtk': extraAtk+=v; break;
      case 'healBonus': healBonus+=v; break;  case 'dotBonus': dotBonus+=v; break;
      case 'costReduction': costReduction+=v; break; case 'executeBonus': executeBonus+=v; break;
      case 'reflectDmg': reflectDmg+=v; break; case 'armorPen': armorPen+=v; break;
      case 'dodge': dodge+=v; break;          case 'stunChance': stunChance+=v; break;
    }
  };

  _snapSrc();
  for (const [treeKey, tals] of Object.entries(state.talents)) {
    for (const [tKey, rank] of Object.entries(tals)) {
      const tree = c.trees.find(t => t.key === treeKey); if (!tree) continue;
      const t = tree.talents.find(x => x.key === tKey); if (!t || (!t.mod && !t.fx)) continue;
      if (rank > 0 && t.fx) {
        const fxList = Array.isArray(t.fx) ? t.fx : [t.fx];
        for (const fx of fxList) {
          const scaled = Object.assign({}, fx);
          /* 多层天赋的 fx 数值按层数缩放(单层天赋不受影响) */
          for (const k of ['dmgPct','dmgPctPerStack','takenPct']) {
            if (typeof scaled[k] === 'number') scaled[k] = +(scaled[k] * rank).toFixed(3);
          }
          talentFx.push(Object.assign({ talentKey:t.key, talentName:t.name, treeKey }, scaled));
        }
      }
      if (!t.mod) continue;
      for (const [k, v] of Object.entries(t.mod)) {
        addMod(k, v * rank);
      }
    }
  }
  _saveSrc('天赋');
  _snapSrc();
  pruneTalentAuras(Date.now());
  for (const [auraKey, expire] of Object.entries(state.talentAuras || {})) {
    if (!(expire > Date.now())) continue;
    const aura = talentAuraMeta(auraKey);
    if (!aura || !aura.mod) continue;
    for (const [k, v] of Object.entries(aura.mod)) addMod(k, v);
  }
  _saveSrc('天赋触发');
  // 神器 / 巅峰 / 被动 / 随从:来源清单见 stat_rules.js,其余系统不提供战力
  for (const src of POWER_SOURCES) {
    _snapSrc();
    for (const [k, v] of Object.entries(src.collect() || {})) if (v) addMod(k, v);
    _saveSrc(src.name);
  }
  for (const k of Object.keys(attrs)) attrs[k] = Math.floor(attrs[k] * (1 + attrPct[k]/100));
  state._attrs = attrs;

  const primary = attrs[c.attackAttr];
  let atk = base.atk + primary * 1.5 + (lvl-1) * 2;
  let equipAtk = 0;   // 装备攻击(不受 atkPct 加成)
  let def = base.def + Math.floor(attrs.sta * 0.3) + (lvl-1) * 1;
  let hpMax = base.hpMax + attrs.sta * 10 + (lvl-1) * 12;
  let mpMax = (c.resKey === 'rage' || c.resKey === 'energy') ? 100 : base.mpMax + attrs.int * 5 + (lvl-1) * 5;
  let crit = base.crit + critFlat;   // 敏捷不再提供暴击(2026-06-16)
  let critd = base.critd + critdPct; let spd = base.spd;
  let reg = base.reg + Math.floor(attrs.spi * 0.2) + regFlat;

  _snapSrc();
  const _hasEnhanced = (typeof collectItemBonuses === 'function');
  // 辅助:将一组加成(来自同一来源)应用到共享属性变量
  const _applyBonusSet = (getBonus) => {
    let equipAttrBonus = { str:0, agi:0, int:0, spi:0, sta:0 };
    let gearAttrPct = { str:0, agi:0, int:0, spi:0, sta:0 };
    for (const slotKey of SLOT_ORDER) {
      const it = state.equipped[slotKey]; if (!it) continue;
      const b = getBonus(it); if (!b) continue;
      equipAtk+=b.atk; def+=b.def; hpMax+=b.hp; crit+=b.crit;
      critd+=b.critd; spd+=b.spd; reg+=b.reg;
      leech+=b.leech; vers+=b.vers; mastery+=b.mastery; haste+=b.haste||0; dodge+=b.dodge||0;
      for (const ak of ['str','agi','int','spi','sta']) {
        equipAttrBonus[ak] += b[ak];
        if (ak === c.attackAttr) equipAtk += b[ak] * 1.5;
        if (ak === 'sta') hpMax += b[ak] * 10;
      }
      atkPct+=b.atkPct; hpPct+=b.hpPct; defPct+=b.defPct;
      spdPct+=b.spdPct; critdPct+=b.critdPct;
      gearAttrPct.str+=b.strPct; gearAttrPct.agi+=b.agiPct; gearAttrPct.int+=b.intPct;
      gearAttrPct.spi+=b.spiPct; gearAttrPct.sta+=b.staPct;
      cdReduction+=b.cdReduction; costReduction+=b.costReduction;
      extraAtk+=b.extraAtk; healBonus+=b.healBonus;
      dotBonus+=b.dotBonus; executeBonus+=b.executeBonus;
      reflectDmg+=b.reflectDmg;
    }
    for (const k of Object.keys(attrs)) attrs[k] += (equipAttrBonus[k] || 0);
    for (const k of ['str','agi','int','spi','sta']) {
      if (!gearAttrPct[k]) continue;
      const before = attrs[k];
      const after = Math.floor(before * (1 + gearAttrPct[k]/100));
      const delta = after - before;
      attrs[k] = after;
      if (k === c.attackAttr) equipAtk += delta * 1.5;
      if (k === 'sta') hpMax += delta * 10;
    }
  };

  // 1) 装备基础属性
  if (_hasEnhanced) {
    _applyBonusSet(it => (typeof collectBaseBonuses === 'function') ? collectBaseBonuses(it) : collectItemBonuses(it));
  } else {
    // 回退:老逻辑(不依赖 enhance.js)
    _applyBonusSet(it => {
      if (!it || !it.stats) return null;
      const b = {atk:0,def:0,hp:0,crit:0,critd:0,spd:0,reg:0,str:0,agi:0,int:0,spi:0,sta:0,leech:0,vers:0,mastery:0,haste:0,dodge:0,atkPct:0,hpPct:0,defPct:0,spdPct:0,critdPct:0,strPct:0,agiPct:0,intPct:0,spiPct:0,staPct:0,cdReduction:0,costReduction:0,extraAtk:0,healBonus:0,dotBonus:0,executeBonus:0,reflectDmg:0};
      for (const [k, v] of Object.entries(it.stats)) { if (k in b) b[k] += v; }
      return b;
    });
  }
  _saveSrc('装备');

  // 2) 词缀
  if (_hasEnhanced && typeof collectAffixBonuses === 'function') {
    _snapSrc();
    _applyBonusSet(it => collectAffixBonuses(it));
    _saveSrc('词缀');
  }

  // 3) 宝石
  if (_hasEnhanced && typeof collectGemBonuses === 'function') {
    _snapSrc();
    _applyBonusSet(it => collectGemBonuses(it));
    _saveSrc('宝石');
  }

  // 4) 附魔
  if (_hasEnhanced && typeof collectEnchantBonuses === 'function') {
    _snapSrc();
    _applyBonusSet(it => collectEnchantBonuses(it));
    _saveSrc('附魔');
  }

  // 5) 副本印记
  if (_hasEnhanced && typeof collectDungeonTraitBonuses === 'function') {
    _snapSrc();
    _applyBonusSet(it => collectDungeonTraitBonuses(it));
    _saveSrc('副本印记');
  }
  atk = Math.floor(atk * (1 + atkPct/100)) + equipAtk; hpMax = Math.floor(hpMax * (1 + hpPct/100));
  def = Math.floor(def * (1 + defPct/100));
  // 攻速稀有化:spdPct 的各来源数值已在 spd_tuning.js 加载期统一归一化为 30%(显示=实际),
  // 故此处按面值应用即可,不再隐藏缩放。技能增益(风怒/嗜血等)走下方 state.buffs 独立乘法。
  spd = +(spd * (1 + spdPct/100)).toFixed(2);
  mpMax = Math.floor(mpMax * (1 + mpPct/100));

  const now = Date.now();
  if (state.buffs.bestial>now) atk=Math.floor(atk*1.27);
  if (state.buffs.shadowstep>now) atk=Math.floor(atk*1.33);
  if (state.buffs.battleShout>now) atk=Math.floor(atk*1.20);
  if (state.buffs.kings>now){atk=Math.floor(atk*1.13);def=Math.floor(def*1.13);}
  if (state.buffs.berserk>now){atk=Math.floor(atk*1.27);spd=+(spd*1.20).toFixed(2);}
  if (state.buffs.windfury>now) spd=+(spd*1.40).toFixed(2);
  if (state.buffs.rapidFire>now) spd=+(spd*1.40).toFixed(2);
  if (state.buffs.bloodlust>now) spd=+(spd*1.47).toFixed(2);
  if (state.buffs.timeWarp>now) spd=+(spd*1.53).toFixed(2);
  if (state.buffs.sacredShield>now){def=Math.floor(def*1.27);reg+=3;}
  if (state.buffs.seraphim>now){atk=Math.floor(atk*1.40);vers+=7;}
  if (state.buffs.demonForm>now){atk=Math.floor(atk*1.33);leech+=10;}
  // 新技能通用增益(skills_ext.js 的 BUFF_FX);dr 在受击时由 buffDamageReductionMult 处理
  if (typeof BUFF_FX==='object') {
    for (const k in BUFF_FX) {
      if (!(state.buffs[k]>now)) continue;
      const fx=BUFF_FX[k];
      if (fx.atkMul) atk=Math.floor(atk*fx.atkMul);
      if (fx.defMul) def=Math.floor(def*fx.defMul);
      if (fx.spdMul) spd=+(spd*fx.spdMul).toFixed(2);
      if (fx.critAdd) critFlat+=fx.critAdd;
      if (fx.critdAdd) critd+=fx.critdAdd;
      if (fx.leechAdd) leech+=fx.leechAdd;
      if (fx.versAdd) vers+=fx.versAdd;
      if (fx.regAdd) reg+=fx.regAdd;
    }
  }
  // 英雄减益(虚弱降攻击 / 冰缚降攻速)
  if (typeof DEBUFF_FX==='object' && state.heroDebuffs) {
    for (const k in state.heroDebuffs) {
      if (!(state.heroDebuffs[k].expire>now)) continue;
      const fx=DEBUFF_FX[k]; if(!fx) continue;
      if (fx.atkMul) atk=Math.floor(atk*fx.atkMul);
      if (fx.spdMul) spd=+(spd*fx.spdMul).toFixed(2);
    }
  }

  // 大秘境/副本词缀:暴风(攻速-) / 无心(治疗-)
  const ms2 = state.mythicState || state.dungeonState;
  if (ms2 && ms2.affixes && (state.mode === 'mythic' || state.mode === 'dungeon')) {
    for (const af of ms2.affixes) {
      if (af.mod.heroSpd) spd = +(spd * (1 + af.mod.heroSpd)).toFixed(2);
      if (af.mod.healReduction) healBonus = Math.floor(healBonus * (1 - af.mod.healReduction));
    }
  }
  if (state.mode === 'dungeon' && ms2?.environments?.length) {
    for (const env of ms2.environments) {
      const mod = env.mod || {};
      if (mod.heroSpd) spd = +(spd * (1 + mod.heroSpd)).toFixed(2);
      if (mod.healReduction) healBonus = Math.floor(healBonus * (1 - mod.healReduction));
    }
  }

  // 精通被动:属性类效果(dotAmp/healAmp/critdAmp/leechAmp)在此并入对应属性;
  // dmgAmp/dr/bleedOnCrit 为战斗时钩子(masteryDmgMult/masteryTakenMult/暴击流血)。
  const _mspec = MASTERY_SPEC[state.specialization];
  if (_mspec==='dotAmp') dotBonus += mastery*MASTERY_TYPE.dotAmp.per;
  else if (_mspec==='healAmp') healBonus += mastery*MASTERY_TYPE.healAmp.per;
  else if (_mspec==='critdAmp') critd += mastery*MASTERY_TYPE.critdAmp.per;
  else if (_mspec==='leechAmp') leech += mastery*MASTERY_TYPE.leechAmp.per;
  else if (_mspec==='supportEcho') healBonus += mastery*0.45;
  else if (_mspec==='guardianEcho') { def = Math.floor(def * (1 + mastery*0.18/100)); reflectDmg += mastery*0.10; }
  else if (_mspec==='reactionAmp') dotBonus += mastery*0.20;

  // 保存来源汇总(供 UI 展示)— 注意:这些是 buff 前的基础百分比汇总
  state._statSources._total = {atkPct, hpPct, defPct, spdPct, critdPct, crit:critFlat, leech, vers, mastery, haste, regFlat, extraAtk};
  atk=Math.floor(atk*GameBalanceRules.specAtkTuning(state.cls,state.specialization,lvl));   // 专精攻击系数
  state.hero.atk=atk; state.hero.def=def; state.hero.hpMax=hpMax;
  state.hero.mpMax=Math.max(50,mpMax); state.hero.crit=Math.min(crit,90);
  state.hero.critd=critd; state.hero.spd=Math.min(spd,2.5); state.hero.reg=reg;   // 攻速封顶下调 6→2.5(攻速稀有化)
  state.hero.leech=Math.min(leech,30); state.hero.vers=Math.min(vers,40);   // 吸血/全能封顶,杜绝"秒回满血"和"近乎免伤"
  state.hero.haste=Math.min(Math.max(0,haste),50);   // 极速:影响攻速/读条/技能CD,封顶50%
  state.hero.mastery=Math.max(0,mastery); state.hero.cdReduction=Math.min(cdReduction,40);
  state.hero.buffDuration=Math.min(buffDuration,15); state.hero.extraAtk=Math.min(extraAtk,25);
  state.hero.healBonus=Math.min(healBonus,50); state.hero.dotBonus=Math.min(dotBonus,50);
  state.hero.costReduction=Math.min(costReduction,15); state.hero.executeBonus=Math.min(executeBonus,40);
  state.hero.reflectDmg=reflectDmg;
  state.hero.armorPen=Math.min(armorPen,40); state.hero.dodge=Math.min(dodge,30); state.hero.stunChance=Math.min(stunChance,15);
  state._talentFx = talentFx;
  state._artifactFx = (typeof collectArtifactFx === 'function') ? collectArtifactFx() : [];
  state.hp=Math.min(state.hp,state.hero.hpMax); state.resourceMax=state.hero.mpMax;
  state.resource=Math.min(state.resource,state.resourceMax);
  markDirty('hero','equipment');
}
