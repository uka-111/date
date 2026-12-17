# US 网页版本修改记录

本文件专门记录 US 网页版本之间的代码差异。每当用户确认升级并定版一个新 US 版本时，以前一个 US 标签为比较基准，记录新增、修改或删除的文件及其实际变化，同时记下测试、发布状态和数据边界。

## 版本与数据边界

- US 标签表示网页代码版本快照，供组件布局、样式和交互追溯或回退。
- US 版本不是数据库快照，不包含日历、邀请、文字记录、照片等用户业务数据。
- 回退 US 版本只回退经确认的网页代码，不回滚数据库结构、数据库记录、云端存储或用户数据；回退前需检查目标代码仍兼容当前数据服务。
- 版本说明以本文件为准；Git 提交和标签用于定位对应代码快照。

## US-1：生产网页基线

- 定版时间：2026-11-03
- Git 提交：`7aa0f87`（`chore: snapshot production baseline US-1`）
- 基线部署：Vercel `dpl_HRdgCxCkALhihSXBmAWUYNNnYk2j`
- 与前一 US 版本的关系：初始基线，没有更早的 US 版本可比较。该提交相对其父提交新增或修改 63 个文件；以下按用途归类说明。
- 页面入口、布局与展示逻辑：
  - `rebuild/index.html`：重建版 HTML 入口更新。
  - `rebuild/src/App.tsx`：重建版主要页面、组件组合和用户交互。
  - `rebuild/src/styles.css`：重建版页面布局、组件视觉样式和响应式规则。
  - `rebuild/src/viewModel.ts`：页面展示所用视图数据的整理逻辑。
  - `rebuild/src/planGroups.ts`：安排内容的分组逻辑。
  - `rebuild/vite.config.ts`：重建版 Vite 构建配置。
- 提醒、照片查看和云端衔接：
  - `rebuild/src/NotificationItems.tsx`：提醒列表组件。
  - `rebuild/src/PhotoViewer.tsx`：照片查看器组件。
  - `rebuild/src/photoView.ts`：照片查看相关逻辑。
  - `rebuild/src/cloudBridge.ts`：重建版与云端数据读写层之间的衔接。
- 共享领域、认证、类型和照片仓库代码：
  - `src/auth/loginErrorMessage.ts`：登录错误信息文案处理。
  - `src/domain/invitations.ts`：邀请领域逻辑调整。
  - `src/lib/database.types.ts`：数据库结构对应的 TypeScript 类型调整；这是源代码类型定义，不是数据库数据。
  - `src/storage/photoRepository.ts`：照片仓库接口调整。
  - `src/storage/supabasePhotoRepository.ts`：Supabase 照片仓库实现调整。
- 字体样式定义：
  - `rebuild/src/noto-serif-sc-variable.css`：Noto Serif SC 可变字体的 CSS 定义。
- 新增品牌、配对场景和字样参考静态图片：
  - `rebuild/public/assets/brand-lockup-warm-v1.png`
  - `rebuild/public/assets/brand-mark-source.png`
  - `rebuild/public/assets/brand-mark-warm-v1.png`
  - `rebuild/public/assets/brand-mark-warm-v2.png`
  - `rebuild/public/assets/brand-wordmark-warm-hd.png`
  - `rebuild/public/assets/mobile-brand-mark-original.png`
  - `rebuild/public/assets/mobile-brand-mark-warm-v1.png`
  - `rebuild/public/assets/mobile-brand-wordmark-original.png`
  - `rebuild/public/assets/pairing-seaside-scene.png`
  - `rebuild/public/assets/reference-lockup-balanced.png`
  - `rebuild/public/assets/reference-lockup-centered-line.png`
  - `rebuild/public/assets/reference-lockup-centered.png`
  - `rebuild/public/assets/reference-lockup-hd.png`
  - `rebuild/public/assets/reference-lockup-no-divider.png`
  - `rebuild/public/assets/reference-lockup-scaled.png`
  - `rebuild/public/assets/reference-subcopy-logo-concept.png`
  - `rebuild/public/assets/reference-subcopy-sharp.png`
  - `rebuild/public/assets/reference-subcopy-source.png`
  - `rebuild/public/assets/reference-wordmark-source.png`
  - `rebuild/public/assets/type-lockup/1-copy.png`
  - `rebuild/public/assets/type-lockup/1-eyebrow.png`
  - `rebuild/public/assets/type-lockup/1-title.png`
  - `rebuild/public/assets/type-lockup/2-copy.png`
  - `rebuild/public/assets/type-lockup/2-eyebrow.png`
  - `rebuild/public/assets/type-lockup/2-title.png`
  - `rebuild/public/assets/type-lockup/3-copy.png`
  - `rebuild/public/assets/type-lockup/3-eyebrow.png`
  - `rebuild/public/assets/type-lockup/3-title.png`
  - `rebuild/public/assets/type-lockup/4-copy.png`
  - `rebuild/public/assets/type-lockup/4-eyebrow.png`
  - `rebuild/public/assets/type-lockup/4-title.png`
