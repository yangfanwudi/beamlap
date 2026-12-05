# 部署

## 主链（TRAE 部署插件）

1. `npm run verify` 全绿（typecheck + test）。
2. `npm run build` → `dist/`（`index.html` + 1 个 JS + 1 个 CSS，无图片/字体/外链请求）。
3. 把 `dist/` 复制到系统临时目录的 `public/`，用部署插件发布为 StaticWeb。
   本轮使用「仅自己可见」；正式发布时改为「所有人可见」。
4. 部署后校验：`node scripts/check-url.mjs <主链>`，要求 `status:200` 且 `hasTitle:true`。

## 备链（GitHub Pages）

1. 在 `beamlap/` 里 `git init` 并提交（`.gitignore` 已排除 `node_modules/`、`dist/`、`dist-single/`）。
2. 推到 GitHub 仓库并开启 Pages。
3. `vite.config.ts` 已设 `base: './'`，可直接放在子路径。

## 单文件兜底

- `npm run build:single` → `dist-single/beamlap.html`（JS/CSS 全部内联）。
- 文件内除 SVG 命名空间 URI 外没有任何 http(s) 引用，断网双击即可打开。
- `beamlap.html#p=ss-point&q=Q1&locked=1` 可直接进入锁定预测态。

## 三验清单

- [ ] 无痕窗口打开主链，首屏 3 秒内出现主按钮「开始预测：最大弯矩在哪？」
- [ ] 手机 4G 打开：390px 无横向滚动，能完成「预测 → 点梁 → 提交 → 看诊断」
- [ ] 朋友设备打开一次
- [ ] 断网双击 `dist-single/beamlap.html` 能打开

## 失败时的切换顺序

主链打不开 → 切 Pages 备链 → 仍不行 → 切单文件（帖子里写清打开方式）。
已上线版本出问题 → 用部署插件回滚到上一个成功的 Deployment（需本人确认）。
