import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileWarning,
  Filter,
  Home,
  PanelLeft,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { HeatmapReveal } from '@/components/canvasui/HeatmapReveal';
import { DocArticleBody } from '@/components/doc/DocArticleBody';
import {
  DocSidebar,
  STANDARD_META_MAP,
  getStandardPillClass,
  standardLabelToFilter,
} from '@/components/doc/DocSidebar';
import { DocToc } from '@/components/doc/DocToc';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollProgress } from '@/components/ui/scroll-progress';
import { Separator } from '@/components/ui/separator';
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
    <div className="space-y-6 py-2" aria-busy="true" aria-label="正在加载文档">
      <div className="space-y-3">
        <div className="h-4 w-52 rounded-md bg-muted/80" />
        <div className="h-9 w-72 max-w-full rounded-lg bg-muted/90" />
        <div className="flex flex-wrap gap-2">
          <div className="h-7 w-36 rounded-lg bg-muted/75" />
          <div className="h-7 w-16 rounded-full bg-muted/75" />
          <div className="h-7 w-16 rounded-full bg-muted/75" />
        </div>
      </div>
      <div className="h-32 w-full rounded-xl border border-border/60 bg-card/70 p-4">
        <div className="space-y-2.5">
          <div className="h-4 w-3/4 rounded bg-muted/80" />
          <div className="h-4 w-5/6 rounded bg-muted/75" />
          <div className="h-4 w-2/3 rounded bg-muted/70" />
        </div>
      </div>
      <div className="space-y-2.5">
        <div className="h-4 w-full rounded bg-muted/75" />
        <div className="h-4 w-11/12 rounded bg-muted/75" />
        <div className="h-4 w-4/5 rounded bg-muted/70" />
      </div>
      <div className="h-48 w-full rounded-xl border border-border/60 bg-card/70 p-4">
        <div className="space-y-3">
          <div className="h-5 w-1/3 rounded bg-muted/85" />
          <div className="h-4 w-full rounded bg-muted/70" />
          <div className="h-4 w-5/6 rounded bg-muted/70" />
          <div className="h-4 w-2/3 rounded bg-muted/65" />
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
  const [activeHash, setActiveHash] = useState<string>(() => location.hash.replace(/^#/, ''));
  const copyTimerRef = useRef<number | null>(null);

  const heatmapColors = useMemo(
    () =>
      isDark
        ? ['#0a0c10', '#1e3a5f', '#2563eb', '#38bdf8', '#e0f2fe']
        : ['#faf9f6', '#dbeafe', '#60a5fa', '#2563eb', '#1e3a8a'],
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

  // Close mobile sidebar drawer on route change or Escape key
  useEffect(() => {
    setMobileDrawerOpen(false);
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
      {/* Magic UI ScrollProgress pinned cleanly right beneath sticky 56px header */}
      <ScrollProgress className="top-14 z-30 h-[2px] bg-linear-to-r from-[#097df6] via-[#6366f1] to-[#a855f7]" />

      <div className="mx-auto flex max-w-[1440px] items-start gap-6 px-4 pt-6 pb-16 sm:px-6 lg:gap-8">
        {/* Sticky Left Navigation Sidebar */}
        <DocSidebar
          currentSlug={slug}
          pageLang={page?.lang ?? (slug.startsWith('c/') || slug === 'c' ? 'c' : 'cpp')}
          activeMenuId={page?.activeMenuId}
          breadcrumbs={page?.breadcrumbs}
        />

        {/* Main Documentation Column */}
        <article className="min-w-0 flex-1">
          {notFound ? (
            <div className="mx-auto my-8 max-w-xl rounded-2xl border border-border bg-card p-6 text-center shadow-xs sm:p-10">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <FileWarning className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                未找到该中文文档条目
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                当前 2026.05 中文归档中暂未收录路径{' '}
                <code className="rounded-md border border-border bg-secondary px-1.5 py-0.5 font-mono text-xs text-foreground">
                  {slug}
                </code>
                ，该条目可能尚未翻译或路径已更名。
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <Button type="button" onClick={() => setSearchOpen(true)}>
                  <Search className="h-4 w-4" />
                  <span>搜索全站文档 (⌘K)</span>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/doc/cpp">
                    <BookOpen className="h-4 w-4" />
                    <span>返回 C++ 参考手册</span>
                  </Link>
                </Button>
                <Button variant="ghost" asChild>
                  <a
                    href={`https://zh.cppreference.com/w/${encodeURI(slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>查看原站</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <HeatmapReveal
              loading={loading}
              layer="overlay"
              duration={0.5}
              contour={0.35}
              spread={0.4}
              bleed={24}
              colors={heatmapColors}
              className="min-h-[420px]"
            >
              {!page ? (
                <ArticleSkeleton />
              ) : (
                <div>
                  {/* Article Header */}
                  <header className="mb-6">
                    {/* Interactive Breadcrumbs + Mobile Drawer trigger */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <nav
                        aria-label="面包屑导航"
                        className="flex min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground"
                      >
                        <Link
                          to="/"
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <Home className="h-3.5 w-3.5" />
                          <span>首页</span>
                        </Link>

                        {page.breadcrumbs.map((crumb, idx) => {
                          const isCurrent =
                            crumb.slug !== undefined &&
                            normalizeSlug(crumb.slug) === normalizeSlug(page.slug);
                          return (
                            <span
                              key={`${crumb.label}-${idx}`}
                              className="inline-flex min-w-0 items-center gap-1"
                            >
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                              {crumb.slug && !isCurrent ? (
                                <Link
                                  to={slugToRoute(crumb.slug)}
                                  className="max-w-[180px] truncate rounded-md px-1.5 py-0.5 transition-colors hover:bg-secondary hover:text-foreground"
                                >
                                  {crumb.label}
                                </Link>
                              ) : (
                                <span
                                  className={cn(
                                    'max-w-[200px] truncate px-1.5 py-0.5',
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
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" />
                            <span className="max-w-[240px] truncate px-1.5 py-0.5 font-medium text-foreground">
                              {page.title}
                            </span>
                          </span>
                        )}
                      </nav>

                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setMobileDrawerOpen(true)}
                        className="lg:hidden"
                      >
                        <PanelLeft className="h-3.5 w-3.5" />
                        <span>目录</span>
                      </Button>
                    </div>

                    {/* Title */}
                    <h1 className="text-2xl font-bold tracking-tight break-words text-foreground sm:text-3xl">
                      {page.title}
                    </h1>

                    {/* Action & Metadata Row */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Clickable #include <header> 1-click Copy pill */}
                        {resolvedHeader && (
                          <button
                            type="button"
                            onClick={handleCopyHeader}
                            title={`复制 #include ${resolvedHeader}`}
                            className={cn(
                              'group inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-all',
                              copiedHeader
                                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'border-primary/25 bg-primary/8 text-primary hover:border-primary/45 hover:bg-primary/14',
                            )}
                          >
                            <span>
                              #include {resolvedHeader}
                            </span>
                            {copiedHeader ? (
                              <span className="inline-flex items-center gap-0.5 font-sans text-[11px]">
                                <Check className="h-3.5 w-3.5" />
                                <span>已复制</span>
                              </span>
                            ) : (
                              <Copy className="h-3 w-3 opacity-70 transition-opacity group-hover:opacity-100" />
                            )}
                          </button>
                        )}

                        {/* Color-coded Standard Badges */}
                        {page.standards.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {page.standards.map((std) => {
                              const mappedFilter = standardLabelToFilter(std);
                              const isSelectedFilter =
                                mappedFilter !== null && standardFilter === mappedFilter;

                              if (mappedFilter) {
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
                                      'inline-flex cursor-pointer items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold transition-all hover:brightness-95 dark:hover:brightness-110',
                                      getStandardPillClass(std),
                                      isSelectedFilter && 'ring-2 ring-primary/50 ring-offset-1 ring-offset-background',
                                    )}
                                  >
                                    {std}
                                  </button>
                                );
                              }

                              return (
                                <Badge
                                  key={std}
                                  variant="outline"
                                  className={cn(
                                    'font-mono text-[11px] font-semibold',
                                    getStandardPillClass(std),
                                  )}
                                >
                                  {std}
                                </Badge>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Right actions: Bookmark + Source URL */}
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant={bookmarked ? 'secondary' : 'outline'}
                          size="sm"
                          onClick={() =>
                            toggleBookmark({
                              slug: page.slug,
                              title: page.title,
                              header: page.header,
                            })
                          }
                          aria-pressed={bookmarked}
                          className={cn(
                            'h-8 cursor-pointer text-xs',
                            bookmarked &&
                              'border border-amber-500/35 bg-amber-500/12 text-amber-700 hover:bg-amber-500/18 dark:text-amber-300',
                          )}
                        >
                          <Star
                            className={cn(
                              'h-3.5 w-3.5',
                              bookmarked && 'fill-amber-400 text-amber-500',
                            )}
                          />
                          <span>{bookmarked ? '已收藏' : '收藏'}</span>
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="h-8 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <a
                            href={page.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="在 zh.cppreference.com 打开原条目"
                          >
                            <span>查看原站</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      </div>
                    </div>

                    {/* Live Standard Filter Callout Banner */}
                    {standardFilter !== 'all' && (
                      <div
                        role="status"
                        className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-primary/25 bg-accent/65 px-3.5 py-2.5 text-xs text-foreground"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: activeStdMeta.dotColor }}
                          />
                          <Filter className="h-3.5 w-3.5 shrink-0 text-primary" />
                          <span className="leading-relaxed">
                            当前目标标准过滤：
                            <strong className="font-mono font-semibold text-primary">
                              {activeStdMeta.label}
                            </strong>{' '}
                            — 高于 {activeStdMeta.label} 的接口与重载已自动淡化（悬停可查看完整内容）
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setStandardFilter('all')}
                          className="shrink-0 cursor-pointer bg-card/90"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>显示全部标准</span>
                        </Button>
                      </div>
                    )}

                    <Separator className="mt-5" />
                  </header>

                  {/* Main Rendered & Post-Enhanced Article HTML */}
                  <DocArticleBody
                    slug={normalizeSlug(page.slug)}
                    html={page.html}
                    lang={page.lang}
                    standardFilter={standardFilter}
                    onHashNavigate={setActiveHash}
                  />

                  {/* Prev / Next Sibling Cards */}
                  {(page.prev || page.next) && (
                    <nav
                      aria-label="同级文档翻页"
                      className="mt-12 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-2"
                    >
                      {page.prev ? (
                        <Link
                          to={slugToRoute(page.prev.slug)}
                          className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/45 hover:bg-accent/35 hover:shadow-xs"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/70 text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-muted-foreground">
                              上一篇
                            </div>
                            <div
                              title={page.prev.label}
                              className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground group-hover:text-primary"
                            >
                              {page.prev.label}
                            </div>
                          </div>
                        </Link>
                      ) : (
                        <div className="hidden sm:block" />
                      )}

                      {page.next && (
                        <Link
                          to={slugToRoute(page.next.slug)}
                          className="group flex items-center justify-end gap-3 rounded-xl border border-border bg-card p-4 text-right transition-all hover:border-primary/45 hover:bg-accent/35 hover:shadow-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-muted-foreground">
                              下一篇
                            </div>
                            <div
                              title={page.next.label}
                              className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground group-hover:text-primary"
                            >
                              {page.next.label}
                            </div>
                          </div>
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/70 text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                          </div>
                        </Link>
                      )}
                    </nav>
                  )}
                </div>
              )}
            </HeatmapReveal>
          )}
        </article>

        {/* Sticky Right On-This-Page TOC */}
        {!notFound && (
          <DocToc
            slug={page ? normalizeSlug(page.slug) : slug}
            headings={page?.headings ?? []}
            activeHash={activeHash}
          />
        )}
      </div>

      {/* Mobile Drawer for DocSidebar on screens < lg */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="文档目录抽屉"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[min(86vw,320px)] flex-col border-r border-border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
              <span className="text-xs font-semibold text-foreground">文档目录</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="关闭目录"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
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
