import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  GitBranch,
  Layers,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '@/context/app-context';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { CompilerFeatureRow } from '@/types/content';
import {
  AssetOverviewBarChart,
  type AssetOverviewPeriod,
  type AssetOverviewSeries,
} from '@/components/asset-overview-bar-chart';
import { IncomeOverviewChart, type IncomeOverviewPeriod } from '@/components/income-overview-chart';
import { RevenueOverviewChart, type RevenueOverviewPoint } from '@/components/revenue-overview-chart';
import {
  ExpensesChart,
  type ExpensesCategory,
  type ExpensesPeriod,
} from '@/components/expenses-chart';
import {
  AssetAllocationChart,
  type AssetAllocationClass,
  type AssetAllocationFlow,
} from '@/components/asset-allocation-chart';
import {
  CategoryBreakdownChart,
  type CategoryBreakdownCategory,
} from '@/components/category-breakdown-chart';
import { ForceField } from '@/components/canvasui/ForceField';
import { NumberTicker } from '@/components/ui/number-ticker';
import { BlurFade } from '@/components/ui/blur-fade';
import { MagicCard } from '@/components/ui/magic-card';
import { Highlighter } from '@/components/ui/highlighter';

const STANDARD_ORDER = ['C++11', 'C++14', 'C++17', 'C++20', 'C++23', 'C++26'] as const;
type TrackedStd = (typeof STANDARD_ORDER)[number];

interface MigrationGuide {
  from: string;
  to: string;
  value: number;
  title: string;
  since: string;
  legacyLabel: string;
  modernLabel: string;
  legacySnippet: string;
  modernSnippet: string;
  rationale: string;
  docs: { label: string; slug: string }[];
}

const MIGRATION_CLASSES: AssetAllocationClass[] = [
  { key: 'raw-ptr', label: '裸指针 / 手动释放', color: 'orange', side: 'from' },
  { key: 'manual-loop', label: '手写迭代循环', color: 'orange-light', side: 'from' },
  { key: 'sfinae', label: 'SFINAE / enable_if', color: 'yellow', side: 'from' },
  { key: 'legacy-io', label: 'printf / iostream', color: 'blue-light', side: 'from' },
  { key: 'raw-thread', label: '裸线程 / 错误码', color: 'purple', side: 'from' },
  { key: 'smart-ptr', label: '智能指针 unique/shared', color: 'blue', side: 'to' },
  { key: 'ranges', label: 'std::ranges 视图管道', color: 'green', side: 'to' },
  { key: 'concepts', label: 'Concepts 约束', color: 'purple', side: 'to' },
  { key: 'format-print', label: 'std::format / print', color: 'blue-light', side: 'to' },
  { key: 'jthread-expected', label: 'jthread / expected', color: 'orange', side: 'to' },
];

