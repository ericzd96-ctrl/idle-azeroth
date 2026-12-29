/* combat/items.js — 装备生成、掉落、背包与一键穿戴 */

/* ---------- 物品 ---------- */
let itemIdSeq=1;
/* 启动时根据现有装备/背包/dungeonState.loot 校正 id 计数器,避免新生成 id 与旧物品冲突 */
function syncItemIdSeq(){
  let maxId = 0;
  const scan = arr => { if(!arr)return; for(const it of arr) if(it && typeof it.id==='number' && it.id>maxId) maxId=it.id; };
  scan(state.inventory);
  if (state.equipped) for (const k of Object.keys(state.equipped)) scan([state.equipped[k]]);
  if (state.dungeonState && state.dungeonState.loot) scan(state.dungeonState.loot);
  itemIdSeq = maxId + 1;
}
function resolveItemTemplateStats(item){
  if(!item) return {};
  if(item._baseExtraStats) return JSON.parse(JSON.stringify(item._baseExtraStats));
  const matchEntry = entry => {
    if(!entry) return false;
    return entry.name===item.name && (entry.slot||item.slot)===item.slot && (!item.rarity || entry.rarity===item.rarity);
  };
  const scanEntries = arr => {
    if(!Array.isArray(arr)) return null;
    for(const entry of arr){
      if(matchEntry(entry)) return JSON.parse(JSON.stringify(entry.stats||{}));
    }
    return null;
  };
  const poolMatch = scanEntries(ITEM_POOLS?.[item.slot]?.[item.rarity]);
  if(poolMatch) return poolMatch;
  if(typeof DUNGEON_LOOT==='object'){
    for(const loot of Object.values(DUNGEON_LOOT)){
      if(!loot) continue;
      const trashMatch = scanEntries(loot.trash);
      if(trashMatch) return trashMatch;
      const bossMatch = scanEntries(loot.boss);
      if(bossMatch) return bossMatch;
      if(loot.bosses){
        for(const list of Object.values(loot.bosses)){
          const entryMatch = scanEntries(list);
          if(entryMatch) return entryMatch;
        }
      }
    }
  }
  return {};
}
function genName(slotKey,rarity){
  const pool=ITEM_POOLS[slotKey]?.[rarity.key];if(pool&&pool.length>0)return pool[rng(0,pool.length-1)].name;
  const wowAdj={common:['粗糙的','破旧的','简陋的','磨损的'],uncommon:['坚实的','锋利的','迅捷的','闪光的'],rare:['秘银','黑曜石','寒冰','烈焰'],epic:['苍穹','深渊','龙鳞','奥金','暮光'],legend:['萨弗隆','霜之哀伤','灰烬使者','安杜尼苏斯','埃辛诺斯']};
  return choice(wowAdj[rarity.key])+SLOT_INFO[slotKey].label;
}
function getPoolStatBonus(slotKey,rarityKey){const pool=ITEM_POOLS[slotKey]?.[rarityKey];if(pool&&pool.length>0)return pool[rng(0,pool.length-1)].stats||{};return{};}
/* 装备来源功率梯队:普通副本(0) < 英雄副本(1) < 团本(2) < 史诗团本(3)。
   决定 finishItem 的属性倍率,使同级(80)装备按来源难度拉开强度。 */
function gearTierForDungeon(dungeonKey){
  if(!dungeonKey) return 0;
  if(typeof isEpicRaidKey==='function' && isEpicRaidKey(dungeonKey)) return 3;
  const dg=(typeof DUNGEONS!=='undefined')?DUNGEONS.find(d=>d.key===dungeonKey):null;
  if(!dg) return 0;
  if(dg.epicRaid) return 3;
  if(dg.type==='raid') return 2;
  if(dg.epic5) return 4;   // 史诗5人本:介于英雄(1)与团本(2)之间(倍率 ×1.16)
  if(dg.heroic) return 1;
  return 0;
}

