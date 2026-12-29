/* combat/companion_data.js — 随从羁绊、觉醒、特质、派遣与好感 */
const COMPANION_HEAL_SCALE = 1.25;        // 随从治疗统一收口
const COMPANION_RESONANCE_CD_MS = 60000;  // 羁绊共鸣:收藏羁绊转为低频战斗连携
const COMPANION_AWAKEN_COST = {
  white:{ gold:80000, essence:205, gem:0, honor:0, statPct:0.15 },
  green:{ gold:160000, essence:325, gem:0, honor:400, statPct:0.20 },
  blue:{ gold:360000, essence:515, gem:15, honor:1000, statPct:0.26 },
  purple:{ gold:900000, essence:920, gem:50, honor:3200, statPct:0.34 },
  orange:{ gold:2200000, essence:1620, gem:120, honor:8000, statPct:0.48 },
};
const COMPANION_AWAKEN_HERO_MOD = {
  white:{ atkPct:1, hpPct:1, defPct:1 },
  green:{ atkPct:1.5, hpPct:1.5, defPct:1 },
  blue:{ atkPct:2, hpPct:2.5, defPct:1.5, mastery:2 },
  purple:{ atkPct:3, hpPct:3.5, defPct:2, mastery:5 },
  orange:{ atkPct:4.5, hpPct:5, defPct:3, mastery:8 },
};
const COMPANION_COMBAT_SPECIALS = {
  fordring:{ name:'提尔审判', icon:'⚖️', type:'barrier', cd:28000, tags:['shield','cleanse','boss'], desc:'首领战或主角承压时审判目标,为主角补盾并净化1个减益。' },
  varian:{ name:'王者挑战', icon:'🦁', type:'guard', cd:18000, tags:['tank','shield','boss'], desc:'主角承压或首领战中主动护卫,短时间吸引火力并为双方加盾。' },
  thrall:{ name:'元素裂震', icon:'⛈️', type:'control', cd:22000, tags:['control','sunder','aoe'], desc:'目标未被控制或多目标战时引发雷霆裂震,减速、短晕并制造破甲窗口。' },
  illidan:{ name:'恶魔追猎', icon:'🪽', type:'execute', cd:24000, tags:['execute','boss','tempo'], desc:'首领或残血目标前进入追猎节奏,短时提高随从攻势并追加伤害。' },
  arthas:{ name:'亡者号令', icon:'🧟', type:'dot', cd:26000, tags:['dot','control','undead'], desc:'首领或带标记目标前释放亡者压迫,附加寒疫持续伤害与减速。' },
  jaina:{ name:'寒冰碎枪', icon:'🧊', type:'control', cd:16000, tags:['control','aoe','caster'], desc:'目标被减速、冻结标记或处于首领战时追加冰枪,并短暂冻结。' },
  sylvanas:{ name:'黑箭处决', icon:'🏹', type:'execute', cd:21000, tags:['execute','dot','mark'], desc:'目标低血或中毒时射出黑箭,造成斩杀伤害并延长暗影标记。' },
  anduin:{ name:'守护圣光', icon:'✨', type:'rescue', cd:90000, tags:['heal','shield','cleanse'], desc:'主角濒危时触发一次强治疗、护盾和净化。' },
  tyrande:{ name:'月神点名', icon:'🌙', type:'mark', cd:24000, tags:['mark','heal','boss'], desc:'首领或高血目标会被月神标记,主角获得小治疗并更容易打出暴击窗口。' },
  malfurion:{ name:'梦境回春', icon:'🌱', type:'cleanse', cd:32000, tags:['heal','cleanse','sustain'], desc:'主角承压或存在减益时触发生命回春,治疗并净化。' },
  sw_guard:{ name:'城门挡刀', icon:'🧱', type:'guard', cd:26000, tags:['tank','shield','veteran'], desc:'主角首次承压时替主角挡刀并给盾,低品质满星后冷却更短。' },
  horde_grunt:{ name:'血吼补刀', icon:'🪓', type:'execute', cd:22000, tags:['execute','control','veteran'], desc:'残血目标前猛冲补刀,附带短暂击晕。' },
  apprentice:{ name:'奥术打断', icon:'✨', type:'mark', cd:20000, tags:['mark','caster','veteran'], desc:'给施法或首领目标留下奥术印记,提高后续协同追击价值。' },
  acolyte:{ name:'虔诚急救', icon:'🙏', type:'cleanse', cd:30000, tags:['heal','cleanse','veteran'], desc:'主角有减益或血量下降时祷言急救,净化并补上小护盾。' },
  scout:{ name:'弱点照明', icon:'👁️', type:'mark', cd:18000, tags:['mark','execute','veteran'], desc:'定期标出当前目标弱点,低血目标会额外受到随从追击。' },
  guard_cap:{ name:'列阵换防', icon:'🪖', type:'guard', cd:24000, tags:['tank','shield','summon'], desc:'队长组织换防,提升随从仇恨并为主角和随从加盾。' },
  al_ranger:{ name:'鹰眼集火', icon:'🍃', type:'mark', cd:21000, tags:['mark','summon','aoe'], desc:'鹰眼标记高威胁目标,多目标战中追加溅射箭雨。' },
  field_medic:{ name:'战地急救', icon:'🩹', type:'rescue', cd:42000, tags:['heal','cleanse','shield'], desc:'主角危险时立刻包扎,治疗、护盾并净化1个减益。' },
  shaman_app:{ name:'灵狼牵制', icon:'⚡', type:'summon', cd:26000, tags:['summon','control','aoe'], desc:'召来灵狼牵制目标,并让当前目标感电减速。' },
  berserker:{ name:'浴血反扑', icon:'🩸', type:'execute', cd:23000, tags:['execute','sustain','veteran'], desc:'随从或目标血线越低越凶,追加斩杀并回复自身。' },
  saurfang:{ name:'鲜血裂伤', icon:'🩸', type:'dot', cd:23000, tags:['dot','sunder','execute'], desc:'撕裂目标造成流血,残血阶段伤害更高。' },
  muradin:{ name:'铜须震地', icon:'⛰️', type:'control', cd:24000, tags:['tank','control','sunder'], desc:'震地打断敌人节奏,减速并短暂击晕当前目标。' },
  maraad:{ name:'纳鲁庇护', icon:'🌟', type:'barrier', cd:36000, tags:['heal','shield','cleanse'], desc:'圣光护住主角,补盾并在有减益时净化。' },
  rexxar:{ name:'米莎撕咬', icon:'🐻', type:'summon', cd:26000, tags:['summon','boss','sustain'], desc:'召唤米莎牵制首领或残血目标,并追加野兽撕咬。' },
  valeera:{ name:'毒刃锁喉', icon:'☠️', type:'dot', cd:21000, tags:['dot','execute','mark'], desc:'给目标上毒并沉默式压制施法节奏,残血时追加爆发。' },
  kael:{ name:'凤凰烈焰', icon:'🦜', type:'aoe', cd:26000, tags:['aoe','dot','caster'], desc:'多目标或首领战中唤下凤凰烈焰,造成溅射并灼烧。' },
  medivh:{ name:'守护者时隙', icon:'📜', type:'tempo', cd:30000, tags:['boss','tempo','shield'], desc:'首领战中打开短暂时隙,为主角补盾并强化下一轮协同。' },
  azshara:{ name:'女王敕令', icon:'👑', type:'mark', cd:26000, tags:['mark','caster','control'], desc:'魅惑式压迫目标,施加心智标记并削弱防线。' },
  ragnaros:{ name:'炎魔重锤', icon:'🔨', type:'aoe', cd:28000, tags:['aoe','dot','stun'], desc:'多目标或首领战中砸下萨弗拉斯余威,造成溅射、灼烧和短晕。' },
  kelthuzad:{ name:'霜墓禁锢', icon:'⚰️', type:'control', cd:28000, tags:['control','dot','shield'], desc:'冻结目标行动,施加寒霜侵蚀并为随从补冰甲。' },
  lichking:{ name:'天灾压迫', icon:'👑', type:'dot', cd:26000, tags:['dot','control','boss'], desc:'首领或残血目标前施加寒疫、减速并为自身补盾。' },
  kiljaeden:{ name:'欺诈者烙印', icon:'🔥', type:'mark', cd:27000, tags:['mark','dot','boss'], desc:'烙印高威胁目标,后续随从伤害会围绕该目标爆发。' },
  garrosh:{ name:'战歌压阵', icon:'🛡️', type:'guard', cd:24000, tags:['tank','shield','sunder'], desc:'战帅压阵护住主角,同时震慑目标制造破甲窗口。' },
  cairne:{ name:'先祖坚韧', icon:'🐂', type:'barrier', cd:34000, tags:['tank','sustain','shield'], desc:'先祖之力加固战线,为双方补盾并回复随从。' },
  bolvar:{ name:'灰烬壁垒', icon:'🔥', type:'guard', cd:25000, tags:['tank','shield','cleanse'], desc:'灰烬壁垒接管压力,主角危险时挡刀并净化随从减益。' },
  chen:{ name:'醉拳化劲', icon:'🍺', type:'barrier', cd:30000, tags:['tank','sustain','control'], desc:'用醉拳化解爆发,加盾、回复并减速目标。' },
  rehgar:{ name:'幽魂链疗', icon:'🐺', type:'rescue', cd:43000, tags:['heal','summon','cleanse'], desc:'幽魂狼群带来链式治疗,危急时治疗并净化。' },
  velen:{ name:'预言圣约', icon:'🔮', type:'rescue', cd:76000, tags:['heal','shield','boss'], desc:'预见致命窗口,以强治疗和护盾稳住主角。' },
  liadrin:{ name:'血骑士审判', icon:'🌞', type:'barrier', cd:32000, tags:['heal','shield','sunder'], desc:'审判目标并为主角加盾,圣光反击会制造破甲。' },
  alexstrasza:{ name:'生命缚誓', icon:'🐉', type:'rescue', cd:70000, tags:['heal','sustain','aoe'], desc:'生命守护者在低血时大幅治疗主角,并灼烧敌人。' },
  cenarius:{ name:'林地苏醒', icon:'🌳', type:'cleanse', cd:46000, tags:['heal','summon','cleanse'], desc:'林地力量净化减益并召来根须牵制目标。' },
  khadgar:{ name:'时序脉冲', icon:'⏱️', type:'tempo', cd:26000, tags:['tempo','caster','control'], desc:'主角暴击或首领战中压缩时间,重置协同节奏并短暂减速目标。' },
  maiev:{ name:'守望绝罚', icon:'🗡️', type:'execute', cd:22000, tags:['execute','control','mark'], desc:'目标被控制、标记或残血时执行绝罚追击。' },
  grommash:{ name:'战歌狂潮', icon:'🪓', type:'execute', cd:24000, tags:['execute','boss','tempo'], desc:'首领或残血阶段进入战歌狂潮,追加高暴击压制。' },
  voljin:{ name:'洛阿咒钉', icon:'🧿', type:'dot', cd:24000, tags:['dot','mark','sustain'], desc:'洛阿咒钉侵蚀目标,并把部分伤害转为续航。' },
  akama:{ name:'灰舌伏击', icon:'🌫️', type:'mark', cd:21000, tags:['mark','execute','control'], desc:'从阴影伏击目标,施加灰舌标记并短暂减速。' },
};
const COMPANION_UNIQUE_TRAITS = {
  fordring:{ name:'灰烬守誓', icon:'⚖️', tags:['shield','cleanse','boss'], def:1.04, hp:1.03, shieldPower:1.12, cdr:0.96, desc:'首领战和高压战线更稳,护盾类专属更厚。' },
  varian:{ name:'双持国王', icon:'🦁', tags:['tank','sunder','boss'], atk:1.03, def:1.04, specialPower:1.08, cdr:0.94, desc:'兼具护卫与压迫,首领战护卫节奏更快。' },
  thrall:{ name:'大地回声', icon:'⛈️', tags:['control','sustain','aoe'], hp:1.03, reg:1.12, cdr:0.95, desc:'控制和治疗波更可靠,适合长线战斗。' },
  illidan:{ name:'怒火节拍', icon:'🪽', tags:['execute','boss','tempo'], atk:1.05, spd:1.04, critd:10, specialPower:1.10, desc:'残血和首领前爆发更狠,攻速略高。' },
  arthas:{ name:'霜之饥渴', icon:'❄️', tags:['dot','control','sustain'], atk:1.03, hp:1.02, specialPower:1.08, desc:'持续伤害和吸血节奏更强,适合磨首领。' },
  jaina:{ name:'寒冰连锁', icon:'🧊', tags:['control','aoe','caster'], crit:4, cdr:0.93, specialPower:1.06, desc:'控场专属冷却更短,冰冻与减速窗口更密。' },
  sylvanas:{ name:'黑暗游侠', icon:'🏹', tags:['execute','dot','mark'], atk:1.04, crit:3, specialPower:1.08, desc:'标记和斩杀型战斗更强,适合收割。' },
  anduin:{ name:'王储慈悲', icon:'✨', tags:['heal','shield','cleanse'], hp:1.03, healPower:1.15, cdr:0.97, desc:'治疗专属更强,支援位也能稳定救场。' },
  tyrande:{ name:'月夜指引', icon:'🌙', tags:['mark','heal','boss'], crit:5, healPower:1.06, dungeon:1.04, desc:'标记首领并提供小治疗,副本适配收益更高。' },
  malfurion:{ name:'梦境根须', icon:'🌱', tags:['heal','cleanse','sustain'], hp:1.04, healPower:1.10, supportPower:1.08, desc:'持续治疗和净化支援更强。' },
  sw_guard:{ name:'城墙纪律', icon:'🧱', tags:['tank','shield','veteran'], def:1.07, hp:1.04, supportPower:1.12, desc:'低级护卫的支援价值更高,满星后很适合当挡刀位。' },
  horde_grunt:{ name:'步兵冲锋', icon:'🪓', tags:['execute','control','veteran'], atk:1.06, specialPower:1.06, desc:'低级斩杀支援,残血补刀更有存在感。' },
  apprentice:{ name:'学徒专注', icon:'✨', tags:['mark','caster','veteran'], crit:4, cdr:0.94, supportPower:1.08, desc:'廉价施法标记位,支援触发更频繁。' },
  acolyte:{ name:'烛火祷文', icon:'🙏', tags:['heal','cleanse','veteran'], healPower:1.12, supportPower:1.12, cdr:0.96, desc:'低级净化支援,专门克制毒和诅咒。' },
  scout:{ name:'先手侦察', icon:'👁️', tags:['mark','execute','veteran'], crit:5, cdr:0.92, dungeon:1.05, desc:'标记弱点更勤,副本推荐权重更高。' },
  guard_cap:{ name:'换防口令', icon:'🪖', tags:['tank','shield','summon'], def:1.06, shieldPower:1.10, supportPower:1.08, desc:'护卫和召唤列阵更稳,支援位也能补防线。' },
  al_ranger:{ name:'鹰眼哨戒', icon:'🍃', tags:['mark','summon','aoe'], spd:1.04, crit:3, dungeon:1.05, desc:'多目标侦察和标记更强。' },
  field_medic:{ name:'绷带条例', icon:'🩹', tags:['heal','cleanse','shield'], healPower:1.14, supportPower:1.10, desc:'急救和护盾支援更强,适合高压地图。' },
  shaman_app:{ name:'图腾余响', icon:'⚡', tags:['summon','control','aoe'], spd:1.03, cdr:0.95, specialPower:1.06, desc:'图腾牵制更频繁,多目标更有用。' },
  berserker:{ name:'濒血狂热', icon:'🩸', tags:['execute','sustain','veteran'], atk:1.07, critd:8, specialPower:1.08, desc:'越到残血越有威胁,低品质输出位更容易出场。' },
  saurfang:{ name:'老兵裂口', icon:'🩸', tags:['dot','sunder','execute'], atk:1.05, hp:1.02, specialPower:1.08, desc:'流血和破甲兼具,适合打硬目标。' },
  muradin:{ name:'铜须硬骨', icon:'⛰️', tags:['tank','control','sunder'], def:1.08, hp:1.03, cdr:0.96, desc:'控制坦更硬,震地节奏略快。' },
  maraad:{ name:'纳鲁余辉', icon:'🌟', tags:['heal','shield','cleanse'], healPower:1.08, shieldPower:1.10, supportPower:1.06, desc:'治疗和护盾同时强化。' },
  rexxar:{ name:'兽群默契', icon:'🐻', tags:['summon','boss','sustain'], atk:1.04, hp:1.03, specialPower:1.09, desc:'召唤和首领牵制更强。' },
  valeera:{ name:'无声起手', icon:'☠️', tags:['dot','execute','mark'], crit:6, spd:1.03, cdr:0.95, desc:'开场标记和毒刃频率更高。' },
  kael:{ name:'凤凰余烬', icon:'🦜', tags:['aoe','dot','caster'], atk:1.05, critd:8, specialPower:1.10, desc:'火焰溅射和灼烧更有威力。' },
  medivh:{ name:'守护者预案', icon:'📜', tags:['boss','tempo','shield'], cdr:0.92, shieldPower:1.08, dungeon:1.05, desc:'首领战节奏支援更快,副本适配更高。' },
  azshara:{ name:'女王仪态', icon:'👑', tags:['mark','caster','control'], atk:1.04, crit:4, specialPower:1.07, desc:'标记和控制兼具,施法目标处理更稳。' },
  ragnaros:{ name:'熔核威压', icon:'🔨', tags:['aoe','dot','stun'], atk:1.07, specialPower:1.12, desc:'清场和灼烧爆发更强。' },
  kelthuzad:{ name:'霜墓学识', icon:'⚰️', tags:['control','dot','shield'], cdr:0.95, shieldPower:1.10, specialPower:1.07, desc:'冰甲和寒霜控制更稳定。' },
  lichking:{ name:'王座统御', icon:'👑', tags:['dot','control','boss'], hp:1.06, def:1.05, specialPower:1.09, desc:'首领压迫和生存能力更强。' },
  kiljaeden:{ name:'欺诈预谋', icon:'🔥', tags:['mark','dot','boss'], atk:1.05, crit:4, dungeon:1.05, desc:'高威胁目标标记更准,副本适配更好。' },
  garrosh:{ name:'战帅铁令', icon:'🛡️', tags:['tank','shield','sunder'], atk:1.03, def:1.07, specialPower:1.08, desc:'护卫时仍能制造进攻压力。' },
  cairne:{ name:'血蹄沉稳', icon:'🐂', tags:['tank','sustain','shield'], hp:1.08, reg:1.15, shieldPower:1.08, desc:'持续承压能力更强。' },
  bolvar:{ name:'灰烬不灭', icon:'🔥', tags:['tank','shield','cleanse'], def:1.08, hp:1.04, cdr:0.96, desc:'护卫净化更可靠,适合危险副本。' },
  chen:{ name:'酒仙步法', icon:'🍺', tags:['tank','sustain','control'], spd:1.04, def:1.05, cdr:0.95, desc:'化解伤害的频率更高。' },
  rehgar:{ name:'幽魂链路', icon:'🐺', tags:['heal','summon','cleanse'], healPower:1.12, supportPower:1.08, desc:'链疗和狼群支援更强。' },
  velen:{ name:'先知预见', icon:'🔮', tags:['heal','shield','boss'], healPower:1.15, shieldPower:1.10, cdr:0.97, desc:'大额救场更强,尤其适合首领战。' },
  liadrin:{ name:'血骑士誓约', icon:'🌞', tags:['heal','shield','sunder'], atk:1.02, shieldPower:1.12, healPower:1.08, desc:'圣光护盾和反击破甲兼具。' },
  alexstrasza:{ name:'生命女王', icon:'🐉', tags:['heal','sustain','aoe'], hp:1.05, healPower:1.18, specialPower:1.06, desc:'大治疗最强,还能提供灼烧压制。' },
  cenarius:{ name:'林地脉动', icon:'🌳', tags:['heal','summon','cleanse'], healPower:1.10, supportPower:1.10, cdr:0.96, desc:'净化和召唤牵制更常见。' },
  khadgar:{ name:'时序校准', icon:'⏱️', tags:['tempo','caster','control'], cdr:0.90, spd:1.03, dungeon:1.06, desc:'节奏型随从,协同和专属战斗更频繁。' },
  maiev:{ name:'守望者耐心', icon:'🗡️', tags:['execute','control','mark'], crit:5, specialPower:1.08, cdr:0.95, desc:'等待控制或标记窗口后爆发更高。' },
  grommash:{ name:'战歌血性', icon:'🪓', tags:['execute','boss','tempo'], atk:1.08, critd:10, specialPower:1.10, desc:'高风险高爆发,首领残血阶段压制力强。' },
  voljin:{ name:'洛阿低语', icon:'🧿', tags:['dot','mark','sustain'], crit:4, healPower:1.06, specialPower:1.07, desc:'诅咒和续航兼具,适合持续战。' },
  akama:{ name:'灰舌暗路', icon:'🌫️', tags:['mark','execute','control'], spd:1.05, crit:4, supportPower:1.07, desc:'伏击和支援标记更灵活。' },
};
/* 随从战术指令已删除: 统一按"均衡"行为战斗(数值乘区恒为 1), 仅保留战友反应 */
const COMPANION_TACTIC_BALANCED = { label:'均衡', icon:'⚖️', reaction:'均衡协助', atk:1, def:1, hp:1, spd:1, heal:1, shield:1, dmg:1, aggro:0 };
function companionTacticKey(){ return 'balanced'; }
function companionTacticMeta(){ return COMPANION_TACTIC_BALANCED; }
function companionTacticHealMult(){ return 1; }
function companionTacticShieldMult(){ return 1; }
function companionTacticDmgMult(){ return 1; }
function companionSkillCdLeft(i){ return Math.max(0, ((compSkillCd&&compSkillCd[i])||0) - Date.now()); }   // 供 UI 显示剩余CD(毫秒)
function companionReactionLeftMs(now){ return Math.max(0, (state._compReactionUntil || 0) - (now || Date.now())); }
function companionResonanceLeftMs(now){ return Math.max(0, (state._compResonanceUntil || 0) - (now || Date.now())); }
function companionReactionUiState(now){
  const ts = now || Date.now();
  const meta = companionTacticMeta();
  const left = companionReactionLeftMs(ts);
  return {
    icon:meta.icon || '🐾',
    name:meta.reaction || '战友反应',
    tactic:meta.label || '均衡',
    desc:companionReactionDesc(companionTacticKey()),
    cdMs:COMPANION_REACTION_CD_MS,
    leftMs:left,
    ready:left <= 0,
    recent:(state._compReactionLastAt || 0) > ts - 1800
  };
}
function companionResonanceUiState(now){
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  const info = companionResonanceInfo(tpl);
  if(!info.rank) return null;
  const ts = now || Date.now();
  const left = companionResonanceLeftMs(ts);
  return {
    icon:'⚜️',
    name:info.name,
    desc:info.desc,
    rank:info.rank,
    bondNames:info.bondNames,
    cdMs:COMPANION_RESONANCE_CD_MS,
    leftMs:left,
    ready:left <= 0,
    recent:(state._compResonanceLastAt || 0) > ts - 1800
  };
}
function companionEffectiveSkillCdMs(sk){
  const base = Math.max(0.5, (sk?.cd || COMP_SKILL_DEFAULT_CD)) * 1000;
  const floor = sk?._signature ? 3000 : 1500;
  return Math.max(floor, Math.floor(base * COMPANION_SKILL_CD_MULT));
}
function companionEffectiveSkillCdSec(sk){ return +(companionEffectiveSkillCdMs(sk) / 1000).toFixed(1); }
const COMPANION_USE_UNLOCK_LEVEL = { white:1, green:30, blue:50, purple:60, orange:70 };
const COMPANION_USE_QUALITY_ORDER = ['white','green','blue','purple','orange'];
function companionQualityUnlockLevel(qKey){ return COMPANION_USE_UNLOCK_LEVEL[qKey || 'white'] || 1; }
function companionUseMaxQualityKey(lvl){
  const level = Number.isFinite(lvl) ? lvl : (state.hero?.lvl || 1);
  if(level >= 70) return 'orange';
  if(level >= 60) return 'purple';
  if(level >= 50) return 'blue';
  if(level >= 30) return 'green';
  return 'white';
}
function companionUseMaxQualityName(lvl){
  const key = companionUseMaxQualityKey(lvl);
  const q = (typeof COMPANION_QUALITY !== 'undefined') ? COMPANION_QUALITY.find(x => x.key === key) : null;
  return q?.name || key;
}
function companionUseRuleText(lvl){
  const level = Number.isFinite(lvl) ? lvl : (state.hero?.lvl || 1);
  return `高品质随从可提前出战(效果按等级压缩), 30/50/60/70级后优秀/精良/史诗/传说全额发挥。`;
}
function companionUseGate(tpl, lvl){
  const q = (typeof compQuality === 'function') ? compQuality(tpl) : { key:tpl?.quality || 'white', name:tpl?.quality || '普通' };
  const level = Number.isFinite(lvl) ? lvl : (state.hero?.lvl || 1);
  const reqLevel = companionQualityUnlockLevel(q.key);
  /* 高品质随从不再锁死: 可提前出战, 效果从40%线性成长到门槛级的100% */
  const allowed = true;
  const scalePct = level >= reqLevel ? 100 : Math.round((0.4 + 0.6 * Math.max(0, Math.min(1, level / reqLevel))) * 100);
  return {
    allowed,
    level,
    reqLevel,
    scalePct,
    qKey:q.key,
    qName:q.name,
    maxKey:companionUseMaxQualityKey(level),
    maxName:companionUseMaxQualityName(level),
    text:scalePct < 100 ? `${q.name}随从提前出战: 当前以 ${scalePct}% 效果参战, ${reqLevel}级后全额发挥。${companionUseRuleText(level)}` : companionUseRuleText(level)
  };
}
function companionCanUseTpl(tpl, lvl){ return companionUseGate(tpl, lvl).allowed; }
function getActiveCompanion(){
  if(state.activeCompanion<0||!state.companions[state.activeCompanion])return null;
  const comp = state.companions[state.activeCompanion];
  const tpl = COMPANIONS.find(c => c.key === comp.key);
  if(tpl && !companionCanUseTpl(tpl)) return null;
  return comp;
}
function companionUse(idx){
  const comp = state.companions[idx];
  const tpl = comp && COMPANIONS.find(c => c.key === comp.key);
  if(!comp || !tpl) return false;
  const gate = companionUseGate(tpl);
  if(!gate.allowed){
    log(`🐾 ${tpl.name} 暂未解锁: ${gate.text}`,'bad');
    return false;
  }
  state.activeCompanion = idx;
  if(typeof ensureCompanionSupportState === 'function') ensureCompanionSupportState();
  initCompanionHp();
  recomputeStats();
  markDirty('companion','hero');
  log('🐾 随从出战!','good');
  return true;
}
function ensureCompanionUseEligibility(){
  let changed = false;
  const comp = state.activeCompanion >= 0 ? state.companions[state.activeCompanion] : null;
  const tpl = comp && COMPANIONS.find(c => c.key === comp.key);
  if(comp && tpl && !companionCanUseTpl(tpl)){
    state.activeCompanion = -1;
    state._compHp = 0;
    changed = true;
  }
  const beforeSupport = Array.isArray(state.companionSupport) ? state.companionSupport.join('|') : '';
  if(typeof ensureCompanionSupportState === 'function') ensureCompanionSupportState();
  const afterSupport = Array.isArray(state.companionSupport) ? state.companionSupport.join('|') : '';
  if(beforeSupport !== afterSupport) changed = true;
  if(changed){
    recomputeStats();
    markDirty('companion','hero');
  }
  return !changed;
}
function companionIsAwakened(comp){ return !!(comp && (comp.awakened || (comp.awakenRank || 0) > 0)); }
function companionAwakenCostBase(qKey){ return COMPANION_AWAKEN_COST[qKey || 'white'] || COMPANION_AWAKEN_COST.white; }
function companionAwakenInfo(comp, tpl){
  const q = (typeof compQuality === 'function') ? compQuality(tpl) : { key:'white', name:'普通' };
  const base = companionAwakenCostBase(q.key);
  return {
    active: companionIsAwakened(comp),
    rank: companionIsAwakened(comp) ? (comp.awakenRank || 1) : 0,
    qKey:q.key,
    qName:q.name,
    statPct:base.statPct || 0.1,
    familiarity:comp?.familiarity || 0,
  };
}
function companionAwakenSkillDef(tpl){
  if(!tpl) return null;
  const q = (typeof compQuality === 'function') ? compQuality(tpl) : { key:'white' };
  const pow = ({ white:1.30, green:1.65, blue:2.05, purple:2.60, orange:3.30 })[q.key] || 1.3;
  const baseName = tpl.signature?.name || tpl.name || '随从';
  if(tpl.role === 'tank'){
    return {
      _awakenSkill:true, name:`觉醒·${baseName}`, icon:'🌟', type:'buff',
      buff:'sacredShield', buffTarget:'both', duration:14000, cd:20,
      healPct:+(0.10 * pow).toFixed(3), shieldPct:+(0.24 * pow).toFixed(3), cleanse:true,
      desc:'觉醒守护技:为主角和随从施加巨额护盾、治疗并净化减益。'
    };
  }
  if(tpl.role === 'heal'){
    return {
      _awakenSkill:true, name:`觉醒·${baseName}`, icon:'🌟', type:'heal',
      heal:+(0.36 * pow).toFixed(3), healTarget:'both', healPct:+(0.10 * pow).toFixed(3),
      shieldPct:+(0.18 * pow).toFixed(3), cleanse:true, cd:20,
      desc:'觉醒救场技:同时大治疗主角和随从,追加护盾并净化减益。'
    };
  }
  return {
    _awakenSkill:true, name:`觉醒·${baseName}`, icon:'🌟', type:'dmg',
    mul:+(7.0 * pow).toFixed(1), alwaysCrit:q.key === 'purple' || q.key === 'orange',
    heroAtkPct:+(0.10 * pow).toFixed(2), extraHitPct:+(0.22 * pow).toFixed(2),
    dotPct:+(0.18 * pow).toFixed(3), dotMs:10000, splashPct:+(0.42 * pow).toFixed(2),
    executeBonus:+(0.34 * pow).toFixed(2), executeThreshold:0.45, bonusVsBoss:+(0.26 * pow).toFixed(2),
    cd:18, desc:'觉醒爆发技:超高倍率打击,吃主角攻击协同,追加追击段,对首领和残血目标极强。'
  };
}
function companionAwakenSkill(tpl, comp){ return companionIsAwakened(comp) ? companionAwakenSkillDef(tpl) : null; }
function companionOwnedByKey(key){ return (state.companions || []).find(c => c && c.key === key) || null; }
function companionSupportMaxSlots(){ return COMPANION_SUPPORT_SLOTS; }
function ensureCompanionSupportState(){
  if(!Array.isArray(state.companionSupport)) state.companionSupport = [];
  const owned = new Set((state.companions || []).map(c => c.key));
  const activeKey = getActiveCompanion()?.key;
  const out = [];
  for(const key of state.companionSupport){
    if(!key || !owned.has(key) || key === activeKey || out.includes(key)) continue;
    const tpl = COMPANIONS.find(c => c.key === key);
    if(tpl && !companionCanUseTpl(tpl)) continue;
    out.push(key);
    if(out.length >= companionSupportMaxSlots()) break;
  }
  state.companionSupport = out;
  return out;
}
function companionSupportEntries(){
  return ensureCompanionSupportState().map((key, slot) => {
    const comp = companionOwnedByKey(key);
    const tpl = comp && COMPANIONS.find(c => c.key === key);
    return comp && tpl ? { key, slot, comp, tpl } : null;
  }).filter(Boolean);
}
function companionSupportSet(key){
  const comp = companionOwnedByKey(key);
  const tpl = comp && COMPANIONS.find(c => c.key === key);
  if(!comp || !tpl) return log('🐾 需要先获得这个随从','bad');
  if(getActiveCompanion()?.key === key) return log('🐾 出战随从不能放入支援位','bad');
  const arr = ensureCompanionSupportState();
  if(arr.includes(key)){
    state.companionSupport = arr.filter(k => k !== key);
    log(`🐾 ${tpl.name} 已离开支援位`,'good');
  }else{
    const gate = companionUseGate(tpl);
    if(!gate.allowed) return log(`🐾 ${tpl.name} 暂未解锁: ${gate.text}`,'bad');
    if(arr.length >= companionSupportMaxSlots()) arr.shift();
    arr.push(key);
    state.companionSupport = arr;
    log(`🐾 ${tpl.name} 加入支援位`,'good');
  }
  recomputeStats();
  markDirty('companion','hero');
  if(typeof saveState === 'function') saveState();
}
function companionSupportIsSlotted(key){ return ensureCompanionSupportState().includes(key); }
function companionVeteranInfo(tpl, comp){
  if(!tpl || !comp) return null;
  const q = (typeof compQuality === 'function') ? compQuality(tpl).key : (tpl.quality || 'white');
  const stars = comp.stars || 1;
  if(q === 'white' && stars >= 5) return { key:'white', name:'老兵执勤', icon:'🎖️', desc:'白色随从满星后解锁:专属战斗和支援冷却缩短15%,支援强度提高10%。', cdMult:0.85, supportMult:1.10, power:1 };
  if(q === 'green' && stars >= 5) return { key:'green', name:'精锐老兵', icon:'🏅', desc:'绿色随从满星后解锁:专属战斗和支援冷却缩短10%,支援强度提高16%。', cdMult:0.90, supportMult:1.16, power:1 };
  if(q === 'blue' && stars >= 5) return { key:'blue', name:'战场专精', icon:'🔷', desc:'蓝色随从满星后解锁:专属战斗强度提高8%,更适合作为机制位。', cdMult:0.94, supportMult:1.08, power:1 };
  return null;
}
function companionUniqueTrait(keyOrTpl){
  const key = typeof keyOrTpl === 'string' ? keyOrTpl : keyOrTpl?.key;
  return key ? (COMPANION_UNIQUE_TRAITS[key] || null) : null;
}
function companionUniqueTraitDesc(keyOrTpl){
  const trait = companionUniqueTrait(keyOrTpl);
  return trait ? `${trait.name}:${trait.desc}` : '';
}
function companionUniqueTraitTags(tpl){
  const trait = companionUniqueTrait(tpl);
  return trait?.tags || [];
}
function companionUniqueTraitSummary(tpl){
  const trait = companionUniqueTrait(tpl);
  if(!trait) return '';
  const bits = [];
  if(trait.atk) bits.push(`攻击×${trait.atk}`);
  if(trait.def) bits.push(`防御×${trait.def}`);
  if(trait.hp) bits.push(`生命×${trait.hp}`);
  if(trait.spd) bits.push(`攻速×${trait.spd}`);
  if(trait.crit) bits.push(`暴击+${trait.crit}`);
  if(trait.critd) bits.push(`爆伤+${trait.critd}`);
  if(trait.healPower) bits.push(`治疗×${trait.healPower}`);
  if(trait.shieldPower) bits.push(`护盾×${trait.shieldPower}`);
  if(trait.specialPower) bits.push(`专属×${trait.specialPower}`);
  if(trait.supportPower) bits.push(`支援×${trait.supportPower}`);
  if(trait.cdr) bits.push(`冷却×${trait.cdr}`);
  return bits.join(' · ');
}
function companionUniqueHealMult(tpl){ return companionUniqueTrait(tpl)?.healPower || 1; }
function companionUniqueShieldMult(tpl){ return companionUniqueTrait(tpl)?.shieldPower || 1; }
function companionUniqueSpecialPower(tpl, support){
  const trait = companionUniqueTrait(tpl);
  if(!trait) return 1;
  return (trait.specialPower || 1) * (support ? (trait.supportPower || 1) : 1);
}
function companionUniqueCooldownMult(tpl, support){
  const trait = companionUniqueTrait(tpl);
  if(!trait) return 1;
  return (trait.cdr || 1) * (support && trait.supportCdr ? trait.supportCdr : 1);
}
function companionCombatSpecial(key){ return COMPANION_COMBAT_SPECIALS[key] || null; }
function companionCombatSpecialTags(tpl){
  const spec = companionCombatSpecial(tpl?.key);
  return Array.from(new Set([...(spec?.tags || []), ...companionUniqueTraitTags(tpl)]));
}
function companionCurrentDungeon(){
  const key = state.dungeonState?.key || state.mythicState?.key || '';
  return key && typeof DUNGEONS !== 'undefined' ? DUNGEONS.find(d => d.key === key) : null;
}
function companionDungeonNeedTags(dg){
  if(!dg) return [];
  const tags = new Set();
  const text = `${dg.key || ''} ${dg.name || ''} ${dg.desc || ''} ${dg.type || ''}`.toLowerCase();
  const themeTags = typeof dungeonTraitTagsForDungeon === 'function' ? dungeonTraitTagsForDungeon(dg.key) : [];
  for(const tag of themeTags || []){
    if(['poison','plague','shadow','void','ritual','undead'].includes(tag)) tags.add('cleanse');
    if(['mech','titan','fortress','giant'].includes(tag)) tags.add('sunder');
    if(['spider','beast','pirate','orc','martial'].includes(tag)) tags.add('aoe');
    if(['time','caster','arcane','ethereal'].includes(tag)) tags.add('control');
    if(['dragon','fire','burst'].includes(tag)) tags.add('shield');
    if(['raid','oldgod','boss'].includes(tag)) tags.add('boss');
    if(['dot','blood'].includes(tag)) tags.add('sustain');
    if(['execute'].includes(tag)) tags.add('execute');
  }
  if(dg.type === 'raid' || (dg.bosses || []).length >= 4) tags.add('boss');
  if(/毒|疫|瘟|诅咒|暗影|虚空|腐/.test(text)) tags.add('cleanse');
  if(/机械|泰坦|护盾|壁垒|装甲/.test(text)) tags.add('sunder');
  if(/小怪|蛛|虫|海盗|兽人|多/.test(text)) tags.add('aoe');
  if(/时序|法师|奥术|施法|虚灵/.test(text)) tags.add('control');
  if(/龙|火|爆发|熔|炎/.test(text)) tags.add('shield');
  if(!tags.size) tags.add(dg.type === 'raid' ? 'boss' : 'control');
  return Array.from(tags).slice(0, 5);
}
function companionDungeonFitInfo(tpl, dg){
  if(!tpl || !dg) return { score:0, matched:[], needs:companionDungeonNeedTags(dg), label:'常规' };
  const needs = companionDungeonNeedTags(dg);
  const tags = new Set(companionCombatSpecialTags(tpl));
  if(tpl.role === 'tank'){ tags.add('tank'); tags.add('shield'); }
  if(tpl.role === 'heal'){ tags.add('heal'); tags.add('cleanse'); tags.add('sustain'); }
  if(tpl.role === 'dps') tags.add('execute');
  const matched = needs.filter(tag => tags.has(tag) || (tag === 'shield' && tags.has('tank')) || (tag === 'sunder' && tags.has('mark')));
  return { score:matched.length, matched, needs, label:matched.length ? matched.map(companionDungeonTagLabel).join('/') : '常规' };
}
function companionDungeonTagLabel(tag){
  return ({ cleanse:'净化', sunder:'易伤', aoe:'清场', control:'控场', shield:'护盾', boss:'首领', sustain:'续航', execute:'斩杀', mark:'标记', summon:'召唤', tempo:'节奏', tank:'护卫' })[tag] || tag;
}
function companionDungeonFitMult(tpl){
  const dg = companionCurrentDungeon();
  const fit = companionDungeonFitInfo(tpl, dg);
  const unique = companionUniqueTrait(tpl);
  if(!fit.score) return unique?.dungeon || 1;
  const q = (typeof compQuality === 'function' && tpl) ? compQuality(tpl).key : 'white';
  const lowBonus = (q === 'white' || q === 'green') ? 0.012 : 0;
  return (unique?.dungeon || 1) * (1 + Math.min(0.075, fit.score * (0.018 + lowBonus)));
}
function companionSignature(tpl){ return tpl?.signature || null; }
function notifyCompanionSignature(sig, tpl, text, now){
  if(!sig || !tpl) return;
  if(!state._compSignatureNoticeAt) state._compSignatureNoticeAt = {};
  const key = `${tpl.key}:${sig.name}:${text}`;
  if((state._compSignatureNoticeAt[key] || 0) > now) return;
  state._compSignatureNoticeAt[key] = now + 5000;
  log(`${tpl.emoji || '🐾'} ${tpl.name} 触发专属技 ${sig.icon || '✨'} ${sig.name}${text ? ' · ' + text : ''}`,'good');
}
function companionSignatureSkill(tpl){
  const sig = companionSignature(tpl);
  if(!sig || sig.mode === 'passive') return null;
  return Object.assign({_signature:true, cd:sig.cd||18}, sig);
}
function applyCompanionSignatureStats(stats, tpl){
  const sig = companionSignature(tpl);
  if(!sig || sig.mode !== 'passive') return stats;
  if(sig.atkMul) stats.atk = Math.floor(stats.atk * sig.atkMul);
  if(sig.defMul) stats.def = Math.floor(stats.def * sig.defMul);
  if(sig.hpMul) stats.hpMax = Math.floor(stats.hpMax * sig.hpMul);
  if(sig.spdMul) stats.spd = +(stats.spd * sig.spdMul).toFixed(2);
  if(sig.regMul) stats.reg = Math.max(1, Math.floor(stats.reg * sig.regMul));
  if(sig.critAdd) stats.crit += sig.critAdd;
  if(sig.critdAdd) stats.critd += sig.critdAdd;
  return stats;
}
function applyCompanionSignatureHit(sig, st, mon, dmgDone, now){
  if(!sig || sig.mode !== 'passive' || !mon || dmgDone <= 0) return;
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  let note = '';
  if(sig.bonusVsState && monsterStateActive(mon, sig.bonusVsState)){
    const extra = absorbMonsterBarrier(mon, Math.max(1, Math.floor(dmgDone * (sig.bonusStatePct || 0.3))), sig.icon || '✨').remaining;
    if(extra > 0){ mon.hp -= extra; trackDmg('comp', extra); showMonsterFloat(mon, (sig.icon || '✨') + '-' + extra, '#fbbf24', allySideFloatOpts({ variant:'crit' })); }
    note = note || '追猎强化';
  }
  if(sig.dotPct) applyMonsterDot(mon, `sig:${st.name}:${sig.name}`, Math.max(1, Math.floor(dmgDone * sig.dotPct)), sig.dotMs || 6000, { icon:sig.icon || '✨', name:sig.name, source:st.name });
  if(sig.slow) mon.slowUntil = Math.max(mon.slowUntil || 0, now + (sig.slowMs || 4000));
  if(sig.stun) mon.stunUntil = Math.max(mon.stunUntil || 0, now + (sig.stunMs || 1200));
  if(sig.sunder) mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + (sig.sunderMs || 12000));
  if(sig.stateKey) applyMonsterState(mon, sig.stateKey, sig.stateMs || 8000);
  if(sig.splashPct) applyCompanionSplash(mon, dmgDone, sig.splashPct, sig.icon || '💥', '#fca5a5');
  if(sig.executeBonus && mon.hp > 0 && mon.hp <= mon.hpMax * (sig.executeThreshold || 0.35)){
    const extra = absorbMonsterBarrier(mon, Math.max(1, Math.floor(dmgDone * sig.executeBonus)), sig.icon || '✨').remaining;
    if(extra > 0){ mon.hp -= extra; trackDmg('comp', extra); showMonsterFloat(mon, (sig.icon || '✨') + '-' + extra, '#fbbf24', allySideFloatOpts({ variant:'crit' })); }
    note = '斩杀强化';
  }
  if(sig.bonusVsBoss && mon.isBoss){
    const extra = absorbMonsterBarrier(mon, Math.max(1, Math.floor(dmgDone * sig.bonusVsBoss)), sig.icon || '👑').remaining;
    if(extra > 0){ mon.hp -= extra; trackDmg('comp', extra); showMonsterFloat(mon, (sig.icon || '👑') + '-' + extra, '#fbbf24', allySideFloatOpts({ variant:'crit' })); }
    note = note || '首领压制';
  }
  if(sig.healPctHero){
    const amt = Math.floor(state.hero.hpMax * sig.healPctHero);
    healHeroAmount(amt, sig.icon || '✨', '#6ee7b7', 'comp', sig.name || '专属治疗');
    note = note || '回响治疗';
  }
  if(sig.healPctComp) healCompanionAmount(Math.floor(st.hpMax * sig.healPctComp), sig.icon || st.emoji, '#6ee7b7', 'comp', sig.name || '专属治疗');
  if(sig.shieldPctHero) addTalentShield(Math.floor(state.hero.hpMax * sig.shieldPctHero), true);
  if(sig.shieldPctComp) addCompanionBarrier(Math.floor(st.hpMax * sig.shieldPctComp), sig.icon || '🛡️', '#93c5fd');
  if(sig.dotPct && !note) note = '附加持续伤害';
  else if(sig.stateKey && !note) note = '施加专属印记';
  else if(sig.shieldPctHero || sig.shieldPctComp) note = note || '护盾触发';
  if(note) notifyCompanionSignature(sig, tpl, note, now);
}
function computeCompanionTemplateStats(comp, tpl, opts){
  if(!comp || !tpl) return null;
  const q=(typeof compQuality==='function')?compQuality(tpl):{key:'white'};
  const qm=COMPANION_COMBAT_QUALITY[q.key]||0.42;
  const sm=1+COMPANION_STAR_GROWTH*((comp.stars||1)-1);
  const role=COMPANION_ROLE_PROFILE[tpl.role]||COMPANION_ROLE_PROFILE.dps;
  const skills=(tpl.skills||[]).slice();
  const sigSkill = companionSignatureSkill(tpl);
  if(sigSkill) skills.push(sigSkill);
  const awakenSkill = companionAwakenSkill(tpl, comp);
  if(awakenSkill) skills.push(awakenSkill);
  const tactic = opts?.support ? { atk:1, def:1, hp:1, spd:1, heal:1 } : companionTacticMeta();
  const dungeonMult = opts?.ignoreDungeon ? 1 : companionDungeonFitMult(tpl);
  const supportScale = opts?.support ? (opts.supportScale || 1) : 1;
  const veteran = companionVeteranInfo(tpl, comp);
  const veteranPower = veteran ? (opts?.support ? veteran.supportMult : 1.04) : 1;
  const unique = companionUniqueTrait(tpl);
  const awaken = companionAwakenInfo(comp, tpl);
  const awakenMult = awaken.active ? 1 + awaken.statPct : 1;
  /* 提前出战的高品质随从: 参战属性按等级压缩(companionUseGate.scalePct) */
  const earlyUse = (typeof companionUseGate === 'function') ? companionUseGate(tpl) : null;
  const earlyUseMult = (earlyUse && earlyUse.scalePct < 100) ? (earlyUse.scalePct / 100) : 1;
  /* 好感度加成: 每级随从参战属性+2% */
  const affMult = (typeof companionAffinityLevel === 'function') ? (1 + (Math.max(1, companionAffinityLevel(comp)) - 1) * 0.02) : 1;
  const stats={name:tpl.name,emoji:tpl.emoji,role:tpl.role,skills,signature:companionSignature(tpl),veteran,unique,awaken,earlyUseScalePct:earlyUse ? earlyUse.scalePct : 100,atk:Math.floor(state.hero.atk*qm*sm*role.atk*(tpl.atkMul||1)*(tactic.atk||1)*supportScale*dungeonMult*veteranPower*(unique?.atk||1)*awakenMult*earlyUseMult*affMult),def:Math.floor(state.hero.def*qm*sm*0.72*role.def*(tpl.defMul||1)*(tactic.def||1)*supportScale*(unique?.def||1)*awakenMult*earlyUseMult*affMult),hpMax:Math.floor(state.hero.hpMax*qm*sm*role.hp*(tpl.hpMul||1)*(tactic.hp||1)*supportScale*(unique?.hp||1)*awakenMult*earlyUseMult),crit:Math.floor(state.hero.crit*qm*0.40*(tpl.critMul||1))+(unique?.crit||0)+(awaken.active?2:0),critd:Math.floor(state.hero.critd*role.critd*(tpl.critdMul||1))+(unique?.critd||0)+(awaken.active?10:0),spd:state.hero.spd*role.spd*(tpl.spdMul||1)*(tactic.spd||1)*(unique?.spd||1)*(awaken.active?1.04:1),reg:Math.max(1, Math.floor((state.hero.reg||0)*role.reg*(tpl.regMul||1)*(tactic.heal||1)*supportScale*(unique?.reg||1)*awakenMult*earlyUseMult*affMult))};
  applyCompanionSignatureStats(stats, tpl);
  if(!opts?.support){
    applyCompanionBuffEffects(stats);
    const dm = companionDebuffStatMults();
    stats.atk = Math.max(1, Math.floor(stats.atk * dm.atk));
    stats.def = Math.max(0, Math.floor(stats.def * dm.def));
    stats.spd = +(Math.max(0.35, stats.spd * dm.spd)).toFixed(2);
  }
  return stats;
}
function computeCompanionStats(){const comp=getActiveCompanion();if(!comp)return null;const tpl=COMPANIONS.find(c=>c.key===comp.key);return computeCompanionTemplateStats(comp,tpl);}
/* 随从给主角的加成:专属(随星级强化)+ 定位 + 收藏 + 羁绊 */
function collectCompanionMod(){
  const out={atkPct:0,hpPct:0,defPct:0,critdPct:0,spdPct:0,crit:0,leech:0,vers:0,mastery:0,regFlat:0};
  if(!state||!state.companions)return out;
  const comp=getActiveCompanion();
  if(comp){const tpl=COMPANIONS.find(c=>c.key===comp.key);
    if(tpl){const starF=1+0.2*((comp.stars||1)-1);
      const awaken = companionAwakenInfo(comp, tpl);
      const awakenF = awaken.active ? 1.15 : 1;
      for(const[k,v]of Object.entries(tpl.bonus||{}))out[k]=(out[k]||0)+v*starF*awakenF;
      const role=(typeof ROLE_BONUS==='object')&&ROLE_BONUS[tpl.role];
      if(role)for(const[k,v]of Object.entries(role))out[k]=(out[k]||0)+v;
      if(awaken.active){
        const mod = COMPANION_AWAKEN_HERO_MOD[awaken.qKey] || COMPANION_AWAKEN_HERO_MOD.white;
        for(const[k,v]of Object.entries(mod))out[k]=(out[k]||0)+v;
      }}}
  const owned=state.companions.length;
  out.atkPct+=Math.min(owned*0.05,1.2);
  out.hpPct+=Math.min(owned*0.08,1.8);   // 收藏被动保留存在感,但不再把角色面板顶飞
  if(typeof COMPANION_BONDS!=='undefined'){const ks=new Set(state.companions.map(c=>c.key));
    for(const b of COMPANION_BONDS){if(b.keys.every(k=>ks.has(k)))for(const[k,v]of Object.entries(b.mod))out[k]=(out[k]||0)+v;}}
  /* 上阵共鸣: 羁绊全员同时上阵(出战+支援)时, 羁绊加成额外+50% */
  if(typeof COMPANION_BONDS!=='undefined'){
    const deployed=new Set();
    const act=state.companions&&state.companions[state.activeCompanion];
    if(act)deployed.add(act.key);
    for(const k of(state.companionSupport||[]))deployed.add(k);
    if(deployed.size){for(const b of COMPANION_BONDS){
      if(b.keys.every(k=>deployed.has(k))&&b.mod)for(const[k,v]of Object.entries(b.mod))out[k]=(out[k]||0)+v*0.5;
    }}
  }
  return out;
}
function activeCompanionBonds(){if(typeof COMPANION_BONDS==='undefined'||!state.companions)return[];const ks=new Set(state.companions.map(c=>c.key));return COMPANION_BONDS.filter(b=>b.keys.every(k=>ks.has(k)));}
function companionResonanceBonds(tpl){
  if(!tpl) return [];
  return activeCompanionBonds().filter(b => Array.isArray(b.keys) && b.keys.includes(tpl.key));
}
function companionResonanceInfo(tpl){
  const bonds = companionResonanceBonds(tpl);
  const rank = Math.min(3, bonds.length);
  if(!rank) return { rank:0, bonds:[], bondNames:'', name:'羁绊共鸣', desc:'出战随从参与的羁绊激活后解锁战斗共鸣。' };
  const role = tpl?.role || 'dps';
  const name = role === 'tank' ? '守护共鸣' : role === 'heal' ? '圣愈共鸣' : '夹击共鸣';
  const effect = role === 'tank'
    ? `为主角和随从施加护盾，强度按参与羁绊数提升。`
    : role === 'heal'
      ? `治疗主角并补上护盾，强度按参与羁绊数提升。`
      : `对当前目标追加一次夹击伤害，伤害有最大生命上限。`;
  const challenge = `敌方警觉:怪物生命+${Math.round(rank * 1.5)}%，攻击+${Math.round(rank * 1.2)}%。`;
  return { rank, bonds, bondNames:bonds.map(b=>b.name).join('、'), name, desc:`${effect} 冷却60秒。${challenge}` };
}
function companionResonanceChallengeMult(){
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  const rank = companionResonanceInfo(tpl).rank || 0;
  return rank > 0 ? { rank, hp:1 + rank * 0.015, atk:1 + rank * 0.012 } : { rank:0, hp:1, atk:1 };
}
function companionCombatPressureMult(){
  const comp = getActiveCompanion();
  const tpl = comp && COMPANIONS.find(c=>c.key===comp.key);
  const supportCount = companionSupportEntries().length;
  if(!tpl && !supportCount) return { rank:0, hp:1, atk:1, name:'' };
  const rank = tpl ? (companionResonanceInfo(tpl).rank || 0) : 0;
  const qKey = tpl && typeof compQuality === 'function' ? compQuality(tpl).key : (tpl?.quality || 'white');
  const qPressure = ({ white:0.020, green:0.040, blue:0.070, purple:0.105, orange:0.155 })[qKey] || 0.02;
  const stars = comp ? Math.max(1, comp.stars || 1) : 1;
  const special = tpl && companionCombatSpecialDesc(tpl.key) ? 1 : 0;
  const unique = tpl && companionUniqueTrait(tpl) ? 1 : 0;
  const extraSkills = tpl && Array.isArray(tpl.skills) ? tpl.skills.filter(s => s && s._extraSkill).length : 0;
  const legendSkills = tpl && Array.isArray(tpl.skills) ? tpl.skills.filter(s => s && s._legendSkill).length : 0;
  const coverageSkills = tpl && Array.isArray(tpl.skills) ? tpl.skills.filter(s => s && s._coverageSkill).length : 0;
  const qualitySkills = tpl && Array.isArray(tpl.skills) ? tpl.skills.filter(s => s && s._qualitySkill).length : 0;
  const totalSkills = tpl && Array.isArray(tpl.skills) ? tpl.skills.length : 0;
  const awaken = companionIsAwakened(comp) ? 1 : 0;
  const awakenedSupport = companionSupportEntries().filter(entry => companionIsAwakened(entry.comp)).length;
  const supportPressure = supportCount * 0.012;
  const starPressure = Math.max(0, stars - 1) * 0.018;
  const skillPressure = Math.min(0.18, totalSkills * 0.010 + qualitySkills * 0.012);
  return {
    rank,
    hp:1.025 + qPressure + starPressure + skillPressure + rank * 0.026 + special * 0.014 + unique * 0.010 + extraSkills * 0.010 + legendSkills * 0.020 + coverageSkills * 0.006 + awaken * 0.120 + awakenedSupport * 0.030 + supportPressure,
    atk:1.018 + qPressure * 0.62 + starPressure * 0.65 + skillPressure * 0.45 + rank * 0.018 + special * 0.010 + unique * 0.006 + extraSkills * 0.006 + legendSkills * 0.012 + coverageSkills * 0.004 + awaken * 0.070 + awakenedSupport * 0.018 + supportPressure * 0.75,
    name:rank > 0 ? '羁绊警觉' : (supportCount ? '战团压迫' : '战友压迫')
  };
}
function applyCompanionChallengeScaling(mon){
  if(!mon || mon._companionChallengeApplied) return;
  const ch = companionCombatPressureMult();
  if(ch.hp === 1 && ch.atk === 1) return;
  mon.hpMax = Math.max(1, Math.floor(mon.hpMax * ch.hp));
  mon.hp = Math.max(1, Math.floor((mon.hp || mon.hpMax) * ch.hp));
  mon.atk = Math.max(1, Math.floor(mon.atk * ch.atk));
  mon._companionChallengeApplied = true;
  mon._companionChallengeRank = ch.rank;
  mon._companionChallengeName = ch.name;
}
function applyCompanionChallengeScalingToCurrent(){
  if(!Array.isArray(state.currentMonsters)) return;
  for(const mon of state.currentMonsters) applyCompanionChallengeScaling(mon);
}
const COMPANION_MISSION_TYPES = [
  { key:'frontline', name:'前线护送', icon:'🛡️', role:'tank', trait:'support', minutes:18, desc:'护送补给穿过交战区。坦克和护盾型随从更容易拿到额外奖励。', reward:{ essence:10, gold:220, honor:18 } },
  { key:'recon', name:'荒野侦察', icon:'🏹', role:'dps', trait:'control', minutes:16, desc:'侦察地图、标记稀有怪和伏击点。输出、控制和高星随从会提高完成度。', reward:{ gold:180, essence:15 } },
  { key:'triage', name:'战地救护', icon:'💚', role:'heal', trait:'heal', minutes:20, desc:'救治受伤冒险者并回收可用物资。辅助和治疗随从更擅长这类任务。', reward:{ essence:17, honor:12 } },
  { key:'artifact', name:'遗物回收', icon:'💎', role:'dps', trait:'summon', minutes:28, desc:'深入遗迹回收可用魔法残片。召唤型随从能分摊风险并提高获得钻石的概率。', reward:{ gold:260, essence:28, gemBonusChance:0.18 } },
  { key:'command', name:'指挥桌战役', icon:'📜', role:'tank', trait:'control', minutes:36, desc:'模拟职业大厅指挥桌的长线任务。高品质随从会显著提高奖励倍率。', reward:{ gold:420, honor:28, essence:30, gemBonusChance:0.28 } },
];
function ensureCompanionMissionState(){
  if(!state.companionMissions || typeof state.companionMissions !== 'object') state.companionMissions = {active:[], totalCompleted:0, history:[]};
  if(!Array.isArray(state.companionMissions.active)) state.companionMissions.active = [];
  if(!Array.isArray(state.companionMissions.history)) state.companionMissions.history = [];
  state.companionMissions.active = state.companionMissions.active.filter(m => m && m.id && m.compKey && m.key);
  return state.companionMissions;
}
function companionMissionSlots(){
  const owned = (state.companions || []).length;
  if(owned < 2) return 1;
  return Math.min(4, 1 + Math.floor(owned / 8));
}
function companionMissionType(key){
  return COMPANION_MISSION_TYPES.find(m => m.key === key) || COMPANION_MISSION_TYPES[0];
}
function companionMissionTraitFlags(tpl){
  return typeof companionTraitFlags === 'function' ? companionTraitFlags(tpl) : {summon:false, heal:false, support:false, control:false};
}
function companionMissionCompEntry(compKey){
  const comp = (state.companions || []).find(c => c.key === compKey);
  const tpl = comp && COMPANIONS.find(t => t.key === comp.key);
  return comp && tpl ? {comp, tpl} : null;
}
function companionMissionBusyKeys(){
  const ms = ensureCompanionMissionState();
  return new Set(ms.active.map(m => m.compKey));
}
function companionMissionAvailableEntries(){
  const activeKey = getActiveCompanion()?.key;
  const busy = companionMissionBusyKeys();
  return (state.companions || []).map(comp => {
    const tpl = COMPANIONS.find(t => t.key === comp.key);
    return tpl ? {comp, tpl} : null;
  }).filter(Boolean).filter(e => e.comp.key !== activeKey && !busy.has(e.comp.key));
}
function companionMissionScore(tpl, comp, mission){
  const q = compQuality(tpl);
  const qScore = ({white:4, green:10, blue:18, purple:28, orange:40})[q.key] || 4;
  const stars = Math.max(1, comp?.stars || 1);
  const roleScore = tpl.role === mission.role ? 18 : 0;
  const traits = companionMissionTraitFlags(tpl);
  const traitScore = traits[mission.trait] ? 14 : 0;
  const skillScore = Math.min(16, ((tpl.skills || []).length + (tpl.signature ? 1 : 0)) * 3);
  return Math.max(15, Math.min(100, 28 + qScore + stars * 7 + roleScore + traitScore + skillScore));
}
function companionMissionReward(mission, tpl, comp, score, success){
  const q = compQuality(tpl);
  const lvl = Math.max(1, state.hero?.lvl || 1);
  const stars = Math.max(1, comp?.stars || 1);
  const qMult = ({white:0.85, green:1, blue:1.18, purple:1.42, orange:1.75})[q.key] || 1;
  const scoreMult = 0.75 + Math.min(100, score) / 160 + (success ? 0.22 : 0);
  const starMult = 1 + (stars - 1) * 0.08;
  const mult = qMult * scoreMult * starMult;
  const r = mission.reward || {};
  const out = {};
  if(r.gold) out.gold = Math.max(1, Math.floor((r.gold + lvl * 18) * mult));
  if(r.essence) out.essence = Math.max(1, Math.floor((r.essence + lvl * 0.14) * mult));
  if(r.honor) out.honor = Math.max(1, Math.floor((r.honor + lvl * 0.18) * mult));
  const roll = companionMissionRoll(`${mission.key}:${comp.key}:${stars}:${state.companionMissions?.totalCompleted || 0}`);
  if(r.gemBonusChance && roll < r.gemBonusChance + (success ? 0.08 : 0) + (q.key === 'orange' ? 0.05 : 0)) out.gem = COMPANION_DRAW_GEM;
  return out;
}
function companionMissionRoll(seedText){
  let h = 2166136261;
  const s = String(seedText || '');
  for(let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
function companionMissionRewardText(reward, qualityName){
  const bits = [];
  if(reward.gold) bits.push(`金币 ${reward.gold}`);
  if(reward.essence) bits.push(`精华 ${reward.essence}`);
  if(reward.honor) bits.push(`荣誉 ${reward.honor}`);
  if(reward.gem) bits.push(`钻石 ${reward.gem}`);
  return bits.join(' · ') || '少量资源';
}
function startCompanionMission(compKey, missionKey){
  const ms = ensureCompanionMissionState();
  if(ms.active.length >= companionMissionSlots()) return log('🐾 派遣栏位已满','bad');
  const entry = companionMissionCompEntry(compKey);
  if(!entry) return log('🐾 找不到这个随从','bad');
  if(getActiveCompanion()?.key === compKey) return log('🐾 出战随从不能派遣','bad');
  if(companionMissionBusyKeys().has(compKey)) return log('🐾 该随从已经在执行任务','bad');
  const mission = companionMissionType(missionKey);
  const now = Date.now();
  const score = companionMissionScore(entry.tpl, entry.comp, mission);
  const id = `${mission.key}:${compKey}:${now}`;
  ms.active.push({ id, key:mission.key, compKey, startAt:now, endAt:now + mission.minutes * 60000, score });
  markDirty('companion');
  if(typeof saveState === 'function') saveState();
  log(`🐾 ${entry.tpl.name} 开始执行「${mission.name}」(${mission.minutes}分钟)`,'good');
}
function claimCompanionMission(id){
  const ms = ensureCompanionMissionState();
  const idx = ms.active.findIndex(m => m.id === id);
  if(idx < 0) return log('🐾 找不到派遣任务','bad');
  const run = ms.active[idx];
  const now = Date.now();
  if((run.endAt || 0) > now) return log('🐾 派遣任务还没有完成','bad');
  const entry = companionMissionCompEntry(run.compKey);
  const mission = companionMissionType(run.key);
  if(!entry){ ms.active.splice(idx, 1); markDirty('companion'); return log('🐾 派遣随从已失效,任务已清理','bad'); }
  const score = Math.max(1, run.score || companionMissionScore(entry.tpl, entry.comp, mission));
  const success = companionMissionRoll(run.id) <= Math.min(0.98, score / 100);
  const reward = companionMissionReward(mission, entry.tpl, entry.comp, score, success);
  const q = compQuality(entry.tpl);
  state.gold = (state.gold || 0) + (reward.gold || 0);
  state.essence = (state.essence || 0) + (reward.essence || 0);
  state.honor = (state.honor || 0) + (reward.honor || 0);
  state.gem = (state.gem || 0) + (reward.gem || 0);
  ms.active.splice(idx, 1);
  ms.totalCompleted = (ms.totalCompleted || 0) + 1;
  ms.history.unshift({
    t:now,
    name:mission.name,
    key:mission.key,
    comp:entry.tpl.name,
    compKey:entry.comp.key,
    quality:q.name,
    qualityKey:q.key,
    stars:entry.comp.stars || 1,
    score:Math.round(score),
    durationMin:Math.max(1, Math.round(((run.endAt || now) - (run.startAt || now)) / 60000)),
    success,
    reward
  });
  ms.history = ms.history.slice(0, 8);
  log(`🐾 ${entry.tpl.name} 完成「${mission.name}」${success?'大成功':'完成'}: ${companionMissionRewardText(reward, q.name)}`,'good');
  recomputeStats();
  markDirty('companion','hero','shop');
  if(typeof saveState === 'function') saveState();
}
function claimAllCompanionMissions(){
  const ms = ensureCompanionMissionState();
  const now = Date.now();
  const readyIds = (ms.active || []).filter(run => (run.endAt || 0) <= now).map(run => run.id);
  if(!readyIds.length) return log('🐾 暂无可领取的派遣战报','bad');
  for(const id of readyIds) claimCompanionMission(id);
  log(`🐾 已领取 ${readyIds.length} 份派遣战报`,'good');
}
let _nextCompanionMissionDirtyAt = 0;
function tickCompanionMissions(now){
  const ms = ensureCompanionMissionState();
  if(!ms.active.length) return;
  const nextEnd = Math.min(...ms.active.map(m => m.endAt || Infinity));
  if(nextEnd <= now && now >= _nextCompanionMissionDirtyAt){
    _nextCompanionMissionDirtyAt = now + 30000;
    markDirty('companion');
  }
}
function initCompanionHp(){
  const st=computeCompanionStats();
  if(!st){state._compHp=null;state._compDownUntil=0;return;}   // 无随从时清空状态
  if(state._compDownUntil===undefined||state._compDownUntil===null)state._compDownUntil=0;
  if((state._compHp===undefined||state._compHp===null||state._compHp<=0)&&!compDowned())state._compHp=st.hpMax;   // 首次/复活:满血
  else if(!compDowned())state._compHp=Math.min(state._compHp,st.hpMax);                       // 跨波保留(只把超出新上限的钳回)
}
/* 随从是否处于阵亡(倒下计时中) */
function compDowned(){return (state._compDownUntil||0)>Date.now();}