const MIGRATION_GUIDES: MigrationGuide[] = [
  {
    from: 'raw-ptr',
    to: 'smart-ptr',
    value: 34,
    title: '所有权语义显式化：裸指针 → 智能指针',
    since: 'C++11 / C++14',
    legacyLabel: '裸指针 / 手动释放',
    modernLabel: '智能指针 unique/shared',
    legacySnippet: 'auto* p = new Widget(args...);\n// 异常路径易泄漏\ndelete p;',
    modernSnippet: 'auto p = std::make_unique<Widget>(args...);\n// RAII 作用域确定性析构，零额外开销',
    rationale:
      '将隐式所有权转化为类型系统可验证的独占（unique_ptr）或共享（shared_ptr）语义，在异常展开和早退路径中彻底消除悬挂与泄漏。',
    docs: [
      { label: 'std::unique_ptr', slug: 'cpp/memory/unique_ptr' },
      { label: 'std::shared_ptr', slug: 'cpp/memory/shared_ptr' },
    ],
  },
  {
    from: 'raw-ptr',
    to: 'ranges',
    value: 8,
    title: '非拥有缓冲区视图：指针+长度 → span / ranges',
    since: 'C++20',
    legacyLabel: '裸指针 / 手动释放',
    modernLabel: 'std::ranges 视图管道',
    legacySnippet: 'void process(const int* data, std::size_t n);',
    modernSnippet: 'void process(std::span<const int> data);',
    rationale:
      '以 std::span 统一数组、vector 与静态缓冲区接口，保留连续内存零开销特性，同时无缝接入范围算法与边界检查。',
    docs: [
      { label: 'std::span', slug: 'cpp/container/span' },
      { label: '范围库总览', slug: 'cpp/ranges' },
    ],
  },
  {
    from: 'manual-loop',
    to: 'ranges',
    value: 28,
    title: '声明式数据流：手写循环 → Ranges 惰性视图',
    since: 'C++20 / C++23',
    legacyLabel: '手写迭代循环',
    modernLabel: 'std::ranges 视图管道',
    legacySnippet:
      'std::vector<int> out;\nfor (auto it = v.begin(); it != v.end(); ++it)\n  if (*it > 0) out.push_back(*it * 2);',
    modernSnippet:
      'auto view = v | std::views::filter([](int x){ return x > 0; })\n              | std::views::transform([](int x){ return x * 2; });',
    rationale:
      '通过可组合的惰性视图适配器消除中间容器分配，降低迭代器失效风险，并让算法意图一目了然。',
    docs: [
      { label: '范围库 (Ranges)', slug: 'cpp/ranges' },
      { label: 'std::vector', slug: 'cpp/container/vector' },
    ],
  },
  {
    from: 'sfinae',
    to: 'concepts',
    value: 24,
    title: '可读的模板契约：SFINAE → Concepts 与 requires',
    since: 'C++20',
    legacyLabel: 'SFINAE / enable_if',
    modernLabel: 'Concepts 约束',
    legacySnippet:
      'template<class T, std::enable_if_t<std::is_integral_v<T>, int> = 0>\nT gcd(T a, T b);',
    modernSnippet: 'template<std::integral T>\nT gcd(T a, T b);',
    rationale:
      '以一等语言约束取代晦涩的 SFINAE 技巧，带来清晰的编译错误诊断、更快的重载解析与可复用的语义概念。',
    docs: [
      { label: '约束与概念 (Constraints)', slug: 'cpp/language/constraints' },
      { label: '概念库标头 <concepts>', slug: 'cpp/header/concepts' },
    ],
  },
  {
    from: 'sfinae',
    to: 'ranges',
    value: 6,
    title: '迭代器派发升级：tag dispatch → range 概念约束',
    since: 'C++20',
    legacyLabel: 'SFINAE / enable_if',
    modernLabel: 'std::ranges 视图管道',
    legacySnippet: 'template<class It>\nvoid sort_impl(It f, It l, std::random_access_iterator_tag);',
    modernSnippet: 'template<std::ranges::random_access_range R>\nvoid sort_impl(R&& r);',
    rationale:
      '用范围概念直接表达容器与视图能力（如 random_access_range、contiguous_range），统一泛型算法入口。',
    docs: [
      { label: '范围库 (Ranges)', slug: 'cpp/ranges' },
      { label: '约束与概念', slug: 'cpp/language/constraints' },
    ],
  },
  {
    from: 'legacy-io',
    to: 'format-print',
    value: 22,
    title: '类型安全高性能输出：printf / iostream → format & print',
    since: 'C++20 / C++23',
    legacyLabel: 'printf / iostream',
    modernLabel: 'std::format / print',
    legacySnippet: 'std::cout << std::hex << std::setw(4) << id << " (" << name << ")\\n";',
    modernSnippet: 'std::println("{:04x} ({})", id, name);',
    rationale:
      '编译期检查格式串类型安全，摆脱 iostream 状态标志污染，提供原生 Unicode 终端输出与接近底层缓冲区的吞吐性能。',
    docs: [
      { label: 'std::print (C++23)', slug: 'cpp/io/print' },
      { label: 'std::format (C++20)', slug: 'cpp/utility/format/format' },
    ],
  },
  {
    from: 'raw-thread',
    to: 'jthread-expected',
    value: 26,
    title: '结构化并发与值语义错误：thread / errno → jthread & expected',
    since: 'C++20 / C++23',
    legacyLabel: '裸线程 / 错误码',
    modernLabel: 'jthread / expected',
    legacySnippet: 'std::thread t(worker); // 忘记 join() 将 std::terminate\nint err = parse(buf, &val);',
    modernSnippet:
      'std::jthread t([](std::stop_token st){ /* 协作取消 */ });\nstd::expected<Config, ParseErr> cfg = parse(buf);',
    rationale:
      'std::jthread 在析构时自动请求停止并汇合；std::expected 以零异常开销的函数式 monadic 接口显式表达可恢复错误。',
    docs: [
      { label: 'std::jthread (C++20)', slug: 'cpp/thread/jthread' },
      { label: 'std::expected (C++23)', slug: 'cpp/utility/expected' },
    ],
  },
];

const MIGRATION_FLOWS: AssetAllocationFlow[] = MIGRATION_GUIDES.map((g) => ({
  from: g.from,
  to: g.to,
  value: g.value,
}));

function formatPaperLabel(paper?: string): string {
  if (!paper) return '—';
  return paper.replace(/(\d)([PN]\d)/g, '$1 / $2');
}

function classifySupport(raw: string): 'unsupported' | 'partial' | 'supported' {
  const val = raw.trim();
  if (!val || val === '未支持' || val === '否' || val === '-') return 'unsupported';
  if (val.includes('部分')) return 'partial';
  return 'supported';
}

function formatSupportCell(raw: string): string {
  const val = raw.trim();
  if (!val || val === '-') return '未支持';
  return val
    .replace(/\*\*/g, '*')
    .replace(/(\))\*/g, '$1')
    .replace(/\*(\d)/g, ' → $1')
    .replace(/(\))(\d)/g, '$1 → $2')
    .replace(/\*$/, '');
}

