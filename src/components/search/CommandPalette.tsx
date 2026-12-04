import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Clock,
  CornerDownLeft,
  FileCode2,
  Loader2,
  Search,
  Star,
  X,
} from 'lucide-react';
import { BorderBeam } from '@/components/ui/border-beam';
import { useApp } from '@/context/app-context';
import { FEATURED_SLUGS, searchEntries, type SearchScope } from '@/lib/search';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

type PaletteTab = SearchScope | 'glossary';

const SCOPE_TABS: { id: PaletteTab; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'cpp', label: 'C++' },
  { id: 'c', label: 'C' },
  { id: 'header', label: '标头' },
  { id: 'glossary', label: '双语术语' },
];

export function CommandPalette() {
  const {
    searchOpen,
    setSearchOpen,
    searchIndex,
    ensureSearchIndex,
    glossary,
    ensureGlossary,
    bookmarks,
    recents,
  } = useApp();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<PaletteTab>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!searchOpen) return;
    let alive = true;
    if (!searchIndex) {
      setLoading(true);
      ensureSearchIndex()
        .catch(() => {})
        .finally(() => {
          if (alive) setLoading(false);
        });
    }
    if (scope === 'glossary' && !glossary) {
      ensureGlossary().catch(() => {});
    }
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, [searchOpen, searchIndex, ensureSearchIndex, scope, glossary, ensureGlossary]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, scope]);

  const featuredEntries = useMemo(() => {
    if (!searchIndex) return [];
    const bySlug = new Map(searchIndex.map((e) => [e.s, e]));
    return FEATURED_SLUGS.map((s) => bySlug.get(s)).filter((e): e is NonNullable<typeof e> =>
      Boolean(e),
    );
  }, [searchIndex]);

  const docResults = useMemo(() => {
    if (!searchIndex || scope === 'glossary') return [];
    if (!query.trim()) return featuredEntries;
    return searchEntries(searchIndex, query, scope, 32).map((h) => h.entry);
  }, [searchIndex, query, scope, featuredEntries]);

  const glossaryResults = useMemo(() => {
    if (scope !== 'glossary' || !glossary) return [];
    const q = query.trim().toLowerCase();
    if (!q) return glossary.slice(0, 24);
    return glossary
      .filter(
        (g) =>
          g.en.toLowerCase().includes(q) ||
          g.zh.toLowerCase().includes(q) ||
          g.explanation.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [scope, glossary, query]);

  const resultCount = scope === 'glossary' ? glossaryResults.length : docResults.length;

  const selectDoc = (slug: string) => {
    setSearchOpen(false);
    setQuery('');
    navigate(slugToRoute(slug));
  };

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSearchOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (resultCount > 0 ? (i + 1) % resultCount : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (resultCount > 0 ? (i - 1 + resultCount) % resultCount : 0));
      } else if (e.key === 'Enter') {
        if (scope === 'glossary') {
          const item = glossaryResults[activeIdx];
          if (item) {
            setSearchOpen(false);
            navigate(`/glossary?q=${encodeURIComponent(item.en || item.zh)}`);
          }
        } else {
          const item = docResults[activeIdx];
          if (item) {
            e.preventDefault();
            selectDoc(item.s);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, resultCount, activeIdx, scope, docResults, glossaryResults, navigate, setSearchOpen]);

  // Keep active row scrolled into view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[10vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="全站快速检索"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
        <BorderBeam size={180} duration={10} colorFrom="#097df6" colorTo="#a855f7" borderWidth={1.25} />

        {/* Input row */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          {loading ? (
            <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin text-primary" />
          ) : (
            <Search className="h-4.5 w-4.5 shrink-0 text-primary" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入 C++ 符号、标头或中文概念，如 std::vector、ranges、协程、<memory>…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="清空"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
          >
            ESC
          </button>
        </div>

        {/* Scope tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/35 px-4 py-2">
          <div className="flex items-center gap-1">
            {SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScope(tab.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  scope === tab.id
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            {searchIndex ? `已索引 ${searchIndex.length.toLocaleString()} 页` : '加载索引中…'}
          </span>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[56vh] overflow-y-auto p-2">
          {/* Quick bookmarks & recents strip when empty query */}
          {!query.trim() && scope !== 'glossary' && (bookmarks.length > 0 || recents.length > 0) && (
            <div className="mb-2 space-y-2 border-b border-border/60 px-2 pb-2.5">
              {bookmarks.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                    <Star className="h-3 w-3 text-amber-500" />
                    <span>我的收藏</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {bookmarks.slice(0, 6).map((b) => (
                      <button
                        key={b.slug}
                        type="button"
                        onClick={() => selectDoc(b.slug)}
                        className="rounded-md border border-border bg-card px-2 py-1 font-mono text-xs text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        {b.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {recents.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    <span>最近阅读</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recents.slice(0, 6).map((r) => (
                      <button
                        key={r.slug}
                        type="button"
                        onClick={() => selectDoc(r.slug)}
                        className="rounded-md bg-secondary/80 px-2 py-1 text-xs text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                      >
                        {r.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {scope !== 'glossary' ? (
            <>
              {!query.trim() && (
                <div className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                  高频推荐条目
                </div>
              )}
              {docResults.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  {loading ? '正在载入 6,734 页中文索引…' : `未找到与「${query}」匹配的文档条目`}
                </div>
              ) : (
                docResults.map((entry, idx) => (
                  <button
                    key={entry.s}
                    type="button"
                    data-idx={idx}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => selectDoc(entry.s)}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                      idx === activeIdx
                        ? 'bg-accent text-accent-foreground'
                        : 'hover:bg-secondary/70',
                    )}
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                      {entry.l === 'c' ? (
                        <FileCode2 className="h-3.5 w-3.5" />
                      ) : (
                        <BookOpen className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-mono text-sm font-semibold text-foreground">
                          {entry.t}
                        </span>
                        {entry.h && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {entry.h}
                          </span>
                        )}
                        {entry.v && (
                          <span className="rounded-full border border-primary/25 bg-primary/10 px-1.5 py-0.2 font-mono text-[10px] font-medium text-primary">
                            {entry.v}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {entry.d || entry.s}
                      </div>
                    </div>
                    <ArrowRight
                      className={cn(
                        'mt-1.5 h-3.5 w-3.5 shrink-0 transition-opacity',
                        idx === activeIdx ? 'opacity-100 text-primary' : 'opacity-0',
                      )}
                    />
                  </button>
                ))
              )}
            </>
          ) : glossaryResults.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {glossary ? `未找到匹配「${query}」的双语术语` : '正在加载中英文术语词典…'}
            </div>
          ) : (
            glossaryResults.map((term, idx) => (
              <button
                key={`${term.en}-${idx}`}
                type="button"
                data-idx={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  setSearchOpen(false);
                  navigate(`/glossary?q=${encodeURIComponent(term.en || term.zh)}`);
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                  idx === activeIdx ? 'bg-accent' : 'hover:bg-secondary/70',
                )}
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                  <BookText className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {term.en}
                    </span>
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                      {term.zh}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {term.explanation}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between border-t border-border/70 bg-muted/35 px-4 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-card px-1 font-mono text-[10px]">↑↓</kbd>
              切换
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" />
              打开
            </span>
          </div>
          <span>支持英文符号、头文件尖括号与中文术语检索</span>
        </div>
      </div>
    </div>
  );
}
