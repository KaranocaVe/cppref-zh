# cppreference 中文

基于 [zh.cppreference.com](https://zh.cppreference.com/) `2026-05-02` 离线归档（[`myfreeer/cppreference2mshelp`](https://github.com/myfreeer/cppreference2mshelp/releases/tag/2026.05)）构建的现代中文 C++ / C 标准参考手册。

## 核心设计

- **文档优先的极简架构**：首屏即检索与完整 C++ / C 分类速查目录，无营销文案与冗余图表；中性单色建筑骨架，仅由 C++ 语法高亮、标准版本标记、编译器状态与数据系列承载色彩。
- **全量 6,734 页静态预编译**：[scripts/build-content.mjs](scripts/build-content.mjs) 自动下载 2026.05 中文 HTML 包，剥离 195 MB 重复嵌入的 MediaWiki `t-navbar` 并去重压缩为 570 组结构化导航菜单（1.1 MB），保留全部 SVG 图示、154 个标准标头、419 条双语术语与 427 条 C++20/23/26 WG21 提案数据。
- **三大 UI 库克制集成（官方 shadcn Registry 原生引入）**：
  - **[Magic UI](https://magicui.design/)**：`AnimatedThemeToggler`（View Transitions 主题切换）、`ScrollProgress`、`ProgressiveBlur`、`BorderBeam`（搜索框微光）、`CodeComparison`（Shiki `shiki/core` 仅打包 C++ 语法）、`FileTree`、`BlurFade`。
  - **[Mebius Design Charts](https://www.mebius.design/freebies/charts)**：仅在编译器支持页嵌入 2 张高信噪比真实数据图表（`IncomeOverviewChart` 主流编译器实测支持项数 + `AssetOverviewBarChart` C++11–C++26 特性与标头演进），采用官方凹槽托盘（`.mebius-tray`）与完整暗黑模式 Token 适配。
  - **[CanvasUI](https://canvasui.dev/)**：`Canvas`（极淡纸面微纹理）、`WireframeObject`（Three.js 无框 3D C++ 线框徽章）、`ParticleSelect`（顶栏 C++98–C++26 目标标准实时过滤器，驱动全站文档实时淡化高版本重载并高亮目标版本接口）、`HeatmapReveal`（未缓存文档切换热力过渡）。
- **高频阅读与工程体验**：
  - `⌘K` / `/` 毫秒级全站检索（支持 `std::`、`<header>`、中文概念、收藏夹与最近阅读）。
  - 无框三栏阅读器：左侧去重上下文目录、右侧本页 TOC 滚动高亮、标题行集成 `#include` 一键复制与上下篇跳转、代码块一键复制与 **Compiler Explorer (Godbolt)** 一键运行。

## 本地开发

```bash
pnpm install

# 下载并解析 2026.05 中文归档至 public/data/
pnpm run build:data

# 启动开发服务器
pnpm run dev

# 类型校验与生产打包
pnpm run build
```

若本地已解压 `html-book-20260502.tar.xz`，可跳过下载：

```bash
CPPREF_SOURCE_DIR=/path/to/extracted pnpm run build:data
```

## GitHub Actions 自动发版至 Cloudflare

项目内置 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 与 [`wrangler.jsonc`](wrangler.jsonc)，部署目标为 **Cloudflare Workers Static Assets**（全站约 6,830 个静态文件，远低于免费版 20,000 上限）：

1. 在 Cloudflare Dashboard 创建 API Token（使用 **Edit Cloudflare Workers** 模板），获取 **Account ID**。
2. 在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中添加：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. 推送 `main` 或在 Actions 页面手动触发 **Run workflow** 即可自动构建并上线。

## 协议与致谢

- 文档内容源自 [zh.cppreference.com](https://zh.cppreference.com/)，遵循 **CC BY-SA 3.0** 与 **GFDL** 协议；离线归档源为 [myfreeer/cppreference2mshelp](https://github.com/myfreeer/cppreference2mshelp)。
- 本项目源码以 MIT 协议开源，第三方组件遵循各自上游协议。
