import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  FileCode2,
  FolderIcon,
  FolderOpenIcon,
  Search,
  X,
} from 'lucide-react';
import { Canvas } from '@/components/canvasui/Canvas';
import { HeatmapReveal } from '@/components/canvasui/HeatmapReveal';
import { GlareHover } from '@/components/ui/glare-hover';
import { HyperText } from '@/components/ui/hyper-text';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { HeaderEntry, SiteLocale } from '@/types/content';
import {
  CollapseButton,
  File,
  Folder,
  Tree,
  type TreeViewElement,
} from '@/components/ui/file-tree';

const HEADER_CHARSET = Object.freeze('abcdefghijklmnopqrstuvwxyz0123456789_<>'.split(''));

type PageTab = 'headers' | 'containers';
type TrackFilter = 'all' | 'cpp' | 'c';
type StdFilter = 'ALL' | 'C++98' | 'C++11' | 'C++14' | 'C++17' | 'C++20' | 'C++23' | 'C++26';

type ComplexityTone = 'o1' | 'o1-amort' | 'ologn' | 'on' | 'na';

interface ComplexityCell {
  label: string;
  enLabel?: string;
  tone: ComplexityTone;
  note?: string;
  enNote?: string;
}

type ContainerFamily = 'sequence' | 'associative' | 'unordered' | 'view-flat';

interface ContainerSpec {
  name: string;
  header: string;
  slug: string;
  since?: string;
  family: ContainerFamily;
  randomAccess: ComplexityCell;
  frontOps: ComplexityCell;
  backOps: ComplexityCell;
  middleOps: ComplexityCell;
  lookup: ComplexityCell;
  memoryLayout: string;
  enMemoryLayout: string;
  cacheLocality: '极高' | '高' | '中' | '低';
  enCacheLocality: 'Very High' | 'High' | 'Medium' | 'Low';
  invalidationRisk: string;
  enInvalidationRisk: string;
  useCase: string;
  enUseCase: string;
}