const DUNGEON_GEAR_TRAITS = [
  {key:'emberbrand', name:'熔火印记', icon:'🔥', tags:['fire','dragon','forge'], slots:['weapon','ring','trinket'], mod:{atkPct:2.0,crit:0.6}, desc:'首领余烬仍在装备里跳动。'},
  {key:'riftneedle', name:'裂隙针脚', icon:'🪡', tags:['void','shadow','precision'], slots:['weapon','gloves','ring'], mod:{crit:0.8,critdPct:4}, desc:'命中弱点时会放大爆发窗口。'},
  {key:'stormpulse', name:'风暴脉冲', icon:'🌩️', tags:['storm','speed','air'], slots:['weapon','boots','trinket'], mod:{spdPct:1.8,haste:0.8}, desc:'装备里封存着副本风暴的回响。'},
  {key:'bulwarkmark', name:'壁垒刻印', icon:'🛡️', tags:['fortress','holy','tank'], slots:['helmet','shoulder','armor','belt','pants','boots'], mod:{hpPct:2.4,defPct:1.6}, desc:'来自守关者护甲的硬化纹路。'},
  {key:'ironroot', name:'铁根铭文', icon:'🌿', tags:['nature','tank','beast'], slots:['armor','belt','pants','boots'], mod:{defPct:2.2,dodge:0.5}, desc:'站稳后更难被连续压低血线。'},
  {key:'bloodseal', name:'鲜血封印', icon:'🩸', tags:['blood','undead','naga'], slots:['weapon','ring','trinket'], mod:{leech:0.9,vers:0.7}, desc:'把危险的副本魔力转成续航。'},
  {key:'arcanefocus', name:'奥术聚焦', icon:'🔷', tags:['arcane','titan','mech','time'], slots:['helmet','ring','trinket'], mod:{mastery:1.0,cdReduction:0.8}, desc:'让技能循环变得更紧。'},
  {key:'ritualflame', name:'仪式火痕', icon:'🕯️', tags:['fire','shadow','ritual','dot'], minTier:1, slots:['weapon','gloves','trinket'], mod:{dotBonus:2.6,mastery:0.8}, desc:'适合持续伤害与精通构筑。'},
  {key:'executionmark', name:'处决标记', icon:'⚔️', tags:['martial','orc','pirate','execute'], minTier:1, slots:['weapon','ring','trinket'], mod:{executeBonus:2.4,extraAtk:0.8}, desc:'低血量目标会暴露更多破绽。'},
  {key:'lifeward', name:'生命护符', icon:'💚', tags:['nature','holy','heal','water'], slots:['helmet','armor','trinket'], mod:{healBonus:2.2,hpPct:1.2}, desc:'治疗与自保效果更稳定。'},
  {key:'spellweave', name:'法纹织线', icon:'✨', tags:['arcane','holy','caster','time'], slots:['shoulder','gloves','ring'], mod:{costReduction:0.8,haste:0.7}, desc:'技能消耗更轻,衔接更快。'},
  {key:'echoedge', name:'回声锋棱', icon:'〽️', tags:['martial','shadow','burst','speed'], minTier:1, slots:['weapon','gloves'], mod:{extraAtk:1.6,critdPct:3}, desc:'爆发期会把装备力量推得更尖。'},
  {key:'wardmirror', name:'镜盾碎片', icon:'🪞', tags:['arcane','shadow','tank','void'], slots:['helmet','armor','trinket'], mod:{reflectDmg:1.8,defPct:1.2}, desc:'挨打时反震一部分压力。'},
  {key:'giantbone', name:'巨骨铆钉', icon:'🦴', tags:['undead','beast','tank','giant'], slots:['shoulder','armor','belt','pants'], mod:{staPct:1.8,hpPct:1.4}, desc:'耐力型装备会更厚实。'},
  {key:'quickstep', name:'疾步扣环', icon:'👟', tags:['pirate','beast','speed','martial'], slots:['boots','belt','ring'], mod:{spdPct:1.4,dodge:0.7}, desc:'移动感更轻,闪避窗口更宽。'},
  {key:'nightglass', name:'夜玻璃棱镜', icon:'🔮', tags:['shadow','arcane','void','precision'], slots:['helmet','ring','trinket'], mod:{crit:0.5,mastery:1.1}, desc:'把副本里的暗光折成精准判断。'},
  {key:'kingward', name:'王庭护令', icon:'👑', tags:['noble','holy','fortress','raid'], minTier:2, slots:['helmet','shoulder','armor','trinket'], mod:{vers:1.4,defPct:1.8}, desc:'团本守卫留下的高阶护令。'},
  {key:'dragonspark', name:'龙息火星', icon:'🔥', tags:['dragon','fire','raid'], minTier:2, slots:['weapon','ring','trinket'], mod:{atkPct:2.8,critdPct:5}, desc:'团本装备才更容易承载的危险火星。'},
  {key:'voidstamp', name:'虚空烙印', icon:'🌌', tags:['void','oldgod','shadow','raid'], minTier:2, slots:['weapon','helmet','trinket'], mod:{mastery:1.5,dotBonus:3.2}, desc:'偏向精通与持续压制的深层烙印。'},
  {key:'titanclasp', name:'泰坦扣件', icon:'🔩', tags:['titan','mech','forge','raid'], minTier:2, slots:['belt','pants','boots','armor'], mod:{strPct:1.2,staPct:1.4}, desc:'力量与耐力都被抬高。'},
  {key:'moonchannel', name:'月井导流', icon:'🌙', tags:['nature','arcane','heal','elf'], minTier:1, slots:['helmet','ring','trinket'], mod:{intPct:1.3,spiPct:1.3}, desc:'适合法系和治疗向成长。'},
  {key:'wildhunt', name:'荒猎纹章', icon:'🏹', tags:['beast','nature','agility','pirate'], minTier:1, slots:['weapon','boots','ring'], mod:{agiPct:1.3,crit:0.6}, desc:'敏捷职业会更喜欢的副本纹章。'},
  {key:'voodoohex', name:'巫毒咒符', icon:'🪬', tags:['troll','blood','shadow','execute'], minTier:1, slots:['weapon','ring','trinket'], mod:{executeBonus:2.2,dotBonus:2.0,vers:0.8}, desc:'巨魔与洛阿副本更容易掉落,强化斩杀和持续压制。'},
  {key:'websilk', name:'蛛丝缚扣', icon:'🕸️', tags:['spider','poison','beast','speed'], minTier:1, slots:['gloves','boots','belt','ring'], mod:{spdPct:1.2,dodge:0.7,dotBonus:1.8}, desc:'蛛魔和虫巢路线的黏性战利品,兼顾机动与毒性伤害。'},
  {key:'phasebroker', name:'相位账印', icon:'🧿', tags:['ethereal','arcane','void','precision'], minTier:1, slots:['helmet','ring','trinket'], mod:{mastery:1.2,costReduction:0.9,crit:0.5}, desc:'虚灵、掮灵和卡雷什副本的结算印记,压缩资源压力。'},
  {key:'delversignal', name:'地下堡信标', icon:'🔦', tags:['delve','mythic','speed','fortress'], minTier:1, slots:['weapon','boots','trinket'], mod:{haste:1.0,hpPct:1.6,extraAtk:0.8}, desc:'短波次地下堡的紧急信标,适合快节奏推进。'},
  {key:'plagueglass', name:'疫池玻片', icon:'☣️', tags:['plague','poison','undead','nature'], minTier:1, slots:['weapon','gloves','trinket'], mod:{dotBonus:2.4,leech:0.7,mastery:0.8}, desc:'瘟疫、孢子和腐化实验副本的危险样本。'},
  {key:'thunderfeather', name:'驭雷羽饰', icon:'🦅', tags:['storm','speed','air','beast'], sourceKeys:['rookery','dawnbreaker','nokhud'], minTier:0, slots:['weapon','boots','ring','trinket'], mod:{haste:1.0,crit:0.7,spdPct:1.2}, desc:'驭雷栖巢、破晓号和风暴骑兵路线的带电羽饰,强化机动与爆发节奏。'},
  {key:'cinderbrewcap', name:'燧酿酒盖', icon:'🍺', tags:['fire','forge','speed'], sourceKeys:['cinderbrew','stormstout'], minTier:0, slots:['weapon','belt','trinket'], mod:{extraAtk:1.2,haste:0.8,vers:0.7}, desc:'烈酒与火花封在同一枚酒盖里,适合短时间打出连续压制。'},
  {key:'darkflamewick', name:'暗焰烛芯', icon:'🕯️', tags:['fire','shadow','ritual','dot'], sourceKeys:['darkflame','prioryflame'], minTier:0, slots:['weapon','gloves','trinket'], mod:{dotBonus:2.5,mastery:0.8,vers:0.7}, desc:'暗焰裂口与圣焰隐修院的烛芯残痕,让持续伤害和仪式压制更稳定。'},
  {key:'echoingsilk', name:'回响蛛丝', icon:'🕸️', tags:['spider','poison','speed','beast'], sourceKeys:['arakara','citythreads','nerubar'], minTier:0, slots:['gloves','boots','belt','ring'], mod:{spdPct:1.3,dodge:0.7,dotBonus:1.9}, desc:'蛛魔都市的回响丝线,把毒性持续伤害和移动节奏织在一起。'},
  {key:'vaultmatrix', name:'矶石矩阵钥', icon:'🔷', tags:['titan','mech','arcane','fortress'], sourceKeys:['stonevault','hallsinfusion','uldaman'], minTier:0, slots:['helmet','belt','ring','trinket'], mod:{mastery:1.1,defPct:1.5,cdReduction:0.7}, desc:'泰坦宝库里的矩阵钥,偏向精通循环和稳固防御。'},
  {key:'arathioathseal', name:'阿拉希誓徽', icon:'✝️', tags:['holy','fortress','fire','noble'], sourceKeys:['prioryflame','dawnbreaker'], minTier:0, slots:['helmet','armor','ring','trinket'], mod:{vers:1.0,healBonus:1.7,crit:0.5}, desc:'阿拉希圣焰誓约留下的徽记,兼顾治疗窗口、全能和反击。'},
  {key:'ecodomegenevial', name:'生态谱系瓶', icon:'🌱', tags:['ethereal','nature','heal','arcane'], sourceKeys:['ecodome_aldani','oasis_succession','ecodome_rhovan'], minTier:0, slots:['helmet','armor','ring','trinket'], mod:{healBonus:2.0,mastery:0.9,hpPct:1.3}, desc:'生态圆顶保存的生命谱系样本,让恢复、精通和生命上限更贴近卡雷什生态线。'},
  {key:'kareshphasecrystal', name:'卡雷什相位晶', icon:'💠', tags:['ethereal','arcane','void','precision'], sourceKeys:['manaforge_omega','shandorah_conclave','voidrazor_sanctum','shadowpoint_breach','primeus_repository'], minTier:0, slots:['weapon','helmet','ring','trinket'], mod:{mastery:1.2,costReduction:0.9,crit:0.6}, desc:'卡雷什相位网络析出的晶体,让法力熔炉与虚灵路线装备更偏向精准施法。'},
  {key:'sporefallculture', name:'孢落培养皿', icon:'🍄', tags:['plague','poison','nature','heal'], sourceKeys:['sporefall','fungal_folly'], minTier:0, slots:['weapon','gloves','trinket'], mod:{dotBonus:2.3,leech:0.7,healBonus:1.2}, desc:'孢落与真菌地下堡的活体培养皿,在持续伤害和续航之间交换收益。'},
  {key:'ulatekhexsigil', name:'乌拉泰克终咒符', icon:'🌌', tags:['troll','void','shadow','execute'], sourceKeys:['curse_ulatek'], minTier:2, slots:['weapon','ring','trinket'], mod:{executeBonus:2.7,dotBonus:2.4,vers:1.0}, desc:'盘绕岛终咒残留的咒符,强化斩杀、暗影持续压制与终局稳定性。'},
  {key:'defiaspowder', name:'迪菲亚黑火药', icon:'⚙️', tags:['pirate','martial','speed'], sourceKeys:['deadmines'], minTier:0, slots:['weapon','gloves','belt','trinket'], mod:{extraAtk:1.2,haste:0.6}, desc:'死亡矿井的火药工坊印记,让开场爆发和技能衔接更快。'},
  {key:'scarletverdict', name:'血色审判印', icon:'📕', tags:['holy','fortress','noble'], sourceKeys:['scarlet','stratholme'], minTier:0, slots:['weapon','helmet','armor','trinket'], mod:{vers:0.9,crit:0.5}, desc:'血色十字军和斯坦索姆圣焰的审判烙印,兼顾稳定伤害与抗压。'},
  {key:'uldamanrunecog', name:'奥达曼符文齿轮', icon:'🔩', tags:['titan','forge','mech'], sourceKeys:['uldaman','gnomeregan'], minTier:0, slots:['belt','ring','trinket'], mod:{mastery:1.1,cdReduction:0.6}, desc:'泰坦遗迹与机械回路中的小型齿轮,压缩循环并提高精通收益。'},
  {key:'sandfuryfang', name:'沙怒洛阿牙饰', icon:'🦷', tags:['troll','blood','nature','execute'], sourceKeys:['zulfarrak'], minTier:0, slots:['weapon','ring','trinket'], mod:{executeBonus:1.9,leech:0.6}, desc:'祖尔法拉克沙怒祭司留下的洛阿牙饰,更擅长收割残血目标。'},
  {key:'scholowax', name:'通灵骨粉封蜡', icon:'💀', tags:['undead','shadow','blood'], sourceKeys:['scholomance'], minTier:0, slots:['helmet','gloves','trinket'], mod:{dotBonus:2.0,mastery:0.7}, desc:'通灵学院讲堂里的骨粉封蜡,强化持续压制和暗影系精通。'},
  {key:'darkironrivet', name:'黑铁炉心铆钉', icon:'🌋', tags:['fire','forge','martial'], sourceKeys:['brd','lbrs','ubrs','mc'], minTier:0, slots:['weapon','armor','belt','trinket'], mod:{atkPct:1.7,defPct:1.1}, desc:'黑石深处的黑铁铆钉,把进攻和重甲防护熔在一起。'},
  {key:'diremaulvine', name:'厄运秘法藤环', icon:'🌿', tags:['nature','arcane','noble'], sourceKeys:['diremaul','maraudon'], minTier:0, slots:['helmet','ring','trinket'], mod:{intPct:1.1,spiPct:1.1}, desc:'厄运之槌和玛拉顿的奥术藤蔓,更偏向法系与恢复构筑。'},
  {key:'depthstidepearl', name:'深渊潮汐珠', icon:'🌊', tags:['water','naga','shadow'], sourceKeys:['bfd','sunktemple'], minTier:0, slots:['ring','trinket','armor'], mod:{hpPct:1.4,healBonus:1.4}, desc:'黑暗深渊与沉没神庙的潮湿珠核,提升续航和水域副本生存。'},
  {key:'auchindouncipher', name:'奥金尼密文', icon:'🔷', tags:['arcane','shadow','ethereal'], sourceKeys:['manatombs','sethekk'], minTier:0, slots:['helmet','ring','trinket'], mod:{mastery:1.0,costReduction:0.7}, desc:'奥金顿墓室与鸦人仪式留下的密文,让施法循环更紧凑。'},
  {key:'coilfangscale', name:'盘牙深鳞', icon:'🌊', tags:['naga','water','poison'], sourceKeys:['steamvault','ssc'], minTier:0, slots:['armor','ring','trinket'], mod:{healBonus:1.5,leech:0.6}, desc:'盘牙水库的潮湿鳞片,偏向续航和水域抗压。'},
  {key:'tempestphasecore', name:'风暴相位核', icon:'💠', tags:['arcane','ethereal','time'], sourceKeys:['arcatraz','tk','magister'], minTier:0, slots:['weapon','gloves','ring','trinket'], mod:{haste:0.7,mastery:0.9}, desc:'风暴要塞和魔导师平台的相位核心,强化急速与精准爆发。'},
  {key:'hellfirebrand', name:'地狱火军印', icon:'🗡️', tags:['martial','orc','fire'], sourceKeys:['shattered','hfc'], minTier:0, slots:['weapon','armor','belt','trinket'], mod:{atkPct:1.5,vers:0.7}, desc:'地狱火堡垒军团前线的烙印,适合稳定推进和武备压制。'},
  {key:'chronoscourge', name:'净化时序沙', icon:'⏳', tags:['time','undead','holy'], sourceKeys:['culling','hor'], minTier:0, slots:['ring','trinket','gloves'], mod:{cdReduction:0.8,vers:0.6}, desc:'净化斯坦索姆与映像大厅残留的时序沙,压缩技能空窗并稳住收尾。'},
  {key:'saronitechain', name:'萨隆邪铁链', icon:'⛓️', tags:['undead','forge','shadow'], sourceKeys:['forge','pit','icc'], minTier:0, slots:['weapon','armor','belt','trinket'], mod:{atkPct:1.4,leech:0.7}, desc:'冰冠堡垒外围的萨隆邪铁束链,把暗影压力转成反击和吸血。'},
  {key:'nexusleyline', name:'魔枢魔网棱镜', icon:'🔮', tags:['arcane','dragon','time'], sourceKeys:['nexus','oculus'], minTier:0, slots:['helmet','ring','trinket'], mod:{mastery:1.0,costReduction:0.6}, desc:'蓝龙军团魔网里切下的棱镜,适合法系和高频技能构筑。'},
  {key:'titanovercharge', name:'泰坦过载线圈', icon:'⚡', tags:['titan','mech','storm'], sourceKeys:['hol','ulduar'], minTier:0, slots:['weapon','gloves','belt','trinket'], mod:{extraAtk:1.2,haste:0.6}, desc:'奥杜尔与闪电大厅的过载线圈,让攻击节奏更像泰坦机械般精准。'},
  {key:'guardianoath', name:'守护誓印', icon:'🔰', tags:['holy','fortress','raid','tank'], minTier:3, slots:['armor','trinket'], mod:{hpPct:3.0,vers:1.6}, desc:'史诗团本装备上的重誓印。'},
  {key:'soulfurnace', name:'魂炉余温', icon:'♨️', tags:['fire','undead','shadow','forge'], minTier:3, slots:['weapon','trinket'], mod:{atkPct:3.2,leech:1.2}, desc:'高阶首领掉落才可能封住的炉温。'},
  {key:'chronolatch', name:'时序锁扣', icon:'⏱️', tags:['time','arcane','speed','raid'], minTier:3, slots:['ring','trinket','gloves'], mod:{cdReduction:1.4,haste:1.1}, desc:'压缩技能空窗,适合频繁施法。'},
  {key:'mythicbrand', name:'秘境强袭印', icon:'💠', tags:['mythic','speed','martial'], minTier:4, slots:['weapon','ring','trinket'], mod:{extraAtk:2.0,spdPct:1.6}, desc:'史诗五人本常见的快节奏强袭痕迹。'},
  {key:'mythicguard', name:'秘境坚守印', icon:'💠', tags:['mythic','tank','fortress'], minTier:4, slots:['helmet','armor','boots'], mod:{hpPct:2.6,dodge:0.8}, desc:'为高压五人本准备的生存印记。'},
];

