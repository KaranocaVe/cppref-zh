import { Link } from 'react-router-dom';
import { useApp } from '@/context/app-context';
import { ARCHIVE_META, UI_COPY } from '@/lib/i18n';
import { localePath, slugToRoute } from '@/lib/slug';

export function SiteFooter() {
  const { locale } = useApp();
  const copy = UI_COPY[locale].footer;
  const meta = ARCHIVE_META[locale];
  const archiveRepoUrl =
    locale === 'zh'
      ? 'https://github.com/myfreeer/cppreference2mshelp/releases/tag/2026.05'
      : 'https://github.com/PeterFeicht/cppreference-doc/releases/tag/v20250209';

  return (
    <footer className="border-t border-border/75 bg-background">
      <div className="mx-auto flex max-w-[1380px] flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="font-mono font-medium text-foreground">{copy.brand}</span>
          <span>
            {meta.date} {copy.archiveNote}
          </span>
          <a
            href={`${meta.origin}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            {meta.siteLabel}
          </a>
          <a
            href={archiveRepoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            {copy.archiveSource}
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <Link to={slugToRoute('cpp', locale)} className="hover:text-foreground">
            C++
          </Link>
          <Link to={slugToRoute('c', locale)} className="hover:text-foreground">
            C
          </Link>
          <Link to={localePath('/headers', locale)} className="hover:text-foreground">
            {copy.headers}
          </Link>
          <Link to={localePath('/analytics', locale)} className="hover:text-foreground">
            {copy.analytics}
          </Link>
          <Link to={localePath('/glossary', locale)} className="hover:text-foreground">
            {copy.glossary}
          </Link>
          <a
            href="https://github.com/KaranocaVe/cppref-zh"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
