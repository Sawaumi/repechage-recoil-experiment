# Handoff — 2026-12-11 · 假人布娃娃靶子（双血条 / 击晕指数回归 / PID 回正 / 分部位着甲）

> **重要分支约束**：本系列改动仅在 **`hit-marker`** 分支推进，**不要合并或推送到 `main`**（`main` 为 GitHub Pages 线上发布分支）。

---

## 1. 当前基线与进度（已完成）

- **当前分支**：`hit-marker`（远端已同步 `origin/hit-marker`）
- **最新功能提交**：`42dfabf` — `feat: add COD-style dynamic hitmarker, DSP hit audio, and target kinetics/HP loop`
- **已完成并验证通过的能力**（[`index.html`](../index.html) & [`guidelines/design.md`](../guidelines/design.md)）：
  1. **动态非线性弹性 SVG Hitmarker**：支持连发逐发重触发脉冲、普通白 X、护甲青蓝 X + 破甲碎盾微标（`#armor-break-badge`）、爆头双层嵌套 X（Double-X）、击杀鲜红加粗 X 与长滞留。
  2. **COD 级命中音效 DSP 与枪声微避让**：新增 `shotBusGain` + `duckShotBus()`（命中瞬间微压枪声让瞬态刺穿）、单复音防糊截断（`chokePreviousHitVoice`）、`MW 现代厚重` / `Classic 经典干脆` 双音色风格、护甲/破甲音、击杀确认音（低频落槌 + 清脆上扬双音）、钢靶倒地 3D 闷响（`playTargetFallSound`）。
  3. **钢靶受击动力学与 HP/护甲/击倒闭环**：钢靶底轴铰链 `pivotGroup` + 头部独立铰链 `headPivot`，偏心扭转 + 后仰冲量 + 平滑受击高光 + 90° 倒地与弹簧复位。
  4. **极简靶场 HUD**：`#kill-banner`（击杀/TTK/破甲短提示）与克制的 `#kill-vignette` + `killFovPulse` 击杀微脉冲。
  5. **调参面板**：`Audio` 新增命中音色与避让控件，`Impact` 新增 `COD 命中反馈与靶标状态` 子文件夹。
- **未开始（本 Handoff 交接任务）**：射击场人形布娃娃假人靶子（以下第 2 节全部设计决策已与用户逐项对齐，可直接进入实现）。

---

## 2. 已对齐的完整设计规范（Next Milestone）

### 2.1 3D 模型与骨骼驱动
- **主模型**：下载 Three.js 官方仓库免费 rigged 低面写实比例模型 **`Xbot.glb`** 到仓库根目录（与 `gun.glb` 同级）：
  - 来源：`https://raw.githubusercontent.com/mrdoob/three.js/master/examples/models/gltf/Xbot.glb`
  - 使用现有 `GLTFLoader` 加载并克隆 3 份（`SkeletonUtils.clone` 或各自独立 instantiate / 加载，避免共享骨骼矩阵冲突）。
- **驱动方式**：由 `cannon-es` 物理刚体每帧实时驱动 `Xbot.glb` 的对应骨骼姿态（骨盆、脊柱/胸腔、头、左右上臂/前臂、左右大腿/小腿）。
- **自动回退**：在 `Xbot.glb` 加载中或加载失败时，自动渲染程序化低面写实比例关节假人（胶囊/圆角盒体直接绑定在刚体上），保证无报错且核心玩法立即可用。

### 2.2 物理引擎与 Active Ragdoll PID 回正
- **依赖引入**：在 `index.html` 的 `<script type="importmap">` 中新增轻量纯 JS 刚体引擎 **`cannon-es`**（从 unpkg CDN 加载，例如 `https://unpkg.com/cannon-es@0.20.0/dist/cannon-es.js`），严格保持**单文件、无构建步骤**不变量。
- **简单人体刚体骨骼（11 块刚体）**：
  - `pelvis`（骨盆，根节点）
  - `torso`（躯干/胸腔）
  - `head`（头部）
  - `upperArmL` / `lowerArmL` / `upperArmR` / `lowerArmR`（上肢）
  - `upperLegL` / `lowerLegL` / `upperLegR` / `lowerLegR`（下肢）
  - 关节约束：使用 `CANNON.ConeTwistConstraint` 连接相邻骨骼并设置符合人体解剖学的摆动与扭转角度上限；添加无限地面平面（`y = 0`）碰撞与合理阻尼/摩擦。
- **受击冲量**：
  - 命中假人某部位刚体时，根据**本次实际伤害量**计算冲量大小（可调冲量系数），调用 `body.applyImpulse(impulseVec, hitLocalOrWorldPoint)` 产生真实的部位击退与偏心旋转力矩。
