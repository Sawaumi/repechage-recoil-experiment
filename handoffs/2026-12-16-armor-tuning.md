# 2026-12-16 靶场甲片数值、调参与命中反馈交接

## 接手位置

- 工作区 `E:\stuff\gameDev\HTML\repechage`，分支 `codex/ragdoll-rework`，交接时 HEAD 为 `e873c55`。本轮实现全部在当前工作区，未暂存、未提交、未推送。单独检出分支会缺少本轮实现。先看 `git status --short --branch`，保留现有修改和未跟踪文件。
- 用户下一步重点是甲片数值、调参和命中反馈。尚未指定新数值或反馈样式。造型已经过多轮审核，保留用户导出的 14 套穿戴组合。
- 先看 AGENTS.md 和 guidelines/design.md 顶部目录。按需看 §9 的 Pilot、靶位配装、逐层结算和装备脱落，§11 音效、§12 HUD、§13 面板。设计以该文档为准，控件看 ui.js。历史交接按项目要求仅点名读取。
- 靶场 http://localhost:8042/ ，模型审核 http://localhost:8042/pilot.html 。交接时首页返回 200。若服务已退出，从根目录运行 `python -m http.server 8042 --bind 127.0.0.1`。原生 ES modules，依赖 unpkg，无构建步骤。

## 功能入口

- 按 B 或解锁后点场内标牌。三个靶位独立随机，允许重复，重生重抽。指定配置只重置当前靶位，重生保持，刷新恢复随机。原调参配置仍走旧分区模式。调参面板的旧假人预设下拉会让对应靶位切回旧模式。
- `armorLoadouts.js` 内置 14 套 Pilot 导出快照。Pilot 的命名保存和单套 JSON 由 `pilotPresets.js` 管理，编辑器保存不会自动改动靶场库。六套手感预设与这 14 套配装分开管理。
- `pilotArmor.js` 生成外观、等级和所属甲片，`rangeArmor.js` 挂载射线网格、维护每名假人的独立耐久。饰面和包边共用 owner，零级装饰无碰撞，基层不可破坏。T5 身体外 4 内 3，头盔 5，正面金属 4、亚克力 2，贴脸面具可选。HUD 16 格是区域摘要，实际命中取射线相交的甲片。
- `pilotPose.js` 与靶场共用 `skirtPose.js` 和 `poseJointGuard`。裙片限幅外摆，膝肘用关节两端锚点中点与四元数半角。碰撞随网格。护膝、护肘耐久和掉落仍归小腿、前臂。爆头致死时现存盔壳和面罩完整飞出，断肢时对应及下游甲片分片掉落。基层、系带不单独掉落。

## 数值基线

下表是 AR (JE) 源码默认。其他手感预设会覆写部分值，测试时同时记录当前手感与配装。

| 参数 | 默认值 | 位置 |
| --- | --- | --- |
| 基础生命伤害、穿甲、基础甲伤 | 36、1、20 | CONFIG.dummy 中的 dummyBaseDamage、dummyWeaponPen、dummyArmorDamage |
| T1 / T2 / T3 基准耐久 | 75 / 125 / 400 | dummyArmor1–3Durability，另乘头颈 0.4、胸 1、腹 0.85、四肢 0.7 |
| T1 / T2 / T3 体力抗性 | 0.25 / 0.35 / 0.85 | dummyArmor1–3StamRed，实际倍率看 armorStaminaMult |
| 同级满耐久肉伤比例 | 0.2 | dummyEqualPenChance 沿用旧键名，现为确定性比例 |
| 最大、最小倍率角度 | 0°、80° | dummyAngleFull、dummyAngleGrazing |
| 最大、最小倍率 | 1、0.25 | dummyAngleMax、dummyAngleMin |
| 仅中甲片体力倍率 | 0.25 | dummyPlateOnlyStamina |

- **待调项**。T4、T5 仍复用 T3 的基准耐久和体力抗性，穿甲等级独立。若要分开，检查 ragdoll.js 的 getDummyZoneMaxArmorDurability、armorStaminaMult，连同 config.js、ui.js 改。旧 dummyArmor1–3HpRed 残留在配置中，现行肉伤公式不读取它们。
- `armorDamage.js` 的 armorRules、validateRules、resolveArmorDamage 实现附件基线。高于甲级全额透传，差 1–3 级甲伤从 1 到 2 倍。同级固定甲伤 10，按命中前耐久线性透传，满耐久 20%、半耐久 60%。低于甲级零肉伤，差 1–3 级甲伤从 0.6 到 0.05 倍。超界封顶，零耐久直通。除同级比例外这些曲线参数目前是模块常量。
- `aim.js` 的直击和跳弹都传完整交点列表。traceArmor 按距离去重，到同一假人首个有效素体或其它阻挡即止。resolvePlates 逐层传递剩余肉伤，遇未击穿停止。穿过甲片没有碰到素体时肉伤必须为零。实际血量还受命中部位倍率及核心传导影响。
- 入射角始终取**第一处命中面**的世界法线。先中甲取甲片，只中身体取身体。角度线性缩放体力、冲量和击倒冲量，叠加逐层体力抗性。仅中甲片额外系数只影响体力。角度不改变甲伤和肉伤。

## 下一步建议与回归

1. 固定同一靶位、手感预设和配装做对照。优先比较单片、基层、多层、仅中甲片、关节和破甲当发。先记录实际结算值，再确定新默认。可用 B 重新选同一套恢复满耐久。
2. 命中反馈链为 aim.js → ragdoll.applyDummyHit → feedback.showHitmarker / audio.playHitSound。空间弹着音由 audio.resolveImpactAudioKind 分派。一级甲含基层用肉伤音效，保留真实护甲判定和视觉标记。当前 hitmarker 优先击杀、头部、护甲。applyDummyHit 返回首层 armorLevel、破甲与击杀等标记，逐层结果主要是 HUD 文本。若需区分擦甲、未穿、部分穿、击穿，建议补结构化字段并同步直击与跳弹，避免解析中文标签。注意测试被甲挡住但几何上后方有头部时的反馈优先级。
3. `node tools/test-armor.mjs` 已通过 TC-01–10、配置边界、射线路径和角度测试。另做过临时 Three/Cannon 模型测试，覆盖 14 套装、擦甲不扣血、头盔和肢体掉落、184 组膝肘挂点与射线检查。这些模型测试未写入仓库脚本。浏览器看过 Pilot 单膝跪姿和正式页面，最终手感、音色及极端布娃娃姿态仍需人工验收。
4. 改行为同步设计文档。改出厂值按 AGENTS.md 与 README.md 处理，先核对浏览器当前调参，Download All Presets 后用 `node tools/sync-defaults.mjs`，不要手改 guidelines/defaults.md。核对六套预设和 AR (JE) 默认，留意同一 localhost 端口的旧存储。未经用户要求不 push。
