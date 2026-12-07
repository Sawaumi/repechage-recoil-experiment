# AGENTS.md

单文件 WebGL FPS 手感原型。`index.html` 是应用主体，`gun.glb` 与 `audio/` 为本地静态资源。

## 先读

- **设计规范**：`guidelines/design.md`。它是当前实现的唯一事实；任何改动先更新它，推送前按其中的维护清单检查。
- **运行 / 验证 / 部署**：`README.md`。执行本地服务器、发布或排查线上问题前，按其中步骤操作。
- **交接记录**：`handoffs/`。保留所有历史 handoff；**不自动读取**，仅在用户明确指定某个文件时阅读。

## 不变量

- **单文件**：HTML、CSS、`<script type="module">` 全部在 `index.html`；不引入构建步骤、包管理器或测试套件。本地静态资源包括根目录 `gun.glb`（由 `GLTFLoader` 加载）与 `audio/`（免版税 `.wav` 步枪开火音效资源）。three@0.160.0（含 addons）、lil-gui@0.19.2 通过 importmap 从 unpkg 加载，运行时需要联网。
- **默认值唯一来源**：`DEFAULT_CONFIG` 是 AR (JE) 预设的出厂默认，`FACTORY_PRESETS` 是六个预设的出厂值；`CONFIG` 是当前预设的运行时配置。预设切换 / 调参会在内存中实时写回当前预设；仅本地开发（localhost/127.0.0.1）会叠加并实时写入 localStorage，线上 Pages 不使用也不保留本地存储，刷新回到上传的默认值。`guidelines/design.md` 是行为的唯一规范。
- **Handoff 保留**：`handoffs/` 下的文件全部保留，不覆盖、不删除；命名与索引见 `handoffs/README.md`。
- **发布**：Pages 从 `main` 根目录构建，push 到 `main` 即上线（检查步骤见 README）。未经要求不要推送。浏览器里调过参时，推送前先点 **Download All Presets**，再运行 `node tools/sync-defaults.mjs` 写回默认值，确认 `git diff` 后提交。
- **公开仓库**：绝不提交密钥、token 或个人凭据。

## 验证

改完后用 README 的本地服务器加载页面（不要用 `file://`），确认四项：

1. 浏览器控制台无报错；
2. canvas 正常渲染，枪模与靶场可见；
3. 调参面板 125 个滑块、21 个复选框齐全，顶部预设下拉含 AK (CS) / AR (COD) / AR (JE) / SMG (TTF2) / SMG (DL) / SG (DL) 六项且切换正常，开屏默认 AR (JE)；Export All / Download All / Import All 可用；
4. 受影响的交互（开火 / 后坐力 / ADS / 移动等）符合规范。

项目没有自动化测试；手感验收由用户人工完成。
