import { normalizeSlug, slugToPackPath } from '@/lib/slug';
import type { DocPage, SiteLocale } from '@/types/content';

export interface LoadedDocResult {
  page: DocPage;
  effectiveLocale: SiteLocale;
  isFallback: boolean;
}

const PACK_CACHE_LIMIT = 40;
const packLruCache = new Map<string, Record<string, DocPage> | null>();
const inflightPacks = new Map<string, Promise<Record<string, DocPage> | null>>();

function cacheKey(locale: SiteLocale, packPath: string): string {
  return `${locale}:${packPath}`;
}

function getCachedPack(locale: SiteLocale, packPath: string): Record<string, DocPage> | null | undefined {
  const key = cacheKey(locale, packPath);
  if (!packLruCache.has(key)) return undefined;
  const hit = packLruCache.get(key);
  packLruCache.delete(key);
  packLruCache.set(key, hit ?? null);
  return hit;
}

function setCachedPack(locale: SiteLocale, packPath: string, data: Record<string, DocPage> | null) {
  const key = cacheKey(locale, packPath);
  if (packLruCache.has(key)) {
    packLruCache.delete(key);
  }
  packLruCache.set(key, data);
  if (packLruCache.size > PACK_CACHE_LIMIT) {
    const oldest = packLruCache.keys().next().value;
    if (oldest !== undefined) packLruCache.delete(oldest);
  }
}

async function fetchPack(
  locale: SiteLocale,
  packPath: string,
): Promise<Record<string, DocPage> | null> {
  const cached = getCachedPack(locale, packPath);
  if (cached !== undefined) return cached;

  const key = cacheKey(locale, packPath);
  const existing = inflightPacks.get(key);
  if (existing) return existing;

  const url = `/data/${locale}/packs/${packPath}`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType && !contentType.includes('json')) return null;
      const parsed = (await res.json()) as Record<string, DocPage>;
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    })
    .catch(() => null)
    .then((data) => {
      setCachedPack(locale, packPath, data);
      return data;
    })
    .finally(() => {
      inflightPacks.delete(key);
    });

  inflightPacks.set(key, promise);
  return promise;
}

/**
 * Synchronous LRU lookup for instant sibling navigation without skeleton flicker.
 */
export function getCachedDocResult(locale: SiteLocale, rawSlug: string): LoadedDocResult | null {
  const slug = normalizeSlug(rawSlug);
  const packPath = slugToPackPath(slug);

  const primary = getCachedPack(locale, packPath);
  if (primary && primary[slug]) {
    return { page: primary[slug], effectiveLocale: locale, isFallback: false };
  }

  // If primary pack is known missing or known not to contain slug, check cached fallback pack
  if (primary !== undefined) {
    const other: SiteLocale = locale === 'zh' ? 'en' : 'zh';
    const fallback = getCachedPack(other, packPath);
    if (fallback && fallback[slug]) {
      return { page: fallback[slug], effectiveLocale: other, isFallback: true };
    }
  }

  return null;
}

/**
 * Loads a doc page from its sharded locale pack, automatically falling back to the
 * counterpart locale when the requested locale lacks a translation.
 */
export async function loadDocResult(
  locale: SiteLocale,
  rawSlug: string,
): Promise<LoadedDocResult | null> {
  const slug = normalizeSlug(rawSlug);
  const packPath = slugToPackPath(slug);

  const primary = await fetchPack(locale, packPath);
  if (primary && primary[slug]) {
    return { page: primary[slug], effectiveLocale: locale, isFallback: false };
  }

  const other: SiteLocale = locale === 'zh' ? 'en' : 'zh';
  const fallback = await fetchPack(other, packPath);
  if (fallback && fallback[slug]) {
    return { page: fallback[slug], effectiveLocale: other, isFallback: true };
  }

  return null;
}
