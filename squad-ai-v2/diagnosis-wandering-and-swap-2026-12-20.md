# Squad AI v4.5 根因诊断报告：移动队员半路乱绕 & 换弹互换挤碰

- **日期**：2026-12-20
- **对象文件**：`squad-ai-v2/index.html`（当前共 5,285 行）
- **结论一句话**：**这是「半截架构缺陷（无状态重评 vs 缺少执行承诺层）」叠加「两个具体写法 Bug」共同导致的**，所以前面反复调效用权重、加惯性、加迟滞门槛都一直修不干净。

---

## 一、为什么非架枪队员总在空地上走一半就改目的？

### 1. 逐帧实测数据（25 秒动态玩家移动场景）
在玩家多点移动掩体交火的 25 秒仿真中，系统共发生 **97 次任务切换**，其中 **56 次是队员走到一半（距目标 > 22px）突然变卦**，原因分布如下：

| 半路变卦原因 | 次数 | 占比 | 说明 |
|---|---:|---:|---|
| `COORD:MISSING_CUR_CAND` | **31** | **55.4%** | 协调器重算出的候选列表里**根本没有当前正在执行的目标**，所有惯性/租约/迟滞门槛全部失效 |
| `HARD_INT_2` (`open_hipfire_retreat` / `sight_brake`) | **22** | **39.3%** | `COVER_RELOAD` 还没进掩体就提前结束，在开阔地反复触发硬中断回环 |
| `COORD:OUTSCORED` | **1** | **1.8%** | 新方案真正凭高分胜出（说明迟滞门槛在 `curCand` 存在时几乎 100% 有效） |
| 正常换弹/补位 | **2** | **3.6%** | `RELOAD_EMPTY` / `RELIEF_SWAP` |

典型日志片段：
```text
t=0.62s RFL-1 ADVANCE_SPRINT#1 -> ADVANCE_SPRINT#1 | distLeft=294 shift=147 age=0.13s | COORD cur=MISSING_CUR_CAND
t=0.92s RFL-1 ADVANCE_SPRINT#1 -> ADVANCE_SPRINT#5 | distLeft=119 shift=44  age=0.30s | COORD cur=MISSING_CUR_CAND
t=0.92s HVY   ADVANCE_SUPPRESS#2 -> ADVANCE_SUPPRESS#2 | distLeft=170 shift=80 age=0.30s | COORD cur=MISSING_CUR_CAND
t=1.43s RFL-2 ADVANCE_SPRINT#2 -> ADVANCE_SPRINT#6 | distLeft=110 shift=83  age=0.52s | COORD cur=MISSING_CUR_CAND
t=2.47s RFL-2 ADVANCE_SPRINT#6 -> STANDBY#6        | distLeft=60  shift=154 age=1.03s | COORD cur=MISSING_CUR_CAND
t=2.98s RFL-2 STANDBY#6        -> STANDBY#0        | distLeft=63  shift=126 age=0.52s | COORD cur=MISSING_CUR_CAND
t=8.02s SCT   STANDBY#5        -> COVER_RELOAD#1   | distLeft=59  shift=175 age=0.38s | HARD_INT_2(open_hipfire_retreat)
t=8.73s SCT   STANDBY#1        -> COVER_RELOAD#1   | distLeft=93  shift=0   age=0.72s | HARD_INT_2(open_hipfire_retreat)
```

