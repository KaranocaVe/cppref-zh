import { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookText,
  Check,
  Copy,
  Info,
  Lightbulb,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '@/context/app-context';
import { cn } from '@/lib/utils';
import type { GlossaryTerm } from '@/types/content';
import { MagicCard } from '@/components/ui/magic-card';
import { BlurFade } from '@/components/ui/blur-fade';
import { NumberTicker } from '@/components/ui/number-ticker';
import { DotPattern } from '@/components/ui/dot-pattern';
import { Highlighter } from '@/components/ui/highlighter';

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

const TAG_FILTERS: { id: TagFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: '类型', label: '类型' },
  { id: '语义', label: '语义' },
  { id: '文法', label: '文法' },
  { id: '执行', label: '执行' },
  { id: '语法', label: '语法' },
  { id: '标准库', label: '标准库' },
  { id: 'usage', label: '有使用建议' },
];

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
  // Any leading text before the first 【tag】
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
      return 'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case '语义':
      return 'border-purple-500/25 bg-purple-500/10 text-purple-700 dark:text-purple-300';
    case '文法':
    case '语法':
      return 'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
    case '执行':
    case '内存模型':
    case '内存':
      return 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300';
    case '标准库':
      return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    default:
      return 'border-border bg-secondary text-muted-foreground';
  }
}

function getInitialLetter(en: string): string {
  const ch = en.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(ch) ? ch : '#';
}

function GlossarySkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <div className="h-52 animate-pulse rounded-3xl border border-border bg-card/70" />
      <div className="h-12 animate-pulse rounded-2xl border border-border bg-card/70" />
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-36 animate-pulse rounded-2xl border border-border bg-card/70" />
        ))}
      </div>
    </div>
  );
}

