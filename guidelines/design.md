# design.md — 当前实现设计（唯一事实）

> **维护规则**：本文件是唯一设计事实；改动行为、参数、默认值或交互时同步更新对应章节，推送前核对 §15 清单。
> **阅读导航**：文件较长，按需跳转章节（默认 JSON 与预设覆盖表在 `defaults.md`）：
> - §1 运行约束 · §2 默认值/存储/预设（§2.2 localStorage）
> - §3 渲染与相机 · §4 输入 · §5 移动 · §6 后坐力 · §7 枪模与全息瞄具 · §8 Viewmodel 后座与扰动
> - §9 Hitscan/命中反馈 · §10 场景 · §11 音效 · §12 HUD · §13 调参面板 · §14 已知取舍 · §15 推送前清单

---

## 1. 运行与交付约束

- 单文件应用：HTML / CSS / `<script type="module">` 全部在 `index.html`；无构建步骤、无包管理器、无测试套件。本地静态资源：`gun.glb`（M4 + EOTech 枪模）、`audio/`（开火 / 枪机 / 弹壳 / 命中音效，来源见 `audio/CREDITS.md`）。
- 依赖通过 importmap 从 unpkg 加载，运行时需联网：`three@0.160.0`（含 `three/addons/`）、`lil-gui@0.19.2`、`cannon-es@0.20.0`。
- Windows 双击 `host.bat` 在本机 8020 端口启动静态服务器。本地验证与 GitHub Pages 部署步骤见 `README.md`。

---

## 2. 默认值系统

- `DEFAULT_CONFIG` 是 **AR (JE)** 预设的出厂默认值；`FACTORY_PRESETS` 是六个手感预设的出厂值（其余五个以 `DEFAULT_CONFIG` 为底，覆盖各自差异，见 2.3）。
- `CONFIG = structuredClone(DEFAULT_CONFIG)` 是**当前预设**的运行时配置；渲染、物理、弹道全部直接读写 `CONFIG`。
- 调参面板顶部有预设下拉：`AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)`，**开屏默认 `AR (JE)`**。
- 切换预设：先把当前 `CONFIG` 快照存回原预设，再把目标预设深拷贝进 `CONFIG`，刷新全部控制器、全息外圈距离与曲线编辑器；切换本身也立即保存。
- 调参面板直接读写 `CONFIG`；任一控件或曲线变化都会实时存回当前预设（内存），本地开发同时写入 `localStorage`。
- **本地持久化（仅本地开发）**：`localhost` / `127.0.0.1` / `::1` 下，任一控件变化即写入 `localStorage`，下次启动恢复各预设参数；但**开屏固定选中 `DEFAULT_PRESET`（AR (JE)）**，不恢复上次选中项。六套预设的假人倍率均为 1。旧单配置与未标记 `humanRig` 的 AR (JE) 快照中，原出厂倍率 1.2 迁移到 1，保存后尊重自定义值。旧本地快照首次载入时开启爆头音、关闭击杀音，保存后尊重后续开关选择。
- **线上 Pages**：不读取也不写入 `localStorage`，并会清除已有 key；刷新后始终回到开屏默认 `AR (JE)` 与其余出厂预设。
- 同步默认值到源码与本文件 §2.1 / §2.3 使用 `node tools/sync-defaults.mjs`（用法见 `README.md` 或 `--help`）。
- **Reset Preset**：只把**当前预设**恢复为其出厂值；本地开发时同时覆盖写入本地存储。
- 面板底部按钮：`Reset Preset`、`Copy Config JSON`、`Export All Presets`、`Sync Defaults`（仅本地 `localhost` / `127.0.0.1` 显示；通过 `tools/dev-server.mjs` 的 `POST /api/sync-defaults` 一键写回并校验 `config.js` 与 `guidelines/defaults.md`，服务不支持时自动降级下载 JSON）、`Download All Presets`、`Import All Presets`（导入 `{ version, active, presets }` 完整 JSON，覆盖六个预设并应用其中的 `active`；剪贴板失败时回退到 textarea + `execCommand`）。`Download All Presets` 直接下载 `repechage-presets-<timestamp>.json`，提示当前预设名和下载文件名。离线/批量同步也可双击根目录 `sync-defaults.bat`（支持拖入指定 JSON）。

### 2.1 默认配置

`AR (JE)` 完整默认 JSON 见 `guidelines/defaults.md` §2.1（由同步脚本维护）。

### 2.2 本地存储（仅本地开发）

- 启用条件：`location.hostname` 为 `localhost` / `127.0.0.1` / `::1`；其他 host（含 GitHub Pages）直接跳过读写，并清除已有 key。
- 主 KEY：`repechage.presets.v1`，内容为：

```json
{
  "version": 1,
  "active": "AR (JE)",
  "presets": {
    "AK (CS)": { "...": "完整 CONFIG" },
    "AR (COD)": { "...": "完整 CONFIG" },
    "AR (JE)": { "...": "完整 CONFIG" },
    "SMG (TTF2)": { "...": "完整 CONFIG" },
    "SMG (DL)": { "...": "完整 CONFIG" },
    "SG (DL)": { "...": "完整 CONFIG" }
  }
}
```

- 旧 KEY `repechage.config.v1`（上一版单配置）仅用于迁移：启动时先按旧规则合并进 `CONFIG`，再把它作为 `AR (JE)` 的初始值；首次保存预设后删除旧 key。
- 启动顺序：`CONFIG = structuredClone(DEFAULT_CONFIG)` → 读取旧 key 合并 → 建立六个出厂预设（旧 `CONFIG` 作为 `AR (JE)` 种子）→ 若存在 `repechage.presets.v1`，逐预设合并 → **无论存储里的 `active` 是什么，当前选中固定为 `DEFAULT_PRESET`（AR (JE)）**，并把该预设深拷贝进 `CONFIG`。
- 合并规则（逐预设）：
  - 只接受 `DEFAULT_CONFIG` 中已存在的键，未知键忽略；
  - 类型必须与默认值一致（number / boolean / string）；
  - number 必须是有限值；
  - `adsMode` 只接受 `hold` / `toggle`；
  - `slowStartMode` / `vmPosTailMode` / `vmRotTailMode` 只接受 `fastEnd` / `fastTimer` / `fastRatio`；
  - `soundPack` 只接受 `sonniss_hk416` / `snake_556`；
  - `vertCurve` / `horizCurve` 逐点校验并按新范围钳制；
  - 缺少的预设键回退出厂值；解析失败、存储不可用（隐私模式等）时静默回退。
- 保存时机：本地开发下，所有值控件（滑块 / 复选框 / 下拉）、曲线拖拽/增删与预设切换都会立即：
  1. 把当前 `CONFIG` 快照存回 `PRESETS[active]`；
  2. 写入完整 `{ version, active, presets }`；
  3. 删除旧 `repechage.config.v1`。
- `Reset Preset` 也会写入。
- 线上部署不持久化，因此刷新/重新访问都会使用本次上传的默认参数与出厂预设。

### 2.3 手感预设

- 预设顺序：`AK (CS)`、`AR (COD)`、`AR (JE)`、`SMG (TTF2)`、`SMG (DL)`、`SG (DL)`；开屏默认 `AR (JE)`。
- 其余五套以 `AR (JE)` 为底覆盖差异，完整覆盖表见 `guidelines/defaults.md` §2.3；未列出字段继承 AR (JE)，曲线为完整替换。
- 切换预设保留各自调参（内存 + 本地存储）；`Reset Preset` 只重置当前预设；线上不持久化。

---

## 3. 渲染与相机层级

- `THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' })`；`pixelRatio = min(devicePixelRatio, 2)`；ACES Filmic，`exposure = 1.05`；`autoClear = false`，手动分两 pass 渲染。
- 世界相机：`PerspectiveCamera(hipFov, aspect, 0.02, 200)`。
- 枪模相机：`PerspectiveCamera(viewmodelFov, aspect, 0.02, 200)`，与主相机同位置/朝向，但使用独立 FOV；只渲染 `VIEWMODEL_LAYER`（layer 1）。
- 层级：

```text
scene
└─ yawObject          水平旋转 + 玩家世界坐标
   └─ pitchObject     俯仰
      ├─ camera       世界相机（layer 0，rotation.z 平移微倾、fov）
      │  └─ viewmodelRoot   枪模根节点（整体旋转扰动，layer 1）
      │     └─ gun            枪模根（位置 / 旋转 / 计时弹簧；内含 gun.glb）
      └─ viewmodelCamera   枪模相机（layer 1，viewmodelFov）
```

- 世界对象与灯光默认 layer 0；枪模所有子节点 layer 1，灯光同时启用 layer 1；枪口光额外保留 layer 0 照亮环境。
- 渲染顺序：
  1. `renderer.clear()`；
  2. `renderer.render(scene, camera)` 渲染世界（layer 0）；
  3. 暂时把 `scene.background` 设为 `null`，`renderer.clear(false, true, true)` 清深度/模板；
  4. `renderer.render(scene, viewmodelCamera)` 渲染枪模（layer 1），独立 FOV 叠在世界之上；
  5. 恢复 `scene.background`。
- 全息准星的屏幕位置使用 `viewmodelCamera` 投影；实际弹着点仍由世界相机射线计算，再换算到枪模相机的 NDC。
- 玩家出生：`(0, standHeight, 6)`。
- 主循环：`requestAnimationFrame`，`dt = min((now - lastTime) / 1000, 0.05)`；先 `update(dt)`，再按上面的两 pass 渲染。

---

## 4. 输入

- 锁定鼠标后开始交战，**G**（或底部按钮 / 调参面板「场景模式」）切换**实战模式 / 假人模式**，**V** 切换无敌观察（敌人照常行动，显示视野内未被掩体遮挡的敌人状态），**M** 开关左下小队战术小地图。Esc 暂停敌人的决策、射击与玩家生命计时，物理与靶场特效继续运行。
- 按 **B** 或点击底部「靶位配装」打开换装面板，解锁后也可直接点击场内标牌选择靶位。B 或 Esc 关闭，点击画布重新锁定。
- Pointer Lock：点击画布调用 `requestPointerLock({ unadjustedMovement: true })`，失败降级为无参调用；点击调参面板不触发。
- 按键：`W/A/S/D` 移动，`Shift` 按住疾跑（仅向前移动且非下蹲/开镜/开火时生效），`ControlLeft` / `KeyC` 按住下蹲，鼠标左键按住开火，右键开镜（`contextmenu` 已屏蔽）。
- 鼠标增量：`frameDX = Σ movementX`，`frameDY = -Σ movementY`（向上为正），每帧末清零。
- ESC 解锁后清空开火 / 开镜 / 按键 / 帧增量；`blur` 同样清空。
- 开镜模式由 `CONFIG.aim.adsMode` 决定：
  - `hold`：右键按下开镜，松开收起；
  - `toggle`：右键按下翻转 `adsHeld`，松开不改变；
  - 解锁鼠标 / 失焦时强制退出开镜。

灵敏度：

```text
zoomScale = tan(fov/2) / tan(hipFov/2)
sens      = hipSensitivity * zoomScale
dYaw      = -frameDX * sens
dPitch    =  frameDY * sens
```

俯仰限制：`±(π/2 - 0.05)`。

---

## 5. 移动（Source 风格）

- 水平速度 `velocity (vx, vz)`：
  1. 摩擦：`drop = speed * friction * dt`，`newSpeed = max(0, speed - drop)`；
  2. 输入：按 `wishDir`（W/S 前后、A/D 左右，按 yaw 变换）累加加速度。向前按住 `Shift` 且未下蹲/开镜/开火/开火惩罚时进入疾跑意图：速度达到 `walkSpeed × 0.92` 后改用 `sprintAccel` 加速到 `sprintSpeed`；起身过程中按高度进度混合 `standUpAccelMult → 1` 的加速度倍率；
  3. 限速：`maxSpeed = baseMaxSpeed * (adsHeld ? adsSpeedMult : 1) * (firePenaltyTimer > 0 ? 1 - firingMovePenalty/100 : 1)`，其中下蹲为 `crouchSpeed`、疾跑为 `sprintSpeed`、站立/起身中在 `crouchSpeed → walkSpeed` 间按高度进度平滑过渡；退出疾跑超速时阻尼减速而非硬截断；
     - 疾跑切开火/开镜起手延迟：当 `sprintT > 0.25` 时开火或开镜触发 `sprintToFireDelayMs`（ms），期间阻止发射；
     - 每次 `fireShot()` 把 `firePenaltyTimer` 设为 `firingMovePenaltyDuration / 1000` 秒，**只刷新、不叠加**；
     - 每帧 `firePenaltyTimer = max(0, firePenaltyTimer - dt)`；计时结束后退出惩罚，与是否仍按住左键无关；
     - `firingMovePenalty` 为 0–100 的百分比，`firingMovePenaltyDuration` 为 0–2000ms；
  4. 位移：`pos += velocity * dt`。
- 玩家水平碰撞半径 0.32 m，受四周墙体和场内掩体阻挡，沿墙滑动，并和活跃敌人保持间距。
- 下蹲/起身高度：`yawObject.position.y` 向 `standHeight` / `crouchHeight` 指数插值，下蹲用 `crouchDownSpeed`、起身用 `crouchUpSpeed` 独立调参（旧 `crouchLerpSpeed` 仅作回退兼容）。
- 疾跑 Viewmodel 过渡与摆动：`sprintT` 以 `sprintTransitionSpeed` 向目标过渡，驱动 `sprintBobAmpMult` / `sprintBobFreqMult` 摆动倍率及低姿斜端枪偏移（均乘 `1 - adsT`）。
- 平移微倾：`camera.rotation.z` 向 `(A - D) * strafeTiltMax` 指数插值，速率 `strafeTiltSpeed`。

---

## 6. 后坐力（注入式）

状态：`pendingPitch`、`pendingYaw`、`accumulatedPitch`、`accumulatedYaw`、`shotCount`、`timeSinceLastShot`、`fireCooldown`、`fireMode`、`semiShotQueued`。

- `recoil.enabled` 是视角后坐总开关。关闭时不注入 `pendingPitch/Yaw`、不执行自动回正；从开切到关时立即从相机扣掉当前 `accumulatedPitch/Yaw`，并清空 pending 与二段回正状态。鼠标视角本身不受影响。

开火节奏：`fireCooldown = 60 / rpm`；`auto` 时按住左键、冷却结束即触发 `fireShot()`；`semi` 时每次按下左键排队一发，冷却结束后触发并清除队列。

单发倍率：

```text
mult = (shotCount === 1 ? firstShotMult : 1) * (crouching ? crouchMult : 1) * (adsHeld ? adsMult : 1)
```

跟枪减抖（移动视角时同时压低后坐力与散布；关闭时完全恢复原始值）：

