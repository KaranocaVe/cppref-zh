import { useCallback, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { UI_COPY } from '@/lib/i18n';
import { normalizeSlug, slugToRoute } from '@/lib/slug';
import type { CppStandardFilter, SiteLocale } from '@/types/content';

export interface DocArticleBodyProps {
  slug: string;
  locale: SiteLocale;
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

function detectCodeBlockMeta(
  block: HTMLElement,
  pageLang: 'cpp' | 'c' | 'meta',
  outputBadge: string,
): CodeBlockMeta {
  const cls = block.classList;
  if (
    cls.contains('mw-highlight-lang-text') ||
    cls.contains('mw-highlight-lang-output') ||
    cls.contains('mw-highlight-lang-console') ||
    cls.contains('mw-highlight-lang-plain')
  ) {
    return {
      badge: outputBadge,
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

function rewriteImageUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  const commonIdx = url.indexOf('common/images/');
  if (commonIdx !== -1) return '/' + url.slice(commonIdx);
  const uploadIdx = url.indexOf('upload.cppreference.com/images/');
  if (uploadIdx !== -1) {
    return '/common/images/' + url.slice(uploadIdx + 'upload.cppreference.com/images/'.length);
  }
  return null;
}

function resolveDiagramSrc(img: HTMLImageElement): string {
  const srcset = img.getAttribute('srcset');
  if (srcset) {
    let bestUrl: string | null = null;
    let bestDensity = 1;
    for (const part of srcset.split(',')) {
      const tokens = part.trim().split(/\s+/);
      const rawCandidate = tokens[0];
      if (!rawCandidate) continue;
      const candidate = rawCandidate.startsWith('/common/images/')
        ? rawCandidate
        : rewriteImageUrl(rawCandidate);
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

function createChevronSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('cppref-collapsible-chevron');

  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', '6 9 12 15 18 9');
  svg.appendChild(poly);
  return svg;
}

/**
 * Splits MediaWiki RemexHTML flattened `t-dcl-rev-begin` ... `t-dcl-rev-end` markers
 * back into real `<tbody class="t-dcl-rev">` groups, merges `t-dcl-rev-aux` rowspan="142"
 * cells with exact row counts onto the first declaration row, and tags every `tr.t-dcl`
 * cell with explicit semantic classes (`cppref-dcl-code-cell`, `cppref-dcl-num-cell`,
 * `cppref-dcl-note-cell`) so columns never drift or clip.
 */
function normalizeDeclarationTables(container: HTMLElement) {
  const declTables = container.querySelectorAll<HTMLTableElement>('table.t-dcl-begin');

  declTables.forEach((table) => {
    const hasRevMarkers = Boolean(
      table.querySelector('tr.t-dcl-rev-begin, tr.t-dcl-rev-aux'),
    );

    if (hasRevMarkers) {
      const allRows = Array.from(table.querySelectorAll<HTMLTableRowElement>(':scope > tbody > tr, :scope > tr'));
      const newBodies: HTMLTableSectionElement[] = [];

      let currentNormal: HTMLTableSectionElement | null = null;
      let inRev = false;
      let revClasses: string[] = [];
      let revRows: HTMLTableRowElement[] = [];

      const flushNormal = () => {
        if (currentNormal && currentNormal.rows.length > 0) {
          newBodies.push(currentNormal);
        }
        currentNormal = null;
      };

      const flushRev = () => {
        if (revRows.length === 0) {
          inRev = false;
          revClasses = [];
          return;
        }

        const tbody = document.createElement('tbody');
        tbody.classList.add('t-dcl-rev');
        for (const cls of revClasses) {
          if (cls && cls !== 't-dcl-rev-begin') tbody.classList.add(cls);
        }

        const auxRow = revRows.find((r) => r.classList.contains('t-dcl-rev-aux')) ?? null;
        const bodyRows = revRows.filter(
          (r) => !r.classList.contains('t-dcl-rev-aux') && !r.classList.contains('t-dcl-sep'),
        );
        const dclRows = bodyRows.filter((r) => r.classList.contains('t-dcl'));

        if (auxRow && dclRows.length > 0) {
          const auxCells = Array.from(auxRow.cells);
          const hasNum =
            tbody.classList.contains('t-dcl-rev-num') ||
            Boolean(auxCells[1]?.hasAttribute('rowspan') && auxCells[1].textContent?.trim());
          const hasNotes =
            tbody.classList.contains('t-dcl-rev-notes') ||
            Boolean(auxCells[2]?.hasAttribute('rowspan') && auxCells[2].textContent?.trim());

          const firstRow = dclRows[0];
          const spanCount = bodyRows.length;

          // Tag code cell on every dcl row first
          dclRows.forEach((row) => {
            if (row.cells[0]) row.cells[0].classList.add('cppref-dcl-code-cell');
          });

          if (hasNum && auxCells[1]) {
            const numCell = auxCells[1];
            numCell.rowSpan = spanCount;
            numCell.classList.remove('t-dcl-nopad');
            numCell.classList.add('cppref-dcl-num-cell');

            if (firstRow.cells[1]) {
              firstRow.replaceChild(numCell, firstRow.cells[1]);
            } else {
              firstRow.appendChild(numCell);
            }

            // Remove dummy col-2 (usually td.t-dcl-nopad) from subsequent rows in this group
            for (let i = 1; i < dclRows.length; i++) {
              const row = dclRows[i];
              if (row.cells.length >= 3) {
                row.deleteCell(1);
              } else if (row.cells.length === 2 && row.cells[1].classList.contains('t-dcl-nopad')) {
                row.deleteCell(1);
              }
            }
          }

          if (hasNotes && auxCells[2]) {
            const noteCell = auxCells[2];
            noteCell.rowSpan = spanCount;
            noteCell.classList.remove('t-dcl-nopad');
            noteCell.classList.add('cppref-dcl-note-cell');

            const firstLastIdx = firstRow.cells.length - 1;
            if (firstLastIdx >= 1 && firstRow.cells[firstLastIdx] !== auxCells[1]) {
              firstRow.replaceChild(noteCell, firstRow.cells[firstLastIdx]);
            } else {
              firstRow.appendChild(noteCell);
            }

            for (let i = 1; i < dclRows.length; i++) {
              const row = dclRows[i];
              if (row.cells.length >= 2) {
                row.deleteCell(row.cells.length - 1);
              }
            }
          } else {
            // Each row keeps its own right-hand version/notes cell
            dclRows.forEach((row, idx) => {
              const lastCell = row.cells[row.cells.length - 1];
              if (lastCell && lastCell !== row.cells[0] && !lastCell.classList.contains('cppref-dcl-num-cell')) {
                lastCell.classList.add('cppref-dcl-note-cell');
              }
              if (!hasNum && idx === 0 && row.cells.length >= 3) {
                row.cells[1].classList.add('cppref-dcl-num-cell');
              }
            });
          }

          bodyRows.forEach((r) => tbody.appendChild(r));
        } else {
          // Fallback if no auxRow found
          bodyRows.forEach((r) => tbody.appendChild(r));
        }

        if (tbody.rows.length > 0) {
          newBodies.push(tbody);
        }

        inRev = false;
        revClasses = [];
        revRows = [];
      };

      for (const row of allRows) {
        if (row.classList.contains('t-dcl-rev-begin')) {
          flushNormal();
          flushRev();
          inRev = true;
          revClasses = Array.from(row.classList);
          revRows = [];
          continue;
        }
        if (row.classList.contains('t-dcl-rev-end')) {
          flushRev();
          continue;
        }
        if (inRev) {
          revRows.push(row);
        } else {
          if (!currentNormal) currentNormal = document.createElement('tbody');
          currentNormal.appendChild(row);
        }
      }

      flushNormal();
      flushRev();

      // Swap old tbodies for cleanly partitioned tbodies
      const oldChildren = Array.from(table.children);
      for (const child of oldChildren) {
        if (child.tagName === 'TBODY' || child.tagName === 'TR') {
          child.remove();
        }
      }
      for (const tb of newBodies) {
        table.appendChild(tb);
      }
    }

    // Tag all standard (non-rev) tr.t-dcl rows with explicit cell role classes
    const standardRows = table.querySelectorAll<HTMLTableRowElement>(
      ':scope > tbody:not(.t-dcl-rev) > tr.t-dcl',
    );
    standardRows.forEach((row) => {
      if (row.cells[0]) row.cells[0].classList.add('cppref-dcl-code-cell');
      if (row.cells.length >= 3) {
        row.cells[1].classList.add('cppref-dcl-num-cell');
        row.cells[2].classList.add('cppref-dcl-note-cell');
      } else if (row.cells.length === 2) {
        const second = row.cells[1];
        const text = second.textContent?.trim() ?? '';
        if (/^\(\d+[a-zA-Z]?\)$/.test(text)) {
          second.classList.add('cppref-dcl-num-cell');
        } else {
          second.classList.add('cppref-dcl-note-cell');
        }
      }
    });
  });
}

/**
 * Turns MediaWiki `table.mw-collapsible` blocks (e.g. "延伸内容" on value_category/lambda)
 * into clean, dual-theme interactive disclosure cards, and strips legacy white/silver inline styles.
 */
function enhanceCollapsibles(
  container: HTMLElement,
  ac: AbortController,
  labels: { expand: string; collapse: string; expandDetail: string },
) {
  const collapsibles = container.querySelectorAll<HTMLTableElement>('table.mw-collapsible');

  collapsibles.forEach((table) => {
    // Strip legacy 15em vertical header height on compiler support tables
    if (table.classList.contains('t-compiler-support-top') || table.classList.contains('t-standard-library-support-top')) {
      table.querySelectorAll<HTMLTableRowElement>('tr').forEach((tr) => {
        if (tr.style.height) tr.style.height = '';
      });
    }

    const isDataTable = table.classList.contains('wikitable');
    const startsCollapsed = table.classList.contains('mw-collapsed');

    if (isDataTable && !startsCollapsed) {
      return;
    }

    const firstRow = table.rows[0];
    if (!firstRow) return;
    const headerCell = firstRow.querySelector<HTMLTableCellElement>('th, td');
    if (!headerCell) return;

    // Strip MediaWiki light-only inline styling so light & dark tokens apply cleanly
    table.style.background = '';
    table.style.backgroundColor = '';
    table.style.border = '';
    table.style.padding = '';
    table.style.margin = '';

    headerCell.style.background = '';
    headerCell.style.backgroundColor = '';
    headerCell.style.border = '';
    headerCell.style.padding = '';
    headerCell.style.textAlign = '';

    for (let i = 1; i < table.rows.length; i++) {
      Array.from(table.rows[i].cells).forEach((cell) => {
        const bg = (cell.style.background || cell.style.backgroundColor || '').toLowerCase();
        if (bg === 'white' || bg === '#fff' || bg === '#ffffff' || bg === '#f0f2f5' || bg === '#f9f9f9') {
          cell.style.background = '';
          cell.style.backgroundColor = '';
        }
        if (cell.style.border) cell.style.border = '';
      });
    }

    table.classList.add('cppref-collapsible-card');
    table.setAttribute('data-collapsed', startsCollapsed ? 'true' : 'false');

    const titleText = headerCell.textContent?.trim() || labels.expandDetail;
    headerCell.textContent = '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cppref-collapsible-toggle';
    btn.setAttribute('aria-expanded', startsCollapsed ? 'false' : 'true');

    const titleSpan = document.createElement('span');
    titleSpan.className = 'cppref-collapsible-title';
    titleSpan.textContent = titleText;

    const statusWrap = document.createElement('span');
    statusWrap.className = 'cppref-collapsible-status';

    const statusLabel = document.createElement('span');
    statusLabel.textContent = startsCollapsed ? labels.expand : labels.collapse;

    statusWrap.appendChild(statusLabel);
    statusWrap.appendChild(createChevronSvg());

    btn.appendChild(titleSpan);
    btn.appendChild(statusWrap);
    headerCell.appendChild(btn);

    btn.addEventListener(
      'click',
      () => {
        const isCollapsed = table.getAttribute('data-collapsed') === 'true';
        const nextCollapsed = !isCollapsed;
        table.setAttribute('data-collapsed', nextCollapsed ? 'true' : 'false');
        btn.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
        statusLabel.textContent = nextCollapsed ? labels.expand : labels.collapse;
      },
      { signal: ac.signal },
    );
  });
}

export function DocArticleBody({
  slug,
  locale,
  html,
  lang,
  standardFilter,
  onHashNavigate,
  onInspectDiagram,
}: DocArticleBodyProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const articleCopy = UI_COPY[locale].doc.article;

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

    // 1. Normalize t-dcl-begin revision groups (fixes rowspan="142" staircase drift & clipping)
    normalizeDeclarationTables(container);

    // 2. Relax inline max-width & stale silver border-right on declaration syntax blocks inside tables
    const inlineDeclHighlights = container.querySelectorAll<HTMLElement>('td .mw-highlight');
    inlineDeclHighlights.forEach((el) => {
      if (el.style.maxWidth) el.style.maxWidth = 'none';
      if (el.style.overflowX === 'hidden') el.style.overflowX = 'visible';
      if (el.style.borderRight) el.style.borderRight = 'none';
      if (el.style.borderRadius) el.style.borderRadius = '0';
    });

    // 3. Rewrite any remaining un-rewritten upload.cppreference.com image srcsets at runtime
    container.querySelectorAll<HTMLImageElement>('img[srcset]').forEach((img) => {
      const srcset = img.getAttribute('srcset');
      if (!srcset || !srcset.includes('upload.cppreference.com')) return;
      const rewritten = srcset
        .split(',')
        .map((part) => {
          const tokens = part.trim().split(/\s+/);
          const mapped = rewriteImageUrl(tokens[0] ?? '');
          if (!mapped) return null;
          return tokens[1] ? `${mapped} ${tokens[1]}` : mapped;
        })
        .filter(Boolean);
      if (rewritten.length > 0) {
        img.setAttribute('srcset', rewritten.join(', '));
      } else {
        img.removeAttribute('srcset');
      }
    });

    // 4. Turn MediaWiki collapsible boxes into accessible dual-theme disclosure cards
    enhanceCollapsibles(container, ac, articleCopy);

    // 5. Wrap wide reference tables in horizontal scroll containers (never double-wrap nested tables)
    const primaryTables = container.querySelectorAll<HTMLTableElement>(
      'table.t-dcl-begin, table.t-dsc-begin, table.t-par-begin, table.t-sdsc-begin, table.eq-fun-cpp-table, table.wikitable, table.dsctable, table.mainpagetable',
    );
    primaryTables.forEach((table) => {
      if (
        table.closest('.cppref-table-wrap') ||
        table.closest('.t-mfrac') ||
        table.classList.contains('cppref-collapsible-card') ||
        !table.parentNode
      ) {
        return;
      }
      const wrap = document.createElement('div');
      wrap.className = 'cppref-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // Standalone version revision blocks get a borderless scroll wrapper so there is zero double-boxing
    const standaloneRevTables = container.querySelectorAll<HTMLTableElement>('table.t-rev-begin');
    standaloneRevTables.forEach((table) => {
      if (
        table.closest('td') ||
        table.closest('.cppref-table-wrap') ||
        !table.parentNode
      ) {
        return;
      }
      const wrap = document.createElement('div');
      wrap.className = 'cppref-table-wrap cppref-table-wrap--rev';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // 6. Enhance standalone code blocks, examples, "可能的实现" & collapsible cards with quiet toolbar
    const codeCandidates = container.querySelectorAll<HTMLElement>(
      'div.mw-highlight:not(td .mw-highlight):not(span .mw-highlight), .t-example .mw-highlight, table.eq-fun-cpp-table td > div.mw-highlight, table.cppref-collapsible-card td div.mw-highlight',
    );
    const seen = new Set<HTMLElement>();

    codeCandidates.forEach((block) => {
      if (seen.has(block)) return;
      seen.add(block);
      if (block.closest('.cppref-code-shell') || !block.parentNode) return;

      const pre = block.querySelector('pre');
      if (!pre) return;

      const code = (pre.textContent ?? '').replace(/^\n/, '').replace(/\n$/, '');
      const meta = detectCodeBlockMeta(block, lang, articleCopy.output);
      const runnable = !meta.isOutput && meta.godboltLang !== null && isRunnableSnippet(code);

      const shell = document.createElement('div');
      shell.className = 'cppref-code-shell';
      if (meta.isOutput) shell.classList.add('cppref-code-shell--output');

      const toolbar = document.createElement('div');
      toolbar.className = 'cppref-code-toolbar';

      const langLabel = document.createElement('span');
      langLabel.className = 'font-mono text-[11px] font-medium tracking-wide text-muted-foreground';
      langLabel.textContent = meta.badge;

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className =
        'cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground';
      copyBtn.textContent = articleCopy.copy;

      let resetTimer: number | undefined;
      copyBtn.addEventListener(
        'click',
        () => {
          void copyTextToClipboard(code).then((ok) => {
            if (!ok || ac.signal.aborted) return;
            copyBtn.textContent = articleCopy.copied;
            copyBtn.classList.add('text-foreground');
            if (resetTimer !== undefined) window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
              copyBtn.textContent = articleCopy.copy;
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
        runLink.title = articleCopy.godboltTitle;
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

    // 7. Enhance cppreference diagrams with interactive Lens inspection affordance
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
      figure.setAttribute('aria-label', articleCopy.zoomAria);

      // Move default vertical margin from img onto figure so the hover badge hugs the frame
      img.style.margin = '0';
      img.style.display = 'block';

      const badge = document.createElement('span');
      badge.setAttribute('aria-hidden', 'true');
      badge.className =
        'pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2 py-1 text-[11px] font-medium leading-none text-foreground/85 opacity-0 shadow-sm backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100';
      badge.appendChild(createZoomInSvg());
      badge.appendChild(document.createTextNode(articleCopy.zoomBadge));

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
  }, [slug, locale, html, lang, articleCopy]);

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
          navigate(slugToRoute(normalizedTarget, locale, docHash));
          onHashNavigate?.(docHash);
          return;
        }

        navigate(slugToRoute(normalizedTarget, locale, docHash));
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

      if (href.startsWith('/doc/') || href.startsWith('/zh/doc/') || href.startsWith('/en/doc/')) {
        e.preventDefault();
        navigate(href);
      }
    },
    [slug, locale, navigate, onHashNavigate, onInspectDiagram],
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
