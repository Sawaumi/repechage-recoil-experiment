# Handoff — 2D 战术小队 AI 白盒原型 v4.5（温度场 · 态势黑板 · 边际效用）

- **日期**：2026-12-20
- **分支**：`combat-ai`（最新 commit：`b7e7a74`，当前 2D 原型文件在工作区未提交，**未经用户要求不要 push**）
- **核心工作文件**：
  - `squad-ai-v2/index.html`（单文件零构建原生 HTML + Canvas 2D + Vanilla JS，共 **5,285 行**）
  - `squad-ai-v2/diagnosis-wandering-and-swap-2026-12-20.md`（独立保存的根因诊断与下一步架构修复报告）
- **历史归档**：`handoffs/handoff-2026-12-20-squad-ai-2d-whitebox-v3.md`（保留不动；遵循 `AGENTS.md` 不覆盖、不删除历史交接，且迭代 2D 白盒时**不改动根目录 3D FPS 文件**）。

---

## 1. 当前版本已实现并验证的完整架构（v3 → v4 → v4.5）

已从 v3 的静态名额 `if-else` 重构为 **4 层正交架构 + 连续温度场**，所有新战术约束均落在对应层内，避免打补丁式 `if-else`：

### Layer 0 — 战场态势世界模型 & 连续战术温度场
- **真实双层视锥联合前沿**（`computeCombinedVisionFrontiers`，行 1556）：基于纯静态几何波前（绝不绕队友寻路），进入任意存活未致盲队友的真实 `170°` 周边 / `40°` 专注视锥即停止，输出 `DIRECT` / `SIGHT_CONTACT`（视线终点） / `LEAK`（漏风出口）与 `unseenCells`。
- **连续战术温度场 + 肩探半影**（`computeTemperatureField`，行 886）：融合威胁直射、前沿可见性、未见云/不确定度、残余弹道热与 `±18px` 侧身肩探半影（`penumbraGrid`），把擦边即露的临界格抬温为黄色半影，与实体深冷阴影区分。
- **冷热边界「大拉 / 远墙面掩体」槽位生成**（`findImmediateColdRetreat` 行 1005、`buildThermalPeekSlots` 行 1071）：从实体冷阴影格向外搜索 1–2 格（`19–46px`、带机身净空校验 `isStepClear`）的可见射击格，自动发现近掩体「大拉」与远墙面遮蔽射击位（解决狭长走廊硬扛 71° 高温折返问题）。
- **听觉衰减、多跳接力与防洗白通信**（`deliverSignal`，行 2264）：枪声 `680px`（`0.88^隔墙层数` 温和衰减，烟雾不挡声）、2 跳呼喊接力、低置信 `ALLY_VISUAL` / 远距模糊枪声禁止队长用 `RADIO(0.88)` 洗白。
- **全队共享排空黑板 & 静默僵持压力**（`pickNextUnclearSuspect` 行 1880、`markSpotCleared` 行 1921、`updateWorldModel` 行 1974）：`worldModel.clearedSpots` 记录已排空点（仅真实无遮挡直视才标空周边节点，防隔墙误清）；`worldModel.stalemateSec` 在有敌情且无人交火/玩家静默时累积，驱动破局推进与单尖兵切角。
- **共享运动走廊与主动让位黑板**（`updateMovementBlackboard`，行 1255）：通过预测走廊与 CPA 做同向跟距（`FOLLOW_SPACE`）、异向侧让（`SIDE_STEP`）、窄口候让（`PAUSE_CORRIDOR`），不污染语音通信。

### Layer 1 — EQS 硬约束 + 顺序边际效用引擎 + GOAP-lite 换弹前置
- **EQS 枪线清空硬约束**（`hasClearFiringLane`，行 2426）：任何开火/架枪槽位不得穿过墙体、队友身体、队友正在移动的目的地或他人枪线。
- **退位预规划 & 贴身同掩体火组**（`computeHolderRetreatPlan`、`pickStandbySlot` 行 2739）：为每名架枪手在黑板预留 `retreatPlan`（青色虚线 `退位` 环）；Style B 主导（同掩体冷阴影贴身 1 对 1 补位火组 + 最多 1 对纵深双掩体火组 `echelonPairs` 不抢同掩体名额）→ Style A 分散待命兜底。
- **边际效用评估与防抖**（`evaluateSoldierCandidates` 行 2973、`updateTacticalCoordinator` 行 3552）：
  - 支持 `RELIEF_TAKEOVER`（换防顶位承诺）、`RESUME_DUTY`（换弹毕重返原位）、`ENGAGE_HOLD`（校验 1 步冷退位合法性）、`SEAL_FRONTIER`（含 `大拉架枪` / `远掩体架枪`）、`FLANK_PUSH`、`RELIEF_STANDBY`、`REGROUP_COVER`、`SEARCH_CLEAR`（严格 1 名就近机动尖兵，且仅对无队友站位/视线的未排空阴影启动）。
  - `避热进冷` 使用当前 1 步冷阴影温度 `effectiveCurTemp` 对比目标阴影温度；协调器有 `+14 / +18` 分切换迟滞门槛。

