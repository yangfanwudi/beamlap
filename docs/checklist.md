# 发布前 20 项打勾

| # | 项 | 状态 |
|---|---|---|
| 1 | 学生认证完成 | 待本人确认 |
| 2 | 已进官方群 | 待本人确认 |
| 3 | 报名页截图显示「学习科研」 | 待本人确认 |
| 4 | 帖子标签只打「学习科研」 | 待发帖 |
| 5 | 标题「学习科研赛道｜梁鉴 BeamLab：…」 | 待发帖 |
| 6 | 【学校】【专业】已写 | 待发帖 |
| 7 | 原创声明已写 | 待发帖 |
| 8 | 主体验链接无痕可开 | 主链已上线 https://hub.vocabfan.online/beamlap/ （200，Pages built）；无痕窗口待本人三验 |
| 9 | 手机 4G 可开、390px 无横向滚动 | 390px 实测 scrollWidth 386；线上 390px 走通「预测→点梁→提交→揭晓」；4G 待本人验 |
| 10 | 备链可开；单文件离线可开 | 单文件已验证离线打开；TRAE 站点已建但接口报 993500，暂不可用 |
| 11 | 首屏有示例梁，不是空应用 | 已验证 |
| 12 | 核心闭环「预测 → 点梁 → 提交 → 诊断」可走通 | 已验证（Q1 判错出 E7、Q2 判错出 E1） |
| 13 | 视频 1–5 分钟 | 未做（帖子与 docs/video.md 分镜待补） |
| 14 | 视频公开可播、无需登录 | 未做 |
| 15 | 视频已嵌在帖内 | 未做 |
| 16 | Session ≥3 | 已达成：S1 / S2 / S3（见 docs/sessions.md） |
| 17 | 截图 ≥3（实际 9 张，每张有说明） | 已完成 |
| 18 | 截图全是本人新作，无旧作/他人截图 | 已完成 |
| 19 | 帖子 6 块齐 + 创作思路 | 草稿已完成：docs/post.md（只差视频链接/时长/平台） |
| 20 | 12/14 12:00 前已发布 | 待发布 |

## 已完成的命令级验收

- `npm run verify`：typecheck 0 error；53 个测试全绿（8 教材算例 + 3 类性质测试 + 交互 11 + 预测 16 + 诊断 11 + URL 4）。
- `npm run build`：`dist/index.html` + 1 个 JS + 1 个 CSS。
- `npm run build:single`：`dist-single/beamlap.html`。
- `node scripts/scan-forbidden.mjs`：输出 `clean`，exit 0。
- `node scripts/check-url.mjs http://localhost:4173/`：`status:200`、`hasTitle:true`。
- `ls docs/shots`：只有 `beam-*.png`（9 张）。
