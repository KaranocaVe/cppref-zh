import { useEffect, useMemo, useRef, useState } from 'react';
import { ProgressiveBlur } from '@/components/ui/progressive-blur';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { DocHeading } from '@/types/content';

export interface DocTocProps {
  slug: string;
  headings: DocHeading[];
  activeHash?: string;
}

export function DocToc({ slug, headings, activeHash }: DocTocProps) {
  const { locale } = useApp();
  const copy = UI_COPY[locale].doc.toc;
  const [activeId, setActiveId] = useState<string>(() => headings[0]?.id ?? '');
  const [showTopBlur, setShowTopBlur] = useState(false);
  const [showBackTop, setShowBackTop] = useState(false);
  const scrollListRef = useRef<HTMLDivElement>(null);

  const minLevel = useMemo(() => {
    if (headings.length === 0) return 2;
    return Math.min(...headings.map((h) => h.level));
  }, [headings]);

  // Reset active heading when switching pages or hash targets
  useEffect(() => {
    if (activeHash) {
      let decoded = activeHash.replace(/^#/, '');
      try {
        decoded = decodeURIComponent(decoded);
      } catch {
        // keep raw
      }
      if (headings.some((h) => h.id === decoded)) {
        setActiveId(decoded);
        return;
      }
    }
    setActiveId(headings[0]?.id ?? '');
  }, [slug, headings, activeHash]);

  // IntersectionObserver scroll-spy for active heading tracking
  useEffect(() => {
    const onWindowScrollForTop = () => {
      setShowBackTop(window.scrollY > 360);
    };

    if (headings.length === 0) {
      onWindowScrollForTop();
      window.addEventListener('scroll', onWindowScrollForTop, { passive: true });
      return () => window.removeEventListener('scroll', onWindowScrollForTop);
    }

    const elements: HTMLElement[] = [];
    const seen = new Set<string>();
    for (const h of headings) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      const el = document.getElementById(h.id);
      if (el) elements.push(el);
    }

    if (elements.length === 0) {
      onWindowScrollForTop();
      window.addEventListener('scroll', onWindowScrollForTop, { passive: true });
      return () => window.removeEventListener('scroll', onWindowScrollForTop);
    }

    const visibleIds = new Set<string>();

    const pickActive = () => {
      // Near the bottom of the page, highlight the last heading
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        setActiveId(elements[elements.length - 1].id);
        return;
      }

      if (visibleIds.size > 0) {
        for (const el of elements) {
          if (visibleIds.has(el.id)) {
            setActiveId(el.id);
            return;
          }
        }
      }

      // Fallback when scrolling through a tall section between headings
      let current = elements[0].id;
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= 116) {
          current = el.id;
        } else {
          break;
        }
      }
      setActiveId(current);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id);
          } else {
            visibleIds.delete(entry.target.id);
          }
        }
        pickActive();
      },
      {
        rootMargin: '-72px 0px -68% 0px',
        threshold: [0, 1],
      },
    );

    elements.forEach((el) => observer.observe(el));

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setShowBackTop(window.scrollY > 360);
        if (visibleIds.size === 0) {
          pickActive();
        }
      });
    };

    setShowBackTop(window.scrollY > 360);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [slug, headings]);

  // Keep active TOC link visible inside TOC scroll container without moving page scroll
  useEffect(() => {
    const container = scrollListRef.current;
    if (!container || !activeId) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-toc-id="${CSS.escape(activeId)}"]`,
    );
    if (!activeEl) return;

    const cRect = container.getBoundingClientRect();
    const eRect = activeEl.getBoundingClientRect();
    if (eRect.top < cRect.top + 28) {
      container.scrollTo({
        top: Math.max(0, container.scrollTop - (cRect.top + 28 - eRect.top)),
        behavior: 'smooth',
      });
    } else if (eRect.bottom > cRect.bottom - 44) {
      container.scrollTo({
        top: container.scrollTop + (eRect.bottom - (cRect.bottom - 44)),
        behavior: 'smooth',
      });
    }
  }, [activeId]);

  const handleJump = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveId(id);
      window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
    }
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside
      className="sticky top-[68px] hidden shrink-0 self-start xl:block xl:w-52"
      aria-label={copy.heading}
    >
      <div className="flex max-h-[calc(100vh-5.25rem)] flex-col">
        <div className="mb-3 text-xs font-medium text-muted-foreground">{copy.heading}</div>

        {headings.length === 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground/70">{copy.empty}</p>
        ) : (
          <div className="relative min-h-0 flex-1 overflow-hidden">
            {showTopBlur && (
              <ProgressiveBlur
                position="top"
                height="20px"
                blurLevels={[0.5, 1, 2, 4, 6, 8]}
              />
            )}

            <nav
              ref={scrollListRef}
              onScroll={(e) => setShowTopBlur(e.currentTarget.scrollTop > 8)}
              className="max-h-[calc(100vh-11rem)] overflow-y-auto pr-2 pb-10 [scrollbar-width:thin]"
            >
              <ul className="relative space-y-0.5 border-l border-border/70">
                {headings.map((h, idx) => {
                  const isActive = activeId === h.id;
                  const depth = Math.max(0, h.level - minLevel);
                  return (
                    <li key={`${h.id}-${idx}`}>
                      <button
                        type="button"
                        data-toc-id={h.id}
                        onClick={() => handleJump(h.id)}
                        title={h.text}
                        className={cn(
                          'relative -ml-px block w-full cursor-pointer border-l-2 py-1 pr-2 text-left text-xs leading-snug transition-colors',
                          depth === 0 && 'pl-3',
                          depth === 1 && 'pl-5',
                          depth >= 2 && 'pl-7 text-[11px]',
                          isActive
                            ? 'border-foreground font-medium text-foreground'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span className="line-clamp-2">{h.text}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <ProgressiveBlur
              position="bottom"
              height="36px"
              blurLevels={[0.5, 1, 2, 4, 8, 12]}
            />
          </div>
        )}

        {showBackTop && (
          <div className="mt-3 border-t border-border/60 pt-2.5">
            <button
              type="button"
              onClick={handleScrollTop}
              className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {copy.backToTop}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