### Layer 2 — 7 个原子任务与硬中断
- `PATROL`、`HOLD_ANGLE`、`ADVANCE_SPRINT`、`ADVANCE_SUPPRESS`、`STANDBY`、`COVER_RELOAD`、`SEARCH_CLEAR`（`updateSoldier`，行 3944）。
- 5 步绕角切角（Pie-Slicing）结束若墙体仍挡视线，继续贴近绕角直视确认后才标空，绝不提前假标空。

### 性能工程（已落地 15×–195× 优化）
- 零分配展开版 `segHitsRect` + 早退布尔 `rayHitsCover` / `rayHitsVision`（仅测 7 块室内掩体），消除 4,500 万次/4s 临时数组 GC 风暴。
- 启动一次性预计算静态格表（`staticClearEdges` / `staticNearCover40/28` / `staticNearestObs`）+ `computeTemperatureField` 单遍缓存 `cellBeliefBlockObs` / `cellSafetyGrid` / `cellSeesAnyTarget` / `coverNodeSafety`，使 `buildThermalPeekSlots` 降至 0 射线 `0.095ms/次`（**195× 提速**）。
- 每名士兵单源复用缓冲区二叉最小堆 Dijkstra（`computeSoldierThermalField`，行 789）+ `_allyPenGrid` 印章，替代 25 次 A\*，把 133ms 峰值卡顿压至 `4.6–7.5ms`，均帧 `0.25–0.43 ms/f`。
- 静态背景离屏缓存 `staticBgCanvas` + 16 色分桶合批 `Temp Map` 离屏缓存 `renderTempMapCache`（行 4684，每帧 1 次 `drawImage` 替代 560 次 `fillRect`）+ 静止士兵视锥多边形缓存 `drawVisionCone`（行 4770）+ 巡逻期 `Temp Map` 降为 4Hz/移动触发。

---

## 2. 本轮已收尾发现的 2 个待修问题（完整根因已证实，直接进入实施）