```text
smoothMult = (smoothingEnabled && |frameDX| > smoothingThreshold) ? smoothingMult : 1
curveVert  = curve(fireTime, vertCurve)     // 关键帧 + 单调三次 Hermite 插值
curveHoriz = curve(fireTime, horizCurve)
shotPitch  = (verticalKick + (random*2-1) * verticalRandom) * mult * smoothMult * curveVert
shotYaw    = (horizontalFixed + (random*2-1) * horizontalRange) * mult * smoothMult * curveHoriz
pendingPitch += shotPitch
pendingYaw   += shotYaw
fireTime      = min(1000, fireTime + curveStep)
```

- 垂直后坐 = 固定 `verticalKick` + 随机 `verticalRandom`。
- 水平后坐 = 固定带符号 `horizontalFixed` + 随机 `horizontalRange`。
- 后坐力曲线：横轴为连续开火时间 `fireTime`（ms），纵轴为倍率（标准值 1）。
  - 每开一枪 `fireTime += curveStep`，上限 1000ms；
  - 未开火时 `fireTime = max(0, fireTime - curveDecay * dt)`（`curveDecay` 单位 ms/s，面板最大 5000）；
  - 垂直 / 水平各是一条关键帧曲线（`CONFIG.recoil.vertCurve` / `horizCurve`），在面板 Curve 文件夹内用 Canvas 直接增删 / 拖动关键帧；
  - 曲线纵轴范围 -3 到 +3，标准值 ±1；编辑器画有 +1 / -1 两条标定线；
  - 关键帧之间使用单调三次 Hermite 插值；倍率 <1 减后坐、>1 加后坐、负值反向。

- 开火模式 `CONFIG.recoil.fireMode`：
  - `auto`：按住左键，冷却结束就继续开火；
  - `semi`：鼠标左键按下时只排队一发，按住不会连发；`semiShotQueued` 在发射后清除。

每帧顺序：

1. 玩家鼠标输入写入 `yawObject.rotation.y` / `pitchObject.rotation.x`；鼠标反向移动时抵扣对应轴的后坐（`accumulatedPitch` / `accumulatedYaw`），不越过零位。
2. 注入：`alpha = 1 - exp(-kickSnappiness * dt)`，`step = pending * alpha` 加到相机与 `accumulatedPitch` / `accumulatedYaw`，并从 pending 扣除。
3. 回正：仅由 `timeSinceLastShot * 1000 > recoveryDelay`（`recoveryDelay` 单位 ms）启动，**不再检查是否按住左键**；启动后 `shotCount = 0`，`accumulatedPitch` 与 `accumulatedYaw` 同步扣除。
   - 单段（`twoStageRecovery = false`）：按 `recoverySpeed` 指数衰减。
   - 二段（`twoStageRecovery = true`）：回正开始时把当前 `accumulatedPitch/Yaw` 按 `recoveryFastRatio` 拆成快速池与缓慢池。
     - 快速池从默认 `recoveryDelay` 后立即以 `recoveryFastSpeed` 指数衰减。
     - 缓慢池在慢速段起点前保持不动；起点由 `slowStartMode` 选择：
       - `fastEnd`：快速池剩余 ≤ 1%；
       - `fastTimer`：快速段开始后经过 `slowStartTimer` ms；
       - `fastRatio`：快速池完成 `slowStartRatio` 比例。
     - 起点满足后再等待 `slowDelay` ms，缓慢池才开始以 `recoverySlowSpeed` 指数衰减。
     - 新注入的后坐力按同样比例加入两池；鼠标压枪抵扣时两池与快速池初始参考值按比例同步缩放。
     - 二段回正期间若继续射击（`firing = true`），立即取消快速/慢速段状态；停火并经过默认 `recoveryDelay` 后重新拆分。
      - 若重新开火前的停顿已超过 `recoveryDelay`，本次开火会把当前相机后坐烘焙成新基准：`accumulatedPitch/Yaw`、`pendingPitch/Yaw`、快速/缓慢池和二段状态全部清零。之后停火触发的二段回正只覆盖新连发的后坐，不再与上一轮叠加；回正目标是本轮累计后坐归零，而不是最初开火位置。
4. 俯仰再次 clamp。

---

## 7. 枪模与全息瞄具

- 枪模根：`gun`（`viewmodelRoot` 子节点）。运行时用 `GLTFLoader` 加载根目录 `gun.glb`（`M4_Carbine_Root`，M4 + XPS2/EOTech，1:1 真实尺度，枪口朝 -Z）；GLB 自带瞄具外壳、蓝色镜片 `HoloGlassLens` 与固定分化贴图 `HoloReticle`，机身采用纯色 PBR 材质（压缩版约 565 KB，按材质合并为 4 个部件组，仅保留全息分划与外观标识 3 张贴图，节点名保持不变）。
- GLB 加载不阻塞启动：模块不再顶层 `await`。场景、HUD、指针锁定、调参面板与主循环先启动；`gun.glb` 完成后回调 `setupGunModel()`，再挂到 `gun`、设置 viewmodel layer / 瞄具节点 / 材质 / 展示枪。加载中状态栏显示 `枪模加载 X%`，失败时显示 `枪模加载失败` 并继续运行（无枪模仍可查看靶场与调参）。
- 腰射：`hipPos = (0.22, -0.145, -0.45)`，`hipRot = (0, 0, -0.012)`（位置可以不对齐屏幕中心，但枪身正对前方，只保留轻微侧倾）。
- 开镜：`adsPos = (0, -sightHeight, -0.32)`，旋转线性插值到 0。
- 镜窗中心高度：`sightHeight` 基准默认 `0.07`；GLB 镜片中心原生 y 为 `0.0605`，可调范围 `0.0605–0.28`。`adsPos.y = -sightHeight` 使开镜时镜窗中心投影到屏幕中心。
- GLB 枪口 `MUZZLE_LOCAL = (0, 0, -0.503)`；抛壳窗 `EJECT_PORT_LOCAL = (0.0162, 0.003, -0.012)`。火光、枪口光与烟雾都使用这两个局部位置。
- EOTech 瞄具组 `EOTech_HoloSight` 整体随 `sightHeight` / `sightOffsetY` / `sightOffsetZ` 移动：组位移为 `(0, 总高度 - 0.0605, sightOffsetZ)`，`总高度 = sightHeight + sightOffsetY`；`adsPos.y = -总高度` 保持开镜对准。
- 抬高瞄具时，导轨与瞄具之间的 `sightSupport` 自动伸长并随 Z 偏移移动；原生高度时隐藏。
- `viewmodelPosX/Y/Z` 为腰射位置偏移（m），按 `(1 - adsT)` 加到 `base` 上；开镜时归零。
- `viewmodelAdsPosX/Y/Z` 为开镜位置偏移（m），按 `adsT` 加到 `base` 上；默认 0。两者独立，互不影响。

开镜过渡（二段）：

```text
adsTarget = adsHeld ? 1 : 0
raising   = adsTarget > adsT
segPos    = clamp(adsSegmentPos, 0.001, 0.999)
inFast    = raising ? adsT < segPos : adsT > 1 - segPos
rate      = (adsLerpSpeed / 3)
          * (raising ? adsRaiseSpeedMult : adsLowerSpeedMult)
          * (inFast ? adsFastSpeedMult : adsSlowSpeedMult)
adsT     += raising ? +rate·dt : -rate·dt      // clamp 到 [0, 1]
```

- `adsLerpSpeed` 是基准速度；除以 3 得到进度速度（等效时间常数 `T = 3 / adsLerpSpeed`，与原先指数过渡的 95% 到达时间一致）。开镜 / 关镜分别乘 `adsRaiseSpeedMult` / `adsLowerSpeedMult`，再按当前所在段乘快速 / 慢速倍率。
- 抬枪时先以快速段推进到 `adsSegmentPos`（默认 0.7，即 70%），之后切换到慢速段对准瞄具；收镜对称：先快速收回 70%，最后 30% 慢速回到腰射位置。
- `adsT` 同步驱动 FOV、枪模位置 / 旋转、sway / bob 衰减与散布倍率。
- 进度按线性速率推进并直接 clamp 到 0 / 1，因此一定会到达端点；分段点处位置连续、速率跳变。

- 页面可调分化保存在 `holoOverlayGroup`（均在 `gun` 局部）：

| 部件 | 位置 / 尺寸 |
| :--- | :--- |
| 模板窗口 `holoGlass` | `(0, 总高度, 0.046 + sightOffsetZ)`，`0.034 × 0.026`，`colorWrite: false`、`depthWrite: false`、`stencilRef: 1` |
| 外圈 `holoRing` | `(0, 总高度, -holoRingDist)`，`0.42 × 0.42` |
| 十字 `holoCross` | `holoRing` 子节点，4 段 `PlaneGeometry`，按 `holoCrossMode` 相对圆环半径 `112/256` 布置 |
| 中心点 `holoDot` | 基准 `(0, 总高度, -60)`，`1.68 × 1.68` |

- `useModelReticle` 复选框切换两套分化：`true`（默认）= 显示 GLB 的 `HoloReticle`、隐藏页面分化；`false` = 隐藏 GLB 分化、显示页面分化。两套都保留，便于对照。
- `holoRing` 画粗圆环；十字是 `holoCross` 的四段独立平面（外圈子节点），长度不受贴图边界裁剪、可任意加长。样式可调：`holoRingSize`（外圈大小，默认 1.4）、`holoRingThickness`（外圈线宽，默认 14）、`holoDotSize`（红点大小倍率，默认 1.5）、`holoCrossMode`（十字位置，默认 `center`）、`holoCrossLength`（十字线段总长度，贴图 px，默认 56）、`holoCrossThickness`（十字厚度，贴图 px，默认 12）。`holoCrossMode` 三种取值：`center` = 线段中点在圆环上，向内外各延伸一半；`outward` = 从圆环向外延伸整段长度，不进入圆环内部；`inward` = 从圆环向内延伸整段长度，不超出圆环外部。贴图 px 与局部长度换算为 `0.42 / 256`。外圈与十字 `renderOrder = 2`、`depthTest: false`、`toneMapped: false`、`fog: false`、`EqualStencilFunc`，只在模板窗口内显示。
- 页面分化与枪体任何偏移/旋转一起移动；外圈距离滑块 `holoRingDist` 改变 `holoRing.position.z = -dist` 并 `scale = dist / 15`，保持视觉大小。
- `holoDot` 的基准位置是 `HOLO_DOT_BASE = (0, sightY, -60)`；默认模式下固定在此处，作为弹道参考点。
- 开启 `holoFollowsBullet` 且开镜时，页面分化的红点与外圈作为一个整体，按 `holoBulletFollow` 的权重移动到真实弹着点投影（0 = 停在枪身基准，1 = 完全跟随弹着点）；两者在各自的成像平面上投影到同一 NDC，因此红点始终位于外圈中心。腰射时整体回到基准位置。GLB 自带分化为固定贴图，不参与跟随；需要跟随效果时把 `useModelReticle` 设为 `false`。

枪模位置 / 旋转：

```text
kickScale = lerp(1, adsKickScale, adsT)
kick      = ((springRotX + driftPitch), (springRotY + driftYaw), (springRotZ + driftRoll)) * kickScale
springPos = (springX, springY, springZ) * kickScale
base      = lerp(hipPos, adsPos, adsT)
baseRot   = lerp(hipRot, 0, adsT)

GUN_PIVOT = (0, 0, -0.18)              // 护木基准旋转轴（非扳机手）
P_PITCH   = GUN_PIVOT + (pivotPitchX, pivotPitchY, pivotPitchZ)
P_YAW     = GUN_PIVOT + (pivotYawX, pivotYawY, pivotYawZ)
P_ROLL    = GUN_PIVOT + (pivotRollX, pivotRollY, pivotRollZ)

gun.rotation = baseRot + kick
pivotOffset  = rotateAround(
                 rotateAround(
                   rotateAround((0,0,0), Z, kickZ, P_ROLL),
                   Y, kickY, P_YAW),
                 X, kickX, P_PITCH)
gun.position = base + (swayX, swayY, 0) + (bobX, bobY, 0)
             + springPos + pivotOffset
```

- `adsKickScale` 默认 0.15：开镜开火时同时缩放旋转 kick 与三轴位移（`springX/Y/Z`），只保留该比例的净扰动，使红点保持在屏幕中心附近；腰射完整保留。sway / bob 使用各自独立的 ADS 衰减，不受此参数影响。
- 三个旋转轴分别围绕自己的 Pivot 旋转：X 俯仰、Y 偏航、Z 滚转。`pivotPitch* / pivotYaw* / pivotRoll*` 是相对护木基准轴的三维偏移（m），默认 0。
- `rotateAround(p, axis, angle, pivot) = pivot + R_axis(angle) * (p - pivot)`；位移按 Z → Y → X 顺序累积，与 Euler XYZ 的旋转矩阵顺序一致。
- 旋转中心指示器：`showPivot` 复选框开启时，分别在 `P_PITCH`（红）、`P_YAW`（绿）、`P_ROLL`（蓝）处显示球体 + 三向圆环（`depthTest:false`、`renderOrder:999`），同时把枪体 `MeshStandardMaterial` 临时设为 `transparent:true`、`opacity:0.22`、`depthWrite:false`；关闭时恢复材质原值。红点、全息与加色火光材质不参与半透明处理。
- `springZ` 始终完整，用于后坐位移。

甩枪（位置）：目标 `clamp(-frameDX * swayAmount, ±swayMax) * (1 - 0.75 * adsT)`，`frameDY` 同理用于 Y；指数平滑速率 14。

甩枪（旋转）：`viewmodelRoot.rotation` 目标
`clamp(-frameDY * swayRotAmount, ±swayRotAmount * 8) * (1 - 0.65 * adsT)`（Y 轴用 `frameDX`），同一指数平滑；ADS 时衰减至 0.35x。

步频：

```text
moveRatio = min(hSpeed / walkSpeed, 1.3)
bobLength = max(0.05, bobLength)                     // 默认 1；越大周期越长、摆动越慢
phase += dt * bobFreq * (0.55 + 0.45 * moveRatio) / bobLength   // moveRatio > 0.04
bobScale = bobAmp * moveRatio * (1 - 0.85 * adsT)
bobX = cos(phase) * bobScale
bobY = |sin(phase)| * bobScale
```

- `bobLength`（步频长度）为周期倍率：1 = 原始速度，>1 周期变长/更慢，<1 周期变短/更快；不影响 `bobAmp` 幅度。

---

## 8. Viewmodel 后座与随机扰动

六个独立弹簧：位移 `springX/Y/Z` 与旋转 `springRotX/Y/Z`，使用可叠加的 `StackedTimedSpring`；中心点偏移仍使用单次 `TimedSpring`。