const DUNGEON_TRAIT_TAG_RULES = [
  { re:/熔火|火焰|炎|烈焰|火源|焰|黑石|萨弗隆|拉格纳罗斯|地狱火|暗焰|燧酿|燃烧|邪能|熔炉|铸|炉/i, tags:['fire','forge'] },
  { re:/龙|龙眠|红玉|黑翼|奈萨里奥|死亡之翼|阿莱克丝塔萨|辛达苟萨|暮光/i, tags:['dragon','fire'] },
  { re:/风暴|雷|电|闪电|旋云|英灵|奥丁|破晓|驭雷/i, tags:['storm','speed'] },
  { re:/奥术|魔网|魔枢|魔环|法力|蓝龙|群星|星|夜井|苏拉玛|法师|时光|时序|净化斯坦索姆/i, tags:['arcane','time'] },
  { re:/泰坦|奥杜尔|奥迪尔|奥达曼|矶石|宝库|机械|麦卡贡|诺莫瑞根|列车|钢铁|齿轮|矩阵/i, tags:['titan','mech'] },
  { re:/蛛|蛛魔|虫|虫巢|尼鲁巴尔|千丝|阿拉-卡拉|孵|网|安苏雷克|阿努巴/i, tags:['spider','poison','beast'] },
  { re:/巨魔|祖尔|祖阿曼|阿曼尼|达卡莱|赞达拉|沙怒|邪枝|洛阿|乌拉泰克|古达克|阿塔达萨/i, tags:['troll','blood','nature'] },
  { re:/虚灵|掮灵|财团|塔扎维什|相位|圆顶|生态圆顶|卡雷什|普莱姆斯|档案|法力熔炉|影点|沙恩多拉|虚无剃刀/i, tags:['ethereal','arcane','void'] },
  { re:/地下堡|矿洞|圣所地下堡|档案突袭|瞰台|短波次|地匍|夜落/i, tags:['delve','fortress','speed'] },
  { re:/瘟疫|凋魂|腐|毒|疫|孢|真菌|孢落|腐沼|凋零/i, tags:['plague','poison','nature'] },
  { re:/虚空|古神|克苏恩|尤格|恩佐斯|尼奥罗萨|暗影|暮光|梦魇|萨维斯|黑心|裂隙|卡雷什|吞界/i, tags:['void','shadow'] },
  { re:/亡灵|天灾|巫妖|通灵|纳克萨玛斯|冰冠|瘟疫|凋魂|死灵|灵魂|噬魂|纳斯利亚|雷文德斯|鲜血/i, tags:['undead','shadow','blood'] },
  { re:/自然|翡翠|梦境|森林|林地|永茂|玛拉顿|塞纳里奥|生命|孢|真菌|绿洲|世界树|阿米德拉希尔/i, tags:['nature','heal'] },
  { re:/娜迦|潮|海|水|盘牙|毒蛇|永恒王宫|深渊|伯拉勒斯/i, tags:['naga','water'] },
  { re:/海盗|自由镇|码头|港|船|财团|塔扎维什|索财/i, tags:['pirate','speed'] },
  { re:/兽|狼|熊|野猪|猎|鸦|鸟|蛛|虫|蝎|蛇|古达克|阿拉-卡拉|千丝/i, tags:['beast','nature'] },
  { re:/圣光|圣焰|十字军|银色|隐修院|骑士|冠军|试炼|王庭|国王|王座|要塞|城堡|庄园/i, tags:['holy','fortress','noble'] },
  { re:/战争|围攻|奥格瑞玛|兽人|督军|破碎大厅|钢铁部落|黑暗神殿|武器|军团/i, tags:['martial','orc'] },
];
const DUNGEON_TRAIT_TAG_OVERRIDES = {
  ragefire:['fire','forge'],
  deadmines:['pirate','martial','speed'],
  wailing:['nature','beast'],
  bfd:['water','shadow','naga'],
  shadowfang:['undead','shadow','noble'],
  gnomeregan:['mech','titan'],
  razorfen:['beast','nature','poison'],
  razorfend:['undead','beast','poison'],
  scarlet:['holy','fortress','noble'],
  uldaman:['titan','forge'],
  maraudon:['nature','beast'],
  zulfarrak:['troll','blood','nature'],
  sunktemple:['dragon','nature','shadow'],
  scholomance:['undead','shadow'],
  brd:['fire','forge','martial'],
  stratholme:['undead','holy','fire'],
  diremaul:['nature','arcane','noble'],
  lbrs:['dragon','fire','orc'],
  ubrs:['dragon','fire','orc'],
  rookery:['storm','speed','air','beast'],
  cinderbrew:['fire','forge','speed'],
  darkflame:['fire','shadow','ritual','dot'],
  dawnbreaker:['storm','speed','holy','fortress'],
  arakara:['spider','poison','beast','speed'],
  citythreads:['spider','poison','beast','speed'],
  stonevault:['titan','mech','arcane','fortress'],
  prioryflame:['holy','fire','fortress','noble'],
  ecodome_aldani:['ethereal','nature','heal','arcane'],
  oasis_succession:['ethereal','nature','heal','arcane'],
  ecodome_rhovan:['ethereal','nature','heal','arcane'],
  manaforge_omega:['ethereal','arcane','void','precision'],
  shandorah_conclave:['ethereal','arcane','void','precision'],
  voidrazor_sanctum:['ethereal','arcane','void','precision'],
  sporefall:['plague','poison','nature','heal'],
  curse_ulatek:['troll','void','shadow','execute'],
};

