import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Boxes,
  Cpu,
  GitBranch,
  HardDrive,
  Layers,
  Workflow,
} from 'lucide-react';
import { AnimatedBeam } from '@/components/ui/animated-beam';
import { useApp } from '@/context/app-context';
import { slugToRoute } from '@/lib/slug';
import { cn } from '@/lib/utils';

interface ArchNodeProps {
  nodeRef: React.RefObject<HTMLDivElement | null>;
  to: string;
  title: string;
  subtitle: string;
  meta: string;
  icon: ReactNode;
  accentClass: string;
  featured?: boolean;
}

function ArchNode({
  nodeRef,
  to,
  title,
  subtitle,
  meta,
  icon,
  accentClass,
  featured = false,
}: ArchNodeProps) {
  return (
    <div ref={nodeRef} className="relative z-10">
      <Link
        to={to}
        className={cn(
          'group flex items-center gap-2.5 rounded-xl border bg-card/95 backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md',
          featured
            ? 'flex-col justify-center border-primary/40 px-3.5 py-4 text-center shadow-sm ring-1 ring-primary/15 sm:px-5 sm:py-5'
            : 'border-border/90 px-2.5 py-2 shadow-2xs sm:px-3.5 sm:py-2.5',
        )}
      >
        <div
          className={cn(
            'flex shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105',
            featured ? 'h-10 w-10 sm:h-11 sm:w-11' : 'h-7 w-7 sm:h-8 sm:w-8',
            accentClass,
          )}
        >
          {icon}
        </div>
        <div className={cn('min-w-0', featured && 'flex flex-col items-center')}>
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                'truncate font-semibold text-foreground transition-colors group-hover:text-primary',
                featured ? 'text-xs sm:text-sm' : 'text-xs sm:text-[13px]',
              )}
            >
              {title}
            </span>
          </div>
          <p className="truncate font-mono text-[10px] text-muted-foreground sm:text-[11px]">
            {subtitle}
          </p>
          <span className="mt-0.5 hidden truncate font-mono text-[10px] text-muted-foreground/80 sm:block">
            {meta}
          </span>
        </div>
      </Link>
    </div>
  );
}

