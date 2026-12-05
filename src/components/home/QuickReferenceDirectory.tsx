import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { localePath, slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

type Track = 'cpp' | 'c';

interface RefItem {
  label: string;
  enLabel?: string;
  slug: string;
  since?: string;
  mono?: boolean;
}

interface RefCategory {
  id: string;
  title: string;
  enTitle: string;
  rootSlug: string;
  items: RefItem[];
}

const CPP_CATEGORIES: RefCategory[] = [
  {
    id: 'language',
    title: '核心语言',
    enTitle: 'Core Language',
    rootSlug: 'cpp/language',
    items: [
      { label: '基本概念', enLabel: 'Basic concepts', slug: 'cpp/language/basic_concepts' },
      { label: '关键词', enLabel: 'Keywords', slug: 'cpp/keyword' },
      { label: '类型系统', enLabel: 'Type system', slug: 'cpp/language/type' },
      { label: '声明与初始化', enLabel: 'Initialization', slug: 'cpp/language/initialization' },
      { label: '表达式与值类别', enLabel: 'Value categories', slug: 'cpp/language/value_category' },
      { label: '函数与 Lambda', enLabel: 'Lambda expressions', slug: 'cpp/language/lambda' },
      { label: '类与继承', enLabel: 'Classes & inheritance', slug: 'cpp/language/classes' },
      { label: '模板', enLabel: 'Templates', slug: 'cpp/language/templates' },
      { label: '协程', enLabel: 'Coroutines', slug: 'cpp/language/coroutines', since: '20' },
      { label: '模块', enLabel: 'Modules', slug: 'cpp/language/modules', since: '20' },
      { label: '契约', enLabel: 'Contracts', slug: 'cpp/language/contracts', since: '26' },
      { label: '预处理器', enLabel: 'Preprocessor', slug: 'cpp/preprocessor' },
    ],
  },
  {
    id: 'container',
    title: '容器与视图',
    enTitle: 'Containers & Views',
    rootSlug: 'cpp/container',
    items: [
      { label: 'std::vector', slug: 'cpp/container/vector', mono: true },
      { label: 'std::array', slug: 'cpp/container/array', mono: true, since: '11' },
      { label: 'std::deque', slug: 'cpp/container/deque', mono: true },
      { label: 'std::list', slug: 'cpp/container/list', mono: true },
      { label: 'std::set / std::map', slug: 'cpp/container/map', mono: true },
      { label: 'std::unordered_map', slug: 'cpp/container/unordered_map', mono: true, since: '11' },
      { label: 'std::flat_map', slug: 'cpp/container/flat_map', mono: true, since: '23' },
      { label: 'std::span', slug: 'cpp/container/span', mono: true, since: '20' },
      { label: 'std::mdspan', slug: 'cpp/container/mdspan', mono: true, since: '23' },
      { label: 'std::stack / queue', slug: 'cpp/container/stack', mono: true },
    ],
  },
  {
    id: 'algorithm',
    title: '算法与范围',
    enTitle: 'Algorithms & Ranges',
    rootSlug: 'cpp/algorithm',
    items: [
      { label: '算法库总览', enLabel: 'Algorithms overview', slug: 'cpp/algorithm' },
      { label: 'std::sort', slug: 'cpp/algorithm/sort', mono: true },
      { label: 'std::find / search', slug: 'cpp/algorithm/find', mono: true },
      { label: 'std::transform', slug: 'cpp/algorithm/transform', mono: true },
      { label: '范围库', enLabel: 'Ranges library', slug: 'cpp/ranges', since: '20' },
      { label: '视图适配器', enLabel: 'Range adaptors', slug: 'cpp/ranges/filter_view', since: '20' },
      { label: 'std::ranges::to', slug: 'cpp/ranges/to', mono: true, since: '23' },
      { label: '迭代器库', enLabel: 'Iterators library', slug: 'cpp/iterator' },
      { label: '执行策略', enLabel: 'Execution policies', slug: 'cpp/algorithm/execution_policy_tag_t', since: '17' },
      { label: 'std::execution', slug: 'cpp/execution', mono: true, since: '26' },
    ],
  },
  {
    id: 'memory',
    title: '内存与智能指针',
    enTitle: 'Memory & Smart Pointers',
    rootSlug: 'cpp/memory',
    items: [
      { label: 'std::unique_ptr', slug: 'cpp/memory/unique_ptr', mono: true, since: '11' },
      { label: 'std::shared_ptr', slug: 'cpp/memory/shared_ptr', mono: true, since: '11' },
      { label: 'std::weak_ptr', slug: 'cpp/memory/weak_ptr', mono: true, since: '11' },
      { label: 'std::allocator', slug: 'cpp/memory/allocator', mono: true },
      { label: '多态分配器', enLabel: 'Polymorphic allocators', slug: 'cpp/memory/polymorphic_allocator', since: '17' },
      { label: 'std::construct_at', slug: 'cpp/memory/construct_at', mono: true, since: '20' },
      { label: '底层内存操作', enLabel: 'operator new / delete', slug: 'cpp/memory/new/operator_new' },
      { label: '内存模型', enLabel: 'Memory model', slug: 'cpp/language/memory_model', since: '11' },
    ],
  },
  {
    id: 'utility',
    title: '通用工具与概念',
    enTitle: 'Utilities & Concepts',
    rootSlug: 'cpp/utility',
    items: [
      { label: 'std::optional', slug: 'cpp/utility/optional', mono: true, since: '17' },
      { label: 'std::variant', slug: 'cpp/utility/variant', mono: true, since: '17' },
      { label: 'std::expected', slug: 'cpp/utility/expected', mono: true, since: '23' },
      { label: 'std::tuple', slug: 'cpp/utility/tuple', mono: true, since: '11' },
      { label: 'std::any', slug: 'cpp/utility/any', mono: true, since: '17' },
      { label: 'std::function', slug: 'cpp/utility/functional/function', mono: true, since: '11' },
      { label: 'std::move / forward', slug: 'cpp/utility/move', mono: true, since: '11' },
      { label: '类型萃取', enLabel: 'Metaprogramming', slug: 'cpp/meta', since: '11' },
      { label: '概念库', enLabel: 'Concepts library', slug: 'cpp/concepts', since: '20' },
      { label: '具名要求', enLabel: 'Named requirements', slug: 'cpp/named_req' },
    ],
  },
  {
    id: 'string-io',
    title: '字符串、格式化与 I/O',
    enTitle: 'Strings, Format & I/O',
    rootSlug: 'cpp/io',
    items: [
      { label: 'std::string', slug: 'cpp/string/basic_string', mono: true },
      { label: 'std::string_view', slug: 'cpp/string/basic_string_view', mono: true, since: '17' },
      { label: 'std::format', slug: 'cpp/utility/format', mono: true, since: '20' },
      { label: 'std::print', slug: 'cpp/io/print', mono: true, since: '23' },
      { label: 'std::iostream', slug: 'cpp/io', mono: true },
      { label: '文件流', enLabel: 'File streams', slug: 'cpp/io/basic_fstream' },
      { label: '文件系统', enLabel: 'Filesystem', slug: 'cpp/filesystem', since: '17' },
      { label: '正则表达式', enLabel: 'Regular expressions', slug: 'cpp/regex', since: '11' },
      { label: 'std::from_chars', slug: 'cpp/utility/from_chars', mono: true, since: '17' },
    ],
  },
  {
    id: 'concurrency',
    title: '并发与原子',
    enTitle: 'Concurrency & Atomics',
    rootSlug: 'cpp/thread',
    items: [
      { label: 'std::thread', slug: 'cpp/thread/thread', mono: true, since: '11' },
      { label: 'std::jthread', slug: 'cpp/thread/jthread', mono: true, since: '20' },
      { label: 'std::mutex / unique_lock', slug: 'cpp/thread/mutex', mono: true, since: '11' },
      { label: 'std::condition_variable', slug: 'cpp/thread/condition_variable', mono: true, since: '11' },
      { label: 'std::future / async', slug: 'cpp/thread/async', mono: true, since: '11' },
      { label: 'std::atomic', slug: 'cpp/atomic/atomic', mono: true, since: '11' },
      { label: '内存序', enLabel: 'Memory order', slug: 'cpp/atomic/memory_order', since: '11' },
      { label: '信号量与闩', enLabel: 'Semaphores & latches', slug: 'cpp/thread/counting_semaphore', since: '20' },
      { label: '屏障', enLabel: 'Barriers', slug: 'cpp/thread/barrier', since: '20' },
    ],
  },
  {
    id: 'numeric',
    title: '数值与日期时间',
    enTitle: 'Numerics & Chrono',
    rootSlug: 'cpp/numeric',
    items: [
      { label: '数学函数', enLabel: 'Math functions', slug: 'cpp/numeric/math' },
      { label: '伪随机数', enLabel: 'Random numbers', slug: 'cpp/numeric/random', since: '11' },
      { label: '复数', enLabel: 'Complex numbers', slug: 'cpp/numeric/complex' },
      { label: '位操作 <bit>', enLabel: 'Bit manipulation <bit>', slug: 'cpp/numeric/bit_cast', since: '20' },
      { label: 'std::linalg / 数值算法', enLabel: 'Numerics & linalg', slug: 'cpp/numeric' },
      { label: 'std::chrono 时钟与时长', enLabel: 'std::chrono clocks', slug: 'cpp/chrono', since: '11' },
      { label: '日历与时区', enLabel: 'Calendar & time zones', slug: 'cpp/chrono/year_month_day', since: '20' },
      { label: '数值极限', enLabel: 'Numeric limits', slug: 'cpp/types/numeric_limits' },
    ],
  },
  {
    id: 'standard',
    title: '标准规范与工具',
    enTitle: 'Standard & Tooling',
    rootSlug: 'cpp/standard_library',
    items: [
      { label: '标准库标头', enLabel: 'Standard headers', slug: 'cpp/header' },
      { label: '编译器支持', enLabel: 'Compiler support', slug: 'cpp/compiler_support' },
      { label: '功能特性测试宏', enLabel: 'Feature test macros', slug: 'cpp/feature_test', since: '20' },
      { label: '异常处理', enLabel: 'Error handling', slug: 'cpp/error/exception' },
      { label: 'std::source_location', slug: 'cpp/utility/source_location', mono: true, since: '20' },
      { label: 'std::stacktrace', slug: 'cpp/utility/basic_stacktrace', mono: true, since: '23' },
      { label: '自立实现', enLabel: 'Freestanding', slug: 'cpp/freestanding' },
      { label: '中英术语表', enLabel: 'Bilingual glossary', slug: 'bilingual_glossary' },
    ],
  },
];

const C_CATEGORIES: RefCategory[] = [
  {
    id: 'c-language',
    title: 'C 语言核心',
    enTitle: 'C Core Language',
    rootSlug: 'c/language',
    items: [
      { label: '基本概念', enLabel: 'Basic concepts', slug: 'c/language/basic_concepts' },
      { label: '关键词', enLabel: 'Keywords', slug: 'c/keyword' },
      { label: '类型', enLabel: 'Type system', slug: 'c/language/type' },
      { label: '声明与指针', enLabel: 'Pointers & declarations', slug: 'c/language/pointer' },
      { label: '表达式', enLabel: 'Expressions', slug: 'c/language/expressions' },
      { label: '语句', enLabel: 'Statements', slug: 'c/language/statements' },
      { label: '预处理器', enLabel: 'Preprocessor', slug: 'c/preprocessor' },
    ],
  },
  {
    id: 'c-string',
    title: '字符串与字节',
    enTitle: 'Strings & Bytes',
    rootSlug: 'c/string',
    items: [
      { label: '空终止字节串', enLabel: 'Byte strings', slug: 'c/string/byte' },
      { label: 'memcpy / memmove', slug: 'c/string/byte/memcpy', mono: true },
      { label: 'strlen / strcmp', slug: 'c/string/byte/strlen', mono: true },
      { label: '多字节字符', enLabel: 'Multibyte strings', slug: 'c/string/multibyte' },
      { label: '宽字符', enLabel: 'Wide strings', slug: 'c/string/wide' },
    ],
  },
  {
    id: 'c-io',
    title: '输入输出',
    enTitle: 'Input / Output',
    rootSlug: 'c/io',
    items: [
      { label: '文件 I/O', enLabel: 'File I/O', slug: 'c/io' },
      { label: 'printf / snprintf', slug: 'c/io/fprintf', mono: true },
      { label: 'scanf', slug: 'c/io/fscanf', mono: true },
      { label: 'fopen / fread', slug: 'c/io/fopen', mono: true },
    ],
  },
  {
    id: 'c-memory',
    title: '内存与程序工具',
    enTitle: 'Memory & Program',
    rootSlug: 'c/memory',
    items: [
      { label: 'malloc / calloc / free', slug: 'c/memory/malloc', mono: true },
      { label: 'aligned_alloc', slug: 'c/memory/aligned_alloc', mono: true, since: 'C11' },
      { label: '程序终止', enLabel: 'Program support', slug: 'c/program' },
      { label: '变长参数', enLabel: 'Variadic functions', slug: 'c/variadic' },
      { label: '错误处理', enLabel: 'Error handling', slug: 'c/error' },
    ],
  },
  {
    id: 'c-numeric',
    title: '数值、时间与并发',
    enTitle: 'Numerics, Time & Threads',
    rootSlug: 'c/numeric',
    items: [
      { label: '数学函数', enLabel: 'Math functions', slug: 'c/numeric/math' },
      { label: '浮点环境', enLabel: 'Floating-point env', slug: 'c/numeric/fenv' },
      { label: '日期与时间', enLabel: 'Date & time', slug: 'c/chrono' },
      { label: '原子操作', enLabel: 'Atomics', slug: 'c/atomic', since: 'C11' },
      { label: '线程库', enLabel: 'Concurrency', slug: 'c/thread', since: 'C11' },
    ],
  },
  {
    id: 'c-headers',
    title: '标头与编译器支持',
    enTitle: 'Headers & Support',
    rootSlug: 'c/header',
    items: [
      { label: 'C 标准头文件', enLabel: 'C standard headers', slug: 'c/header' },
      { label: '定宽整数 <stdint.h>', enLabel: 'Fixed-width ints <stdint.h>', slug: 'c/types/integer' },
      { label: '编译器支持', enLabel: 'Compiler support', slug: 'c/compiler_support' },
      { label: '符号索引', enLabel: 'Symbol index', slug: 'c/symbol_index' },
    ],
  },
];

function filterCategories(categories: RefCategory[], rawQuery: string): RefCategory[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return categories;

  const out: RefCategory[] = [];
  for (const cat of categories) {
    const titleMatch =
      cat.title.toLowerCase().includes(q) ||
      cat.enTitle.toLowerCase().includes(q) ||
      cat.rootSlug.toLowerCase().includes(q);
    if (titleMatch) {
      out.push(cat);
      continue;
    }
    const matchedItems = cat.items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.enLabel && item.enLabel.toLowerCase().includes(q)) ||
        item.slug.toLowerCase().includes(q) ||
        (item.since && item.since.toLowerCase().includes(q)),
    );
    if (matchedItems.length > 0) {
      out.push({ ...cat, items: matchedItems });
    }
  }
  return out;
}