- `viewmodel.recoilEnabled` 是枪模后坐总开关。关闭时清空六个弹簧、drift、二段尾段与 `fovPunch`；`fireShot` 不再追加 kick / drift，但仍会增加逼近 x（x 常态运行，供包络逼近与散布共用）。sway / bob 属于移动反馈，不受该开关影响。

- 每次开火向对应轴追加一条独立包络；同一轴上的所有活动包络逐点相加，因此连续射击可以叠加并超过单发极值。
- 开火时，若 `envelopeRetargetPos`（位移）/ `envelopeRetargetRot`（旋转）开启，所有仍活动的旧包络都会被重绘：取旧包络当前值作为新起点，丢弃它原来的斜率，在 `envelopeRetargetRatio × (attack + release)` 秒后的时间点回到 0；抵达该时间点后旧包络移除。`envelopeRetargetRatio` 默认 0.5，可调 0–3；大于 1 时旧包络终点在新包络结束之后（向前延长）。关闭对应开关后，旧包络按原斜率继续。
- 本次开火的新包络仍按正常规则追加：上升阶段（临界阻尼）`ω = SPRING_SETTLE / T`，`T = kickTime / 1000`（位移使用 `kickTimePos`）；`x(t) = amount·(1 - (1 + ωt)·e^(-ωt))`，在对应计时内到达约 99.3% 的单发包络峰值。
- 回归阶段（临界阻尼）：`T = returnTime / 1000`（位移使用 `returnTimePos`），从上升段末端的值与速度继续衰减到 0；每条新包络在 `attack + release` 后移除，全部移除后该轴归零。
- 包络逼近：位移 / 旋转分别由 `envelopeApproachPos` / `envelopeApproachRot` 开关，并各自选择函数 `envelopeApproachFuncPos` / `envelopeApproachFuncRot`：
  - 倒数逼近：`y = c + b - c·a/(x + a)`。
  - 指数逼近：`y = c + b - c·e^(-x/a)`。
- `a` 为增长系数，`b` 为起始倍率（x=0），`c` 为增长幅度，`c+b` 为最大倍率。`a` 可调 0–42，`b` / `c` 可调 0–10，步长均为 0.001；`a=0` 时直接取最大值 `c+b`。位移 / 旋转 × 函数 1 / 函数 2 各自独立保存 a/b/c，切换函数不会覆盖另一套参数。
- `x` 为当前连发发数，每次开火 +1；停火后按 `envelopeApproachDecayTime`（ms）线性降到 0。`y` 乘本次 kick 值与回归时间，上升时间不变。开启任一逼近开关时，HUD 显示当前 `x` 与对应轴的 `y`。
- 逼近 x 常态运行：无论 `envelopeApproachPos` / `envelopeApproachRot` 是否开启、`viewmodel.recoilEnabled` 是否关闭，`fireShot` 都会让 x +1，停火后照常衰减；因此散布等其它使用 x 的功能不受这些开关影响。
- 逼近 x 二段回正（`approachTwoStage`，默认关闭）：开启后停火衰减改为快速段 + 慢速段。以本次衰减起始 x 与 `envelopeApproachDecayTime` 换算基准速度 `v0 = 起始 x / (decayTime/1000)`；x 先以 `v0 × approachFastSpeedMult` 下降，直到剩余 ≤ `approachFastRatio × 起始 x`，再以 `v0 × approachSlowSpeedMult` 降到 0。默认 0.3 / 3 / 0.5 时总耗时约 `0.83 × decayTime`。关闭时保持 `envelopeApproachDecayTime` 线性衰减。
- 累计枪模后座（`accumulateRecoil`，默认关闭）：开启后每发 kick 包络的金额与回归时间保持基础值（不再乘 `approachPos` / `approachRot`），包络逼近改为整体基准偏移：
  - 基准偏移 = 基础 kick × `(y(x) - b)`；`y` 使用对应轴的逼近函数与 a/b/c，`b` 为起始倍率，因此 x=0 时偏移为 0。
  - 该偏移同时加到枪模位移与旋转；每发包络的起点 / 终点因此落在当前累计位置上，而包络本身的起伏形状不变。
  - 偏航 / 滚转的累计方向取最近一发的随机方向；位移与旋转基准都乘 `adsKickScale`，并分别受 `envelopeApproachPos` / `envelopeApproachRot` 开关约束。
  - 停火后基准随 `approachX` 一起衰减；关闭该开关时基准立即归零。
- 包络合成使用带符号加法：负向 kick 直接与当前包络相减，不会先归零再跳变，因此负向偏航 / 滚转会反向平滑过渡。
- 每次开火：
  1. **三轴位移**：`springX.kick(kickX * viewmodelKickXMult × approachPos + rand(-randomKickX, randomKickX))`、`springY` / `springZ` 同理；三个倍率互相独立，且**不受** `viewmodelRecoilMult` 影响。随机量在乘完轴倍率与 `approachPos` 后相加，单发范围严格为 `(-randomKick*, +randomKick*)`。
  2. **旋转**：`springRotX/Y/Z` 分别追加 `kickPitch / ±kickYaw / ±kickRoll × viewmodelRecoilMult × approachRot` 的包络。
  3. **随机扰动**：累积 `driftPitch/Yaw/Roll += ±randomPitch/Yaw/Roll × viewmodelRecoilMult`，不随弹簧回归。
- 位移随机量通过同一个 `StackedTimedSpring.kick` 叠加到现有包络上，不重置当前弹簧值或包络，因此连续射击时不会先归零再起跳；关闭 `viewmodel.recoilEnabled` 时不产生随机位移。
- `viewmodelRecoilMult` 面板名称改为“其余倍率”（0–2，步长 0.001），只作用于旋转与随机扰动，默认 1.0。
- 枪体位置 = `base + sway + bob + (springX, springY, springZ) × adsKickScale + pivotOffset`。
- 枪体旋转 = `(旋转弹簧值 + drift) × adsKickScale`；ADS 时随机扰动、旋转后座与三轴位移一起按 `adsKickScale` 缩小。
- 枪模二段回正：位移三轴与旋转三轴各自独立，一段使用该轴的默认 `StackedTimedSpring` 包络；满足起点判据后，二段从当前总值按固定速度线性降到 0，并清空该轴包络。二段只在 `firing = false` 时评估；开火期间一段正常叠加，不会被二段冻结成 `base` 再继续叠新后坐。总开关 `twoStageRecovery` 控制整体，`twoStageRecoveryPos` / `twoStageRecoveryRot` 可分别关闭位移 / 旋转二段；关闭某轴时该轴回到单段包络行为。
  - 起点判据：`fastEnd` = `|spring| ≤ 1% × 本发峰值`；`fastTimer` = 距最近一次 kick 的时长 ≥ 计时；`fastRatio` = `|spring| ≤ ratio × 本发峰值`。ratio 的分母是本发该轴 kick 的包络峰值。
  - 位移组使用 `vmPosTailMode / vmPosTailTimer / vmPosTailRatio / vmPosTailSpeed`（m/s）；旋转组使用 `vmRotTailMode / vmRotTailTimer / vmRotTailRatio / vmRotTailSpeed`（rad/s）。
  - 旋转二段的总值 = `springRotX/Y/Z + driftPitch/Yaw/Roll`；触发后两者合并为同一个线性尾段，drift 归零。位移二段总值 = `springX/Y/Z`。
  - 新开火时若该轴尾段仍在进行，当前尾段值冻结为 `base`，尾段取消；新包络叠加在 `base` 上，之后再次触发二段时 `base` 一并进入线性尾段。
- 单段 fallback（`twoStageRecovery = false`，或对应轴的 `twoStageRecoveryPos` / `twoStageRecoveryRot` 关闭）：位移只走默认包络；旋转 drift 在 `recenterDelay` 后按 `returnTime` 的时标指数回正。
- 位移三轴 `springX/Y/Z` 使用 `kickTimePos` / `returnTimePos`；旋转三轴 `springRotX/Y/Z` 使用 `kickTime` / `returnTime`。二段固定速度独立于这些时间。

每次开火（`fireShot`）：

```text
springZ.kick(kickZ)
springRotX.kick(kickPitch)
springRotY.kick(±kickYaw)
springRotZ.kick(±kickRoll)
driftPitch += ±randomPitch
driftYaw   += ±randomYaw
driftRoll  += ±randomRoll
```

- `±` 为随机方向。
- 后座回归只作用于弹簧，不影响随机扰动；随机扰动累积成枪口在准星范围内的随机扩散。关闭二段时由 `recenterDelay` 触发单段回正；开启二段时 drift 并入旋转尾段总值。

---

## 9. Hitscan / 命中反馈

> **独立造型审核页 Pilot V2**（`pilot.html`、`pilot.js`、`pilotArmor.js`、`pilotPose.js`）复用程序化素体。靶场和审核页共用甲片几何与单套预设解析，编辑器单独运行。
>
> - 并排展示无甲、1–4 级模块装及 5 级防爆套装。点击单人编辑，Esc 返回。未保存的编辑只在当前页面生效，改装备会复原该假人的拆片状态。左右默认同步，重新勾选同步时以假人左侧为准。肩、上臂、肘、前臂、大腿、膝、小腿分别选择，前臂与小腿 ≥2 级时联动 1 级手套与鞋甲。
> - 单人编辑顶部可命名、保存、载入、删除和逐套导入导出着甲预设（`pilotPresets.js`）。本机 localhost / 127.0.0.1 按端口保存，线上仅当前页。按名称更新，改名保存为新预设。导出直接取正在编辑的穿戴配置，JSON 含 `type: repechage-armor`、版本 1、名称和 gear，左右按穿戴者视角。整套模式仅记录套装开关与贴脸面具。拆片、视角和动作不导出，导入仅载入当前编辑位。
> - 1–2 头无侧脸护片，3 头起有侧脸护片。3 头可挂 2 级亚克力面罩，4 头固定单层 4 级金属面罩，下颌两侧直边等宽，侧翼延伸到盔壳铰链下方并随面罩拆下，5 头固定外 4.5 级金属板与内 3 亚克力。面罩可单独拆片，拆盔时联动隐藏面罩。1 级贴脸面具完全独立。护颈随躯干运动，T3、T4 延续 T2 低领并向后覆盖肩胛，前缘与包边共用中空 V 形开口，T4 外护颈沿用此开口。T5 使用前低后高的双层环形护颈。亚克力与金属面罩均固定上沿，整体高度增加 20%，观察窗位置不变。T3–T5 护颈前缘中心与直视时所配面罩下沿齐平，双层面罩取外层，未装面罩时沿用亚克力高度。
> - 模块化肩甲为肩峰半片，大腿甲挂在外前侧，臂甲主面朝肘外侧，护肘正对肘尖后侧（`-Z`），护膝正对膝盖前侧（`+Z`）。护膝、护肘以两段关节锚点中点为中心，朝向平分两段夹角，并随弯曲角沿角平分线微调贴合关节顶点。各层、饰面与命中网格同步，耐久和掉落仍归属小腿或前臂。T1–T4 背心、裙甲均无连续底壳，系带仅装饰，在等级着色、仅护甲与仅基础甲视图中隐藏，不参与拆片。裙甲前后及侧面用独立倒梯形挂片。审核与靶场共用裙片铰链，在骨盆局部空间取大腿纵轴投影，前后片随屈伸、侧片随外展限幅外摆，内外层共用上缘挂点。
> - T1 背心和裙甲均仅有 1 级前片。T2 背心和裙甲均为前 2 后 1，无侧片。T3 前 3，其余三片各 2 级。T4 沿用该布局，仅胸前和前裙加 4 级外板，后裙保留 2 级单片。T4 胸板使用识别条与横向饰纹，T5 外板采用简洁素面。T2 至 T4 逐级缩小片间空隙，T4 外板比基甲大。仅 T5 防爆套装全包且整套穿戴，推土机的身体（含护颈、关节、鞋和手套）为外 4.5 内 3，盔体单层 5 级。
> - 模块化装备可独立开关基层护甲，T3、T4 样例默认穿戴。基层暂按 1 级显示，覆盖躯干、骨盆与四肢，排除头颈、手脚。拆片与分解时保留，可切换「仅基层护甲」查看。
> - 支持拖动、左右键转向、俯视、头肩特写、隐藏外层、仅基础甲、仅护甲、爆炸分解及等级着色。拆片模式按点击位置隐藏可见甲片，可按操作顺序撤销或全部复原。动作预览含站立、战斗站姿、行走、下蹲、单膝跪地、双臂前伸、转头与低头（最大 22.5°），支持暂停与拖动进度。

- `raycaster.far = 120`。
- 开火 / 每帧预测时先 `camera.updateMatrixWorld(true)`、`gun.updateMatrixWorld(true)`，确保相机与枪模矩阵可用。

弹道方向（预测命中点使用其中的中心射线；真实开火再叠加随机散布），由 `holoFollowsBullet` 选择两种模式：

**默认模式（`holoFollowsBullet = false`，子弹追全息准星）：**

```text
hipBase      = 枪管 -Z 方向投影到世界相机的 NDC
adsBase      = (0,0)
base         = lerp(hipBase, adsBase, adsT)
followWeight = lerp(hipBulletFollow, holoBulletFollow, adsT)
rayTarget    = lerp(base, holoDot 世界相机 NDC, followWeight)
raycaster.setFromCamera(rayTarget, camera)
```

- 腰射基准是枪管方向，开镜基准是屏幕中心；`hipBulletFollow` / `holoBulletFollow` 再决定是否追全息红点。
- `hipBulletFollow = 0` 时腰射完全按枪管方向；`= 1` 时完全追全息点。
- 腰射的枪管基准只取枪管方向、从相机出射，不取枪口位置，避免近距离把弹道整体推到枪口造成视差。
- 弹道用的全息点 NDC 使用世界相机投影，与枪管方向共用同一个相机。
- **随机散布**（`spreadHorizontal` / `spreadVertical`，单位度，0–10，步进 0.001）：在 `updateAimRay()` 得到中心射线后，仅对真实开火叠加偏移，使实际弹着点以预测落点为中心分布。
  - 有效半角 = 基础散布角 × 当前散布倍率，并最终 clamp 到 0–10°。腰射倍率 = 指数逼近 `y = c + b - c·e^(-x/a)`，`x` 为包络逼近的 x，a/b/c 为 `spreadApproachA/B/C`（0–10，步进 0.001）；开镜倍率为固定 `spreadAdsMult`（0–2，步进 0.001）。
  - 开关镜过程中：`mult = lerp(腰射倍率, spreadAdsMult, adsT)`，即按 `adsT` 线性插值到对应倍率。
  - 椭圆锥：以预测方向为锥心，屏幕水平 / 垂直方向为椭圆两轴，半角分别为两个基础参数 × 当前倍率。
  - 采样：每轴取标准正态（Box-Muller），σ = 半角 / 2，即标称半角为 ±2σ；样本落在椭圆 `(h/半角H)² + (v/半角V)² > 1` 外时拒绝重采样（最多 32 次，仍失败则回中心）。
  - 轴向角偏移换算到射线方向：`dir + right·tan(h) + up·tan(v)` 后归一化；`right` / `up` 取相机世界矩阵的 X / Y 轴。
  - 两个基础参数都为 0 或当前倍率为 0 时不改变射线；HUD 预测点与全息准星使用未散布的中心射线，因此预测点始终是散布椭圆的中心；命中判定使用散布后的真实射线。