export function GlossaryPage() {
  const { isDark, glossary, ensureGlossary } = useApp();

  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    void ensureGlossary();
  }, [ensureGlossary]);

  const stats = useMemo(() => {
    const list = glossary ?? [];
    const explained = list.filter((t) => t.explanation.trim().length > 0).length;
    const withAdvice = list.filter(hasUsageAdvice).length;
    const tagCounts: Record<TagFilter, number> = {
      all: list.length,
      类型: list.filter((t) => t.explanation.includes('【类型】')).length,
      语义: list.filter((t) => t.explanation.includes('【语义】')).length,
      文法: list.filter((t) => t.explanation.includes('【文法】')).length,
      执行: list.filter((t) => t.explanation.includes('【执行】')).length,
      语法: list.filter((t) => t.explanation.includes('【语法】')).length,
      标准库: list.filter((t) => t.explanation.includes('【标准库】')).length,
      usage: withAdvice,
    };
    return { total: list.length, explained, withAdvice, tagCounts };
  }, [glossary]);

  // Filtered list before letter jump/filter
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
        const hay = `${term.en} ${term.zh} ${term.explanation} ${term.usage ?? ''} ${term.reference ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [glossary, tagFilter, query]);

  // Available letters in current filtered set
  const letterCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of filteredTerms) {
      const ch = getInitialLetter(t.en);
      map[ch] = (map[ch] ?? 0) + 1;
    }
    return map;
  }, [filteredTerms]);

  // Group filtered terms alphabetically (and optionally narrow to pinned letter)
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
    if (activeLetter === letter) {
      setActiveLetter(null);
      return;
    }
    // If already showing all, scroll directly to the section smoothly; or toggle filter
    const el = document.getElementById(`glossary-letter-${letter}`);
    if (!activeLetter && el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setActiveLetter(letter);
    }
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
      // Ignore clipboard permission errors
    }
  };

  if (!glossary) {
    return <GlossarySkeleton />;
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      {/* Editorial Hero Banner */}
      <BlurFade delay={0.04} inView={false}>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <DotPattern
            width={24}
            height={24}
            cr={1}
            className="[mask-image:radial-gradient(560px_circle_at_90%_15%,white,transparent)] text-primary/25 dark:text-primary/18"
          />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <BookText className="h-3.5 w-3.5" />
                <span>zh.cppreference.com 官方译名规范</span>
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                C++ 标准
                <span className="mx-1.5">
                  <Highlighter
                    action="underline"
                    color={isDark ? '#a78bfa' : '#097df6'}
                    strokeWidth={2.2}
                    padding={2}
                  >
                    中英双语术语词典
                  </Highlighter>
                </span>
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                收录中文 cppreference 社区维护的全部 {stats.total} 条 ISO C++
                标准核心术语对照、文法/语义释义与工程译名约定。支持英文原词、中文标准译名与释义正文毫秒级全文检索。
              </p>
            </div>

            <div className="flex items-center gap-4 self-start rounded-2xl border border-border bg-background/85 px-5 py-3.5 backdrop-blur-sm lg:self-auto">
              <div>
                <div className="text-[11px] text-muted-foreground">双语词条</div>
                <div className="font-mono text-xl font-bold text-foreground">
                  <NumberTicker value={stats.total} />
                </div>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <div className="text-[11px] text-muted-foreground">含详细释义</div>
                <div className="font-mono text-xl font-bold text-primary">
                  <NumberTicker value={stats.explained} delay={0.08} />
                </div>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <div className="text-[11px] text-muted-foreground">语义分类</div>
                <div className="font-mono text-xl font-bold text-purple-600 dark:text-purple-400">
                  <NumberTicker value={15} delay={0.14} />
                </div>
              </div>
            </div>
          </div>

          {/* Search Input + Quick Tag Filters */}
          <div className="relative mt-6 flex flex-col gap-3 border-t border-border pt-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveLetter(null);
                }}
                placeholder="输入英文术语、中文译名或释义关键词（如 declarator、右值、访问）…"
                className="h-10 w-full rounded-xl border border-input bg-background pr-9 pl-10 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="清空搜索"
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Quick Tag Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {TAG_FILTERS.map((f) => {
                const active = tagFilter === f.id;
                const count = stats.tagCounts[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setTagFilter(f.id);
                      setActiveLetter(null);
                    }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                    )}
                  >
                    <span>{f.label}</span>
                    <span
                      className={cn(
                        'font-mono text-[10px]',
                        active ? 'text-primary-foreground/80' : 'text-muted-foreground/80',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </BlurFade>

      {/* Sticky A–Z Letter Jump & Filter Bar */}
      <nav
        aria-label="术语字母索引"
        className="sticky top-[60px] z-30 rounded-2xl border border-border/90 bg-background/88 px-3 py-2.5 shadow-2xs backdrop-blur-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveLetter(null)}
              className={cn(
                'h-7 cursor-pointer rounded-lg px-2.5 text-xs font-semibold transition-colors',
                activeLetter === null
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              全部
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
                  title={disabled ? `${letter}（无匹配词条）` : `${letter}（${count} 条）`}
                  onClick={() => handleLetterClick(letter)}
                  onDoubleClick={() => {
                    if (!disabled) setActiveLetter((prev) => (prev === letter ? null : letter));
                  }}
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-semibold transition-colors',
                    disabled && 'cursor-not-allowed text-muted-foreground/30',
                    !disabled && !isPinned && 'cursor-pointer text-foreground hover:bg-secondary hover:text-primary',
                    isPinned && 'cursor-pointer bg-primary text-primary-foreground',
                  )}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              匹配 <strong className="font-mono text-foreground">{filteredTerms.length}</strong> 条
            </span>
            {activeLetter && (
              <button
                type="button"
                onClick={() => setActiveLetter(null)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
              >
                仅看 {activeLetter}
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Editorial 2-Column Dictionary Cards Grouped by Letter */}
      {groupedSections.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-20 text-center">
          <Sparkles className="h-8 w-8 text-muted-foreground/60" />
          <p className="mt-3 text-sm font-semibold text-foreground">未找到匹配的术语条目</p>
          <p className="mt-1 text-xs text-muted-foreground">
            尝试切换其他语义分类标签，或清除搜索词。
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setTagFilter('all');
              setActiveLetter(null);
            }}
            className="mt-4 cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedSections.map(([letter, terms]) => (
            <section
              key={letter}
              id={`glossary-letter-${letter}`}
              className="scroll-mt-32 space-y-3.5"
            >
              {/* Letter Section Divider */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveLetter((prev) => (prev === letter ? null : letter))}
                  className={cn(
                    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border font-mono text-base font-bold transition-colors',
                    activeLetter === letter
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-primary hover:border-primary/40',
                  )}
                  title={activeLetter === letter ? '显示全部字母' : `仅筛选 ${letter} 开头词条`}
                >
                  {letter}
                </button>
                <div className="h-px flex-1 bg-border" />
                <span className="font-mono text-xs text-muted-foreground">{terms.length} 词条</span>
              </div>

              {/* 2-Column Editorial Dictionary Cards */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {terms.map((term, idx) => {
                  const senses = parseSenses(term.explanation);
                  const isCopied = copiedKey === term.en;
                  const adviceFlag = hasUsageAdvice(term);

                  return (
                    <MagicCard
                      key={`${term.en}-${idx}`}
                      gradientSize={210}
                      gradientColor={isDark ? '#1e293b70' : '#f1f5f999'}
                      gradientFrom="#097df6"
                      gradientTo="#a855f7"
                      className="rounded-2xl border border-border/85 bg-card transition-shadow hover:shadow-xs"
                    >
                      <article className="flex h-full flex-col justify-between p-4 sm:p-5">
                        <div>
                          {/* Header row: English term + Chinese translation badge + copy */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="break-words font-mono text-[15px] font-bold tracking-tight text-foreground">
                                {term.en}
                              </h3>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                                  {term.zh}
                                </span>
                                {term.reference && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                                    <BookMarked className="h-2.5 w-2.5" />
                                    {term.reference}
                                  </span>
                                )}
                                {!term.usage && adviceFlag && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                    <Lightbulb className="h-2.5 w-2.5" />
                                    含用法提示
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => void copyTerm(term)}
                              title="复制双语对照"
                              className={cn(
                                'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
                                isCopied
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground',
                              )}
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          {/* Structured Explanation Senses */}
                          {senses.length > 0 ? (
                            <div className="mt-3.5 space-y-2 border-t border-border/65 pt-3">
                              {senses.map((sense, sIdx) => (
                                <div
                                  key={sIdx}
                                  className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                                >
                                  {sense.tag && (
                                    <span
                                      className={cn(
                                        'mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                                        tagBadgeStyle(sense.tag),
                                      )}
                                    >
                                      {sense.tag}
                                    </span>
                                  )}
                                  <p className="min-w-0 flex-1 text-foreground/85">{sense.body}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-3 flex items-center gap-1.5 border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground">
                              <Info className="h-3 w-3 shrink-0 opacity-65" />
                              <span>标准译名直译对照条目</span>
                            </div>
                          )}

                          {/* Optional Explicit Usage Recommendation Callout */}
                          {term.usage && (
                            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              <div className="leading-relaxed">
                                <span className="font-semibold">使用建议：</span>
                                {term.usage}
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    </MagicCard>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
