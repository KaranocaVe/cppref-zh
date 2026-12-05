import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { Canvas } from '@/components/canvasui/Canvas';
import { ParticleSelect, type ParticleSelectItem } from '@/components/canvasui/ParticleSelect';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { CompilerFeatureRow } from '@/types/content';
import {
  AssetOverviewBarChart,
  type AssetOverviewPeriod,
  type AssetOverviewSeries,
} from '@/components/asset-overview-bar-chart';
import {
  IncomeOverviewChart,
  type IncomeOverviewPeriod,
} from '@/components/income-overview-chart';

type TrackedStd = 'C++11' | 'C++14' | 'C++17' | 'C++20' | 'C++23' | 'C++26';

const COMPILER_STD_ITEMS: ParticleSelectItem[] = [
  { value: 'C++11', label: 'C++11', color: '#0ea5e9' },
  { value: 'C++14', label: 'C++14', color: '#06b6d4' },
  { value: 'C++17', label: 'C++17', color: '#14b8a6' },
  { value: 'C++20', label: 'C++20', color: '#6366f1' },
  { value: 'C++23', label: 'C++23', color: '#10b981' },
  { value: 'C++26', label: 'C++26', color: '#a855f7' },
];

function formatPaperLabel(paper?: string): string {
  if (!paper) return '—';
  return paper.replace(/(\d)([PN]\d)/g, '$1 / $2');
}

function classifySupport(raw: string): 'unsupported' | 'partial' | 'supported' {
  const val = raw.trim();
  if (!val || val === '未支持' || val === '否' || val === '-' || /^no$/i.test(val) || val === '—') {
    return 'unsupported';
  }
  if (/部分|partial/i.test(val)) return 'partial';
  return 'supported';
}

function formatSupportCell(raw: string, unsupportedLabel: string): string {
  const val = raw.trim();
  if (!val || val === '-' || val === '—' || val === '未支持' || /^no$/i.test(val)) {
    return unsupportedLabel;
  }
  return val
    .replace(/\*\*/g, '*')
    .replace(/(\))\*/g, '$1')
    .replace(/\*(\d)/g, ' → $1')
    .replace(/(\))(\d)/g, '$1 → $2')
    .replace(/\*$/, '');
}