function dungeonGearRarityRank(rarityKey){
  if(typeof lootRarityRank==='function') return lootRarityRank(rarityKey);
  return {common:0,uncommon:1,rare:2,epic:3,legend:4}[rarityKey]||0;
}

function dungeonTraitTierName(gearTier){
  if(gearTier===3) return '史诗团本印记';
  if(gearTier===2) return '团本印记';
  if(gearTier===4) return '史诗秘境印记';
  if(gearTier===1) return '英雄副本印记';
  return '副本印记';
}

function dungeonGearTraitTierRank(gearTier){
  return {0:0,1:1,4:2,2:3,3:4}[gearTier]||0;
}

function dungeonTraitBasePool(gearTier, rRank, slotKey){
  const tierRank=dungeonGearTraitTierRank(gearTier);
  return DUNGEON_GEAR_TRAITS.filter(t=>{
    if(t.minTier!==undefined){
      if(t.minTier===4){ if(gearTier!==4) return false; }
      else if(tierRank<dungeonGearTraitTierRank(t.minTier)) return false;
    }
    if(t.maxTier!==undefined&&gearTier>t.maxTier) return false;
    if(slotKey&&t.slots&&t.slots.length&&!t.slots.includes(slotKey)) return false;
    if(t.minRarity&&rRank<dungeonGearRarityRank(t.minRarity)) return false;
    return true;
  });
}

function dungeonTraitSourceMatch(trait, dungeonKey){
  if(!trait||!trait.sourceKeys||!trait.sourceKeys.length||!dungeonKey) return false;
  const baseKey=(typeof baseDungeonKey==='function')?baseDungeonKey(dungeonKey):String(dungeonKey||'');
  return trait.sourceKeys.includes(dungeonKey)||trait.sourceKeys.includes(baseKey);
}

function dungeonTraitPoolForSource(pool, dungeonKey){
  return (pool||[]).filter(t=>!t.sourceKeys||!t.sourceKeys.length||dungeonTraitSourceMatch(t,dungeonKey));
}

