import { Link } from 'react-router-dom';
import { ExternalLink, Github } from 'lucide-react';
import { slugToRoute } from '@/lib/slug';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-card/50">
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md border border-primary/30 bg-primary/10 font-mono text-[11px] font-bold text-primary">
                C++
              </div>
              <span className="text-sm font-bold tracking-tight">C++Ref 中文</span>
            </div>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-muted-foreground">
              面向现代 C++ 与 C 工程师的中文标准参考手册。基于{' '}
              <a
                href="https://zh.cppreference.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary"
              >
                zh.cppreference.com
              </a>{' '}
              2026 年 5 月 2 日离线归档自动解析重构，内容遵循 CC BY-SA 3.0 与 GFDL 协议。
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>界面与可视化由</span>
              <a
                href="https://magicui.design/"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground hover:border-primary/40"
              >
                Magic UI
              </a>
              <a
                href="https://www.mebius.design/freebies/charts"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground hover:border-primary/40"
              >
                Mebius Charts
              </a>
              <a
                href="https://canvasui.dev/"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground hover:border-primary/40"
              >
                CanvasUI
              </a>
              <span>驱动</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              快速入口
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
              <li>
                <Link to={slugToRoute('cpp/language')} className="hover:text-foreground">
                  C++ 核心语言规范
                </Link>
              </li>
              <li>
                <Link to={slugToRoute('cpp/container')} className="hover:text-foreground">
                  STL 容器库
                </Link>
              </li>
              <li>
                <Link to={slugToRoute('cpp/ranges')} className="hover:text-foreground">
                  C++20/23 范围库 (Ranges)
                </Link>
              </li>
              <li>
                <Link to={slugToRoute('cpp/compiler_support')} className="hover:text-foreground">
                  编译器标准支持总表
                </Link>
              </li>
              <li>
                <Link to={slugToRoute('c')} className="hover:text-foreground">
                  C 语言参考手册
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              项目与数据源
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
              <li>
                <Link to="/analytics" className="hover:text-foreground">
                  标准演进与编译器数据洞察
                </Link>
              </li>
              <li>
                <Link to="/headers" className="hover:text-foreground">
                  标头层级与容器复杂度矩阵
                </Link>
              </li>
              <li>
                <Link to="/glossary" className="hover:text-foreground">
                  中英文标准术语词典
                </Link>
              </li>
              <li>
                <a
                  href="https://github.com/myfreeer/cppreference2mshelp/releases/tag/2026.05"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  2026.05 中文归档源
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/KaranocaVe/cppref-zh"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                >
                  <Github className="h-3 w-3" />
                  开源仓库 & Cloudflare CI/CD
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-border pt-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center">
          <span>Archive snapshot: 2026-05-02 · 6,734 中文条目静态预编译</span>
          <span>Deployed via GitHub Actions → Cloudflare Edge</span>
        </div>
      </div>
    </footer>
  );
}