**`holoFollowsBullet = true`（全息准星追子弹落点，仅开镜生效）：**

```text
腰射：raycaster.setFromCamera(lerp(枪管方向 NDC, holoDot 世界相机 NDC, hipBulletFollow), camera)
开镜弹着点：
  centerOffset = (rollOffset, pitchOffset)   // NDC，仅准星跟随弹着点模式使用
  rollOffset  = centerOffsetRollRatio  * (springRotZ.target + driftRoll)
  pitchOffset = centerOffsetPitchRatio * (springRotX.target + driftPitch)
  gunRay    = 枪口 MUZZLE_LOCAL (0, 0, -0.503) + 枪管 -Z 方向
  screenRay = 相机 + (屏幕中心 + centerOffset) 方向
  adsRay    = lerpRay(gunRay, screenRay, impactFollowScreen)
最终射线 = lerpRay(腰射射线, adsRay, adsT)
```

- 腰射弹道与默认模式完全一致，基准是枪管方向，仍使用 `hipBulletFollow`。
- 开镜弹着点由 `impactFollowScreen` 控制：0 = 完全依照枪身枪管，1 = 完全跟随屏幕中心。
- 全息准星整体（红点 + 外圈）由 `holoBulletFollow` 控制是否跟随弹着点：0 = 停在枪身基准，1 = 完全跟随弹着点；开镜过渡仍由 `adsT` 平滑。
- 中心点偏移：每次开火时用本次 viewmodel 后坐峰值方向（`springRotX.target + driftPitch`、`springRotZ.target + driftRoll`）更新目标；俯仰映射到 NDC 的 y，滚转映射到 x。两个独立 `TimedSpring` 分别使用 `centerOffsetPitchAttackTime` / `centerOffsetRollAttackTime` 启动，并共用 `centerOffsetReturnTime` 回归。
- 红点与外圈共用同一 NDC，红点始终位于外圈中心。
- `impactFollowScreen = 1` 且 `holoBulletFollow = 1` 且偏移为 0 时，准星与弹着点都在屏幕中心。
- 命中第一个 `collidables` 物体：
  - **弹孔 Decal**（`decals.js`）：环境/钢靶对象池扩容至 140 个（`polygonOffset` 防闪烁），假人命中与环境命中彻底解耦：
    - 地面（`floor`）：深黑弹坑 + 浅灰碎屑与粉尘晕 + 放射水泥裂纹（`decalFloorSize` / `decalFloorOpacity` / `decalFloorCrack`）；
    - 墙体（`wall`）：深炭黑弹孔 + 剥落阴影环 + 锯齿碎裂裂纹（`decalWallSize` / `decalWallOpacity` / `decalWallCrack`）；
    - 钢靶躯干 / 头部（`target` / `targetHead`）：无裂纹深黑金属凹坑 + 周围泛炭黑烟熏晕（`decalTargetSize` / `decalTargetOpacity` / `decalTargetScorch` / `decalTargetScorchRadius` 与对应头部参数）；钢靶局部余热改为固定尺寸升温模型（见下）；
    - **金属局部余热升温**（`spawnMetalHeat`，固定尺寸不再放大）：仅作用于 **2 级金属板、4 级合金板（含 T5 推土机头盔）与靶场钢靶**。同部位弹孔基准尺寸 `48%` 半径内连续命中时原地叠加温度值（单发 `+0.30`，上限 `1.0`），光晕尺寸始终固定为 `decalGlowSize`，色温沿 **无色 → 黑红（`#3d0502`） → 深炽红（`#b81404`） → 亮红橙（`#f04208`） → 亮光橘红（`#ff7e1f`）** 渐变升温并按 `decalGlowDurationMs × 2.4` 平滑冷却。非金属护甲与素体不触发余热。
    - **分级甲片静态贴图弹痕**（`plateDamage.js` / `armorTextures.js`，亚克力面罩除外）。**已移除整片磨损底图（`wearMap`）**。按实际材质分为 5 类正式贴图组（`textures/decals/`，20 组 RGBA Albedo + Normal Map，启动时 `preloadArmorDecals()` 预加载）：
      1. `MAT_KEVLAR`（1 级纯凯夫拉软甲 / 基层 / 贴脸面具）：哑光金色芳纶与炭黑尼龙纤维外翻撕裂，小孔小焦边；
      2. `MAT_METAL`（2 级金属板）：战术黑漆剥落、拉丝银钢凹坑、铜被甲擦痕与径向烟熏；
      3. `MAT_CERAMIC`（3 级陶瓷片）：深灰包布破口、白垩氧化铝粉碎核、蛛网/同心脆裂与白粉尘晕；
      4. `MAT_ALLOY`（4 级合金板，**特例：T5 推土机头盔**）：深凹坑、银钛应力脊、蓝紫/青铜回火氧化圈与广域溅射刮痕；
      5. `MAT_COMPOSITE`（**特例：T5 推土机身体外甲，含 4.5 级外板/护甲**）：多层碳纤维/UHMWPE 分层撕裂、浅灰白硬质合成纤维断茬与树脂应力发白晕。
      每类材质区分 **未击穿（`BLOCKED`，1 张浅凹痕/氧化圈/划痕图）** 与 **击穿/部分击穿（`PARTIAL`/`PENETRATE`，3 张完整破口变体随机抽取）**。每片甲共用 16 枚贴花，按 FIFO 复用最早的非永久项；破甲孔锁定永久，碎裂时随甲片同步裁切，复位释放。
    - **素体血孔与墙面/地面喷溅血渍**：只要伤害到素体（直击、击穿或部分击穿，不分护甲类型），通过 `spawnFleshDecal` 在命中素体网格投影湿润动脉血孔贴花（`flesh_hole_01_albedo.png`，随肢体运动并在复位时清除），并通过 `spawnBloodSplatter`（独立 64 槽对象池）沿弹道及向下地面方向在 `3.5m` 内对静态环境投射喷溅血渍（`blood_splat_01..02_albedo.png`）。
    - 亚克力面罩镜片继续使用独立曲面损伤图（`visorDamage.js`），每发按该片自身结算结果绘制擦伤、蛛网裂纹扩散与穿孔，并保留整片变形脱落。Decal 面板「面罩弹痕口径 (mm)」按预设保存（`impact.visorCaliberMm`，3–15，默认 6）。
    - 命中静态/移动靶标时通过 `hit.object.attach()` 附着到靶标网格，弹孔与余热随移动靶同步移动。
  - 靶标命中：钢靶与假人部位受击闪白；Hitmarker（`#hitmarker`）为单层 4 线 X（见第 12 节），由 `hitmarkerEnabled` / `hitmarkerScale` / `hitmarkerKick` 控制开关、尺寸与弹簧外扩力度，钢靶在 Hitmarker 上按 1 级甲显示（不改变其音效判定）；
  - 命中音效：2D HUD 命中提示音（`playHitSound`）仅在命中假人靶（`ud.isDummy`，含跳弹二次命中）时触发，钢靶仅保留视觉 Hitmarker 与 3D 世界空间表面弹着音；表面弹着音（`playSurfaceImpactSound`）与跳弹音（`playRicochetSound`）通过 `AudioListener`（每帧同步相机位置与朝向）+ `PannerNode`（HRTF 3D 点声源 + 距离反比衰减 + 空气高频吸收低通 + 可选声速延迟）直接锚定在 3D 命中点世界坐标播放（不在玩家处播放）；钢靶（躯干/头部通用）轮播 4 份钢板命中实录 `audio/impact_metal_01..04.wav`，墙面与地面轮播 3 份 Sonniss GDC 混凝土/岩石弹着实录 `audio/impact_concrete_01..03.wav`。
  - **受击与破坏特效**（`impacts.js`，独立于 Decal 系统，在 `ragdoll.applyDummyHit` 结算后按真实命中材质、穿透结果、破甲与断肢/爆头状态分派）。粒子池扩容至 **320 火花（启用 `TRACER_LAYER` 独立轻微泛光、白热→金橙→深红冷却与地面反弹）+ 240 碎屑/布条/纤维丝/血滴/血块 + 96 粉尘/血雾云团 + 28 瞬时接触闪光**，并受 `particleScale` 与 `particleDirLerp` 控制：
    - 地面 / 墙体 / 掩体：水泥碎屑 + 少量跳弹火星 + 扩散粉尘云 + 短促接触闪光；
    - `MAT_METAL`（2 级金属板）与靶场钢靶躯干：高密度写实弹跳火花（24–34 粒，白热→金橙→暗红）+ 金属反光碎屑 + 暖金星芒闪光 + 轻烟；
    - `MAT_ALLOY`（4 级合金板、T5 推土机头盔）与钢靶头部：超高密度炽热弹跳火花雨（36–48 粒，参考《原子之心 / The CUBE》）+ 金属碎屑 + 醒目白金闪光 + 轻烟；
    - `MAT_KEVLAR`（1 级纯凯夫拉软甲）：金色/炭灰撕裂布条纤维碎屑 + 灰尘云（未击穿不出任何血迹）；
    - `MAT_CERAMIC`（3 级陶瓷片）：深灰包布碎屑 + 大量白垩陶瓷碎屑 + 浓郁白粉尘云；
    - `MAT_COMPOSITE`（T5 推土机身体外甲）：深灰/浅灰硬质复合纤维丝与刺片 + 少量锐利摩擦火花 + 深灰粉尘；
    - `MAT_VISOR`（亚克力面罩）：冰白/浅青半透明玻璃碎片 + 少量金属火光；
    - **破甲额外爆发**（`spawnArmorBreakVfx`）：在原有物理拆甲碎块（`splitArmor`）之上叠加对应材质的火花/金属屑/布料纤维/陶瓷碎块与白粉/复合刺片/玻璃碎片爆发；
    - **血迹与部位破坏**（`spawnBloodVfx`）：只要伤害到素体（直击、击穿或部分击穿，不分护甲类型），叠加动脉血雾 + 双向高速血滴拉丝 + 重力下落血块；爆头、断肢与头部碎裂时大幅提升密度并在现有外壳碎片之上叠加爆发。
  - 子弹曳光（`CONFIG.impact.tracerEnabled`）：每 `tracerEveryN` 发在世界空间生成一条面向相机的高对比度双层红色自发光光带（对象池 24 条，内层宽白热核心 + 外层 `tracerHaloMult` 倍宽红晕，`AdditiveBlending` + `toneMapped: false`，支持 `tracerBrightness` 0.1–10x 倍率）；配合独立 `TRACER_LAYER`（`bloomComposer` 仅在纯黑底上渲染曳光并跑 `UnrealBloomPass`，再以加色混合叠回主画面），泛光仅对曳光弹生效，天空、射灯、靶标高亮与枪口炎均不产生泛光；起点在开火瞬间锁定为当时枪口在世界相机中的投影位置（与后续枪口/视角移动完全解耦），全程以恒定物理速度 `tracerSpeed`（m/s）沿弹道飞向落点（或 `90m` 远端），拖尾长度为 `tracerLength`（m，0=无限长度），命中后保留 `tracerFadeMs` 余晖；宽度结合 `tracerWidth` 与随距离补偿项 `tracerDistScale`，保证近距干脆利落、远距依然清晰可视。
  - 子弹尾迹（`CONFIG.impact.trailEnabled`）：独立于曳光，每次开火必生成一条覆盖枪口到命中点的柔和灰白空气扰动尾迹（对象池 24 条，`NormalBlending`，随 `trailFadeMs` 渐隐）。
  - 非曳光弹体效果（`CONFIG.impact.bulletEnabled`）：仅在当前发不是曳光弹（`tracerEnabled` 关闭或 `tracerEveryN` 间隔的非曳光发）时生效，生成暖白/淡金金属前进条带（对象池 24 条，`AdditiveBlending` + `toneMapped: false`），支持独立的瞬时/飞行模式、速度（`40–1600`）、长度（`0=无限`）、宽度、亮度（`0.1–10x`）与余晖（`0–600ms`），跳弹二段同步继承。
  - 大角度跳弹（`CONFIG.impact.ricochetEnabled`）：当入射角（与表面法线夹角）`>= ricochetMinAngle`（默认 `60°`）时触发对称镜面跳弹 `R = I - 2(I·N)N`，播放专属空间化跳弹啸叫音效 `playRicochetSound()`，沿反射方向发射二次射线并生成第二条 `bulletTrail` 尾迹；若该发子弹本身带有曳光，则在首段曳光抵达反弹点时无缝衔接第二段跳弹曳光（完全沿用速度、长度、宽度、不透明度与余晖属性，且起点固定在反弹点不跟随枪口）；跳弹二段对假人的穿甲等级减 1（最低 0），影响击穿、减伤和耐久倍率，基础生命伤害与体力伤害均保留 60%，钢靶生命伤害也保留 60%。二次命中目标或墙面时同步触发弹孔、受击粒子、表面弹着音与靶标命中反馈。

### 9.1 实际预测命中点（HUD）

- DOM：`#impact`，7px 亮红圆点 + 发光描边。
- 每帧在更新末尾调用 `updateAimRay()`：使用未叠加随机散布的中心射线（默认模式为相机 + 加权 NDC；`holoFollowsBullet` 开启时开镜为「枪身枪管 ↔ 屏幕中心」按 `impactFollowScreen` 混合后的射线），取第一个命中的世界坐标，`project(camera)` 后换算成 CSS 像素，写入 `transform`。真实开火会在同一中心射线上叠加散布，因此实际弹孔围绕该预测点分布。
- 无命中时 `opacity = 0`；有命中时 `opacity = 1`。
- 开关 `CONFIG.aim.showImpactPoint`（默认 true）：关闭时 `opacity = 0` 且不再做投影射线。
- 开启 `holoFollowsBullet` 时，`holoDot` 与 `holoRing` 一起移动到同一条射线的真实命中点投影，红点保持在外圈中心，并与 `#impact` 在开镜时重合。

---

## 10. 场景

