import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { extractLocaleFromPathname, swapPathnameLocale } from '@/lib/slug';
import type {
  AnalyticsData,
  CppStandardFilter,
  GlossaryTerm,
  HeaderEntry,
  NavMenu,
  SearchEntry,
  SiteLocale,
} from '@/types/content';

export interface BookmarkItem {
  slug: string;
  title: string;
  header?: string;
  addedAt: number;
}

export interface RecentItem {
  slug: string;
  title: string;
  visitedAt: number;
}

type LocaleMap<T> = Record<SiteLocale, T | null>;

interface AppContextValue {
  locale: SiteLocale;
  switchLocale: (next: SiteLocale) => void;
  isDark: boolean;
  standardFilter: CppStandardFilter;
  setStandardFilter: (std: CppStandardFilter) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  searchInitialQuery: string;
  openSearchWith: (query: string) => void;
  clearSearchInitialQuery: () => void;
  bookmarks: BookmarkItem[];
  toggleBookmark: (item: Omit<BookmarkItem, 'addedAt'>) => void;
  isBookmarked: (slug: string) => boolean;
  recents: RecentItem[];
  recordVisit: (slug: string, title: string) => void;
  // Lazily loaded per-locale datasets (active locale exposed directly + full locale maps)
  searchIndex: SearchEntry[] | null;
  ensureSearchIndex: (targetLocale?: SiteLocale) => Promise<SearchEntry[]>;
  navMenus: Record<string, NavMenu> | null;
  navMenusByLocale: LocaleMap<Record<string, NavMenu>>;
  ensureNavMenus: (targetLocale?: SiteLocale) => Promise<Record<string, NavMenu>>;
  analytics: AnalyticsData | null;
  ensureAnalytics: (targetLocale?: SiteLocale) => Promise<AnalyticsData>;
  headers: HeaderEntry[] | null;
  ensureHeaders: (targetLocale?: SiteLocale) => Promise<HeaderEntry[]>;
  glossary: GlossaryTerm[] | null;
  ensureGlossary: () => Promise<GlossaryTerm[]>;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_LOCALE = 'cppref_locale_v1';
const STORAGE_STD = 'cppref_std_filter';
const STORAGE_BOOKMARKS = 'cppref_bookmarks_v1';
const STORAGE_RECENTS = 'cppref_recents_v1';

export function getSavedLocale(): SiteLocale {
  try {
    const saved = localStorage.getItem(STORAGE_LOCALE);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore
  }
  return 'zh';
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const routeLocale = extractLocaleFromPathname(location.pathname);
  const [preferredLocale, setPreferredLocale] = useState<SiteLocale>(() =>
    routeLocale ?? getSavedLocale(),
  );
  const locale: SiteLocale = routeLocale ?? preferredLocale;

  useEffect(() => {
    if (routeLocale && routeLocale !== preferredLocale) {
      setPreferredLocale(routeLocale);
    }
    try {
      localStorage.setItem(STORAGE_LOCALE, locale);
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    }
  }, [routeLocale, preferredLocale, locale]);

  const switchLocale = useCallback(
    (next: SiteLocale) => {
      if (next === locale) return;
      setPreferredLocale(next);
      try {
        localStorage.setItem(STORAGE_LOCALE, next);
      } catch {
        // ignore
      }
      const nextPath = swapPathnameLocale(location.pathname, next);
      navigate(`${nextPath}${location.search}${location.hash}`);
    },
    [locale, location.pathname, location.search, location.hash, navigate],
  );

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );
  const [standardFilter, setStandardFilterState] = useState<CppStandardFilter>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_STD) as CppStandardFilter | null;
      return saved || 'all';
    } catch {
      return 'all';
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');

  const openSearchWith = useCallback((q: string) => {
    setSearchInitialQuery(q);
    setSearchOpen(true);
  }, []);

  const clearSearchInitialQuery = useCallback(() => {
    setSearchInitialQuery('');
  }, []);

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readJsonStorage<BookmarkItem[]>(STORAGE_BOOKMARKS, []),
  );
  const [recents, setRecents] = useState<RecentItem[]>(() =>
    readJsonStorage<RecentItem[]>(STORAGE_RECENTS, []),
  );

  const [searchByLocale, setSearchByLocale] = useState<LocaleMap<SearchEntry[]>>({
    zh: null,
    en: null,
  });
  const [menusByLocale, setMenusByLocale] = useState<LocaleMap<Record<string, NavMenu>>>({
    zh: null,
    en: null,
  });
  const [analyticsByLocale, setAnalyticsByLocale] = useState<LocaleMap<AnalyticsData>>({
    zh: null,
    en: null,
  });
  const [headersByLocale, setHeadersByLocale] = useState<LocaleMap<HeaderEntry[]>>({
    zh: null,
    en: null,
  });
  const [glossary, setGlossary] = useState<GlossaryTerm[] | null>(null);

  const inflightRef = useRef<Record<string, Promise<unknown> | undefined>>({});

  // Sync dark mode reactively with Magic UI AnimatedThemeToggler
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K or '/' opens instant search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (
        e.key === '/' &&
        !searchOpen &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const setStandardFilter = useCallback((std: CppStandardFilter) => {
    setStandardFilterState(std);
    try {
      localStorage.setItem(STORAGE_STD, std);
    } catch {
      // ignore
    }
  }, []);

  const toggleBookmark = useCallback((item: Omit<BookmarkItem, 'addedAt'>) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.slug === item.slug);
      const next = exists
        ? prev.filter((b) => b.slug !== item.slug)
        : [{ ...item, addedAt: Date.now() }, ...prev].slice(0, 60);
      try {
        localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const isBookmarked = useCallback(
    (slug: string) => bookmarks.some((b) => b.slug === slug),
    [bookmarks],
  );

  const recordVisit = useCallback((slug: string, title: string) => {
    setRecents((prev) => {
      const next = [
        { slug, title, visitedAt: Date.now() },
        ...prev.filter((r) => r.slug !== slug),
      ].slice(0, 16);
      try {
        localStorage.setItem(STORAGE_RECENTS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const fetchOnce = useCallback(
    <T,>(key: string, url: string, current: T | null, setter: (v: T) => void): Promise<T> => {
      if (current) return Promise.resolve(current);
      if (inflightRef.current[key]) return inflightRef.current[key] as Promise<T>;
      const p = fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`Failed to fetch ${url} (${r.status})`);
          return r.json() as Promise<T>;
        })
        .then((data) => {
          setter(data);
          return data;
        })
        .finally(() => {
          delete inflightRef.current[key];
        });
      inflightRef.current[key] = p;
      return p;
    },
    [],
  );

  const ensureSearchIndex = useCallback(
    (targetLocale: SiteLocale = locale) =>
      fetchOnce(
        `search:${targetLocale}`,
        `/data/${targetLocale}/search-index.json`,
        searchByLocale[targetLocale],
        (data) => setSearchByLocale((prev) => ({ ...prev, [targetLocale]: data })),
      ),
    [fetchOnce, locale, searchByLocale],
  );

  const ensureNavMenus = useCallback(
    (targetLocale: SiteLocale = locale) =>
      fetchOnce(
        `menus:${targetLocale}`,
        `/data/${targetLocale}/nav-menus.json`,
        menusByLocale[targetLocale],
        (data) => setMenusByLocale((prev) => ({ ...prev, [targetLocale]: data })),
      ),
    [fetchOnce, locale, menusByLocale],
  );

  const ensureAnalytics = useCallback(
    (targetLocale: SiteLocale = locale) =>
      fetchOnce(
        `analytics:${targetLocale}`,
        `/data/${targetLocale}/analytics.json`,
        analyticsByLocale[targetLocale],
        (data) => setAnalyticsByLocale((prev) => ({ ...prev, [targetLocale]: data })),
      ),
    [fetchOnce, locale, analyticsByLocale],
  );

  const ensureHeaders = useCallback(
    (targetLocale: SiteLocale = locale) =>
      fetchOnce(
        `headers:${targetLocale}`,
        `/data/${targetLocale}/headers.json`,
        headersByLocale[targetLocale],
        (data) => setHeadersByLocale((prev) => ({ ...prev, [targetLocale]: data })),
      ),
    [fetchOnce, locale, headersByLocale],
  );

  const ensureGlossary = useCallback(
    () => fetchOnce('glossary', '/data/glossary.json', glossary, setGlossary),
    [fetchOnce, glossary],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      switchLocale,
      isDark,
      standardFilter,
      setStandardFilter,
      searchOpen,
      setSearchOpen,
      searchInitialQuery,
      openSearchWith,
      clearSearchInitialQuery,
      bookmarks,
      toggleBookmark,
      isBookmarked,
      recents,
      recordVisit,
      searchIndex: searchByLocale[locale],
      ensureSearchIndex,
      navMenus: menusByLocale[locale],
      navMenusByLocale: menusByLocale,
      ensureNavMenus,
      analytics: analyticsByLocale[locale],
      ensureAnalytics,
      headers: headersByLocale[locale],
      ensureHeaders,
      glossary,
      ensureGlossary,
    }),
    [
      locale,
      switchLocale,
      isDark,
      standardFilter,
      setStandardFilter,
      searchOpen,
      searchInitialQuery,
      openSearchWith,
      clearSearchInitialQuery,
      bookmarks,
      toggleBookmark,
      isBookmarked,
      recents,
      recordVisit,
      searchByLocale,
      ensureSearchIndex,
      menusByLocale,
      ensureNavMenus,
      analyticsByLocale,
      ensureAnalytics,
      headersByLocale,
      ensureHeaders,
      glossary,
      ensureGlossary,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
