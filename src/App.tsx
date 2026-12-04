import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppProvider } from '@/context/app-context';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { CommandPalette } from '@/components/search/CommandPalette';

const HomePage = lazy(() => import('@/pages/HomePage').then((m) => ({ default: m.HomePage })));
const DocPage = lazy(() => import('@/pages/DocPage').then((m) => ({ default: m.DocPage })));
const AnalyticsPage = lazy(() =>
  import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const HeadersPage = lazy(() =>
  import('@/pages/HeadersPage').then((m) => ({ default: m.HeadersPage })),
);
const GlossaryPage = lazy(() =>
  import('@/pages/GlossaryPage').then((m) => ({ default: m.GlossaryPage })),
);

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [pathname, hash]);
  return null;
}

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      <span>载入页面中…</span>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <ScrollManager />
        <div className="flex min-h-screen flex-col bg-background text-foreground">
          <SiteHeader />
          <main className="flex-1">
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/doc/*" element={<DocPage />} />
                <Route path="/doc" element={<Navigate to="/doc/cpp" replace />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/headers" element={<HeadersPage />} />
                <Route path="/glossary" element={<GlossaryPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
          <SiteFooter />
          <CommandPalette />
        </div>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
