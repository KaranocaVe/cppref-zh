import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Check, Copy, Search, X } from 'lucide-react';
import { Canvas } from '@/components/canvasui/Canvas';
import { HeatmapReveal } from '@/components/canvasui/HeatmapReveal';
import { ProgressiveBlur } from '@/components/ui/progressive-blur';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';
import type { GlossaryTerm } from '@/types/content';

type TagFilter =
  | 'all'
  | '类型'
  | '语义'
  | '文法'
  | '执行'
  | '语法'
  | '标准库'
  | 'usage';

interface ParsedSense {
  tag?: string;
  body: string;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function hasUsageAdvice(term: GlossaryTerm): boolean {
  if (term.usage && term.usage.trim().length > 0) return true;
  return /建议|注意|不应|避免|优先|区别|不推荐|替代/.test(term.explanation);
}

function parseSenses(explanation: string): ParsedSense[] {
  const trimmed = explanation.trim();
  if (!trimmed) return [];

  const regex = /【([^】]+)】/g;
  const matches = Array.from(trimmed.matchAll(regex));
  if (matches.length === 0) {
    return [{ body: trimmed }];
  }

  const senses: ParsedSense[] = [];
  const firstIdx = matches[0].index ?? 0;
  if (firstIdx > 0) {
    const leading = trimmed.slice(0, firstIdx).trim();
    if (leading) senses.push({ body: leading });
  }

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const tag = match[1].trim();
    const start = (match.index ?? 0) + match[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? trimmed.length) : trimmed.length;
    const body = trimmed.slice(start, end).trim();
    if (body || tag) {
      senses.push({ tag, body });
    }
  }

  return senses;
}

function tagBadgeStyle(tag: string): string {
  switch (tag) {
    case '类型':
      return 'border-blue-500/25 bg-blue-500/8 text-blue-700 dark:text-blue-300';
    case '语义':
      return 'border-purple-500/25 bg-purple-500/8 text-purple-700 dark:text-purple-300';
    case '文法':
    case '语法':
      return 'border-indigo-500/25 bg-indigo-500/8 text-indigo-700 dark:text-indigo-300';
    case '执行':
    case '内存模型':
    case '内存':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    case '标准库':
      return 'border-emerald-500/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300';
    default:
      return 'border-border/80 bg-secondary/60 text-muted-foreground';
  }
}

function getInitialLetter(en: string): string {
  const ch = en.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(ch) ? ch : '#';
}

