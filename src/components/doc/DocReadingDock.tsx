import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Hash,
  Search,
  Star,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatNavLabel } from '@/components/doc/DocSidebar';
import { Dock, DockIcon } from '@/components/ui/dock';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

export interface DocReadingDockProps {
  prev?: { label: string; slug: string };
  next?: { label: string; slug: string };
  header?: string;
  copiedHeader: boolean;
  onCopyHeader: () => void;
  bookmarked: boolean;
  onToggleBookmark: () => void;
  onOpenSearch: () => void;
}

const SCROLL_SHOW_THRESHOLD = 360;

const DOCK_ICON_CLASS =
  'group relative rounded-xl p-0! text-muted-foreground transition-colors hover:bg-secondary/90 hover:text-foreground [&>div]:flex [&>div]:h-full [&>div]:w-full [&>div]:items-center [&>div]:justify-center';

const DOCK_ACTION_CLASS =
  'flex h-full w-full cursor-pointer items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60';

const TOOLTIP_CLASS =
  'pointer-events-none absolute -top-9 left-1/2 z-40 hidden max-w-[240px] -translate-x-1/2 translate-y-1 truncate rounded-md border border-border/85 bg-popover/95 px-2 py-1 text-[11px] font-medium leading-none text-popover-foreground opacity-0 shadow-md backdrop-blur-md transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 [@media(hover:hover)]:block';

export function DocReadingDock({
  prev,
  next,
  header,
  copiedHeader,
  onCopyHeader,
  bookmarked,
  onToggleBookmark,
  onOpenSearch,
}: DocReadingDockProps) {
  const { locale } = useApp();
  const docCopy = UI_COPY[locale].doc;
  const dockCopy = docCopy.dock;
  const [visible, setVisible] = useState(
    () => typeof window !== 'undefined' && window.scrollY > SCROLL_SHOW_THRESHOLD,
  );

  useEffect(() => {
    const updateVisibility = () => {
      const shouldShow = window.scrollY > SCROLL_SHOW_THRESHOLD;
      setVisible((prevVisible) => (prevVisible === shouldShow ? prevVisible : shouldShow));
    };

    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    return () => window.removeEventListener('scroll', updateVisibility);
  }, []);

  const prevLabel = prev ? formatNavLabel(prev.label) : undefined;
  const nextLabel = next ? formatNavLabel(next.label) : undefined;

  return (
    <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 sm:bottom-5">
      <AnimatePresence>
        {visible && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto"
            role="toolbar"
            aria-label={dockCopy.toolbarAria}
          >
          <Dock
            iconSize={34}
            iconMagnification={44}
            iconDistance={100}
            direction="middle"
            className="mt-0 h-12 gap-1 rounded-2xl border border-border/85 bg-background/88 px-2 py-1 shadow-lg backdrop-blur-xl"
          >
            {/* 1. Previous document */}
            <DockIcon
              className={cn(
                DOCK_ICON_CLASS,
                !prev &&
                  'cursor-not-allowed opacity-35 hover:bg-transparent hover:text-muted-foreground',
              )}
            >
              {prev ? (
                <Link
                  to={slugToRoute(prev.slug, locale)}
                  aria-label={`${docCopy.prevPage}: ${prevLabel}`}
                  className={DOCK_ACTION_CLASS}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              ) : (
                <span
                  role="button"
                  aria-disabled="true"
                  aria-label={docCopy.noPrevPage}
                  className="flex h-full w-full cursor-not-allowed items-center justify-center rounded-xl"
                >
                  <ArrowLeft className="h-4 w-4" />
                </span>
              )}
              <span className={TOOLTIP_CLASS} role="tooltip">
                {prev ? `${docCopy.prevPage} · ${prevLabel}` : docCopy.noPrevPage}
              </span>
            </DockIcon>

            <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />

            {/* 2. Global search */}
            <DockIcon className={DOCK_ICON_CLASS}>
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label={dockCopy.search}
                className={DOCK_ACTION_CLASS}
              >
                <Search className="h-4 w-4" />
              </button>
              <span className={TOOLTIP_CLASS} role="tooltip">
                {dockCopy.searchTooltip}
              </span>
            </DockIcon>

            {/* 3. Copy #include <header> */}
            {header && (
              <DockIcon className={DOCK_ICON_CLASS}>
                <button
                  type="button"
                  onClick={onCopyHeader}
                  aria-label={docCopy.copyIncludeTitle(header)}
                  className={DOCK_ACTION_CLASS}
                >
                  {copiedHeader ? (
                    <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Hash className="h-4 w-4" />
                  )}
                </button>
                <span className={cn(TOOLTIP_CLASS, !copiedHeader && 'font-mono')} role="tooltip">
                  {copiedHeader ? dockCopy.copiedInclude : docCopy.copyIncludeTitle(header)}
                </span>
              </DockIcon>
            )}

            {/* 4. Bookmark toggle */}
            <DockIcon
              className={cn(
                DOCK_ICON_CLASS,
                bookmarked && 'bg-secondary/85 text-foreground',
              )}
            >
              <button
                type="button"
                onClick={onToggleBookmark}
                aria-pressed={bookmarked}
                aria-label={bookmarked ? docCopy.bookmarkRemove : docCopy.bookmarkAdd}
                className={DOCK_ACTION_CLASS}
              >
                <Star className={cn('h-4 w-4', bookmarked && 'fill-current')} />
              </button>
              <span className={TOOLTIP_CLASS} role="tooltip">
                {bookmarked ? docCopy.bookmarkSavedTitle : docCopy.bookmarkAdd}
              </span>
            </DockIcon>

            {/* 5. Back to top */}
            <DockIcon className={DOCK_ICON_CLASS}>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                aria-label={dockCopy.backToTop}
                className={DOCK_ACTION_CLASS}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <span className={TOOLTIP_CLASS} role="tooltip">
                {dockCopy.backToTop}
              </span>
            </DockIcon>

            <span className="mx-0.5 h-4 w-px shrink-0 bg-border/80" aria-hidden="true" />

            {/* 6. Next document */}
            <DockIcon
              className={cn(
                DOCK_ICON_CLASS,
                !next &&
                  'cursor-not-allowed opacity-35 hover:bg-transparent hover:text-muted-foreground',
              )}
            >
              {next ? (
                <Link
                  to={slugToRoute(next.slug, locale)}
                  aria-label={`${docCopy.nextPage}: ${nextLabel}`}
                  className={DOCK_ACTION_CLASS}
                >
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <span
                  role="button"
                  aria-disabled="true"
                  aria-label={docCopy.noNextPage}
                  className="flex h-full w-full cursor-not-allowed items-center justify-center rounded-xl"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              )}
              <span className={TOOLTIP_CLASS} role="tooltip">
                {next ? `${docCopy.nextPage} · ${nextLabel}` : docCopy.noNextPage}
              </span>
            </DockIcon>
          </Dock>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
