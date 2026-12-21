# AGENTS.md

原生 ES modules WebGL FPS 手感原型（`index.html` 为页面入口，静态资源：`gun.glb`、`Xbot.glb`、`audio/`）。

## 按需查阅

- **改动行为 / 参数 / 交互** → `guidelines/design.md`（唯一设计事实）。先看顶部目录，**只读相关章节**（面板控件逐项定义以 `ui.js` 为准）；改动同步更新对应章节，推送前核对 §15 清单。
- **改动默认值 / 预设** → `guidelines/defaults.md`（脚本生成的默认 JSON 与预设覆盖表，勿手改；由 `tools/sync-defaults.mjs` 维护）。
- **本地运行 / 同步浏览器调参 / 部署排查** → `README.md`。
- **历史交接** → `handoffs/` 仅归档保留（不覆盖、不删除）；仅在用户点名具体文件时读取，不主动打开。

## 模块地图

- `index.html` / `styles.css`：页面、importmap 与样式。`main.js` 按顺序初始化各模块，处理输入、开火、每帧更新与渲染。
- `config.js`：默认值、预设与本地存储。`ui.js`：面板、导入导出与曲线编辑。`curves.js` / `springs.js`：曲线采样、逼近和弹簧。
- `balance.js`：失衡、后撤、换脚、站稳、倒地与起身目标。`ragdoll.js`：人偶、伤害、刚体、关节、接触与 PID。每个 Cannon preStep 先刷新接触，再在 PID 中更新平衡目标，最后限制关节。`dummyHud.js`：人偶状态与调试显示。
- `scene.js` / `targets.js`：场景与钢靶。`viewmodel.js` / `effects.js` / `shells.js`：第一人称模型、动画、烟火与弹壳。
- `combat.js` / `squadBrain.js` / `squadMap.js` / `combatPose.js` / `arena.js`：交战区、小队 AI（2D 白盒 v2 移植）、小地图、持枪姿态。
- `aim.js`：瞄准、命中与反馈分发。`feedback.js`：命中标记、横幅和 HUD。`impacts.js` / `decals.js` / `trails.js` / `audio.js`：弹着粒子、弹孔、轨迹与音效。

只读相关模块。大文件先用 `Select-String -Path ragdoll.js -Pattern 'SECTION:|^\s*function '` 定位，再按范围读。新增大块代码时补一个 `// ==== SECTION: 名称 ====` 标记。

## 不变量

- **零构建原生模块**：项目内模块和静态资源使用相对路径，兼容 Pages 子路径。不引入构建步骤、包管理器或测试框架；第三方依赖经 importmap 从 unpkg 加载，运行时需联网。
- **配置与存储**：`DEFAULT_CONFIG` 是 `AR (JE)` 出厂默认，`FACTORY_PRESETS` 存六套预设（其余五套相对 `AR (JE)` 覆写），`CONFIG` 为当前运行时配置。仅 `localhost` / `127.0.0.1` 读写 `localStorage`（且开屏固定选 `AR (JE)`）；线上 Pages 不持久化。
- **发布门槛**：`main` 根目录即 GitHub Pages，**未经要求不 push**。推送浏览器调参前先点 **Download All Presets**，再跑 `node tools/sync-defaults.mjs` 写回源码与 `guidelines/defaults.md`，核对 `git diff` 后提交。

## 改动后验证

改动对应 HTML / 页面内容后，在根目录用 **`8042` 端口**启动本地服务（`node tools/dev-server.mjs 8042`，支持浏览器内一键同步默认值；禁用 `file://`），打开对应页面（如 `http://127.0.0.1:8042/`、`http://127.0.0.1:8042/squad-ai-v2/`）并确认：

1. 控制台无报错，canvas、枪模与靶场正常渲染；
2. 调参面板与 `ui.js` 一致，六套预设切换正常、开屏默认 `AR (JE)`，Export / Download / Import All 可用；
3. 受影响的交互符合 `guidelines/design.md`（手感验收由用户人工完成）。