- **Active Ragdoll PID 回正**：
  - **常态（未击晕、未击杀）**：
    - 对骨盆施加直立姿态 PID 扭矩 + 回到初始站立位置 `(homeX, homeY, homeZ)` 的水平/垂直弹簧阻尼力，使假人受击歪斜后主动恢复平衡。
    - 对躯干、头部、四肢刚体施加相对目标站立姿态的局部旋转 PID 扭矩（$T = K_p \cdot e + K_i \cdot \int e\,dt - K_d \cdot \omega$，积分项做抗饱和 clamp）。
  - **击晕 / 击杀状态**：立即将 PID 增益切换为 `0`（或极低残余阻尼），假人瞬间失去肌肉张力进入纯布娃娃自然倒地。
  - **起身恢复**：击晕计时结束时，平滑拉升 PID 增益与骨盆起身力（约 `0.35s` 过渡），让假人从倒地姿态自然拉起回正。

### 2.3 靶场布局
- 在正前方近/中距离新增 **3 个假人靶位**（避开中央 `(0, 1.16, -9.5)` 的枪模展示台），例如：
  - 左近：`(-3.6, 0, -11)`
  - 右近：`(3.6, 0, -11)`
  - 中远：`(0, 0, -18)`
- **与现有钢靶共存**：保留现有 5 个静态钢靶与 4 个移动钢靶；在调参面板提供「显示现有钢靶」开关，方便用户对比或聚焦假人测试。

### 2.4 双血条、部位伤害倍率与着甲系统
每个假人拥有独立双槽：**生命值（HP，默认 `100`）** 与 **体力值（Stamina，默认 `100`）**。

#### 部位伤害倍率表
| 部位 (`hitZone`) | 对应骨骼 | 生命伤害倍率 | 体力伤害倍率 |
| :--- | :--- | :---: | :---: |
| **头部 (`head`)** | `head` | `1.5` | `1.5` |
| **身体 (`body`)** | `pelvis` / `torso` | `1.0` | `0.65` |
| **上肢 (`upperLimb`)** | `upperArmL/R` / `lowerArmL/R` | `0.65` | `0.85` |
| **下肢 (`lowerLimb`)** | `upperLegL/R` / `lowerLegL/R` | `0.85` | `1.8` |

#### 着甲等级与减伤表（四部位独立可调，常驻减伤不打碎）
| 护甲等级 | 生命伤害减伤 | 实际生命承伤 | 体力伤害减伤 | 实际体力承伤 | 3D 护甲块视觉区分 |
| :---: | :---: | :---: | :---: | :---: | :--- |
| **0 级（无甲）** | `0%` | `100%` | `0%` | `100%` | 隐藏 |
| **1 级甲** | `20%` | `80%` | `5%` | `95%` | 浅灰蓝轻甲片 |
| **2 级甲** | `35%` | `65%` | `15%` | `85%` | 战术深青/橄榄中甲 |
| **3 级甲** | `65%` | `35%` | `35%` | `65%` | 深炭黑重甲 + 高亮饰边 |

- **调参逐步开关**：四个部位（`dummyArmorHead` / `dummyArmorBody` / `dummyArmorUpperLimb` / `dummyArmorLowerLimb`）各自可在面板独立选择 `0 / 1 / 2 / 3` 级，切换后实时在假人对应骨骼上显示/隐藏并更新对应色阶的 3D 护甲块。
- **最终伤害公式**：
  - `finalHpDmg = baseDmg * hpZoneMult * (1 - hpArmorReduction)`
  - `finalStaminaDmg = baseStaminaDmg * staminaZoneMult * (1 - staminaArmorReduction)`
- **体力恢复**：未受到任何伤害超过 `dummyStaminaRegenDelayMs`（默认 `1800ms`）后，体力值以 `dummyStaminaRegenRate`（默认 `65/s`）快速恢复至满值。

### 2.5 击晕（双重指数回归防无限晕）与击杀退场
- **击晕触发（Stamina <= 0 且 HP > 0）**：
  - 进入 `stunned` 状态，关闭 PID 进入布娃娃状态；期间**继续正常受到生命伤害与受击冲量**（若 HP 归零则直接转入 `dead` 击杀状态）。
  - **基础时长（含连续击晕抗性指数衰减）**：
    - 首次击晕时长 = `dummyStunBaseMs`（默认 `1800ms`）。
    - 短时间内再次被打晕时，按连续击晕次数 $c$ 指数衰减：$t_{\text{base}}(c) = \max(t_{\min},\; t_{\text{base}} \cdot e^{-k_{\text{chain}} \cdot c})$（脱战/不受伤一段时间后 $c$ 归零）。
  - **晕中继续命中延长（受击次数指数衰减）**：
    - 击晕状态下每被命中一次，延长剩余击晕时间 $\Delta t = t_{\text{ext}} \cdot e^{-k_{\text{hit}} \cdot n}$（如 $t_{\text{ext}} = 600\text{ms}$，$k_{\text{hit}} = 0.45$，$n = 0, 1, 2, \dots$），连续射击几发后增量迅速趋近于 0，确保**不会无限被击晕**。
  - **强制起身**：击晕倒计时归零后，强制切换回 `recovering -> alive` 状态，激活 PID 拉起站立并瞬间将体力恢复至满值。