function dungeonTraitTagsForDungeon(dungeonKey){
  const baseKey=(typeof baseDungeonKey==='function')?baseDungeonKey(dungeonKey):String(dungeonKey||'');
  const dg=(typeof DUNGEONS!=='undefined')?(DUNGEONS.find(d=>d.key===dungeonKey)||DUNGEONS.find(d=>d.key===baseKey)):null;
  if(!dg) return [];
  const bossText=(dg.bosses||[]).map(b=>`${b.name||''} ${b.emoji||''}`).join(' ');
  const text=[dg.key,dg.name,dg.desc,dg.raidExpansion,dg.raidTier,bossText].filter(Boolean).join(' ');
  const tags=[];
  const overrides=DUNGEON_TRAIT_TAG_OVERRIDES[baseKey]||DUNGEON_TRAIT_TAG_OVERRIDES[dg.key]||[];
  for(const tag of overrides) if(!tags.includes(tag)) tags.push(tag);
  for(const rule of DUNGEON_TRAIT_TAG_RULES){
    if(rule.re.test(text)) for(const tag of rule.tags) if(!tags.includes(tag)) tags.push(tag);
  }
  if(dg.epicRaid && !tags.includes('raid')) tags.push('raid');
  if(dg.epic5 && !tags.includes('mythic')) tags.push('mythic');
  return tags;
}

function dungeonTraitAffinityPool(dungeonKey, gearTier, rRank, slotKey){
  const pool=dungeonTraitPoolForSource(dungeonTraitBasePool(gearTier,rRank,slotKey),dungeonKey);
  if(!pool.length) return [];
  const tags=dungeonTraitTagsForDungeon(dungeonKey);
  const exact=pool.filter(t=>dungeonTraitSourceMatch(t,dungeonKey));
  if(!tags.length) return pool;
  const modeTags=tags.filter(tag=>tag==='raid'||tag==='mythic');
  const coreTags=tags.filter(tag=>!modeTags.includes(tag));
  const core=coreTags.length?pool.filter(t=>!exact.includes(t)&&(t.tags||[]).some(tag=>coreTags.includes(tag))):[];
  const mode=modeTags.length?pool.filter(t=>!exact.includes(t)&&!core.includes(t)&&(t.tags||[]).some(tag=>modeTags.includes(tag))):[];
  const tagged=exact.concat(core,mode);
  return tagged.length ? tagged : pool;
}

function dungeonTraitPreviewForDungeon(dungeonKey, limit){
  const dg=(typeof DUNGEONS!=='undefined')?DUNGEONS.find(d=>d.key===dungeonKey):null;
  const gearTier=(typeof gearTierForDungeon==='function')?gearTierForDungeon(dungeonKey):(dg?.epicRaid?3:(dg?.type==='raid'?2:0));
  const tags=dungeonTraitTagsForDungeon(dungeonKey);
  const rRank=dungeonGearRarityRank('epic');
  const pool=dungeonTraitAffinityPool(dungeonKey,gearTier,rRank,null);
  const score = (t) => (dungeonTraitSourceMatch(t,dungeonKey)?40:0) + (t.tags||[]).reduce((sum,tag)=>sum+(tags.includes(tag)?(tag==='raid'||tag==='mythic'?1:3):0),0);
  const preferred=(tags.length?pool.filter(t=>(t.tags||[]).some(tag=>tags.includes(tag))):pool).sort((a,b)=>score(b)-score(a));
  return {
    tags,
    gearTier,
    tierName:dungeonTraitTierName(gearTier),
    chance:{
      rare:dungeonTraitChance('rare',gearTier,false),
      epic:dungeonTraitChance('epic',gearTier,false),
      legend:dungeonTraitChance('legend',gearTier,false),
    },
    traits:(preferred.length?preferred:pool).slice(0,limit||5).map(t=>({ key:t.key,name:t.name,icon:t.icon,desc:t.desc,tags:t.tags||[] })),
  };
}

function dungeonTraitChance(rarityKey, gearTier, hasSetKey){
  const chanceBase={rare:0.28,epic:0.58,legend:0.92}[rarityKey]||0.25;
  const chanceTier={0:0.04,1:0.12,2:0.20,3:0.30,4:0.17}[gearTier]||0;
  return Math.min(0.98,chanceBase+chanceTier+(hasSetKey?0.06:0));
}

function scaleDungeonTraitMod(baseMod, rarityKey, gearTier){
  const rarityScale={rare:1.0,epic:1.35,legend:1.85}[rarityKey]||1.0;
  const tierScale={0:1.0,1:1.12,2:1.28,3:1.45,4:1.20}[gearTier]||1.0;
  const decimalKeys=new Set(['crit','critd','leech','vers','mastery','haste','dodge','atkPct','hpPct','defPct','spdPct','critdPct','cdReduction','costReduction','extraAtk','healBonus','dotBonus','executeBonus','reflectDmg','strPct','agiPct','intPct','spiPct','staPct']);
  const out={};
  for(const [k,v] of Object.entries(baseMod||{})){
    const raw=(Number(v)||0)*rarityScale*tierScale;
    out[k]=decimalKeys.has(k)?+raw.toFixed(1):Math.max(1,Math.round(raw));
  }
  return out;
}

function applyDungeonGearTrait(item,dungeonKey,rarity,opts){
  if(!item||opts?.noRandom) return item;
  const gearTier=(typeof item.gearTier==='number')?item.gearTier:(item.epicRaid?3:0);
  const sourceKey=dungeonKey||item.sourceDungeonKey||item.dungeonKey||null;
  if(item.dungeonTrait&&item.dungeonTrait.mod) return item;
  if(!sourceKey&&gearTier<=0) return item;
  const rarityKey=rarity?.key||item.rarity||'common';
  const rRank=dungeonGearRarityRank(rarityKey);
  if(rRank<2) return item;
  const chance=dungeonTraitChance(rarityKey,gearTier,!!item.setKey);
  if(Math.random()>chance) return item;
  const pool=dungeonTraitPoolForSource(dungeonTraitBasePool(gearTier,rRank,item.slot),sourceKey);
  const affinity=dungeonTraitAffinityPool(sourceKey,gearTier,rRank,item.slot);
  const signature=affinity.filter(t=>dungeonTraitSourceMatch(t,sourceKey));
  const picked=signature.length&&Math.random()<0.62
    ? choice(signature)
    : (affinity.length&&Math.random()<0.88?choice(affinity):(pool.length?choice(pool):choice(DUNGEON_GEAR_TRAITS)));
  const sourceDg=(typeof DUNGEONS!=='undefined')?DUNGEONS.find(d=>d.key===sourceKey):null;
  const sourceTags=dungeonTraitTagsForDungeon(sourceKey);
  const matchedTags=(picked.tags||[]).filter(tag=>sourceTags.includes(tag));
  item.sourceDungeonKey=sourceKey;
  item.dungeonTrait={
    key:picked.key,
    name:picked.name,
    icon:picked.icon,
    type:dungeonTraitTierName(gearTier),
    desc:picked.desc,
    sourceDungeonKey:sourceKey,
    sourceDungeonName:sourceDg?.name||sourceKey,
    sourceTags,
    matchedTags,
    chance:+(chance*100).toFixed(0),
    mod:scaleDungeonTraitMod(picked.mod,rarityKey,gearTier),
  };
  return item;
}

