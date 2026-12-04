# C++Ref 中文 · 现代 C++ 与 C 标准参考手册

基于 [zh.cppreference.com](https://zh.cppreference.com/) 2026.05 中文离线归档（[`myfreeer/cppreference2mshelp`](https://github.com/myfreeer/cppreference2mshelp/releases/tag/2026.05)）全量解析与重构的现代中文 C++ / C 标准库参考站点。

## 设计与技术亮点

- **全量 6,734 页静态预编译与导航去重**：构建管线（[`scripts/build-content.mjs`](scripts/build-content.mjs)）自动下载 2026.05 HTML 归档，剥离 195 MB 重复嵌入的 MediaWiki `t-navbar` 菜单并去重压缩为 570 组结构化上下文导航树（1.1 MB），保留全部 SVG 继承/范围图示、419 条中英双语术语、154 个标准库标头与 427 项 C++20/23/26 提案数据。
- **三大界面库深度融合（官方 Registry 原生集成）**：
  - **[Magic UI](https://magicui.design/)**：`AnimatedThemeToggler`（View Transitions 主题切换）、`ScrollProgress`、`ProgressiveBlur`、`MagicCard`、`BorderBeam`、`BentoGrid`、`CodeComparison`（Shiki 现代 C++ 对比）、`FileTree`、`Terminal`、`AnimatedBeam`、`NumberTicker`、`BlurFade`、`Highlighter`、`AnimatedShinyText`、`DotPattern`。
  - **[Mebius Design Charts](https://www.mebius.design/freebies/charts)**：原生集成 6 套 `animejs` 驱动的定制 SVG 动效图表（`AssetOverviewBarChart`、`IncomeOverviewChart`、`RevenueOverviewChart`、`ExpensesChart`、`AssetAllocationChart`、`CategoryBreakdownChart`），完成暗黑模式 CSS Token 与中文工程单位适配，全部接入归档真实解析数据。
  - **[CanvasUI](https://canvasui.dev/)**：跨浏览器全兼容集成 `Canvas`（纸面织纹英雄背景）、`WireframeObject`（Three.js 3D 线框 C++ 徽章）、`ParticleSelect`（全站 C++98–C++26 目标标准实时过滤器）、`HeatmapReveal`（文档热力感知切换过渡）、`ForceField`（六边形能量晶格背景）。
- **核心阅读与交互升级**：
  - `⌘K` / `/` 毫秒级全站检索（支持 `std::` 符号、`<header>` 尖括号与中文概念检索，集成收藏夹与最近阅读）。
  - **C++ 标准版本实时过滤**：在顶部 `ParticleSelect` 选择目标标准（如 `C++17` / `C++20` / `C++23`），正文声明表与重载表中高于目标版本的接口会自动淡化（悬停完整可见），当前版本新增接口柔和突出。
  - **代码块增强**：双主题 Pygments 语法高亮、一键复制代码、一键在 [Compiler Explorer (Godbolt)](https://godbolt.org/) 打开并编译运行。

## 本地开发

```bash
pnpm install

# 1. 下载并解析 2026.05 中文归档（首次约 9 MB 下载，解析输出到 public/data/）
pnpm run build:data

# 2. 启动开发服务器
pnpm run dev

# 3. 生产构建（TypeScript 校验 + Vite 打包）
pnpm run build
```

若本地已手动解压 `html-book-20260502.tar.xz`，可通过环境变量跳过下载：

```bash
CPPREF_SOURCE_DIR=/path/to/extracted pnpm run build:data
```

## 自动化部署到 Cloudflare

仓库已内置 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 与 [`wrangler.jsonc`](wrangler.jsonc)，采用 **Cloudflare Workers Static Assets**（免费版上限 20,000 文件，本项目全量产物约 6,850 文件，余量充裕）：

1. 在 Cloudflare Dashboard 创建 API Token（使用 **Edit Cloudflare Workers** 模板），并复制你的 **Account ID**。
2. 在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中添加两个 Secrets：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
3. 推送到 `main` 分支，或在 Actions 页面点击 **Run workflow** 触发自动构建与发版。

## 数据来源与协议

- 文档内容源自 [zh.cppreference.com](https://zh.cppreference.com/)，遵循 **CC BY-SA 3.0** 与 **GFDL** 协议。
- 离线归档包源自 [myfreeer/cppreference2mshelp](https://github.com/myfreeer/cppreference2mshelp)。
- 站点框架源码以 MIT 协议开源（第三方组件遵循各自上游协议）。