const STL_CONTAINERS: ContainerSpec[] = [
  {
    name: 'std::vector',
    header: '<vector>',
    slug: 'cpp/container/vector',
    family: 'sequence',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'O(n)', tone: 'on' },
    backOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '扩容时 O(n)', enNote: 'O(n) on realloc' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(n)', tone: 'on', note: '有序二分 O(log n)', enNote: 'O(log n) if sorted' },
    memoryLayout: '单块连续堆内存',
    enMemoryLayout: 'Single contiguous heap buffer',
    cacheLocality: '极高',
    enCacheLocality: 'Very High',
    invalidationRisk: '扩容时全部失效；中间增删使后续元素失效',
    enInvalidationRisk: 'All invalidated on reallocation; trailing elements on mid insert/erase',
    useCase: '绝大多数场景的默认首选容器，缓存命中与迭代性能最优。',
    enUseCase: 'Default container of choice; optimal cache locality and iteration speed.',
  },
  {
    name: 'std::deque',
    header: '<deque>',
    slug: 'cpp/container/deque',
    family: 'sequence',
    randomAccess: { label: 'O(1)', tone: 'o1', note: '两次寻址', enNote: '2 indirections' },
    frontOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort' },
    backOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '定长分段连续块 + 中控映射表',
    enMemoryLayout: 'Chunked contiguous blocks + pointer map',
    cacheLocality: '高',
    enCacheLocality: 'High',
    invalidationRisk: '首尾插入不失效引用/指针，但迭代器失效；中间增删全部失效',
    enInvalidationRisk: 'Ends preserve references/pointers (iterators invalidate); middle invalidates all',
    useCase: '需要两端 O(1) 进出且避免整块重分配的队列或滑动窗口。',
    enUseCase: 'Double-ended queues and sliding windows needing O(1) pushes without full realloc.',
  },
  {
    name: 'std::list',
    header: '<list>',
    slug: 'cpp/container/list',
    family: 'sequence',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1)', tone: 'o1' },
    backOps: { label: 'O(1)', tone: 'o1' },
    middleOps: { label: 'O(1)', tone: 'o1', note: '已知迭代器', enNote: 'given iterator' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '分散堆节点（双向链表）',
    enMemoryLayout: 'Dispersed heap nodes (doubly-linked)',
    cacheLocality: '低',
    enCacheLocality: 'Low',
    invalidationRisk: '仅被删节点自身的迭代器与引用失效，支持 O(1) splice',
    enInvalidationRisk: 'Only erased node invalidates; supports O(1) splice',
    useCase: '需要稳定节点引用及已知位置拼接（如 LRU 缓存）。',
    enUseCase: 'Stable node references and O(1) splicing (e.g. LRU caches).',
  },
  {
    name: 'std::forward_list',
    header: '<forward_list>',
    slug: 'cpp/container/forward_list',
    since: 'C++11',
    family: 'sequence',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1)', tone: 'o1' },
    backOps: { label: 'N/A', tone: 'na' },
    middleOps: { label: 'O(1)', tone: 'o1', note: 'insert_after', enNote: 'insert_after' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '分散堆节点（单向链表，无 size 开销）',
    enMemoryLayout: 'Singly-linked heap nodes (no size overhead)',
    cacheLocality: '低',
    enCacheLocality: 'Low',
    invalidationRisk: '仅被删节点自身失效',
    enInvalidationRisk: 'Only erased node invalidates',
    useCase: '对每节点内存开销敏感的单向链式结构。',
    enUseCase: 'Memory-tight singly-linked chains where bidirectional traversal is unneeded.',
  },
  {
    name: 'std::array',
    header: '<array>',
    slug: 'cpp/container/array',
    since: 'C++11',
    family: 'sequence',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'N/A', tone: 'na', note: '定长', enNote: 'fixed size' },
    backOps: { label: 'N/A', tone: 'na', note: '定长', enNote: 'fixed size' },
    middleOps: { label: 'N/A', tone: 'na', note: '定长', enNote: 'fixed size' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '栈 / 聚合内联连续内存，零堆分配',
    enMemoryLayout: 'Inline contiguous storage, zero heap alloc',
    cacheLocality: '极高',
    enCacheLocality: 'Very High',
    invalidationRisk: '无动态扩容，生命周期内迭代器恒有效',
    enInvalidationRisk: 'Never reallocates; iterators remain valid for lifetime',
    useCase: '编译期长度已知的定长数组，替代 C 风格裸数组并兼容 STL 算法。',
    enUseCase: 'Compile-time fixed arrays replacing raw C arrays with full STL support.',
  },
  {
    name: 'std::span',
    header: '<span>',
    slug: 'cpp/container/span',
    since: 'C++20',
    family: 'view-flat',
    randomAccess: { label: 'O(1)', tone: 'o1' },
    frontOps: { label: 'N/A', tone: 'na', note: '非拥有视图', enNote: 'non-owning' },
    backOps: { label: 'N/A', tone: 'na', note: '非拥有视图', enNote: 'non-owning' },
    middleOps: { label: 'N/A', tone: 'na', note: 'subspan 切片', enNote: 'subspan slice' },
    lookup: { label: 'O(n)', tone: 'on' },
    memoryLayout: '非拥有视图（指针 + 长度，不分配）',
    enMemoryLayout: 'Non-owning view (pointer + extent)',
    cacheLocality: '极高',
    enCacheLocality: 'Very High',
    invalidationRisk: '取决于底层连续存储的生命周期与重分配',
    enInvalidationRisk: 'Tied to underlying contiguous storage lifetime',
    useCase: '函数传参替代 (T*, size_t)，零拷贝统一 vector / array / C 数组。',
    enUseCase: 'Zero-copy parameter type unifying vector, array, and C arrays.',
  },
  {
    name: 'std::set',
    header: '<set>',
    slug: 'cpp/container/set',
    family: 'associative',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(log n)', tone: 'ologn' },
    backOps: { label: 'O(log n)', tone: 'ologn' },
    middleOps: { label: 'O(log n)', tone: 'ologn' },
    lookup: { label: 'O(log n)', tone: 'ologn' },
    memoryLayout: '节点式平衡红黑树（有序去重）',
    enMemoryLayout: 'Balanced red-black tree nodes (ordered)',
    cacheLocality: '低',
    enCacheLocality: 'Low',
    invalidationRisk: '增删不使其他元素迭代器或引用失效',
    enInvalidationRisk: 'Insert/erase never invalidates other elements',
    useCase: '需要动态维护有序集合、区间查询（lower_bound）与节点稳定性。',
    enUseCase: 'Dynamic ordered sets requiring range queries (lower_bound) and node stability.',
  },
  {
    name: 'std::map',
    header: '<map>',
    slug: 'cpp/container/map',
    family: 'associative',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(log n)', tone: 'ologn' },
    backOps: { label: 'O(log n)', tone: 'ologn' },
    middleOps: { label: 'O(log n)', tone: 'ologn' },
    lookup: { label: 'O(log n)', tone: 'ologn' },
    memoryLayout: '节点式红黑树（按键有序）',
    enMemoryLayout: 'Red-black tree nodes sorted by key',
    cacheLocality: '低',
    enCacheLocality: 'Low',
    invalidationRisk: '仅被删键值对失效，支持 extract 节点转移',
    enInvalidationRisk: 'Only erased entries invalidate; supports node extract()',
    useCase: '需要按键有序遍历、最坏 O(log n) 延迟与稳定引用的映射。',
    enUseCase: 'Ordered key-value maps with guaranteed O(log n) worst-case bounds.',
  },
  {
    name: 'std::unordered_set',
    header: '<unordered_set>',
    slug: 'cpp/container/unordered_set',
    since: 'C++11',
    family: 'unordered',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    backOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    middleOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    lookup: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    memoryLayout: '哈希桶数组 + 拉链节点',
    enMemoryLayout: 'Hash bucket array + chained nodes',
    cacheLocality: '中',
    enCacheLocality: 'Medium',
    invalidationRisk: 'rehash 使全部迭代器失效，元素指针与引用保持有效',
    enInvalidationRisk: 'Rehash invalidates iterators; references and pointers stay valid',
    useCase: '无需顺序、哈希分布良好时的高频存在性检查。',
    enUseCase: 'Fast average-case membership checks when ordering is unnecessary.',
  },
  {
    name: 'std::unordered_map',
    header: '<unordered_map>',
    slug: 'cpp/container/unordered_map',
    since: 'C++11',
    family: 'unordered',
    randomAccess: { label: 'N/A', tone: 'na' },
    frontOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    backOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    middleOps: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    lookup: { label: 'O(1) 均摊', enLabel: 'O(1) amort.', tone: 'o1-amort', note: '最坏 O(n)', enNote: 'O(n) worst' },
    memoryLayout: '哈希桶数组 + 拉链节点',
    enMemoryLayout: 'Hash bucket array + chained nodes',
    cacheLocality: '中',
    enCacheLocality: 'Medium',
    invalidationRisk: 'rehash 使迭代器失效，元素引用仍稳定；建议提前 reserve()',
    enInvalidationRisk: 'Rehash invalidates iterators (refs stay stable); call reserve() upfront',
    useCase: '通用键值查找，配合 reserve 与透明哈希（C++20）减少临时分配。',
    enUseCase: 'General hash lookup; pair with reserve() and transparent hashing (C++20).',
  },
  {
    name: 'std::flat_map',
    header: '<flat_map>',
    slug: 'cpp/container/flat_map',
    since: 'C++23',
    family: 'view-flat',
    randomAccess: { label: 'O(1)', tone: 'o1', note: '底层有序数组', enNote: 'sorted arrays' },
    frontOps: { label: 'O(n)', tone: 'on' },
    backOps: { label: 'O(n)', tone: 'on', note: '有序尾插 O(1) 均摊', enNote: 'O(1) sorted back' },
    middleOps: { label: 'O(n)', tone: 'on' },
    lookup: { label: 'O(log n)', tone: 'ologn', note: '连续内存二分', enNote: 'contiguous bsearch' },
    memoryLayout: '分离的连续 keys + values 顺序容器',
    enMemoryLayout: 'Separate contiguous keys & values buffers',
    cacheLocality: '极高',
    enCacheLocality: 'Very High',
    invalidationRisk: '任意插入/删除均可能使全部迭代器与引用失效',
    enInvalidationRisk: 'Any insert or erase may invalidate all iterators and references',
    useCase: '读多写少、内存敏感或中小规模有序映射，查询与遍历快于 std::map。',
    enUseCase: 'Read-heavy or memory-tight ordered maps; much faster lookup/iteration than std::map.',
  },
];