- 新增字体文件及对应许可文本：
  - `rebuild/public/fonts/noto-serif-sc-112-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-113-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-115-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-116-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-117-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-118-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-119-wght-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-OFL.txt`
  - `rebuild/public/fonts/noto-serif-sc-chinese-simplified-200-normal.woff2`
  - `rebuild/public/fonts/noto-serif-sc-chinese-simplified-300-normal.woff2`
  - `rebuild/public/fonts/zcool-qingke-huangyou-OFL.txt`
  - `rebuild/public/fonts/zcool-qingke-huangyou-chinese-simplified.woff2`
  - `rebuild/public/fonts/zcool-xiaowei-OFL.txt`
  - `rebuild/public/fonts/zcool-xiaowei-chinese-simplified.woff2`
- 部署配置：
  - `.vercelignore`：调整 Vercel 上传忽略规则。
  - `vercel.json`：调整生产构建和静态输出相关配置。
- 业务数据影响：提交内容是应用源码、静态素材和部署配置；其中虽有云端读写逻辑和数据库类型代码，但没有数据库导出、用户记录、照片数据或数据恢复迁移。标签本身不能还原或回滚这些业务数据。
- 验证与发布：该版本对应上列既有 Vercel 生产部署。本条是对 Git 快照范围的说明，不表示重新部署。

## US-2：按钮动效

- 定版时间：2026-11-04
- Git 提交：`121fc15`（`feat: add button press feedback (US-2)`）
- 与上一版本的关系：相对 US-1 的 Git 差异仅涉及以下两个文件。
- `rebuild/src/NotificationItems.tsx`：按当前按压提醒的 ID 添加 `notice-item--pressed` 状态类；指针按下时设置状态，松开、离开按钮或失焦时清除状态，让提醒项的按压样式可靠触发。
- `rebuild/src/styles.css`：
  - 为按钮设置位移、阴影、底色过渡；普通启用按钮按下时下沉 2px 并出现内阴影，排除提醒和日期详情遮罩。
  - 提醒项使用按压底色，不再整体缩放，并添加对应过渡。
  - 近期安排项改为 6px 圆角，增加横向和底部留白。
  - “添加文字记录”和“添加照片”入口设为至少 40px 高、8px 圆角，并增加内边距；悬停和按下显示圆角底色，按下时使用全局轻压反馈。
  - 在 `prefers-reduced-motion: reduce` 下缩短过渡并移除按压位移。
- 业务数据影响：无。本版本只改网页组件和 CSS，不改数据库 schema、用户记录、照片存储内容或云端数据。
- 验证：`npm run build:rebuild` 通过；提醒组件测试 11 项通过；浏览器实测两个记录入口均为 8px 圆角、40px 高，按下时下沉 2px 并显示内阴影。
- 发布：Vercel 生产部署 `dpl_7RakR2evufCQg2K3bAhHCuXXRqHY` 状态为 `READY`，生产别名已更新。发布后从执行环境请求生产域名超时，未完成线上页面内容级核验。