function SupportPill({ raw, unsupportedLabel }: { raw: string; unsupportedLabel: string }) {
  const status = classifySupport(raw);
  const label = formatSupportCell(raw, unsupportedLabel);

  return (
    <span
      title={raw}
      className={cn(
        'inline-block min-w-0 max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium leading-tight md:max-w-[148px]',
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
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      <div className="border-b border-border/75 px-5 py-7 sm:px-8">
        <div className="h-8 w-56 animate-pulse rounded-md bg-muted" />
        <div className="mt-2.5 h-4 w-80 animate-pulse rounded bg-muted/70" />
      </div>
      <div className="px-4 py-6 sm:px-8 sm:py-7">
        <div className="mb-10 grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="mebius-tray">
            <div className="h-[460px] animate-pulse rounded-2xl bg-card/70" />
          </div>
          <div className="mebius-tray">
            <div className="h-[460px] animate-pulse rounded-2xl bg-card/70" />
          </div>
        </div>
        <div className="h-96 animate-pulse rounded-xl border border-border/75 bg-card/50" />
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  const { locale, analytics, ensureAnalytics, isDark } = useApp();
  const navigate = useNavigate();
  const matrixRef = useRef<HTMLElement>(null);
  const copy = UI_COPY[locale].analytics;
  const chartLocale = locale === 'en' ? 'en-US' : 'zh-CN';

  // Chart states
  const [compilerStd, setCompilerStd] = useState<TrackedStd>('C++23');
  const [overviewPeriod, setOverviewPeriod] = useState<'features' | 'headers'>('features');
  const [hiddenOverviewSeries, setHiddenOverviewSeries] = useState<string[]>([]);

  // WG21 Proposal Matrix filters
  const [matrixStd, setMatrixStd] = useState<'ALL' | 'C++20' | 'C++23' | 'C++26'>('ALL');
  const [matrixKind, setMatrixKind] = useState<'all' | 'core' | 'lib'>('all');
  const [matrixStatus, setMatrixStatus] = useState<'all' | 'full' | 'gaps'>('all');
  const [matrixQuery, setMatrixQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    void ensureAnalytics(locale);
  }, [ensureAnalytics, locale]);

  useEffect(() => {
    document.title = `${copy.title} — ${UI_COPY[locale].docTitleSuffix}`;
  }, [copy.title, locale]);

  useEffect(() => {
    setPage(1);
  }, [matrixStd, matrixKind, matrixStatus, matrixQuery, pageSize]);

  // Chart 1: IncomeOverviewChart (Compiler conformance by standard)
  const compilerChartData = useMemo(() => {
    if (!analytics) return null;
    const entry = analytics.compilerSupportByStandard[compilerStd];
    if (!entry) return null;

    const totalTarget = entry.coreTotal + entry.libTotal;
    const periods: IncomeOverviewPeriod[] = entry.compilers.map((c) => ({
      id: c.compiler,
      label: c.compiler,
      amount: c.supported,
    }));

    return {
      totalTarget,
      coreTotal: entry.coreTotal,
      libTotal: entry.libTotal,
      periods,
    };
  }, [analytics, compilerStd]);

  // Chart 2: AssetOverviewBarChart (C++11 -> C++26 core vs library features & headers added)
  const overviewConfig = useMemo(() => {
    if (!analytics) return null;
    const growth = analytics.standardGrowth;
    const ticks = growth.map((g) => g.standard);

    const periods: AssetOverviewPeriod[] = [
      {
        value: 'features',
        label: copy.chart2Features,
        ticks,
        bars: growth.map((g) => ({
          label: `${g.standard} (${g.year})`,
          values: { core: g.coreFeatures, lib: g.libFeatures },
        })),
      },
      {
        value: 'headers',
        label: copy.chart2Headers,
        ticks,
        bars: growth.map((g) => ({
          label: `${g.standard} (${g.year})`,
          values: { headers: g.headersAdded },
        })),
      },
    ];

    const seriesByPeriod: Record<typeof overviewPeriod, AssetOverviewSeries[]> = {
      features: [
        { key: 'core', label: copy.chart2CoreSeries, color: 'blue' },
        { key: 'lib', label: copy.chart2LibSeries, color: 'orange' },
      ],
      headers: [{ key: 'headers', label: copy.chart2HeadersSeries, color: 'green' }],
    };

    return {
      periods,
      series: seriesByPeriod[overviewPeriod],
      currency: overviewPeriod === 'features' ? 'FEAT' : 'COUNT',
    };
  }, [analytics, overviewPeriod, copy]);

  // WG21 Proposal Matrix counts & filtering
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

  const jumpToMatrix = (std?: 'ALL' | 'C++20' | 'C++23' | 'C++26') => {
    if (std) setMatrixStd(std);
    matrixRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!analytics || !compilerChartData || !overviewConfig) {
    return <AnalyticsSkeleton />;
  }

  const targetMatrixStd: 'ALL' | 'C++20' | 'C++23' | 'C++26' =
    compilerStd === 'C++20' || compilerStd === 'C++23' || compilerStd === 'C++26'
      ? compilerStd
      : 'ALL';

  return (
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      {/* Unified Tactile 2-Line Editorial Header wrapped in CanvasUI paper texture */}
      <header className="relative border-b border-border/75">
        <Canvas
          layer="background"
          preset="paper"
          roughness={0.2}
          weave={0.05}
          folds={0}
          crumples={0}
          stains={0}
          interactive={true}
          glow={0.09}
          color={isDark ? '#09090b' : '#ffffff'}
          shadow={isDark ? '#18181b' : '#e4e4e7'}
          className="w-full"
        >
          <div className="flex flex-col justify-between gap-3 px-4 py-6 sm:flex-row sm:items-end sm:px-8 sm:py-7">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                {copy.title}
              </h1>
              <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                {copy.subtitle(
                  analytics.archiveDate,
                  analytics.totals.totalPages.toLocaleString(),
                  analytics.totals.totalFeaturesTracked,
                  analytics.featuredProposals.length,
                )}
              </p>
            </div>

            <Link
              to={slugToRoute('cpp/compiler_support', locale)}
              className="inline-flex items-center gap-1 self-start text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:self-auto"
            >
              <span>{copy.viewRawTable}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Canvas>
      </header>

      <div className="px-4 py-6 sm:px-8 sm:py-7">
        {/* Single 2-Column Mebius Gallery Row */}
        <section
          aria-label={copy.chartsAria}
          className="mb-10 grid grid-cols-1 gap-6 xl:grid-cols-2"
        >
          {/* Chart 1: Mainstream Compiler Conformance */}
          <div className="mebius-tray flex flex-col gap-3">
            <div className="relative z-20 flex items-center justify-between gap-2 px-1.5 pt-0.5">
              <span className="text-xs font-medium text-muted-foreground">{copy.stdVersion}</span>
              <div className="flex h-[30px] w-[104px] items-center">
                <ParticleSelect
                  className="w-full"
                  style={
                    {
                      minHeight: 30,
                      '--ps-height': '30px',
                      '--ps-radius': '8px',
                      '--ps-font-size': '12px',
                    } as CSSProperties
                  }
                  items={COMPILER_STD_ITEMS}
                  value={compilerStd}
                  onChange={(val) => setCompilerStd(val as TrackedStd)}
                  mode="dither"
                  particleSize={2}
                  spread={0.35}
                  speed={1.3}
                  swatches
                  ariaLabel={copy.stdSelectAria}
                />
              </div>
            </div>

          <IncomeOverviewChart
            title={copy.chart1Title(compilerStd)}
            totalLabel={copy.chart1TotalLabel(compilerChartData.coreTotal, compilerChartData.libTotal)}
            total={compilerChartData.totalTarget}
            change={null}
            breakdownTitle={copy.chart1BreakdownTitle}
            breakdownDescription={copy.chart1BreakdownDesc(compilerStd, compilerChartData.totalTarget)}
            periods={compilerChartData.periods}
            target={compilerChartData.totalTarget}
            insightLabel={
              targetMatrixStd === 'ALL'
                ? copy.chart1InsightAll
                : copy.chart1InsightStd(targetMatrixStd)
            }
            onInsightClick={() => jumpToMatrix(targetMatrixStd)}
            onMoreClick={() => navigate(slugToRoute('cpp/compiler_support', locale))}
            locale={chartLocale}
            currency="FEAT"
            className="flex-1"
          />
        </div>

        {/* Chart 2: Core Language vs Standard Library Evolution */}
        <div className="mebius-tray flex flex-col">
          <AssetOverviewBarChart
            title={copy.chart2Title}
            series={overviewConfig.series}
            periods={overviewConfig.periods}
            period={overviewPeriod}
            onPeriodChange={(next) => {
              setOverviewPeriod(next as 'features' | 'headers');
              setHiddenOverviewSeries([]);
            }}
            hiddenSeries={hiddenOverviewSeries}
            onHiddenSeriesChange={setHiddenOverviewSeries}
            seeInsightLabel={copy.chart2Action}
            onSeeInsightClick={() => jumpToMatrix('ALL')}
            onMoreClick={() => navigate(slugToRoute('cpp/compiler_support', locale))}
            locale={chartLocale}
            currency={overviewConfig.currency}
            className="h-full justify-between"
          />
        </div>
      </section>

      {/* WG21 Proposal & Compiler Support Reference Table */}
      <section id="proposal-matrix" ref={matrixRef} className="scroll-mt-16">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {copy.matrixTitle}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
              {copy.matrixSubtitle(analytics.featuredProposals.length)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {copy.legendSupported}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {copy.legendPartial}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              {copy.legendUnsupported}
            </span>
          </div>
        </div>

        {/* Integrated Filter Toolbar */}
        <div className="mb-4 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {/* Standard filter */}
            <div className="inline-flex rounded-lg border border-border/80 bg-secondary/40 p-0.5">
              {(['ALL', 'C++20', 'C++23', 'C++26'] as const).map((std) => (
                <button
                  key={std}
                  type="button"
                  onClick={() => setMatrixStd(std)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    matrixStd === std
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {std === 'ALL' ? copy.all : std}
                  <span className="ml-1 font-mono text-[10px] opacity-75">
                    {proposalCounts[std]}
                  </span>
                </button>
              ))}
            </div>

            {/* Kind filter */}
            <div className="inline-flex rounded-lg border border-border/80 bg-secondary/40 p-0.5">
              {(
                [
                  { id: 'all', label: copy.kindAll },
                  { id: 'core', label: copy.kindCore },
                  { id: 'lib', label: copy.kindLib },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMatrixKind(cat.id)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    matrixKind === cat.id
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Compiler support status filter */}
            <div className="inline-flex rounded-lg border border-border/80 bg-secondary/40 p-0.5">
              {(
                [
                  { id: 'all', label: copy.statusAll },
                  { id: 'full', label: copy.statusFull },
                  { id: 'gaps', label: copy.statusGaps },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setMatrixStatus(st.id)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    matrixStatus === st.id
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search input */}
          <div className="relative w-full xl:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={matrixQuery}
              onChange={(e) => setMatrixQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="h-8.5 w-full rounded-lg border border-border/80 bg-background pr-8 pl-8.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none"
            />
            {matrixQuery && (
              <button
                type="button"
                onClick={() => setMatrixQuery('')}
                aria-label={copy.clearSearch}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Hairline Table (Desktop) + Mobile-Native Card List (< md) */}
        <div className="overflow-hidden rounded-xl border border-border/75 bg-background">
          {/* Mobile-native card stack */}
          <div className="divide-y divide-border/60 md:hidden">
            {paginatedProposals.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-muted-foreground">
                {copy.empty}
              </div>
            ) : (
              paginatedProposals.map((row, idx) => (
                <article
                  key={`m-${row.standard}-${row.paper ?? idx}-${row.name}`}
                  className="space-y-2.5 px-4 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[11px] font-medium',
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
                      <span className="text-[11px] text-muted-foreground">
                        {row.kind === 'core' ? copy.kindCore : copy.kindLib}
                      </span>
                    </div>

                    {row.paper &&
                      (row.paperUrl ? (
                        <a
                          href={row.paperUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                        >
                          <span>{formatPaperLabel(row.paper)}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span className="rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {formatPaperLabel(row.paper)}
                        </span>
                      ))}
                  </div>

                  <div className="text-[13px] leading-snug font-medium text-foreground">
                    {row.docSlug ? (
                      <Link
                        to={slugToRoute(row.docSlug, locale)}
                        className="group inline-flex items-start gap-1 transition-colors hover:text-primary"
                      >
                        <span>{row.name}</span>
                        <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-55" />
                      </Link>
                    ) : (
                      <span>{row.name}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    {(
                      [
                        ['GCC', row.gcc],
                        ['Clang', row.clang],
                        ['MSVC', row.msvc],
                        ['Apple', row.appleClang],
                      ] as const
                    ).map(([compiler, val]) => (
                      <div
                        key={compiler}
                        className="flex min-w-0 items-center justify-between gap-1.5 rounded-lg border border-border/55 bg-secondary/20 px-2 py-1"
                      >
                        <span className="shrink-0 text-[10.5px] font-medium text-muted-foreground">
                          {compiler}
                        </span>
                        <SupportPill raw={val} unsupportedLabel={copy.unsupported} />
                      </div>
                    ))}
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border/75 bg-secondary/35 text-[11px] font-medium text-muted-foreground">
                  <th className="py-2.5 pr-3 pl-4">{copy.colStdKind}</th>
                  <th className="px-3 py-2.5">{copy.colFeature}</th>
                  <th className="px-3 py-2.5">{copy.colPaper}</th>
                  <th className="px-3 py-2.5">GCC</th>
                  <th className="px-3 py-2.5">Clang</th>
                  <th className="px-3 py-2.5">MSVC</th>
                  <th className="py-2.5 pr-4 pl-3">Apple Clang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedProposals.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-xs text-muted-foreground">
                      {copy.empty}
                    </td>
                  </tr>
                ) : (
                  paginatedProposals.map((row, idx) => (
                    <tr
                      key={`${row.standard}-${row.paper ?? idx}-${row.name}`}
                      className="transition-colors hover:bg-secondary/30"
                    >
                      <td className="py-2.5 pr-3 pl-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 font-mono text-[11px] font-medium',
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
                          <span className="text-[11px] text-muted-foreground">
                            {row.kind === 'core' ? copy.kindCore : copy.kindLib}
                          </span>
                        </div>
                      </td>
                      <td className="max-w-[340px] px-3 py-2.5">
                        {row.docSlug ? (
                          <Link
                            to={slugToRoute(row.docSlug, locale)}
                            className="group inline-flex items-start gap-1 font-medium text-foreground transition-colors hover:text-primary"
                          >
                            <span className="leading-snug">{row.name}</span>
                            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
                          </Link>
                        ) : (
                          <span className="leading-snug font-medium text-foreground">
                            {row.name}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.paper ? (
                          row.paperUrl ? (
                            <a
                              href={row.paperUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                            >
                              <span>{formatPaperLabel(row.paper)}</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : (
                            <span className="rounded border border-border/80 bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              {formatPaperLabel(row.paper)}
                            </span>
                          )
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <SupportPill raw={row.gcc} unsupportedLabel={copy.unsupported} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <SupportPill raw={row.clang} unsupportedLabel={copy.unsupported} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <SupportPill raw={row.msvc} unsupportedLabel={copy.unsupported} />
                      </td>
                      <td className="py-2.5 pr-4 pl-3 whitespace-nowrap">
                        <SupportPill raw={row.appleClang} unsupportedLabel={copy.unsupported} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border/75 px-4 py-3 text-xs text-muted-foreground sm:flex-row">
            <div className="flex items-center gap-3">
              <span className="font-mono">
                {filteredProposals.length === 0
                  ? '0 / 0'
                  : `${(safePage - 1) * pageSize + 1}–${Math.min(safePage * pageSize, filteredProposals.length)} / ${filteredProposals.length}`}
              </span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                aria-label={copy.perPageAria}
                className="rounded-md border border-border/80 bg-background px-2 py-1 text-xs text-foreground focus:border-foreground/40 focus:outline-none"
              >
                <option value={25}>{copy.perPage(25)}</option>
                <option value={50}>{copy.perPage(50)}</option>
                <option value={100}>{copy.perPage(100)}</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-md border border-border/80 bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {copy.prevPage}
              </button>
              <span className="px-2 font-mono text-xs text-foreground">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-md border border-border/80 bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copy.nextPage}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