### 2. 真正的架构缺陷：无状态 0.5s 全量重算（缺少「执行承诺层」）
虽然项目已从 `if-else` 重构为 4 层边际效用架构，但 Layer 1（`updateTacticalCoordinator`，行 3552）对**移动中的队员依然是无状态的**：
1. 每 `0.5s` 抛弃移动队员的当前目的地，重新调用 `pickSealSlot` / `pickFlankSlot` / `pickStandbySlot`，且**每个意图只产出 1 个当下局部最优格**。
2. 由于温度场冷热边界（`thermalPeekSlots`）有 50+ 个密集网格点，队员往前走 `50px` 后，最优格很容易微调到 `45–80px` 外的另一个格（如 `(270,30) → (327,39)`）。
3. 此时 `candidates[]` 中**完全不包含原来的 `(270,30)`**，`candidates.find(matchesCur)` 返回 `undefined`（即 `MISSING_CUR_CAND`）。
4. 结果我们之前叠加的**所有 `baseInertia`、`leaseUntil`、以及 `+14/+18` 切换迟滞门槛，32 次里跳过 31 次、根本没机会执行**！
5. **为什么架枪位看起来稳、其他移动队员总乱绕？**
   - 站定对射的队员有专属候选 `ENGAGE_HOLD` 钉死在原地（且排在 `evalOrder` Tier 0），`curCand` 永远存在；
   - 所有移动中的队员（推进、移动架枪、移动待命）都没有专属的“完成当前移动”承诺机制，且易受顺序 `evalOrder` 变化引发的多米诺槽位抢夺。

### 3. 具体写法 Bug：`COVER_RELOAD` 未到掩体就被 `0.7s` 提前打断
在 `updateSoldier` 的 `COVER_RELOAD` 分支（约行 4110–4135）：
```js
if (e.reloadTimer <= 0 && e.suppression < 0.35 && simTime - t.startedAt > 0.7) {
  t.leaseUntil = 0;
  t.type = 'STANDBY';
```
当满弹队员（`reloadTimer === 0`）在开阔地撞见玩家，Hard Breakpoint #2 令其退回 175px 外的掩体（需跑约 `1.5s`）。但刚跑 `0.7s`、**人还在开阔地正中间（`!e.stationary`）**，上面条件就提前把他翻回 `STANDBY`；下一帧硬中断立刻再次触发，把他打回 `COVER_RELOAD` 甚至换一块掩体，造成空地反复折返。

---

## 二、为什么架枪与待命互换时还是会挤在一起？

实际互换逐帧轨迹（静态玩家 `(279, 62)` 场景）：
```text
SWAP t=5.68 RFL-1[484,43]->tuck[490,70] (outer=[509,32]) | CPT[541,76]->slot[484,43] | MIN_DIST=27px
   dt=0.13 RFL-1@(497,39) CPT@(530,79) d=52
   dt=0.33 RFL-1@(492,60) CPT@(522,74) d=34
   dt=0.53 RFL-1@(492,60) CPT@(522,61) d=29
   dt=0.73 RFL-1@(492,60) CPT@(518,50) d=28
   dt=0.93 RFL-1@(491,60) CPT@(516,49) d=27   <-- 两人贴身死锁长达 ~1.0 秒！
   dt=1.13 RFL-1@(489,61) CPT@(514,49) d=27
   dt=1.53 RFL-1@(486,62) CPT@(509,48) d=27
```

三个叠加原因（位于 `startReloadTask` 行 3776 及 `updateMovementBlackboard` 行 1255）：
1. **后退外摆方向没参考补位队友来向**：`outerStep` 仅按掩体法线盲推 `28px`，示例里 `RFL-1` 从 `[484,43]` 往 `[509,32]` 跨步，**正好迎面堵向从 `[541,76]` 赶来的 `CPT`**。
2. **退位停点卡在通道正中 + 零错峰同时启动**：`RFL-1` 直接停在 `tuck=[490,70]`（正好横在 `CPT → 枪位` 之间），且 `CPT` 在 `dt=0.0s` 立刻冲锋；运动黑板判定静止的 `RFL-1` 拥有路权（`!B.moving`），导致 `CPT` 被 `RFL-1` 挡在 `d=27px` 顶牛近 1 秒。
3. **缺少真正的「1 换 1 槽位互换」**：换弹者没有退回**待命队友刚腾出来的冷阴影待命位**，而是停在近处半路上，换完弹后又与补位者争夺退位空间。

---

