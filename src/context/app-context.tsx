import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalyticsData,
  CppStandardFilter,
  GlossaryTerm,
  HeaderEntry,
  NavMenu,
  SearchEntry,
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

interface AppContextValue {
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
  // Lazily loaded shared datasets
  searchIndex: SearchEntry[] | null;
  ensureSearchIndex: () => Promise<SearchEntry[]>;
  navMenus: Record<string, NavMenu> | null;
  ensureNavMenus: () => Promise<Record<string, NavMenu>>;
  analytics: AnalyticsData | null;
  ensureAnalytics: () => Promise<AnalyticsData>;
  headers: HeaderEntry[] | null;
  ensureHeaders: () => Promise<HeaderEntry[]>;
  glossary: GlossaryTerm[] | null;
  ensureGlossary: () => Promise<GlossaryTerm[]>;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_STD = 'cppref_std_filter';
const STORAGE_BOOKMARKS = 'cppref_bookmarks_v1';
const STORAGE_RECENTS = 'cppref_recents_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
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

  const [searchIndex, setSearchIndex] = useState<SearchEntry[] | null>(null);
  const [navMenus, setNavMenus] = useState<Record<string, NavMenu> | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [headers, setHeaders] = useState<HeaderEntry[] | null>(null);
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
    () => fetchOnce('search', '/data/search-index.json', searchIndex, setSearchIndex),
    [fetchOnce, searchIndex],
  );
  const ensureNavMenus = useCallback(
    () => fetchOnce('menus', '/data/nav-menus.json', navMenus, setNavMenus),
    [fetchOnce, navMenus],
  );
  const ensureAnalytics = useCallback(
    () => fetchOnce('analytics', '/data/analytics.json', analytics, setAnalytics),
    [fetchOnce, analytics],
  );
  const ensureHeaders = useCallback(
    () => fetchOnce('headers', '/data/headers.json', headers, setHeaders),
    [fetchOnce, headers],
  );
  const ensureGlossary = useCallback(
    () => fetchOnce('glossary', '/data/glossary.json', glossary, setGlossary),
    [fetchOnce, glossary],
  );

  const value = useMemo<AppContextValue>(
    () => ({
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
      searchIndex,
      ensureSearchIndex,
      navMenus,
      ensureNavMenus,
      analytics,
      ensureAnalytics,
      headers,
      ensureHeaders,
      glossary,
      ensureGlossary,
    }),
    [
      isDark,
      standardFilter,
      setStandardFilter,
      searchOpen,
      bookmarks,
      toggleBookmark,
      isBookmarked,
      recents,
      recordVisit,
      searchIndex,
      ensureSearchIndex,
      navMenus,
      ensureNavMenus,
      analytics,
      ensureAnalytics,
      headers,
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
