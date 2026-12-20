# 生产发布范围（二期 A：账号 + 我的文章）

更新：2026-12-07。当前源码与公网部署的核对见[项目交接](HANDOFF.md)。

当前生产构建开放以下能力：
- 一期全部能力：文章排版、主题和皮肤、全屏、Markdown 导入、个人 API 与文字 AI 排版、公众号复制、X Thread／X Article 预览与复制、图片链接管理、互动卡片和视频对比工具。
- 二期 A：账号体系（邮箱 6 位数字验证码注册、登录、忘记密码重置、7 天会话、修改密码、用户中心）与「我的文章」（云端保存、更新、另存、搜索分页、重命名、删除、409 版本冲突保护及按账号隔离的本机草稿）。

图片导出、AI 封面、AI 配图和生图 API 设置仅在本地 OSS 调测显示。

云端预设、飞书导入、服务器图床上传（`/upload`）以及「爆文发现、我的选题」继续保持暂未开放：
- 侧栏与手机导航保留「爆文发现、我的选题」入口并标注“后续实现”，访问 `/discovery`、`/topics`、`/topics/:id`、`/feishu/callback` 展示规划页。
- 「配置与诊断」仅供本地开发，生产构建不包含控制台模块，访问 `/admin` 返回排版首页。

## 前端隔离（`releaseScope.ts`）

- `accountsEnabled = true`、`articlesEnabled = true`：登录/注册、用户中心与「我的文章」在生产开放。
- `phaseTwoEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_PHASE2 === 'true'`：爆文发现与我的选题在所有生产构建中强制关闭。
- `diagnosticsEnabled`、`cloudPresetsEnabled`、`feishuEnabled`、`serverImageUploadEnabled` 仅在 `import.meta.env.DEV` 启用，生产构建中关闭且不发起 `/api/user/presets`、`/api/feishu/*`、`/api/admin/*`、`/upload` 请求。

## Node 隔离（`application.mjs`）

- `/api/auth/*`（含 `/api/auth/config`、`/api/auth/send-code`、`/api/auth/register`、`/api/auth/reset-password`、`/api/auth/login`、`/api/auth/logout`、`/api/auth/change-password`）、`/api/user/info` 与 `/api/articles/*` 在生产启用。
- `NODE_ENV=production` 下，注册强制校验 6 位邮箱验证码；发信支持 `MAIL_PROVIDER=resend`（Resend HTTP API）或 `smtp`（通用 SMTPS/STARTTLS，兼容阿里云 DirectMail / 腾讯云 SES / Brevo / 常见邮箱）。
- `NODE_ENV=production` 下，`/api/admin/*`、`/api/feishu/*`、`/api/user/presets` 与 `/upload` 返回 `403`；`/api/discovery/*` 与 `/api/topics/*` 在未开启二期时返回 `404`（既有库表数据保留不删除）。

## 验证

- `server/test/auth-mail.test.mjs`：覆盖 Resend API、真实本地 Mock SMTP 协议握手、console 模式、验证码冷却/错5次作废/防重放、忘记密码重置及 IP 限流。
- `server/test/release-scope.test.mjs` 与 `release-scope-browser.mjs`：覆盖生产开关边界、403/404 隔离、桌面与 390px 手机规划入口。
- `server/test/account-articles-prod-browser.mjs`：在 `NODE_ENV=production` 下用 Chrome 端到端验证注册验证码 → 登录 → 恢复草稿 → 保存/管理我的文章 → 忘记密码重置 → 新密码登录。
