import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Cpu,
  FileCode2,
  FolderTree,
  Layers,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { useApp } from '@/context/app-context';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { HeaderEntry } from '@/types/content';
import {
  CollapseButton,
  File,
  Folder,
  Tree,
  type TreeViewElement,
} from '@/components/ui/file-tree';
import { MagicCard } from '@/components/ui/magic-card';
import { BlurFade } from '@/components/ui/blur-fade';
import { NumberTicker } from '@/components/ui/number-ticker';
import { DotPattern } from '@/components/ui/dot-pattern';
import { Highlighter } from '@/components/ui/highlighter';

type TrackFilter = 'all' | 'cpp' | 'c';
type StdFilter = 'ALL' | 'C++98' | 'C++11' | 'C++14' | 'C++17' | 'C++20' | 'C++23' | 'C++26';

type ComplexityTone = 'o1' | 'o1-amort' | 'ologn' | 'on' | 'na';

interface ComplexityCell {
  label: string;
  tone: ComplexityTone;
  note?: string;
}

type ContainerFamily = 'sequence' | 'associative' | 'unordered' | 'view-flat';

interface ContainerSpec {
  name: string;
  header: string;
  slug: string;
  since?: string;
  family: ContainerFamily;
  familyLabel: string;
  randomAccess: ComplexityCell;
  frontOps: ComplexityCell;
  backOps: ComplexityCell;
  middleOps: ComplexityCell;
  lookup: ComplexityCell;
  memoryLayout: string;
  cacheLocality: '极高' | '高' | '中' | '低';
  invalidationRisk: string;
  useCase: string;
}