export function StlArchitectureBeam({ className }: { className?: string }) {
  const { isDark } = useApp();

  const containerRef = useRef<HTMLDivElement>(null);
  const containersRef = useRef<HTMLDivElement>(null);
  const rangesRef = useRef<HTMLDivElement>(null);
  const allocatorsRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLDivElement>(null);
  const algorithmsRef = useRef<HTMLDivElement>(null);
  const executionRef = useRef<HTMLDivElement>(null);

  const pathColor = isDark ? '#334155' : '#cbd5e1';
  const pathOpacity = isDark ? 0.55 : 0.7;

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div
        ref={containerRef}
        className="relative flex min-h-[272px] w-full items-center justify-between overflow-hidden rounded-xl border border-border/80 bg-muted/35 px-2.5 py-5 sm:min-h-[296px] sm:px-5 sm:py-6"
      >
        {/* Subtle technical blueprint dot grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-30"
          style={{
            backgroundImage: `radial-gradient(${isDark ? '#334155' : '#cbd5e1'} 1px, transparent 1px)`,
            backgroundSize: '18px 18px',
          }}
        />

        {/* Three-column STL Generic Architecture */}
        <div className="relative z-10 grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
          {/* Left column: Data sources & memory policies */}
          <div className="flex flex-col gap-3 sm:gap-3.5">
            <ArchNode
              nodeRef={containersRef}
              to={slugToRoute('cpp/container')}
              title="容器"
              subtitle="Containers"
              meta="<vector> · <map> · <mdspan>"
              icon={<Boxes className="h-4 w-4" />}
              accentClass="border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            />
            <ArchNode
              nodeRef={rangesRef}
              to={slugToRoute('cpp/ranges')}
              title="范围"
              subtitle="Ranges"
              meta="views · pipes · C++20"
              icon={<Layers className="h-4 w-4" />}
              accentClass="border-purple-500/25 bg-purple-500/10 text-purple-600 dark:text-purple-400"
            />
            <ArchNode
              nodeRef={allocatorsRef}
              to={slugToRoute('cpp/memory')}
              title="分配器"
              subtitle="Allocators"
              meta="pmr · memory_resource"
              icon={<HardDrive className="h-4 w-4" />}
              accentClass="border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400"
            />
          </div>

          {/* Center Hub: Iterators & Concepts decoupling layer */}
          <div className="flex flex-col items-center gap-2">
            <ArchNode
              nodeRef={hubRef}
              to={slugToRoute('cpp/iterator')}
              title="迭代器 / 概念"
              subtitle="Iterators & Concepts"
              meta="O(M + N) 抽象边界"
              icon={<GitBranch className="h-5 w-5" />}
              accentClass="border-primary/30 bg-primary/12 text-primary"
              featured
            />
            <Link
              to={slugToRoute('cpp/concepts')}
              className="relative z-10 inline-flex items-center gap-1 rounded-full border border-border bg-card/95 px-2.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              &lt;concepts&gt; C++20 →
            </Link>
          </div>

          {/* Right column: Generic operations & structured concurrency */}
          <div className="flex flex-col gap-5 sm:gap-6">
            <ArchNode
              nodeRef={algorithmsRef}
              to={slugToRoute('cpp/algorithm')}
              title="算法"
              subtitle="Algorithms"
              meta="sort · ranges::* · 100+"
              icon={<Workflow className="h-4 w-4" />}
              accentClass="border-orange-500/25 bg-orange-500/10 text-orange-600 dark:text-orange-400"
            />
            <ArchNode
              nodeRef={executionRef}
              to={slugToRoute('cpp/execution')}
              title="并发执行"
              subtitle="Execution"
              meta="Senders · C++26"
              icon={<Cpu className="h-4 w-4" />}
              accentClass="border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
            />
          </div>
        </div>

        {/* Animated Beams: Left -> Center */}
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={containersRef}
          toRef={hubRef}
          curvature={-36}
          duration={4.2}
          pathColor={pathColor}
          pathOpacity={pathOpacity}
          pathWidth={1.75}
          gradientStartColor="#10b981"
          gradientStopColor="#097df6"
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={rangesRef}
          toRef={hubRef}
          curvature={0}
          duration={3.8}
          delay={0.4}
          pathColor={pathColor}
          pathOpacity={pathOpacity}
          pathWidth={1.75}
          gradientStartColor="#a855f7"
          gradientStopColor="#097df6"
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={allocatorsRef}
          toRef={hubRef}
          curvature={36}
          duration={4.5}
          delay={0.8}
          pathColor={pathColor}
          pathOpacity={pathOpacity}
          pathWidth={1.75}
          gradientStartColor="#0ea5e9"
          gradientStopColor="#097df6"
        />

        {/* Animated Beams: Center -> Right */}
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={hubRef}
          toRef={algorithmsRef}
          curvature={-28}
          duration={3.9}
          delay={0.25}
          pathColor={pathColor}
          pathOpacity={pathOpacity}
          pathWidth={1.75}
          gradientStartColor="#097df6"
          gradientStopColor="#fa7319"
        />
        <AnimatedBeam
          containerRef={containerRef}
          fromRef={hubRef}
          toRef={executionRef}
          curvature={28}
          duration={4.3}
          delay={0.7}
          pathColor={pathColor}
          pathOpacity={pathOpacity}
          pathWidth={1.75}
          gradientStartColor="#097df6"
          gradientStopColor="#6366f1"
        />
      </div>

      {/* Caption strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          点击任意架构节点直达对应中文标准库文档，查看具名要求与接口复杂度。
        </span>
        <Link
          to={slugToRoute('cpp/named_req')}
          className="font-mono font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary"
        >
          具名要求 (Named Requirements) →
        </Link>
      </div>
    </div>
  );
}