## US-3：记住登录后快速进入共享空间

- 定版时间：2026-11-21
- Git 提交：`00eb01d`（`perf: speed up remembered workspace startup (US-3)`）；Git 标签：`US-3`。
- Vercel 生产部署：`dpl_A6JpkCAGY3TE8EkxDPqKFqXEzhHD`，状态为 `READY`；生产别名包含 `keptdays.vercel.app` 和 `quietly-kept-days.vercel.app`。
- 与 US-2 的差异共 9 个文件：
  - `rebuild/src/App.tsx`：启用“保持登录”后，启动时直接进入共享空间界面并恢复云端会话；认证回调仍进入认证流程。会话失效或退出登录时清除记住状态并返回登录页。加载期间仍等待云端数据，不缓存旧日历或记录。
  - `rebuild/src/cloudBridge.ts`：优先通过 `get_current_couple_context` 一次读取配对成员、身份、资料和成员数；若远端尚无该函数，则回退到既有查询，并并行读取成员和资料。
  - `src/storage/supabaseBookingRepository.ts`：允许复用已取得的成员身份，避免再次请求相同信息。
  - `rebuild/src/styles.css`：更新共享空间启动加载界面的样式。
  - `src/lib/database.types.ts`：补充新 RPC 的数据库类型。
  - `supabase/migrations/20261121105223_get_current_couple_context.sql`：新增只读上下文 RPC 定义。此发布没有执行数据库迁移；远端是否已应用该迁移未核实，客户端保留 RPC 不存在时的兼容回退。
  - `src/app/RebuildAuth.test.tsx`、`src/app/RebuildCloudBridge.test.tsx`、`src/storage/supabaseBookingRepository.test.ts`：覆盖记住登录启动、会话恢复、RPC 回退及身份复用。
- 数据影响：本次发布没有修改用户日历、邀请、文字记录、照片或数据库记录；新增迁移仅定义读取配对上下文的函数。
- 验证：相关回归测试 16 项通过，`npm run build:rebuild` 通过。Vercel 部署状态为 `READY`，新部署关联提交 `00eb01d`；生产首页请求返回 HTTP 200。


## 4.1：主界面动效

- 定版日期：2026-12-17
- 发布范围：仅主界面交互与动效；本版本不接入新的加载开场页。
- 主界面变化：日期详情以点击位置为起点展开并可反向收回；月份切换、年视图切月、日历进入、邀请日期和时间选择、提醒、共同安排、文字记录、照片回忆以及按钮悬停/点击反馈均保留对应动效。
- 交互细节：邀请按钮使用邮件飞出反馈；日期、时间和日历控件使用纸张/翻页式展开；记录入口按安排、文字、照片分别使用下落、翻页和照片抬升效果；减少重复触发时的页面抖动。
- 加载页边界：之前的 `AlbumCover` 加载开场没有接入本次生产发布，主界面等待状态继续使用原有加载骨架。
- 数据边界：只修改网页组件和样式，不修改用户日历、邀请、文字记录、照片、数据库 schema 或云端数据。
- 验证：隔离发布副本中 `npm run build:rebuild` 通过；`git diff --check` 通过；静态检查确认主界面动效代码存在且未引入 `AlbumCover`。
- 发布状态：已于 2026-12-17 完成生产发布。Vercel 部署 `dpl_2korNsfLTwiFDAAKrkcDwaxgBoeb` 状态为 `Ready`；正式别名包括 `https://keptdays.vercel.app` 与 `https://quietly-kept-days.vercel.app`。发布源为 `.worktrees/deploy-v4.1-main-ui`，覆盖 `rebuild/src/App.tsx` 与 `rebuild/src/styles.css`。
- 线上核验：`https://quietly-kept-days.vercel.app/` 返回 307 并跳转到 `https://keptdays.vercel.app/`，最终返回 200；线上 JS 资源包含 `mail-flight`、`click-response` 和 `detail-panel` 标记。Vercel Deployment Protection 仍开启；本次未完成独立的浏览器视觉 QA，也未执行数据库迁移。
