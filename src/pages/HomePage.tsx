import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookText,
  ChevronRight,
  FileCode2,
  FolderCode,
  FolderOpen,
  Layers,
  Search,
  Sparkles,
  Terminal as TerminalIcon,
} from 'lucide-react';
import { Canvas } from '@/components/canvasui/Canvas';
import { WireframeObject } from '@/components/canvasui/WireframeObject';
import { AnimatedShinyText } from '@/components/ui/animated-shiny-text';
import { BlurFade } from '@/components/ui/blur-fade';
import { BorderBeam } from '@/components/ui/border-beam';
import { File, Folder, Tree } from '@/components/ui/file-tree';
import { Highlighter } from '@/components/ui/highlighter';
import { MagicCard } from '@/components/ui/magic-card';
import { NumberTicker } from '@/components/ui/number-ticker';
import { AnimatedSpan, Terminal, TypingAnimation } from '@/components/ui/terminal';
import {
  AssetOverviewBarChart,
  type AssetOverviewPeriod,
  type AssetOverviewSeries,
} from '@/components/asset-overview-bar-chart';
import {
  IncomeOverviewChart,
  type IncomeOverviewPeriod,
} from '@/components/income-overview-chart';
import { ModernCppCompare } from '@/components/home/ModernCppCompare';
import { QuickReferenceDirectory } from '@/components/home/QuickReferenceDirectory';
import { StlArchitectureBeam } from '@/components/home/StlArchitectureBeam';
import { useApp } from '@/context/app-context';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { CompilerScore, StandardGrowthPoint } from '@/types/content';

const FALLBACK_TOTALS = {
  totalPages: 6734,
  headersCount: 154,
  totalFeaturesTracked: 609,
  glossaryTerms: 419,
};

const FALLBACK_GROWTH: StandardGrowthPoint[] = [
  { standard: 'C++11', year: 2011, coreFeatures: 45, libFeatures: 6, docPages: 2452, headersAdded: 28 },
  { standard: 'C++14', year: 2014, coreFeatures: 12, libFeatures: 25, docPages: 489, headersAdded: 1 },
  { standard: 'C++17', year: 2017, coreFeatures: 39, libFeatures: 55, docPages: 1216, headersAdded: 8 },
  { standard: 'C++20', year: 2020, coreFeatures: 69, libFeatures: 79, docPages: 2016, headersAdded: 15 },
  { standard: 'C++23', year: 2023, coreFeatures: 43, libFeatures: 103, docPages: 1215, headersAdded: 10 },
  { standard: 'C++26', year: 2026, coreFeatures: 35, libFeatures: 98, docPages: 774, headersAdded: 10 },
];

const FALLBACK_COMPILER_SUPPORT: Record<
  'C++23' | 'C++26',
  { coreTotal: number; libTotal: number; compilers: CompilerScore[] }
> = {
  'C++23': {
    coreTotal: 43,
    libTotal: 103,
    compilers: [
      { compiler: 'GCC', supported: 127, partial: 0, total: 145, pct: 87.6 },
      { compiler: 'Clang', supported: 115, partial: 0, total: 144, pct: 79.9 },
      { compiler: 'MSVC', supported: 142, partial: 0, total: 144, pct: 98.6 },
      { compiler: 'Apple Clang', supported: 89, partial: 1, total: 145, pct: 61.7 },
    ],
  },
  'C++26': {
    coreTotal: 35,
    libTotal: 98,
    compilers: [
      { compiler: 'GCC', supported: 89, partial: 0, total: 133, pct: 66.9 },
      { compiler: 'Clang', supported: 64, partial: 0, total: 133, pct: 48.1 },
      { compiler: 'MSVC', supported: 22, partial: 0, total: 133, pct: 16.5 },
      { compiler: 'Apple Clang', supported: 18, partial: 0, total: 133, pct: 13.5 },
    ],
  },
};

const PRIMARY_COMPILERS = new Set(['GCC', 'Clang', 'MSVC', 'Apple Clang']);

const DARK_CHART_STYLE = {
  '--surface-white': '#131720',
  '--surface-base': '#1c2332',
  '--surface-disable': '#181e2b',
  '--surface-soft': '#202736',
  '--surface-subdued': '#2e374d',
  '--fg-loud': '#eef2f8',
  '--fg-normal': '#a3aec2',
  '--fg-soft': '#6f7b92',
  '--border-soft': '#262f42',
  '--border-sub': '#333e57',
  '--icon-loud': '#eef2f8',
  '--icon-normal': '#a3aec2',
  '--icon-soft': '#7b879e',
} as CSSProperties;

