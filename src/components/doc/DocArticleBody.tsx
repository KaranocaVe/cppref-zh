import { useCallback, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { normalizeSlug, slugToRoute } from '@/lib/slug';
import type { CppStandardFilter } from '@/types/content';

export interface DocArticleBodyProps {
  slug: string;
  html: string;
  lang: 'cpp' | 'c' | 'meta';
  standardFilter: CppStandardFilter;
  onHashNavigate?: (hash: string) => void;
  onInspectDiagram?: (info: { src: string; alt: string }) => void;
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function buildGodboltUrl(code: string, lang: 'c++' | 'c'): string {
  const payload =
    lang === 'c'
      ? {
          sessions: [
            {
              id: 1,
              language: 'c',
              source: code,
              compilers: [{ id: 'cg142', options: '-std=c23 -O2' }],
            },
          ],
        }
      : {
          sessions: [
            {
              id: 1,
              language: 'c++',
              source: code,
              compilers: [{ id: 'g142', options: '-std=c++23 -O2' }],
            },
          ],
        };
  const b64 = encodeBase64Utf8(JSON.stringify(payload));
  return `https://godbolt.org/clientstate/${encodeURIComponent(b64)}`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy copy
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

interface CodeBlockMeta {
  badge: string;
  isOutput: boolean;
  godboltLang: 'c++' | 'c' | null;
}

function detectCodeBlockMeta(block: HTMLElement, pageLang: 'cpp' | 'c' | 'meta'): CodeBlockMeta {
  const cls = block.classList;
  if (
    cls.contains('mw-highlight-lang-text') ||
    cls.contains('mw-highlight-lang-output') ||
    cls.contains('mw-highlight-lang-console') ||
    cls.contains('mw-highlight-lang-plain')
  ) {
    return {
      badge: '输出',
      isOutput: true,
      godboltLang: null,
    };
  }
  if (cls.contains('mw-highlight-lang-c')) {
    return {
      badge: 'C',
      isOutput: false,
      godboltLang: 'c',
    };
  }
  if (cls.contains('mw-highlight-lang-cpp')) {
    return {
      badge: 'C++',
      isOutput: false,
      godboltLang: 'c++',
    };
  }
  if (pageLang === 'c') {
    return {
      badge: 'C',
      isOutput: false,
      godboltLang: 'c',
    };
  }
  return {
    badge: 'C++',
    isOutput: false,
    godboltLang: 'c++',
  };
}

function isRunnableSnippet(code: string): boolean {
  return /\bint\s+main\s*\(/.test(code) || /^\s*#\s*include\b/m.test(code);
}

function scrollToHashTarget(rawHash: string) {
  const clean = rawHash.replace(/^#/, '');
  if (!clean) return;
  let decoded = clean;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    // keep raw hash if malformed
  }
  const target = document.getElementById(decoded) || document.getElementById(clean);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function resolveDiagramSrc(img: HTMLImageElement): string {
  const srcset = img.getAttribute('srcset');
  if (srcset) {
    let bestUrl: string | null = null;
    let bestDensity = 1;
    for (const part of srcset.split(',')) {
      const tokens = part.trim().split(/\s+/);
      const candidate = tokens[0];
      if (!candidate || !candidate.startsWith('/common/images/')) continue;
      const descriptor = tokens[1] ?? '1x';
      const match = descriptor.match(/^([\d.]+)x$/i);
      const density = match ? Number.parseFloat(match[1]) : 1;
      if (density >= bestDensity) {
        bestDensity = density;
        bestUrl = candidate;
      }
    }
    if (bestUrl) return bestUrl;
  }
  return img.getAttribute('src') || img.src;
}

function createZoomInSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '11');
  circle.setAttribute('cy', '11');
  circle.setAttribute('r', '8');
  svg.appendChild(circle);

  const lines: [string, string, string, string][] = [
    ['21', '21', '16.65', '16.65'],
    ['11', '8', '11', '14'],
    ['8', '11', '14', '11'],
  ];
  for (const [x1, y1, x2, y2] of lines) {
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    svg.appendChild(line);
  }
  return svg;
}

export function DocArticleBody({
  slug,
  html,
  lang,
  standardFilter,
  onHashNavigate,
  onInspectDiagram,
}: DocArticleBodyProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Populate raw HTML and run one-time DOM post-enhancements per article load.
  // Because React does not manage children via dangerouslySetInnerHTML here,
  // toggling `standardFilter` or dark mode updates attributes/classes without
  // tearing down table wrappers or code block toolbars.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ac = new AbortController();
    const timers: number[] = [];

    container.innerHTML = html;

    // 1. Relax inline max-width clipping on declaration syntax blocks inside tables
    const inlineDeclHighlights = container.querySelectorAll<HTMLElement>('td .mw-highlight');
    inlineDeclHighlights.forEach((el) => {
      if (el.style.maxWidth) el.style.maxWidth = 'none';
      if (el.style.overflowX === 'hidden') el.style.overflowX = 'visible';
    });

    // 2. Wrap wide reference tables in horizontal scroll containers
    const tables = container.querySelectorAll<HTMLTableElement>(
      'table.t-dcl-begin, table.t-dsc-begin, table.t-par-begin, table.t-rev-begin, table.wikitable, table.dsctable',
    );
    tables.forEach((table) => {
      if (table.closest('.cppref-table-wrap') || !table.parentNode) return;
      const wrap = document.createElement('div');
      wrap.className = 'cppref-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // 3. Enhance standalone code blocks & example blocks with quiet monochrome toolbar
    const codeCandidates = container.querySelectorAll<HTMLElement>(
      'div.mw-highlight:not(td .mw-highlight):not(span .mw-highlight), .t-example .mw-highlight',
    );
    const seen = new Set<HTMLElement>();

    codeCandidates.forEach((block) => {
      if (seen.has(block)) return;
      seen.add(block);
      if (block.closest('.cppref-code-shell') || !block.parentNode) return;

      const pre = block.querySelector('pre');
      if (!pre) return;

      const code = (pre.textContent ?? '').replace(/^\n/, '').replace(/\n$/, '');
      const meta = detectCodeBlockMeta(block, lang);
      const runnable = !meta.isOutput && meta.godboltLang !== null && isRunnableSnippet(code);

      const shell = document.createElement('div');
      shell.className = 'cppref-code-shell';

      const toolbar = document.createElement('div');
      toolbar.className = 'cppref-code-toolbar';

      // Left: plain monospace language label
      const langLabel = document.createElement('span');
      langLabel.className = 'font-mono text-[11px] font-medium tracking-wide text-muted-foreground';
      langLabel.textContent = meta.badge;

      // Right: quiet monochrome ghost actions (复制 · Godbolt ↗)
      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className =
        'cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground';
      copyBtn.textContent = '复制';

      let resetTimer: number | undefined;
      copyBtn.addEventListener(
        'click',
        () => {
          void copyTextToClipboard(code).then((ok) => {
            if (!ok || ac.signal.aborted) return;
            copyBtn.textContent = '已复制';
            copyBtn.classList.add('text-foreground');
            if (resetTimer !== undefined) window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
              copyBtn.textContent = '复制';
              copyBtn.classList.remove('text-foreground');
            }, 1800);
            timers.push(resetTimer);
          });
        },
        { signal: ac.signal },
      );

      actions.appendChild(copyBtn);

      if (runnable && meta.godboltLang) {
        const sep = document.createElement('span');
        sep.className = 'select-none text-[11px] text-muted-foreground/45';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
        actions.appendChild(sep);

        const runLink = document.createElement('a');
        runLink.href = buildGodboltUrl(code, meta.godboltLang);
        runLink.target = '_blank';
        runLink.rel = 'noopener noreferrer';
        runLink.title = '在 Compiler Explorer (Godbolt) 中编译运行此示例';
        runLink.className =
          'rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground! no-underline! transition-colors hover:bg-secondary/80 hover:text-foreground! hover:no-underline!';
        runLink.textContent = 'Godbolt ↗';
        actions.appendChild(runLink);
      }

      toolbar.appendChild(langLabel);
      toolbar.appendChild(actions);

      block.parentNode.insertBefore(shell, block);
      shell.appendChild(toolbar);
      shell.appendChild(block);
    });

    // 4. Enhance cppreference diagrams with interactive Lens inspection affordance
    const diagramImages = container.querySelectorAll<HTMLImageElement>(
      'img[src^="/common/images/"]',
    );
    diagramImages.forEach((img) => {
      if (img.closest('.cppref-diagram-wrap') || !img.parentNode) return;

      // Remove legacy MediaWiki image maps pointing to broken relative .html files
      // so clicking anywhere on inheritance diagrams opens the Lens inspector.
      if (img.hasAttribute('usemap')) {
        img.removeAttribute('usemap');
      }

      const figure = document.createElement('figure');
      figure.className =
        'cppref-diagram-wrap group relative my-3.5 inline-block max-w-full cursor-zoom-in align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:rounded-xl';
      figure.setAttribute('role', 'button');
      figure.setAttribute('tabindex', '0');
      figure.setAttribute('aria-label', '点击放大镜精读图表');

      // Move default vertical margin from img onto figure so the hover badge hugs the frame
      img.style.margin = '0';
      img.style.display = 'block';

      const badge = document.createElement('span');
      badge.setAttribute('aria-hidden', 'true');
      badge.className =
        'pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2 py-1 text-[11px] font-medium leading-none text-foreground/85 opacity-0 shadow-sm backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100';
      badge.appendChild(createZoomInSvg());
      badge.appendChild(document.createTextNode('点击放大镜精读'));

      img.parentNode.insertBefore(figure, img);
      figure.appendChild(img);
      figure.appendChild(badge);
    });

    return () => {
      ac.abort();
      for (const t of timers) {
        window.clearTimeout(t);
      }
    };
  }, [slug, html, lang]);

  // Delegated SPA link & diagram inspection interception
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;

      // Check diagram click BEFORE <a> handling (MediaWiki often wraps diagrams in <a target="_blank">)
      const diagramWrap = target?.closest('.cppref-diagram-wrap');
      const directDiagramImg =
        target instanceof HTMLImageElement &&
        (target.getAttribute('src') ?? '').startsWith('/common/images/')
          ? target
          : null;
      const diagramImg =
        directDiagramImg ??
        diagramWrap?.querySelector<HTMLImageElement>('img[src^="/common/images/"]') ??
        null;

      if (diagramImg && onInspectDiagram) {
        e.preventDefault();
        e.stopPropagation();
        onInspectDiagram({
          src: resolveDiagramSrc(diagramImg),
          alt: (diagramImg.getAttribute('alt') || diagramImg.getAttribute('title') || '').trim(),
        });
        return;
      }

      const anchor = target?.closest('a');
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const docSlug = anchor.getAttribute('data-doc-slug');
      if (docSlug) {
        e.preventDefault();
        const docHash = anchor.getAttribute('data-doc-hash') || undefined;
        const normalizedTarget = normalizeSlug(docSlug);

        if (normalizedTarget === slug && docHash) {
          scrollToHashTarget(docHash);
          navigate(slugToRoute(normalizedTarget, docHash));
          onHashNavigate?.(docHash);
          return;
        }

        navigate(slugToRoute(normalizedTarget, docHash));
        return;
      }

      const href = anchor.getAttribute('href');
      if (!href) return;

      if (href.startsWith('#')) {
        e.preventDefault();
        const hash = href.slice(1);
        scrollToHashTarget(hash);
        navigate({ hash: href });
        onHashNavigate?.(hash);
        return;
      }

      if (href.startsWith('/doc/')) {
        e.preventDefault();
        navigate(href);
      }
    },
    [slug, navigate, onHashNavigate, onInspectDiagram],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      const diagramWrap = target?.closest('.cppref-diagram-wrap');
      if (!diagramWrap || !onInspectDiagram) return;
      const diagramImg = diagramWrap.querySelector<HTMLImageElement>('img[src^="/common/images/"]');
      if (!diagramImg) return;
      e.preventDefault();
      onInspectDiagram({
        src: resolveDiagramSrc(diagramImg),
        alt: (diagramImg.getAttribute('alt') || diagramImg.getAttribute('title') || '').trim(),
      });
    },
    [onInspectDiagram],
  );

  return (
    <div
      ref={containerRef}
      className="cppref-article min-w-0"
      data-std-filter={standardFilter}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    />
  );
}
