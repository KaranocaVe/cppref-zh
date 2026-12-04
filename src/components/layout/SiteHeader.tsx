import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  BookText,
  FileCode2,
  Github,
  Home,
  Menu,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatedThemeToggler } from '@/components/ui/animated-theme-toggler';
import { ParticleSelect, type ParticleSelectItem } from '@/components/canvasui/ParticleSelect';
import { useApp } from '@/context/app-context';
import type { CppStandardFilter } from '@/types/content';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: '首页', icon: Home, end: true },
  { to: '/doc/cpp', label: 'C++ 手册', icon: BookOpen, matchPrefix: '/doc/cpp' },
  { to: '/doc/c', label: 'C 手册', icon: FileCode2, matchPrefix: '/doc/c' },
  { to: '/headers', label: '标头与容器', icon: Sparkles },
  { to: '/analytics', label: '标准洞察', icon: BarChart3 },
  { to: '/glossary', label: '双语术语', icon: BookText },
];

const STANDARD_ITEMS: ParticleSelectItem[] = [
  { value: 'all', label: '全部标准', color: '#097df6' },
  { value: 'cxx26', label: 'C++26', color: '#a855f7' },
  { value: 'cxx23', label: 'C++23', color: '#10b981' },
  { value: 'cxx20', label: 'C++20', color: '#6366f1' },
  { value: 'cxx17', label: 'C++17', color: '#14b8a6' },
  { value: 'cxx14', label: 'C++14', color: '#06b6d4' },
  { value: 'cxx11', label: 'C++11', color: '#0ea5e9' },
  { value: 'cxx98', label: 'C++98', color: '#64748b' },
];

export function SiteHeader() {
  const { standardFilter, setStandardFilter, setSearchOpen } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-border/80 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="group flex items-center gap-2.5 text-foreground transition-opacity hover:opacity-90"
          >
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 font-mono text-xs font-bold text-primary shadow-xs transition-transform group-hover:scale-105">
              C++
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-sm font-bold tracking-tight">C++Ref 中文</span>
              <span className="hidden text-[10px] font-medium text-muted-foreground sm:inline">
                2026.05 ISO 参考手册
              </span>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCustomActive = item.matchPrefix
                ? location.pathname === item.matchPrefix ||
                  location.pathname.startsWith(`${item.matchPrefix}/`)
                : undefined;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => {
                    const active = isCustomActive !== undefined ? isCustomActive : isActive;
                    return cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                    );
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2">
          {/* Search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="group flex h-8.5 items-center gap-2 rounded-lg border border-border bg-card/90 px-2.5 text-xs text-muted-foreground shadow-2xs transition-colors hover:border-primary/40 hover:text-foreground sm:w-56 md:w-64"
            aria-label="打开全站搜索"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
            <span className="hidden truncate sm:inline">搜索符号、头文件、术语…</span>
            <kbd className="ml-auto hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-block">
              ⌘K
            </kbd>
          </button>

          {/* CanvasUI ParticleSelect: Live C++ Standard Filter */}
          <div className="hidden w-[114px] md:block" title="按目标 C++ 标准过滤文档接口与版本标记">
            <ParticleSelect
              items={STANDARD_ITEMS}
              value={standardFilter}
              onChange={(val) => setStandardFilter(val as CppStandardFilter)}
              mode="dither"
              particleSize={2}
              spread={0.45}
              speed={1.25}
              swatches
              ariaLabel="选择目标 C++ 标准版本"
            />
          </div>

          {/* Magic UI AnimatedThemeToggler (View Transitions API) */}
          <AnimatedThemeToggler
            variant="circle"
            duration={420}
            className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:border-primary/40 hover:bg-secondary [&_svg]:h-4 [&_svg]:w-4"
            aria-label="切换浅色/深色主题"
          />

          {/* GitHub */}
          <a
            href="https://github.com/KaranocaVe/cppref-zh"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-8.5 w-8.5 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
            aria-label="GitHub 仓库"
            title="GitHub 公开仓库"
          >
            <Github className="h-4 w-4" />
          </a>

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-border bg-card text-foreground lg:hidden"
            aria-label="菜单"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-b border-border bg-background/95 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
                >
                  <Icon className="h-4 w-4 text-primary" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">目标标准过滤</span>
              <div className="w-36">
                <ParticleSelect
                  items={STANDARD_ITEMS}
                  value={standardFilter}
                  onChange={(val) => setStandardFilter(val as CppStandardFilter)}
                  mode="dither"
                  particleSize={2}
                  swatches
                  ariaLabel="移动端 C++ 标准版本选择"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