const HOT_SHORTCUTS = [
  { label: 'std::vector', slug: 'cpp/container/vector' },
  { label: 'std::ranges', slug: 'cpp/ranges' },
  { label: 'std::expected', slug: 'cpp/utility/expected' },
  { label: 'std::print', slug: 'cpp/io/print' },
  { label: '编译器支持', slug: 'cpp/compiler_support' },
];

const HEADER_TREE_GROUPS = [
  {
    id: 'containers',
    name: 'containers/',
    headers: [
      { name: 'vector', note: '连续动态数组' },
      { name: 'map', note: '有序红黑树映射' },
      { name: 'span', note: '非拥有连续视图', tag: 'C++20' },
      { name: 'mdspan', note: '多维数组视图', tag: 'C++23' },
      { name: 'flat_map', note: '连续存储有序映射', tag: 'C++23' },
    ],
  },
  {
    id: 'modern-23',
    name: 'modern-20-23/',
    headers: [
      { name: 'expected', note: '值语义结果与错误', tag: 'C++23' },
      { name: 'print', note: '格式化终端输出', tag: 'C++23' },
      { name: 'format', note: '编译期格式校验', tag: 'C++20' },
      { name: 'concepts', note: '标准库概念约束', tag: 'C++20' },
    ],
  },
  {
    id: 'ranges-algo',
    name: 'ranges-algorithm/',
    headers: [
      { name: 'ranges', note: '惰性视图与管道', tag: 'C++20' },
      { name: 'algorithm', note: '泛型序列算法' },
      { name: 'iterator', note: '迭代器概念与适配器' },
    ],
  },
  {
    id: 'concurrency',
    name: 'concurrency-async/',
    headers: [
      { name: 'thread', note: 'jthread 与线程同步' },
      { name: 'atomic', note: '无锁原子与内存序' },
      { name: 'coroutine', note: '无栈协程底层原语', tag: 'C++20' },
      { name: 'execution', note: 'Sender/Receiver 执行控制', tag: 'C++26' },
    ],
  },
];

