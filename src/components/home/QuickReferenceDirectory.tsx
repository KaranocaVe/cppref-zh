import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

type Track = 'cpp' | 'c';

interface RefItem {
  label: string;
  slug: string;
  since?: string;
  mono?: boolean;
}

interface RefCategory {
  id: string;
  title: string;
  rootSlug: string;
  items: RefItem[];
}

const CPP_CATEGORIES: RefCategory[] = [
  {
    id: 'language',
    title: '核心语言',
    rootSlug: 'cpp/language',
    items: [
      { label: '基本概念', slug: 'cpp/language/basic_concepts' },
      { label: '关键词', slug: 'cpp/keyword' },
      { label: '类型系统', slug: 'cpp/language/type' },
      { label: '声明与初始化', slug: 'cpp/language/initialization' },
      { label: '表达式与值类别', slug: 'cpp/language/value_category' },
      { label: '函数与 Lambda', slug: 'cpp/language/lambda' },
      { label: '类与继承', slug: 'cpp/language/classes' },
      { label: '模板', slug: 'cpp/language/templates' },
      { label: '协程', slug: 'cpp/language/coroutines', since: '20' },
      { label: '模块', slug: 'cpp/language/modules', since: '20' },
      { label: '契约', slug: 'cpp/language/contracts', since: '26' },
      { label: '预处理器', slug: 'cpp/preprocessor' },
    ],
  },
  {
    id: 'container',
    title: '容器与视图',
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
    rootSlug: 'cpp/algorithm',
    items: [
      { label: '算法库总览', slug: 'cpp/algorithm' },
      { label: 'std::sort', slug: 'cpp/algorithm/sort', mono: true },
      { label: 'std::find / search', slug: 'cpp/algorithm/find', mono: true },
      { label: 'std::transform', slug: 'cpp/algorithm/transform', mono: true },
      { label: '范围库', slug: 'cpp/ranges', since: '20' },
      { label: '视图适配器', slug: 'cpp/ranges/filter_view', since: '20' },
      { label: 'std::ranges::to', slug: 'cpp/ranges/to', mono: true, since: '23' },
      { label: '迭代器库', slug: 'cpp/iterator' },
      { label: '执行策略', slug: 'cpp/algorithm/execution_policy_tag_t', since: '17' },
      { label: 'std::execution', slug: 'cpp/execution', mono: true, since: '26' },
    ],
  },
  {
    id: 'memory',
    title: '内存与智能指针',
    rootSlug: 'cpp/memory',
    items: [
      { label: 'std::unique_ptr', slug: 'cpp/memory/unique_ptr', mono: true, since: '11' },
      { label: 'std::shared_ptr', slug: 'cpp/memory/shared_ptr', mono: true, since: '11' },
      { label: 'std::weak_ptr', slug: 'cpp/memory/weak_ptr', mono: true, since: '11' },
      { label: 'std::allocator', slug: 'cpp/memory/allocator', mono: true },
      { label: '多态分配器', slug: 'cpp/memory/polymorphic_allocator', since: '17' },
      { label: 'std::construct_at', slug: 'cpp/memory/construct_at', mono: true, since: '20' },
      { label: '底层内存操作', slug: 'cpp/memory/new/operator_new' },
      { label: '内存模型', slug: 'cpp/language/memory_model', since: '11' },
    ],
  },
  {
    id: 'utility',
    title: '通用工具与概念',
    rootSlug: 'cpp/utility',
    items: [
      { label: 'std::optional', slug: 'cpp/utility/optional', mono: true, since: '17' },
      { label: 'std::variant', slug: 'cpp/utility/variant', mono: true, since: '17' },
      { label: 'std::expected', slug: 'cpp/utility/expected', mono: true, since: '23' },
      { label: 'std::tuple', slug: 'cpp/utility/tuple', mono: true, since: '11' },
      { label: 'std::any', slug: 'cpp/utility/any', mono: true, since: '17' },
      { label: 'std::function', slug: 'cpp/utility/functional/function', mono: true, since: '11' },
      { label: 'std::move / forward', slug: 'cpp/utility/move', mono: true, since: '11' },
      { label: '类型萃取', slug: 'cpp/meta', since: '11' },
      { label: '概念库', slug: 'cpp/concepts', since: '20' },
      { label: '具名要求', slug: 'cpp/named_req' },
    ],
  },
  {
    id: 'string-io',
    title: '字符串、格式化与 I/O',
    rootSlug: 'cpp/io',
    items: [
      { label: 'std::string', slug: 'cpp/string/basic_string', mono: true },
      { label: 'std::string_view', slug: 'cpp/string/basic_string_view', mono: true, since: '17' },
      { label: 'std::format', slug: 'cpp/utility/format', mono: true, since: '20' },
      { label: 'std::print', slug: 'cpp/io/print', mono: true, since: '23' },
      { label: 'std::iostream', slug: 'cpp/io', mono: true },
      { label: '文件流', slug: 'cpp/io/basic_fstream' },
      { label: '文件系统', slug: 'cpp/filesystem', since: '17' },
      { label: '正则表达式', slug: 'cpp/regex', since: '11' },
      { label: 'std::from_chars', slug: 'cpp/utility/from_chars', mono: true, since: '17' },
    ],
  },
  {
    id: 'concurrency',
    title: '并发与原子',
    rootSlug: 'cpp/thread',
    items: [
      { label: 'std::thread', slug: 'cpp/thread/thread', mono: true, since: '11' },
      { label: 'std::jthread', slug: 'cpp/thread/jthread', mono: true, since: '20' },
      { label: 'std::mutex / unique_lock', slug: 'cpp/thread/mutex', mono: true, since: '11' },
      { label: 'std::condition_variable', slug: 'cpp/thread/condition_variable', mono: true, since: '11' },
      { label: 'std::future / async', slug: 'cpp/thread/async', mono: true, since: '11' },
      { label: 'std::atomic', slug: 'cpp/atomic/atomic', mono: true, since: '11' },
      { label: '内存序', slug: 'cpp/atomic/memory_order', since: '11' },
      { label: '信号量与闩', slug: 'cpp/thread/counting_semaphore', since: '20' },
      { label: '屏障', slug: 'cpp/thread/barrier', since: '20' },
    ],
  },
  {
    id: 'numeric',
    title: '数值与日期时间',
    rootSlug: 'cpp/numeric',
    items: [
      { label: '数学函数', slug: 'cpp/numeric/math' },
      { label: '伪随机数', slug: 'cpp/numeric/random', since: '11' },
      { label: '复数', slug: 'cpp/numeric/complex' },
      { label: '位操作 <bit>', slug: 'cpp/numeric/bit_cast', since: '20' },
      { label: 'std::linalg / 数值算法', slug: 'cpp/numeric' },
      { label: 'std::chrono 时钟与时长', slug: 'cpp/chrono', since: '11' },
      { label: '日历与时区', slug: 'cpp/chrono/year_month_day', since: '20' },
      { label: '数值极限', slug: 'cpp/types/numeric_limits' },
    ],
  },
  {
    id: 'standard',
    title: '标准规范与工具',
    rootSlug: 'cpp/standard_library',
    items: [
      { label: '标准库标头', slug: 'cpp/header' },
      { label: '编译器支持', slug: 'cpp/compiler_support' },
      { label: '功能特性测试宏', slug: 'cpp/feature_test', since: '20' },
      { label: '异常处理', slug: 'cpp/error/exception' },
      { label: 'std::source_location', slug: 'cpp/utility/source_location', mono: true, since: '20' },
      { label: 'std::stacktrace', slug: 'cpp/utility/basic_stacktrace', mono: true, since: '23' },
      { label: '自立实现', slug: 'cpp/freestanding' },
      { label: '中英术语表', slug: 'bilingual_glossary' },
    ],
  },
];

