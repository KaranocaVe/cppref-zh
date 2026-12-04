import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  FileWarning,
  PanelLeft,
  Search,
  X,
} from 'lucide-react';
import { HeatmapReveal } from '@/components/canvasui/HeatmapReveal';
import { DocArticleBody } from '@/components/doc/DocArticleBody';
import { DocDiagramModal, type DiagramInfo } from '@/components/doc/DocDiagramModal';
import { DocReadingDock } from '@/components/doc/DocReadingDock';
import {
  DocSidebar,
  STANDARD_META_MAP,
  formatNavLabel,
  standardLabelToFilter,
} from '@/components/doc/DocSidebar';
import { DocToc } from '@/components/doc/DocToc';
import { Button } from '@/components/ui/button';
import { ScrollProgress } from '@/components/ui/scroll-progress';
import { useApp } from '@/context/app-context';
import { normalizeSlug, slugToAssetPath, slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { DocPage as DocPageData } from '@/types/content';

const PAGE_CACHE_LIMIT = 30;
const pageLruCache = new Map<string, DocPageData>();

function getCachedPage(slug: string): DocPageData | undefined {
  const hit = pageLruCache.get(slug);
  if (!hit) return undefined;
  // Refresh LRU recency
  pageLruCache.delete(slug);
  pageLruCache.set(slug, hit);
  return hit;
}

function setCachedPage(slug: string, data: DocPageData) {
  if (pageLruCache.has(slug)) {
    pageLruCache.delete(slug);
  }
  pageLruCache.set(slug, data);
  if (pageLruCache.size > PAGE_CACHE_LIMIT) {
    const oldestKey = pageLruCache.keys().next().value;
    if (oldestKey !== undefined) {
      pageLruCache.delete(oldestKey);
    }
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function ArticleSkeleton() {
  return (
    <div className="space-y-6 py-1" aria-busy="true" aria-label="正在加载文档">
      <div className="space-y-3">
        <div className="h-3.5 w-48 rounded bg-muted/75" />
        <div className="h-8 w-72 max-w-full rounded bg-muted/85" />
        <div className="flex flex-wrap gap-2">
          <div className="h-6 w-28 rounded bg-muted/70" />
          <div className="h-6 w-14 rounded bg-muted/65" />
          <div className="h-6 w-14 rounded bg-muted/65" />
        </div>
      </div>
      <div className="border-t border-border/60 pt-6">
        <div className="space-y-2.5">
          <div className="h-4 w-3/4 rounded bg-muted/75" />
          <div className="h-4 w-5/6 rounded bg-muted/70" />
          <div className="h-4 w-2/3 rounded bg-muted/65" />
        </div>
      </div>
      <div className="space-y-2.5 pt-2">
        <div className="h-4 w-full rounded bg-muted/70" />
        <div className="h-4 w-11/12 rounded bg-muted/70" />
        <div className="h-4 w-4/5 rounded bg-muted/65" />
      </div>
      <div className="rounded-lg border border-border/60 p-4">
        <div className="space-y-2.5">
          <div className="h-4 w-1/3 rounded bg-muted/80" />
          <div className="h-4 w-full rounded bg-muted/65" />
          <div className="h-4 w-5/6 rounded bg-muted/65" />
          <div className="h-4 w-2/3 rounded bg-muted/60" />
        </div>
      </div>
    </div>
  );
}

export function DocPage() {
  const { '*': rawSlug } = useParams();
  const location = useLocation();
  const slug = normalizeSlug(rawSlug || 'cpp');

  const {
    isDark,
    standardFilter,
    setStandardFilter,
    setSearchOpen,
    ensureNavMenus,
    toggleBookmark,
    isBookmarked,
    recordVisit,
  } = useApp();

  const [page, setPage] = useState<DocPageData | null>(() => getCachedPage(slug) ?? null);
  const [loading, setLoading] = useState<boolean>(() => !getCachedPage(slug));
  const [notFound, setNotFound] = useState(false);
  const [copiedHeader, setCopiedHeader] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [inspectedDiagram, setInspectedDiagram] = useState<DiagramInfo | null>(null);
  const [activeHash, setActiveHash] = useState<string>(() => location.hash.replace(/^#/, ''));
  const copyTimerRef = useRef<number | null>(null);

  const heatmapColors = useMemo(
    () =>
      isDark
        ? ['#09090b', '#18181b', '#27272a', '#2563eb', '#93c5fd']
        : ['#ffffff', '#f4f4f5', '#e4e4e7', '#60a5fa', '#2563eb'],
    [isDark],
  );

  // Ensure deduplicated context navigation menus are loaded
  useEffect(() => {
    void ensureNavMenus().catch(() => {});
  }, [ensureNavMenus]);

  // Keep activeHash synced with router location.hash
  useEffect(() => {
    setActiveHash(location.hash.replace(/^#/, ''));
  }, [location.hash]);

  // Close mobile sidebar drawer & diagram modal on route change
  useEffect(() => {
    setMobileDrawerOpen(false);
    setInspectedDiagram(null);
  }, [slug]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen]);

  // Fetch article JSON with LRU cache + AbortController
  useEffect(() => {
    setCopiedHeader(false);
    const cached = getCachedPage(slug);
    if (cached) {
      setPage(cached);
      setNotFound(false);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);

    const url = `/data/pages/${slugToAssetPath(slug)}`;
    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get('content-type') || '';
        if (contentType && !contentType.includes('json')) {
          throw new Error('Non-JSON fallback response');
        }
        return (await res.json()) as DocPageData;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data || typeof data.html !== 'string') {
          throw new Error('Malformed page payload');
        }
        setCachedPage(slug, data);
        setPage(data);
        setNotFound(false);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setPage(null);
        setNotFound(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  // Record visit history & update document title when active page matches route slug
  useEffect(() => {
    if (notFound) {
      document.title = '未找到条目 — C++Ref 中文';
      return;
    }
    if (!page || normalizeSlug(page.slug) !== slug) return;
    document.title = `${page.title} — C++Ref 中文`;
    recordVisit(page.slug, page.title);
  }, [page, slug, notFound, recordVisit]);

  // Scroll to location.hash target once the matching article HTML has mounted
  useEffect(() => {
    if (loading || !page || normalizeSlug(page.slug) !== slug || !location.hash) return;
    const raw = location.hash.slice(1);
    if (!raw) return;
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      // keep raw
    }

    const raf = requestAnimationFrame(() => {
      const target = document.getElementById(decoded) || document.getElementById(raw);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [loading, page, slug, location.hash]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const resolvedHeader = useMemo(() => {
    if (!page) return undefined;
    const norm = normalizeSlug(page.slug);
    if (/^(cpp|c)\/header\/[^/]+$/.test(norm)) {
      return `<${norm.split('/').pop()}>`;
    }
    return page.header;
  }, [page]);

  const handleCopyHeader = useCallback(() => {
    if (!resolvedHeader) return;
    const snippet = `#include ${resolvedHeader}`;
    void copyToClipboard(snippet).then((ok) => {
      if (!ok) return;
      setCopiedHeader(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedHeader(false);
        copyTimerRef.current = null;
      }, 1800);
    });
  }, [resolvedHeader]);

  const handleToggleBookmark = useCallback(() => {
    if (!page) return;
    toggleBookmark({
      slug: page.slug,
      title: page.title,
      header: page.header,
    });
  }, [page, toggleBookmark]);

  const handleOpenSearch = useCallback(() => {
    setSearchOpen(true);
  }, [setSearchOpen]);

  const handleCloseDiagram = useCallback(() => {
    setInspectedDiagram(null);
  }, []);

  const bookmarked = page ? isBookmarked(page.slug) : false;
  const activeStdMeta = STANDARD_META_MAP[standardFilter];

  // Check whether breadcrumbs already end with the current page
  const lastBreadcrumbSlug =
    page && page.breadcrumbs.length > 0
      ? page.breadcrumbs[page.breadcrumbs.length - 1].slug
      : undefined;
  const shouldAppendTitleCrumb = Boolean(
    page && (!lastBreadcrumbSlug || normalizeSlug(lastBreadcrumbSlug) !== normalizeSlug(page.slug)),
  );

  return (
    <div className="relative overflow-x-clip">
      {/* Magic UI ScrollProgress pinned cleanly right beneath sticky 52px header */}
      <ScrollProgress className="top-[52px] z-30 h-[1.5px] bg-none bg-foreground/70 dark:bg-primary" />

      <div className="mx-auto flex max-w-[1380px] items-start gap-8 px-4 pt-4 pb-24 sm:px-6 sm:pt-6">
        {/* Sticky Borderless Left Navigation Rail */}
        <DocSidebar
          currentSlug={slug}
          pageLang={page?.lang ?? (slug.startsWith('c/') || slug === 'c' ? 'c' : 'cpp')}
          activeMenuId={page?.activeMenuId}
          breadcrumbs={page?.breadcrumbs}
        />

        {/* Main Documentation Column */}
        <article className="min-w-0 flex-1">
          {notFound ? (
            <div className="mx-auto my-10 max-w-xl rounded-xl border border-border p-6 text-center sm:p-10">
              <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-secondary/50 text-muted-foreground">
                <FileWarning className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                未找到该中文文档条目
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                当前 2026.05 中文归档中暂未收录路径{' '}
                <code className="rounded border border-border bg-secondary/60 px-1.5 py-0.5 font-mono text-xs text-foreground">
                  {slug}
                </code>
                ，该条目可能尚未翻译或路径已更名。
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <Button type="button" size="sm" onClick={() => setSearchOpen(true)}>
                  <Search className="h-3.5 w-3.5" />
                  <span>
                    搜索全站文档<span className="hidden sm:inline"> (⌘K)</span>
                  </span>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/doc/cpp">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>返回 C++ 手册</span>
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <a
                    href={`https://zh.cppreference.com/w/${encodeURI(slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>原站 ↗</span>
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <HeatmapReveal
              loading={loading}
              layer="overlay"
              duration={0.38}
              contour={0.25}
              spread={0.32}
              bleed={20}
              colors={heatmapColors}
              className="min-h-[420px]"
            >
              {!page ? (
                <ArticleSkeleton />
              ) : (
                <div>
                  {/* Streamlined Editorial Article Header */}
                  <header className="mb-6">
                    {/* Quiet Breadcrumbs + Mobile Drawer Trigger */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <nav
                        aria-label="面包屑导航"
                        className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
                      >
                        <Link to="/" className="transition-colors hover:text-foreground">
                          首页
                        </Link>

                        {page.breadcrumbs.map((crumb, idx) => {
                          const isCurrent =
                            crumb.slug !== undefined &&
                            normalizeSlug(crumb.slug) === normalizeSlug(page.slug);
                          return (
                            <span
                              key={`${crumb.label}-${idx}`}
                              className="inline-flex min-w-0 items-center gap-1.5"
                            >
                              <span
                                className="select-none text-muted-foreground/45"
                                aria-hidden="true"
                              >
                                /
                              </span>
                              {crumb.slug && !isCurrent ? (
                                <Link
                                  to={slugToRoute(crumb.slug)}
                                  className="max-w-[130px] truncate transition-colors hover:text-foreground sm:max-w-[180px]"
                                >
                                  {crumb.label}
                                </Link>
                              ) : (
                                <span
                                  className={cn(
                                    'max-w-[150px] truncate sm:max-w-[200px]',
                                    isCurrent && 'font-medium text-foreground',
                                  )}
                                >
                                  {crumb.label}
                                </span>
                              )}
                            </span>
                          );
                        })}

                        {shouldAppendTitleCrumb && (
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              className="select-none text-muted-foreground/45"
                              aria-hidden="true"
                            >
                              /
                            </span>
                            <span className="max-w-[240px] truncate font-medium text-foreground">
                              {page.title}
                            </span>
                          </span>
                        )}
                      </nav>

                      <button
                        type="button"
                        onClick={() => setMobileDrawerOpen(true)}
                        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-border px-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:hidden"
                      >
                        <PanelLeft className="h-3.5 w-3.5" />
                        <span>目录</span>
                      </button>
                    </div>

                    {/* Title + Compact Monochrome Utility Bar (stacked cleanly on mobile so long template titles never crush mid-word) */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <h1 className="min-w-0 flex-1 text-[21px] leading-snug font-semibold tracking-tight break-words text-foreground sm:text-[28px] sm:leading-tight">
                        {page.title}
                      </h1>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {resolvedHeader && (
                          <button
                            type="button"
                            onClick={handleCopyHeader}
                            title={`复制 #include ${resolvedHeader}`}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-2.5 font-mono text-xs text-foreground transition-colors hover:bg-secondary"
                          >
                            <span>#include {resolvedHeader}</span>
                            {copiedHeader ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3 text-muted-foreground" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            toggleBookmark({
                              slug: page.slug,
                              title: page.title,
                              header: page.header,
                            })
                          }
                          aria-pressed={bookmarked}
                          aria-label={bookmarked ? '取消收藏' : '收藏此页'}
                          title={bookmarked ? '已收藏（点击取消）' : '收藏此页'}
                          className={cn(
                            'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border transition-colors hover:bg-secondary hover:text-foreground',
                            bookmarked
                              ? 'bg-secondary text-foreground'
                              : 'bg-transparent text-muted-foreground',
                          )}
                        >
                          <Bookmark className={cn('h-3.5 w-3.5', bookmarked && 'fill-current')} />
                        </button>

                        <a
                          href={page.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="在 zh.cppreference.com 打开原条目"
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <span>原站</span>
                          <span aria-hidden="true" className="text-[11px] leading-none">
                            ↗
                          </span>
                        </a>

                        {(page.prev || page.next) && (
                          <div className="inline-flex items-center overflow-hidden rounded-md border border-border">
                            {page.prev ? (
                              <Link
                                to={slugToRoute(page.prev.slug)}
                                title={`上一篇：${formatNavLabel(page.prev.label)}`}
                                aria-label={`上一篇：${formatNavLabel(page.prev.label)}`}
                                className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </Link>
                            ) : (
                              <span
                                aria-disabled="true"
                                className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground/30"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </span>
                            )}
                            <span className="h-4 w-px bg-border" aria-hidden="true" />
                            {page.next ? (
                              <Link
                                to={slugToRoute(page.next.slug)}
                                title={`下一篇：${formatNavLabel(page.next.label)}`}
                                aria-label={`下一篇：${formatNavLabel(page.next.label)}`}
                                className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            ) : (
                              <span
                                aria-disabled="true"
                                className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground/30"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Subtle Standard Version Badges Row */}
                    {page.standards.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {page.standards.map((std) => {
                          const mappedFilter = standardLabelToFilter(std);
                          const isSelectedFilter =
                            mappedFilter !== null && standardFilter === mappedFilter;

                          if (mappedFilter) {
                            const dotColor = STANDARD_META_MAP[mappedFilter].dotColor;
                            return (
                              <button
                                key={std}
                                type="button"
                                onClick={() =>
                                  setStandardFilter(isSelectedFilter ? 'all' : mappedFilter)
                                }
                                title={
                                  isSelectedFilter
                                    ? '点击取消按此标准过滤'
                                    : `点击将目标标准过滤设为 ${std}`
                                }
                                className={cn(
                                  'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
                                  isSelectedFilter
                                    ? 'border-foreground/50 bg-secondary text-foreground'
                                    : 'border-border/80 bg-transparent text-muted-foreground hover:border-foreground/25 hover:bg-secondary/50 hover:text-foreground',
                                )}
                              >
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: dotColor }}
                                  aria-hidden="true"
                                />
                                <span>{std}</span>
                              </button>
                            );
                          }

                          return (
                            <span
                              key={std}
                              className="inline-flex items-center rounded-md border border-border/80 px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground"
                            >
                              {std}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Minimalist Live Standard Filter Hairline Banner */}
                    {standardFilter !== 'all' && (
                      <div
                        role="status"
                        className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: activeStdMeta.dotColor }}
                            aria-hidden="true"
                          />
                          <span className="truncate sm:whitespace-normal">
                            目标标准过滤：
                            <strong className="font-mono font-medium text-foreground">
                              {activeStdMeta.label}
                            </strong>
                            <span className="hidden sm:inline">
                              {' '}
                              · 高于此版本的接口已淡化，悬停可查看
                            </span>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStandardFilter('all')}
                          className="shrink-0 cursor-pointer text-xs font-medium text-foreground underline-offset-4 hover:underline"
                        >
                          重置
                        </button>
                      </div>
                    )}

                    <div className="mt-5 border-b border-border/70" />
                  </header>

                  {/* Main Rendered & Post-Enhanced Article HTML */}
                  <DocArticleBody
                    slug={normalizeSlug(page.slug)}
                    html={page.html}
                    lang={page.lang}
                    standardFilter={standardFilter}
                    onHashNavigate={setActiveHash}
                    onInspectDiagram={setInspectedDiagram}
                  />

                  {/* Clean Hairline Prev / Next Cards */}
                  {(page.prev || page.next) && (
                    <nav
                      aria-label="同级文档翻页"
                      className="mt-12 grid grid-cols-1 gap-3 border-t border-border/70 pt-6 sm:grid-cols-2"
                    >
                      {page.prev ? (
                        <Link
                          to={slugToRoute(page.prev.slug)}
                          className="group flex items-center gap-3 rounded-lg border border-border/80 px-4 py-3.5 transition-colors hover:border-foreground/25 hover:bg-secondary/40"
                        >
                          <ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-muted-foreground">上一篇</div>
                            <div
                              title={formatNavLabel(page.prev.label)}
                              className="mt-0.5 truncate font-mono text-sm font-medium text-foreground"
                            >
                              {formatNavLabel(page.prev.label)}
                            </div>
                          </div>
                        </Link>
                      ) : (
                        <div className="hidden sm:block" />
                      )}

                      {page.next && (
                        <Link
                          to={slugToRoute(page.next.slug)}
                          className="group flex items-center justify-end gap-3 rounded-lg border border-border/80 px-4 py-3.5 text-right transition-colors hover:border-foreground/25 hover:bg-secondary/40"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-muted-foreground">下一篇</div>
                            <div
                              title={formatNavLabel(page.next.label)}
                              className="mt-0.5 truncate font-mono text-sm font-medium text-foreground"
                            >
                              {formatNavLabel(page.next.label)}
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                        </Link>
                      )}
                    </nav>
                  )}
                </div>
              )}
            </HeatmapReveal>
          )}
        </article>

        {/* Sticky Borderless Right On-This-Page TOC */}
        {!notFound && (
          <DocToc
            slug={page ? normalizeSlug(page.slug) : slug}
            headings={page?.headings ?? []}
            activeHash={activeHash}
          />
        )}
      </div>

      {/* Floating Reading Dock (Magic UI Dock — reveals after scrolling > 360px) */}
      {!notFound && page && (
        <DocReadingDock
          prev={page.prev}
          next={page.next}
          header={resolvedHeader}
          copiedHeader={copiedHeader}
          onCopyHeader={handleCopyHeader}
          bookmarked={bookmarked}
          onToggleBookmark={handleToggleBookmark}
          onOpenSearch={handleOpenSearch}
        />
      )}

      {/* Interactive Diagram Lens Lightbox Modal (Magic UI Lens) */}
      <DocDiagramModal diagram={inspectedDiagram} onClose={handleCloseDiagram} />

      {/* Mobile Drawer for DocSidebar on screens < lg */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="文档目录抽屉"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[min(86vw,320px)] flex-col border-r border-border bg-background shadow-xl">
            <div className="flex items-center justify-between border-b border-border/70 px-3.5 py-2.5">
              <span className="text-xs font-medium text-foreground">文档目录</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="关闭目录"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <DocSidebar
                currentSlug={slug}
                pageLang={page?.lang ?? (slug.startsWith('c/') || slug === 'c' ? 'c' : 'cpp')}
                activeMenuId={page?.activeMenuId}
                breadcrumbs={page?.breadcrumbs}
                mode="drawer"
                onNavigate={() => setMobileDrawerOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
