import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Github, Menu, Search, X } from 'lucide-react';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { GlareHover } from '@/components/ui/glare-hover';
import { ParticleSelect, type ParticleSelectItem } from '@/components/canvasui/ParticleSelect';
import { useApp } from '@/context/app-context';
import type { CppStandardFilter } from '@/types/content';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/doc/cpp', label: 'C++ 手册', matchPrefix: '/doc/cpp' },
  { to: '/doc/c', label: 'C 手册', matchPrefix: '/doc/c' },
  { to: '/headers', label: '标头与容器' },
  { to: '/analytics', label: '编译器支持' },
  { to: '/glossary', label: '术语' },
];

const STANDARD_ITEMS: ParticleSelectItem[] = [
  { value: 'all', label: '全部标准', color: '#71717a' },
  { value: 'cxx26', label: 'C++26', color: '#a855f7' },
  { value: 'cxx23', label: 'C++23', color: '#10b981' },
  { value: 'cxx20', label: 'C++20', color: '#6366f1' },
  { value: 'cxx17', label: 'C++17', color: '#14b8a6' },
  { value: 'cxx14', label: 'C++14', color: '#06b6d4' },
  { value: 'cxx11', label: 'C++11', color: '#0ea5e9' },
  { value: 'cxx98', label: 'C++98', color: '#64748b' },
];

export function SiteHeader() {
  const { isDark, standardFilter, setStandardFilter, setSearchOpen } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 h-13 w-full border-b border-border/75 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Quiet Brand + Plain Text Navigation (CanvasUI / Magic UI style) */}
        <div className="flex items-center gap-7">
          <Link
            to="/"
            className="flex items-center gap-2 text-foreground transition-opacity hover:opacity-80"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0 text-foreground"
              fill="none"
              aria-hidden="true"
            >
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                stroke="currentColor"
                strokeWidth="1.75"
              />
              <path
                d="M12.5 8.2a3.8 3.8 0 1 0 0 7.6M14.2 12h3.6M16 10.2v3.6"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-mono text-[13.5px] font-semibold tracking-tight">
              cppreference
            </span>
            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              中文
            </span>
          </Link>

          <nav className="hidden items-center gap-5 lg:flex" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const isCustomActive = item.matchPrefix
                ? location.pathname === item.matchPrefix ||
                  location.pathname.startsWith(`${item.matchPrefix}/`)
                : undefined;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => {
                    const active = isCustomActive !== undefined ? isCustomActive : isActive;
                    return cn(
                      'relative py-1 text-[13px] transition-colors',
                      active
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    );
                  }}
                >
                  {({ isActive }) => {
                    const active = isCustomActive !== undefined ? isCustomActive : isActive;
                    return (
                      <>
                        {item.label}
                        {active && (
                          <span className="absolute right-0 -bottom-[15px] left-0 h-[1.5px] bg-foreground" />
                        )}
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right: Search + Standard ParticleSelect + Theme + GitHub */}
        <div className="flex items-center gap-2">
          <GlareHover
            background="transparent"
            color={isDark ? '#ffffff' : '#097df6'}
            opacity={isDark ? 0.1 : 0.08}
            duration={480}
            className="rounded-lg"
          >
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group flex h-8 w-8 items-center justify-center gap-2 rounded-lg border border-border bg-secondary/50 px-0 text-xs text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground sm:w-52 sm:justify-start sm:px-2.5 md:w-60"
              aria-label="打开全站搜索"
            >
              <Search className="h-3.5 w-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
              <span className="hidden truncate sm:inline">搜索符号、标头…</span>
              <kbd className="ml-auto hidden rounded border border-border bg-background px-1.5 py-px font-mono text-[10px] text-muted-foreground sm:inline-block">
                ⌘K
              </kbd>
            </button>
          </GlareHover>

          <div
            className="hidden h-8 w-[104px] items-center md:flex"
            title="按目标 C++ 标准过滤文档接口"
          >
            <ParticleSelect
              className="h-8 w-full"
              style={
                {
                  '--ps-height': '32px',
                  '--ps-radius': 'var(--radius-lg)',
                  '--ps-font-size': '12px',
                } as React.CSSProperties
              }
              items={STANDARD_ITEMS}
              value={standardFilter}
              onChange={(val) => setStandardFilter(val as CppStandardFilter)}
              mode="dither"
              particleSize={2}
              spread={0.35}
              speed={1.3}
              swatches
              ariaLabel="选择目标 C++ 标准版本"
            />
          </div>

          <AnimatedThemeToggler
            variant="circle"
            duration={400}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground [&_svg]:h-4 [&_svg]:w-4"
            aria-label="切换浅色/深色主题"
          />

          <a
            href="https://github.com/KaranocaVe/cppref-zh"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:flex"
            aria-label="GitHub 仓库"
          >
            <Github className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-foreground hover:bg-secondary lg:hidden"
            aria-label="菜单"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>

      {/* Mobile menu rendered outside backdrop-filter header so fixed backdrop spans full viewport */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 top-13 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden"
          />
          <nav
            aria-label="移动端主导航"
            className="fixed inset-x-0 top-13 z-50 border-b border-border bg-background px-4 py-3 shadow-xl lg:hidden"
          >
            <div className="flex flex-col gap-0.5">
              {NAV_ITEMS.map((item) => {
                const active = item.matchPrefix
                  ? location.pathname === item.matchPrefix ||
                    location.pathname.startsWith(`${item.matchPrefix}/`)
                  : location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'rounded-lg px-3 py-2 text-sm transition-colors',
                      active
                        ? 'bg-secondary font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/80 pt-3">
                <span className="text-xs text-muted-foreground">目标标准</span>
                <div className="flex h-8 w-32 items-center">
                  <ParticleSelect
                    className="h-8 w-full"
                    style={
                      {
                        '--ps-height': '32px',
                        '--ps-radius': 'var(--radius-lg)',
                        '--ps-font-size': '12px',
                      } as React.CSSProperties
                    }
                    items={STANDARD_ITEMS}
                    value={standardFilter}
                    onChange={(val) => setStandardFilter(val as CppStandardFilter)}
                    mode="dither"
                    particleSize={2}
                    spread={0.35}
                    speed={1.3}
                    swatches
                    ariaLabel="移动端标准版本"
                  />
                </div>
              </div>

              <a
                href="https://github.com/KaranocaVe/cppref-zh"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileOpen(false)}
                className="mt-1 flex items-center justify-between rounded-lg px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground sm:hidden"
              >
                <span className="inline-flex items-center gap-2">
                  <Github className="h-3.5 w-3.5" />
                  <span>GitHub 仓库</span>
                </span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </nav>
        </>
      )}
    </>
  );
}