function stdBadgeClass(since?: string): string {
  if (!since) return 'border-border/75 bg-secondary/60 text-muted-foreground';
  if (since === 'C++26' || since === 'C23')
    return 'border-purple-500/25 bg-purple-500/10 text-purple-700 dark:text-purple-300';
  if (since === 'C++23')
    return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  if (since === 'C++20')
    return 'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
  if (since === 'C++17')
    return 'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300';
  if (since === 'C++11' || since === 'C++14' || since === 'C11')
    return 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300';
  return 'border-border/75 bg-secondary/60 text-muted-foreground';
}

function ComplexityBadge({ cell, locale }: { cell: ComplexityCell; locale: SiteLocale }) {
  const displayLabel = locale === 'en' ? (cell.enLabel ?? cell.label) : cell.label;
  const displayNote = locale === 'en' ? (cell.enNote ?? cell.note) : cell.note;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={cn(
          'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap',
          cell.tone === 'o1' &&
            'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
          cell.tone === 'o1-amort' &&
            'border-teal-500/25 bg-teal-500/10 text-teal-700 dark:text-teal-300',
          cell.tone === 'ologn' &&
            'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300',
          cell.tone === 'on' &&
            'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
          cell.tone === 'na' && 'border-border/70 bg-secondary/50 text-muted-foreground',
        )}
      >
        {displayLabel}
      </span>
      {displayNote && (
        <span className="text-[10px] leading-tight text-muted-foreground">{displayNote}</span>
      )}
    </div>
  );
}