const SPOTLIGHT_FEATURES = [
  {
    name: 'std::expected',
    std: 'C++23',
    slug: 'cpp/utility/expected',
    desc: '零异常开销的值语义错误传递，支持 and_then / transform 单子链式组合。',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  {
    name: 'std::mdspan',
    std: 'C++23',
    slug: 'cpp/container/mdspan',
    desc: '非拥有多维数组视图，自定义布局映射与访问器，面向科学计算与矩阵内核。',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  {
    name: 'std::execution',
    std: 'C++26',
    slug: 'cpp/execution',
    desc: 'P2300 结构化并发执行模型，以 Sender/Receiver 统一异构调度与异步管线。',
    badgeClass:
      'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400',
  },
  {
    name: 'std::ranges',
    std: 'C++20',
    slug: 'cpp/ranges',
    desc: '基于概念约束的范围算法与惰性视图适配器，以管道操作符组合零拷贝转换。',
    badgeClass:
      'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const { isDark, setSearchOpen, analytics, ensureAnalytics } = useApp();

  const [growthMode, setGrowthMode] = useState<'features' | 'pages'>('features');
  const [hiddenGrowthSeries, setHiddenGrowthSeries] = useState<string[]>([]);
  const [compilerStd, setCompilerStd] = useState<'C++23' | 'C++26'>('C++23');

  useEffect(() => {
    void ensureAnalytics().catch(() => {
      // Fallbacks remain active if static JSON is unavailable
    });
  }, [ensureAnalytics]);

  const totals = analytics?.totals ?? FALLBACK_TOTALS;
  const standardGrowth = analytics?.standardGrowth ?? FALLBACK_GROWTH;

  // Build Mebius AssetOverviewBarChart series & periods from live analytics.standardGrowth
  const growthSeries = useMemo<AssetOverviewSeries[]>(() => {
    if (growthMode === 'pages') {
      return [{ key: 'pages', label: '关联中文文档', color: 'blue' }];
    }
    return [
      { key: 'core', label: '核心语言特性', color: 'blue' },
      { key: 'lib', label: '标准库特性', color: 'orange' },
    ];
  }, [growthMode]);

  const growthPeriods = useMemo<AssetOverviewPeriod[]>(() => {
    const ticks = standardGrowth.map((pt) => pt.standard);
    const c20 = standardGrowth.find((p) => p.standard === 'C++20');
    const c23 = standardGrowth.find((p) => p.standard === 'C++23');
    const c20c23Total =
      (c20 ? c20.coreFeatures + c20.libFeatures : 148) +
      (c23 ? c23.coreFeatures + c23.libFeatures : 146);

    return [
      {
        value: 'features',
        label: '特性数量',
        ticks,
        bars: standardGrowth.map((pt) => ({
          label: `${pt.standard} (${pt.year})`,
          values: { core: pt.coreFeatures, lib: pt.libFeatures },
        })),
        insight: `C++20 与 C++23 共新增 ${c20c23Total} 项特性，标准库演进成为主要增长引擎。`,
      },
      {
        value: 'pages',
        label: '文档条目',
        ticks,
        bars: standardGrowth.map((pt) => ({
          label: `${pt.standard} (${pt.year})`,
          values: { pages: pt.docPages },
        })),
        insight: 'C++11（2,452 篇）与 C++20（2,016 篇）是中文归档中词条密度最高的两代标准。',
      },
    ];
  }, [standardGrowth]);

  // Build Mebius IncomeOverviewChart data from analytics.compilerSupportByStandard
  const compilerChartData = useMemo(() => {
    const bucket =
      analytics?.compilerSupportByStandard?.[compilerStd] ??
      FALLBACK_COMPILER_SUPPORT[compilerStd];
    const c20Bucket = analytics?.compilerSupportByStandard?.['C++20'];
    const coreTotal = bucket.coreTotal;
    const libTotal = bucket.libTotal;
    const targetTotal = coreTotal + libTotal;

    const periods: IncomeOverviewPeriod[] = bucket.compilers
      .filter((c) => PRIMARY_COMPILERS.has(c.compiler))
      .map((c) => ({
        id: c.compiler.toLowerCase().replace(/\s+/g, '-'),
        label: c.compiler,
        amount: c.supported,
      }));

    const libDeltaVs20 =
      compilerStd === 'C++23'
        ? libTotal - (c20Bucket?.libTotal ?? 79)
        : null;

    return {
      coreTotal,
      libTotal,
      targetTotal,
      periods,
      libDeltaVs20,
    };
  }, [analytics, compilerStd]);

  const cardGradientColor = isDark ? '#1e293b' : '#e0edff';
  const cardGradientFrom = isDark ? '#3b82f6' : '#097df6';
  const cardGradientTo = isDark ? '#38bdf8' : '#6366f1';

  return (
    <div className="flex flex-col">
      {/* ============================================================
          SECTION 1: ARCHITECTURAL HERO (CanvasUI Paper + 3D Wireframe)
         ============================================================ */}
      <section className="relative border-b border-border/80">
        <Canvas
          layer="background"
          preset="paper"
          interactive={true}
          glow={0.14}
          roughness={0.28}
          weave={0.12}
          color={isDark ? '#0d1017' : '#faf8f3'}
          shadow={isDark ? '#1e293b' : '#cbd5e1'}
          className="w-full"
        >
          <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:py-16">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left editorial column */}
              <div className="flex flex-col items-start lg:col-span-7">
                <BlurFade delay={0.02} duration={0.4}>
                  <Link
                    to="/analytics"
                    className="group inline-flex items-center gap-2 rounded-full border border-border/90 bg-card/85 px-3 py-1 shadow-2xs backdrop-blur-xs transition-colors hover:border-primary/40"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <AnimatedShinyText
                      shimmerWidth={140}
                      className="text-xs font-medium tracking-tight"
                    >
                      2026.05 中文标准归档 · 支持 C++98–C++26
                    </AnimatedShinyText>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                </BlurFade>

                <BlurFade delay={0.08} duration={0.45}>
                  <h1 className="mt-5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-[2.85rem] lg:leading-[1.15]">
                    面向{' '}
                    <Highlighter
                      action="underline"
                      color={isDark ? '#38bdf8' : '#097df6'}
                      strokeWidth={2.5}
                      padding={2}
                      iterations={2}
                    >
                      现代 C++
                    </Highlighter>{' '}
                    的
                    <br />
                    高精度中文标准参考手册
                  </h1>
                </BlurFade>

                <BlurFade delay={0.14} duration={0.45}>
                  <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                    完整离线预编译 <span className="font-mono text-foreground/90">zh.cppreference.com</span>{' '}
                    标准库与核心语言规范，融合毫秒级符号检索、ISO 版本过滤、STL 泛型架构图谱与实时编译器支持洞察。
                  </p>
                </BlurFade>

                {/* Prominent Quick-Search Trigger Card with BorderBeam */}
                <BlurFade delay={0.2} duration={0.45} className="mt-6 w-full max-w-xl">
                  <div className="relative overflow-hidden rounded-xl border border-border/90 bg-card/95 p-1.5 shadow-sm backdrop-blur-sm">
                    <BorderBeam
                      size={120}
                      duration={8}
                      borderWidth={1.5}
                      colorFrom={isDark ? '#38bdf8' : '#097df6'}
                      colorTo={isDark ? '#818cf8' : '#6366f1'}
                    />
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      className="group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 py-2.5 text-left transition-colors hover:bg-secondary/60"
                      aria-label="打开全站快速检索面板"
                    >
                      <Search className="h-4 w-4 shrink-0 text-primary" />
                      <span className="flex-1 truncate text-xs text-muted-foreground group-hover:text-foreground sm:text-sm">
                        搜索 std::vector、std::expected、&lt;ranges&gt; 或中文规范术语…
                      </span>
                      <div className="hidden items-center gap-1 sm:flex">
                        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                          ⌘K
                        </kbd>
                        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                          /
                        </kbd>
                      </div>
                    </button>
                  </div>

                  {/* Curated 1-click hot-jump chips */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="mr-1 text-[11px] font-medium text-muted-foreground">
                      常用直达:
                    </span>
                    {HOT_SHORTCUTS.map((item) => (
                      <Link
                        key={item.slug}
                        to={slugToRoute(item.slug)}
                        className="rounded-md border border-border/80 bg-card/85 px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </BlurFade>

                {/* Primary CTAs */}
                <BlurFade delay={0.25} duration={0.45} className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    to={slugToRoute('cpp')}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-92 sm:text-sm"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>浏览 C++ 参考手册</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/headers"
                    className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/90 px-4 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/70 sm:text-sm"
                  >
                    <Layers className="h-4 w-4 text-primary" />
                    <span>标头与复杂度矩阵</span>
                  </Link>
                  <Link
                    to={slugToRoute('c')}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground sm:text-sm"
                  >
                    <span>C 标准手册</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </BlurFade>

                {/* Swiss hairline live KPI strip */}
                <BlurFade delay={0.3} duration={0.45} className="mt-8 w-full max-w-2xl">
                  <div className="grid grid-cols-2 divide-x divide-y divide-border/80 overflow-hidden rounded-xl border border-border/80 bg-card/75 backdrop-blur-xs sm:grid-cols-4 sm:divide-y-0">
                    <div className="px-4 py-3">
                      <div className="font-mono text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        <NumberTicker value={totals.totalPages} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        静态中文词条
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <div className="font-mono text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        <NumberTicker value={totals.headersCount} delay={0.08} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        标准库标头
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <div className="font-mono text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        <NumberTicker value={totals.totalFeaturesTracked} delay={0.14} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        追踪标准特性
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <div className="font-mono text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        <NumberTicker value={totals.glossaryTerms} delay={0.2} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        双语规范术语
                      </div>
                    </div>
                  </div>
                </BlurFade>
              </div>

              {/* Right architectural 3D wireframe emblem showcase */}
              <div className="lg:col-span-5">
                <BlurFade delay={0.15} duration={0.55}>
                  <div className="relative mx-auto flex aspect-square w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/55 shadow-sm backdrop-blur-xs lg:max-w-[430px]">
                    {/* Top Swiss technical spec bar */}
                    <div className="relative z-10 flex items-center justify-between border-b border-border/70 px-4 py-2.5 font-mono text-[10px] tracking-wider text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        ISO/IEC 14882:2026
                      </span>
                      <span>DRAG TO ORBIT</span>
                    </div>

                    {/* Interactive 3D Wireframe CanvasUI stage */}
                    <div className="relative flex-1">
                      <WireframeObject
                        src="/cpp-emblem.svg"
                        lineColor={isDark ? '#60a5fa' : '#097df6'}
                        nodeColor={isDark ? '#38bdf8' : '#0284c7'}
                        nodes={true}
                        hiddenLines={0.25}
                        scan={0.35}
                        orbit={true}
                        zoom={false}
                        autoRotate={true}
                        autoRotateSpeed={0.35}
                        className="h-full w-full cursor-grab active:cursor-grabbing"
                      />
                    </div>

                    {/* Bottom spec footer */}
                    <div className="relative z-10 flex items-center justify-between border-t border-border/70 bg-card/75 px-4 py-2.5 text-[11px]">
                      <span className="font-mono text-muted-foreground">
                        C++98 · 11 · 17 · 20 · 23 · 26
                      </span>
                      <Link
                        to={slugToRoute('cpp/language')}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        核心语言规范
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </BlurFade>
              </div>
            </div>
          </div>
        </Canvas>
      </section>

      {/* ============================================================
          SECTION 2: INTERACTIVE REFERENCE WORKBENCH BENTO GRID
         ============================================================ */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-14 sm:px-6 lg:pt-18">
        <BlurFade inView delay={0.04}>
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
                01 / ARCHITECTURE & WORKBENCH
              </div>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                标准库架构与交互工作台
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
              将经典手册的严谨结构升级为可点击的架构图、标头导航树与 C++23 实测终端。
            </p>
          </div>
        </BlurFade>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Bento Card 1: STL Generic Architecture AnimatedBeam */}
          <BlurFade inView delay={0.08} className="lg:col-span-7">
            <MagicCard
              mode="gradient"
              gradientColor={cardGradientColor}
              gradientFrom={cardGradientFrom}
              gradientTo={cardGradientTo}
              gradientOpacity={isDark ? 0.42 : 0.35}
              className="h-full rounded-2xl shadow-xs"
            >
              <div className="flex h-full flex-col p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        STL 泛型解耦架构
                      </h3>
                      <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                        M + N 抽象
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      容器、范围与分配器经由迭代器及概念约束与算法和异步执行器完全解耦
                    </p>
                  </div>
                  <Link
                    to={slugToRoute('cpp/container')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <span>探索容器与算法</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <StlArchitectureBeam className="flex-1" />
              </div>
            </MagicCard>
          </BlurFade>

          {/* Bento Card 2: Interactive <std> Header FileTree */}
          <BlurFade inView delay={0.12} className="lg:col-span-5">
            <MagicCard
              mode="gradient"
              gradientColor={cardGradientColor}
              gradientFrom={cardGradientFrom}
              gradientTo={cardGradientTo}
              gradientOpacity={isDark ? 0.42 : 0.35}
              className="h-full rounded-2xl shadow-xs"
            >
              <div className="flex h-full flex-col p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        标准库 &lt;std&gt; 标头树
                      </h3>
                      <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                        {totals.headersCount} 标头
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      点击任意标头直达中文接口总览页
                    </p>
                  </div>
                  <Link
                    to="/headers"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <span>完整矩阵</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="h-[296px] overflow-hidden rounded-xl border border-border/80 bg-muted/30 py-2.5">
                  <Tree
                    initialExpandedItems={['containers', 'modern-23']}
                    openIcon={<FolderOpen className="h-3.5 w-3.5 text-primary" />}
                    closeIcon={<FolderCode className="h-3.5 w-3.5 text-muted-foreground" />}
                    className="h-full"
                  >
                    {HEADER_TREE_GROUPS.map((group) => (
                      <Folder
                        key={group.id}
                        value={group.id}
                        element={group.name}
                        className="px-1.5 py-1 font-mono text-xs font-semibold text-foreground hover:text-primary"
                      >
                        {group.headers.map((hdr) => (
                          <File
                            key={hdr.name}
                            value={`hdr-${hdr.name}`}
                            fileIcon={
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                            }
                            onClick={() => navigate(slugToRoute(`cpp/header/${hdr.name}`))}
                            className="w-full justify-start gap-2 px-2 py-1 text-left text-xs hover:bg-secondary/90"
                          >
                            <span className="flex min-w-0 flex-1 items-center gap-2">
                              <span className="shrink-0 font-mono font-medium text-foreground">
                                &lt;{hdr.name}&gt;
                              </span>
                              <span className="truncate text-[11px] text-muted-foreground">
                                {hdr.note}
                              </span>
                            </span>
                            {hdr.tag && (
                              <span className="ml-auto shrink-0 rounded border border-border bg-background px-1.5 py-px font-mono text-[9.5px] text-muted-foreground">
                                {hdr.tag}
                              </span>
                            )}
                          </File>
                        ))}
                      </Folder>
                    ))}
                  </Tree>
                </div>
              </div>
            </MagicCard>
          </BlurFade>

          {/* Bento Card 3: clang++ -std=c++23 Terminal Showcase */}
          <BlurFade inView delay={0.14} className="lg:col-span-6">
            <MagicCard
              mode="gradient"
              gradientColor={cardGradientColor}
              gradientFrom={cardGradientFrom}
              gradientTo={cardGradientTo}
              gradientOpacity={isDark ? 0.42 : 0.35}
              className="h-full rounded-2xl shadow-xs"
            >
              <div className="flex h-full flex-col p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TerminalIcon className="h-4 w-4 text-primary" />
                    <h3 className="text-base font-semibold tracking-tight text-foreground">
                      C++23 概念约束与 std::print 实测
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Link
                      to={slugToRoute('cpp/language/constraints')}
                      className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      concepts
                    </Link>
                    <Link
                      to={slugToRoute('cpp/io/print')}
                      className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      &lt;print&gt;
                    </Link>
                  </div>
                </div>

                <Terminal
                  startOnView={true}
                  className="max-h-none max-w-none flex-1 border-border/80 bg-card/90 shadow-none"
                >
                  <TypingAnimation duration={22} className="font-mono text-xs text-primary">
                    $ clang++ -std=c++23 -O2 -Wall pipeline.cpp -o bench
                  </TypingAnimation>
                  <AnimatedSpan className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                    ✔ concept std::ranges::input_range satisfied (0 SFINAE frames)
                  </AnimatedSpan>
                  <AnimatedSpan className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                    ✔ std::format_string compile-time checked via &lt;print&gt;
                  </AnimatedSpan>
                  <TypingAnimation duration={26} className="mt-1 font-mono text-xs text-foreground">
                    $ ./bench --samples 100000
                  </TypingAnimation>
                  <AnimatedSpan className="font-mono text-xs text-sky-600 dark:text-sky-400">
                    ranges::views::filter | take(3) → [0.42ms, 0.58ms, 0.71ms]
                  </AnimatedSpan>
                  <AnimatedSpan className="font-mono text-xs text-muted-foreground">
                    exit 0 · 0 heap allocations in lazy view pipeline
                  </AnimatedSpan>
                </Terminal>
              </div>
            </MagicCard>
          </BlurFade>

          {/* Bento Card 4: Modern C++20/23/26 Spotlight & Reference Utilities */}
          <BlurFade inView delay={0.18} className="lg:col-span-6">
            <MagicCard
              mode="gradient"
              gradientColor={cardGradientColor}
              gradientFrom={cardGradientFrom}
              gradientTo={cardGradientTo}
              gradientOpacity={isDark ? 0.42 : 0.35}
              className="h-full rounded-2xl shadow-xs"
            >
              <div className="flex h-full flex-col justify-between p-5 sm:p-6">
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-primary" />
                      <h3 className="text-base font-semibold tracking-tight text-foreground">
                        现代 C++20–C++26 焦点特性
                      </h3>
                    </div>
                    <Link
                      to={slugToRoute('cpp/compiler_support')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <span>全部特性表</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {SPOTLIGHT_FEATURES.map((feat) => (
                      <Link
                        key={feat.slug}
                        to={slugToRoute(feat.slug)}
                        className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card/85 p-3.5 transition-all hover:border-primary/45 hover:bg-card"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground transition-colors group-hover:text-primary">
                              {feat.name}
                            </span>
                            <span
                              className={cn(
                                'rounded border px-1.5 py-px font-mono text-[10px] font-semibold',
                                feat.badgeClass,
                              )}
                            >
                              {feat.std}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            {feat.desc}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Compact secondary utility links */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3.5 text-xs">
                  <Link
                    to="/glossary"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/85 px-3 py-1.5 font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <BookText className="h-3.5 w-3.5 text-primary" />
                    <span>双语术语词典 ({totals.glossaryTerms})</span>
                  </Link>
                  <Link
                    to={slugToRoute('cpp/header')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/85 px-3 py-1.5 font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-primary" />
                    <span>标准库标头总览</span>
                  </Link>
                </div>
              </div>
            </MagicCard>
          </BlurFade>
        </div>
      </section>

      {/* ============================================================
          SECTION 3: MODERN C++ EVOLUTION DIFF (CodeComparison)
         ============================================================ */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-16 sm:px-6 lg:pt-20">
        <BlurFade inView delay={0.04}>
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
                02 / IDIOMATIC EVOLUTION
              </div>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                经典 C++ 与现代标准写法对比
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
              对比传统样板与 C++20/23 惯用法差异，直达背后对应的中文标准库规范词条。
            </p>
          </div>
          <ModernCppCompare />
        </BlurFade>
      </section>

      {/* ============================================================
          SECTION 4: STANDARD EVOLUTION & COMPILER ANALYTICS (Mebius)
         ============================================================ */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-16 sm:px-6 lg:pt-20">
        <BlurFade inView delay={0.04}>
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
                03 / DATA INSIGHTS
              </div>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                ISO 标准演进与编译器就绪度
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Switcher for the right compiler chart: C++23 vs C++26 */}
              <div
                role="group"
                aria-label="选择编译器支持对比标准"
                className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 text-xs"
              >
                {(['C++23', 'C++26'] as const).map((std) => (
                  <button
                    key={std}
                    type="button"
                    onClick={() => setCompilerStd(std)}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                      compilerStd === std
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {std} 支持度
                  </button>
                ))}
              </div>

              <Link
                to="/analytics"
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                <span>完整数据洞察</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </BlurFade>

        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          <BlurFade inView delay={0.08} className="flex min-w-0">
            <AssetOverviewBarChart
              title="C++11 → C++26 核心与标准库演进"
              series={growthSeries}
              periods={growthPeriods}
              period={growthMode}
              onPeriodChange={(next) => {
                setHiddenGrowthSeries([]);
                setGrowthMode(next === 'pages' ? 'pages' : 'features');
              }}
              hiddenSeries={hiddenGrowthSeries}
              onHiddenSeriesChange={setHiddenGrowthSeries}
              insightLabel="趋势："
              seeInsightLabel="进入标准演进与语料洞察"
              onSeeInsightClick={() => navigate('/analytics')}
              onMoreClick={() => navigate('/analytics')}
              locale="zh-CN"
              currency={growthMode === 'features' ? 'FEAT' : 'PAGES'}
              style={isDark ? DARK_CHART_STYLE : undefined}
              className="border border-border/80 shadow-xs"
            />
          </BlurFade>

          <BlurFade inView delay={0.14} className="flex min-w-0">
            <IncomeOverviewChart
              title={`${compilerStd} 主流编译器支持度`}
              totalLabel={`已追踪特性总数（核心 ${compilerChartData.coreTotal} + 标准库 ${compilerChartData.libTotal}）`}
              total={compilerChartData.targetTotal}
              change={compilerChartData.libDeltaVs20}
              changeLabel="较 C++20 标准库特性增量"
              breakdownTitle="GCC / Clang / MSVC / Apple Clang 实测支持"
              breakdownDescription={`对照 ${compilerStd} 共 ${compilerChartData.targetTotal} 项特性目标（悬停或点击柱条查看占比）`}
              periods={compilerChartData.periods}
              target={compilerChartData.targetTotal}
              insightLabel="查看全部 C++11–C++26 编译器支持矩阵"
              onInsightClick={() => navigate('/analytics')}
              onMoreClick={() => navigate('/analytics')}
              locale="zh-CN"
              currency="FEAT"
              style={isDark ? DARK_CHART_STYLE : undefined}
              className="border border-border/80 shadow-xs"
            />
          </BlurFade>
        </div>
      </section>

      {/* ============================================================
          SECTION 5: QUICK REFERENCE DIRECTORY (Classic 1-Click Portal)
         ============================================================ */}
      <section className="mx-auto w-full max-w-[1440px] px-4 pt-16 sm:px-6 lg:pt-20">
        <BlurFade inView delay={0.04}>
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
                04 / QUICK REFERENCE INDEX
              </div>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                全领域核心索引
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
              保留经典 cppreference 的高密度一键直达体验，覆盖 C++ 核心语言、STL 各子库与 ISO C 标准库。
            </p>
          </div>
          <QuickReferenceDirectory analytics={analytics} />
        </BlurFade>
      </section>
    </div>
  );
}

export default HomePage;
