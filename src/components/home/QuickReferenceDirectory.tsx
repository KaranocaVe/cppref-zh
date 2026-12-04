import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  BookText,
  Boxes,
  Calculator,
  Clock,
  Code2,
  Cpu,
  FileCode2,
  HardDrive,
  Layers,
  TerminalSquare,
  Workflow,
} from 'lucide-react';
import { useApp } from '@/context/app-context';
import { slugToRoute } from '@/lib/slug';
import type { AnalyticsData } from '@/types/content';
import { cn } from '@/lib/utils';

interface DirectoryItem {
  label: string;
  slug: string;
  mono?: boolean;
  since?: string;
}

interface DirectoryCategory {
  id: string;
  domainId?: string;
  title: string;
  enSubtitle: string;
  rootSlug: string;
  accentDot: string;
  icon: React.ComponentType<{ className?: string }>;
  items: DirectoryItem[];
}

const CATEGORIES: DirectoryCategory[] = [
  {
    id: 'language',
    domainId: 'language',
    title: '语言核心',
    enSubtitle: 'Core Language',
    rootSlug: 'cpp/language',
    accentDot: 'bg-[#097df6]',
    icon: Code2,
    items: [
      { label: '模板与特化', slug: 'cpp/language/templates' },
      { label: '约束与概念', slug: 'cpp/language/constraints', since: 'C++20' },
      { label: '协程', slug: 'cpp/language/coroutines', since: 'C++20' },
      { label: '模块 (Modules)', slug: 'cpp/language/modules', since: 'C++20' },
      { label: 'Lambda 表达式', slug: 'cpp/language/lambda', since: 'C++11' },
      { label: 'constexpr', slug: 'cpp/language/constexpr', mono: true },
      { label: '值类别', slug: 'cpp/language/value_category' },
      { label: '结构化绑定', slug: 'cpp/language/structured_binding', since: 'C++17' },
    ],
  },
  {
    id: 'container',
    domainId: 'container',
    title: '容器与视图',
    enSubtitle: 'Containers & Views',
    rootSlug: 'cpp/container',
    accentDot: 'bg-[#12aa4c]',
    icon: Boxes,
    items: [
      { label: 'std::vector', slug: 'cpp/container/vector', mono: true },
      { label: 'std::map', slug: 'cpp/container/map', mono: true },
      { label: 'std::unordered_map', slug: 'cpp/container/unordered_map', mono: true },
      { label: 'std::span', slug: 'cpp/container/span', mono: true, since: 'C++20' },
      { label: 'std::mdspan', slug: 'cpp/container/mdspan', mono: true, since: 'C++23' },
      { label: 'std::flat_map', slug: 'cpp/container/flat_map', mono: true, since: 'C++23' },
      { label: 'std::array', slug: 'cpp/container/array', mono: true },
      { label: 'std::deque', slug: 'cpp/container/deque', mono: true },
    ],
  },
  {
    id: 'algorithm',
    domainId: 'algorithm',
    title: '算法与范围',
    enSubtitle: 'Algorithms & Ranges',
    rootSlug: 'cpp/algorithm',
    accentDot: 'bg-[#fa7319]',
    icon: Workflow,
    items: [
      { label: '范围库 (Ranges)', slug: 'cpp/ranges', since: 'C++20' },
      { label: 'std::sort', slug: 'cpp/algorithm/sort', mono: true },
      { label: '受约束范围算法', slug: 'cpp/algorithm/ranges', since: 'C++20' },
      { label: 'views::filter', slug: 'cpp/ranges/filter_view', mono: true, since: 'C++20' },
      { label: 'views::transform', slug: 'cpp/ranges/transform_view', mono: true, since: 'C++20' },
      { label: '迭代器库', slug: 'cpp/iterator' },
      { label: '具名要求', slug: 'cpp/named_req' },
    ],
  },
  {
    id: 'memory',
    domainId: 'memory',
    title: '内存与智能指针',
    enSubtitle: 'Memory & Ownership',
    rootSlug: 'cpp/memory',
    accentDot: 'bg-[#0ea5e9]',
    icon: HardDrive,
    items: [
      { label: 'std::unique_ptr', slug: 'cpp/memory/unique_ptr', mono: true },
      { label: 'std::shared_ptr', slug: 'cpp/memory/shared_ptr', mono: true },
      { label: 'std::allocator', slug: 'cpp/memory/allocator', mono: true },
      { label: 'pmr 多态分配器', slug: 'cpp/memory/polymorphic_allocator', since: 'C++17' },
      { label: 'RAII 资源管理', slug: 'cpp/language/raii' },
      { label: '移动构造函数', slug: 'cpp/language/move_constructor', since: 'C++11' },
    ],
  },
  {
    id: 'thread',
    domainId: 'thread',
    title: '并发与原子',
    enSubtitle: 'Concurrency & Async',
    rootSlug: 'cpp/thread',
    accentDot: 'bg-[#6366f1]',
    icon: Cpu,
    items: [
      { label: 'std::jthread', slug: 'cpp/thread/jthread', mono: true, since: 'C++20' },
      { label: 'std::mutex', slug: 'cpp/thread/mutex', mono: true },
      { label: '原子操作库', slug: 'cpp/atomic' },
      { label: 'std::atomic', slug: 'cpp/atomic/atomic', mono: true },
      { label: '执行控制库', slug: 'cpp/execution', since: 'C++26' },
      { label: '协程库支持', slug: 'cpp/coroutine', since: 'C++20' },
    ],
  },
  {
    id: 'numeric',
    domainId: 'numeric',
    title: '数值与时间',
    enSubtitle: 'Numerics & Chrono',
    rootSlug: 'cpp/numeric',
    accentDot: 'bg-[#f97316]',
    icon: Calculator,
    items: [
      { label: '日期与时间 (Chrono)', slug: 'cpp/chrono' },
      { label: 'std::chrono::duration', slug: 'cpp/chrono/duration', mono: true },
      { label: '常用数学函数', slug: 'cpp/numeric/math' },
      { label: '伪随机数生成', slug: 'cpp/numeric/random' },
      { label: '位操纵 (<bit>)', slug: 'cpp/utility/bit', since: 'C++20' },
      { label: '通用工具库', slug: 'cpp/utility' },
      { label: 'std::variant', slug: 'cpp/utility/variant', mono: true, since: 'C++17' },
    ],
  },
  {
    id: 'string-io',
    domainId: 'io',
    title: '字符串与格式化 I/O',
    enSubtitle: 'Strings, Format & I/O',
    rootSlug: 'cpp/io',
    accentDot: 'bg-[#ec4899]',
    icon: TerminalSquare,
    items: [
      { label: 'std::basic_string', slug: 'cpp/string/basic_string', mono: true },
      { label: 'std::string_view', slug: 'cpp/string/basic_string_view', mono: true, since: 'C++17' },
      { label: 'std::print', slug: 'cpp/io/print', mono: true, since: 'C++23' },
      { label: '格式化库 (<format>)', slug: 'cpp/utility/format', since: 'C++20' },
      { label: 'std::expected', slug: 'cpp/utility/expected', mono: true, since: 'C++23' },
      { label: '文件系统库', slug: 'cpp/filesystem', since: 'C++17' },
      { label: '正则表达式', slug: 'cpp/regex' },
    ],
  },
  {
    id: 'c-stdlib',
    title: 'C 语言标准库',
    enSubtitle: 'ISO C99 / C11 / C23',
    rootSlug: 'c',
    accentDot: 'bg-[#14b8a6]',
    icon: FileCode2,
    items: [
      { label: 'C 核心语言', slug: 'c/language' },
      { label: 'C 标准库标头', slug: 'c/header' },
      { label: '文件输入/输出', slug: 'c/io' },
      { label: '空终止字节串', slug: 'c/string/byte' },
      { label: '动态内存管理', slug: 'c/memory' },
      { label: 'C 并发线程', slug: 'c/thread', since: 'C11' },
      { label: 'C 原子操作', slug: 'c/atomic', since: 'C11' },
      { label: 'C 编译器支持', slug: 'c/compiler_support' },
    ],
  },
];

