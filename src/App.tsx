import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppProvider, getSavedLocale, useApp } from '@/context/app-context';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { CommandPalette } from '@/components/search/CommandPalette';
import { UI_COPY } from '@/lib/i18n';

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
  const { locale } = useApp();
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      <span>{UI_COPY[locale].loadingPage}</span>
    </div>
  );
}

function LocaleRootRedirect() {
  const saved = getSavedLocale();
  return <Navigate to={`/${saved}`} replace />;
}

function LegacyDocRedirect() {
  const { '*': rest } = useParams();
  const location = useLocation();
  const target = rest ? `/zh/doc/${rest}` : '/zh/doc/cpp';
  return <Navigate to={`${target}${location.search}${location.hash}`} replace />;
}

function LegacyPathRedirect({ subPath }: { subPath: string }) {
  const location = useLocation();
  return <Navigate to={`/zh/${subPath}${location.search}${location.hash}`} replace />;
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
                {/* Root redirects to saved locale (/zh by default) */}
                <Route path="/" element={<LocaleRootRedirect />} />

                {/* Canonical Chinese (/zh) routes */}
                <Route path="/zh" element={<HomePage />} />
                <Route path="/zh/doc" element={<Navigate to="/zh/doc/cpp" replace />} />
                <Route path="/zh/doc/*" element={<DocPage />} />
                <Route path="/zh/analytics" element={<AnalyticsPage />} />
                <Route path="/zh/headers" element={<HeadersPage />} />
                <Route path="/zh/glossary" element={<GlossaryPage />} />

                {/* Canonical English (/en) routes */}
                <Route path="/en" element={<HomePage />} />
                <Route path="/en/doc" element={<Navigate to="/en/doc/cpp" replace />} />
                <Route path="/en/doc/*" element={<DocPage />} />
                <Route path="/en/analytics" element={<AnalyticsPage />} />
                <Route path="/en/headers" element={<HeadersPage />} />
                <Route path="/en/glossary" element={<GlossaryPage />} />

                {/* Backwards-compatible legacy URL redirects -> /zh/... */}
                <Route path="/doc" element={<Navigate to="/zh/doc/cpp" replace />} />
                <Route path="/doc/*" element={<LegacyDocRedirect />} />
                <Route path="/analytics" element={<LegacyPathRedirect subPath="analytics" />} />
                <Route path="/headers" element={<LegacyPathRedirect subPath="headers" />} />
                <Route path="/glossary" element={<LegacyPathRedirect subPath="glossary" />} />

                <Route path="*" element={<LocaleRootRedirect />} />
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
