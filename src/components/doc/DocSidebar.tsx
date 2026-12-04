import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  BookText,
  ChevronDown,
  ChevronRight,
  Compass,
  FileCode2,
  FolderTree,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { ProgressiveBlur } from '@/components/ui/progressive-blur';
import { Separator } from '@/components/ui/separator';
import { useApp } from '@/context/app-context';
import { normalizeSlug, slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { CppStandardFilter, DocBreadcrumb, NavMenu } from '@/types/content';

export interface StandardMeta {
  filter: CppStandardFilter;
  label: string;
  order: number;
  dotColor: string;
}

export const STANDARD_META_MAP: Record<CppStandardFilter, StandardMeta> = {
  all: { filter: 'all', label: '全部标准', order: 99, dotColor: '#097df6' },
  cxx98: { filter: 'cxx98', label: 'C++98', order: 1998, dotColor: '#64748b' },
  cxx11: { filter: 'cxx11', label: 'C++11', order: 2011, dotColor: '#0ea5e9' },
  cxx14: { filter: 'cxx14', label: 'C++14', order: 2014, dotColor: '#06b6d4' },
  cxx17: { filter: 'cxx17', label: 'C++17', order: 2017, dotColor: '#14b8a6' },
  cxx20: { filter: 'cxx20', label: 'C++20', order: 2020, dotColor: '#6366f1' },
  cxx23: { filter: 'cxx23', label: 'C++23', order: 2023, dotColor: '#10b981' },
  cxx26: { filter: 'cxx26', label: 'C++26', order: 2026, dotColor: '#a855f7' },
};

export function standardLabelToFilter(std: string): CppStandardFilter | null {
  const s = std.trim().toUpperCase();
  if (s === 'C++98' || s === 'C++03') return 'cxx98';
  if (s === 'C++11') return 'cxx11';
  if (s === 'C++14') return 'cxx14';
  if (s === 'C++17') return 'cxx17';
  if (s === 'C++20') return 'cxx20';
  if (s === 'C++23') return 'cxx23';
  if (s === 'C++26') return 'cxx26';
  return null;
}

export function isSinceNewerThanFilter(
  since: string | undefined,
  filter: CppStandardFilter,
): boolean {
  if (!since || filter === 'all') return false;
  const itemFilter = standardLabelToFilter(since);
  if (!itemFilter) return false;
  return STANDARD_META_MAP[itemFilter].order > STANDARD_META_MAP[filter].order;
}

export function getStandardPillClass(std: string, isUntil = false): string {
  if (isUntil) {
    return 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300';
  }
  const s = std.trim().toUpperCase();
  if (s.includes('C++26')) {
    return 'border-purple-500/30 bg-purple-500/12 text-purple-700 dark:text-purple-300';
  }
  if (s.includes('C++23') || s === 'C23') {
    return 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  }
  if (s.includes('C++20')) {
    return 'border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300';
  }
  if (s.includes('C++17') || s === 'C17' || s === 'C11') {
    return 'border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300';
  }
  if (s.includes('C++14')) {
    return 'border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300';
  }
  if (s.includes('C++11') || s === 'C99') {
    return 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300';
  }
  return 'border-border bg-secondary text-muted-foreground';
}

interface DomainLink {
  label: string;
  slug: string;
  since?: string;
  color: string;
}

const CPP_DOMAINS: DomainLink[] = [
  { label: '核心语言', slug: 'cpp/language', color: '#097df6' },
  { label: '标准库标头', slug: 'cpp/header', color: '#3b82f6' },
  { label: '容器库', slug: 'cpp/container', color: '#12aa4c' },
  { label: '算法库', slug: 'cpp/algorithm', color: '#fa7319' },
  { label: '范围库', slug: 'cpp/ranges', since: 'C++20', color: '#a22dff' },
  { label: '迭代器库', slug: 'cpp/iterator', color: '#06b6d4' },
  { label: '内存管理库', slug: 'cpp/memory', color: '#0ea5e9' },
  { label: '并发支持库', slug: 'cpp/thread', since: 'C++11', color: '#6366f1' },
  { label: '字符串库', slug: 'cpp/string', color: '#14b8a6' },
  { label: '输入输出与格式化', slug: 'cpp/io', color: '#ec4899' },
  { label: '数值计算库', slug: 'cpp/numeric', color: '#f97316' },
  { label: '日期与时间', slug: 'cpp/chrono', since: 'C++11', color: '#8b5cf6' },
  { label: '概念库', slug: 'cpp/concepts', since: 'C++20', color: '#7c3aed' },
  { label: '通用工具库', slug: 'cpp/utility', color: '#eab308' },
  { label: '编译器支持', slug: 'cpp/compiler_support', color: '#64748b' },
];

const C_DOMAINS: DomainLink[] = [
  { label: 'C 语言核心', slug: 'c/language', color: '#10b981' },
  { label: 'C 标准头文件', slug: 'c/header', color: '#14b8a6' },
  { label: '字符串与字节库', slug: 'c/string', color: '#0ea5e9' },
  { label: '输入输出支持', slug: 'c/io', color: '#097df6' },
  { label: '动态内存管理', slug: 'c/memory', color: '#6366f1' },
  { label: '算法与数值', slug: 'c/numeric', color: '#f97316' },
  { label: '并发线程支持', slug: 'c/thread', since: 'C11', color: '#8b5cf6' },
  { label: '编译器支持', slug: 'c/compiler_support', color: '#64748b' },
];

const QUICK_TOOLS = [
  { to: '/headers', label: '标头与容器', icon: Sparkles },
  { to: '/analytics', label: '标准洞察', icon: BarChart3 },
  { to: '/glossary', label: '双语术语', icon: BookText },
];

export interface DocSidebarProps {
  currentSlug: string;
  pageLang?: 'cpp' | 'c' | 'meta';
  activeMenuId?: string;
  breadcrumbs?: DocBreadcrumb[];
  mode?: 'rail' | 'drawer';
  onNavigate?: () => void;
}

export function DocSidebar({
  currentSlug,
  pageLang = 'cpp',
  activeMenuId,
  breadcrumbs = [],
  mode = 'rail',
  onNavigate,
}: DocSidebarProps) {
  const { navMenus, bookmarks, toggleBookmark, standardFilter } = useApp();
  const [tab, setTab] = useState<'context' | 'index'>('context');
  const [selectedMenuId, setSelectedMenuId] = useState<string | undefined>(activeMenuId);
  const [filter, setFilter] = useState('');
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [showTopBlur, setShowTopBlur] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  // Sync active menu when navigating to a new page
  useEffect(() => {
    setSelectedMenuId(activeMenuId);
    setCollapsed({});
    setFilter('');
  }, [currentSlug, activeMenuId]);

  // Distinct ancestor menus from breadcrumbs for quick context switching
  const menuLevels = useMemo(() => {
    if (!navMenus) return [];
    const seen = new Set<string>();
    const list: { menuId: string; label: string }[] = [];
    for (const crumb of breadcrumbs) {
      if (crumb.menuId && navMenus[crumb.menuId] && !seen.has(crumb.menuId)) {
        seen.add(crumb.menuId);
        list.push({ menuId: crumb.menuId, label: crumb.label });
      }
    }
    if (activeMenuId && navMenus[activeMenuId] && !seen.has(activeMenuId)) {
      list.push({ menuId: activeMenuId, label: navMenus[activeMenuId].title });
    }
    return list;
  }, [breadcrumbs, activeMenuId, navMenus]);

  const resolvedMenu: NavMenu | null = useMemo(() => {
    if (!navMenus) return null;
    if (selectedMenuId && navMenus[selectedMenuId]) return navMenus[selectedMenuId];
    if (activeMenuId && navMenus[activeMenuId]) return navMenus[activeMenuId];
    const fallbackId = pageLang === 'c' ? 'm1' : 'm52';
    return navMenus[fallbackId] ?? null;
  }, [navMenus, selectedMenuId, activeMenuId, pageLang]);

  const normalizedQuery = filter.trim().toLowerCase();

  // Filter sections for the current NavMenu
  const filteredSections = useMemo(() => {
    if (!resolvedMenu) return [];
    if (!normalizedQuery) {
      return resolvedMenu.sections.map((section, idx) => ({ section, idx }));
    }
    return resolvedMenu.sections
      .map((section, idx) => {
        const headingMatch = section.heading?.toLowerCase().includes(normalizedQuery);
        const items = headingMatch
          ? section.items
          : section.items.filter(
              (item) =>
                item.label.toLowerCase().includes(normalizedQuery) ||
                item.slug.toLowerCase().includes(normalizedQuery) ||
                item.since?.toLowerCase().includes(normalizedQuery),
            );
        return { section: { ...section, items }, idx };
      })
      .filter(({ section }) => section.items.length > 0);
  }, [resolvedMenu, normalizedQuery]);

  const totalMatches = useMemo(
    () => filteredSections.reduce((acc, s) => acc + s.section.items.length, 0),
    [filteredSections],
  );

  // Filter items for the "全站索引" tab
  const filteredBookmarks = useMemo(() => {
    if (!normalizedQuery) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(normalizedQuery) ||
        b.slug.toLowerCase().includes(normalizedQuery) ||
        b.header?.toLowerCase().includes(normalizedQuery),
    );
  }, [bookmarks, normalizedQuery]);

  const filteredCppDomains = useMemo(() => {
    if (!normalizedQuery) return CPP_DOMAINS;
    return CPP_DOMAINS.filter(
      (d) =>
        d.label.toLowerCase().includes(normalizedQuery) ||
        d.slug.toLowerCase().includes(normalizedQuery) ||
        d.since?.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredCDomains = useMemo(() => {
    if (!normalizedQuery) return C_DOMAINS;
    return C_DOMAINS.filter(
      (d) =>
        d.label.toLowerCase().includes(normalizedQuery) ||
        d.slug.toLowerCase().includes(normalizedQuery) ||
        d.since?.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  // Auto-scroll active item into view inside the sidebar without moving outer window scroll
  useEffect(() => {
    if (tab !== 'context' || normalizedQuery) return;
    const container = scrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>('[data-active-nav="true"]');
    if (!activeEl) return;

    const cRect = container.getBoundingClientRect();
    const eRect = activeEl.getBoundingClientRect();
    if (eRect.top < cRect.top + 24 || eRect.bottom > cRect.bottom - 52) {
      const targetTop =
        container.scrollTop + (eRect.top - cRect.top) - Math.max(40, container.clientHeight * 0.3);
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [currentSlug, resolvedMenu?.id, tab, normalizedQuery]);

  const toggleSection = (idx: number) => {
    setCollapsed((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const innerContent = (
    <div
      className={cn(
        'flex flex-col overflow-hidden',
        mode === 'rail'
          ? 'sticky top-[4.5rem] h-[calc(100vh-5.5rem)] rounded-2xl border border-border/80 bg-card/75 shadow-2xs backdrop-blur-sm'
          : 'h-full bg-background',
      )}
    >
      {/* Top tab switch */}
      <div className="border-b border-border/70 p-2.5">
        <div
          className="grid grid-cols-2 gap-1 rounded-xl bg-muted/80 p-1"
          role="tablist"
          aria-label="侧边栏视图切换"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'context'}
            onClick={() => setTab('context')}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-all',
              tab === 'context'
                ? 'bg-card text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FolderTree className="h-3.5 w-3.5 text-primary" />
            <span>当前目录</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'index'}
            onClick={() => setTab('index')}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-all',
              tab === 'index'
                ? 'bg-card text-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Compass className="h-3.5 w-3.5 text-primary" />
            <span>全站索引</span>
            {bookmarks.length > 0 && (
              <span className="rounded-full bg-primary/12 px-1.5 font-mono text-[10px] font-semibold text-primary">
                {bookmarks.length}
              </span>
            )}
          </button>
        </div>

        {/* Inline menu filter input */}
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={
              tab === 'context'
                ? `筛选 ${resolvedMenu?.title ?? '目录'} 成员…`
                : '筛选收藏与主题域…'
            }
            aria-label="筛选侧边栏目录"
            className="h-8 w-full rounded-lg border border-border/80 bg-background/80 pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter('')}
              aria-label="清除筛选"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Breadcrumb level quick switcher inside 当前目录 */}
        {tab === 'context' && menuLevels.length > 1 && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {menuLevels.map((lvl) => {
              const isCurrent = lvl.menuId === resolvedMenu?.id;
              return (
                <button
                  key={lvl.menuId}
                  type="button"
                  onClick={() => {
                    setSelectedMenuId(lvl.menuId);
                    setCollapsed({});
                  }}
                  className={cn(
                    'max-w-full cursor-pointer truncate rounded-md border px-1.5 py-0.5 text-[11px] transition-colors',
                    isCurrent
                      ? 'border-primary/35 bg-primary/10 font-medium text-primary'
                      : 'border-transparent bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground',
                  )}
                  title={`切换到 ${lvl.label} 目录`}
                >
                  {lvl.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable body with Magic UI ProgressiveBlur */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {showTopBlur && (
          <ProgressiveBlur
            position="top"
            height="24px"
            blurLevels={[0.5, 1, 2, 4, 6, 8]}
          />
        )}

        <div
          ref={scrollRef}
          onScroll={(e) => setShowTopBlur(e.currentTarget.scrollTop > 8)}
          className="h-full overflow-y-auto px-2 py-2.5 pb-14 [scrollbar-width:thin]"
        >
          {tab === 'context' ? (
            !navMenus ? (
              <div className="space-y-2 px-1.5 py-2">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-7 animate-pulse rounded-lg bg-muted/80"
                    style={{ width: `${68 + ((i * 19) % 30)}%` }}
                  />
                ))}
              </div>
            ) : !resolvedMenu ? (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                当前条目暂无上下文目录
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between px-2">
                  <span className="truncate font-mono text-xs font-semibold text-foreground">
                    {resolvedMenu.title}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                    {normalizedQuery ? `${totalMatches} 项匹配` : `${totalMatches} 项`}
                  </span>
                </div>

                {filteredSections.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border/80 px-3 py-6 text-center text-xs text-muted-foreground">
                    未找到包含「{filter}」的目录项
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredSections.map(({ section, idx }) => {
                      const isCollapsed = !normalizedQuery && Boolean(collapsed[idx]);
                      return (
                        <div key={`${resolvedMenu.id}-sec-${idx}`}>
                          {section.heading && (
                            <button
                              type="button"
                              onClick={() => toggleSection(idx)}
                              className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                            >
                              <span className="flex items-center gap-1 truncate">
                                {isCollapsed ? (
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span className="truncate">{section.heading}</span>
                              </span>
                              <span className="font-mono text-[10px] opacity-70">
                                {section.items.length}
                              </span>
                            </button>
                          )}

                          {!isCollapsed && (
                            <ul className={cn('space-y-0.5', section.heading && 'mt-0.5')}>
                              {section.items.map((item, itemIdx) => {
                                const itemSlug = normalizeSlug(item.slug);
                                const isActive = itemSlug === currentSlug;
                                const isDimmed = isSinceNewerThanFilter(
                                  item.since,
                                  standardFilter,
                                );

                                return (
                                  <li key={`${idx}-${itemIdx}-${item.slug}`}>
                                    <Link
                                      to={slugToRoute(itemSlug)}
                                      onClick={onNavigate}
                                      data-active-nav={isActive ? 'true' : undefined}
                                      title={item.label}
                                      className={cn(
                                        'group relative flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                                        isActive
                                          ? 'bg-accent font-semibold text-accent-foreground'
                                          : 'text-muted-foreground hover:bg-secondary/80 hover:text-foreground',
                                        isDimmed && !isActive && 'opacity-45 hover:opacity-100',
                                      )}
                                    >
                                      {isActive && (
                                        <span className="absolute top-1.5 bottom-1.5 left-0.5 w-0.5 rounded-full bg-primary" />
                                      )}
                                      <span
                                        className={cn(
                                          'min-w-0 truncate',
                                          /[a-zA-Z_:]/.test(item.label) && 'font-mono text-[11.5px]',
                                        )}
                                      >
                                        {item.label}
                                      </span>
                                      {(item.since || item.until) && (
                                        <span className="flex shrink-0 items-center gap-1">
                                          {item.since && (
                                            <span
                                              className={cn(
                                                'rounded-full border px-1.5 py-0 font-mono text-[9.5px] leading-4 font-medium',
                                                getStandardPillClass(item.since),
                                              )}
                                            >
                                              {item.since}
                                            </span>
                                          )}
                                          {item.until && (
                                            <span
                                              className={cn(
                                                'rounded-full border px-1.5 py-0 font-mono text-[9.5px] leading-4 font-medium',
                                                getStandardPillClass(item.until, true),
                                              )}
                                            >
                                              -{item.until}
                                            </span>
                                          )}
                                        </span>
                                      )}
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {/* Bookmarks section */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-foreground">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                    <span>我的收藏</span>
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {filteredBookmarks.length}
                  </span>
                </div>

                {filteredBookmarks.length === 0 ? (
                  <div className="mx-1 rounded-xl border border-dashed border-border/80 bg-muted/30 px-3 py-3 text-[11px] leading-relaxed text-muted-foreground">
                    {bookmarks.length === 0
                      ? '暂无收藏条目。在任意文档顶部点击「收藏」星标即可固定在此处。'
                      : `没有匹配「${filter}」的收藏。`}
                  </div>
                ) : (
                  <ul className="space-y-0.5">
                    {filteredBookmarks.map((bm) => {
                      const bmSlug = normalizeSlug(bm.slug);
                      const isActive = bmSlug === currentSlug;
                      return (
                        <li key={bm.slug} className="group flex items-center gap-1">
                          <Link
                            to={slugToRoute(bmSlug)}
                            onClick={onNavigate}
                            title={bm.title}
                            className={cn(
                              'flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-accent font-semibold text-accent-foreground'
                                : 'text-foreground/90 hover:bg-secondary/80',
                            )}
                          >
                            <span className="truncate font-mono text-[11.5px]">{bm.title}</span>
                            {bm.header && (
                              <span className="shrink-0 rounded bg-secondary px-1 font-mono text-[9.5px] text-muted-foreground">
                                {bm.header}
                              </span>
                            )}
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              toggleBookmark({
                                slug: bm.slug,
                                title: bm.title,
                                header: bm.header,
                              })
                            }
                            aria-label={`取消收藏 ${bm.title}`}
                            title="取消收藏"
                            className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-secondary hover:text-foreground group-hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <Separator />

              {/* C++ Domains */}
              {filteredCppDomains.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <Link
                      to="/doc/cpp"
                      onClick={onNavigate}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-foreground hover:text-primary"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-primary" />
                      <span>C++ 核心领域</span>
                    </Link>
                    <Link
                      to="/doc/cpp"
                      onClick={onNavigate}
                      className="text-[10px] text-muted-foreground hover:text-primary"
                    >
                      总览
                    </Link>
                  </div>
                  <ul className="space-y-0.5">
                    {filteredCppDomains.map((d) => {
                      const isActive = currentSlug === d.slug || currentSlug.startsWith(`${d.slug}/`);
                      return (
                        <li key={d.slug}>
                          <Link
                            to={slugToRoute(d.slug)}
                            onClick={onNavigate}
                            className={cn(
                              'flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-accent font-semibold text-accent-foreground'
                                : 'text-muted-foreground hover:bg-secondary/80 hover:text-foreground',
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: d.color }}
                              />
                              <span className="truncate">{d.label}</span>
                            </span>
                            {d.since && (
                              <span
                                className={cn(
                                  'shrink-0 rounded-full border px-1.5 font-mono text-[9.5px] leading-4 font-medium',
                                  getStandardPillClass(d.since),
                                )}
                              >
                                {d.since}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* C Domains */}
              {filteredCDomains.length > 0 && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <Link
                      to="/doc/c"
                      onClick={onNavigate}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-foreground hover:text-primary"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>C 语言参考</span>
                    </Link>
                    <Link
                      to="/doc/c"
                      onClick={onNavigate}
                      className="text-[10px] text-muted-foreground hover:text-primary"
                    >
                      总览
                    </Link>
                  </div>
                  <ul className="space-y-0.5">
                    {filteredCDomains.map((d) => {
                      const isActive = currentSlug === d.slug || currentSlug.startsWith(`${d.slug}/`);
                      return (
                        <li key={d.slug}>
                          <Link
                            to={slugToRoute(d.slug)}
                            onClick={onNavigate}
                            className={cn(
                              'flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-accent font-semibold text-accent-foreground'
                                : 'text-muted-foreground hover:bg-secondary/80 hover:text-foreground',
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: d.color }}
                              />
                              <span className="truncate">{d.label}</span>
                            </span>
                            {d.since && (
                              <span
                                className={cn(
                                  'shrink-0 rounded-full border px-1.5 font-mono text-[9.5px] leading-4 font-medium',
                                  getStandardPillClass(d.since),
                                )}
                              >
                                {d.since}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {!normalizedQuery && (
                <>
                  <Separator />
                  <div>
                    <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wide text-muted-foreground">
                      专题视图
                    </div>
                    <ul className="space-y-0.5">
                      {QUICK_TOOLS.map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <li key={tool.to}>
                            <Link
                              to={tool.to}
                              onClick={onNavigate}
                              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground"
                            >
                              <Icon className="h-3.5 w-3.5 text-primary" />
                              <span>{tool.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <ProgressiveBlur
          position="bottom"
          height="44px"
          blurLevels={[0.5, 1, 2, 4, 8, 12]}
        />
      </div>
    </div>
  );

  if (mode === 'drawer') {
    return innerContent;
  }

  return (
    <aside
      className="sticky top-[4.5rem] hidden shrink-0 self-start lg:block lg:w-64 xl:w-72"
      aria-label="文档目录侧边栏"
    >
      {innerContent}
    </aside>
  );
}
