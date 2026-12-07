# Target Range · WebGL FPS 手感原型

WebGL 第一人称射击手感 Demo：Source 风格移动、ADS、注入式后坐力 / 压枪博弈、二阶弹簧枪模、靶场命中反馈、程序化 Web Audio、实时调参面板与六套手感预设。枪模为根目录 `gun.glb`（M4 + XPS2/EOTech，带 PBR 贴图）。

- 线上页面：https://sawaumi.github.io/repechage-recoil-experiment/
- 仓库：https://github.com/Sawaumi/repechage-recoil-experiment
- 设计规范：`guidelines/design.md`（唯一事实）

## 本地运行

无需安装依赖、无需构建。用任意静态服务器打开仓库根目录：

```bash
git clone https://github.com/Sawaumi/repechage-recoil-experiment.git
cd repechage-recoil-experiment
python -m http.server 8000
```

访问 http://localhost:8000/。也可以用 `npx serve .` 或编辑器的 Live Server。
页面运行时会从 unpkg 加载 three@0.160.0（含 GLTFLoader addon）与 lil-gui@0.19.2，需要联网；枪模从根目录 `gun.glb` 加载。

## 操作

| 输入 | 动作 |
| :--- | :--- |
| 鼠标左键 | 开火（`auto` 按住连发 / `semi` 单击一发） |
| 鼠标右键 | 开镜（默认 hold 按住；可在 Aim 组改为 toggle） |
| W / A / S / D | 移动 |
| Ctrl / C | 按住下蹲 |
| ESC | 解锁鼠标，拖动右上角滑块调参 |

点击画面锁定鼠标。手感预设：`AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)`，开屏默认 `AR (JE)`。武器默认值在 `index.html` 顶部的 `DEFAULT_CONFIG` 与 `FACTORY_PRESETS`。

## 手感预设

1. ESC 解锁鼠标，在面板顶部的「手感预设 (Preset)」下拉切换。
2. 切换时当前调参会实时保存回原预设，加载目标预设的已保存值。
3. 本地开发（localhost / 127.0.0.1）下，六个预设的参数会写入 localStorage，刷新后恢复各预设参数；但开屏固定选中 `AR (JE)`，不恢复上次选中项。线上 Pages 不持久化，刷新回到出厂预设。
4. `Reset Preset` 只重置当前预设。
5. **Import All Presets** 会优先读取剪贴板中的全部预设 JSON；失败时弹出粘贴框，导入后覆盖六个预设。

## 调参

1. ESC 解锁鼠标，拖动右上角面板滑块实时试手感。
2. 满意后点 **Download All Presets**（直接下载 JSON）或 **Export All Presets**（复制到剪贴板）。
3. 运行 `node tools/sync-defaults.mjs`，自动写回 `DEFAULT_CONFIG` / `FACTORY_PRESETS` 并同步 `guidelines/design.md`（见下一节）。
4. 本地刷新确认，提交并 push。
5. 线上约 30 秒后自动更新。

面板改动会存进当前预设并实时保存（仅本地开发持久化）；不写回 `DEFAULT_CONFIG` / `FACTORY_PRESETS` 就不会成为线上默认值。

## 同步浏览器调参到默认值

本地调参保存在浏览器 `localStorage`，推送前用脚本写回源码默认值：

1. 在本地开发页面（`localhost` / `127.0.0.1`）点 **Download All Presets**，会下载 `repechage-presets-<timestamp>.json`。也可以点 **Export All Presets** 复制到剪贴板。
2. 运行：

   ```bash
   node tools/sync-defaults.mjs
   ```

   默认自动读取 Downloads 里最新的 `repechage-presets-*.json`；找不到时读剪贴板。也可以显式指定：

   ```bash
   node tools/sync-defaults.mjs --file presets.json
   node tools/sync-defaults.mjs --downloads "D:/Downloads"
   node tools/sync-defaults.mjs --clipboard
   node tools/sync-defaults.mjs --stdin
   ```
3. 脚本会更新：
   - `index.html` 的 `DEFAULT_CONFIG`（取浏览器里的 `AR (JE)`）与 `FACTORY_PRESETS`（其余预设相对 JE 的差异）；
   - `guidelines/design.md` 的 2.1 默认 JSON 与 2.3 预设覆盖表。
4. 用 `git diff` 检查后提交、推送。

其他参数：

```bash
node tools/sync-defaults.mjs --dry-run   # 只报告会改什么，不写文件
node tools/sync-defaults.mjs --check     # 不写文件；有差异时退出码 1
```

> 脚本会保留 `DEFAULT_CONFIG` 里已有的行尾注释；首次运行可能会重排 `buildFactoryPresets` 与 design.md 2.3 表格，之后重复运行是幂等的。

**注意**：localStorage 按「浏览器 + 地址（协议/端口）」隔离。用 Firefox 调的参数不会出现在 Chrome 里，换浏览器/换端口后请在原页面点 **Export All Presets** 再交接。

## 部署

GitHub Pages：`main` 分支 / 仓库根目录。推送前如果本地浏览器调过参，先在页面点 **Download All Presets**，运行 `node tools/sync-defaults.mjs` 写回默认值，确认 `git diff` 后再提交。

```bash
git add index.html gun.glb
git commit -m "..."
git push origin main
```

构建状态在仓库 **Actions → pages-build-deployment**。新版本生效后如果仍看到旧页面，用 **Ctrl+F5** 强制刷新。

## Git 工作流

```bash
git pull --rebase          # 开始前同步
git switch -c feat/xxx     # 较大改动先开分支

git add index.html gun.glb
git commit -m "..."
git push -u origin feat/xxx
```

分支验证通过后再合回 `main`；只有 `main` 会部署。
新设备上首次 push 需要 GitHub 认证：HTTPS 用 Git Credential Manager 或 PAT，或直接配置 SSH。

## 文件

```text
index.html            # 全部 HTML / CSS / JS
gun.glb               # M4 + XPS2/EOTech 枪模（GLTFLoader 加载，含 PBR 贴图）
guidelines/design.md  # 当前实现设计（唯一事实）
guidelines/fps.md     # 早期需求文档（历史参考）
tools/sync-defaults.mjs # 浏览器调参 → 默认值同步脚本
README.md             # 本文件
AGENTS.md             # 给 AI / 自动化 agent 的项目约束
handoffs/             # 历史 handoff（全部保留；命名与索引见 handoffs/README.md）
```

## 接手已有工作

handoff 不自动读取；需要时由用户指定 `handoffs/` 中的具体文件。运行 / 部署按本文件，设计事实按 `guidelines/design.md`。

## 注意

- 仓库是公开的，不要提交密钥或个人配置。
- 页面依赖 unpkg CDN，离线无法运行。
- `gun.glb` 约 565KB（纯色 PBR 压缩版，按材质合并网格），首次加载需要下载；页面会先进入靶场，枪模随后出现，状态栏会显示加载进度。
- 重命名仓库会改变 Pages 地址，旧地址不会自动跳转。
