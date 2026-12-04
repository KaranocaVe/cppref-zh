import type { SearchEntry } from '@/types/content';

export type SearchScope = 'all' | 'cpp' | 'c' | 'header';

export interface SearchHit {
  entry: SearchEntry;
  score: number;
}

/**
 * Fast, allocation-light relevance scorer tuned for C++ / C symbols + Chinese terms.
 * Handles queries like "vector", "std::sort", "<ranges>", "协程", "智能指针", "memcpy".
 */
export function searchEntries(
  entries: SearchEntry[],
  rawQuery: string,
  scope: SearchScope = 'all',
  limit = 28,
): SearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const qNoStd = q.replace(/^std::/, '').replace(/^<|>$/g, '');
  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (scope === 'cpp' && e.l !== 'cpp') continue;
    if (scope === 'c' && e.l !== 'c') continue;
    if (scope === 'header' && e.c !== 'header') continue;

    const title = e.t.toLowerCase();
    const slug = e.s.toLowerCase();
    const lastSeg = slug.slice(slug.lastIndexOf('/') + 1);
    const header = e.h ? e.h.toLowerCase() : '';
    const desc = e.d ? e.d.toLowerCase() : '';

    let score = 0;

    // Exact symbol/title matches get highest priority
    if (title === q || title === `std::${qNoStd}` || lastSeg === qNoStd) {
      score += 120;
    } else if (title.startsWith(q) || title.startsWith(`std::${qNoStd}`)) {
      score += 85;
    } else if (lastSeg.startsWith(qNoStd)) {
      score += 75;
    } else if (header && (header === q || header === `<${qNoStd}>`)) {
      score += 90;
    } else if (title.includes(q)) {
      score += 55;
    } else if (slug.includes(qNoStd)) {
      score += 42;
    } else if (desc.includes(q)) {
      score += 24;
    } else if (tokens.length > 1) {
      // Multi-token match across title + slug + desc + header
      let matched = 0;
      const haystack = `${title} ${slug} ${header} ${desc}`;
      for (let t = 0; t < tokens.length; t++) {
        if (haystack.includes(tokens[t])) matched++;
      }
      if (matched === tokens.length) {
        score += 36;
      } else {
        continue;
      }
    } else {
      continue;
    }

    // Prefer top-level symbols over deeply nested member subpages
    const depth = slug.split('/').length;
    score += Math.max(0, 14 - depth * 3);

    // Slight preference for C++ symbols over header index pages unless query starts with '<'
    if (e.c === 'experimental') score -= 12;
    if (e.c === 'header' && !q.startsWith('<')) score -= 8;
    if (e.l === 'cpp') score += 3;

    hits.push({ entry: e, score });
  }

  hits.sort((a, b) => b.score - a.score || a.entry.s.length - b.entry.s.length);
  return hits.slice(0, limit);
}

/**
 * Curated popular symbols shown in an empty Command Palette before typing.
 */
export const FEATURED_SLUGS = [
  'cpp/container/vector',
  'cpp/algorithm/sort',
  'cpp/ranges',
  'cpp/memory/unique_ptr',
  'cpp/utility/expected',
  'cpp/language/coroutines',
  'cpp/language/constraints',
  'cpp/utility/format/print',
  'cpp/thread/jthread',
  'cpp/compiler_support/26',
  'cpp/header',
  'c/string/byte/memcpy',
];
