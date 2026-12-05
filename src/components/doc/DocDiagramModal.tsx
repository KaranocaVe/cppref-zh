import { useEffect, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Lens } from '@/components/ui/lens';
import { useApp } from '@/context/app-context';
import { UI_COPY } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface DiagramInfo {
  src: string;
  alt: string;
}

export interface DocDiagramModalProps {
  diagram: DiagramInfo | null;
  onClose: () => void;
}

const ZOOM_OPTIONS = [1.8, 2.2, 3.0] as const;
type ZoomFactor = (typeof ZOOM_OPTIONS)[number];

function extractDiagramFilename(src: string): string {
  const cleanPath = src.split(/[?#]/)[0] ?? src;
  const lastSegment = cleanPath.split('/').pop() ?? cleanPath;
  let decoded = lastSegment;
  try {
    decoded = decodeURIComponent(lastSegment);
  } catch {
    // keep raw segment if malformed
  }
  // Strip MediaWiki thumbnail width prefix like "570px-math-atan2.png"
  return decoded.replace(/^\d+px-/, '');
}

export function DocDiagramModal({ diagram, onClose }: DocDiagramModalProps) {
  const { locale } = useApp();
  const copy = UI_COPY[locale].doc.diagram;
  const [zoom, setZoom] = useState<ZoomFactor>(2.2);

  useEffect(() => {
    if (!diagram) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [diagram, onClose]);

  const filename = diagram ? extractDiagramFilename(diagram.src) : '';
  const caption = diagram?.alt.trim() || filename;

  return (
    <AnimatePresence>
      {diagram && (
        <motion.div
          key="diagram-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={copy.dialogAria(caption)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-[min(94vw,1120px)] flex-col overflow-hidden rounded-2xl border border-border/90 bg-background/95 shadow-2xl backdrop-blur-xl sm:w-fit sm:min-w-[420px]"
          >
            {/* Header Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-border/80 px-3 py-2.5 sm:gap-4 sm:px-4">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span
                  title={caption}
                  className={cn(
                    'truncate text-xs font-medium text-foreground',
                    !diagram.alt.trim() && 'font-mono',
                  )}
                >
                  {caption}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Zoom Factor Switcher */}
                <div
                  role="group"
                  aria-label={copy.zoomAria}
                  className="inline-flex items-center rounded-lg border border-border/80 bg-secondary/60 p-0.5"
                >
                  {ZOOM_OPTIONS.map((factor) => {
                    const active = zoom === factor;
                    return (
                      <button
                        key={factor}
                        type="button"
                        onClick={() => setZoom(factor)}
                        aria-pressed={active}
                        className={cn(
                          'cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors sm:px-2',
                          active
                            ? 'bg-background text-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {factor.toFixed(1)}×
                      </button>
                    );
                  })}
                </div>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={copy.closeAria}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center gap-1 rounded-lg border border-border/80 bg-transparent text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:w-auto sm:px-2"
                >
                  <kbd className="hidden font-mono text-[10px] tracking-wider sm:inline">ESC</kbd>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Center Stage with Magic UI Lens */}
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-secondary/35 p-3 sm:p-6">
              <div className="max-w-full rounded-xl border border-border/80 bg-white shadow-sm">
                <Lens
                  zoomFactor={zoom}
                  lensSize={200}
                  ariaLabel={copy.lensAria(caption)}
                >
                  {/* Crisp pure-white canvas inside Lens prevents SVG transparency ghosting under magnification */}
                  <div className="flex min-h-[180px] w-full items-center justify-center bg-white p-4 sm:min-h-[220px] sm:min-w-[420px] sm:p-10">
                    <img
                      src={diagram.src}
                      alt={caption}
                      draggable={false}
                      className="block h-auto max-h-[68vh] w-auto max-w-full select-none object-contain sm:max-w-[min(82vw,960px)]"
                    />
                  </div>
                </Lens>
              </div>
            </div>

            {/* Quiet Footer Hint */}
            <div className="flex items-center justify-between gap-3 border-t border-border/75 px-3 py-2 text-[11px] text-muted-foreground sm:px-4">
              <span className="hidden sm:inline">{copy.desktopHint}</span>
              <span className="sm:hidden">{copy.mobileHint}</span>
              <a
                href={diagram.src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>{copy.openOriginal}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
