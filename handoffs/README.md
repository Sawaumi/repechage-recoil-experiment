# Handoffs

本目录永久保留所有阶段性 handoff 文档；**不覆盖、不删除**历史文件。

## 命名

`handoff-YYYY-MM-DD-<后续方向>.md`

- 日期使用该 handoff 的创建日期。
- `<后续方向>` 用简短英文 slug，例如 `preset-tuning`、`pattern-recoil-aim-sway-bob`。
- 同一方向如需续写，新建带新日期的文件，不修改旧文件。

## 使用

- 新会话 / 新设备**不自动读取** handoff；由用户在需要时手动指定具体文件。
- 当前设计事实仍是 `guidelines/design.md`，运行 / 部署仍看 `README.md`。

## 索引

- `handoff-2026-12-02-preset-tuning.md` — 2026-12-02 至 2026-12-03：预设系统、AR (JE)、五/六预设、导出/导入、开火模式、pivot、玩家高度、移动惩罚、bobLength、移动靶与最终调参。
- `handoff-2026-12-03-pattern-recoil-aim-sway-bob.md` — 下一步方向：CS 风格 pattern recoil、Aim sway、细化移动晃动。
- `handoff-2026-12-11-ragdoll-dummy-target.md` — `hit-marker` 分支交接：已完成 COD 级命中反馈升级；下一步方向为基于 `Xbot.glb` + `cannon-es` 的人形布娃娃假人靶子（双血条、击晕双重指数回归、PID 回正、四部位 0–3 级着甲）。
