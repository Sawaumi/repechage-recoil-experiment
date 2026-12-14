# Target Range · WebGL FPS 手感原型

WebGL 第一人称射击手感 Demo：Source 风格移动、ADS、注入式后坐力 / 压枪博弈、二阶弹簧枪模、布娃娃假人与靶场命中反馈、干湿分离 Web Audio、实时调参面板与六套手感预设。

- 线上页面：https://sawaumi.github.io/repechage-recoil-experiment/
- 仓库：https://github.com/Sawaumi/repechage-recoil-experiment
- 设计规范：`guidelines/design.md`（唯一事实）

## 本地运行

Windows 安装 Python 3 后，双击根目录的 `host-8021.bat`，打开 http://localhost:8021/。原有的 `host.bat` 仍使用 http://localhost:8020/。两个静态服务器都仅限本机访问，关闭对应命令窗口即可停止。浏览器会按端口单独保存调参数据。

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
  1. 在实际调参的浏览器标签页点 **Download All Presets**，在下载记录中确认文件名和完成状态。新建的隔离浏览器即使访问同一网址也可能只有出厂值。
  2. 运行 `node tools/sync-defaults.mjs`（默认读 Downloads 最新导出，找不到时读剪贴板；支持 `--file` / `--downloads` / `--clipboard` / `--stdin` / `--dry-run` / `--check`）。
  3. 脚本同步更新 `config.js` 的 `DEFAULT_CONFIG` / `FACTORY_PRESETS` 与 `guidelines/defaults.md` §2.1 / §2.3，保留行尾注释且重复运行幂等。
  4. 推送前用同一个文件执行 `node tools/sync-defaults.mjs --file "<下载文件路径>" --check`，逐项核对六套源码配置与下载内容，确认 `git diff` 后提交。多份下载并存时，写入和检查都显式传入同一个 `--file`。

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
Xbot.glb                # 布娃娃假人模型
audio/                  # 开火、枪机、弹壳与命中音效（来源见 audio/CREDITS.md）
tools/sync-defaults.mjs # 浏览器调参 → 源码 & defaults.md 同步脚本
guidelines/design.md    # 当前实现设计（唯一事实）
guidelines/fps.md       # 早期需求文档（历史参考）
handoffs/               # 历史 handoff 归档（见 handoffs/README.md）
AGENTS.md               # 给 AI agent 的项目约束
```

## 注意

- 公开仓库，勿提交密钥或个人凭据。
- 页面依赖 unpkg CDN，离线无法运行；首次进入需下载 `gun.glb` / `Xbot.glb`。
- 重命名仓库会改变 Pages 地址，旧地址不会自动跳转。