- 天空与傍晚半亮光照：等距柱状渐变傍晚天空盒（`#182440 → #2d3f63 → #946652 → #14171e`）作为 `scene.background`，并通过 `PMREMGenerator` 生成 `scene.environment` 环境反射贴图，使高金属度枪模与场景随天空光照响应。
- 雾：`Fog(0x262c3b, 35, 115)`。
- 灯光：傍晚半球光 `0x8aa4d6 / 0x2b2420` 强度 0.95；傍晚低角度暖色方向光 `0xffb478` 强度 1.35（位置 `(14,7,-12)`）；暮色冷补光 `0x6d8cc4` 强度 0.55（位置 `(-10,8,10)`）；靶区上方（`z = 4 / -10 / -20 / -38`）设置 4 盏 `SpotLight` 射灯照亮静态靶与移动靶区域；所有自然光与射灯均开启 `VIEWMODEL_LAYER`，确保枪模实时接收场景光照更新。
- 地面：48×63 m 网格地板（x 为 ±24，z 为 −48 至 15）；Canvas 生成深灰网格纹理（底色 `#272c33`）。
- 墙面：四周 `0x89939d`；高度 6m。
- 侧墙灯带：`0x2f5f84` 细长发光条。
- 距离标线：`z = -10 / -20 / -30 / -40`，地面蓝线 + 两侧 `10 m / 20 m / 30 m / 40 m` 标牌。
- 靶标 5 个静态：`(-8,-34)`、`(8,-34)`、`(-4,-40)`、`(4,-40)`、`(0,-46)`；整体 `group.scale = 1.5`（150% 大小）；躯干 `0.62 × 1.15 × 0.22`（`y = 0.78`），头部 `0.27³`（`y = 1.62`），`userData = { isTarget, isHead }`。钢靶受击与击倒均严格沿**实际子弹入射方向**产生双轴倾倒（前/后/左/右/斜向），并由可调回正刚度与回正阻尼（`targetRightingDamping`）驱动复位；面板提供 `targetInfiniteHp` 开关可将钢靶设为无限血量（仅受击倾倒回弹、永不倒地）。
- 移动靶 4 个（两排）：z = -37 与 z = -43，每排 baseX = ±5，左右正弦往复，振幅 3.5m；z=-37 排速度 1.1、反相，z=-43 排速度 1.0、反相。每帧 `x = baseX + sin(t * speed + phase) * amplitude` 并 `group.updateMatrixWorld(true)`，保证移动中命中判定使用当前世界矩阵。
- **交战区与模式切换**。A 橙、B 黄绿、C 青三路共 22 个箱体。`1.22 m` 矮墙用于深蹲躲避（头顶 `1.10 m`）和单膝半跪架枪（枪口 `1.30 m` 越过矮墙上沿），`2.7–3.2 m` 高墙提供站立不屈膝侧向探出和绕行路线。`arena.js` 同时导出共用的 `SQUAD_ROSTER` 与 `setCoversEnabled()` 开关：切换至**假人模式**（`G` / 底部按钮 / 面板）时隐藏并移除全部 22 个掩体（视觉网格、`collidables`、Cannon 静态刚体与 `arena.js` 碰撞/视线阻挡），隐藏实战 HUD、小地图与敌方步枪，5 个假人切回主动平衡物理并在靶场排开；切换回**实战模式**时恢复掩体与交战状态。
- **敌人决策、护甲重量与视野惩罚**（`squadBrain.js` + `combat.js` + `rangeArmor.js`）。4 层正交小队 AI：Layer 0 联合视锥前沿、双姿态连续战术温度场与共享黑板；Layer 1 EQS 枪线硬约束与边际效用协调器；Layer 2 7 个原子任务（巡逻 / 架枪 / 快推 / 压推 / 待命 / 掩体换弹 / 切角清点）与硬中断；运动黑板处理走廊让位与换防避让。大脑使用 **2.5D 高度感知射线**（`segHitsRect3D`）区分高掩体（`≥ 2.0 m`）与矮掩体（`1.22 m`），并仅作用于 **3D 主场景**（不修改 `squad-ai-v2/index.html`）：
  - **护甲 6 档查表（TODO：后续改为按单件护甲重量累加触发超重/超超重阈值）**：
    - `ultraLight`（超轻甲/一甲面具人，`1.00`）、`light`（轻甲，`0.92`）、`medium`（中甲系，`0.82`）：可疾跑 / 下蹲 / 开镜 / 战术动作（低掩体半跪架枪 + 高掩体站立侧探）。
    - `heavy`（重甲系，`0.68`）：**不可疾跑**，可下蹲 / 开镜 / 战术动作。
    - `superHeavy`（超重甲，`0.55`）：**不可疾跑 / 不可战术动作**（低掩体仅深蹲躲避或站立开火，高掩体不侧探），可下蹲 / 开镜。
    - `juggernaut`（推土机，`0.42`）：**不可疾跑 / 不可下蹲 / 不可开镜 / 不可战术动作**，仅站立腰射；躲避只视高掩体为安全掩体，低掩体仅作途径或站立开火。
  - **头盔/面罩视野窄化（与甲片破损联动，`reactDelay` 全档不变）**：普通 `170° / 40°`；3 级头及以上带面罩默认余光减少 `35°`（`135° / 40°`）；超重甲 4 级铁壳头与推土机缩窄为 `60° / 20°`；头盔或面罩甲片被打碎后视野缩窄自动解除。重量系数同时影响移动速度、加速度、姿态过渡、抬枪/收枪、转头/转身与瞄准跟枪速度，但不拉长 `aiReactDelaySec`。
  - **3D Bounding Box 躲掩体与受压激进度**：仅基于 AI 自身认知（`belief` / `frontiers`），不含枪管，检查身体包围盒中心/左右肩（顶高+中段）与前缘是否全部被掩体遮挡；安全余量随受压度 `1 - suppression` 在 `aiCoverMarginAggressive` 与 `aiCoverMarginConservative` 间插值，露出时沿掩体边步进精修（`refineBBoxTuckSpot`），静止躲避期间定期复查并深缩。
  - **移动加速度与状态过渡**：敌人起步、疾跑、制动均受重量系数缩放的加速度/减速度驱动；从架枪/静止切入疾跑或大幅转身时触发起手过渡（`aiStateStartDelaySec / w`），期间收枪蓄力并平滑释放移速。
  - **小队角色属性开关**：`roleModifiersEnabled` 开启时各角色应用自身移速倍率/射速/换弹/压制倾向并再乘护甲重量系数；关闭时保留角色分工名义但统一基础属性（仅乘护甲重量系数）。