function GlossarySkeleton() {
  return (
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      <div className="border-b border-border/75 px-5 py-7 sm:px-8">
        <div className="h-8 w-52 animate-pulse rounded-md bg-muted" />
        <div className="mt-4 h-9 w-full animate-pulse rounded-lg bg-muted/60" />
      </div>
      <div className="grid grid-cols-1 gap-x-10 px-5 py-6 sm:px-8 md:grid-cols-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="border-b border-border/60 py-4">
            <div className="h-5 w-48 animate-pulse rounded bg-muted" />
            <div className="mt-2.5 h-4 w-full animate-pulse rounded bg-muted/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function GlossaryPage() {
  const { locale, glossary, ensureGlossary, isDark, openSearchWith } = useApp();
  const [searchParams] = useSearchParams();
  const copy = UI_COPY[locale].glossary;

  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [filtering, setFiltering] = useState(false);

  const filterTimerRef = useRef<number | null>(null);
  const listTopRef = useRef<HTMLDivElement | null>(null);

  const tagFilters: { id: TagFilter; label: string }[] = useMemo(
    () => [
      { id: 'all', label: copy.tags.all },
      { id: '类型', label: copy.tags['类型'] },
      { id: '语义', label: copy.tags['语义'] },
      { id: '文法', label: copy.tags['文法'] },
      { id: '执行', label: copy.tags['执行'] },
      { id: '语法', label: copy.tags['语法'] },
      { id: '标准库', label: copy.tags['标准库'] },
      { id: 'usage', label: copy.tags.usage },
    ],
    [copy.tags],
  );

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setQuery(qParam);
      setActiveLetter(null);
    }
  }, [searchParams]);

  useEffect(() => {
    document.title = `${copy.title} — ${UI_COPY[locale].docTitleSuffix}`;
  }, [copy.title, locale]);

  const heatmapColors = useMemo(
    () =>
      isDark
        ? ['#09090b', '#18181b', '#27272a', '#2563eb', '#93c5fd']
        : ['#ffffff', '#f4f4f5', '#e4e4e7', '#60a5fa', '#2563eb'],
    [isDark],
  );

  useEffect(() => {
    void ensureGlossary();
  }, [ensureGlossary]);

  useEffect(() => {
    return () => {
      if (filterTimerRef.current !== null) {
        window.clearTimeout(filterTimerRef.current);
      }
    };
  }, []);

  const triggerFilterPulse = useCallback(() => {
    if (filterTimerRef.current !== null) {
      window.clearTimeout(filterTimerRef.current);
    }
    setFiltering(true);
    filterTimerRef.current = window.setTimeout(() => {
      setFiltering(false);
      filterTimerRef.current = null;
    }, 140);
  }, []);

  const scrollToListTopIfNeeded = useCallback(() => {
    const el = listTopRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 104) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const stats = useMemo(() => {
    const list = glossary ?? [];
    const tagCounts: Record<TagFilter, number> = {
      all: list.length,
      类型: list.filter((t) => t.explanation.includes('【类型】')).length,
      语义: list.filter((t) => t.explanation.includes('【语义】')).length,
      文法: list.filter((t) => t.explanation.includes('【文法】')).length,
      执行: list.filter((t) => t.explanation.includes('【执行】')).length,
      语法: list.filter((t) => t.explanation.includes('【语法】')).length,
      标准库: list.filter((t) => t.explanation.includes('【标准库】')).length,
      usage: list.filter(hasUsageAdvice).length,
    };
    const linked = list.filter((t) => Boolean(t.links && t.links.length > 0)).length;
    return { total: list.length, linked, tagCounts };
  }, [glossary]);

  const filteredTerms = useMemo(() => {
    const list = glossary ?? [];
    const q = query.trim().toLowerCase();

    return list.filter((term) => {
      if (tagFilter === 'usage') {
        if (!hasUsageAdvice(term)) return false;
      } else if (tagFilter !== 'all') {
        if (!term.explanation.includes(`【${tagFilter}】`)) return false;
      }

      if (q) {
        const hay =
          `${term.en} ${term.zh} ${term.explanation} ${term.usage ?? ''} ${term.reference ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [glossary, tagFilter, query]);

  const letterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of filteredTerms) {
      const ch = getInitialLetter(t.en);
      map[ch] = (map[ch] ?? 0) + 1;
    }
    return map;
  }, [filteredTerms]);

  const groupedSections = useMemo(() => {
    const scoped = activeLetter
      ? filteredTerms.filter((t) => getInitialLetter(t.en) === activeLetter)
      : filteredTerms;

    const map = new Map<string, GlossaryTerm[]>();
    for (const t of scoped) {
      const letter = getInitialLetter(t.en);
      const arr = map.get(letter) ?? [];
      arr.push(t);
      map.set(letter, arr);
    }

    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredTerms, activeLetter]);

  const handleLetterClick = (letter: string) => {
    if (!letterCounts[letter]) return;
    triggerFilterPulse();
    setActiveLetter((prev) => (prev === letter ? null : letter));
    scrollToListTopIfNeeded();
  };

  const handleTagFilterClick = (nextTag: TagFilter) => {
    if (nextTag === tagFilter && activeLetter === null) return;
    triggerFilterPulse();
    setTagFilter(nextTag);
    setActiveLetter(null);
  };

  const handleClearLetter = () => {
    if (activeLetter === null) return;
    triggerFilterPulse();
    setActiveLetter(null);
  };

  const copyTerm = async (term: GlossaryTerm) => {
    const text = `${term.en} — ${term.zh}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(term.en);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === term.en ? null : prev));
      }, 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  if (!glossary) {
    return <GlossarySkeleton />;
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
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                {copy.title}
              </h1>
              <span className="font-mono text-xs text-muted-foreground">
                {copy.subtitle(stats.total, stats.linked)}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              {/* Search input */}
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveLetter(null);
                  }}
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

              {/* Quiet Semantic Filter Pills */}
              <div className="flex flex-wrap items-center gap-1">
                {tagFilters.map((f) => {
                  const active = tagFilter === f.id;
                  const count = stats.tagCounts[f.id];
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleTagFilterClick(f.id)}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border/75 bg-background/90 text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      <span>{f.label}</span>
                      <span className="font-mono text-[10px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Canvas>
      </header>

      {/* Clean Sticky A–Z Alphabet Index Strip */}
      <nav
        aria-label={copy.alphabetAria}
        className="sticky top-13 z-20 border-b border-border/60 bg-background/92 px-4 py-2 backdrop-blur-md sm:px-8"
      >
        <div className="flex items-center justify-between gap-2 md:flex-wrap">
          <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-0.5 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={handleClearLetter}
              className={cn(
                'h-6.5 shrink-0 cursor-pointer rounded px-2 text-xs font-medium transition-colors',
                activeLetter === null
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {copy.all}
            </button>
            {ALPHABET.map((letter) => {
              const count = letterCounts[letter] ?? 0;
              const disabled = count === 0;
              const isPinned = activeLetter === letter;
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={disabled}
                  title={disabled ? copy.letterEmpty(letter) : copy.letterCount(letter, count)}
                  onClick={() => handleLetterClick(letter)}
                  className={cn(
                    'flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded font-mono text-xs font-medium transition-colors',
                    disabled && 'cursor-not-allowed text-muted-foreground/25',
                    !disabled &&
                      !isPinned &&
                      'cursor-pointer text-muted-foreground hover:bg-secondary hover:text-foreground',
                    isPinned && 'cursor-pointer bg-foreground text-background',
                  )}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 border-l border-border/60 pl-2 font-mono text-[11px] text-muted-foreground md:border-l-0 md:pl-0">
            <span className="whitespace-nowrap">
              {activeLetter
                ? `${groupedSections.reduce((sum, [, list]) => sum + list.length, 0)} / ${filteredTerms.length}`
                : copy.countUnit(filteredTerms.length)}
            </span>
            {activeLetter && (
              <button
                type="button"
                onClick={handleClearLetter}
                aria-label={copy.clearLetterAria}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border/80 bg-secondary/50 px-1.5 py-0.5 text-[11px] text-foreground transition-colors hover:border-foreground/30"
              >
                <span>{activeLetter}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-full h-5"
        >
          <ProgressiveBlur position="top" height="20px" blurLevels={[0.5, 1, 2, 4, 6, 8]} />
        </div>
      </nav>

      {/* 2-Column Editorial Dictionary Layout inside CanvasUI HeatmapReveal */}
      <div ref={listTopRef} className="scroll-mt-28 px-4 pb-10 sm:px-8">
        <HeatmapReveal
          loading={filtering}
          layer="overlay"
          duration={0.28}
          contour={0.22}
          spread={0.3}
          bleed={12}
          colors={heatmapColors}
        >
          {groupedSections.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 px-6 py-16 text-center">
              <p className="text-sm font-medium text-foreground">{copy.empty}</p>
              <button
                type="button"
                onClick={() => {
                  triggerFilterPulse();
                  setQuery('');
                  setTagFilter('all');
                  setActiveLetter(null);
                }}
                className="mt-3 cursor-pointer rounded-md border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {copy.resetFilters}
              </button>
            </div>
          ) : (
            <div className="space-y-9 pt-6">
              {groupedSections.map(([letter, terms]) => (
                <section key={letter} id={`glossary-letter-${letter}`} className="scroll-mt-28">
                  {/* Quiet Letter Section Heading */}
                  <div className="mb-1 flex items-center gap-3 border-b border-border/80 pb-2">
                    <button
                      type="button"
                      onClick={() => handleLetterClick(letter)}
                      title={copy.letterToggleTitle(activeLetter === letter, letter)}
                      className="cursor-pointer font-mono text-sm font-semibold text-foreground transition-opacity hover:opacity-70"
                    >
                      {letter}
                    </button>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {copy.countUnit(terms.length)}
                    </span>
                  </div>

                  {/* 2-Column Hairline Dictionary Entries directly on canvas */}
                  <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
                    {terms.map((term, idx) => {
                      const senses = parseSenses(term.explanation);
                      const isCopied = copiedKey === term.en;
                      const links = term.links ?? [];
                      const primaryLink = links[0];
                      const primaryLabel = primaryLink
                        ? locale === 'en'
                          ? (primaryLink.enLabel ?? primaryLink.label)
                          : primaryLink.label
                        : '';

                      return (
                        <article
                          key={`${term.en}-${idx}`}
                          className="group border-b border-border/60 py-4"
                        >
                          {/* First line: Monospace English term + Chinese translation + hover copy */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 leading-snug">
                              {primaryLink ? (
                                <Link
                                  to={slugToRoute(primaryLink.slug, locale)}
                                  title={copy.specLinkTitle(primaryLabel)}
                                  className="group/title inline decoration-foreground/35 underline-offset-4 hover:underline"
                                >
                                  <span className="break-words font-mono text-[14px] font-semibold tracking-tight text-foreground transition-colors group-hover/title:text-primary">
                                    {term.en}
                                  </span>
                                  <span className="mx-2 text-muted-foreground/50">—</span>
                                  <span className="text-[14px] font-medium text-primary">
                                    {term.zh}
                                  </span>
                                </Link>
                              ) : (
                                <>
                                  <span className="break-words font-mono text-[14px] font-semibold tracking-tight text-foreground">
                                    {term.en}
                                  </span>
                                  <span className="mx-2 text-muted-foreground/50">—</span>
                                  <span className="text-[14px] font-medium text-primary">
                                    {term.zh}
                                  </span>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => void copyTerm(term)}
                              title={copy.copyTermTitle}
                              aria-label={`${copy.copyTermTitle}: ${term.en}`}
                              className={cn(
                                'mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-all',
                                isCopied
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 opacity-100 dark:text-emerald-400'
                                  : 'border-border/75 bg-background text-muted-foreground opacity-60 hover:border-foreground/30 hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100',
                              )}
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </div>

                          {/* Structured 【文法】/【语义】/【类型】 rows */}
                          {senses.length > 0 && (
                            <div className="mt-2 space-y-1.5">
                              {senses.map((sense, sIdx) => (
                                <div
                                  key={sIdx}
                                  className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                                >
                                  {sense.tag && (
                                    <span
                                      className={cn(
                                        'mt-0.5 shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none',
                                        tagBadgeStyle(sense.tag),
                                      )}
                                    >
                                      {sense.tag}
                                    </span>
                                  )}
                                  <p className="min-w-0 flex-1 text-foreground/80">{sense.body}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Optional usage note & ISO section ref */}
                          {(term.usage || term.reference) && (
                            <div className="mt-2 space-y-1">
                              {term.usage && (
                                <p className="border-l-2 border-amber-500/50 pl-2.5 text-xs leading-relaxed text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    {copy.usagePrefix}
                                  </span>
                                  {term.usage}
                                </p>
                              )}
                              {term.reference && (
                                <p className="font-mono text-[11px] text-muted-foreground/80">
                                  ISO {term.reference}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Direct cppreference Spec Links + Universal Search Action */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {links.map((link) => {
                              const linkLabel =
                                locale === 'en' ? (link.enLabel ?? link.label) : link.label;
                              return (
                                <Link
                                  key={`${link.slug}-${link.label}`}
                                  to={slugToRoute(link.slug, locale)}
                                  title={copy.specLinkTitle(linkLabel)}
                                  className="inline-flex max-w-full items-center gap-1 rounded border border-border/80 bg-secondary/40 px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:border-foreground/35 hover:bg-secondary"
                                >
                                  <span className="truncate">{linkLabel}</span>
                                  <ArrowUpRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                                </Link>
                              );
                            })}

                            <button
                              type="button"
                              onClick={() => openSearchWith(term.en || term.zh)}
                              title={copy.searchActionTitle(term.en || term.zh)}
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] transition-colors',
                                links.length > 0
                                  ? 'border-transparent text-muted-foreground/85 hover:border-border/80 hover:bg-secondary/50 hover:text-foreground'
                                  : 'border-border/70 bg-background/80 text-muted-foreground hover:border-foreground/30 hover:bg-secondary/50 hover:text-foreground',
                              )}
                            >
                              <span>{copy.searchAction}</span>
                              <ArrowUpRight className="h-3 w-3 shrink-0 opacity-75" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </HeatmapReveal>
      </div>
    </div>
  );
}
