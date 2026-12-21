# Target Range · WebGL FPS 手感原型

WebGL 第一人称射击手感 Demo：Source 风格移动、ADS、注入式后坐力 / 压枪博弈、二阶弹簧枪模、布娃娃假人与靶场命中反馈、干湿分离 Web Audio、实时调参面板与六套手感预设。

- 线上页面：https://sawaumi.github.io/repechage-recoil-experiment/
- 仓库：https://github.com/Sawaumi/repechage-recoil-experiment
- 设计规范：`guidelines/design.md`（唯一事实）

## 本地运行

Windows 安装 Python 3 后，双击根目录的 `host-8042.bat`（`http://localhost:8042/`）、`host-8021.bat`（`http://localhost:8021/`）或 `host.bat`（`http://localhost:8020/`）。三个静态服务器都仅限本机访问，关闭对应命令窗口即可停止。浏览器会按端口单独保存调参数据。

也可以在仓库根目录手动运行：

```bash
python -m http.server 8020 --bind 127.0.0.1
```

运行时从 unpkg 加载 `three`、`lil-gui`、`cannon-es`，需要联网。

## 操作

| 输入 | 动作 |
| :--- | :--- |
| 鼠标左键 | 开火（`auto` 连发 / `semi` 单发） |
| 鼠标右键 | 开镜（默认 hold；可在 Aim 组切 toggle） |
| W / A / S / D | 移动 |
| Ctrl / C | 按住下蹲 |
| ESC | 解锁鼠标，使用右上角面板调参 |

点击画面锁定鼠标。六套预设：`AK (CS)` / `AR (COD)` / `AR (JE)` / `SMG (TTF2)` / `SMG (DL)` / `SG (DL)`，开屏固定默认 `AR (JE)`。

## 调参、预设与同步默认值

- **实时保存**：切换预设或修改任意控件会立即存回当前预设；仅本地开发（`localhost` / `127.0.0.1`）持久化到 `localStorage`，线上 Pages 刷新回出厂值。`Reset Preset` 只重置当前预设。
- **导入 / 导出**：**Import All Presets** 优先读剪贴板（失败时弹框粘贴）并覆盖六套预设。`localStorage` 按浏览器与端口隔离，跨环境请用导出/导入交接。
- **写回源码默认值**（推送前）：
  1. **浏览器一键同步**（推荐）：用 `host.bat` / `host-8021.bat` / `host-8042.bat`（底层运行 `tools/dev-server.mjs`）启动本地服务后，在调参面板底部点 **`一键同步到源码默认 (Sync Defaults)`**，会直接通过本地 `POST /api/sync-defaults` 写回 `config.js` 与 `guidelines/defaults.md` 并完成校验（仅 localhost 显示该按钮；若服务不支持写回则自动降级下载 JSON）。
  2. **双击脚本同步**：下载完 JSON（或复制 Export All Presets）后，直接双击根目录 **`sync-defaults.bat`**（也支持把指定 JSON 文件拖放到该 `.bat` 上），会自动执行同步、`--check` 校验并显示 `git diff --stat`。
  3. **命令行同步**：运行 `node tools/sync-defaults.mjs`（默认读 Downloads 最新导出，找不到时读剪贴板；支持 `--file` / `--downloads` / `--clipboard` / `--stdin` / `--dry-run` / `--check`）。
  4. 脚本同步更新 `config.js` 的 `DEFAULT_CONFIG` / `FACTORY_PRESETS` 与 `guidelines/defaults.md` §2.1 / §2.3，保留行尾注释且重复运行幂等；提交前建议核对 `git diff`。

## 部署与 Git 工作流

GitHub Pages 从 `main` 分支根目录直接构建，push 即上线（约 30 秒生效；构建状态见 Actions → `pages-build-deployment`，必要时 `Ctrl+F5` 强刷）。

```bash
git pull --rebase          # 开始前同步
git switch -c feat/xxx     # 较大改动先开分支
# 验证通过后合回 main 并推送（浏览器调过参请先同步默认值）
git push origin main
```

## 目录结构

```text
index.html              # 页面入口与 importmap
styles.css              # 页面样式
main.js                 # 初始化、输入与主循环，其他模块见 AGENTS.md
config.js               # 默认值、预设与本地存储
gun.glb                 # M4 + XPS2/EOTech 枪模
dummyModel.js / rig.js  # 程序化素体与尺寸
audio/                  # 开火、枪机、弹壳与命中音效（来源见 audio/CREDITS.md）
tools/sync-defaults.mjs # 浏览器调参 → 源码 & defaults.md 同步脚本
guidelines/design.md    # 当前实现设计（唯一事实）
guidelines/fps.md       # 早期需求文档（历史参考）
handoffs/               # 历史 handoff 归档（见 handoffs/README.md）
AGENTS.md               # 给 AI agent 的项目约束
```

## 注意

- 公开仓库，勿提交密钥或个人凭据。
- 页面依赖 unpkg CDN，离线无法运行；首次进入需下载 `gun.glb`。
- 重命名仓库会改变 Pages 地址，旧地址不会自动跳转。