const STL_CONTAINERS: ContainerSpec[] = [
  {
    name: 'std::vector',
    header: '<vector>',
    slug: 'cpp/container/vector',
    family: 'sequence',
    familyLabel: '序列容器',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'O(n)', tone: 'on' },
    backOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '扩容时 O(n)' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(n)', tone: 'on', note: '排序后二分 O(log n)' },
    memoryLayout: '单块连续堆内存',
    cacheLocality: '极高',
    invalidationRisk: '扩容时全部失效；中间增删使后续元素失效',
    useCase: '绝大多数场景的默认首选容器，缓存命中与迭代性能极佳。',
  },
  {
    name: 'std::deque',
    header: '<deque>',
    slug: 'cpp/container/deque',
    family: 'sequence',
    familyLabel: '序列容器',
    randomAccess: { label: 'O(1)', tone: 'o1', note: '两次寻址' },
    frontOps: { label: 'O(1) 均摊', tone: 'o1-amort' },
    backOps: { label: 'O(1) 均摊', tone: 'o1-amort' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '定长分段连续块 + 中控映射表',
    cacheLocality: '高',
    invalidationRisk: '首尾插入不失效引用/指针，但迭代器失效；中间增删全部失效',
    useCase: '需要两端 O(1) 进出且希望避免整块重分配的队列/滑动窗口。',
  },
  {
    name: 'std::list',
    header: '<list>',
    slug: 'cpp/container/list',
    family: 'sequence',
    familyLabel: '序列容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1)', tone: 'o1' },
    backOps: { label: 'O(1)', tone: 'o1' },
    middleOps: { label: 'O(1)', tone: 'o1', note: '已知迭代器位置' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '分散堆节点（双向链表）',
    cacheLocality: '低',
    invalidationRisk: '极低：仅被删除节点自身的迭代器/引用失效，支持 O(1) splice',
    useCase: '需要稳定节点引用、频繁已知位置插入/拼接（如 LRU 缓存）。',
  },
  {
    name: 'std::forward_list',
    header: '<forward_list>',
    slug: 'cpp/container/forward_list',
    since: 'C++11',
    family: 'sequence',
    familyLabel: '序列容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1)', tone: 'o1' },
    backOps: { label: 'N/A', tone: 'na' },
    middleOps: { label: 'O(1)', tone: 'o1', note: 'insert_after' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '分散堆节点（单向链表，无 size 开销）',
    cacheLocality: '低',
    invalidationRisk: '极低：仅被删除节点自身失效',
    useCase: '极度敏感每节点内存开销的单向链式结构与哈希桶底层。',
  },
  {
    name: 'std::array',
    header: '<array>',
    slug: 'cpp/container/array',
    since: 'C++11',
    family: 'sequence',
    familyLabel: '序列容器',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'N/A', tone: 'na', note: '固定长度' },
    backOps: { label: 'N/A', tone: 'na', note: '固定长度' },
    middleOps: { label: 'N/A', tone: 'na', note: '固定长度' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '栈 / 聚合内联连续内存，零堆分配',
    cacheLocality: '极高',
    invalidationRisk: '无动态扩容，生命周期内迭代器恒有效',
    useCase: '编译期长度已知的定长数组，替代 C 风格裸数组且兼容 STL 算法。',
  },
  {
    name: 'std::span',
    header: '<span>',
    slug: 'cpp/container/span',
    since: 'C++20',
    family: 'view-flat',
    familyLabel: '视图与扁平容器',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'N/A', tone: 'na', note: '非拥有视图' },
    backOps: { label: 'N/A', tone: 'na', note: '非拥有视图' },
    middleOps: { label: 'N/A', tone: 'na', note: '只做切片 subspan' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '非拥有视图（指针 + 长度，不分配）',
    cacheLocality: '极高',
    invalidationRisk: '完全取决于底层连续存储的生命周期与重分配',
    useCase: '函数传参替代 (T*, size_t)，零拷贝统一 vector / array / C 数组。',
  },
  {
    name: 'std::set',
    header: '<set>',
    slug: 'cpp/container/set',
    family: 'associative',
    familyLabel: '关联容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(log n)', tone: 'ologn' },
    backOps: { label: 'O(log n)', tone: 'ologn' },
    middleOps: { label: 'O(log n)', tone: 'ologn' },
    lookup: { label: 'O(log n)', tone: 'ologn' },
    memoryLayout: '节点式平衡红黑树（自动有序）',
    cacheLocality: '低',
    invalidationRisk: '极低：增删不使其他元素迭代器或引用失效',
    useCase: '需要动态维护有序去重集合、区间查询（lower_bound）与节点稳定性。',
  },
  {
    name: 'std::map',
    header: '<map>',
    slug: 'cpp/container/map',
    family: 'associative',
    familyLabel: '关联容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(log n)', tone: 'ologn' },
    backOps: { label: 'O(log n)', tone: 'ologn' },
    middleOps: { label: 'O(log n)', tone: 'ologn' },
    lookup: { label: 'O(log n)', tone: 'ologn' },
    memoryLayout: '节点式红黑树（按键有序）',
    cacheLocality: '低',
    invalidationRisk: '极低：仅被删除键值对的迭代器失效，支持 extract 节点转移',
    useCase: '需要按键顺序遍历、最坏 O(log n) 确定性延迟与长期稳定引用的映射。',
  },
  {
    name: 'std::unordered_set',
    header: '<unordered_set>',
    slug: 'cpp/container/unordered_set',
    since: 'C++11',
    family: 'unordered',
    familyLabel: '无序容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    backOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    middleOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    lookup: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    memoryLayout: '哈希桶数组 + 拉链节点（独立分配）',
    cacheLocality: '中',
    invalidationRisk: 'rehash 使全部迭代器失效，但元素指针与引用保持有效',
    useCase: '无需顺序、哈希函数质量良好且大数据集高频存在性检查。',
  },
  {
    name: 'std::unordered_map',
    header: '<unordered_map>',
    slug: 'cpp/container/unordered_map',
    since: 'C++11',
    family: 'unordered',
    familyLabel: '无序容器',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    backOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    middleOps: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    lookup: { label: 'O(1) 均摊', tone: 'o1-amort', note: '最坏 O(n)' },
    memoryLayout: '哈希桶数组 + 拉链节点',
    cacheLocality: '中',
    invalidationRisk: 'rehash 使迭代器失效，元素引用仍稳定；建议预留 reserve()',
    useCase: '通用键值查找首选，配合 reserve 与透明哈希（C++20）避免临时字符串分配。',
  },
  {
    name: 'std::flat_map',
    header: '<flat_map>',
    slug: 'cpp/container/flat_map',
    since: 'C++23',
    family: 'view-flat',
    familyLabel: '视图与扁平容器',
    randomAccess: { label: 'O(1)', tone: 'o1', note: '底层有序数组' },
    frontOps: { label: 'O(n)', tone: 'on' },
    backOps: { label: 'O(n)', tone: 'on', note: '有序尾插 O(1) 均摊' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(log n)', tone: 'ologn', note: '连续内存二分' },
    memoryLayout: '分离的连续 keys + values 顺序容器',
    cacheLocality: '极高',
    invalidationRisk: '任意插入/删除均可能移动底层数组导致全部迭代器与引用失效',
    useCase: '读多写少、内存敏感或中小规模有序映射，查询与遍历远快于 std::map。',
  },
];

