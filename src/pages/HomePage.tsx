import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Canvas } from '@/components/canvasui/Canvas';
import { BorderBeam } from '@/components/ui/border-beam';
import { GlareHover } from '@/components/ui/glare-hover';
import { CppAsciiEmblem } from '@/components/home/CppAsciiEmblem';
import { QuickReferenceDirectory } from '@/components/home/QuickReferenceDirectory';
import { useApp } from '@/context/app-context';
import { ARCHIVE_META, UI_COPY } from '@/lib/i18n';
import { localePath, slugToRoute } from '@/lib/slug';

export function HomePage() {
  const { locale, isDark, setSearchOpen, bookmarks, recents, analytics } = useApp();
  const mastheadRef = useRef<HTMLElement>(null);
  const emblemAnchorRef = useRef<HTMLDivElement>(null);

  const copy = UI_COPY[locale].home;
  const meta = ARCHIVE_META[locale];

  const totalPages = analytics?.totals.totalPages ?? meta.fallbackPages;
  const headersCount = analytics?.totals.headersCount ?? meta.fallbackHeaders;
  const archiveDate = analytics?.archiveDate ?? meta.date;

  useEffect(() => {
    document.title =
      locale === 'zh' ? 'C++ 参考手册 — cppreference 中文' : 'C++ Reference — cppreference';
  }, [locale]);

  const standardJumps = useMemo(
    () => [
      { label: 'C++98', to: slugToRoute('cpp', locale) },
      { label: 'C++11', to: slugToRoute('cpp/11', locale) },
      { label: 'C++14', to: slugToRoute('cpp/14', locale) },
      { label: 'C++17', to: slugToRoute('cpp/17', locale) },
      { label: 'C++20', to: slugToRoute('cpp/20', locale) },
      { label: 'C++23', to: slugToRoute('cpp/23', locale) },
      { label: 'C++26', to: slugToRoute('cpp/26', locale) },
    ],
    [locale],
  );

  const utilityJumps = useMemo(
    () => [
      { label: copy.utilityAnalytics, to: localePath('/analytics', locale) },
      { label: copy.utilityHeaders, to: localePath('/headers', locale) },
      { label: copy.utilityGlossary, to: localePath('/glossary', locale) },
    ],
    [locale, copy.utilityAnalytics, copy.utilityHeaders, copy.utilityGlossary],
  );

  const quickHistory = useMemo(() => {
    const seen = new Set<string>();
    const combined: { slug: string; title: string }[] = [];
    for (const item of [...bookmarks, ...recents]) {
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      combined.push({ slug: item.slug, title: item.title });
      if (combined.length >= 5) break;
    }
    return combined;
  }, [bookmarks, recents]);

  return (
    <div className="mx-auto max-w-[1380px] border-x border-dashed border-border/65 bg-background">
      {/* ============================================================
          SECTION 1: COMPACT EDITORIAL MASTHEAD + CONVERGING ASCII C++ EMBLEM
         ============================================================ */}
      <section ref={mastheadRef} className="relative overflow-hidden border-b border-border/75">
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
          {/* Full-masthead converging C++ identifier swarm -> 3D ASCII emblem */}
          <CppAsciiEmblem
            isDark={isDark}
            stageRef={mastheadRef}
            anchorRef={emblemAnchorRef}
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 px-4 py-6 sm:px-6 sm:py-10 md:grid-cols-12 lg:px-10">
            {/* Left masthead column */}
            <div className="md:col-span-7">
              <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-foreground sm:text-[34px]">
                {copy.title}
              </h1>
              <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                {copy.subtitleSuffix(archiveDate, totalPages.toLocaleString())}
              </p>

              {/* Focal search trigger with restrained GlareHover + BorderBeam */}
              <div className="relative mt-4 max-w-xl overflow-hidden rounded-xl sm:mt-5">
                <GlareHover
                  background="transparent"
                  color={isDark ? '#ffffff' : '#097df6'}
                  opacity={isDark ? 0.1 : 0.08}
                  duration={520}
                  width="100%"
                  className="block rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="group relative flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-background/95 px-3.5 text-left shadow-xs transition-colors hover:border-foreground/30 focus-visible:border-foreground/50 focus-visible:outline-none"
                    aria-label={copy.searchAria}
                  >
                    <Search className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                    <span className="flex-1 truncate text-sm text-muted-foreground transition-colors group-hover:text-foreground/85">
                      {copy.searchPlaceholder}
                    </span>
                    <kbd className="hidden rounded border border-border bg-muted/70 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground sm:inline-block">
                      ⌘K
                    </kbd>
                  </button>
                </GlareHover>
                <BorderBeam
                  size={130}
                  duration={10}
                  colorFrom="#71717a"
                  colorTo="#097df6"
                  borderWidth={1}
                />
              </div>

              {/* Clean standard jump + tools links */}
              <nav
                aria-label={copy.jumpNavAria}
                className="mt-3.5 flex flex-col gap-y-1.5 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono">
                  {standardJumps.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      className="transition-colors hover:text-foreground"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
                <span aria-hidden="true" className="hidden text-border sm:inline">
                  |
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-sans">
                  {utilityJumps.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      className="transition-colors hover:text-foreground"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </nav>

              {/* Optional ultra-compact 1-line bookmarks/recents strip */}
              {quickHistory.length > 0 && (
                <div className="mt-3 flex items-center gap-1.5 overflow-x-auto text-xs [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
                  <span className="mr-0.5 shrink-0 text-[11px] text-muted-foreground/80">
                    {copy.recentLabel}
                  </span>
                  {quickHistory.map((item) => (
                    <Link
                      key={item.slug}
                      to={slugToRoute(item.slug, locale)}
                      title={item.title}
                      className="max-w-[168px] shrink-0 truncate rounded border border-border/80 bg-background/85 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground sm:max-w-[180px]"
                    >
                      {item.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Interactive hitbox anchor for the converging 3D ASCII C++ hexagon */}
            <div className="hidden md:col-span-5 md:flex md:items-center md:justify-center">
              <div
                ref={emblemAnchorRef}
                role="img"
                aria-label={copy.emblemAria}
                className="h-[224px] w-full max-w-[420px] cursor-grab select-none active:cursor-grabbing lg:h-[252px]"
              />
            </div>
          </div>
        </Canvas>
      </section>

      {/* ============================================================
          SECTION 2: COMPLETE REFERENCE INDEX (ABOVE THE FOLD)
         ============================================================ */}
      <QuickReferenceDirectory
        headersCount={headersCount}
        onOpenSearch={() => setSearchOpen(true)}
      />
    </div>
  );
}

export default HomePage;
