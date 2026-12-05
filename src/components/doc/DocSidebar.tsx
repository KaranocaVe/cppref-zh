import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { ProgressiveBlur } from '@/components/ui/progressive-blur';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { localePath, normalizeSlug, slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { CppStandardFilter, DocBreadcrumb, NavMenu, SiteLocale } from '@/types/content';

export interface StandardMeta {
  filter: CppStandardFilter;
  label: string;
  order: number;
  dotColor: string;
}

export const STANDARD_META_MAP: Record<CppStandardFilter, StandardMeta> = {
  all: { filter: 'all', label: '全部标准', order: 99, dotColor: '#71717a' },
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
    return 'border-rose-500/25 bg-rose-500/8 text-rose-700 dark:text-rose-300';
  }
  const s = std.trim().toUpperCase();
  if (s.includes('C++26')) {
    return 'border-purple-500/25 bg-purple-500/8 text-purple-700 dark:text-purple-300';
  }
  if (s.includes('C++23') || s === 'C23') {
    return 'border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300';
  }
  if (s.includes('C++20')) {
    return 'border-indigo-500/25 bg-indigo-500/8 text-indigo-700 dark:text-indigo-300';
  }
  if (s.includes('C++17') || s === 'C17' || s === 'C11') {
    return 'border-teal-500/25 bg-teal-500/8 text-teal-700 dark:text-teal-300';
  }
  if (s.includes('C++14')) {
    return 'border-cyan-500/25 bg-cyan-500/8 text-cyan-700 dark:text-cyan-300';
  }
  if (s.includes('C++11') || s === 'C99') {
    return 'border-sky-500/25 bg-sky-500/8 text-sky-700 dark:text-sky-300';
  }
  return 'border-border bg-secondary/60 text-muted-foreground';
}

function splitAtTopLevel(str: string, needle: string): string[] {
  const parts: string[] = [];
  let parenDepth = 0;
  let lastIdx = 0;
  let i = 0;
  while (i <= str.length - needle.length) {
    const ch = str[i];
    if (ch === '(') {
      parenDepth++;
      i++;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      i++;
      continue;
    }
    if (parenDepth === 0 && str.startsWith(needle, i)) {
      parts.push(str.slice(lastIdx, i));
      i += needle.length;
      lastIdx = i;
      continue;
    }
    i++;
  }
  parts.push(str.slice(lastIdx));
  return parts;
}

/**
 * Splits concatenated cppreference navigation labels cleanly:
 * - "vector::beginvector::cbegin" -> "vector::begin / cbegin"
 * - "shared_ptr::operator*shared_ptr::operator->" -> "shared_ptr::operator* / operator->"
 * - "operator==operator<=>" -> "operator== / operator<=>"
 * - "erase(std::vector)erase_if(std::vector)" -> "erase(std::vector) / erase_if(std::vector)"
 */
export function formatNavLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return label;

  // 1. Repeated leading "<prefix>::" (up to 3 qualifier segments, preferring longest repeating)
  const segRe = /^([A-Za-z_]\w*(?:<[^<>]*>)?::)/;
  const candidates: string[] = [];
  let cursor = 0;
  for (let depth = 0; depth < 3; depth++) {
    const m = trimmed.slice(cursor).match(segRe);
    if (!m) break;
    cursor += m[1].length;
    candidates.push(trimmed.slice(0, cursor));
  }

  for (let c = candidates.length - 1; c >= 0; c--) {
    const prefix = candidates[c];
    const parts = splitAtTopLevel(trimmed, prefix);
    if (parts.length > 2 && parts[0] === '') {
      const cleaned = parts
        .slice(1)
        .map((p) => p.replace(/^\s*\/\s*|\s*\/\s*$/g, '').trim())
        .filter((p) => p.length > 0);
      if (cleaned.length > 1) {
        return `${prefix}${cleaned.join(' / ')}`;
      }
    }
  }

  // 2. Repeated standalone "operator..." at top level
  if (/^operator(?:\s|[^A-Za-z0-9_])/.test(trimmed)) {
    const parts: string[] = [];
    let parenDepth = 0;
    let lastIdx = 0;
    for (let i = 1; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === '(') {
        parenDepth++;
      } else if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
      } else if (
        parenDepth === 0 &&
        trimmed.startsWith('operator', i) &&
        i + 8 < trimmed.length &&
        /[\s\W]/.test(trimmed[i + 8]) &&
        trimmed[i + 8] !== '_'
      ) {
        parts.push(trimmed.slice(lastIdx, i));
        lastIdx = i;
      }
    }
    parts.push(trimmed.slice(lastIdx));
    if (parts.length > 1 && parts.every((p) => p.trim().length > 0)) {
      return parts.map((p) => p.trim()).join(' / ');
    }
  }

  // 3. Concatenated function signatures e.g. erase(std::vector)erase_if(std::vector)
  if (/\)[A-Za-z_]/.test(trimmed)) {
    const fnParts = trimmed.split(/(?<=\))(?=[A-Za-z_])/);
    if (fnParts.length > 1 && fnParts.every((p) => p.trim().length > 0)) {
      return fnParts.map((p) => p.trim()).join(' / ');
    }
  }

  return trimmed;
}