const STD_FILTER_OPTIONS: { value: StdFilter; label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'C++98', label: 'C++98' },
  { value: 'C++11', label: 'C++11' },
  { value: 'C++14', label: 'C++14' },
  { value: 'C++17', label: 'C++17' },
  { value: 'C++20', label: 'C++20' },
  { value: 'C++23', label: 'C++23' },
  { value: 'C++26', label: 'C++26' },
];

const CONTAINER_FAMILIES: { id: 'all' | ContainerFamily; label: string }[] = [
  { id: 'all', label: '全部容器' },
  { id: 'sequence', label: '序列容器' },
  { id: 'associative', label: '关联容器' },
  { id: 'unordered', label: '无序容器' },
  { id: 'view-flat', label: '视图与扁平容器' },
];

function stdBadgeClass(since?: string): string {
  if (!since) return 'border-border bg-muted/70 text-muted-foreground';
  if (since === 'C++26' || since === 'C23')
    return 'border-purple-500/30 bg-purple-500/12 text-purple-700 dark:text-purple-300';
  if (since === 'C++23')
    return 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  if (since === 'C++20')
    return 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300';
  if (since === 'C++17')
    return 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300';
  if (since === 'C++11' || since === 'C++14' || since === 'C11')
    return 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300';
  return 'border-border bg-secondary text-muted-foreground';
}

function ComplexityBadge({ cell }: { cell: ComplexityCell }) {
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={cn(
          'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap',
          cell.tone === 'o1' &&
            'border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
          cell.tone === 'o1-amort' &&
            'border-teal-500/25 bg-teal-500/12 text-teal-700 dark:text-teal-300',
          cell.tone === 'ologn' &&
            'border-blue-500/25 bg-blue-500/12 text-blue-700 dark:text-blue-300',
          cell.tone === 'on' &&
            'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
          cell.tone === 'na' && 'border-border bg-muted/60 text-muted-foreground',
        )}
      >
        {cell.label}
      </span>
      {cell.note && (
        <span className="text-[10px] leading-tight text-muted-foreground">{cell.note}</span>
      )}
    </div>
  );
}

function HeadersSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <div className="h-44 animate-pulse rounded-3xl border border-border bg-card/70" />
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="h-[520px] animate-pulse rounded-2xl border border-border bg-card/70" />
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-border bg-card/70"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function HeadersPage() {
  const { isDark, headers, ensureHeaders } = useApp();
  const navigate = useNavigate();
  const containerSectionRef = useRef<HTMLElement>(null);

  const [query, setQuery] = useState('');
  const [track, setTrack] = useState<TrackFilter>('all');
  const [stdFilter, setStdFilter] = useState<StdFilter>('ALL');
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [copiedName, setCopiedName] = useState<string | null>(null);

  // Container complexity matrix state
  const [containerFamily, setContainerFamily] = useState<'all' | ContainerFamily>('all');
  const [hoveredContainer, setHoveredContainer] = useState<string>('std::vector');

  useEffect(() => {
    void ensureHeaders();
  }, [ensureHeaders]);

  const counts = useMemo(() => {
    const list = headers ?? [];
    return {
      total: list.length,
      cpp: list.filter((h) => h.lang === 'cpp').length,
      c: list.filter((h) => h.lang === 'c').length,
    };
  }, [headers]);

  // All groups grouped for the FileTree (respects track filter so tree stays focused)
  const treeGrouped = useMemo(() => {
    const list = headers ?? [];
    const scoped = track === 'all' ? list : list.filter((h) => h.lang === track);
    const map = new Map<string, HeaderEntry[]>();
    for (const h of scoped) {
      const arr = map.get(h.group) ?? [];
      arr.push(h);
      map.set(h.group, arr);
    }
    return Array.from(map.entries());
  }, [headers, track]);

  const treeElements = useMemo<TreeViewElement[]>(
    () =>
      treeGrouped.map(([group, items]) => ({
        id: `group:${group}`,
        name: `${group} (${items.length})`,
        type: 'folder',
        children: items.map((h) => ({
          id: h.slug,
          name: h.name,
          type: 'file',
        })),
      })),
    [treeGrouped],
  );

  const initialExpanded = useMemo(
    () => ['group:容器库', 'group:范围库', 'group:算法库', 'group:并发支持库', 'group:内存管理库'],
    [],
  );

  // Filtered headers for right-hand MagicCard grid
  const filteredHeaders = useMemo(() => {
    const list = headers ?? [];
    const q = query.trim().toLowerCase();

    return list.filter((h) => {
      if (track !== 'all' && h.lang !== track) return false;
      if (activeGroup && h.group !== activeGroup) return false;

      if (stdFilter !== 'ALL') {
        if (stdFilter === 'C++98') {
          if (h.lang !== 'cpp' || h.since) return false;
        } else if (h.since !== stdFilter) {
          return false;
        }
      }

      if (q) {
        const hay = `${h.name} ${h.group} ${h.description} ${h.since ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [headers, track, activeGroup, stdFilter, query]);

  const selectedHeader = useMemo(
    () => (headers ?? []).find((h) => h.slug === selectedSlug) ?? null,
    [headers, selectedSlug],
  );

  const filteredContainers = useMemo(
    () =>
      containerFamily === 'all'
        ? STL_CONTAINERS
        : STL_CONTAINERS.filter((c) => c.family === containerFamily),
    [containerFamily],
  );

  const activeContainerSpec = useMemo(
    () =>
      STL_CONTAINERS.find((c) => c.name === hoveredContainer) ??
      filteredContainers[0] ??
      STL_CONTAINERS[0],
    [hoveredContainer, filteredContainers],
  );

  const copyInclude = async (headerName: string) => {
    const snippet = `#include ${headerName}`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedName(headerName);
      window.setTimeout(() => {
        setCopiedName((prev) => (prev === headerName ? null : prev));
      }, 1600);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  if (!headers) {
    return <HeadersSkeleton />;
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-10 px-4 py-8 sm:px-6">
      {/* Hero Header with Magic UI DotPattern */}
      <BlurFade delay={0.04} inView={false}>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <DotPattern
            width={22}
            height={22}
            cr={1.1}
            className="[mask-image:radial-gradient(620px_circle_at_85%_20%,white,transparent)] text-primary/25 dark:text-primary/20"
          />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <FolderTree className="h-3.5 w-3.5" />
                <span>标准库标头目录 · STL 复杂度权衡</span>
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                C++ / C 标准标头与
                <span className="mx-1.5">
                  <Highlighter
                    action="underline"
                    color={isDark ? '#34d399' : '#097df6'}
                    strokeWidth={2.2}
                    padding={2}
                  >
                    容器复杂度浏览器
                  </Highlighter>
                </span>
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                按标准库领域层级树浏览全部 {counts.total} 个 C++ 与 C 标准标头，一键复制{' '}
                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs text-foreground">
                  #include &lt;...&gt;
                </code>{' '}
                并直达中文文档；下方附 11 种核心 STL 容器的时间复杂度、缓存局部性与迭代器失效对照表。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-4 rounded-2xl border border-border bg-background/85 px-4 py-3 backdrop-blur-sm">
                <div>
                  <div className="text-[11px] text-muted-foreground">总标头</div>
                  <div className="font-mono text-lg font-bold text-foreground">
                    <NumberTicker value={counts.total} />
                  </div>
                </div>
                <div className="h-7 w-px bg-border" />
                <div>
                  <div className="text-[11px] text-muted-foreground">C++</div>
                  <div className="font-mono text-lg font-bold text-primary">
                    <NumberTicker value={counts.cpp} delay={0.08} />
                  </div>
                </div>
                <div className="h-7 w-px bg-border" />
                <div>
                  <div className="text-[11px] text-muted-foreground">C 语言</div>
                  <div className="font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    <NumberTicker value={counts.c} delay={0.14} />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  containerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                <Table2 className="h-4 w-4" />
                <span>跳转容器复杂度矩阵 ↓</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="relative mt-6 flex flex-col gap-3 border-t border-border pt-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索 <vector>、ranges、并发、格式化…"
                  className="h-9.5 w-full rounded-xl border border-input bg-background pr-8 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="清空搜索"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Track Switch */}
              <div className="inline-flex rounded-xl border border-border bg-background p-1">
                {(
                  [
                    { id: 'all', label: `全部 (${counts.total})` },
                    { id: 'cpp', label: `C++ 标头 (${counts.cpp})` },
                    { id: 'c', label: `C 标头 (${counts.c})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTrack(t.id);
                      setActiveGroup(null);
                      if (t.id === 'c' && stdFilter !== 'ALL') setStdFilter('ALL');
                    }}
                    className={cn(
                      'cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      track === t.id
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Standard filter pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {STD_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStdFilter(opt.value);
                    if (opt.value !== 'ALL' && track === 'c') setTrack('cpp');
                  }}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                    stdFilter === opt.value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </BlurFade>

      {/* Split View: Magic UI FileTree (Left) + Header Cards Grid (Right) */}
      <section aria-label="标准库标头目录树与卡片列表" className="grid grid-cols-1 gap-6 lg:grid-cols-[310px_minmax(0,1fr)]">
        {/* Left Sidebar: Magic UI FileTree */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="flex h-[580px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-foreground">标头层级目录树</span>
              </div>
              {activeGroup && (
                <button
                  type="button"
                  onClick={() => setActiveGroup(null)}
                  className="cursor-pointer rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground hover:bg-primary hover:text-primary-foreground"
                >
                  显示全部分组
                </button>
              )}
            </div>

            <div className="relative min-h-0 flex-1 py-2">
              <Tree
                initialExpandedItems={initialExpanded}
                initialSelectedId={selectedSlug ?? undefined}
                indicator
                className="h-full pb-10"
              >
                {treeGrouped.map(([group, items]) => (
                  <Folder
                    key={group}
                    value={`group:${group}`}
                    element={`${group} (${items.length})`}
                    className={cn(
                      'w-full px-1.5 py-1 text-xs font-medium text-foreground hover:bg-secondary/80',
                      activeGroup === group && 'bg-accent text-accent-foreground',
                    )}
                    onClick={() => {
                      setActiveGroup((prev) => (prev === group ? null : group));
                    }}
                  >
                    {items.map((h) => (
                      <File
                        key={h.slug}
                        value={h.slug}
                        isSelect={selectedSlug === h.slug}
                        fileIcon={<FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary/80" />}
                        handleSelect={() => {
                          setSelectedSlug(h.slug);
                          setActiveGroup(h.group);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={() => navigate(slugToRoute(h.slug))}
                        className="w-full justify-start gap-2 px-1.5 py-1 text-left font-mono text-xs text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                      >
                        <span className="min-w-0 flex-1 truncate">{h.name}</span>
                        {h.since && (
                          <span className="ml-auto shrink-0 rounded bg-secondary px-1 py-0.5 text-[9px] text-muted-foreground">
                            {h.since}
                          </span>
                        )}
                      </File>
                    ))}
                  </Folder>
                ))}
                <CollapseButton
                  elements={treeElements}
                  className="rounded-lg border border-border bg-card/95 px-2.5 text-[11px] font-medium text-muted-foreground shadow-xs backdrop-blur-sm hover:bg-secondary hover:text-foreground"
                >
                  展开 / 收起
                </CollapseButton>
              </Tree>
            </div>
          </div>
        </aside>

        {/* Right Panel: Selected Preview + Responsive MagicCard Grid */}
        <div className="space-y-4">
          {/* Active filter indicator bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card/80 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <span>
                显示 <strong className="font-mono text-foreground">{filteredHeaders.length}</strong>{' '}
                个标头
              </span>
              {activeGroup && (
                <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
                  分组：{activeGroup}
                  <button
                    type="button"
                    onClick={() => setActiveGroup(null)}
                    aria-label="清除分组筛选"
                    className="cursor-pointer hover:opacity-75"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {stdFilter !== 'ALL' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 font-mono text-[11px] text-foreground">
                  {stdFilter}
                  <button
                    type="button"
                    onClick={() => setStdFilter('ALL')}
                    aria-label="清除标准筛选"
                    className="cursor-pointer hover:opacity-75"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              单击目录树聚焦标头，双击直达文档
            </span>
          </div>

          {/* Spotlight Card when a header is picked from the FileTree */}
          {selectedHeader && (
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/35 bg-primary/5 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-primary">
                    {selectedHeader.name}
                  </span>
                  <span
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold',
                      stdBadgeClass(selectedHeader.since),
                    )}
                  >
                    {selectedHeader.since ?? (selectedHeader.lang === 'cpp' ? 'C++98' : 'C89')}
                  </span>
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                    {selectedHeader.group}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-foreground/90">
                  {selectedHeader.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyInclude(selectedHeader.name)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                >
                  {copiedName === selectedHeader.name ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>#include</span>
                    </>
                  )}
                </button>
                <Link
                  to={slugToRoute(selectedHeader.slug)}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <span>打开中文文档</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}

          {/* Header MagicCards Grid */}
          {filteredHeaders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
              <Code2 className="h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium text-foreground">没有符合当前条件的标头</p>
              <p className="mt-1 text-xs text-muted-foreground">
                尝试清除搜索关键词、切换 C++/C 轨道或重置标准版本过滤。
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTrack('all');
                  setStdFilter('ALL');
                  setActiveGroup(null);
                }}
                className="mt-4 cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredHeaders.map((h) => {
                const isSelected = selectedSlug === h.slug;
                const isCopied = copiedName === h.name;
                const hasDeprecation =
                  Boolean(h.deprecated) || /弃用|摒弃|已移除/.test(h.description);

                return (
                  <MagicCard
                    key={h.slug}
                    gradientSize={180}
                    gradientColor={isDark ? '#1e293b80' : '#eff6ff99'}
                    gradientFrom={h.lang === 'c' ? '#10b981' : '#097df6'}
                    gradientTo={h.lang === 'c' ? '#06b6d4' : '#8b5cf6'}
                    className={cn(
                      'rounded-2xl border bg-card transition-shadow',
                      isSelected
                        ? 'border-primary ring-2 ring-primary/25'
                        : 'border-border/80 hover:shadow-sm',
                    )}
                  >
                    <div className="flex h-full flex-col justify-between p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={slugToRoute(h.slug)}
                            onClick={() => setSelectedSlug(h.slug)}
                            className="font-mono text-sm font-bold text-foreground transition-colors hover:text-primary"
                          >
                            {h.name}
                          </Link>
                          <span
                            className={cn(
                              'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                              stdBadgeClass(h.since),
                            )}
                          >
                            {h.since ?? (h.lang === 'cpp' ? 'C++98' : 'C89')}
                          </span>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveGroup(h.group)}
                            className="cursor-pointer rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                          >
                            {h.group}
                          </button>
                          {hasDeprecation && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-amber-500/30 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {h.deprecated ?? '含弃用说明'}
                            </span>
                          )}
                        </div>

                        <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                          {h.description}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                        <button
                          type="button"
                          onClick={() => void copyInclude(h.name)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                            isCopied
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                          )}
                          title={`复制 #include ${h.name}`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>已复制 #include</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>#include {h.name}</span>
                            </>
                          )}
                        </button>

                        <Link
                          to={slugToRoute(h.slug)}
                          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-primary hover:underline"
                        >
                          <span>文档</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </MagicCard>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Interactive STL Container Complexity & Trade-off Matrix */}
      <BlurFade delay={0.08} inView>
        <section
          id="container-matrix"
          ref={containerSectionRef}
          className="scroll-mt-20 rounded-3xl border border-border bg-card shadow-xs"
        >
          <div className="border-b border-border p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>工程选型速查</span>
                </div>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  STL 核心容器时间复杂度与内存权衡矩阵
                </h2>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  对比 11 种主流 STL 容器与视图（涵盖 C++20{' '}
                  <code className="rounded bg-secondary px-1 font-mono text-[11px]">std::span</code>{' '}
                  与 C++23{' '}
                  <code className="rounded bg-secondary px-1 font-mono text-[11px]">
                    std::flat_map
                  </code>
                  ）。点击任意容器名直达对应中文标准文档。
                </p>
              </div>

              {/* Family Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CONTAINER_FAMILIES.map((fam) => (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => setContainerFamily(fam.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      containerFamily === fam.id
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    )}
                  >
                    {fam.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Legend */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-muted-foreground">复杂度图例：</span>
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                O(1) 常数
              </span>
              <span className="rounded-md border border-teal-500/25 bg-teal-500/12 px-2 py-0.5 font-mono font-semibold text-teal-700 dark:text-teal-300">
                O(1) 均摊
              </span>
              <span className="rounded-md border border-blue-500/25 bg-blue-500/12 px-2 py-0.5 font-mono font-semibold text-blue-700 dark:text-blue-300">
                O(log n) 对数
              </span>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 font-mono font-semibold text-amber-700 dark:text-amber-300">
                O(n) 线性
              </span>
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono font-semibold text-muted-foreground">
                N/A 不适用
              </span>
            </div>
          </div>

          {/* Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 pr-3 pl-5">容器 / 标头</th>
                  <th className="px-3 py-3">随机访问</th>
                  <th className="px-3 py-3">头部增删</th>
                  <th className="px-3 py-3">尾部增删</th>
                  <th className="px-3 py-3">中间增删</th>
                  <th className="px-3 py-3">查找</th>
                  <th className="px-3 py-3">内存布局 / 缓存局部性</th>
                  <th className="py-3 pr-5 pl-3">迭代器失效风险</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredContainers.map((c) => {
                  const focused = activeContainerSpec.name === c.name;
                  return (
                    <tr
                      key={c.name}
                      onMouseEnter={() => setHoveredContainer(c.name)}
                      className={cn(
                        'transition-colors',
                        focused ? 'bg-accent/45' : 'hover:bg-accent/25',
                      )}
                    >
                      <td className="py-3.5 pr-3 pl-5 whitespace-nowrap">
                        <Link
                          to={slugToRoute(c.slug)}
                          className="group inline-flex items-center gap-1.5 font-mono text-sm font-bold text-foreground transition-colors hover:text-primary"
                        >
                          <span>{c.name}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 opacity-45 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                        </Link>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {c.header}
                          </span>
                          {c.since && (
                            <span
                              className={cn(
                                'rounded border px-1.5 py-0.2 font-mono text-[10px] font-semibold',
                                stdBadgeClass(c.since),
                              )}
                            >
                              {c.since}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <ComplexityBadge cell={c.randomAccess} />
                      </td>
                      <td className="px-3 py-3.5">
                        <ComplexityBadge cell={c.frontOps} />
                      </td>
                      <td className="px-3 py-3.5">
                        <ComplexityBadge cell={c.backOps} />
                      </td>
                      <td className="px-3 py-3.5">
                        <ComplexityBadge cell={c.middleOps} />
                      </td>
                      <td className="px-3 py-3.5">
                        <ComplexityBadge cell={c.lookup} />
                      </td>
                      <td className="max-w-[210px] px-3 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-block h-2 w-2 shrink-0 rounded-full',
                              c.cacheLocality === '极高' && 'bg-emerald-500',
                              c.cacheLocality === '高' && 'bg-teal-500',
                              c.cacheLocality === '中' && 'bg-amber-500',
                              c.cacheLocality === '低' && 'bg-rose-500',
                            )}
                          />
                          <span className="font-semibold text-foreground">
                            局部性：{c.cacheLocality}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                          {c.memoryLayout}
                        </p>
                      </td>
                      <td className="max-w-[230px] py-3.5 pr-5 pl-3 text-[11px] leading-relaxed text-muted-foreground">
                        {c.invalidationRisk}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Engineering Trade-off Callout Bar synced with hovered row */}
          <div className="flex flex-col justify-between gap-3 border-t border-border bg-muted/30 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 text-xs">
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <span className="font-mono font-bold text-foreground">
                  {activeContainerSpec.name}
                </span>
                <span className="mx-1.5 text-muted-foreground">·</span>
                <span className="text-muted-foreground">{activeContainerSpec.useCase}</span>
              </div>
            </div>
            <Link
              to={slugToRoute(activeContainerSpec.slug)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 font-mono text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              <span>查看 {activeContainerSpec.name} 手册</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </BlurFade>
    </div>
  );
}
