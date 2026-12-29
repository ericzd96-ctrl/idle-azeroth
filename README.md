# 艾泽拉斯放置勇者 · Idle Azeroth

魔兽世界题材的放置 RPG，纯前端单页应用。

## 快速开始

用浏览器打开 `index.html` 即可游玩。

## 项目结构

```
index.html          — 主页面
styles.css          — 样式
features.js         — 6 个一级导航入口(NAV_GROUPS)
currency.js         — 四种货币规则与旧货币折算
stat_rules.js       — 战力/资源加成的来源清单
balance_rules.js    — 野外与高难副本的数值系数
data.js             — 职业/技能/天赋/装备池/怪物/地图/物品 等数据
state.js            — 存档/状态管理
combat/             — 战斗:属性重算(stats)、主循环(battle_loop)、刷怪(spawning)、
                      装备(items)、施法(casting)、随从(companion_*)等 18 个文件
render/             — 界面:按面板拆分的 10 个文件,dispatch 负责 dirty 分发
stronghold.js       — 营地建设与远征(expedition.js)
quests.js           — 任务板(含宝库、区域悬赏、赛季)
main.js             — 启动/游戏循环/事件代理
skills_ext.js       — 职业技能与 BUFF_FX 表
talents_ext.js      — 扩展天赋
companion_ext.js    — 随从系统
enhance.js          — 装备深度(词缀/宝石/附魔)
artifact.js         — 神器
ascend.js           — 觉醒
progression.js      — 成就/图鉴/声望
events.js           — 世界Boss/日常/赛季
world.js            — 地图/副本/大秘境
tower.js            — 无尽塔
arena.js            — 竞技场
life.js             — 生活技能(采集/制作)
mount.js            — 坐骑
passives.js         — 被动技能
spd_tuning.js       — 攻速稀有化
icons.js            — 魔兽图标映射
assets/wow/         — 魔兽图标资源
```

## 开发铁律

**改数值必须同步改显示。** 任何属性/技能/天赋/装备/buff/怪物/Boss 的数值修改，必须同时更新所有展示该数值的文字：技能 `desc`、天赋 `desc`、BUFF_NAMES、属性面板、悬浮提示、副本详情、Boss/世界Boss技能说明、词缀/宝石/附魔文案等。禁止只改结算不改文本；任何数值改动提交前，必须完成对应文案同步。

**每次完成一轮稳定修改后自动提交并推送 GitHub。** 只要本轮改动已经自检通过（至少保证基础语法检查和相关数据检查通过），就直接执行 `git add`、`git commit` 与 `git push`，不再额外等待提醒。提交信息应尽量简洁明确，准确描述本轮改动的核心目的；如果推送失败，需要明确说明失败原因。

## 重构约定

- 核心循环:刷怪推图 → 装备 → 天赋技能 → 副本 → 主线。不服务这条线的系统合并或下线。
- `combat/` 与 `render/` 的脚本按 index.html 中的顺序加载,共享全局作用域;每个文件首行注明职责。
- 战斗只有三件事:你(普攻 + 专精核心的积攒/终结 + 持续伤害与减益)、首领(读条大招 + 血线阶段 + 一个招牌机制)、随从(攻击、放技能、替你挡伤害)。新玩法先想能不能放进这三件事里。
- 战斗画面在 `render/battle_view.js`,动作与飘字在 `combat/fx.js`:一次出手 = 出手动作 + 命中反馈 + 一个数字,状态只用单位下方的图标表示。
- 专精之间的强弱用 `balance_rules.js` 的 `SPEC_ATK_TUNING` 调,副本难度用 `DUNGEON_TIER_TUNING` 调。推荐装等是实测后拟合的,改了难度要重测;装等一律由 `computeItemLevel` 按真实属性推出,不要另写标签。
- 战力只来自装备(含神器)、天赋、随从、巅峰;其他系统只给经验/金币/掉率。来源清单在 `stat_rules.js`,`test_stat_rules.js` 会检查。
- 只有四种货币:金币、钻石、精华、荣誉(唯一的挑战代币)。规则与旧货币折算在 `currency.js`,不要为单个玩法新增代币。
- 已删除的系统(占星、黑市、天梯、幻象、公会、世界之魂、相位潜航、生态演替、界碑)可从 Git 历史找回。
- 高难副本怪物强度在 `balance_rules.js` 的 `DUNGEON_TIER_TUNING` 调整。
- 提交前运行全部 `test_*.js`;`test_undeclared.js` 会找出用到却没声明的变量。
- 新增页签必须归入 `NAV_GROUPS` 的某个入口,`test_features.js` 会检查。
- 存档键为 `idle_azeroth_save_v5`,不兼容旧版;结构不兼容时递增 `SAVE_VERSION`。

## 技术栈

纯 JavaScript (ES6+)，无框架，无构建工具。所有脚本通过 `<script>` 标签加载。
