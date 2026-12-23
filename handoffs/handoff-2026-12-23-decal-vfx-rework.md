# Handoff — 护甲弹痕（Decal）与受击/破坏特效双系统重做（2026-12-23）

> 本文档供下次会话直接续接，避免重复排查或重复沟通已敲定规则。

---

## 1. 分支与 Git 状态

- **`main` 分支**：已将此前未提交的 11 个工作区改动提交并推送至 `origin/main`（commit `e7d0982`：`新增玩家疾跑/独立蹲起手感与实战 AI 护甲重量、视野与掩体运动系统`）。
- **当前分支**：`decal-rework`（从 `e7d0982` 切出）。
- **提交状态**：本轮重做的全部改动均在**本地工作区（未 commit、未 push）**。

### 文件变更清单

- **修改（10 个）**：
  - `armorTextures.js` — 重构为 5 类静态 PBR 护甲弹痕贴图 + 预加载 + T5 推土机材质特例映射（移除 `wearMap` / `damageStage`）
  - `plateDamage.js` — 移除 `wearGeometry` / `setWear` 整片磨损逻辑，按 `hitState`（`BLOCKED` / `PENETRATE`）和 `broken` 投射对应贴花，保留 16 槽逐片 FIFO（破甲孔锁定）
  - `armorFragments.js` — 移除 `brokenShells` / `plate.wear` 引用，保持碎甲同步裁切贴花
  - `rangeArmor.js` — `equipArmor` 为每片甲写入 `suit` 与 `materialGroup`（走 `resolveArmorMaterial`）
  - `decals.js` — 对象池扩至 140 槽；新增固定尺寸金属升温余热 `spawnMetalHeat()`、素体血孔 `spawnFleshDecal()`、64 槽环境血渍喷溅 `spawnBloodSplatter()`
  - `impacts.js` — 扩容为 **320 火花 + 240 碎屑/布条/纤维丝/血滴/血块 + 96 粉尘/血雾 + 28 闪光**；实现分材质命中特效、破甲额外爆发与血迹/部位破坏粒子；靶场钢靶同步升级为高密度写实弹跳金属火花
  - `ragdoll.js` — `applyDummyHit` 传入 `markPlate(plate, contact, state, plateBroken)`，记录并返回 `plateEvents` 与 `fleshEvent`（含 `isHeadShatter` / `isLimbBreak`），尸体系同样保留视觉事件；`clearDummyAttachedHoles` 同步清理余热状态
  - `aim.js` — 直击与跳弹二次命中均解耦：假人先 `applyDummyHit` 结算再调用 `dispatchDummyVisuals`，环境/钢靶继续走 `spawnHole` + `spawnImpactVfx`
  - `main.js` — 初始化阶段调用 `preloadArmorDecals()`
  - `guidelines/design.md` — §9 已同步更新为双系统架构说明
- **新增**：
  - `textures/decals/`（共 **43 个 PNG**：20 组护甲 Albedo `512×512` RGBA + 20 组 Normal `256×256` RGB + `flesh_hole_01_albedo.png` + `blood_splat_01..02_albedo.png`）
  - `tools/process-decals.py`（一键生成/处理 43 个 PNG 与审核对比拼板的 Python 脚本，依赖 PIL + numpy）

---

## 2. 已敲定的设计规则（已确认，无需重问）

1. **双系统彻底解耦**：表面弹痕（Decal）与瞬时受击/破坏特效（Impact & Break VFX）分拆。假人命中在 `ragdoll.applyDummyHit()` 结算后再分别派发。
2. **五类护甲材质映射（含特例）**：
   - `MAT_KEVLAR`：1 级纯凯夫拉软甲（含基层护甲、贴脸面具）
   - `MAT_METAL`：2 级金属板
   - `MAT_CERAMIC`：3 级陶瓷片
   - `MAT_ALLOY`：4 级合金板
   - `MAT_COMPOSITE`：5 级高强度复合纤维
   - **T5 推土机特例**：头盔走 **`MAT_ALLOY`（合金板）**，身体外甲（含 4.5 级外板/护甲）走 **`MAT_COMPOSITE`（高强度复合纤维）**
   - **亚克力面罩**：`MAT_VISOR` 保持独立 `visorDamage.js` 蛛网裂纹扩散与变形脱落，命中/破甲新增冰白/浅青玻璃碎片与少量金属火光