const C_CATEGORIES: RefCategory[] = [
  {
    id: 'c-language',
    title: 'C 语言核心',
    rootSlug: 'c/language',
    items: [
      { label: '基本概念', slug: 'c/language/basic_concepts' },
      { label: '关键词', slug: 'c/keyword' },
      { label: '类型', slug: 'c/language/type' },
      { label: '声明与指针', slug: 'c/language/pointer' },
      { label: '表达式', slug: 'c/language/expressions' },
      { label: '语句', slug: 'c/language/statements' },
      { label: '预处理器', slug: 'c/preprocessor' },
    ],
  },
  {
    id: 'c-string',
    title: '字符串与字节',
    rootSlug: 'c/string',
    items: [
      { label: '空终止字节串', slug: 'c/string/byte' },
      { label: 'memcpy / memmove', slug: 'c/string/byte/memcpy', mono: true },
      { label: 'strlen / strcmp', slug: 'c/string/byte/strlen', mono: true },
      { label: '多字节字符', slug: 'c/string/multibyte' },
      { label: '宽字符', slug: 'c/string/wide' },
    ],
  },
  {
    id: 'c-io',
    title: '输入输出',
    rootSlug: 'c/io',
    items: [
      { label: '文件 I/O', slug: 'c/io' },
      { label: 'printf / snprintf', slug: 'c/io/fprintf', mono: true },
      { label: 'scanf', slug: 'c/io/fscanf', mono: true },
      { label: 'fopen / fread', slug: 'c/io/fopen', mono: true },
    ],
  },
  {
    id: 'c-memory',
    title: '内存与程序工具',
    rootSlug: 'c/memory',
    items: [
      { label: 'malloc / calloc / free', slug: 'c/memory/malloc', mono: true },
      { label: 'aligned_alloc', slug: 'c/memory/aligned_alloc', mono: true, since: 'C11' },
      { label: '程序终止', slug: 'c/program' },
      { label: '变长参数', slug: 'c/variadic' },
      { label: '错误处理', slug: 'c/error' },
    ],
  },
  {
    id: 'c-numeric',
    title: '数值、时间与并发',
    rootSlug: 'c/numeric',
    items: [
      { label: '数学函数', slug: 'c/numeric/math' },
      { label: '浮点环境', slug: 'c/numeric/fenv' },
      { label: '日期与时间', slug: 'c/chrono' },
      { label: '原子操作', slug: 'c/atomic', since: 'C11' },
      { label: '线程库', slug: 'c/thread', since: 'C11' },
    ],
  },
  {
    id: 'c-headers',
    title: '标头与编译器支持',
    rootSlug: 'c/header',
    items: [
      { label: 'C 标准头文件', slug: 'c/header' },
      { label: '定宽整数 <stdint.h>', slug: 'c/types/integer' },
      { label: '编译器支持', slug: 'c/compiler_support' },
      { label: '符号索引', slug: 'c/symbol_index' },
    ],
  },
];