- **敌人射击**（`combat.js`）。开火时机与目标角由 `squadBrain.js` 决定（含双层视锥、反应延迟与友军枪线避让）；推土机强制按腰射散布发射；在 `pose` 之后用 3D hitscan 执行枪口遮挡检查、队友遮挡检查、场景表面粒子与玩家受击判定（高掩体侧探时视线原点按 `peekLean` 水平偏移 `0.16 m`）。伤害按角色配置：HVY 7、SCT 9、RFL 10、CPT 11。无敌观察与出生保护下不扣血。
- **2D 验收台**（`squad-ai-v2/index.html`）。原生 ES module 直接导入 `../arena.js` 与 `../squadBrain.js`，与 3D 场景共享 `48m × 63m` 场地、22 个高低掩体、5 人编组与全套 AI 决策。高掩体以深色实心斜纹 + 实线边框绘制，矮掩体（1.48 m）以点状填充 + 青色虚线边框标记；玩家与 AI 均以圆形尺寸/青色虚线光环/枪管长度区分站立与蹲伏（玩家按住 `C`/`Ctrl` 或勾选顶部「蹲伏(C)」），子弹与视线采用 2.5D 高度判定（可越过矮掩体射击，蹲伏贴墙可遮蔽）。
- **身体尺寸和动作**。`rig.js` 把中立位素体从鞋底到头顶标定为 1.83 m（不含外甲），再应用倍率。上臂约 32.4 cm，前臂约 27.0 cm。服装和臂甲按肢段延长，护肘沿关节枢轴定位，Pilot 与靶场共用尺寸。`combatPose.js` 在存活时以双骨 IK 解算步态与持枪，前手可沿护木滑动，武器随抵肩、冲刺、下蹲、受击、射击和换弹运动。击倒、击晕或死亡时由 Cannon 接管并掉枪，恢复后在当前位置继续战斗。下文的主动平衡控制只在物理接管时运行。
- **主动人偶**。5 个靶位从左到右 01–05 依次为 `(-8.6, 0, -17)`、`(-3.6, 0, -11)`、`(0, 0, -18)`、`(3.6, 0, -11)`、`(8.6, 0, -17)`。默认使用 `dummyModel.js` 按人体截面生成的无甲素体（仅针织头套与素色衣裤鞋靴），各部位的素体几何体由五个靶位共享，护甲外观与碰撞网格由 `pilotArmor.js` / `rangeArmor.js` 挂载。缩放范围 0.5–2 倍，缩放同步重建刚体尺寸、关节枢轴、可视模型和命中区。
  - **实体接触**。每人 15 个 Cannon 刚体，14 个球铰关节（求解器 24 次迭代）。用盒体和球体近似各段承重体积，开启地面与非相邻肢体自碰撞。每个 120 Hz 物理子步先刷新接触与承重，再计算平衡和关节控制，最后按约化转动惯量在速度空间施加内部旋转阻尼与收紧后的解剖学限位（含限位软区缓冲与单向越界阻尼，并由 `dummyJointDamping` 调节整体关节阻尼）。把近地刚体的长轴投影到地面，用实例化软阴影表现鞋底、躯干和残段的接地位置。阴影随高度扩散、淡出，不参与碰撞。
  - **射线命中**。头、颈、胸腹以及两侧大臂、小臂、手、大腿、小腿、脚共 16 区。程序化人偶的射线碰撞与可见网格共用表面，颈部是随胸部刚体移动的独立分区。断裂后的近端与远端各自使用封口残段检测命中。面板「显示分区碰撞箱」可检查射线网格。
  - **假人分块伤害**（直击和跳弹共用，钢靶规则不变）
    - **靶位配装**。开场五个靶位各自从 `armorLoadouts.js` 的 14 套 Pilot 导出配置中无重复抽取；随机模式下场上 5 个假人不会出现重复配装，重生重抽时优先从最近 3 轮（近 15 次抽取窗口）中出现次数最少的可用配置里随机选取。青色标牌代表随机，死亡重生时重抽。橙色代表指定，重生保留。面板换装立即复位所选假人，刷新网页恢复随机。生命与体力取面板上限。
    - **独立甲片**。`rangeArmor.js` 用随体段运动的可见甲片网格作射线碰撞，系带等零级装饰不参与。依距离结算至首个素体、其它物体或未穿透层，推土机外甲（含金属面罩）按 4.5 级判定穿透，耐久、体力减免、材质和配色沿用 4 级。各套装同一甲片与其饰面共用耐久且单次只计一次。缝隙可命中基层或素体。基层护甲套用对应部位与等级的耐久表并正常损耗破甲，盔壳破坏带走挂载面罩，贴脸面具独立。破甲立即移除对应碰撞，下一次可命中后层。16 格显示各区剩余最高等级及甲片总耐久比例。受击时仅实际命中的甲片（含其饰面/包边）高亮闪烁青蓝，未击穿或仅擦甲时不触发素体闪烁；直击或穿甲/部分击穿命中素体时，对应素体部位与被穿甲片同步闪烁。
    - **入射角与擦甲**。直击与跳弹均取首个命中面的世界法线，先中甲片用该片，直接中素体用身体。0° 垂直，90° 掠射。以下三组曲线各自独立配置角度区间与上下限（区间外取端点，同角度时超过阈值取最小值）：
      1. 体力伤害、受击冲量和击倒冲量共用线性倍率（`dummyAngleFull` / `dummyAngleGrazing` / `dummyAngleMax` / `dummyAngleMin`，默认 0°→80° 从 1 降至 0.25）；各层体力抗性保留，未碰到有效素体再乘仅中甲片体力倍率（默认 0.25），该额外系数不影响冲量；
      2. **穿甲等级**（唯一定义：`dummyPenAngleFull` / `dummyPenAngleGrazing` / `dummyPenMax` / `dummyPenMin`，支持浮点 0–8，默认 0°→80° 从 1 降至 0；跳弹在此基础上减 1）；
      3. **穿甲伤害（护甲伤害）**（唯一定义：`dummyArmorDmgAngleFull` / `dummyArmorDmgAngleGrazing` / `dummyArmorDmgMax` / `dummyArmorDmgMin`，默认 0°→80° 从 20 降至 5）。
      角度不直接缩放肉伤（仅通过有效穿甲等级间接影响是否击穿）。
    - **逐层结算**。直击和跳弹都按距离追踪同一假人，射线穿过甲片后必须碰到仍有效的素体才产生肉伤，按实际相交部位结算。只擦到甲片时仍扣甲耐久并保留体力、冲量反馈。多层依次传递剩余肉伤，未击穿即停止，破甲当发按扣耐久前的比例判定。1–5 级护甲按等级独立分组配置体力减伤与全部 14 部位甲片耐久（`dummyArmorDurability.lv1..lv5`：头盔、面罩、面具、护颈、上躯干、下躯干、上臂、护肘、小臂、手套、大腿、护膝、小腿、鞋甲），不再使用统一等级耐久倍率。
    - **等级差**。有效穿甲与护甲等级均支持浮点数。零耐久直通。护甲等效等级随当前耐久连续变化：`effArm = max(0, armorLevel − (1 − R))`。`effArm > pen` 为未击穿（肉伤 0；令 `gap = effArm − pen`，`gap ≤ dummyBlockFullRange` 时全额护甲伤害，`dummyBlockFullRange < gap < dummyBlockFullRange + dummyBlockFalloffRange` 时线性衰减至 0，超出衰减范围则无护甲伤害）；`pen − dummyPartialRange < effArm ≤ pen` 为部分击穿（范围 `dummyPartialRange` 默认 `1`，例如穿甲 `2`、范围 `1.5` 覆盖 2 甲 100% 至 1 甲 50%；按 `u = (effArm − (pen − range)) / range` 线性映射肉伤 `P_base + (1 − P_base)(1 − u)`，甲伤 `baseArmorDmg × dummyPartialArmorMult`）；`effArm ≤ pen − dummyPartialRange` 为击穿（全额肉伤，甲伤倍率按 `pen − armorLevel` 从 `dummyPenBaseMult` 线性升至 `dummyPenMaxMult`）。8 项曲线参数均在 `CONFIG.dummy` 与面板「护甲耐久与穿甲结算 (Armor & Pen)」可调并做上下限校验；单层规则与校验见 `armorDamage.js`，执行 `node tools/test-armor.mjs` 验证。
    - **核心和局部生命**。面板「核心生命值 / 最大体力值」决定上限。头 50（归零即死）、颈 40（破坏不立刻死亡，保留至少 1 HP 并立即进入击晕且不可恢复，同时触发超快速致命流血 `dummyNeckBleedDps` 默认 65 HP/s 直至死亡）。左右大臂和小臂各 45、手各 25、大腿和小腿各 60、脚各 30。默认核心传导率为头颈与躯干 100%、上肢 40%、下肢 50%。单侧上肢与单侧下肢各自设有核心传导上限（`dummyArmTransferCap` 默认 25 HP、`dummyLegTransferCap` 默认 40 HP）。核心归零即死。
    - **躯干破坏**。上躯干与下躯干分别有 45 和 35 点局部 HP，可在「分块生命与核心传导」调整。首次归零时各增加一处流血，保留完整模型、碰撞与护甲结算，重复命中同一块不再叠加流血。每次命中躯干都按完整减伤后伤害乘传导率扣核心，包含越过破坏阈值的伤害。
    - **中段断裂**。大臂、小臂、大腿、小腿破坏后，移除该段中间约 20%，两侧各保留约 40%。断点同时散出外壳碎片，臂段 14 片、腿段 18 片。近端用临时刚体连接原肩、肘、髋或膝，远端保留原有下游关节和独立碰撞。残段使用封口几何体。复位移除临时刚体、约束、残段和碎片，恢复原始尺寸、质量、关节、碰撞和素体。
    - **装备脱落**。头部命中致死时，盔壳和仍在位的面罩作为一个整体飞出，独立于头部碎裂判定。贴脸面具随头部碎裂单独掉落。肢体破坏时，该段及连带脱离段的在位甲片分别掉落，饰面跟随所属甲片，基层与系带不单独掉落。耐久耗尽时，基层护甲沿体段分四节，每节按横截面切成四块，最多产生 16 块，颜色由原材质底色与顶点色相乘。普通甲片按原模型随机切成 2–3 大块，头盔、金属面罩和贴脸面具每件仅切成两半。亚克力面罩耐久耗尽后切换为双层错位碎纹的乳白半透明材质，镜片中部向内弯折，命中处加深凹陷，边缘保持连接，模拟胶层黏合的镜片与框架整件脱落。按每片甲首个交点的世界法线反射入射方向，略向外偏转，初速 2.1–2.6 m/s，再叠加切向散开、轻微上抛与身体运动，保证离开甲面的速度至少 0.75 m/s。若同时发生肢体破坏，已碎的甲片优先分块，其余完好装备整件脱落。脱落外观不参与命中判定，落地弹跳后回收，复位立即清除。
    - **头部过量伤害（Overkill）**。头部局部 HP 首次归零即致死，碎裂另作一次随机判定。过量伤害为该发减伤后头部伤害减去命中前头部剩余 HP。碎裂概率为 `clamp((过量伤害 − 起始过伤) / 爬升区间, 0, 1)`。在「分块生命与核心传导」可调起始过伤（`dummyHeadOverkillThreshold`，默认 10 HP）和爬升区间（`dummyHeadOverkillRange`，默认 75 HP）。默认过量伤害不超过 10 HP 时头部完整，达到 85 HP 时必碎。只耗尽核心、头部仍有 HP 时不判定碎裂。
    - **碎裂**。手脚破坏或头部碎裂判定成功时散成短时外壳碎片，原刚体及射线碰撞箱停用。颈部破坏则转入击晕并触发超快速致命流血，保留颈部与头部连接。碎片受重力、地面碰撞和衰减影响，不参与伤害结算。
    - **传导与流血**。四肢未破坏时按局部实际扣血乘传导率扣核心并计入该侧肢体已传导额度；断肢或手脚碎裂当发立即结算该侧肢体在传导上限内剩余的可传导伤害并扣减核心（不再额外按本发溢出扣血），之前的有效伤害保留。后续命中残段只施加局部冲量，不扣本体生命、体力或护甲，也不计命中、不新增流血。每个非致死断口新增一处流血，连带脱离不重复计数。每处默认每秒扣 3 点核心 HP，可叠加，击晕和恢复时持续。复位恢复全部生命和护甲，清除流血、失衡和残余动量。
    - 假人名牌（靶位编号 + 配装名，青色随机 / 橙色指定）以世界空间地面贴图直接平铺印在各假人脚前地面上，解锁鼠标后直接点击地面名牌即可换装；头顶血条与体力条宽度缩短 50%，仅在命中后短暂显示 2.4 秒（异常或流血时附带状态徽章，击晕/起身进度叠在体力条上）；屏幕中央 `#combat-feed` 同一空间顺排显示 `KILL / ARMOR BREAK / STUNNED` 与无边框渐变底的命中细节（`状态 · 肉-X · 甲-Y` + 下方一条核心血条），2 秒无新受击后淡出。面板「分块生命与核心传导」可调血量、传导率与流血速度，「护甲耐久与穿甲结算 (Armor & Pen)」按 1–5 级分组可调全部 14 部位耐久、体力减伤与 8 项穿甲曲线参数。
    - **全身受击与平衡**。受击强度由体力减伤、部位倍率和全局冲量决定。局部偏心冲量受刚体质量限制，其余冲量与 `dummyWholeBodyKnockbackMult` 附加量按仍连接的各块质量与高度分配。冲击按剩余质量积累短暂失衡，降低姿态增益。失去上肢时按缺失侧与质量侧倾补偿。
    - **站姿与部位反应**。默认强辅助下朝向 +Z，左脚在前，双脚横距 0.32 m、纵距 0.23 m，膝微屈。呼吸带动胸、髋与双手轻微移动。每发按入射方向、胸部到命中点的水平力臂和实际速度变化记录独立动作，最多同时叠加 10 发。前 55 ms 顺力转肩，至 250 ms 消退，后续收势在 460 ms 内完成。头颈受击有头部滞后与收颏，腹部受击卷腹，手臂受击收肘并外摆，腿部受击降低骨盆并向另一侧移重。弱辅助保留躯干扭转与倾斜，脚步由支撑区决定。
    - **强辅助冲量池**。水平冲量按连接质量换算速度变化，同向叠加、反向抵消。池值上限为迈步阈值的两倍，停击后线性排空，AR (JE) 默认 370 ms。单发也能迎力。达到迈步阈值且满足以下任一条件时迈步：相邻水平冲击相隔不超过 250 ms，或短时合速度达到面板击倒阈值的 46%。
    - **换脚撑停**。纵向受力先收落后脚，侧向受力先打开同侧脚，横距大于 0.43 m 时改收另一脚。第一步 0.18 m，持续受击时第二步从 0.32 m 缩至 0.14 m，后续步幅 0.095–0.14 m。每步摆动 0.29 s，等待接地 65–160 ms。追加受击不改变当前落点，下一步按最新方向规划。停止受力或达到步数上限（`dummyStepLimit`，默认 2）后收步，站稳后保留新脚位。足距与步幅均乘模型缩放。
    - **主动迎力**。强、弱辅助沿水平合冲量的反方向调节躯干。受击后先退让，65–165 ms 逐步进入迎力（抗冲击姿势），单次抵抗幅度上限 46%，快速连击上限 100%。连击刷新方向和保持时间，末次命中 80 ms 后按受击回正时间撤除抵抗。强辅助通过髋部侧移、膝踝逆解、摆臂和落地屈膝承接位移。进入抗冲击姿势后，上半身（`upperBody`）受击按抵抗进度大幅减少体力消耗（`dummyBraceUpperStamRed`，默认满抗冲击减伤 75%）。
    - **过载与体力耗尽**。先结算伤害，再依次判定死亡、体力归零击晕、冲量击倒。击倒使用独立的水平速度向量，按 230 ms 时间常数指数衰减，并采用独立于视觉受击冲量的部位击倒倍率（`dummyKd*`，默认：上肢 `0.45` 最低、胸部 `1.0` 正常、头/颈/腹部 `1.35` 较高、下肢 `1.75` 最高，可在「主动平衡 → 冲量击倒部位倍率」调节）。阈值为 `dummyKnockdownSpeed × (0.78 + 0.22 × 剩余体力比例)`。单次大冲击或多次同向受击都可触发，两种辅助模式均生效。**有体力被击倒时（清醒击倒）**，假人不会完全瘫软，而是保留关节控制力（950 ms 卸力）试图撑住：向后倒下时转体并用单侧健在手臂向后/斜后方探地缓冲（前倒双臂前撑、侧倒单臂侧撑），屈膝降重心；撑地肢体接触地面后即对躯干与骨盆施加承托缓冲力减缓下坠并阻止完全倒地，随即在 `caught >= 0.14 s` 或落地后快速转入肢体辅助起身。击晕则等待晕眩计时结束，并至少完成接地后 160 ms 的缓冲或已失能 1.6 s，回满体力后起身。
    - **弱辅助（关闭强辅助时）**。沿预测点超出接地脚水平支撑区的方向迈步，默认步数上限为 2（`dummyStepLimit`）。站姿各段不追踪世界位置，仅在有脚接地时向上辅助骨盆，默认最多为当前体重的 62%。脚底附加静摩擦受接触反力限制。按预计髋位和腿长限制地面落点，两脚横向间距限制为模型缩放乘 0.16–0.50 m，前后间距不超过模型缩放乘 0.30 m。摆动脚须先离地，再在目标附近低速接地至少 42 ms，平均地面反力超过体重的 4% 才计一步。按最新预测点判断是否换脚。双脚接地、预测点在支撑区内且水平速度低于阈值持续 0.38 s 后保留新脚位。单步超时 0.72 s、收稳超时 1.6 s、支撑中断超过 0.14 s、髋部过低、无可达落点或已达上限仍需迈步时，进入冲量击倒与起身流程，不触发击晕计时。
    - **调试与调参**。「Dummy → 主动平衡」可切换强辅助，调整受击迈步阈值、冲量池排空时间、冲量击倒阈值、起身时长、预测时间、弱辅助迈步余量、步数上限、站稳速度和弱辅助力上限。打开「显示平衡调试」后，青点为重心地面投影，橙圈为预测点，绿色标记为接地脚。标签显示编号、状态（含起身）、摆动侧、完成步数与接地侧，强辅助还显示当前池值和阈值，独立于血条显示。
    - **腿部失能姿态**。按最靠近躯干的破坏部位决定姿态。仅失去脚时降低髋部并向缺失侧倾斜站立，双脚均失去时仍保持倾斜站姿。任一小腿破坏后双膝跪立，健侧小腿向后折。任一大腿破坏后坐立，剩余腿段向前伸。以髋、膝、踝枢轴与模型缩放计算目标，头、胸和仍连接的手臂维持防守姿势。击晕结束后恢复对应姿态。
    - **位移与回正**。`dummyHitSpeed` 控制清醒时全身初速度倍率，`dummyHitTravel` 控制单位速度对应的位移，`dummyHitRecoveryMs` 控制回正时间。位移从上一发的剩余偏移叠加，上限 0.42 m 乘模型缩放。强辅助下先放松上身水平回正，45–140 ms 内恢复刚度。骨盆沿冲量方向让位，肩背和头部角度叠加在脚步产生的实际位移上。
    - **失能与落地**。失能时立即撤掉站位锚定，从真实父子关节相对角过渡到收颏、转腰、错膝和松臂。方向和偏转侧取自入射水平分量、命中偏心和已有运动。普通倾倒前 320 ms 非对称屈膝折髋，直倒及已跪坐时跳过屈膝。清醒击倒时向前或向侧方伸臂缓冲。关节力矩按父子约化惯量成对施加，重力和接触始终生效。接地摩擦 0.78，回弹 0。主体落地后加大关节内部旋转阻尼并限制各肢节最大角速度（`dummyRagdollMaxSpin`，默认 9 rad/s，落地与末梢进一步收紧），低速微颤收敛静置以呈现真实重量感；35–340 ms 撤去残余控制，追加受击缩减偏心力臂并仅施加原强度 36% 的冲量。已倒地时转死亡不重新建立站位或补推。死亡复位计时取各项卸力时长和绷紧剩余时间的最大值，再加 2 s，最后 0.8 s 闪烁。
    - **按落姿起身**。以当前骨盆位置和各段实际旋转为起点。胸前向量的竖直分量大于 0.38 时按仰卧处理，手向后撑、卷腹坐起。小于 −0.38 时按俯卧处理，双臂前撑、膝盖收拢。其余按侧卧处理，优先向贴地侧移重。有体力清醒撑住后的起身会转体用支撑侧手臂推起并沿用较高初始增益（`quick` 时长为 `0.62×`），缺手时改用前臂，缺前臂时收肩并向健侧偏移。前 31% 时间混入支撑姿势，27%–62% 转入半蹲，48%–96% 伸膝抬髋。保留断肢后的倾斜站姿、跪姿或坐姿。总时长由 `dummyRiseMs` 设置，AR (JE) 默认 800 ms。起身前 68% 仍受力但免于重复冲量击倒，击晕和死亡可随时中断。起身后半段会直接过渡至对应导致其倒地的冲击方向的**抗冲击迎力姿势**（维持约 0.43 s），若期间无后续冲击再随回正时间平滑恢复直立战斗站姿。
    - **腿部绷紧与直倒**。面板「Dummy → 倒地与失力 → 腿部绷紧与直倒」保留击晕、死亡开关与各组概率。仅完整站姿首次失能且髋部足够高时抽取，冲量击倒不抽取。触发后暂时限制双膝、双髋和腰部相对弯曲，脚踝可动，不锁定世界位置。末段最多 180 ms 平滑放松，断腿、苏醒和复位立即解除。
    - **倾倒方向与速度**。跟随受击时保留前后、侧向及斜向的水平分量，缺少方向时参考躯干速度，静止时默认向后。直倒可改用向前（+Z）、向后（−Z）或随机前后。按各段站立高度补足所选方向初速度，设为 0 时不补速。
    - **失能分组**。头颈直接致死、持续流血致死、普通击杀和击晕各有独立参数，控制附加速度、直倒概率与五项卸力时长。
    - **附加速度**。沿水平倾倒方向给仍连接的身体一次性加速，按各段高度加权。触发直倒时先补足倾倒初速度，再叠加分组附加速度。设为 0 可关闭本组附加速度。晕中追加命中不会重复触发。
    - **关闭时长**。每组可设置肢体关节、相对位置回正、相对平动阻尼、重力补偿、骨盆相对躯干回正的卸力时长，范围 0–3000 ms，0 表示立即关闭。关节和位置弹簧只约束相对姿态，重力补偿只沿竖直方向。击晕各项最多占本次晕眩时长的 80%，晕中转死亡继承已有增益。