3. **取舍**：
   - 废弃 `wearMap` 整片磨损粗裂纹贴图
   - 暂时保留原有护甲受击青蓝闪烁（`flashPlates`）
4. **击穿 vs 未击穿贴花**：
   - `BLOCKED`（未击穿）→ `blk_01`（浅凹痕 / 外部氧化圈 / 划痕 / 浅微裂，无深黑穿孔，法线深度约 `0.3×`）
   - `PARTIAL` / `PENETRATE`（击穿 / 部分击穿）→ 从 `pen_01..03` 三张完整破口变体中随机抽取
   - Lv1 凯夫拉已按反馈收紧中心孔洞与焦灼边，增加不规则撕裂纤维
5. **金属局部余热升温**：
   - 仅作用于 `MAT_METAL`、`MAT_ALLOY`（含 T5 头盔）与靶场钢靶
   - **已移除光晕随命中变大**，尺寸始终固定为 `decalGlowSize`
   - 同部位 `baseSize × 0.48` 半径内连续命中原地叠加温度值（单发 `tempStep = 0.30`，上限 `1.0`）
   - 色温沿 **无色（`#000000`, α=0） → 黑红（`#3d0502`） → 深炽红（`#b81404`） → 亮红橙（`#f04208`） → 亮光橘红（`#ff7e1f`）** 渐变升温，按 `decalGlowDurationMs × 2.4` 平滑冷却
6. **特效与血迹规则**：
   - 金属类（Lv2 / Lv4 / T5 头盔 / 钢靶）：参考《原子之心 / The CUBE》，使用高密度写实弹跳火花（启用 `TRACER_LAYER` 轻微泛光、白热→金橙→暗红冷却、地面反弹）+ 金属反光碎屑
   - Lv1 凯夫拉：未击穿仅出布料纤维碎屑与灰尘，**不出任何血迹**
   - Lv3 陶瓷片：深灰包布碎屑 + 白色陶瓷碎屑 + 浓郁白粉尘云
   - Lv5 复合纤维（T5 身体）：偏硬质纤维丝与刺片 + 少量锐利摩擦火花 + 深灰粉尘
   - **血迹（不分护甲类型）**：只要伤害到素体（直击、击穿或部分击穿），均叠加动脉血雾 + 双向高速血滴拉丝 + 重力血块粒子，在素体留湿润血孔 Decal，并沿弹道与向下地面方向在 `3.5m` 内向墙体/掩体/地面喷溅血渍
   - **断肢与爆头**：暂不血肉化，保留原有外壳碎块（`scatterDummyShell`），叠加高密度血雾/血滴/血块爆发
   - **破甲**：保留原有 `splitArmor` 实体碎块切分，额外叠加对应材质的 `spawnArmorBreakVfx` 破烂粒子爆发

---

## 3. 23 组贴图资产溯源（重要：配额 429 后可热替换清单）

生成期间图像生成接口在完成 Wave 1（Lv1 凯夫拉 3 张击穿版）后触发 **HTTP 429 配额上限（当时提示约 2 小时后重置）**。为不阻塞验收，16 张缺失图暂由 AI 原图派生或程序化合成。**所有文件名已固定，配额恢复后可零代码改动热替换。**