interface QuickReferenceDirectoryProps {
  analytics: AnalyticsData | null;
}

export function QuickReferenceDirectory({ analytics }: QuickReferenceDirectoryProps) {
  const { bookmarks, recents } = useApp();

  const domainPagesMap = new Map(
    (analytics?.domains ?? []).map((d) => [d.id, d.pages]),
  );

  const hasPersonalHistory = bookmarks.length > 0 || recents.length > 0;

  return (
    <div className="space-y-6">
      {/* Personal quick bar: bookmarks & recently visited */}
      {hasPersonalHistory && (
        <div className="rounded-2xl border border-primary/25 bg-accent/35 p-4 backdrop-blur-xs sm:p-5">
          <div className="grid gap-4 md:grid-cols-2">
            {bookmarks.length > 0 && (
              <div>
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Bookmark className="h-3.5 w-3.5 text-primary" />
                  <span>我的收藏</span>
                  <span className="rounded-full bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] text-primary">
                    {bookmarks.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {bookmarks.slice(0, 8).map((item) => (
                    <Link
                      key={item.slug}
                      to={slugToRoute(item.slug)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/45 hover:text-primary"
                    >
                      <span className="max-w-[180px] truncate">{item.title}</span>
                      {item.header && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {item.header}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {recents.length > 0 && (
              <div>
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>最近查阅</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recents.slice(0, 8).map((item) => (
                    <Link
                      key={item.slug}
                      to={slugToRoute(item.slug)}
                      className="inline-flex max-w-[200px] items-center truncate rounded-lg border border-border/80 bg-background/90 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      <span className="truncate">{item.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8-domain classic cppreference quick-access portal */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const pagesCount =
            cat.id === 'c-stdlib'
              ? analytics?.totals.cPages
              : cat.domainId
                ? domainPagesMap.get(cat.domainId)
                : undefined;

          return (
            <div
              key={cat.id}
              className="group flex flex-col rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/35 sm:p-5"
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-border/70">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={cn('h-1.5 w-1.5 rounded-full', cat.accentDot)} />
                      <h3 className="text-sm font-semibold tracking-tight text-foreground">
                        {cat.title}
                      </h3>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {cat.enSubtitle}
                      {pagesCount ? ` · ${pagesCount} 页` : ''}
                    </p>
                  </div>
                </div>
                <Link
                  to={slugToRoute(cat.rootSlug)}
                  aria-label={`进入${cat.title}总览`}
                  className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
                >
                  <span>全部</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {/* Compact 1-click links */}
              <ul className="mt-3 flex flex-1 flex-col gap-1">
                {cat.items.map((item) => (
                  <li key={item.slug}>
                    <Link
                      to={slugToRoute(item.slug)}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground"
                    >
                      <span
                        className={cn(
                          'truncate',
                          item.mono && 'font-mono text-[11.5px] text-foreground/90',
                        )}
                      >
                        {item.label}
                      </span>
                      {item.since && (
                        <span className="shrink-0 rounded border border-border/80 bg-muted/70 px-1.5 py-px font-mono text-[9.5px] font-medium text-muted-foreground">
                          {item.since}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Specialized interactive workbench portals */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/headers"
          className="group flex items-center justify-between rounded-xl border border-border bg-card/80 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-card"
        >
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-primary" />
            <div>
              <div className="text-xs font-semibold text-foreground">标头与容器矩阵</div>
              <div className="text-[11px] text-muted-foreground">154 个标头 · 复杂度速查</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/analytics"
          className="group flex items-center justify-between rounded-xl border border-border bg-card/80 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-card"
        >
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-4 w-4 text-primary" />
            <div>
              <div className="text-xs font-semibold text-foreground">标准演进洞察</div>
              <div className="text-[11px] text-muted-foreground">GCC · Clang · MSVC 矩阵</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/glossary"
          className="group flex items-center justify-between rounded-xl border border-border bg-card/80 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-card"
        >
          <div className="flex items-center gap-2.5">
            <BookText className="h-4 w-4 text-primary" />
            <div>
              <div className="text-xs font-semibold text-foreground">双语规范术语</div>
              <div className="text-[11px] text-muted-foreground">419 条中英文权威对照</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to={slugToRoute('cpp/compiler_support')}
          className="group flex items-center justify-between rounded-xl border border-border bg-card/80 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-card"
        >
          <div className="flex items-center gap-2.5">
            <Code2 className="h-4 w-4 text-primary" />
            <div>
              <div className="text-xs font-semibold text-foreground">编译器支持总表</div>
              <div className="text-[11px] text-muted-foreground">C++11–C++26 提案明细</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>
      </div>
    </div>
  );
}