- 枪口火光与光源：M4 A2 鸟笼消焰器多瓣交叉星芒（正视 2 层星芒 + 3 片轴向火舌面，程序化 Canvas 纹理，`AdditiveBlending`，`toneMapped: false`），每发随机旋转/缩放/纹理变体并在开镜时略微缩放（`1.0 → 0.72`），持续 `36ms` 非线性衰减（星芒 `k^1.8`、轴向火舌 `k^1.9`）；`muzzleLight` 前移并抬高至 `(0, 0.018, -0.535)`，衰减期色温由白黄 `0xffe4ad` 过渡至深橙 `0xff6a1a`，强度 `k^2` 衰减并带每发随机微抖（`0.85–1.15×`）；每次开火同步喷出 5–7 颗带重力与速度朝向的枪口火星（20 个对象池，挂 `viewmodelRoot`，仅 viewmodel layer）。
- 地图中央静态展示：`(0, 1.16, -9.5)` 放置 GLB 枪模 clone（旋转 `Y = π/2`，浅灰材质），下方 `(0, 0.5, -9.5)` 为 `0.30 × 1.00 × 0.30` 展示台；隐藏镜片、全息分化、`userData.isVfx` 特效网格（含火光、热辉等）、Sprite 与旋转中心，不参与碰撞。
- 三层解耦烟雾：64 个 `THREE.Sprite` 对象池改挂 `viewmodelRoot`（脱离 `gun` 后坐力抖动，仅 viewmodel layer），使用 3 张程序化 128×128 絮状云团贴图与缓速旋转；分为枪口冲击烟（每发 2 团、高初速强空气阻力）、抛壳窗热烟（每发 1 团）、以及由 `barrelHeat` 驱动的停火/连发枪口与抛壳窗袅袅余烟。
- 抛壳、枪机往复与连发积热：
  - **5.56×45mm 抛壳**：48 个缩颈黄铜弹壳对象池挂于世界空间（`scene`，`layer 0`），开火约 `12ms` 后从抛壳窗 `EJECT_PORT_LOCAL` 世界坐标向右上方抛出并继承玩家水平移动速度；每帧通过 `Raycaster` 对 `collidables`（地板、四面墙体、静态/移动靶标）做扫掠碰撞检测，按表面法线反弹并衰减速度与角速度，落地稳定后侧躺休眠于地面，总寿命 `10s`（末尾 `0.4s` 缩小淡出），碰撞时触发弹壳落地音效。
  - **枪机往复与防尘盖**：优先查找 GLB `BoltCarrier` 节点，若当前 `gun.glb` 未拆分则在抛壳窗处自动挂载程序化暗色抛壳窗凹槽、往复枪机片与铰链防尘盖；首发射击弹开防尘盖，每发驱动约 `46ms` 的枪机后坐抽动与复进动画。
  - **连发积热（`barrelHeat` / `brakeHeat` 0–1，枪管与止退器独立计算）**：
    - **枪管发热（`z = -0.100 ~ -0.540`）**：由 `barrelHeatPerShot` / `barrelHeatCoolRate` / `barrelHeatCenter` / `barrelHeatGrad`（位置渐变硬度，`0–2.0`，默认 `0.75`）/ `barrelHeatIntensity` 与 `barrelHeatColorLow/Mid/High` 控制。
    - **枪口止退器发热（`z = -0.540 ~ -0.599`）**：独立状态 `brakeHeat` 与独立参数 `brakeHeatPerShot` / `brakeHeatCoolRate` / `brakeHeatCenter` / `brakeHeatGrad`（位置渐变硬度，`0–2.0`，默认 `0.0` 即整体同时平滑渐变，无硬性过渡）/ `brakeHeatIntensity` 与 `brakeHeatColorLow/Mid/High`，带止退器开槽遮罩，升温与散热节奏可独立于枪管调节。
    - 两者任一超过 `0.20` 后在枪管及止退器上方持续生成 6 个轻量上升热浪扭曲微光 Sprite（挂 `viewmodelRoot`），并同步增强枪口余烟频率与浓度。

---

## 11. 音效（干湿分离 5.56mm 步枪开火 + 低频胸腔冲击 + 42ms 单复音枪机 Foley）

- 敌人的枪声和脚步使用世界空间声像与距离衰减。枪声复用干声采样，脚步随步态落脚触发，16 m 外静音。

页面启动时非阻塞预取 `audio/m4_556_dry.wav`（来自 *Snake's Authentic Gun Sounds* 的原版 5.56mm 步枪纯干声实录，44.1kHz 16-bit 立体声，1.00s）、`audio/m4_556_tail.wav`（由原包干/湿双版本差值提取的纯净自然空间尾音，1.91s）、`audio/m4_bolt_fast_01..02.wav`（来自 CC0 实录库 *The Free Firearm Sound Library* 的 42ms 零前摇 AR-15/M4 枪机金属瞬态）与 `audio/m4_shell_drop_01..03.wav`（来自 *Sonniss GDC 2020* `SculpTunes` 的 3 条弹壳落地弹跳实录，出处见 `audio/CREDITS.md`）；首次点击锁鼠标时初始化 `AudioContext` 并异步解码；主增益 0.5，经 `DynamicsCompressor`（threshold -14，ratio 6）。若主枪声采样尚未解码完成或加载失败，自动静默回退到程序化 Web Audio 枪声合成，不阻塞启动、不报错。

- **开火音效（四层干湿分离，总控 `shotEnabled` / `shotVolume`，且支持逐层独立开关、音量与延迟 A/B 调试）**：
  - **主枪声干声轨（`audio/m4_556_dry.wav`）**：受 `mainShotEnabled` / `mainShotVolume` / `mainShotLowShelfDb` / `mainShotDelayMs`（默认 `0ms`）控制；跳过前 6ms 环境底噪前置段（`start(t + delay, 0.006)`），经 `165Hz` `lowshelf` 低频架式均衡（默认 `+5.5dB`，设为 `0` 即无 EQ 原声）；连发时新枪声到来会在 `45ms` 内平滑收掉前序干声尾段，避免高射速堆叠浑浊；
  - **自然空间尾音轨（`audio/m4_556_tail.wav`）**：受 `tailEnabled` / `tailVolume` / `tailDelayMs`（默认 `0ms`）控制；连发时自动执行**尾音动态避让（Tail Ducking）**——新开火立即将前序活跃尾音压低至 `12%` 并在下一发时平滑淡出停止，彻底消除连发尾音堆叠糊感，而单点或停火瞬间最后一发完整释放 `1.91s` 自然回音；
  - **低频胸腔冲击层（Sub-Bass Punch）**：受 `subPunchEnabled` / `subPunchVolume` / `subPunchDelayMs`（默认 `0ms`）控制；紧致低频瞬态（正弦波 `115Hz → 44Hz` / 42ms，经 `180Hz` 低通，2ms 起音、90ms 指数衰减），补足 `<120Hz` 低频冲击且 800+ RPM 连发干净利落；
  - **42ms 单复音枪机 Foley 层（`audio/m4_bolt_fast_01..02.wav`）**：受 `boltFoleyEnabled` / `boltFoleyVolume` / `boltFoleyDelayMs`（默认 `14ms`）控制；零前摇 42ms 极短金属撞击瞬态（`14ms + 42ms = 56ms`，轻松跟上 800–1080 RPM），严格**单复音截断（Monophonic Voice Steal）**——下一发触发时 6ms 内平滑截断上一发残余机械声，经 `420Hz` 高通并微偏右侧抛壳窗声像（`pan = +0.14`）。
- **弹壳落地音效（`audio/m4_shell_drop_01..03.wav`）**：在世界空间弹壳与地板/墙体/靶标发生有效碰撞（法向速度 `> 0.35 m/s`，单壳最多触发 3 次且间隔 `> 70ms`）时触发（受 `shotEnabled` / `shotVolume` 控制），轮播 3 条实录采样并提高播速至 `1.08–1.22×` 以贴合 5.56mm 轻量黄铜清脆音色，按撞击法向速度缩放音量，经 `650Hz` 高通与相对相机的世界空间左右声像（`pan ∈ [-0.85, +0.85]`）输出；最大并发 6 个声部（超出时截断最早声部）；若采样尚未解码完成则静默回退至极短程序化双音金属碰撞声。
- **命中反馈音（`playHitSound`，仅假人触发，实录采样 + Web Audio DSP 混合）**：页面同步预取并解码 6 条 44.1kHz 单声道短音效（`audio/hit_body_01..02.wav`、`audio/hit_armor_01..02.wav`、`audio/hit_armor_break.wav` 来自 Sonniss GDC，另有原创合成的 `audio/kill_kick.wav`，见 `audio/CREDITS.md`），未就绪时自动回退到同声学结构的多层 Web Audio 合成：
  - **触发范围与混音避让**：钢靶不触发 `playHitSound`（仅播 3D 世界材质弹着音）；假人命中时通过 `shotBusGain` 在 `3ms` 内按 `hitDuckingAmount` 真实压低全部枪声层（主干声 / 尾音 / 低频冲击 / 枪机 Foley）并在 `52ms` 内回弹，弹壳与 3D 表面弹着不受避让；连发新命中会在 `6ms` 内快速截断上一发主命中声部；
  - **普通命中 / 护甲分级 / 爆头与有甲爆头**：无甲命中叠加实录肉感拍击 + `290Hz → 105Hz` 紧凑肉感底托 + `1850Hz` 确认音头；护甲命中按 `armorLevel`（1/2/3 级）对播速、低通截止与低频板体冲击做轻脆 → 扎实 → 低沉厚重分级；爆头音默认开启，直击或跳弹首个接触点为裸露头部且生命伤害大于零时触发，无需击杀。与普通命中共用打肉采样及混音，保留独立开关、音量及命中点 HRTF 空间音，参考距离 12m。先命中头盔时即便穿透或破甲也不触发该音效，按普通护甲分级反馈；开启 `hitComboPitch` 时，`0.65s` 内连中最多 8 层逐发提升 `+2.5%` 音高，且仅作用于中高频确认与脆裂层，低频底托保持固定音高不发薄；
  - **独立非截断错峰确认层**：护甲命中与破甲均为 2D 反馈，破甲（`isArmorBreak`，错峰 `15ms`、`hit_armor_break.wav` 碎裂爆发）直连 `masterGain`，不被连发截断。击杀确认（默认关闭，`isKill`，错峰 `14ms`，`kill_kick.wav` 为 240ms 单次低沉底鼓，音高快速下滑至约 52Hz，25Hz 高通，普通与爆头击杀同音高，爆头仅提高音量，未解码时以单次正弦扫频回退）与假人击晕（`justStunned`，错峰 `18ms`、`215Hz → 72Hz` 暗哑失衡闷击 + `550Hz` 低通冲击，击杀时覆盖击晕）直连 `masterGain`，不被连发截断。
- **表面材质弹着音（`surfaceImpactEnabled`）**：命中 `collidables` 时按命中表面与假人护甲等级区分声学路径，支持 3D HRTF 空间定位、空气高频吸收、距离衰减与可选声速延迟（`impactDistanceDelay`，按 `distance / 343` 秒，上限 `180ms`）；最大并发 8 个活跃声部，**满额采用 Voice Stealing**（12ms 平滑淡出截断最早声部，全自动连发永不哑火）；短时间（`0.22s` 窗口内）连续命中金属时，动态压低前序活跃金属声部尾音并收紧程序化共鸣衰减时长（`0.26s → 0.11s`），保证单点有余韵、扫射颗粒分明：
  - **钢靶（`target` / `targetHead` 共用同一套 AR500 钢靶混合音色，不做躯干/头部区分）**：
    - 轮播 4 条紧致裁剪的免版税 AR500 钢靶实录（`audio/impact_metal_01..04.wav`，44.1kHz 单声道 0.42–0.50s，出处见 `audio/CREDITS.md`）作为主体骨架，叠加极短程序化高频拍击瞬态（`4.8–6.2kHz` 噪声脉冲）与 3 个非谐波钢板共鸣模态（`1180Hz` / `1890Hz` / `3120Hz`，带 `±3.5%` 抖动，混比由 `impactMetalRing` 控制）；
    - 在输出前串联温和 `2600Hz` 陷波（`-3dB`）错位避让 2D `playHitSound` 核心确认频段；大角度跳弹同时触发时自动收敛正面钝击能量（`×0.58`）；采样未解码前静默回退至程序化 AR500 合成。
  - **一级甲**。含基层，直击与跳弹的空间弹着和 HUD 命中确认都走无甲肉伤音效，不叠加破甲音。保留爆头、击杀等提示和实际护甲判定。
  - **假人有甲部位（2 级及以上身体/四肢护甲、2 级头甲）**：低中频防弹插板闷响（`210Hz → 72Hz` 陶瓷/凯夫拉吸能闷击 + `1100–1600Hz` 硬板拍击 + `3200Hz` 极短微裂纹瞬态，无金属铃声），受 `impactArmorPlateVolume` 控制。
  - **假人 3 级及以上头甲**：复用干脆金属采样，经 `520Hz` 高通 + 播速提升至 `1.28–1.38×` + `0.24s` 紧凑门控，叠加头盔高频共振模态（`1920Hz` / `3260Hz`），塑造紧凑厚实的防弹头盔金属“铛”声以突出重甲防护（受 `impactArmorPlateVolume` 控制）。
  - **地面 / 墙体（`floor` / `wall`）**：轮播 `audio/impact_concrete_01..03.wav`（采样未解码前静默回退至带通噪声瞬态）。
  - **大角度跳弹（`playRicochetSound`）**：入射角 `>= ricochetMinAngle` 时触发；金属表面（钢靶 / 3 级头甲）强化 `4800Hz` 锐利金属刮擦瞬态并抬高跳弹啸叫（`3400–4500Hz` 起音）与高频反弹泛音（`5600Hz → 2300Hz`），与普通墙面/地面跳弹拉开差异。
- **独立开关与音量（`CONFIG.audio`）**：
  - `shotEnabled` / `shotVolume`：枪声总开关与总音量；
  - `mainShotEnabled` / `mainShotVolume` / `mainShotLowShelfDb` / `mainShotDelayMs`：主枪声干声层开关、音量倍率、低频架式增益（dB）与延迟（ms）；
  - `tailEnabled` / `tailVolume` / `tailDelayMs`：自然尾音层开关、音量倍率与延迟（ms）；
  - `subPunchEnabled` / `subPunchVolume` / `subPunchDelayMs`：低频胸腔冲击层开关、音量倍率与延迟（ms）；
  - `boltFoleyEnabled` / `boltFoleyVolume` / `boltFoleyDelayMs`：枪机运转 Foley 层开关、音量倍率与延迟（ms）；
  - `hitEnabled` / `hitVolume`：普通命中音开关与音量（`0–1.5`）；
  - `headshotEnabled` / `headshotVolume`：爆头音开关与音量（`0–1.5`）；
  - `armorSoundEnabled` / `armorSoundVolume`：护甲命中音开关与音量（`0–1.5`）；
  - `armorBreakSoundEnabled` / `armorBreakSoundVolume`：独立控制破甲碎裂音及其低频冲击（`0–1.5`）。两组均默认开启，音量均为 0.85。读取旧本地设置或导入旧预设时，缺失的破甲参数沿用对应护甲参数；
  - `killConfirmEnabled` / `killConfirmVolume`：击杀确认音开关与音量（`0–1.5`）；
  - `stunSoundEnabled` / `stunSoundVolume`：假人击晕音开关与音量（`0–1.5`）；
  - `hitDuckingEnabled` / `hitDuckingAmount`：命中时枪声总线微避让开关与避让深度（`0–0.6`）；
  - `surfaceImpactEnabled` / `surfaceImpactVolume`：表面材质弹着音开关与总音量（`0–2`）；子分组「弹着材质与单音效音量」提供钢靶音量与单采样音量（`impactMetalVolume` / `impactMetalVol1..4`）、钢板共鸣混合强度（`impactMetalRing`）、假人护甲插板/头甲音量（`impactArmorPlateVolume`）、混凝土音量与单采样音量（`impactConcreteVolume` / `impactConcreteVol1..3`）及跳弹音量（`ricochetVolume`），最终增益按「总音量 × 材质音量 × 单音效音量」叠加；
  - `impactDistanceDelay` / `hitComboPitch`：弹着声速延迟开关与连中音高递增开关；
  - 开关关闭或音量为 0 时直接不创建对应层音频节点。