interface DomainLink {
  label: string;
  enLabel: string;
  slug: string;
  since?: string;
}

const CPP_DOMAINS: DomainLink[] = [
  { label: '核心语言', enLabel: 'Core Language', slug: 'cpp/language' },
  { label: '标准库标头', enLabel: 'Headers', slug: 'cpp/header' },
  { label: '容器库', enLabel: 'Containers', slug: 'cpp/container' },
  { label: '算法库', enLabel: 'Algorithms', slug: 'cpp/algorithm' },
  { label: '范围库', enLabel: 'Ranges', slug: 'cpp/ranges', since: 'C++20' },
  { label: '迭代器库', enLabel: 'Iterators', slug: 'cpp/iterator' },
  { label: '内存管理库', enLabel: 'Memory', slug: 'cpp/memory' },
  { label: '并发支持库', enLabel: 'Concurrency', slug: 'cpp/thread', since: 'C++11' },
  { label: '字符串库', enLabel: 'Strings', slug: 'cpp/string' },
  { label: '输入输出与格式化', enLabel: 'I/O & Format', slug: 'cpp/io' },
  { label: '数值计算库', enLabel: 'Numerics', slug: 'cpp/numeric' },
  { label: '日期与时间', enLabel: 'Date & Time', slug: 'cpp/chrono', since: 'C++11' },
  { label: '概念库', enLabel: 'Concepts', slug: 'cpp/concepts', since: 'C++20' },
  { label: '通用工具库', enLabel: 'Utilities', slug: 'cpp/utility' },
  { label: '编译器支持', enLabel: 'Compiler Support', slug: 'cpp/compiler_support' },
];

const C_DOMAINS: DomainLink[] = [
  { label: 'C 语言核心', enLabel: 'C Core Language', slug: 'c/language' },
  { label: 'C 标准头文件', enLabel: 'C Headers', slug: 'c/header' },
  { label: '字符串与字节库', enLabel: 'Strings', slug: 'c/string' },
  { label: '输入输出支持', enLabel: 'Input / Output', slug: 'c/io' },
  { label: '动态内存管理', enLabel: 'Memory', slug: 'c/memory' },
  { label: '算法与数值', enLabel: 'Numerics', slug: 'c/numeric' },
  { label: '并发线程支持', enLabel: 'Concurrency', slug: 'c/thread', since: 'C11' },
  { label: '编译器支持', enLabel: 'Compiler Support', slug: 'c/compiler_support' },
];

export interface DocSidebarProps {
  currentSlug: string;
  pageLang?: 'cpp' | 'c' | 'meta';
  activeMenuId?: string;
  menuLocale?: SiteLocale;
  breadcrumbs?: DocBreadcrumb[];
  mode?: 'rail' | 'drawer';
  onNavigate?: () => void;
}