function rollItem(maxRarity,fromLvl,dungeonKey,bossName,opts){
  const slotKey=choice(SLOT_ORDER);const slot=SLOT_INFO[slotKey];
  const _minRank=(opts&&opts.minRarity&&typeof lootRarityRank==='function')?lootRarityRank(opts.minRarity):-1;   // 最低品质门槛(英雄本+ = 史诗)
  let rarity=pickRarity(maxRarity);
  if(_minRank>=0&&lootRarityRank(rarity.key)<_minRank)rarity=RARITY.find(r=>r.key===opts.minRarity)||rarity;
  const ds=state.dungeonState||state.mythicState;
  const power=(fromLvl||state.hero.lvl)+(ds?2:0);
  if(dungeonKey){
    let lootPool=[];
    if(typeof getDungeonBossLoot==='function'){
      if(bossName) lootPool=getDungeonBossLoot(dungeonKey,bossName,state.cls,{ rarityKey:maxRarity, exactRarity:!!opts?.exactRarity })||[];
      else if(ds&&state.currentMonsters[0]&&state.currentMonsters[0].isBoss&&state.currentMonsters[0].bossName) lootPool=getDungeonBossLoot(dungeonKey,state.currentMonsters[0].bossName,state.cls,{ rarityKey:maxRarity, exactRarity:!!opts?.exactRarity })||[];
      else if(typeof getDungeonTrashLoot==='function') lootPool=getDungeonTrashLoot(dungeonKey,state.cls,{ rarityKey:maxRarity, exactRarity:!!opts?.exactRarity })||[];
    } else {
      const loot=DUNGEON_LOOT[dungeonKey];
      if(loot){
        if(bossName&&loot.bosses)lootPool=loot.bosses[bossName]||loot.trash||[];
        else if(ds&&state.currentMonsters[0]&&state.currentMonsters[0].isBoss&&state.currentMonsters[0].bossName&&loot.bosses)lootPool=loot.bosses[state.currentMonsters[0].bossName]||loot.trash||[];
        else if(ds&&state.currentMonsters[0]&&state.currentMonsters[0].isBoss)lootPool=loot.boss||[];
        else lootPool=loot.trash||[];
      }
    }
    if(lootPool.length>0){
    // 池内按"品质稀有度"加权挑一件(越稀有越少出),实现"必掉、但爆哪件看各装备爆率"
    let __tw=0;for(const p of lootPool)__tw+=(p.dropWeight||RARITY.find(r=>r.key===p.rarity)?.weight||1);
    let __r=Math.random()*__tw;let pick=lootPool[lootPool.length-1];
    for(const p of lootPool){__r-=(p.dropWeight||RARITY.find(r=>r.key===p.rarity)?.weight||1);if(__r<=0){pick=p;break;}}
    let pickRarity=RARITY.find(r=>r.key===pick.rarity)||rarity;
    if(_minRank>=0&&lootRarityRank(pick.rarity)<_minRank)pickRarity=RARITY.find(r=>r.key===opts.minRarity)||pickRarity;   // 英雄本及以上:低于史诗的池内物品提升为史诗(保留主题名)
    let poolRaidIlvl=pick.raidIlvl;
    if(typeof poolRaidIlvl==='number'&&pickRarity.key!==pick.rarity&&typeof raidDropIlvl==='function'){
      poolRaidIlvl=raidDropIlvl(pick.raidBaseKey||((typeof baseDungeonKey==='function')?baseDungeonKey(dungeonKey):dungeonKey),pickRarity.key,!!pick.raidEpicMode,pick.raidBossIndex||0,pick.raidBossCount||1);
    }
    const itemPower=(typeof poolRaidIlvl==='number'&&typeof raidDropPowerFromIlvl==='function')?raidDropPowerFromIlvl(poolRaidIlvl):((typeof pick.rollPower==='number'&&pick.rollPower>0)?pick.rollPower:power);
    const poolItem={id:itemIdSeq++,slot:pick.slot||slotKey,name:pick.name,rarity:pickRarity.key,rarityName:pickRarity.name,cls:pickRarity.cls,bcls:pickRarity.bcls,stats:{},sell:0,epicRaid:!!pick.epicRaid,setKey:pick.setKey,setName:pick.setName,setEffects:pick.setEffects?JSON.parse(JSON.stringify(pick.setEffects)):undefined,setPieces:pick.setPieces,gearTier:gearTierForDungeon(dungeonKey),sourceDungeonKey:dungeonKey,sourceBossName:bossName,raidExpansion:pick.raidExpansion,raidOrder:pick.raidOrder,raidTier:pick.raidTier,raidBaseKey:pick.raidBaseKey,raidBossIndex:pick.raidBossIndex,raidBossCount:pick.raidBossCount,raidEpicMode:pick.raidEpicMode,raidIlvl:poolRaidIlvl,reqLvlOverride:pick.reqLvlOverride};
    return finishItem(poolItem,pick.slot||slotKey,pickRarity,itemPower,pick.stats||{},opts);
  }}
  const item={id:itemIdSeq++,slot:slotKey,name:genName(slotKey,rarity),rarity:rarity.key,rarityName:rarity.name,cls:rarity.cls,bcls:rarity.bcls,stats:{},sell:0,gearTier:dungeonKey?gearTierForDungeon(dungeonKey):0,sourceDungeonKey:dungeonKey||undefined};
  const poolStats=getPoolStatBonus(slotKey,rarity.key);return finishItem(item,slotKey,rarity,power,poolStats,opts);
}
/* 生成一件“指定品质”的随机槽位装备(绕过 pickRarity 的权重),用于必爆掉落 */
function rollItemOfRarity(rarityKey,fromLvl){
  const slotKey=choice(SLOT_ORDER);const rarity=RARITY.find(r=>r.key===rarityKey)||RARITY[0];
  const power=(fromLvl||state.hero.lvl);
  const item={id:itemIdSeq++,slot:slotKey,name:genName(slotKey,rarity),rarity:rarity.key,rarityName:rarity.name,cls:rarity.cls,bcls:rarity.bcls,stats:{},sell:0};
  const poolStats=getPoolStatBonus(slotKey,rarity.key);return finishItem(item,slotKey,rarity,power,poolStats);
}
/* 魔兽式"装备等级(物品等级 / item level / 装等)":代表装备强度的总览数值,与"佩戴需求等级 reqLvl"是两回事。
   由掉落功率(_rollPower≈掉落时角色等级)+ 品质 + 装备来源梯队(普通/英雄/团本/史诗团/史诗5人)三者派生,
   与 finishItem 实际属性缩放(power×rarity.mult×_tierMult)同序——品质越高、副本梯队越高,装等越高。 */
function computeItemLevel(item){
  if(!item) return 0;
  if(typeof item.raidIlvl==='number'&&item.raidIlvl>0) return Math.max(1,Math.round(item.raidIlvl));
  let power=(typeof item._rollPower==='number'&&item._rollPower>0)?item._rollPower:0;
  if(!power) power=item.reqLvl?Math.round(item.reqLvl/0.9):1;   // 老存档无 _rollPower 时由 reqLvl 反推
  const rk=item.rarity||'common';
  const tier=(typeof item.gearTier==='number')?item.gearTier:(item.epicRaid?3:0);
  const rarityBonus={common:0,uncommon:6,rare:14,epic:24,legend:38}[rk]||0;
  const tierBonus={0:0,1:18,2:40,3:55,4:28}[tier]||0;   // 与 finishItem 的 _tierMult 同序
  return Math.max(1,Math.round(power*3+rarityBonus+tierBonus));
}
/* 装备"主属性集合"(类魔兽原版):由 职业主属性(力量/敏捷/智力)+ 槽位核心(武器→攻击 / 防具→防御)+ 耐力 组成。
   例:法师胸甲=防御/智力/耐力,法师法杖=攻击/智力/耐力;战士板甲=防御/力量/攻击/耐力。顺序=重要度降序(低品质截断时保留靠前的)。 */
