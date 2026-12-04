const encoder = new TextEncoder();

/**
 * Normalize a documentation slug (e.g. "cpp/container/vector", "cpp/memory/shared_ptr/operator*").
 */
export function normalizeSlug(raw: string): string {
  let s = raw.trim();
  // Strip hash/query if accidentally passed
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

/**
 * Deterministic, pure-ASCII, URL-safe relative path under /data/pages/ for any slug.
 * Must stay byte-for-byte identical to scripts/build-content.mjs!
 */
export function slugToAssetPath(slug: string): string {
  const clean = normalizeSlug(slug);
  return (
    clean
      .split('/')
      .map((seg) =>
        seg.replace(/[^a-zA-Z0-9._-]/g, (ch) => {
          const bytes = encoder.encode(ch);
          let hex = '';
          for (let i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, '0');
          }
          return `_u${hex}_`;
        }),
      )
      .join('/') + '.json'
  );
}

/**
 * Encode a canonical slug into an SPA route URL (/doc/...).
 */
export function slugToRoute(slug: string, hash?: string): string {
  const clean = normalizeSlug(slug);
  const encoded = clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return hash ? `/doc/${encoded}#${hash}` : `/doc/${encoded}`;
}
