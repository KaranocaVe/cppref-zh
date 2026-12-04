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
}

const COPY_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;

const CHECK_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

const PLAY_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>`;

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
  dotColor: string;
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
      dotColor: '#94a3b8',
      isOutput: true,
      godboltLang: null,
    };
  }
  if (cls.contains('mw-highlight-lang-c')) {
    return {
      badge: 'C',
      dotColor: '#10b981',
      isOutput: false,
      godboltLang: 'c',
    };
  }
  if (cls.contains('mw-highlight-lang-cpp')) {
    return {
      badge: 'C++',
      dotColor: '#097df6',
      isOutput: false,
      godboltLang: 'c++',
    };
  }
  if (pageLang === 'c') {
    return {
      badge: 'C',
      dotColor: '#10b981',
      isOutput: false,
      godboltLang: 'c',
    };
  }
  return {
    badge: 'C++',
    dotColor: '#097df6',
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

export function DocArticleBody({
  slug,
  html,
  lang,
  standardFilter,
  onHashNavigate,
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

    // 3. Enhance standalone code blocks & example blocks with shell + toolbar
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

      // Left language badge
      const langBadge = document.createElement('span');
      langBadge.className =
        'inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wide text-muted-foreground';
      const dot = document.createElement('span');
      dot.className = 'inline-block h-2 w-2 rounded-full';
      dot.style.backgroundColor = meta.dotColor;
      const langText = document.createElement('span');
      langText.textContent = meta.badge;
      langBadge.appendChild(dot);
      langBadge.appendChild(langText);

      // Right actions group
      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1.5';

      if (runnable && meta.godboltLang) {
        const runLink = document.createElement('a');
        runLink.href = buildGodboltUrl(code, meta.godboltLang);
        runLink.target = '_blank';
        runLink.rel = 'noopener noreferrer';
        runLink.title = '在 Compiler Explorer (Godbolt) 中编译运行此示例';
        runLink.className =
          'inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary no-underline transition-colors hover:bg-primary/15 hover:no-underline';
        runLink.innerHTML = `${PLAY_ICON_SVG}<span>在 Godbolt 运行</span>`;
        actions.appendChild(runLink);
      }

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className =
        'inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-card/80 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground';
      copyBtn.innerHTML = `${COPY_ICON_SVG}<span>复制代码</span>`;

      let resetTimer: number | undefined;
      copyBtn.addEventListener(
        'click',
        () => {
          void copyTextToClipboard(code).then((ok) => {
            if (!ok || ac.signal.aborted) return;
            copyBtn.innerHTML = `${CHECK_ICON_SVG}<span>已复制 ✓</span>`;
            copyBtn.classList.add(
              'border-emerald-500/40',
              'bg-emerald-500/10',
              'text-emerald-600',
              'dark:text-emerald-400',
            );
            if (resetTimer !== undefined) window.clearTimeout(resetTimer);
            resetTimer = window.setTimeout(() => {
              copyBtn.innerHTML = `${COPY_ICON_SVG}<span>复制代码</span>`;
              copyBtn.classList.remove(
                'border-emerald-500/40',
                'bg-emerald-500/10',
                'text-emerald-600',
                'dark:text-emerald-400',
              );
            }, 1800);
            timers.push(resetTimer);
          });
        },
        { signal: ac.signal },
      );

      actions.appendChild(copyBtn);
      toolbar.appendChild(langBadge);
      toolbar.appendChild(actions);

      block.parentNode.insertBefore(shell, block);
      shell.appendChild(toolbar);
      shell.appendChild(block);
    });

    return () => {
      ac.abort();
      for (const t of timers) {
        window.clearTimeout(t);
      }
    };
  }, [slug, html, lang]);

  // Delegated SPA link interception for internal doc links & hash anchors
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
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
    [slug, navigate, onHashNavigate],
  );

  return (
    <div
      ref={containerRef}
      className="cppref-article min-w-0"
      data-std-filter={standardFilter}
      onClick={handleClick}
    />
  );
}
