# 决策记录

## 1. 赛道与件数

- 只做「学习科研 · 梁鉴 BeamLab」。
- 官方群三问（同一账号提交两件是否允许 / 两件是否都进评审 / 报名勾四条只交两条是否影响资格）**尚未获得肯定答复**，
  因此不建第二件、不动 `lightsout/`。

## 2. 本轮范围（2026-12-05）

- 用户决定：在一个对话里完成 T01–T07 的全部功能并部署，部署链接先设为「仅自己可见」。
- 代价：只有 1 个 Session ID。后续真实返工另开对话补齐 ≥3 个，不编造返工经历。

## 3. 与手册的偏差（逐条记录，均为必要偏差）

| 项 | 手册口径 | 本轮实际 | 原因 |
|---|---|---|---|
| Session 数 | 7 个（T01–T07） | 1 个 | 用户选择一次做完 |
| 演示 preset 进入预测 | 未定义 | 自动切到可出题的示例梁，并提示「这个示例只演示不出题，已换到可出题的示例梁。」 | 2 个力偶 preset 只能 explore，必须有出路 |
| Q2 答错的揭晓文案 | 手册只给了 Q1 的「差一点：你点的是 x = …」 | Q2 答错显示「差一点。」+ E1 诊断 | Q2 没有点击坐标可写 |
| 符号约定切换 | 测试要求切换后 E1 仍为 E1 | 符号面板加了「切换符号约定」按钮 | 测试要求可切换 |
| 题型切换 | 12 步流程要求「切 Q2」 | 题卡加了 Q1 / Q2 题型切换按钮 | 流程要求 |
| 分享反馈 | 未定义 | toast「链接已复制。」/「复制失败，请手动复制地址栏链接。」 | 需要操作反馈 |
| 拖拽截图 | 要求「拖动中」 | 截图为拖动完成后的状态（读数与图已同步变化） | 静态截图无法停在拖动中 |
| red team / 试玩 / 帖子 / 视频 | T06 / T07 要求 | 本轮未做 | 需要真实同学试玩原话、真实录屏与【学校】【专业】，不编造 |

## 5. 部署状态（2026-12-05）

### 5.1 TRAE 部署（未完成）

- 站点「梁鉴 BeamLab」已创建成功：仅自己可见，站点 ID `37nv19curueetbsyoi8`。
- 但 `sites get` / `sites update` / `deployments list` / `deployments create` 用同一 ID 一律返回
  `SERVICE_993500 deploy target not found`；`deployments create` 已通过源校验与上传，在创建部署时失败。
  等待 75 秒后重试结果相同；`sites list` 与 `sites list --current-session` 均能列出该站点。
- 结论：平台侧列表接口与单站点接口对同一 ID 的可见性不一致，属于服务端问题。
  按部署技能规则，单站点接口报 `SERVICE_993500` 时只能刷新列表另选站点，而当前列表只有这一个站点；
  规则同时禁止为消除歧义自行创建第二个站点，因此 TRAE 部署在此停止（见 `error.md` 的 E-20261205-04）。
- 站点保留，等平台恢复后重试 `deployments create` 即可把主链切回 TRAE。

### 5.2 GitHub Pages（已上线，当前主链）

- 仓库：`https://github.com/yangfanwudi/beamlap`（公开），`main` 存源码，`gh-pages` 分支发布 `dist/`（含 `.nojekyll`）。
- 线上地址：https://hub.vocabfan.online/beamlap/ （http 与 https 均返回 200；Pages 状态 built）。
- 已验证：`node scripts/check-url.mjs` 返回 `status:200`、`hasTitle:true`；`assets/*.js`（32600 B）与 `assets/*.css`（6149 B）均 200；
  390px 下完整走通「开始预测 → 点梁 → 提交 → 揭晓」，控制台无错误。
- 提交身份：仓库内 `user.name = yangfanwudi`、`user.email = yangfanwudi@users.noreply.github.com`（仅本仓库，避免暴露私人邮箱）。

## 4. 证据

- `docs/shots/beam-01-empty-repo.png`：2026-12-05 14:56 拍摄，画面含完整路径、真正空目录与系统日期。
- 8 个教材算例 + 3 类性质测试全绿：`docs/selftest.md`（由求解器生成）与 `docs/shots/beam-02-tests-8.png`。
- 6 个 preset 的 Mmax 与位置由求解器给出，见 `docs/shots/beam-07-canvas.png`。