## 三、彻底根治的三项架构与编排方案（下次开新会话直接执行）

### 方案 1：补齐架构层 —— Layer 1 ↔ Layer 2「移动承诺锁（Execution Commitment）」
遵循经典战术 AI 的 **Plan Commitment + Invalidation-Only Replan** 模式：
1. **移动期间锁定执行**：任何非静止的移动任务（`ADVANCE_SPRINT` / `ADVANCE_SUPPRESS` / 移动中的 `HOLD_ANGLE` / 移动中的 `STANDBY` / `RELIEF_TAKEOVER` / `COVER_RELOAD`），在到达目标（`stationary === true`）前，**协调器默认跳过重评**，仅当以下 4 类明确失效条件触发时才允许打断：
   - **目标已到达**（`stationary === true`）→ 恢复正常 2Hz 评估；
   - **目标物理失效**（目标掩体阴影 `safety === 0` 或 `temp > 0.36`、目标开火线被队友永久遮挡、目标槽位被更高优站定射手占用、待命搭档阵亡或离岗）；
   - **战场重大变化**（`belief` 坐标位移 `> 95px`、或推进中满足近距硬中断接敌条件）；
   - **异常兜底**（`_stuckRef.count >= 2` 拥堵卡死，或单次移动持续 `> 4.5s` 仍未抵达）。
2. **强制注入 `KEEP_CURRENT` 候选**：每当协调器对某名队员重评且其当前 `(task, slot)` 仍合法时，**强制往 `candidates[]` 注入一条精确绑定当前 `(task, slot)` 的候选**（不依赖 `pick*Slot` 重抽恰好抽中同一个格），从根源上把 `MISSING_CUR_CAND` 降为 **0**，让 `+14/+18` 迟滞门槛真正生效。

### 方案 2：修复 `COVER_RELOAD` 到达门控 + 短距过缝保护
1. `COVER_RELOAD` 退出条件改为：必须**真正抵达冷掩体**（`e.stationary === true` 或已身处安全冷阴影 `curTemp <= 0.28 && rayHitsCover(threat, e)`）且 `reloadTimer <= 0 && suppression < 0.35`（另加 `3.5s` 超时兜底），彻底消灭空地 `0.7s` 循环折返。
2. 移动中的 `STANDBY` / `ADVANCE_SPRINT` 若距目标冷掩体只剩 `< 110px` 且刚穿过窄视线缝隙（露头 `< 0.45s`），允许冲完最后几步进目标冷掩体，不再半路急刹向反方向狂奔 175px。

### 方案 3：两阶段不撞人「1 换 1」补位编排
严格按实战动作顺序实现：
1. **1 换 1 目标互换**：打空弹匣的架枪手 `e` 若有同掩体待命搭档 `relief`，`e` 的退位换弹目标直接设为 **`relief` 刚腾出的冷阴影待命位**（校验仍安全，否则兜底 `e.retreatPlan`）；换完弹后 `e` 就地自然转为 `STANDBY(partnerId = relief.id)`，不抢路、不乱找新位。
2. **异侧避让弧线**：计算 `relief → vacatedSlot` 进场向量及其两侧法线，选择**远离 `relief` 进场通道且可行走的一侧**作为 `e` 的第一步避让点，使 `e` 先从枪位退开并绕过 `relief` 侧面退回待命位，全程不横穿 `relief → vacatedSlot` 通道。
3. **错峰进场 + 互换路权**：
   - `e` 在 `dt=0` 立即高速（`1.2x`）退让；
   - `relief` 短暂错峰等待 `0.22s`（或 `e` 离开 `vacatedSlot` 达 `>= 22px` 后立刻提前启动），沿直道进占枪位；
   - 互换期间记录 `swapPartnerId`，在 `updateMovementBlackboard` 中强制赋予**补位者 `relief` 对换弹者 `e` 的绝对优先路权**，换弹者主动侧让避开，彻底杜绝 `d=27px` 顶牛死锁。
