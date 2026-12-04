import { Link } from 'react-router-dom';
import { slugToRoute } from '@/lib/slug';

export function SiteFooter() {
  return (
    <footer className="border-t border-border/75 bg-background">
      <div className="mx-auto flex max-w-[1380px] flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="font-mono font-medium text-foreground">cppreference 中文</span>
          <span>2026-05-02 离线归档 · CC BY-SA 3.0</span>
          <a
            href="https://zh.cppreference.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            zh.cppreference.com
          </a>
          <a
            href="https://github.com/myfreeer/cppreference2mshelp/releases/tag/2026.05"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            归档源
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <Link to={slugToRoute('cpp')} className="hover:text-foreground">
            C++
          </Link>
          <Link to={slugToRoute('c')} className="hover:text-foreground">
            C
          </Link>
          <Link to="/headers" className="hover:text-foreground">
            标头
          </Link>
          <Link to="/analytics" className="hover:text-foreground">
            编译器支持
          </Link>
          <Link to="/glossary" className="hover:text-foreground">
            术语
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