| 类别 | 数量 | 资产名 | 当前来源 |
|---|---:|---|---|
| **AI 直出原图** | 7 | `lv1_kevlar_pen_01..03`、`lv2_metal_pen_01`、`lv3_ceramic_pen_01`、`lv4_alloy_pen_01`、`lv5_composite_pen_01` | 原图在 `C:\Users\Administrator\.gemini\antigravity\brain\85fe2766-0fb7-4e91-8c93-8afac50461c8\`（`lv1_kevlar_pen_01..03_*.jpg` 与 `decal_lv2..lv5_*.png`） |
| **原图派生未击穿版** | 5 | `lv1_kevlar_blk_01`、`lv2_metal_blk_01`、`lv3_ceramic_blk_01`、`lv4_alloy_blk_01`、`lv5_composite_blk_01` | 由各自 `pen_01` 去除深黑穿孔、填充浅凹痕/微裂/划痕并保留外围氧化圈与纤维 |
| **原图派生击穿变体** | 8 | `lv2_metal_pen_02..03`、`lv3_ceramic_pen_02..03`、`lv4_alloy_pen_02..03`、`lv5_composite_pen_02..03` | 由各自 `pen_01` 经极坐标/域变形 + 镜像旋转 + 轻微色调偏移生成 |
| **程序化有机合成** | 3 | `flesh_hole_01`、`blood_splat_01..02` | `tools/process-decals.py` 内生成的湿润血孔与动脉喷溅血渍 |

- 对比拼板预览：`C:\Users\Administrator\.gemini\antigravity\brain\85fe2766-0fb7-4e91-8c93-8afac50461c8\decal_processed_sheet.png`
- 替换方式：将新生成的 AI 原图加入 `tools/process-decals.py` 的 `AI_SOURCES`（并跳过对应的派生分支），重跑 `python tools/process-decals.py` 即可重新生成带平滑 Alpha 与法线的正式 PNG。

---

## 4. 已完成验证

- 语法检查：9 个改动 JS 文件均通过 `node --check`。
- 单元测试：`node tools/test-armor.mjs` 通过（`TC-01–10, config, boundaries, ray paths and incidence passed`）。
- 浏览器实机加载（`http://127.0.0.1:8042/`，当时已有 dev-server 在监听 `8042` 端口）：
  - 50/50 网络请求 `HTTP 200 OK`，包含全部 **43 个 `textures/decals/*.png`** 无 404；
  - 默认预设为 `AR (JE)`，按 `G` 切换假人模式后枪模、靶场、5 个着甲假人与调参面板渲染正常；
  - 初始化无 JS / Three.js 报错（仅内嵌 webview 禁用 Pointer Lock 导致点击画布出现预期的 `WrongDocumentError`）；
  - 实机截图：`C:\Users\Administrator\.gemini\antigravity\brain\85fe2766-0fb7-4e91-8c93-8afac50461c8\browser_evidence\1a5ebf30-bb3f-4be1-8061-2fb3a3773702\final_step_10.png`。

---

## 5. 下次继续的待办事项（Next Steps）

1. **人工打靶手感验收**：在本地 `http://127.0.0.1:8042/`（若服务未起则执行 `node tools/dev-server.mjs 8042`）按 `G` 切到假人模式，重点检查：
   - 5 类材质弹痕在不同护甲底色上的边缘融合与法线凹凸；
   - 未击穿（`BLOCKED`）vs 击穿（`PENETRATE`）的视觉区分度；
   - 金属类（Lv2 / Lv4 / T5 头盔 / 钢靶）连续命中同一点的原地升温红光节奏（无色→黑红→亮橘红）；
   - 金属火花密度、亮度、Bloom 泛光是否过曝或仍偏弱；
   - 陶瓷白粉尘/碎屑、Lv1 凯夫拉布条纤维、Lv5 复合纤维丝+少量火花、亚克力玻璃碎片；
   - 击穿/直击素体后的血雾、血滴、血块、血孔 Decal、墙面/地面喷溅血渍与断肢/爆头爆发力度；
   - 连续扫射与多人偶场景下的帧率表现。
2. **按反馈微调参数**：
   - 特效力度/密度/长度/泛光：`impacts.js`（`emitMetalSparksPreset`、`spawnArmorImpactVfx`、`spawnArmorBreakVfx`、`spawnBloodVfx`）。
   - 余热升温步长与冷却：`decals.js`（`tempStep = 0.30`、`mergeRadius = baseSize * 0.48`、`coolRate = 1 / Math.max(0.35, duration * 2.4)`）。
   - 血渍喷溅数量与距离：`decals.js`（`splatRaycaster.far = 3.5`、`BLOOD_SPLAT_MAX = 64`）。
3. **补齐 AI 原图（可选，配额重置后）**：若用户觉得上述 16 张派生/合成图（尤其是 5 张 `blk_01` 或 `blood_splat_01..02`、`flesh_hole_01`）值得换成 AI 直出，直接生成后经 `tools/process-decals.py` 处理覆盖即可。
4. **提交与收尾**：验收满意后在 `decal-rework` 分支提交（并确认是否需要合并回 `main` 或 push，**未经明确要求不 push**）。
