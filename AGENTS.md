# AGENTS.md

单文件 WebGL FPS 手感原型（`index.html` 为应用主体，静态资源：`gun.glb`、`Xbot.glb`、`audio/`）。

## 按需查阅

- **改动行为 / 参数 / 交互** → `guidelines/design.md`（唯一设计事实）。先看顶部目录，**只读相关章节**（面板控件逐项定义以 `index.html` 为准）；改动同步更新对应章节，推送前核对 §15 清单。
- **改动默认值 / 预设** → `guidelines/defaults.md`（脚本生成的默认 JSON 与预设覆盖表，勿手改；由 `tools/sync-defaults.mjs` 维护）。
- **本地运行 / 同步浏览器调参 / 部署排查** → `README.md`。
- **历史交接** → `handoffs/` 仅归档保留（不覆盖、不删除）；仅在用户点名具体文件时读取，不主动打开。

## 定位代码

`index.html` 约 1.2 万行，勿整读。先列区块地图再按行范围读：`Select-String index.html -Pattern '^(/\* -{10,}|// ==== SECTION)'`（`update(dt)` 内另有 `/* ---- 12.x` 子区块）。新增大块代码时补一个 `// ==== SECTION: 名称 ====` 标记。

## 不变量

- **零构建单文件**：HTML / CSS / `<script type="module">` 全部在 `index.html`，不引入构建步骤、包管理器或测试框架；第三方依赖经 importmap 从 unpkg 加载，运行时需联网。
- **配置与存储**：`DEFAULT_CONFIG` 是 `AR (JE)` 出厂默认，`FACTORY_PRESETS` 存六套预设（其余五套相对 `AR (JE)` 覆写），`CONFIG` 为当前运行时配置。仅 `localhost` / `127.0.0.1` 读写 `localStorage`（且开屏固定选 `AR (JE)`）；线上 Pages 不持久化。
- **发布门槛**：`main` 根目录即 GitHub Pages，**未经要求不 push**。推送浏览器调参前先点 **Download All Presets**，再跑 `node tools/sync-defaults.mjs` 写回源码与 `guidelines/defaults.md`，核对 `git diff` 后提交。

## 改动后验证

用静态服务器打开根目录（禁用 `file://`），确认：

1. 控制台无报错，canvas、枪模与靶场正常渲染；
2. 调参面板与 `index.html` 一致，六套预设切换正常、开屏默认 `AR (JE)`，Export / Download / Import All 可用；
3. 受影响的交互符合 `guidelines/design.md`（手感验收由用户人工完成）。
