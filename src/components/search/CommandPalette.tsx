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
  { id: 'glossary', label: '术语' },
];

export function CommandPalette() {
  const {
    searchOpen,
    setSearchOpen,
    searchInitialQuery,
    clearSearchInitialQuery,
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
    if (searchInitialQuery) {
      setQuery(searchInitialQuery);
      setScope('all');
      clearSearchInitialQuery();
    }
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
  }, [
    searchOpen,
    searchInitialQuery,
    clearSearchInitialQuery,
    searchIndex,
    ensureSearchIndex,
    scope,
    glossary,
    ensureGlossary,
  ]);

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

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-3 pt-[5vh] backdrop-blur-[3px] sm:px-4 sm:pt-[11vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="全站检索"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
        <BorderBeam
          size={160}
          duration={9}
          colorFrom="#71717a"
          colorTo="#097df6"
          borderWidth={1}
        />

        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          {loading ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索 std::vector、<memory>、协程…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="清空"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="关闭搜索"
            className="inline-flex shrink-0 items-center justify-center rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
          >
            <span className="hidden sm:inline">ESC</span>
            <X className="h-3.5 w-3.5 sm:hidden" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-1.5">
          <div className="flex items-center gap-1">
            {SCOPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScope(tab.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs transition-colors',
                  scope === tab.id
                    ? 'bg-foreground font-medium text-background'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
            {searchIndex ? `${searchIndex.length.toLocaleString()} 页` : '载入索引…'}
          </span>
        </div>

        <div ref={listRef} className="max-h-[62vh] overflow-y-auto p-1.5 sm:max-h-[54vh]">
          {!query.trim() && scope !== 'glossary' && (bookmarks.length > 0 || recents.length > 0) && (
            <div className="mb-1.5 space-y-2 border-b border-border/60 px-2.5 py-2">
              {bookmarks.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
                  <Star className="h-3 w-3 shrink-0 text-amber-500" />
                  {bookmarks.slice(0, 6).map((b) => (
                    <button
                      key={b.slug}
                      type="button"
                      title={b.title}
                      onClick={() => selectDoc(b.slug)}
                      className="max-w-[170px] shrink-0 truncate rounded-md border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground hover:border-foreground/30 sm:max-w-[220px]"
                    >
                      {b.title}
                    </button>
                  ))}
                </div>
              )}
              {recents.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
                  <Clock className="h-3 w-3 shrink-0 text-muted-foreground" />
                  {recents.slice(0, 6).map((r) => (
                    <button
                      key={r.slug}
                      type="button"
                      title={r.title}
                      onClick={() => selectDoc(r.slug)}
                      className="max-w-[170px] shrink-0 truncate rounded-md bg-secondary px-2 py-0.5 text-xs text-foreground hover:bg-secondary/70 sm:max-w-[220px]"
                    >
                      {r.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {scope !== 'glossary' ? (
            docResults.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                {loading ? '载入索引…' : `无匹配条目：${query}`}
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
                    'flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors',
                    idx === activeIdx ? 'bg-secondary text-foreground' : 'hover:bg-secondary/60',
                  )}
                >
                  <span className="mt-0.5 text-muted-foreground">
                    {entry.l === 'c' ? (
                      <FileCode2 className="h-3.5 w-3.5" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-mono text-[13px] font-medium text-foreground">
                        {entry.t}
                      </span>
                      {entry.h && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {entry.h}
                        </span>
                      )}
                      {entry.v && (
                        <span className="rounded border border-border bg-background px-1.5 py-px font-mono text-[10px] text-muted-foreground">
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
                      'mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-opacity',
                      idx === activeIdx ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                </button>
              ))
            )
          ) : glossaryResults.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {glossary ? `无匹配术语：${query}` : '载入词典…'}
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
                  'flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors',
                  idx === activeIdx ? 'bg-secondary' : 'hover:bg-secondary/60',
                )}
              >
                <BookText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-foreground">
                      {term.en}
                    </span>
                    <span className="text-xs text-muted-foreground">{term.zh}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {term.explanation}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="hidden items-center justify-between border-t border-border/70 px-4 py-1.5 text-[11px] text-muted-foreground sm:flex">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
                ↑↓
              </kbd>
              选择
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" />
              跳转
            </span>
          </div>
          <span className="font-mono">⌘K / /</span>
        </div>
      </div>
    </div>
  );
}