function SupportPill({ raw }: { raw: string }) {
  const status = classifySupport(raw);
  const label = formatSupportCell(raw);

  return (
    <span
      title={raw}
      className={cn(
        'inline-flex max-w-[148px] items-center truncate rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium leading-tight',
        status === 'supported' &&
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        status === 'partial' &&
          'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        status === 'unsupported' &&
          'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400',
      )}
    >
      {label}
    </span>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <div className="h-64 animate-pulse rounded-3xl border border-border bg-card/70" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-[460px] animate-pulse rounded-3xl border border-border bg-card/70" />
        <div className="h-[460px] animate-pulse rounded-3xl border border-border bg-card/70" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="h-[460px] animate-pulse rounded-3xl border border-border bg-card/70" />
        <div className="h-[460px] animate-pulse rounded-3xl border border-border bg-card/70" />
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  const { isDark, analytics, ensureAnalytics } = useApp();
  const navigate = useNavigate();
  const matrixRef = useRef<HTMLElement>(null);

  // Interactive chart states
  const [overviewPeriod, setOverviewPeriod] = useState<'features' | 'pages' | 'headers'>('features');
  const [hiddenOverviewSeries, setHiddenOverviewSeries] = useState<string[]>([]);
  const [compilerStd, setCompilerStd] = useState<TrackedStd>('C++23');
  const [readinessStd, setReadinessStd] = useState<'C++23' | 'C++26'>('C++23');
  const [expensePeriod, setExpensePeriod] = useState<'stl' | 'core'>('stl');
  const [selectedExpenseCat, setSelectedExpenseCat] = useState<string | null>(null);
  const [selectedFlowIndex, setSelectedFlowIndex] = useState<number | null>(0);

  // WG21 Proposal Matrix filters
  const [matrixStd, setMatrixStd] = useState<'ALL' | 'C++20' | 'C++23' | 'C++26'>('ALL');
  const [matrixKind, setMatrixKind] = useState<'all' | 'core' | 'lib'>('all');
  const [matrixStatus, setMatrixStatus] = useState<'all' | 'full' | 'gaps'>('all');
  const [matrixQuery, setMatrixQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    void ensureAnalytics();
  }, [ensureAnalytics]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [matrixStd, matrixKind, matrixStatus, matrixQuery, pageSize]);

  const forceFieldColor = useMemo<[number, number, number]>(
    () => (isDark ? [0.23, 0.51, 0.96] : [0.04, 0.49, 0.96]),
    [isDark],
  );

  // Chart 1: AssetOverviewBarChart data (C++11 -> C++26 growth)
  const overviewConfig = useMemo(() => {
    if (!analytics) return null;
    const growth = analytics.standardGrowth;
    const ticks = growth.map((g) => g.standard);

    const periods: AssetOverviewPeriod[] = [
      {
        value: 'features',
        label: '核心/标准库特性',
        ticks,
        bars: growth.map((g) => ({
          label: `${g.standard} (${g.year})`,
          values: { core: g.coreFeatures, lib: g.libFeatures },
        })),
        insight:
          '自 C++17 起标准库特性数量反超核心语言，C++23 标准库达 103 项、C++26 草案已收录 98 项。',
      },
      {
        value: 'pages',
        label: '文档条目分布',
        ticks,
        bars: growth.map((g) => ({
          label: `${g.standard} (${g.year})`,
          values: { docs: g.docPages },
        })),
        insight:
          'C++11（2,452 页）与 C++20（2,016 页）构成现代 C++ 的两次范式跃迁高峰。',
      },
      {
        value: 'headers',
        label: '新增标头演进',
        ticks,
        bars: growth.map((g) => ({
          label: `${g.standard} (${g.year})`,
          values: { headers: g.headersAdded },
        })),
        insight:
          'C++11 一次性引入 28 个现代标头，C++20/23/26 持续以每代 10–15 个标头稳步扩张。',
      },
    ];

    const seriesByPeriod: Record<typeof overviewPeriod, AssetOverviewSeries[]> = {
      features: [
        { key: 'core', label: '核心语言特性', color: 'blue' },
        { key: 'lib', label: '标准库特性', color: 'orange' },
      ],
      pages: [{ key: 'docs', label: '版本涉及文档条目', color: 'purple' }],
      headers: [{ key: 'headers', label: '标准新增标头数', color: 'green' }],
    };

    const currencyByPeriod: Record<typeof overviewPeriod, string> = {
      features: 'FEAT',
      pages: 'PAGES',
      headers: 'COUNT',
    };

    return {
      periods,
      series: seriesByPeriod[overviewPeriod],
      currency: currencyByPeriod[overviewPeriod],
    };
  }, [analytics, overviewPeriod]);

  // Chart 2: IncomeOverviewChart data (Compiler Conformance by Standard)
  const compilerChartData = useMemo(() => {
    if (!analytics) return null;
    const entry = analytics.compilerSupportByStandard[compilerStd];
    if (!entry) return null;

    const totalTarget = entry.coreTotal + entry.libTotal;
    const idx = STANDARD_ORDER.indexOf(compilerStd);
    const prevStd = idx > 0 ? STANDARD_ORDER[idx - 1] : null;
    const prevEntry = prevStd ? analytics.compilerSupportByStandard[prevStd] : null;
    const delta = prevEntry ? totalTarget - (prevEntry.coreTotal + prevEntry.libTotal) : null;

    const periods: IncomeOverviewPeriod[] = entry.compilers.map((c) => ({
      id: c.compiler,
      label: c.compiler,
      amount: c.supported,
    }));

    return {
      totalTarget,
      coreTotal: entry.coreTotal,
      libTotal: entry.libTotal,
      delta,
      prevStd,
      periods,
      compilers: entry.compilers,
    };
  }, [analytics, compilerStd]);

  // Chart 3: RevenueOverviewChart data (C++23 & C++26 Readiness 180° Radial Gauge)
  const readinessConfig = useMemo(() => {
    if (!analytics) return null;
    const getFourAvg = (std: 'C++23' | 'C++26') => {
      const comps = analytics.compilerSupportByStandard[std]?.compilers ?? [];
      const main4 = comps.filter((c) =>
        ['GCC', 'Clang', 'MSVC', 'Apple Clang'].includes(c.compiler),
      );
      const avg = main4.reduce((sum, c) => sum + c.pct, 0) / Math.max(1, main4.length);
      return Math.round(avg * 10) / 10;
    };

    const avg23 = getFourAvg('C++23');
    const avg26 = getFourAvg('C++26');

    const mapByStd = (std: 'C++23' | 'C++26') => {
      const list = analytics.compilerSupportByStandard[std]?.compilers ?? [];
      return Object.fromEntries(list.map((c) => [c.compiler, c.pct]));
    };

    const c23 = mapByStd('C++23');
    const c26 = mapByStd('C++26');

    if (readinessStd === 'C++23') {
      const points: RevenueOverviewPoint[] = [
        { date: 'c23-edg', value: c23['EDG eccp'] ?? 61 },
        { date: 'c23-apple', value: c23['Apple Clang'] ?? 61.7 },
        { date: 'c23-intel', value: c23['Intel C++'] ?? 74.4 },
        { date: 'c23-clang', value: c23['Clang'] ?? 79.9 },
        { date: 'c23-avg', value: avg23 },
      ];
      const labels: Record<string, string> = {
        'c23-edg': 'EDG eccp 前端就绪',
        'c23-apple': 'Apple Clang 就绪',
        'c23-intel': 'Intel C++ 就绪',
        'c23-clang': 'Clang (LLVM) 就绪',
        'c23-avg': '四大主流编译器均值',
      };
      return {
        data: points,
        previous: avg26,
        changeLabel: '领先 C++26 均值',
        pillLabel: 'C++23 主流就绪度',
        description: `MSVC ${c23['MSVC']}% · GCC ${c23['GCC']}% · Clang ${c23['Clang']}% · Apple ${c23['Apple Clang']}%`,
        insightTitle: 'C++23 已进入生产可用阶段',
        insightDescription:
          'MSVC (98.6%) 与 GCC (87.6%) 领跑核心与标准库特性，std::expected / std::print / deducing this 均已广泛落地。',
        formatDate: (d: string) => labels[d] ?? d,
      };
    }

    // C++26: use ISO date "2026-05-20" for last point so elapsed > 36% triggers amber "in-progress" state cleanly
    const points: RevenueOverviewPoint[] = [
      { date: 'c26-edg', value: c26['EDG eccp'] ?? 5.7 },
      { date: 'c26-apple', value: c26['Apple Clang'] ?? 13.5 },
      { date: 'c26-msvc', value: c26['MSVC'] ?? 16.5 },
      { date: '2026-05-20', value: avg26 },
    ];
    const labels: Record<string, string> = {
      'c26-edg': 'EDG eccp 早期跟进',
      'c26-apple': 'Apple Clang 早期跟进',
      'c26-msvc': 'MSVC 跟进进度',
      '2026-05-20': '四大主流编译器均值',
    };
    return {
      data: points,
      previous: avg23,
      changeLabel: '较 C++23 成熟度',
      pillLabel: 'C++26 草案就绪度',
      description: `GCC ${c26['GCC']}% · Clang ${c26['Clang']}% · MSVC ${c26['MSVC']}% · Apple ${c26['Apple Clang']}%`,
      insightTitle: 'C++26 草案特性高速推进中',
      insightDescription:
        'GCC 已率先实现 66.9%（89 项）、Clang 实现 48.1%（64 项），静态反射、Contracts 与 std::execution 正陆续落地。',
      formatDate: (d: string) => labels[d] ?? d,
    };
  }, [analytics, readinessStd]);

  // Chart 4: ExpensesChart data (STL Domain Distribution Donut)
  const expensesConfig = useMemo(() => {
    if (!analytics) return null;
    const byId = Object.fromEntries(analytics.domains.map((d) => [d.id, d]));

    const stlCategories: ExpensesCategory[] = [
      { id: 'container', label: '容器库', color: 'green' },
      { id: 'numeric', label: '数值计算', color: 'orange' },
      { id: 'ranges', label: '范围库', color: 'purple' },
      { id: 'utility', label: '通用工具', color: 'yellow' },
      { id: 'io', label: '输入输出', color: 'blue' },
    ];

    const coreCategories: ExpensesCategory[] = [
      { id: 'c-ref', label: 'C 语言标准库', color: 'blue' },
      { id: 'mem-types', label: '内存与类型支持', color: 'green' },
      { id: 'thread', label: '并发线程', color: 'purple' },
      { id: 'language', label: '核心语言规范', color: 'orange' },
      { id: 'headers', label: '标准库标头总览', color: 'yellow' },
    ];

    const slugMap: Record<string, string> = {
      container: 'cpp/container',
      numeric: 'cpp/numeric',
      ranges: 'cpp/ranges',
      utility: 'cpp/utility',
      io: 'cpp/io',
      'c-ref': 'c',
      'mem-types': 'cpp/memory',
      thread: 'cpp/thread',
      language: 'cpp/language',
      headers: 'cpp/header',
    };

    const periods: ExpensesPeriod[] = [
      {
        value: 'stl',
        label: '标准库领域',
        values: {
          container: byId.container?.pages ?? 791,
          numeric: byId.numeric?.pages ?? 529,
          ranges: byId.ranges?.pages ?? 446,
          utility: byId.utility?.pages ?? 408,
          io: byId.io?.pages ?? 388,
        },
        budget: analytics.totals.cppPages,
        previous: (byId.experimental?.pages ?? 638) + 1600,
        changeLabel: 'Top 5 核心域占比',
      },
      {
        value: 'core',
        label: '语言与C库',
        values: {
          'c-ref': analytics.totals.cPages,
          'mem-types': (byId.memory?.pages ?? 279) + (byId.types?.pages ?? 155),
          thread: byId.thread?.pages ?? 268,
          language: byId.language?.pages ?? 206,
          headers: analytics.corpusBreakdown.find((b) => b.id === 'headers')?.count ?? 146,
        },
        budget: analytics.totals.totalPages,
        previous: analytics.totals.cPages + 900,
        changeLabel: '系统与底层子集',
      },
    ];

    return {
      categories: expensePeriod === 'stl' ? stlCategories : coreCategories,
      periods,
      slugMap,
    };
  }, [analytics, expensePeriod]);

  // Chart 6: CategoryBreakdownChart data (6,734-page Corpus Breakdown)
  const corpusCategories = useMemo<CategoryBreakdownCategory[]>(() => {
    if (!analytics) return [];
    const byId = Object.fromEntries(analytics.domains.map((d) => [d.id, d]));
    const colorMap: Record<string, CategoryBreakdownCategory['color']> = {
      'cpp-lib': 'purple',
      'c-ref': 'blue',
      'cpp-lang': 'orange',
      headers: 'green',
    };

    const ordered = [...analytics.corpusBreakdown].sort((a, b) => b.count - a.count);

    return ordered.map((item) => {
      if (item.id === 'cpp-lib') {
        const coreContainers =
          (byId.container?.pages ?? 791) +
          (byId.ranges?.pages ?? 446) +
          (byId.algorithm?.pages ?? 194);
        const numericIo =
          (byId.numeric?.pages ?? 529) +
          (byId.utility?.pages ?? 408) +
          (byId.io?.pages ?? 388) +
          (byId.chrono?.pages ?? 331);
        const rest = Math.max(0, item.count - coreContainers - numericIo);
        return {
          key: item.id,
          label: item.label,
          color: 'purple',
          items: [
            { label: '容器 · 范围 · 算法', amount: coreContainers },
            { label: '数值 · 工具 · IO · 时间', amount: numericIo },
            { label: '并发 · 内存 · 实验与其他', amount: rest },
          ],
        };
      }
      return {
        key: item.id,
        label: item.label,
        amount: item.count,
        color: colorMap[item.id] ?? 'blue',
      };
    });
  }, [analytics]);

  // Proposal matrix filtering
  const proposalCounts = useMemo(() => {
    const list = analytics?.featuredProposals ?? [];
    return {
      ALL: list.length,
      'C++20': list.filter((p) => p.standard === 'C++20').length,
      'C++23': list.filter((p) => p.standard === 'C++23').length,
      'C++26': list.filter((p) => p.standard === 'C++26').length,
    };
  }, [analytics]);

  const filteredProposals = useMemo<CompilerFeatureRow[]>(() => {
    const list = analytics?.featuredProposals ?? [];
    const q = matrixQuery.trim().toLowerCase();

    return list.filter((row) => {
      if (matrixStd !== 'ALL' && row.standard !== matrixStd) return false;
      if (matrixKind !== 'all' && row.kind !== matrixKind) return false;

      if (matrixStatus !== 'all') {
        const statuses = [row.gcc, row.clang, row.msvc, row.appleClang].map(classifySupport);
        const allFull = statuses.every((s) => s === 'supported');
        if (matrixStatus === 'full' && !allFull) return false;
        if (matrixStatus === 'gaps' && allFull) return false;
      }

      if (q) {
        const haystack = [
          row.name,
          row.paper ?? '',
          row.docSlug ?? '',
          row.standard,
          row.gcc,
          row.clang,
          row.msvc,
          row.appleClang,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [analytics, matrixStd, matrixKind, matrixStatus, matrixQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProposals.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProposals = useMemo(
    () => filteredProposals.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredProposals, safePage, pageSize],
  );

  const activeMigration = MIGRATION_GUIDES[selectedFlowIndex ?? 0] ?? MIGRATION_GUIDES[0];

  const jumpToMatrix = (std?: 'ALL' | 'C++20' | 'C++23' | 'C++26') => {
    if (std) setMatrixStd(std);
    matrixRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!analytics || !overviewConfig || !compilerChartData || !readinessConfig || !expensesConfig) {
    return <AnalyticsSkeleton />;
  }

  const cppLibCount =
    analytics.corpusBreakdown.find((b) => b.id === 'cpp-lib')?.count ?? 5726;

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-8 sm:px-6">
      {/* Hero Banner with CanvasUI ForceField Hex-Lattice Backdrop */}
      <BlurFade delay={0.04} inView={false}>
        <ForceField
          layer="background"
          shape="hexagon"
          color={forceFieldColor}
          vignette={0.86}
          intensity={isDark ? 0.38 : 0.22}
          clickRipples
          cellScale={18}
          className="overflow-hidden rounded-3xl border border-border/90 bg-card/85 shadow-sm"
        >
          <div className="relative px-6 py-8 sm:px-10 sm:py-10">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <Activity className="h-3.5 w-3.5" />
                <span>ISO/IEC 14882 标准演进与编译器实时全景</span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 px-3 py-1 font-mono text-[11px] text-muted-foreground backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                归档快照：{analytics.archiveDate}
              </span>
            </div>

            <div className="mt-5 max-w-3xl">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
                C++ 标准演进与
                <span className="mx-1.5">
                  <Highlighter
                    action="underline"
                    color={isDark ? '#60a5fa' : '#097df6'}
                    strokeWidth={2.2}
                    padding={2}
                  >
                    编译器洞察仪表盘
                  </Highlighter>
                </span>
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                基于 zh.cppreference.com 2026.05 完整中文归档自动聚合统计：横跨 C++11 至 C++26
                六个世代的核心语言与标准库提案、六大编译器实现度，以及现代 C++ 范式迁移路径。点击图表任意区域或切换周期即可交互探索。
              </p>
            </div>

            {/* 4 Real KPI Cards with Magic UI NumberTicker */}
            <div className="mt-7 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              <MagicCard
                className="rounded-2xl border border-border/80 bg-background/85 backdrop-blur-sm"
                gradientColor={isDark ? '#1e3a8a55' : '#dbeafe88'}
                gradientFrom="#097df6"
                gradientTo="#6366f1"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>收录中文页面</span>
                    <BookOpen className="h-4 w-4 text-primary" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <NumberTicker
                      value={analytics.totals.totalPages}
                      className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                    />
                    <span className="text-xs font-medium text-muted-foreground">页</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    C++ {analytics.totals.cppPages.toLocaleString()} · C{' '}
                    {analytics.totals.cPages.toLocaleString()}
                  </p>
                </div>
              </MagicCard>

              <MagicCard
                className="rounded-2xl border border-border/80 bg-background/85 backdrop-blur-sm"
                gradientColor={isDark ? '#7c2d1255' : '#ffedd588'}
                gradientFrom="#fa7319"
                gradientTo="#f59e0b"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>标准提案特性</span>
                    <Sparkles className="h-4 w-4 text-amber-500" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <NumberTicker
                      value={analytics.totals.totalFeaturesTracked}
                      delay={0.08}
                      className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                    />
                    <span className="text-xs font-medium text-muted-foreground">项</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    C++11–C++26 核心语言 + 标准库
                  </p>
                </div>
              </MagicCard>

              <MagicCard
                className="rounded-2xl border border-border/80 bg-background/85 backdrop-blur-sm"
                gradientColor={isDark ? '#064e3b55' : '#d1fae588'}
                gradientFrom="#10b981"
                gradientTo="#06b6d4"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>标准标头</span>
                    <Layers className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <NumberTicker
                      value={analytics.totals.headersCount}
                      delay={0.14}
                      className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                    />
                    <span className="text-xs font-medium text-muted-foreground">个</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    <Link to="/headers" className="text-primary hover:underline">
                      进入标头与容器矩阵 →
                    </Link>
                  </p>
                </div>
              </MagicCard>

              <MagicCard
                className="rounded-2xl border border-border/80 bg-background/85 backdrop-blur-sm"
                gradientColor={isDark ? '#581c8755' : '#f3e8ff88'}
                gradientFrom="#a855f7"
                gradientTo="#ec4899"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>C++20–26 追踪提案</span>
                    <Cpu className="h-4 w-4 text-purple-500" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <NumberTicker
                      value={analytics.featuredProposals.length}
                      delay={0.2}
                      className="font-mono text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                    />
                    <span className="text-xs font-medium text-muted-foreground">条</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => jumpToMatrix('ALL')}
                      className="cursor-pointer text-primary hover:underline"
                    >
                      检索 WG21 编译器矩阵 ↓
                    </button>
                  </p>
                </div>
              </MagicCard>
            </div>
          </div>
        </ForceField>
      </BlurFade>

      {/* Row 1: Chart 1 (AssetOverviewBarChart) + Chart 2 (IncomeOverviewChart) */}
      <section aria-label="标准增长与编译器实现" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BlurFade delay={0.08} inView>
          <div className="flex h-full flex-col">
            <AssetOverviewBarChart
              title="C++11 → C++26 演进规模"
              series={overviewConfig.series}
              periods={overviewConfig.periods}
              period={overviewPeriod}
              onPeriodChange={(next) => {
                setOverviewPeriod(next as 'features' | 'pages' | 'headers');
                setHiddenOverviewSeries([]);
              }}
              hiddenSeries={hiddenOverviewSeries}
              onHiddenSeriesChange={setHiddenOverviewSeries}
              insightLabel="趋势洞察："
              seeInsightLabel="查看 WG21 提案支持矩阵"
              onSeeInsightClick={() => jumpToMatrix('ALL')}
              onMoreClick={() => navigate(slugToRoute('cpp/compiler_support'))}
              locale="zh-CN"
              currency={overviewConfig.currency}
              className="h-full justify-between"
            />
          </div>
        </BlurFade>

        <BlurFade delay={0.12} inView>
          <div className="flex h-full flex-col gap-3">
            {/* Interactive Standard Pill Switcher for Compiler Conformance */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-2.5">
              <span className="text-xs font-semibold text-muted-foreground">选择标准版本</span>
              <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="编译器支持标准切换">
                {STANDARD_ORDER.map((std) => {
                  const active = compilerStd === std;
                  return (
                    <button
                      key={std}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCompilerStd(std)}
                      className={cn(
                        'cursor-pointer rounded-full px-2.5 py-1 font-mono text-xs font-medium transition-all',
                        active
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                      )}
                    >
                      {std}
                    </button>
                  );
                })}
              </div>
            </div>

            <IncomeOverviewChart
              title={`${compilerStd} 主流编译器实现度`}
              totalLabel={`${compilerStd} 追踪特性总数（核心 ${compilerChartData.coreTotal} + 库 ${compilerChartData.libTotal}）`}
              total={compilerChartData.totalTarget}
              change={compilerChartData.delta}
              changeLabel={
                compilerChartData.prevStd ? `较 ${compilerChartData.prevStd} 提案项数` : ''
              }
              breakdownTitle="六大编译器已支持项数"
              breakdownDescription={`对照 ${compilerChartData.totalTarget} 项 ${compilerStd} 标准提案，悬停或点击条形锁定对比`}
              periods={compilerChartData.periods}
              target={compilerChartData.totalTarget}
              insightLabel={`在矩阵中筛选 ${
                compilerStd === 'C++20' || compilerStd === 'C++23' || compilerStd === 'C++26'
                  ? compilerStd
                  : 'C++20–26'
              } 提案明细`}
              onInsightClick={() =>
                jumpToMatrix(
                  compilerStd === 'C++20' || compilerStd === 'C++23' || compilerStd === 'C++26'
                    ? compilerStd
                    : 'ALL',
                )
              }
              onMoreClick={() => navigate(slugToRoute('cpp/compiler_support'))}
              locale="zh-CN"
              currency="FEAT"
              className="flex-1"
            />
          </div>
        </BlurFade>
      </section>

      {/* Row 2: Chart 3 (RevenueOverviewChart) + Chart 4 (ExpensesChart) */}
      <section aria-label="生态就绪度与标准库分布" className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <BlurFade delay={0.1} inView>
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-2.5">
              <span className="text-xs font-semibold text-muted-foreground">生态成熟度仪表盘</span>
              <div className="inline-flex rounded-full bg-secondary p-0.5">
                {(['C++23', 'C++26'] as const).map((std) => (
                  <button
                    key={std}
                    type="button"
                    onClick={() => setReadinessStd(std)}
                    className={cn(
                      'cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-semibold transition-all',
                      readinessStd === std
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {std}
                  </button>
                ))}
              </div>
            </div>

            <RevenueOverviewChart
              title={`${readinessStd} 编译器生态就绪度`}
              description={readinessConfig.description}
              label={readinessConfig.pillLabel}
              data={readinessConfig.data}
              target={100}
              previous={readinessConfig.previous}
              changeLabel={readinessConfig.changeLabel}
              insightTitle={readinessConfig.insightTitle}
              insightDescription={readinessConfig.insightDescription}
              detailsLabel={`筛选 ${readinessStd} 提案`}
              onDetailsClick={() => jumpToMatrix(readinessStd)}
              onMoreClick={() => navigate(slugToRoute('cpp/compiler_support'))}
              formatDate={readinessConfig.formatDate}
              locale="zh-CN"
              currency="PCT"
              className="flex-1 justify-between"
            />
          </div>
        </BlurFade>

        <BlurFade delay={0.14} inView>
          <div className="flex h-full flex-col gap-3">
            <ExpensesChart
              title="STL 与标准文档领域分布"
              totalLabel={expensePeriod === 'stl' ? 'Top 5 标准库域合计' : '底层与 C 体系合计'}
              remainingLabel={
                expensePeriod === 'stl' ? '实验特性与其余 STL' : '其他标准库条目'
              }
              categories={expensesConfig.categories}
              periods={expensesConfig.periods}
              period={expensePeriod}
              onPeriodChange={(next) => {
                setExpensePeriod(next as 'stl' | 'core');
                setSelectedExpenseCat(null);
              }}
              category={selectedExpenseCat}
              onCategoryChange={setSelectedExpenseCat}
              onMoreClick={() => navigate(slugToRoute('cpp'))}
              locale="zh-CN"
              currency="PAGES"
              className="flex-1 justify-between max-md:[&>div:nth-child(3)]:flex-col max-md:[&>div:nth-child(3)]:items-center max-md:[&>div:nth-child(3)]:gap-6 max-md:[&>div:nth-child(3)>div:first-child]:w-full"
            />

            {/* Contextual quick navigation bar synced with pinned donut category */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                {selectedExpenseCat
                  ? `已锁定领域：${
                      expensesConfig.categories.find((c) => c.id === selectedExpenseCat)?.label ?? ''
                    }`
                  : '点击环图扇区或左侧分类项，直达对应中文文档入口'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedExpenseCat && expensesConfig.slugMap[selectedExpenseCat] ? (
                  <Link
                    to={slugToRoute(expensesConfig.slugMap[selectedExpenseCat])}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    进入该领域文档
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  analytics.domains.slice(0, 4).map((d) => (
                    <Link
                      key={d.id}
                      to={slugToRoute(d.slug)}
                      className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      {d.label}
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>
        </BlurFade>
      </section>

      {/* Row 3: Chart 6 (CategoryBreakdownChart — 6,734-page Corpus Breakdown) */}
      <BlurFade delay={0.12} inView>
        <section aria-label="语料构成刻度分布">
          <CategoryBreakdownChart
            title="中文归档语料构成"
            revenueLabel="C++ 体系文档"
            revenue={analytics.totals.cppPages}
            previousRevenue={cppLibCount}
            expensesLabel="全站归档总条目"
            previousExpenses={analytics.totals.cppPages}
            changeLabel="额外扩展覆盖"
            categories={corpusCategories}
            manageLabel="探索 154 个标准标头"
            onManageClick={() => navigate('/headers')}
            locale="zh-CN"
            currency="PAGES"
          />
        </section>
      </BlurFade>

      {/* Row 4: Chart 5 (AssetAllocationChart — Modern C++ Paradigm Migration Sankey) */}
      <BlurFade delay={0.12} inView>
        <section aria-label="现代 C++ 范式迁移流向" className="space-y-4">
          <AssetAllocationChart
            title="现代 C++ 范式迁移图谱"
            unit="现代替代映射"
            description="从 C++98/03 易错惯用法流向 C++11–C++23 零开销抽象；点击任意流带查看代码对照与标准文档"
            icon={<GitBranch className="h-5 w-5" />}
            classes={MIGRATION_CLASSES}
            flows={MIGRATION_FLOWS}
            allocatedLabel="当前展示迁移模式"
            totalLabel="核心迁移索引总计"
            index={selectedFlowIndex}
            onIndexChange={(idx) => {
              if (idx !== null) setSelectedFlowIndex(idx);
            }}
            reductionsLabel="旧范式迁出占比"
            additionsLabel="现代方案承接占比"
            onMoreClick={() => navigate(slugToRoute('cpp/language'))}
            locale="zh-CN"
            currency="MIG"
          />

          {/* Interactive Migration Detail Panel synced with Sankey selection */}
          <div className="rounded-3xl border border-border bg-card p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-primary/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                  {activeMigration.since}
                </span>
                <h3 className="text-base font-bold text-foreground">{activeMigration.title}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {MIGRATION_GUIDES.map((g, i) => {
                  const active = (selectedFlowIndex ?? 0) === i;
                  return (
                    <button
                      key={`${g.from}-${g.to}`}
                      type="button"
                      onClick={() => setSelectedFlowIndex(i)}
                      className={cn(
                        'cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                      )}
                    >
                      {g.modernLabel.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    旧范式 · {activeMigration.legacyLabel}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-muted-foreground">
                    Legacy
                  </span>
                </div>
                <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-foreground/90">
                  <code>{activeMigration.legacySnippet}</code>
                </pre>
              </div>

              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    现代替代 · {activeMigration.modernLabel}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400">
                    Modern C++
                  </span>
                </div>
                <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-foreground">
                  <code>{activeMigration.modernSnippet}</code>
                </pre>
              </div>
            </div>

            <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {activeMigration.rationale}
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {activeMigration.docs.map((doc) => (
                  <Link
                    key={doc.slug}
                    to={slugToRoute(doc.slug)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 font-mono text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    <span>{doc.label}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      </BlurFade>

      {/* Interactive WG21 Proposal & Compiler Support Matrix */}
      <section
        id="proposal-matrix"
        ref={matrixRef}
        className="scroll-mt-20 rounded-3xl border border-border bg-card shadow-xs"
      >
        <div className="border-b border-border p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Cpu className="h-3.5 w-3.5" />
                <span>WG21 标准提案编译器追踪矩阵</span>
              </div>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                C++20 / C++23 / C++26 特性支持总表
              </h2>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                覆盖 {analytics.featuredProposals.length} 项 WG21 提案（核心语言 + 标准库），支持按提案编号（如{' '}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                  P2300
                </code>
                ）、特性名（如{' '}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                  ranges
                </code>
                、
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                  mdspan
                </code>
                、
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                  constexpr
                </code>
                ）实时检索。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                已支持版本
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-1 text-amber-700 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                部分支持
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-rose-600 dark:text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                未支持
              </span>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {/* Standard filter */}
              <div className="inline-flex rounded-xl border border-border bg-background p-1">
                {(['ALL', 'C++20', 'C++23', 'C++26'] as const).map((std) => (
                  <button
                    key={std}
                    type="button"
                    onClick={() => setMatrixStd(std)}
                    className={cn(
                      'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      matrixStd === std
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {std === 'ALL' ? '全部' : std}
                    <span className="ml-1 font-mono text-[10px] opacity-75">
                      {proposalCounts[std]}
                    </span>
                  </button>
                ))}
              </div>

              {/* Category filter */}
              <div className="inline-flex rounded-xl border border-border bg-background p-1">
                {(
                  [
                    { id: 'all', label: '全部类别' },
                    { id: 'core', label: '核心语言' },
                    { id: 'lib', label: '标准库' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setMatrixKind(cat.id)}
                    className={cn(
                      'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      matrixKind === cat.id
                        ? 'bg-secondary font-semibold text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Compiler status filter */}
              <div className="inline-flex rounded-xl border border-border bg-background p-1">
                {(
                  [
                    { id: 'all', label: '不限状态' },
                    { id: 'full', label: '四大全支持' },
                    { id: 'gaps', label: '存在未/部分支持' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setMatrixStatus(st.id)}
                    className={cn(
                      'cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                      matrixStatus === st.id
                        ? 'bg-secondary font-semibold text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full xl:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={matrixQuery}
                onChange={(e) => setMatrixQuery(e.target.value)}
                placeholder="搜索提案名、P2300、ranges、mdspan…"
                className="h-9.5 w-full rounded-xl border border-input bg-background pr-9 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
              {matrixQuery && (
                <button
                  type="button"
                  onClick={() => setMatrixQuery('')}
                  aria-label="清空搜索"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 pr-3 pl-5">标准 / 分类</th>
                <th className="px-3 py-3">特性与文档</th>
                <th className="px-3 py-3">WG21 提案</th>
                <th className="px-3 py-3">GCC</th>
                <th className="px-3 py-3">Clang</th>
                <th className="px-3 py-3">MSVC</th>
                <th className="py-3 pr-5 pl-3">Apple Clang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {paginatedProposals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center text-sm text-muted-foreground">
                    未找到匹配的 WG21 提案，尝试放宽标准或搜索词过滤条件。
                  </td>
                </tr>
              ) : (
                paginatedProposals.map((row, idx) => (
                  <tr
                    key={`${row.standard}-${row.paper ?? idx}-${row.name}`}
                    className="transition-colors hover:bg-accent/35"
                  >
                    <td className="py-3 pr-3 pl-5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold',
                            row.standard === 'C++26' &&
                              'bg-purple-500/12 text-purple-700 dark:text-purple-300',
                            row.standard === 'C++23' &&
                              'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                            row.standard === 'C++20' &&
                              'bg-blue-500/12 text-blue-700 dark:text-blue-300',
                          )}
                        >
                          {row.standard}
                        </span>
                        <span className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {row.kind === 'core' ? '核心语言' : '标准库'}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[320px] px-3 py-3">
                      {row.docSlug ? (
                        <Link
                          to={slugToRoute(row.docSlug)}
                          className="group inline-flex items-start gap-1 font-medium text-foreground transition-colors hover:text-primary"
                        >
                          <span className="leading-snug">{row.name}</span>
                          <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-45 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                        </Link>
                      ) : (
                        <span className="font-medium leading-snug text-foreground">{row.name}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {row.paper ? (
                        row.paperUrl ? (
                          <a
                            href={row.paperUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                          >
                            <span>{formatPaperLabel(row.paper)}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                            {formatPaperLabel(row.paper)}
                          </span>
                        )
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <SupportPill raw={row.gcc} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <SupportPill raw={row.clang} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <SupportPill raw={row.msvc} />
                    </td>
                    <td className="py-3 pr-5 pl-3 whitespace-nowrap">
                      <SupportPill raw={row.appleClang} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-xs text-muted-foreground sm:flex-row">
          <div className="flex items-center gap-3">
            <span>
              共匹配 <strong className="font-mono text-foreground">{filteredProposals.length}</strong>{' '}
              项提案，当前第{' '}
              <strong className="font-mono text-foreground">
                {filteredProposals.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredProposals.length)}
              </strong>{' '}
              项
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="每页显示条数"
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value={25}>25 条 / 页</option>
              <option value={50}>50 条 / 页</option>
              <option value={100}>100 条 / 页</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              上一页
            </button>
            <span className="px-2 font-mono text-xs text-foreground">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              下一页
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