function filterCategories(categories: RefCategory[], rawQuery: string): RefCategory[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return categories;

  const out: RefCategory[] = [];
  for (const cat of categories) {
    const titleMatch =
      cat.title.toLowerCase().includes(q) || cat.rootSlug.toLowerCase().includes(q);
    if (titleMatch) {
      out.push(cat);
      continue;
    }
    const matchedItems = cat.items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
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
    <section aria-label="标准参考目录">
      {/* Compact control bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/75 px-4 py-3 sm:gap-3 sm:px-6 lg:px-10">
        {/* Track toggle */}
        <div
          role="tablist"
          aria-label="语言标准切换"
          className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/45 p-0.5"
        >
          {(
            [
              { id: 'cpp', label: 'C++ 标准' },
              { id: 'c', label: 'C 标准' },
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
              placeholder="筛选目录项…"
              aria-label="筛选当前目录项"
              className="h-8 w-full rounded-lg border border-border/85 bg-background pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-foreground/35 focus:outline-none sm:w-56"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="清除筛选"
                className="absolute right-2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <Link
            to="/headers"
            className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>全部 {headersCount} 个标头</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 3-Column Swiss Hairline Architectural Grid */}
      {visibleCategories.length > 0 ? (
        <div className="overflow-hidden">
          <div className="-mr-px -mb-px grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {visibleCategories.map((cat) => (
              <div
                key={cat.id}
                className="border-r border-b border-border/65 bg-background px-4 py-5 sm:p-6"
              >
                {/* Cell title linking directly to domain index */}
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-border/50">
                  <Link
                    to={slugToRoute(cat.rootSlug)}
                    className="group/cat inline-flex items-baseline gap-1.5 text-[14.5px] font-semibold tracking-tight text-foreground transition-colors hover:text-primary"
                  >
                    <span>{cat.title}</span>
                  </Link>
                  <Link
                    to={slugToRoute(cat.rootSlug)}
                    className="font-mono text-[11px] text-muted-foreground/65 transition-colors hover:text-foreground"
                    tabIndex={-1}
                  >
                    {cat.rootSlug}
                  </Link>
                </div>

                {/* Dense 2-column sub-grid on wide desktop, 1-column on mid widths to avoid truncation */}
                <ul className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {cat.items.map((item) => (
                    <li key={item.slug} className="min-w-0">
                      <Link
                        to={slugToRoute(item.slug)}
                        title={item.label}
                        className="group/item flex items-center justify-between gap-1.5 rounded-md px-1.5 py-1 -mx-1.5 transition-colors hover:bg-secondary/75"
                      >
                        <span
                          className={cn(
                            'truncate transition-colors group-hover/item:text-foreground',
                            item.mono
                              ? 'font-mono text-[12px] text-foreground/85'
                              : 'text-[12.5px] text-foreground/80',
                          )}
                        >
                          {item.label}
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
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-8 text-xs text-muted-foreground sm:px-10">
          <span>
            当前{track === 'cpp' ? ' C++ ' : ' C '}目录中无匹配 “{filter.trim()}” 的快捷入口。
          </span>
          <div className="flex items-center gap-3">
            {otherTrackMatches > 0 && (
              <button
                type="button"
                onClick={() => setTrack(track === 'cpp' ? 'c' : 'cpp')}
                className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                切换至 {track === 'cpp' ? 'C 标准' : 'C++ 标准'}（{otherTrackMatches} 组匹配）
              </button>
            )}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                className="cursor-pointer font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                在全站词条中检索 ⌘K
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