---

## 12. HUD

- 实战 HUD 在左上显示生命、出生保护或观察状态与本轮击杀。受击红色弧线指向来火方向。生命上限 100，脱战 4 秒后每秒恢复 13 点，归零后 2.5 秒重置交战、回到初始点并保护 2 秒。按 **M** 可开关左下 2D 战术小地图（`#squad-map`，`squadMap.js`），高/矮掩体分别以实心与点状虚线区分，蹲伏单位带青色虚线环，同时显示 5 名士兵任务色与朝向、玩家位置、团队目标记忆、视野前沿及大脑每帧耗时。

- 人偶血条上方用 `DOWN` 表示仍有体力的击倒，用 `STUNNED` 和递减进度条表示击晕，用 `RISING` 和递增进度条表示起身。死亡后隐藏整组血条。
- 动态十字准星：4 条短线，间距
  `gap = 5 + min(accumulatedPitch, 0.5) * 220 + min(hSpeed, 12) * 0.9`（px）；
  开镜时 `opacity = 1 - adsT` 淡出。
- Hitmarker（`#hitmarker`）：单层 4 线 X（无外圈双层 X 与彩色发光滤镜，仅保留轻度深色描边投影 `drop-shadow(0 0 1.5px rgba(0, 0, 0, .95))`），颜色与弹簧外扩动画正交解耦：
  - **颜色**（优先级：击杀 > 3 级甲 > 1/2 级甲 > 无防护）：击杀金色 `#ffd24a`、3 级高额减伤护甲蓝色 `#4fd1ff`、1/2 级护甲（含钢靶 Hitmarker 显示）白色 `#ffffff`、无防护部位（0 级甲）红色 `#ff3b3b`。
  - **弹簧动画档位**（优先级：击杀 > 爆头 > 无防护 > 护甲；保留 `hmState` 二阶弹簧外扩与 `hitmarkerScale` / `hitmarkerKick`）：
    - 护甲收敛档（非击杀、非爆头的 1/2/3 级甲）：1/2 级初速 `65` / 3 级初速 `55`、`restSpread = 4.2`、臂长 `5.6`、线宽 `1.9`、时长 `115ms`；
    - 无防护标准档（0 级甲躯干/四肢）：初速 `105`、`restSpread = 4.8`、臂长 `6.6`、线宽 `2.2`、时长 `130ms`；
    - 爆头夸张档（非击杀爆头，沿用防护等级配色）：初速 `160`、`restSpread = 5.8`、臂长 `8.4`、线宽 `2.6`、时长 `175ms`；
    - 击杀最夸张档（任意击杀，金色）：初速 `215`、`restSpread = 6.8`、臂长 `10.2`、线宽 `3.0`、时长 `260ms`。
  - `#armor-break-badge`（破甲盾牌角标）、`#kill-vignette`（击杀红边）与 `#kill-banner`（TTK/击杀横幅，受 `showKillFeed` 控制）保持独立保留。
- 屏幕中心空心十字：`#center-cross`，30×30 SVG 加号轮廓（`fill:none`、描边），固定在视口中心，不随 ADS 淡出；开关 `CONFIG.aim.showCenterCross`（默认 true），关闭时 `display:none`。
- 预测命中点：见 9.1，开关 `showImpactPoint`。
- 左下状态：`STAND / SPRINT / CROUCH` 与 `HIP / ADS`；第二行末尾的 `#load-status` 显示 `枪模加载 X%`，完成后清空，失败时显示 `枪模加载失败`。
- 包络逼近调试：`#debug-approach` 位于左下状态上方；任一 `envelopeApproachPos` / `envelopeApproachRot` 开启时显示当前 `X` 与对应轴的 `Y`（按该轴当前选择的逼近函数与 a/b/c 计算），关闭时隐藏。
- 未锁定时显示操作提示；`toast` 用于重置 / 复制反馈。

---

## 13. 调参面板（lil-gui）

`new GUI({ title: '手感调参面板 (ESC解锁调节)', width: 320 })`；`maxHeight: 100vh`、纵向滚动；对 `pointerdown / mousedown / click / contextmenu / wheel` 阻止冒泡（**不拦截 mouseup**，否则滑块会黏住）。

七个文件夹（控件清单以 `index.html` 为准，计数不在此维护）：

- 悬浮任意控件时，在鼠标旁显示该控件对应的代码路径（如 `CONFIG.viewmodel.kickZ`）；位移 / 旋转逼近的 a/b/c 显示当前所选函数实际写入的键（如 `CONFIG.viewmodel.envelopeApproachPosF1A`）。
- 面板顶部内置搜索栏，支持按中文显示名与英文变量名模糊匹配，点击结果或按 Enter 自动展开所属文件夹、滚动定位并高亮目标控件。

### UI（界面与调试）

| 参数 | 名称 | 取值 |
| :--- | :--- | :--- |
| `dummyHudStyle` | 假人 UI 风格 | `minimal`（默认：地面世界空间名牌 + 命中短血条 + 居中渐变两行细节与血条）/ `card`（头顶一体化卡片 + 受击抽屉）/ `legacy`（旧版 16 格护甲点 + 命中详情） |
| `panelSide` | 面板位置 (Panel Side) | `right` / `left` |
| `debugCorner` | Debug 位置 (Debug Corner) | `bottom-left` / `bottom-right` / `top-left` / `top-right` |

### 预设（顶部，文件夹外）

| 参数 | 名称 | 取值 |
| :--- | :--- | :--- |
| `deliveryMode` | 交付模式 (Delivery) | `true` / `false`（默认 `true`；开启后隐藏屏幕调试 UI 与全部其它调参项，仅保留右上角退出按钮与必要提示） |
| `preset` | 手感预设 (Preset) | `AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)` |

- 下拉切换立即保存当前预设并加载目标预设（见 2.3）。
- `Reset Preset` 恢复当前预设的出厂值；`Copy Config JSON` 复制当前预设的 `CONFIG`；`Export All Presets` 复制 `{ version, active, presets }` 全部预设；`Sync Defaults`（仅本地显示）直接把当前六套预设写回 `config.js` 与 `guidelines/defaults.md`；`Download All Presets` 直接下载同样结构的 `repechage-presets-<timestamp>.json`；`Import All Presets` 优先读取剪贴板，失败时打开粘贴框，校验后覆盖六个预设并应用 `active`。

### Recoil（默认展开）
控件逐项名称、范围、步长以 `index.html` 中 `const fRecoil = ...addFolder(` 起的定义为准（含子文件夹分组与中文显示名）。


### Curve（后坐力曲线，自定义编辑器）

- 面板内嵌两个 Canvas：上为垂直、下为水平，横轴 0–1000ms，纵轴 -3–+3，画有 `+1` / `-1` 两条标定线和 0 基准线。
- 左键空白处添加关键帧；左键拖动移动；右键删除（至少保留 1 个）。
- 关键帧保存在 `CONFIG.recoil.vertCurve` / `horizCurve`（`[{ t, v }]`），拖动/增删后实时写入 localStorage。
- 采样使用单调三次 Hermite 插值（关键帧之间平滑且不过冲）；倍率可为负，负值反向后坐。
- 编辑器不是滑块，不占用滑块计数。

### Viewmodel（默认展开）

控件逐项名称、范围、步长以 `index.html` 中 `const fViewmodel = ...addFolder(` 起的定义为准（含子文件夹分组与中文显示名）。


### Move（默认折叠）

控件逐项名称、范围、步长以 `ui.js` 中 `const fMove = ...addFolder(` 起的定义为准（含疾跑移速、走→疾跑加速度、疾跑动作过渡/跑射起手延迟/摆动倍率、独立下蹲/起身过渡速度与起身加速倍率）。


### Combat AI（默认折叠）

「Combat AI (实战 AI 与护甲重量)」的控件名称、范围与步长以 `ui.js` 中 `const fCombat = ...addFolder(` 起的定义为准，包含 5 个子文件夹：`护甲重量系数 (查表 · TODO 单件累加)`、`头盔视野惩罚 (FOV)`、`敌人移动与动作过渡`、`掩体包围盒与受压激进度`、`小队角色属性 (可开关)`。


### Aim（默认折叠）

控件逐项名称、范围、步长以 `index.html` 中 `const fAim = ...addFolder(` 起的定义为准（含子文件夹分组与中文显示名）。


### Audio（默认折叠）

护甲命中和破甲各有独立开关与音量。控件逐项名称、范围、步长以 `ui.js` 中 `const fAudio = ...addFolder(` 起的定义为准（含子文件夹分组与中文显示名）。


### Impact（默认折叠）

控件逐项名称、范围、步长以 `index.html` 中 `const fImpact = ...addFolder(` 起的定义为准（含子文件夹分组与中文显示名）。


- `holoFollowsBullet` 未勾选：子弹按权重追全息红点（原逻辑）。
- `holoFollowsBullet` 勾选：腰射保持原逻辑；开镜弹着点由 `impactFollowScreen` 在枪身枪管（0）与屏幕中心（1）之间混合；`holoBulletFollow` 控制全息准星整体跟随弹着点的权重（0 = 枪身基准，1 = 完全跟随）。

### Dummy（默认折叠）

「Dummy (主动人偶)」的控件名称、范围与步长以 `ui.js` 中 `const fDummy` 起的定义为准。使用程序化模型，可查看分区碰撞箱、重置人偶，并在「主动平衡」及「倒地与失力」调节反应。


---

## 14. 已知取舍

- 默认模式下腰射基准是枪管方向、开镜基准是屏幕中心，再按 `hipBulletFollow` / `holoBulletFollow` 追全息红点；不是完全物理弹道。腰射的枪管基准只取方向，射线起点仍是相机。
- 腰射切到枪管方向后，全息点与枪管仍有瞄具高度差（`sightY = 0.0605`）；`hipBulletFollow = 1` 时仍会略偏向全息点，设为 0 才完全按枪管方向。
- 开启 `holoFollowsBullet` 后，开镜弹着点由 `impactFollowScreen` 在枪身枪管与屏幕中心之间混合；全息准星整体再按 `holoBulletFollow` 跟随该弹着点。默认两者都为 1，因此准星与弹着点都在屏幕中心；红点保持在外圈中心，腰射仍保持默认的加权混合。
- 全息分化与枪模共用 `gun` 变换，枪体任何旋转/位移都会带动瞄点与预测命中点；开镜时以护木为旋转轴反解并补偿 kick，净扰动只保留 `adsKickScale`。
- GLB 自带分化是固定在镜片上的贴图，不参与 `holoFollowsBullet` 的弹着点跟随；需要跟随效果时关闭 `useModelReticle`，使用页面可调分化。
- 开镜二段通过分段线性进度实现，位置连续但速率在分段点跳变；`adsSegmentPos` 同时用于开镜与关镜（关镜的切换点为 `1 - adsSegmentPos`）。散布倍率按 `adsT` 线性插值，因此同样继承该二段动画的进度。
- `kickTime` / `returnTime` 控制旋转三轴，`kickTimePos` / `returnTimePos` 控制位移三轴，单位均为 ms；回归只作用于后座弹簧，随机扰动累积不回归。`twoStageRecovery = false` 或 `twoStageRecoveryRot = false` 时，drift 在 `recenterDelay` 后以 `returnTime` 的时标单段回正；开启旋转二段时 drift 并入旋转尾段总值。
- 累计后座是“基准偏移”而不是逐发求和：偏移幅度由 `(y(x) - b)` 决定，最大约 `c × 基础 kick`；偏航 / 滚转方向取最近一发的随机方向。这样既能体现连发累计，也不会无限走偏。
- 枪模二段回正是每轴总值：一段为默认包络，满足起点判据后二段按固定线性速度到 0；位移速度 m/s、旋转速度 rad/s。旋转总值包含 spring + drift，二段触发时两者合并。新开火打断尾段时，旧尾段值冻结为 `base`，新包络叠加在 `base` 上，下一次二段再一起线性回 0。`twoStageRecoveryPos` / `twoStageRecoveryRot` 分别控制位移 / 旋转是否进入二段。
- 六轴后座包络为线性叠加，不设单发上限；旧包络重绘由位移 / 旋转开关分别控制，开火时旧包络会在 `envelopeRetargetRatio × 新包络时长` 处归零。包络逼近的 `x` 常态运行（不受逼近开关与枪模后坐开关影响），停火后默认按 `envelopeApproachDecayTime` 线性衰减，开启 `approachTwoStage` 时改为快速段 + 慢速段；因此连发节奏会影响下一发的幅度、回归时长与散布倍率。
- 负向 kick 使用带符号减法合成，与当前包络直接相加，不会先归零再跳变。
- `recoil.enabled = false` 会立即移除当前相机后坐偏移；`viewmodel.recoilEnabled = false` 会清空枪模 spring / drift / 尾段，但保留 sway / bob。
- 视角后坐的短停重开采用“烘焙”策略：停顿超过 `recoveryDelay` 后重新开火，当前相机位置成为新基准，旧后坐不再继续回正；新一轮二段回正只处理本次连发。枪模二段回正不受此影响。
- 垂直后坐包含固定 + 随机两部分；水平后坐包含固定（带符号）+ 随机两部分。
- 项目没有自动化测试；手感与视觉验收由用户人工完成。

---

## 15. 推送前维护清单

推送前逐项确认，并更新本文件：

1. 行为 / 参数 / 默认值是否与第 2.1 节一致；
2. 面板分组与行为说明与第 13 节一致、控件定义以 `ui.js` 为准，六套预设与第 2.3 节一致；
3. 新增或删除的交互、HUD、场景元素是否写入对应章节；
4. 预设列表、localStorage key、迁移/合并规则与保存时机是否与第 2.2 / 2.3 节一致；
5. `AGENTS.md` 的验证项是否仍成立（控制台无报错、canvas 正常、滑块齐全、预设可切换、交互符合本文件）。