function itemMainStats(slotKey, clsKey){
  const primary=(typeof CLASSES!=='undefined'&&CLASSES[clsKey]&&CLASSES[clsKey].attackAttr)||'str';
  const melee=(primary==='str'||primary==='agi');   // 近战/敏捷系:防具额外带攻击
  switch(slotKey){
    case 'weapon':  return ['atk', primary, 'sta'];
    case 'ring':    return [primary, (melee?'atk':'def'), 'sta'];
    case 'trinket': return [primary, 'sta', 'def'];
    default:        return melee ? ['def', primary, 'atk', 'sta'] : ['def', primary, 'sta'];
  }
}
function finishItem(item,slotKey,rarity,power,extraStats,opts){
  const _noRand=!!(opts&&opts.noRandom);   // 预览用:跳过随机浮动/惊喜副属/词缀宝石,得到稳定的"典型主属性"
  item.slot=slotKey;
  item.stats={};
  item._rollSlot=slotKey;
  item._rollPower=power;
  item._baseExtraStats=JSON.parse(JSON.stringify(extraStats||{}));
  if(typeof normalizeItemNameForSlot==='function') item.name=normalizeItemNameForSlot(item);
  if(item.gearTier===1 && item.name && !/·英雄$/.test(item.name)) item.name+='·英雄';   // 英雄副本掉落带后缀
  if(item.gearTier===4 && item.name && !/·史诗$/.test(item.name)) item.name+='·史诗';   // 史诗5人本掉落带后缀
  if(!item._baseName) item._baseName=item.name;
  const slot=SLOT_INFO[slotKey];
  const lvlBonus=1+power*0.01; // 等级越高属性越多(2026-06-16 0.02→0.01:压平后期二次膨胀)
  const baseVal={atk:Math.floor((3+power*1.0)*lvlBonus),def:Math.floor((2+power*0.55)*lvlBonus),hp:Math.floor((12+power*5)*lvlBonus),crit:1+power*0.1,critd:6+power*0.6,reg:1+power*0.2,str:Math.floor((1.5+power*0.4)*lvlBonus),agi:Math.floor((1.5+power*0.4)*lvlBonus),int:Math.floor((1.5+power*0.4)*lvlBonus),spi:Math.floor((1+power*0.35)*lvlBonus),sta:Math.floor((1.5+power*0.4)*lvlBonus),leech:0.5+power*0.06,vers:0.5+power*0.06,haste:0.5+power*0.06,dodge:0.5+power*0.06};
  // 以主属性为本(类魔兽原版):按 职业主属性 + 槽位核心(武器攻击/防具防御)+ 耐力 组成"主属性集合",作为装备价值的核心。
  // 品质越高,主属性集合越完整(common/uncommon 截断);随机的"惊喜副属性"(暴击/急速…)只作锦上添花。
  const clsKeyForItem=(state&&state.cls)||'warrior';
  const primaryAttr=(typeof CLASSES!=='undefined'&&CLASSES[clsKeyForItem]&&CLASSES[clsKeyForItem].attackAttr)||'str';
  const slotCore=(slotKey==='weapon')?'atk':(['helmet','shoulder','armor','gloves','belt','pants','boots'].includes(slotKey)?'def':null);
  const maxMains={common:2,uncommon:3,rare:4,epic:4,legend:4}[rarity.key]||3;
  const mainSet=itemMainStats(slotKey, clsKeyForItem).slice(0, maxMains);
  for(const k of mainSet){
    let w; if(k===slotCore)w=2.4; else if(k===primaryAttr)w=(slotCore?1.6:2.0); else if(k==='sta')w=1.0; else w=1.2;
    item.stats[k]=(item.stats[k]||0)+Math.max(1,Math.floor(baseVal[k]*rarity.mult*w));
  }
  item._mainStats=mainSet.slice(); item._mainStat=slotCore||primaryAttr;   // 供 UI 高亮主属性集合
  // 副属性只能来自下方"惊喜roll",不从命名装/池子的预设 stats 注入
  const SURPRISE_KEYS=['crit','critd','critdPct','leech','vers','haste','mastery','dodge'];
  if(extraStats){for(const[k,v]of Object.entries(extraStats)){if(SURPRISE_KEYS.includes(k))continue;item.stats[k]=(item.stats[k]||0)+Math.max(1,Math.floor(baseVal[k]*0.5*v*rarity.mult));}}
  // 品质浮动:每条主属性独立 ×0.8~1.2,使同名同品装备也有强弱差异(如 100攻/100力 可能滚出 120攻/80力)
  if(!_noRand) for(const k in item.stats){
    if(SURPRISE_KEYS.includes(k)) continue;   // 惊喜副属性本身已是随机层,不再二次浮动
    item.stats[k]=Math.max(1,Math.round(item.stats[k]*(0.8+Math.random()*0.4)));
  }
  // ---- 惊喜副属性 ----
  // 仅蓝装(rare)以上才可能出现,各自独立低概率,不占常规副属分配(额外附加),可同时出现也可能都不出现。
  // 数值随品质 蓝/紫/橙:吸血/全能/极速/暴击/精通/闪避 = 1/2/4;暴伤倍率更高 = 3/6/12。
  const SURPRISE_CHANCE=0.15;
  const SURPRISE={leech:{rare:1,epic:2,legend:4},vers:{rare:1,epic:2,legend:4},haste:{rare:1,epic:2,legend:4},mastery:{rare:1,epic:2,legend:4},dodge:{rare:1,epic:2,legend:4},crit:{rare:1,epic:2,legend:3},critd:{rare:3,epic:6,legend:12}};
  if(!_noRand) for(const sk in SURPRISE){const v=SURPRISE[sk][rarity.key];if(v&&Math.random()<SURPRISE_CHANCE)item.stats[sk]=(item.stats[sk]||0)+v;}
  // 来源功率梯队(2026-06-27 拉大,让"英雄/史诗5人本/团本"在同级时明显更强,不被±20%浮动盖过):
  // 普通(0)1.0 < 英雄(1)1.18 < 史诗5人本(4)1.28 < 团本(2)1.40 < 史诗团本(3)1.55
  const _gearTier=(typeof item.gearTier==='number')?item.gearTier:(item.epicRaid?3:0);
  const _tierMult={0:1.0,1:1.18,2:1.40,3:1.55,4:1.28}[_gearTier]||1.0;
  if(_tierMult!==1.0){
    for(const [k,v] of Object.entries(item.stats||{})){
      if(typeof v==='number') item.stats[k]=Math.max(1,Math.floor(v*_tierMult));
    }
  }
  // 安全帽:暴击/暴伤/极速/闪避上限(防止任何路径溢出)
  if(item.stats.crit>4)item.stats.crit=4;
  if(item.stats.critd>12)item.stats.critd=12;
  if(item.stats.haste>4)item.stats.haste=4;
  if(item.stats.dodge>4)item.stats.dodge=4;
  item.reqLvl=Math.max(1,Math.floor(power*0.9));
  if(typeof item.reqLvlOverride==='number'&&item.reqLvlOverride>0) item.reqLvl=Math.max(1,Math.floor(item.reqLvlOverride));
  item.sell=Math.floor(10*rarity.mult*(1+power*0.5));
  if(!_noRand && typeof enhanceItemOnCreate==='function') enhanceItemOnCreate(item,rarity,power);
  if(typeof applyDungeonGearTrait==='function') applyDungeonGearTrait(item,item.sourceDungeonKey||item.dungeonKey,rarity,opts);
  item.ilvl=computeItemLevel(item);   // 魔兽装等(物品等级),由功率+品质+梯队派生
  return item;
}
/* 自动售卖反馈:按品质自动卖出是高频事件,逐件日志会刷屏 → 累计后节流(每6秒/或强制)汇总一条 */
let _autoSoldGold=0,_autoSoldCount=0,_autoSoldLogAt=0;
function flushAutoSellLog(force){
  if(_autoSoldCount<=0)return;
  const now=Date.now();
  if(!force && now-_autoSoldLogAt<6000)return;
  log(`🤖 自动售卖 ${_autoSoldCount} 件垃圾 +${(typeof fmt==='function'?fmt(_autoSoldGold):_autoSoldGold)}💰`,'info');
  _autoSoldLogAt=now;_autoSoldGold=0;_autoSoldCount=0;
}
function addToInventory(item){
  if(typeof syncItemIdentity==='function') syncItemIdentity(item);
  if(item.mythicUnique){state.inventory.push(item);markDirty('inventory');log('🌟 专属传说已入包: '+item.name+' (背包'+state.inventory.length+'件)','loot');return;}
  // 按品质阈值自动售卖(≤所选品质),累计反馈
  if(state.autoSellRarity){
    const itemIdx=RARITY.findIndex(r=>r.key===item.rarity);
    const sellIdx=RARITY.findIndex(r=>r.key===state.autoSellRarity);
    if(itemIdx>=0&&itemIdx<=sellIdx){state.gold+=item.sell||0;_autoSoldGold+=item.sell||0;_autoSoldCount++;flushAutoSellLog(false);return;}
  }
  if(state.inventory.length>=invCap()){
    // 背包已满:若新装备是史诗+,尝试卖掉包里最不值钱的【未锁定且品质更低】装备腾位,避免丢失好装备
    const newIdx=RARITY.findIndex(r=>r.key===item.rarity);
    if(newIdx>=3){
      let worstI=-1,worstScore=Infinity;
      for(let i=0;i<state.inventory.length;i++){const it=state.inventory[i];if(it.locked)continue;const ri=RARITY.findIndex(r=>r.key===it.rarity);const sc=ri*1e7+(it.sell||0);if(sc<worstScore){worstScore=sc;worstI=i;}}
      if(worstI>=0&&RARITY.findIndex(r=>r.key===state.inventory[worstI].rarity)<newIdx){
        const sold=state.inventory.splice(worstI,1)[0];state.gold+=sold.sell||0;state.inventory.push(item);markDirty('inventory');
        log('📦 背包满,自动卖出 '+sold.name+' 腾位收纳 '+item.name,'info');return;
      }
    }
    state.gold+=item.sell||0;log('📦 背包已满,自动出售 '+item.name+' +'+(item.sell||0)+'💰','info');return;
  }
  state.inventory.push(item);markDirty('inventory');
  { const _ri = RARITY.findIndex(r => r.key === item.rarity);
    if (typeof playSfx === 'function') playSfx(_ri >= 4 ? 'legend' : _ri === 3 ? 'epic' : _ri === 2 ? 'loot' : 'gold'); }
  /* 新手引导: 首次拾取装备且一身空时, 提示去穿装备(每存档一次) */
  if(!state._equipHintShown && state.hero.lvl < 10){
    const emptySlots = state.equipped ? Object.keys(state.equipped).filter(k=>state.equipped[k]).length : 0;
    if(emptySlots === 0){
      state._equipHintShown = true;
      log('💡 提示: 打开【背包】页, 点「一键穿最优」即可换上刚捡到的装备, 战力立刻提升!', 'info');
    }
  }
}
function equipItem(itemId){const idx=state.inventory.findIndex(i=>i.id===itemId);if(idx<0)return;const item=state.inventory[idx];if(typeof syncItemIdentity==='function') syncItemIdentity(item);if(item.reqLvl&&state.hero.lvl<item.reqLvl){log('需要等级 Lv.'+item.reqLvl,'bad');return;}const prev=state.equipped[item.slot];state.equipped[item.slot]=item;state.inventory.splice(idx,1);if(prev)state.inventory.push(prev);recomputeStats();log('🎽 装备了 '+item.name,'good');markDirty('inventory','equipment','hero');}
/* ---------- 背包容量 ---------- */
const INV_CAP_MAX=200, INV_CAP_STEP=10, INV_CAP_BASE=60;
function invCap(){ return (state&&state.invCap)||INV_CAP_BASE; }
function invExpandCost(){ const exp=Math.max(0,(invCap()-INV_CAP_BASE)/INV_CAP_STEP); return Math.floor(8000*Math.pow(1.55,exp)); }
function expandInventory(){
  if(invCap()>=INV_CAP_MAX){ log('🎒 背包已扩展至上限 '+INV_CAP_MAX+' 格','info'); return; }
  const cost=invExpandCost();
  if((state.gold||0)<cost){ log('💰 金币不足,扩展背包需要 '+fmt(cost)+'💰','bad'); return; }
  state.gold-=cost;
  state.invCap=invCap()+INV_CAP_STEP;
  log('🎒 背包扩展至 '+state.invCap+' 格!','good');
  markDirty('inventory','hero');
}
function unequipItem(slotKey){const it=state.equipped[slotKey];if(!it)return;if(state.inventory.length>=invCap()){log('背包已满','bad');return;}state.inventory.push(it);delete state.equipped[slotKey];recomputeStats();markDirty('inventory','equipment','hero');}
function sellItem(itemId){const idx=state.inventory.findIndex(i=>i.id===itemId);if(idx<0)return;const item=state.inventory[idx];if(item.locked){log('🔒 已锁定,无法出售 '+item.name,'bad');return;}state.gold+=item.sell;state.inventory.splice(idx,1);markDirty('inventory');}
function sellAllBelow(level){const levelIdx=['common','uncommon','rare','epic','legend'].indexOf(level);let total=0,n=0;state.inventory=state.inventory.filter(i=>{if(i.locked)return true;const idx=['common','uncommon','rare','epic','legend'].indexOf(i.rarity);if(idx<=levelIdx){total+=i.sell;n++;return false;}return true;});state.gold+=total;if(n)log('💰 出售 '+n+' 件 +'+total,'info');markDirty('inventory');}
function toggleItemLock(itemId){const item=state.inventory.find(i=>i.id===itemId)||Object.values(state.equipped).find(i=>i&&i.id===itemId);if(!item)return;item.locked=!item.locked;log((item.locked?'🔒 锁定 ':'🔓 解锁 ')+item.name,'info');markDirty('inventory');}