interface QuickReferenceDirectoryProps {
  headersCount?: number;
  onOpenSearch?: () => void;
}

export function QuickReferenceDirectory({
  headersCount = 154,
  onOpenSearch,
}: QuickReferenceDirectoryProps) {
  const { locale } = useApp();
  const copy = UI_COPY[locale].directory;
  const [track, setTrack] = useState<Track>('cpp');
  const [filter, setFilter] = useState('');

  const categories = track === 'cpp' ? CPP_CATEGORIES : C_CATEGORIES;
  const visibleCategories = useMemo(
    () => filterCategories(categories, filter),
    [categories, filter],
  );

  const otherTrackMatches = useMemo(() => {
    if (!filter.trim() || visibleCategories.length > 0) return 0;
    const other = track === 'cpp' ? C_CATEGORIES : CPP_CATEGORIES;
    return filterCategories(other, filter).length;
  }, [filter, track, visibleCategories.length]);

  return (
    <section aria-label={copy.sectionAria}>
      {/* Compact control bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/75 px-4 py-3 sm:gap-3 sm:px-6 lg:px-10">
        {/* Track toggle */}
        <div
          role="tablist"
          aria-label={copy.trackAria}
          className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/45 p-0.5"
        >
          {(
            [
              { id: 'cpp', label: copy.cppTrack },
              { id: 'c', label: copy.cTrack },
            ] as const
          ).map((tab) => {
            const active = track === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTrack(tab.id)}
                className={cn(
                  'cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Inline directory filter + headers jump */}
        <div className="flex w-full items-center gap-3 sm:w-auto sm:gap-4">
          <div className="relative flex min-w-0 flex-1 items-center sm:flex-none">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground/70"
            />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && filter) {
                  e.stopPropagation();
                  setFilter('');
                }
              }}
              placeholder={copy.filterPlaceholder}
              aria-label={copy.filterAria}
              className="h-8 w-full rounded-lg border border-border/85 bg-background pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-foreground/35 focus:outline-none sm:w-56"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label={copy.clearFilter}
                className="absolute right-2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <Link
            to={localePath('/headers', locale)}
            className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{copy.allHeaders(headersCount)}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 3-Column Swiss Hairline Architectural Grid */}
      {visibleCategories.length > 0 ? (
        <div className="overflow-hidden">
          <div className="-mr-px -mb-px grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {visibleCategories.map((cat) => {
              const catTitle = locale === 'en' ? cat.enTitle : cat.title;
              return (
                <div
                  key={cat.id}
                  className="border-r border-b border-border/65 bg-background px-4 py-5 sm:p-6"
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-border/50 pb-3">
                    <Link
                      to={slugToRoute(cat.rootSlug, locale)}
                      className="group/cat inline-flex items-baseline gap-1.5 text-[14.5px] font-semibold tracking-tight text-foreground transition-colors hover:text-primary"
                    >
                      <span>{catTitle}</span>
                    </Link>
                    <Link
                      to={slugToRoute(cat.rootSlug, locale)}
                      className="font-mono text-[11px] text-muted-foreground/65 transition-colors hover:text-foreground"
                      tabIndex={-1}
                    >
                      {cat.rootSlug}
                    </Link>
                  </div>

                  <ul className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    {cat.items.map((item) => {
                      const displayLabel =
                        locale === 'en' ? (item.enLabel ?? item.label) : item.label;
                      const to =
                        item.slug === 'bilingual_glossary'
                          ? localePath('/glossary', locale)
                          : slugToRoute(item.slug, locale);
                      return (
                        <li key={item.slug} className="min-w-0">
                          <Link
                            to={to}
                            title={displayLabel}
                            className="group/item -mx-1.5 flex items-center justify-between gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-secondary/75"
                          >
                            <span
                              className={cn(
                                'truncate transition-colors group-hover/item:text-foreground',
                                item.mono
                                  ? 'font-mono text-[12px] text-foreground/85'
                                  : 'text-[12.5px] text-foreground/80',
                              )}
                            >
                              {displayLabel}
                            </span>
                            {item.since && (
                              <span
                                className={cn(
                                  'shrink-0 font-mono text-[10px] leading-none tabular-nums',
                                  item.since === '26'
                                    ? 'rounded bg-primary/[0.08] px-1 py-0.5 text-primary'
                                    : item.since === '23'
                                      ? 'rounded bg-secondary px-1 py-0.5 text-foreground/75'
                                      : 'text-muted-foreground/65',
                                )}
                              >
                                {item.since}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-8 text-xs text-muted-foreground sm:px-10">
          <span>{copy.noMatch(track, filter.trim())}</span>
          <div className="flex items-center gap-3">
            {otherTrackMatches > 0 && (
              <button
                type="button"
                onClick={() => setTrack(track === 'cpp' ? 'c' : 'cpp')}
                className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                {copy.switchTrack(track === 'cpp' ? 'c' : 'cpp', otherTrackMatches)}
              </button>
            )}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                {copy.searchAll}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