export function DocSidebar({
  currentSlug,
  pageLang = 'cpp',
  activeMenuId,
  menuLocale,
  breadcrumbs = [],
  mode = 'rail',
  onNavigate,
}: DocSidebarProps) {
  const { locale, navMenusByLocale, bookmarks, toggleBookmark, standardFilter } = useApp();
  const copy = UI_COPY[locale].doc.sidebar;
  const effectiveMenuLocale = menuLocale ?? locale;
  const navMenus = navMenusByLocale[effectiveMenuLocale];

  const quickTools = useMemo(
    () => [
      { to: localePath('/headers', locale), label: copy.toolHeaders },
      { to: localePath('/analytics', locale), label: copy.toolAnalytics },
      { to: localePath('/glossary', locale), label: copy.toolGlossary },
    ],
    [locale, copy.toolHeaders, copy.toolAnalytics, copy.toolGlossary],
  );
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
    const raw =
      (selectedMenuId && navMenus[selectedMenuId]) ||
      (activeMenuId && navMenus[activeMenuId]) ||
      navMenus[pageLang === 'c' ? 'm1' : 'm52'] ||
      null;
    if (!raw) return null;

    // Deduplicate nested cppreference sub-tables: parent sections (e.g. 成员函数)
    // often include copies of items that belong to subsequent specific sub-sections
    // (e.g. 元素访问 / 迭代器 / 容量 / 修改器) as well as their section-anchor headers.
    const subHeadings = new Set(raw.sections.map((s) => s.heading).filter(Boolean));
    const laterItemKeys = new Set<string>();
    const dedupedSections: NavMenu['sections'] = [];

    for (let i = raw.sections.length - 1; i >= 0; i--) {
      const sec = raw.sections[i];
      const seenInSec = new Set<string>();
      const kept: NavMenu['sections'][number]['items'] = [];
      for (const item of sec.items) {
        const normSlug = normalizeSlug(item.slug);
        const key = `${normSlug}::${item.label}`;
        if (laterItemKeys.has(key) || seenInSec.has(key)) continue;
        if (subHeadings.has(item.label) && item.label !== sec.heading) continue;
        seenInSec.add(key);
        kept.push(item);
      }
      for (const item of kept) {
        laterItemKeys.add(`${normalizeSlug(item.slug)}::${item.label}`);
      }
      if (kept.length > 0) {
        dedupedSections.unshift({ ...sec, items: kept });
      }
    }

    return { ...raw, sections: dedupedSections };
  }, [navMenus, selectedMenuId, activeMenuId, pageLang]);

  // Track slug frequency so in-page anchor groups sharing a page slug don't all light up active at once
  const menuSlugCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!resolvedMenu) return counts;
    for (const sec of resolvedMenu.sections) {
      for (const item of sec.items) {
        const s = normalizeSlug(item.slug);
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
    return counts;
  }, [resolvedMenu]);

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
                formatNavLabel(item.label).toLowerCase().includes(normalizedQuery) ||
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

  // Filter items for the "全站" tab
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
        d.enLabel.toLowerCase().includes(normalizedQuery) ||
        d.slug.toLowerCase().includes(normalizedQuery) ||
        d.since?.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredCDomains = useMemo(() => {
    if (!normalizedQuery) return C_DOMAINS;
    return C_DOMAINS.filter(
      (d) =>
        d.label.toLowerCase().includes(normalizedQuery) ||
        d.enLabel.toLowerCase().includes(normalizedQuery) ||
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
    if (eRect.top < cRect.top + 24 || eRect.bottom > cRect.bottom - 48) {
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
          ? 'sticky top-[68px] h-[calc(100vh-5.25rem)] border-r border-border/60 pr-3'
          : 'h-full bg-background',
      )}
    >
      {/* Top quiet inline tabs + compact filter */}
      <div className={cn('pb-3', mode === 'drawer' && 'px-3.5 pt-2.5')}>
        <div
          className="flex items-center gap-4 border-b border-border/60"
          role="tablist"
          aria-label={copy.tabsAria}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'context'}
            onClick={() => setTab('context')}
            className={cn(
              'relative cursor-pointer pb-2 text-xs transition-colors',
              tab === 'context'
                ? 'font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {copy.contextTab}
            {tab === 'context' && (
              <span className="absolute inset-x-0 -bottom-px h-[1.5px] bg-foreground" />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'index'}
            onClick={() => setTab('index')}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-1.5 pb-2 text-xs transition-colors',
              tab === 'index'
                ? 'font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span>{copy.indexTab}</span>
            {bookmarks.length > 0 && (
              <span className="font-mono text-[10px] text-muted-foreground">
                {bookmarks.length}
              </span>
            )}
            {tab === 'index' && (
              <span className="absolute inset-x-0 -bottom-px h-[1.5px] bg-foreground" />
            )}
          </button>
        </div>

        {/* Compact hairline filter input */}
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={copy.filterPlaceholder}
            aria-label={copy.filterAria}
            className="h-8 w-full rounded-md border border-border/70 bg-transparent pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground/75 transition-colors focus:border-foreground/30 focus:outline-none"
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter('')}
              aria-label={copy.clearFilter}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Ancestor context level switcher */}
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
                    'max-w-full cursor-pointer truncate rounded px-1.5 py-0.5 text-[11px] transition-colors',
                    isCurrent
                      ? 'bg-secondary font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                  title={copy.switchMenuTitle(lvl.label)}
                >
                  {lvl.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Scrollable navigation list with Magic UI ProgressiveBlur */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {showTopBlur && (
          <ProgressiveBlur
            position="top"
            height="20px"
            blurLevels={[0.5, 1, 2, 4, 6, 8]}
          />
        )}

        <div
          ref={scrollRef}
          onScroll={(e) => setShowTopBlur(e.currentTarget.scrollTop > 8)}
          className={cn(
            'h-full overflow-y-auto pt-0.5 pb-12 [scrollbar-width:thin]',
            mode === 'drawer' ? 'px-3.5' : 'pr-1',
          )}
        >
          {tab === 'context' ? (
            !navMenus ? (
              <div className="space-y-2 py-1">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-6 animate-pulse rounded bg-muted/70"
                    style={{ width: `${65 + ((i * 19) % 30)}%` }}
                  />
                ))}
              </div>
            ) : !resolvedMenu ? (
              <p className="py-6 text-xs text-muted-foreground">{copy.noContextMenu}</p>
            ) : (
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-2 px-2">
                  <span className="truncate font-mono text-xs font-medium text-foreground">
                    {resolvedMenu.title}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground/80">
                    {normalizedQuery ? copy.matches(totalMatches) : `${totalMatches}`}
                  </span>
                </div>

                {filteredSections.length === 0 ? (
                  <p className="px-2 py-4 text-xs text-muted-foreground">
                    {copy.noMatch(filter)}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredSections.map(({ section, idx }) => {
                      const isCollapsed = !normalizedQuery && Boolean(collapsed[idx]);
                      return (
                        <div key={`${resolvedMenu.id}-sec-${idx}`}>
                          {section.heading && (
                            <button
                              type="button"
                              onClick={() => toggleSection(idx)}
                              className="flex w-full cursor-pointer items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                            >
                              <span className="flex min-w-0 items-center gap-1">
                                {isCollapsed ? (
                                  <ChevronRight className="h-3 w-3 shrink-0 opacity-70" />
                                ) : (
                                  <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
                                )}
                                <span className="truncate">{section.heading}</span>
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground/60">
                                {section.items.length}
                              </span>
                            </button>
                          )}

                          {!isCollapsed && (
                            <ul className={cn('space-y-0.5', section.heading && 'mt-0.5')}>
                              {section.items.map((item, itemIdx) => {
                                const itemSlug = normalizeSlug(item.slug);
                                const isActive =
                                  itemSlug === currentSlug &&
                                  (menuSlugCounts.get(itemSlug) ?? 0) === 1;
                                const isDimmed = isSinceNewerThanFilter(
                                  item.since,
                                  standardFilter,
                                );
                                const displayLabel = formatNavLabel(item.label);

                                return (
                                  <li key={`${idx}-${itemIdx}-${item.slug}`}>
                                    <Link
                                      to={slugToRoute(itemSlug, locale)}
                                      onClick={onNavigate}
                                      data-active-nav={isActive ? 'true' : undefined}
                                      title={displayLabel}
                                      className={cn(
                                        'group relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                                        isActive
                                          ? 'bg-secondary font-medium text-foreground'
                                          : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                                        isDimmed && !isActive && 'opacity-40 hover:opacity-100',
                                      )}
                                    >
                                      {isActive && (
                                        <span
                                          className="absolute top-1 bottom-1 left-0 w-[2px] rounded-full bg-foreground"
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span
                                        className={cn(
                                          'min-w-0 truncate',
                                          /[a-zA-Z_:]/.test(displayLabel) &&
                                            'font-mono text-[11.5px]',
                                        )}
                                      >
                                        {displayLabel}
                                      </span>
                                      {(item.since || item.until) && (
                                        <span className="flex shrink-0 items-center gap-1 font-mono text-[10px]">
                                          {item.since && (
                                            <span className="text-muted-foreground/75">
                                              {item.since}
                                            </span>
                                          )}
                                          {item.until && (
                                            <span className="text-rose-600/80 dark:text-rose-400/80">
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
            <div className="space-y-5">
              {/* Bookmarks */}
              <div>
                <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-medium text-muted-foreground">
                  <span>{copy.myBookmarks}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    {filteredBookmarks.length}
                  </span>
                </div>

                {filteredBookmarks.length === 0 ? (
                  <p className="px-2 py-1 text-xs leading-relaxed text-muted-foreground/75">
                    {bookmarks.length === 0
                      ? copy.noBookmarks
                      : copy.noMatchingBookmarks(filter)}
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {filteredBookmarks.map((bm) => {
                      const bmSlug = normalizeSlug(bm.slug);
                      const isActive = bmSlug === currentSlug;
                      return (
                        <li key={bm.slug} className="group flex items-center gap-1">
                          <Link
                            to={slugToRoute(bmSlug, locale)}
                            onClick={onNavigate}
                            title={bm.title}
                            className={cn(
                              'relative flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-secondary font-medium text-foreground'
                                : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                            )}
                          >
                            {isActive && (
                              <span
                                className="absolute top-1 bottom-1 left-0 w-[2px] rounded-full bg-foreground"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate font-mono text-[11.5px]">{bm.title}</span>
                            {bm.header && (
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground/70">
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
                            aria-label={copy.removeBookmark(bm.title)}
                            title={copy.removeBookmarkTitle}
                            className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground opacity-65 transition-opacity hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* C++ Domains */}
              {filteredCppDomains.length > 0 && (
                <div className="border-t border-border/60 pt-4">
                  <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-medium text-muted-foreground">
                    <span>{copy.cppDomains}</span>
                    <Link
                      to={slugToRoute('cpp', locale)}
                      onClick={onNavigate}
                      className="text-[11px] text-muted-foreground/80 transition-colors hover:text-foreground"
                    >
                      {copy.overview}
                    </Link>
                  </div>
                  <ul className="space-y-0.5">
                    {filteredCppDomains.map((d) => {
                      const isActive =
                        currentSlug === d.slug || currentSlug.startsWith(`${d.slug}/`);
                      return (
                        <li key={d.slug}>
                          <Link
                            to={slugToRoute(d.slug, locale)}
                            onClick={onNavigate}
                            className={cn(
                              'relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-secondary font-medium text-foreground'
                                : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                            )}
                          >
                            {isActive && (
                              <span
                                className="absolute top-1 bottom-1 left-0 w-[2px] rounded-full bg-foreground"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">
                              {locale === 'en' ? d.enLabel : d.label}
                            </span>
                            {d.since && (
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground/75">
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
                <div className="border-t border-border/60 pt-4">
                  <div className="mb-1 flex items-center justify-between px-2 text-[11px] font-medium text-muted-foreground">
                    <span>{copy.cDomains}</span>
                    <Link
                      to={slugToRoute('c', locale)}
                      onClick={onNavigate}
                      className="text-[11px] text-muted-foreground/80 transition-colors hover:text-foreground"
                    >
                      {copy.overview}
                    </Link>
                  </div>
                  <ul className="space-y-0.5">
                    {filteredCDomains.map((d) => {
                      const isActive =
                        currentSlug === d.slug || currentSlug.startsWith(`${d.slug}/`);
                      return (
                        <li key={d.slug}>
                          <Link
                            to={slugToRoute(d.slug, locale)}
                            onClick={onNavigate}
                            className={cn(
                              'relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                              isActive
                                ? 'bg-secondary font-medium text-foreground'
                                : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                            )}
                          >
                            {isActive && (
                              <span
                                className="absolute top-1 bottom-1 left-0 w-[2px] rounded-full bg-foreground"
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">
                              {locale === 'en' ? d.enLabel : d.label}
                            </span>
                            {d.since && (
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground/75">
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
                <div className="border-t border-border/60 pt-4">
                  <div className="mb-1 px-2 text-[11px] font-medium text-muted-foreground">
                    {copy.toolsHeading}
                  </div>
                  <ul className="space-y-0.5">
                    {quickTools.map((tool) => (
                      <li key={tool.to}>
                        <Link
                          to={tool.to}
                          onClick={onNavigate}
                          className="block rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                        >
                          {tool.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <ProgressiveBlur
          position="bottom"
          height="36px"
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
      className="sticky top-[68px] hidden shrink-0 self-start lg:block lg:w-60 xl:w-64"
      aria-label="文档目录侧边栏"
    >
      {innerContent}
    </aside>
  );
}