/* 一键穿戴最优:逐部位用"模拟装备→重算→战力评估"挑选最强,不出售任何装备 */
function equipBestGear(){
  if(!state||!state.inventory) return;
  const slots=(typeof SLOT_ORDER!=='undefined')?SLOT_ORDER:Object.keys(SLOT_INFO);
  const powerOf=(typeof arenaHeroPower==='function')?arenaHeroPower:(()=>state.hero.atk||1);
  let changed=0;
  for(const slot of slots){
    // 候选 = 背包里该部位且等级达标的装备 + 当前已穿
    const cands=state.inventory.filter(it=>it.slot===slot && (!it.reqLvl||state.hero.lvl>=it.reqLvl));
    const cur=state.equipped[slot];
    if(cands.length===0) continue;
    let best=cur, bestPow=-Infinity;
    // 先评估当前(空栏=没有 cur)
    const evalWith=(item)=>{ state.equipped[slot]=item||undefined; recomputeStats(); return powerOf(); };
    if(cur){ best=cur; bestPow=evalWith(cur); } else { best=null; bestPow=evalWith(null); }
    for(const it of cands){ if(it===cur) continue; const p=evalWith(it); if(p>bestPow+1e-6){ bestPow=p; best=it; } }
    // 还原该槽并落实最优
    state.equipped[slot]=best||undefined;
    if(best!==cur){
      // 从背包移除 best,把旧装放回背包
      if(best){ const bi=state.inventory.indexOf(best); if(bi>=0) state.inventory.splice(bi,1); }
      if(cur) state.inventory.push(cur);
      changed++;
    }
  }
  recomputeStats();
  if(changed>0){ log('🎽 一键装备:更换了 '+changed+' 个部位至最强','good'); markDirty('inventory','equipment','hero'); }
  else { log('🎽 当前装备已是背包内最强,无需更换','info'); }
}