function HeadersSkeleton() {
  return (
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      <div className="border-b border-border/75 px-5 py-7 sm:px-8">
        <div className="h-8 w-64 animate-pulse rounded-md bg-muted" />
        <div className="mt-4 h-9 w-full animate-pulse rounded-lg bg-muted/60" />
      </div>
      <div className="flex flex-col gap-6 px-5 py-6 sm:px-8 lg:flex-row">
        <div className="h-[520px] w-full animate-pulse rounded-xl bg-muted/50 lg:w-64" />
        <div className="grid flex-1 grid-cols-1 gap-px overflow-hidden rounded-xl border border-border/75 bg-border/65 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse bg-background p-4" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function HeadersPage() {
  const { locale, headers, ensureHeaders, isDark } = useApp();
  const navigate = useNavigate();
  const copy = UI_COPY[locale].headers;

  const stdFilterOptions: { value: StdFilter; label: string }[] = useMemo(
    () => [
      { value: 'ALL', label: copy.all },
      { value: 'C++98', label: 'C++98' },
      { value: 'C++11', label: 'C++11' },
      { value: 'C++14', label: 'C++14' },
      { value: 'C++17', label: 'C++17' },
      { value: 'C++20', label: 'C++20' },
      { value: 'C++23', label: 'C++23' },
      { value: 'C++26', label: 'C++26' },
    ],
    [copy.all],
  );

  const containerFamilies: { id: 'all' | ContainerFamily; label: string }[] = useMemo(
    () => [
      { id: 'all', label: copy.families.all },
      { id: 'sequence', label: copy.families.sequence },
      { id: 'associative', label: copy.families.associative },
      { id: 'unordered', label: copy.families.unordered },
      { id: 'view-flat', label: copy.families['view-flat'] },
    ],
    [copy.families],
  );

  const [activeTab, setActiveTab] = useState<PageTab>('headers');
  const [tabSwitching, setTabSwitching] = useState(false);
  const [query, setQuery] = useState('');
  const [track, setTrack] = useState<TrackFilter>('all');
  const [stdFilter, setStdFilter] = useState<StdFilter>('ALL');
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const [containerFamily, setContainerFamily] = useState<'all' | ContainerFamily>('all');
  const [hoveredContainer, setHoveredContainer] = useState<string>('std::vector');

  const tabTimerRef = useRef<number | null>(null);

  const heatmapColors = useMemo(
    () =>
      isDark
        ? ['#09090b', '#18181b', '#27272a', '#2563eb', '#93c5fd']
        : ['#ffffff', '#f4f4f5', '#e4e4e7', '#60a5fa', '#2563eb'],
    [isDark],
  );

  useEffect(() => {
    void ensureHeaders(locale);
    setActiveGroup(null);
  }, [ensureHeaders, locale]);

  useEffect(() => {
    document.title = `${copy.title} — ${UI_COPY[locale].docTitleSuffix}`;
  }, [copy.title, locale]);

  useEffect(() => {
    return () => {
      if (tabTimerRef.current !== null) {
        window.clearTimeout(tabTimerRef.current);
      }
    };
  }, []);

  const handleTabSwitch = useCallback(
    (next: PageTab) => {
      if (next === activeTab) return;
      if (tabTimerRef.current !== null) {
        window.clearTimeout(tabTimerRef.current);
      }
      setTabSwitching(true);
      setActiveTab(next);
      tabTimerRef.current = window.setTimeout(() => {
        setTabSwitching(false);
        tabTimerRef.current = null;
      }, 150);
    },
    [activeTab],
  );

  const counts = useMemo(() => {
    const list = headers ?? [];
    return {
      total: list.length,
      cpp: list.filter((h) => h.lang === 'cpp').length,
      c: list.filter((h) => h.lang === 'c').length,
    };
  }, [headers]);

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
    () =>
      locale === 'en'
        ? [
            'group:Containers library',
            'group:Ranges library',
            'group:Algorithms library',
            'group:Concurrency support library',
            'group:Memory management library',
          ]
        : ['group:容器库', 'group:范围库', 'group:算法库', 'group:并发支持库', 'group:内存管理库'],
    [locale],
  );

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
      }, 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  if (!headers) {
    return <HeadersSkeleton />;
  }

  return (
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      {/* Unified Tactile Editorial Header wrapped in CanvasUI paper texture */}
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
          <div className="px-4 py-6 sm:px-8 sm:py-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                {copy.title}
              </h1>

              {/* Segmented Tab Switch */}
              <div
                role="tablist"
                aria-label={copy.tabAria}
                className="inline-flex self-start rounded-lg border border-border/80 bg-secondary/45 p-0.5 sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'headers'}
                  onClick={() => handleTabSwitch('headers')}
                  className={cn(
                    'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    activeTab === 'headers'
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {copy.tabHeaders} · <span className="font-mono">{counts.total}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'containers'}
                  onClick={() => handleTabSwitch('containers')}
                  className={cn(
                    'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    activeTab === 'containers'
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {copy.tabContainers} · <span className="font-mono">{STL_CONTAINERS.length}</span>
                </button>
              </div>
            </div>

            {/* Inline Toolbar when viewing Headers Directory */}
            {activeTab === 'headers' && (
              <div className="mt-4 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-68">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className="h-8.5 w-full rounded-lg border border-border/80 bg-background/95 pr-8 pl-8.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label={copy.clearSearch}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Track tabs */}
                  <div className="inline-flex rounded-lg border border-border/80 bg-secondary/40 p-0.5">
                    {(
                      [
                        { id: 'all', label: `${copy.all} ${counts.total}` },
                        { id: 'cpp', label: `C++ ${counts.cpp}` },
                        { id: 'c', label: `C ${counts.c}` },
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
                          'cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                          track === t.id
                            ? 'bg-background text-foreground shadow-2xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Standard filter pills */}
                <div className="flex flex-wrap items-center gap-1">
                  {stdFilterOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setStdFilter(opt.value);
                        if (opt.value !== 'ALL' && track === 'c') setTrack('cpp');
                      }}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                        stdFilter === opt.value
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border/75 bg-background/90 text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Canvas>
      </header>

      {/* Main Tab Body wrapped in CanvasUI HeatmapReveal */}
      <div className="px-4 py-5 sm:px-8 sm:py-6">
        <HeatmapReveal
          loading={tabSwitching}
          layer="overlay"
          duration={0.3}
          contour={0.24}
          spread={0.3}
          bleed={16}
          colors={heatmapColors}
        >
      {/* TAB 1: Headers Directory (Borderless Sticky FileTree + Hairline 3-Column Grid) */}
      {activeTab === 'headers' ? (
        <section aria-label={copy.sectionAria} className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Left Sticky Borderless Magic UI FileTree */}
          <aside className="shrink-0 lg:sticky lg:top-[4.5rem] lg:w-64 lg:self-start lg:border-r lg:border-border/60 lg:pr-3">
            {/* Mobile compact disclosure trigger */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-border/75 bg-secondary/30 px-3 py-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileTreeOpen((v) => !v)}
                aria-expanded={mobileTreeOpen}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-xs font-medium text-foreground"
              >
                <FolderIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">
                  {activeGroup
                    ? copy.domainPrefix(activeGroup)
                    : copy.browseDomainsCount(treeGrouped.length)}
                </span>
                <ChevronDown
                  className={cn(
                    'ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                    mobileTreeOpen && 'rotate-180',
                  )}
                />
              </button>
              {activeGroup && (
                <button
                  type="button"
                  onClick={() => setActiveGroup(null)}
                  className="shrink-0 cursor-pointer border-l border-border/80 pl-2 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                  {copy.all}
                </button>
              )}
            </div>

            {/* Desktop rail heading */}
            <div className="mb-2 hidden items-center justify-between px-1.5 lg:flex">
              <span className="text-[11px] font-medium text-muted-foreground">
                {copy.browseByDomain}
              </span>
              {activeGroup && (
                <button
                  type="button"
                  onClick={() => setActiveGroup(null)}
                  className="cursor-pointer text-[11px] font-medium text-foreground underline underline-offset-2 hover:opacity-75"
                >
                  {copy.showAll}
                </button>
              )}
            </div>

            <div
              className={cn(
                'relative mt-2 h-[300px] rounded-xl border border-border/75 bg-background/60 py-1.5 lg:mt-0 lg:block lg:h-[calc(100vh-11.5rem)] lg:max-h-[680px] lg:rounded-none lg:border-0 lg:bg-transparent lg:py-0',
                mobileTreeOpen ? 'block' : 'hidden',
              )}
            >
              <Tree
                key={locale}
                initialExpandedItems={initialExpanded}
                initialSelectedId={selectedSlug ?? undefined}
                indicator
                openIcon={<FolderOpenIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                closeIcon={<FolderIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                className="h-full [&_[data-radix-scroll-area-viewport]>div]:block!"
              >
                {treeGrouped.map(([group, items]) => (
                  <Folder
                    key={group}
                    value={`group:${group}`}
                    element={`${group} (${items.length})`}
                    className={cn(
                      'w-full px-1.5 py-1 text-left text-xs font-medium text-foreground hover:bg-secondary/70',
                      activeGroup === group && 'bg-secondary text-foreground',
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
                        fileIcon={
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        }
                        handleSelect={() => {
                          setSelectedSlug(h.slug);
                          setActiveGroup(h.group);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={() => navigate(slugToRoute(h.slug, locale))}
                        className="w-full max-w-full justify-start gap-2 pr-2.5 pl-1.5 py-1 text-left font-mono text-xs text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                      >
                        <span className="min-w-0 flex-1 truncate">{h.name}</span>
                        {h.since && (
                          <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground/80">
                            {h.since.replace('C++', '')}
                          </span>
                        )}
                      </File>
                    ))}
                  </Folder>
                ))}
                <CollapseButton
                  elements={treeElements}
                  className="h-7 rounded-md border border-border/80 bg-background/95 px-2 text-[11px] font-medium text-muted-foreground backdrop-blur-sm hover:bg-secondary hover:text-foreground"
                >
                  {copy.expandCollapse}
                </CollapseButton>
              </Tree>
            </div>
          </aside>

          {/* Right Panel: Active Status + Hairline 3-Col Grid */}
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">
                  {copy.headersRatio(filteredHeaders.length, counts.total)}
                </span>
                {activeGroup && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-secondary/50 px-2 py-0.5 text-[11px] text-foreground">
                    {activeGroup}
                    <button
                      type="button"
                      onClick={() => setActiveGroup(null)}
                      aria-label={copy.clearGroupFilter}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {stdFilter !== 'ALL' && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-secondary/50 px-2 py-0.5 font-mono text-[11px] text-foreground">
                    {stdFilter}
                    <button
                      type="button"
                      onClick={() => setStdFilter('ALL')}
                      aria-label={copy.clearStdFilter}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
              <span className="hidden text-[11px] text-muted-foreground/80 sm:inline">
                {copy.dblClickHint}
              </span>
            </div>

            {/* Quiet Focused Header Strip when selected in FileTree */}
            {selectedHeader && (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-secondary/30 px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={slugToRoute(selectedHeader.slug, locale)}
                      className="inline-flex items-center font-mono text-sm font-semibold text-foreground transition-colors hover:text-primary"
                    >
                      <HyperText
                        key={selectedSlug ?? selectedHeader.slug}
                        as="span"
                        duration={320}
                        animateOnHover={true}
                        characterSet={HEADER_CHARSET}
                        className="inline-flex py-0 font-mono text-sm font-semibold leading-snug lowercase tracking-tight text-current"
                      >
                        {selectedHeader.name}
                      </HyperText>
                    </Link>
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                        stdBadgeClass(selectedHeader.since),
                      )}
                    >
                      {selectedHeader.since ?? (selectedHeader.lang === 'cpp' ? 'C++98' : 'C89')}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{selectedHeader.group}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {selectedHeader.description}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <GlareHover
                    background="transparent"
                    color={isDark ? '#ffffff' : '#097df6'}
                    opacity={isDark ? 0.12 : 0.08}
                    duration={450}
                    className="shrink-0 rounded-md"
                  >
                    <button
                      type="button"
                      onClick={() => void copyInclude(selectedHeader.name)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border/80 bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground transition-colors hover:border-foreground/30"
                    >
                      {copiedName === selectedHeader.name ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          <span>{copy.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-muted-foreground" />
                          <span>#include</span>
                        </>
                      )}
                    </button>
                  </GlareHover>
                  <Link
                    to={slugToRoute(selectedHeader.slug, locale)}
                    className="inline-flex items-center gap-1 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-85"
                  >
                    <span>{copy.openDoc}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setSelectedSlug(null)}
                    aria-label={copy.closeFocus}
                    className="cursor-pointer rounded-md p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Clean 3-Column Hairline Grid */}
            {filteredHeaders.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 px-6 py-14 text-center">
                <p className="text-sm font-medium text-foreground">{copy.empty}</p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setTrack('all');
                    setStdFilter('ALL');
                    setActiveGroup(null);
                  }}
                  className="mt-3 cursor-pointer rounded-md border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {copy.resetFilters}
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border/75 bg-background">
                <div className="-mr-px -mb-px grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                  {filteredHeaders.map((h) => {
                    const isSelected = selectedSlug === h.slug;
                    const isCopied = copiedName === h.name;
                    const hasDeprecation =
                      Boolean(h.deprecated) || /弃用|摒弃|已移除|deprecated|removed/i.test(h.description);

                    return (
                      <article
                        key={h.slug}
                        className={cn(
                          'group flex flex-col justify-between border-r border-b border-border/65 bg-background p-4 transition-colors hover:bg-secondary/25',
                          isSelected && 'bg-secondary/40',
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              to={slugToRoute(h.slug, locale)}
                              onClick={() => setSelectedSlug(h.slug)}
                              className="truncate font-mono text-[13.5px] font-semibold text-foreground transition-colors hover:text-primary"
                            >
                              {h.name}
                            </Link>
                            <span
                              className={cn(
                                'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                                stdBadgeClass(h.since),
                              )}
                            >
                              {h.since ?? (h.lang === 'cpp' ? 'C++98' : 'C89')}
                            </span>
                          </div>

                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                            {h.description}
                          </p>
                        </div>

                        <div className="mt-3.5 flex items-center justify-between gap-2 pt-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveGroup(h.group)}
                              className="truncate cursor-pointer text-[11px] text-muted-foreground/85 transition-colors hover:text-foreground"
                            >
                              {h.group}
                            </button>
                            {hasDeprecation && (
                              <span
                                title={h.deprecated ?? copy.deprecationHint}
                                className="inline-flex shrink-0 items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400"
                              >
                                <AlertTriangle className="h-3 w-3" />
                              </span>
                            )}
                          </div>

                          <GlareHover
                            background="transparent"
                            color={isDark ? '#ffffff' : '#097df6'}
                            opacity={isDark ? 0.12 : 0.08}
                            duration={450}
                            className="shrink-0 rounded-md"
                          >
                            <button
                              type="button"
                              onClick={() => void copyInclude(h.name)}
                              title={copy.copyIncludeTitle(h.name)}
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                                isCopied
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'border-border/75 bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                              )}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>{copy.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>#include</span>
                                </>
                              )}
                            </button>
                          </GlareHover>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        /* TAB 2: STL Container Complexity Reference Table */
        <section aria-label={copy.containersAria}>
          <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-1">
              {containerFamilies.map((fam) => (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => setContainerFamily(fam.id)}
                  className={cn(
                    'cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    containerFamily === fam.id
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border/75 bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                  )}
                >
                  {fam.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                O(1)
              </span>
              <span className="rounded border border-teal-500/25 bg-teal-500/10 px-1.5 py-0.5 text-teal-700 dark:text-teal-300">
                {copy.amortized}
              </span>
              <span className="rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-blue-700 dark:text-blue-300">
                O(log n)
              </span>
              <span className="rounded border border-amber-500/30 bg-amber-500/12 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                O(n)
              </span>
              <span className="rounded border border-border/70 bg-secondary/50 px-1.5 py-0.5 text-muted-foreground">
                N/A
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-border/75 bg-background">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border/75 bg-secondary/35 text-[11px] font-medium text-muted-foreground">
                    <th className="sticky left-0 z-10 border-r border-border/60 bg-secondary/95 py-2.5 pr-3 pl-4 backdrop-blur-sm lg:static lg:border-r-0 lg:bg-transparent">
                      {copy.colContainer}
                    </th>
                    <th className="px-3 py-2.5">{copy.colRandom}</th>
                    <th className="px-3 py-2.5">{copy.colFront}</th>
                    <th className="px-3 py-2.5">{copy.colBack}</th>
                    <th className="px-3 py-2.5">{copy.colMiddle}</th>
                    <th className="px-3 py-2.5">{copy.colLookup}</th>
                    <th className="px-3 py-2.5">{copy.colMemory}</th>
                    <th className="py-2.5 pr-4 pl-3">{copy.colInvalidation}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredContainers.map((c) => {
                    const focused = activeContainerSpec.name === c.name;
                    return (
                      <tr
                        key={c.name}
                        onMouseEnter={() => setHoveredContainer(c.name)}
                        onClick={() => setHoveredContainer(c.name)}
                        className={cn(
                          'transition-colors',
                          focused ? 'bg-secondary/35' : 'hover:bg-secondary/20',
                        )}
                      >
                        <td
                          className={cn(
                            'sticky left-0 z-10 border-r border-border/60 py-3 pr-3 pl-4 whitespace-nowrap lg:static lg:border-r-0 lg:bg-transparent',
                            focused ? 'bg-secondary/95' : 'bg-background/95',
                          )}
                        >
                          <Link
                            to={slugToRoute(c.slug, locale)}
                            className="group inline-flex items-center gap-1 font-mono text-[13px] font-semibold text-foreground transition-colors hover:text-primary"
                          >
                            <span>{c.name}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 opacity-40 transition-opacity group-hover:opacity-100" />
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {c.header}
                            </span>
                            {c.since && (
                              <span
                                className={cn(
                                  'rounded border px-1 py-px font-mono text-[10px] font-medium',
                                  stdBadgeClass(c.since),
                                )}
                              >
                                {c.since}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <ComplexityBadge cell={c.randomAccess} locale={locale} />
                        </td>
                        <td className="px-3 py-3">
                          <ComplexityBadge cell={c.frontOps} locale={locale} />
                        </td>
                        <td className="px-3 py-3">
                          <ComplexityBadge cell={c.backOps} locale={locale} />
                        </td>
                        <td className="px-3 py-3">
                          <ComplexityBadge cell={c.middleOps} locale={locale} />
                        </td>
                        <td className="px-3 py-3">
                          <ComplexityBadge cell={c.lookup} locale={locale} />
                        </td>
                        <td className="max-w-[220px] px-3 py-3">
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span
                              className={cn(
                                'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
                                c.cacheLocality === '极高' && 'bg-emerald-500',
                                c.cacheLocality === '高' && 'bg-teal-500',
                                c.cacheLocality === '中' && 'bg-amber-500',
                                c.cacheLocality === '低' && 'bg-rose-500',
                              )}
                            />
                            <span className="font-medium text-foreground">
                              {copy.localityPrefix}
                              {locale === 'en' ? c.enCacheLocality : c.cacheLocality}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                            {locale === 'en' ? c.enMemoryLayout : c.memoryLayout}
                          </p>
                        </td>
                        <td className="max-w-[240px] py-3 pr-4 pl-3 text-[11px] leading-relaxed text-muted-foreground">
                          {locale === 'en' ? c.enInvalidationRisk : c.invalidationRisk}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Quiet Engineering Note Footer */}
            <div className="flex flex-col justify-between gap-2.5 border-t border-border/75 bg-secondary/25 px-4 py-3 text-xs sm:flex-row sm:items-center">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-foreground">
                  {activeContainerSpec.name}
                </span>
                <span className="mx-2 text-muted-foreground">·</span>
                <span className="text-muted-foreground">
                  {locale === 'en' ? activeContainerSpec.enUseCase : activeContainerSpec.useCase}
                </span>
              </div>
              <Link
                to={slugToRoute(activeContainerSpec.slug, locale)}
                className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-foreground hover:text-primary"
              >
                <span>{copy.viewManual}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      )}
        </HeatmapReveal>
      </div>
    </div>
  );
}
