import type { SiteLocale } from '@/types/content';

const encoder = new TextEncoder();

/**
 * Normalize a documentation slug (e.g. "cpp/container/vector", "cpp/memory/shared_ptr/operator*").
 */
export function normalizeSlug(raw: string): string {
  let s = raw.trim();
  const hashIdx = s.indexOf('#');
  if (hashIdx !== -1) s = s.slice(0, hashIdx);
  const queryIdx = s.indexOf('?');
  if (queryIdx !== -1) s = s.slice(0, queryIdx);
  try {
    s = decodeURIComponent(s);
  } catch {
    // keep raw if malformed percent encoding
  }
  s = s.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.html$/i, '');
  if (!s || s === 'index' || s === 'Main_Page') return 'cpp';
  return s;
}

function encodeSegment(seg: string): string {
  return seg.replace(/[^a-zA-Z0-9._-]/g, (ch) => {
    const bytes = encoder.encode(ch);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return `_u${hex}_`;
  });
}

function alphaBucket(seg: string, buckets: 2 | 4): string {
  const ch = (seg || '').toLowerCase().charAt(0);
  if (buckets === 2) {
    return ch >= 'a' && ch <= 'l' ? '_a' : '_b';
  }
  if (ch >= 'a' && ch <= 'e') return '_q1';
  if (ch >= 'f' && ch <= 'l') return '_q2';
  if (ch >= 'm' && ch <= 'r') return '_q3';
  return '_q4';
}

/**
 * Deterministic, pure-ASCII pack path under /data/<locale>/packs/ for any slug.
 * Must stay byte-for-byte identical to scripts/build-content.mjs!
 */
export function slugToPackPath(slug: string): string {
  const clean = normalizeSlug(slug);
  const segs = clean.split('/').map(encodeSegment);
  if (segs.length === 1) {
    return `_root/${segs[0]}.json`;
  }
  if (segs.length === 2) {
    return `_root/${segs[0]}/${alphaBucket(segs[1], 2)}.json`;
  }
  if (segs.length === 3) {
    return `${segs[0]}/${segs[1]}/${alphaBucket(segs[2], 4)}.json`;
  }
  if (segs.length === 4) {
    return `${segs[0]}/${segs[1]}/${segs[2]}/${alphaBucket(segs[3], 2)}.json`;
  }
  return `${segs.slice(0, 4).join('/')}.json`;
}

/**
 * Encode a canonical slug into a locale-prefixed SPA route URL (/zh/doc/... or /en/doc/...).
 */
export function slugToRoute(slug: string, locale: SiteLocale = 'zh', hash?: string): string {
  const clean = normalizeSlug(slug);
  const encoded = clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return hash ? `/${locale}/doc/${encoded}#${hash}` : `/${locale}/doc/${encoded}`;
}

/**
 * Build a locale-prefixed top-level route (/zh, /en, /zh/headers, /en/analytics, ...).
 */
export function localePath(subPath: string, locale: SiteLocale): string {
  const trimmed = subPath.replace(/^\/+/, '');
  return trimmed ? `/${locale}/${trimmed}` : `/${locale}`;
}

export function extractLocaleFromPathname(pathname: string): SiteLocale | null {
  if (pathname === '/en' || pathname.startsWith('/en/')) return 'en';
  if (pathname === '/zh' || pathname.startsWith('/zh/')) return 'zh';
  return null;
}

/**
 * Swap the leading /zh or /en prefix of a pathname while preserving the exact route & doc slug.
 */
export function swapPathnameLocale(pathname: string, nextLocale: SiteLocale): string {
  if (pathname === '/zh' || pathname === '/en' || pathname === '/') {
    return `/${nextLocale}`;
  }
  if (pathname.startsWith('/zh/')) {
    return `/${nextLocale}${pathname.slice(3)}`;
  }
  if (pathname.startsWith('/en/')) {
    return `/${nextLocale}${pathname.slice(3)}`;
  }
  return `/${nextLocale}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}