用户验收后指出最后两个明显体验问题，并已用逐帧追踪脚本（25s 动态玩家移动，97 次任务切换）抓出 100% 确切根因（完整版亦保存在 [diagnosis-wandering-and-swap-2026-12-20.md](file:///e:/stuff/gameDev/HTML/repechage/squad-ai-v2/diagnosis-wandering-and-swap-2026-12-20.md)）：

### 待修问题 A：非架枪/移动队员仍在空地走一半就改目的、来回乱绕
- **实测数据**：97 次任务切换中 **56 次是半路变卦（`distLeft > 22px`）**，其中：
  - **`31` 次是 `COORD:MISSING_CUR_CAND`**：协调器每 `0.5s` 无状态重算时，`pickSealSlot` / `pickFlankSlot` / `pickStandbySlot` 只产出 **1 个当下局部最优格**；队员走 `50px` 后密集的 `thermalPeekSlots` 微调出 `45–80px` 外的新第 1 名，原目标**根本不在 `candidates[]` 里**，导致 `matchesCur` 返回 `undefined`，**所有惯性、`leaseUntil`、以及 `+14/+18` 迟滞门槛 31/32 次被直接跳过**！
  - **`22` 次是 `HARD_INT_2` 触发的 `COVER_RELOAD ↔ STANDBY` 空地循环**：`updateSoldier` 中 `COVER_RELOAD` 结束条件为 `reloadTimer <= 0 && suppression < 0.35 && simTime - startedAt > 0.7`——**未要求到达掩体（`!e.stationary`）**，导致满弹队员刚在开阔地撤退 `0.7s` 就被切回 `STANDBY`，下一帧立刻再次硬中断退回另一掩体。
  - 真正因为新方案分高胜出的 `COORD:OUTSCORED` 仅有 **1 次**。

### 待修问题 B：架枪与待命互换时仍然会挤碰顶牛
- **实测轨迹**（例：`t=5.68s RFL-1 ↔ CPT`，两人最小间距 `d=27px` 贴身卡住近 1 秒）：
  1. `startReloadTask`（行 3776）的 `outerStep` 只沿掩体法线外推 `28px`，**没检查补位队友 `relief` 来向**，经常直接迎面跨进 `relief` 通道。
  2. 换弹者 `e` 停在 `tuck`（位于 `relief` 与 `vacatedSlot` 之间），且 `relief` 在 `dt=0` 立刻冲锋；运动黑板判定静止的 `e` 有路权（`!B.moving`），导致 `relief` 顶着 `e` 死锁。
  3. 换弹者没有退去**待命队友刚腾出的冷阴影待命位**，未形成真正的 1 换 1 槽位互换。

---

## 3. 下次会话的首要执行计划（3 步彻底根治）

1. **架构补齐：Layer 1 ↔ Layer 2「移动承诺锁（Execution Commitment）」**
   - 对非静止的移动任务（`ADVANCE_*`、移动中 `HOLD_ANGLE`、移动中 `STANDBY`、`RELIEF_TAKEOVER`、`COVER_RELOAD`），在到达目标（`stationary === true`）前，**协调器默认跳过重评**；仅在 4 类明确失效条件时打断重评：
     1. 到达目标（`stationary === true`）；
     2. 原目标物理失效（阴影 `safety === 0` 或 `temp > 0.36`、开火线被队友遮挡、槽位被高优站定射手占走、待命搭档阵亡/离岗）；
     3. 战场重大变化（`belief` 位移 `> 95px`、或满足近距硬中断目视接敌）；
     4. 拥堵卡死（`_stuckRef.count >= 2`）或单次移动超时（`> 4.5s`）。
   - 每当协调器重评且当前 `(task, slot)` 仍合法时，**强制往 `candidates[]` 注入一条专属 `KEEP_CURRENT` 候选**，彻底把 `MISSING_CUR_CAND` 降为 **0**。
2. **修复 `COVER_RELOAD` 到达门控 + 短距过缝保护**
   - `COVER_RELOAD` 必须满足「**已到达冷掩体**（`e.stationary` 或 `curTemp <= 0.28 && rayHitsCover(threat, e)`）且 `reloadTimer <= 0 && suppression < 0.35`」（附 `3.5s` 防卡死上限）才退出。
   - 移动中的 `STANDBY` / `ADVANCE_SPRINT` 距合法冷掩体目标 `< 110px` 且刚露头 `< 0.45s` 时，允许冲完最后几步进掩体，不再半路急刹向反方向狂奔。
3. **两阶段不撞人「1 换 1」补位编排**
   - **1 换 1 互换**：有同掩体 `relief` 时，换弹者 `e` 的退位换弹目标直接设为 **`relief` 刚腾出的冷阴影待命位**（校验安全，否则兜底 `retreatPlan`），换完弹原地直接转为 `STANDBY(partnerId = relief.id)`。
   - **异侧避让 + 错峰进场 + 互换路权**：
     - 计算 `relief → vacatedSlot` 进场向量法线，选**远离 `relief` 通道且可行走的一侧**作为 `e` 的第一步避让点，先退开再绕回 `relief` 旧位；
     - `e` 在 `dt=0` 立刻 `1.2x` 退让，`relief` 错峰等待 `0.22s`（或 `e` 离枪位 `>= 22px` 提前启动）沿直道占领枪位；
     - 互换期间记录 `swapPartnerId`，在 `updateMovementBlackboard` 赋予 **`relief` 对 `e` 的绝对优先路权**，`e` 主动侧让，彻底杜绝顶牛。

---

## 4. 本地运行与快速验收命令

- **启动静态服务器**（禁止 `file://`）：
  ```powershell
  py -3 -m http.server 8023 --bind 127.0.0.1 --directory "e:\stuff\gameDev\HTML\repechage\squad-ai-v2"
  ```
  浏览器访问：`http://127.0.0.1:8023/`
- **内联 JS 语法校验**：
  ```powershell
  node -e "const fs = require('fs'); const html = fs.readFileSync('squad-ai-v2/index.html', 'utf8'); const m = html.match(/<script>([\s\S]*?)<\/script>/); new Function(m[1]); console.log('SYNTAX_OK');"
  ```
- **验收目标（实施完上述 3 步后应达到的硬指标）**：
  1. 25s 动态玩家追踪中：`COORD:MISSING_CUR_CAND` 从 **31 → 0**，半路变卦从 **56 → < 10**（且仅限合法失效/接敌）；
  2. 所有 `换弹↔补位` 互换中：两人最小间距 `MIN_DIST >= 32–36px`（无贴身 `27px` 顶牛死锁），补位到位率 `>= 85%`，换弹者平稳落入原待命位并在换弹后转 `STANDBY`；
  3. 性能维持 `avg <= 0.45 ms/f`（`Temp Map + Full Debug + 2x`），控制台 0 报错；
  4. 用户此前提到后续还可能提供**第二份故事版（Storyboard #2）**，待上述体验稳固后继续承接。