- **击杀退场（HP <= 0）**：
  - 进入 `dead` 状态，关闭 PID 进入纯布娃娃倒地，倒地持续约 `1200ms` 后开始高频闪烁退场（约 `800ms`），闪烁结束后瞬间重置回初始站立位置、清空速度/角速度、恢复满生命值与满体力值。

### 2.6 双血条 UI 与现有 COD 命中反馈联动
- **双血条 UI**：3 个假人头顶均使用 **HTML/CSS 屏幕投影双血条**（每帧取假人头部世界坐标上方 `+0.38m` 投影到视口坐标，视锥外自动隐藏），同时锐利显示：
  - 上层：红色生命条（带白色延迟掉血拖尾）
  - 下层：琥珀黄/青色体力条（带白色延迟消耗拖尾）
  - 击晕状态：顶部浮现 `STUNNED` 徽章与剩余晕眩进度条；着甲状态可在条旁极简展示各部位甲级小点（可选）。
- **现有 COD 反馈复用**：
  - 命中着甲部位（`armorLevel > 0`）→ 触发青蓝 Hitmarker + 护甲音（爆头仍叠加双层 X 与爆头音）。
  - 击晕瞬间 → 在 `#kill-banner` 弹出青黄色 `STUNNED` 提示并播放短促钝击提示音。
  - 击杀瞬间 → 复用 `showHitmarker({ isKill: true, ... })`、`playHitSound({ isKill: true, ... })`、`triggerKillPulse()` 与 `#kill-banner`（`ELIMINATED / HEADSHOT KILL · XXms · N HITS`）。

---

## 3. 代码接驳点索引（`index.html`）

换设备继续开发时，重点关注 [`index.html`](../index.html) 以下位置：
1. **`<script type="importmap">`**（文件顶部）：新增 `"cannon-es"` 映射（以及如需克隆蒙皮网格，引入 `three/addons/utils/SkeletonUtils.js`）。
2. **`DEFAULT_CONFIG`**（约 550–675 行）：新增假人配置块（建议归入 `DEFAULT_CONFIG.dummy` 或 `DEFAULT_CONFIG.impact`，注意检查 `mergeSavedConfig` 与 `tools/sync-defaults.mjs` 的结构兼容性）。
3. **靶标与射线碰撞**：
   - 现有钢靶创建位于 `createTarget`（约 2310 行）；假人命中检测网格需加入 `collidables` 并挂 `userData = { isTarget: true, isDummy: true, isHead: zone === 'head', surface: armorLevel > 0 ? 'target' : 'flesh', dummyEntry, hitZone, cannonBody }`。
   - `hitscan()`（约 8500 行附近）：在 `if (ud && ud.isTarget)` 与跳弹二次命中分支中分流 `if (ud.isDummy) { ... } else { ... }`，即可同时兼容钢靶与假人。
4. **主循环 `animate(dt)`**（约 9180 行附近）：在 `updateTargets(dt)` 后加入 `updateDummies(dt)`（驱动 `cannonWorld.step`、PID 扭矩、骨骼同步、击晕/击杀状态机与屏幕投影双血条）。
5. **调参面板 `lil-gui`**：新增 `Dummy (布娃娃假人)` 文件夹，集中放置钢靶显隐、四部位护甲等级（0/1/2/3）、基础生命/体力/伤害、冲量倍率、PID 刚度/阻尼、击晕基础时长与指数衰减参数、体力恢复参数以及「立即重置全部假人」按钮。
6. **文档同步**：实现完成后务必同步更新 [`guidelines/design.md`](../guidelines/design.md)（唯一设计事实）并在本地 HTTP 服务器验证。

---

## 4. 新设备恢复开发步骤

```bash
git fetch origin
git switch hit-marker
git pull --rebase origin hit-marker

# 启动本地验证服务器（不要用 file://）
python -m http.server 8000
```

浏览器访问 `http://localhost:8000/` 确认 `hit-marker` 基线正常后，即可按第 2 节规范开始下载 `Xbot.glb` 并实现布娃娃假人靶子。
