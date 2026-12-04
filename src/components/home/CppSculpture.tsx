import { Suspense, lazy, useState } from 'react';
import { cn } from '@/lib/utils';

const ChromeObject = lazy(() => import('@/components/canvasui/ChromeObject'));
const WireframeObject = lazy(() => import('@/components/canvasui/WireframeObject'));
const TopographicObject = lazy(() => import('@/components/canvasui/TopographicObject'));
const AsciiObject = lazy(() => import('@/components/canvasui/AsciiObject'));

type SculptureMaterial = 'chrome' | 'wireframe' | 'topo' | 'ascii';

const MATERIALS: readonly { id: SculptureMaterial; label: string }[] = [
  { id: 'chrome', label: '铬金' },
  { id: 'wireframe', label: '线框' },
  { id: 'topo', label: '等高线' },
  { id: 'ascii', label: 'ASCII' },
];

const EMBLEM_SRC = '/cpp-emblem.svg';
const STAGE_CLASS = 'h-[210px] w-full cursor-grab active:cursor-grabbing';

interface CppSculptureProps {
  isDark: boolean;
}

export function CppSculpture({ isDark }: CppSculptureProps) {
  const [material, setMaterial] = useState<SculptureMaterial>('chrome');

  return (
    <div className="flex w-full max-w-[300px] flex-col items-center">
      <div className="h-[210px] w-full">
        <Suspense
          fallback={
            <div
              className="flex h-[210px] w-full items-center justify-center"
              aria-hidden="true"
            >
              <span className="font-mono text-[11px] tracking-widest text-muted-foreground/35">
                C++
              </span>
            </div>
          }
        >
          {material === 'chrome' && (
            <ChromeObject
              src={EMBLEM_SRC}
              tint={isDark ? '#e6eaf2' : '#aeb7c4'}
              highlight={isDark ? '#3b82f6' : '#097df6'}
              environmentIntensity={isDark ? 1.18 : 1.28}
              roughness={0.07}
              flow={0.38}
              flowSpeed={0.35}
              flowScale={1.4}
              streaks={0.18}
              dispersion={0.16}
              cursorInfluence={1.1}
              depth={0.13}
              bevel={0.07}
              scale={2.85}
              floatIntensity={0.55}
              rotationIntensity={0.65}
              floatSpeed={1.5}
              orbit={true}
              zoom={false}
              autoRotate={true}
              autoRotateSpeed={0.35}
              className={STAGE_CLASS}
            />
          )}

          {material === 'wireframe' && (
            <WireframeObject
              src={EMBLEM_SRC}
              lineColor={isDark ? '#a1a1aa' : '#18181b'}
              nodeColor={isDark ? '#60a5fa' : '#097df6'}
              lineWidth={1}
              nodes={true}
              nodeSize={2.3}
              hiddenLines={0.22}
              topology={0.08}
              glow={isDark ? 0.5 : 0.3}
              scan={0.28}
              scanSpeed={0.9}
              depth={0.16}
              bevel={0}
              scale={2.85}
              floatIntensity={0.55}
              rotationIntensity={0.65}
              floatSpeed={1.5}
              orbit={true}
              zoom={false}
              autoRotate={true}
              autoRotateSpeed={0.35}
              className={STAGE_CLASS}
            />
          )}

          {material === 'topo' && (
            <TopographicObject
              src={EMBLEM_SRC}
              lines={14}
              indexEvery={4}
              lineWidth={0.95}
              indexWidth={1.45}
              lineColor={isDark ? '#a1a1aa' : '#27272a'}
              indexColor={isDark ? '#60a5fa' : '#097df6'}
              fill={isDark ? 0.35 : 0.28}
              shading={0.55}
              outline={1}
              drift={0.25}
              depth={0.16}
              scale={2.85}
              floatIntensity={0.55}
              rotationIntensity={0.65}
              floatSpeed={1.5}
              orbit={true}
              zoom={false}
              autoRotate={true}
              autoRotateSpeed={0.35}
              className={STAGE_CLASS}
            />
          )}

          {material === 'ascii' && (
            <AsciiObject
              src={EMBLEM_SRC}
              ascii={true}
              cellSize={7}
              cellAspect={0.6}
              colored={false}
              color={isDark ? '#e4e4e7' : '#18181b'}
              contrast={1.45}
              edgeContrast={2.8}
              exposure={1.25}
              invert={true}
              highlight={isDark ? '#60a5fa' : '#097df6'}
              environmentIntensity={1.4}
              roughness={0.35}
              scale={2.85}
              fov={55}
              cameraDistance={4}
              floatIntensity={0.55}
              rotationIntensity={0.65}
              floatSpeed={1.5}
              orbit={true}
              zoom={false}
              autoRotate={true}
              autoRotateSpeed={0.35}
              className={STAGE_CLASS}
            />
          )}
        </Suspense>
      </div>

      <div
        role="tablist"
        aria-label="徽标 3D 材质"
        className="mt-1 flex items-center justify-center gap-1"
      >
        {MATERIALS.map((item) => {
          const active = item.id === material;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMaterial(item.id)}
              className={cn(
                'cursor-pointer rounded-full px-2 py-0.5 font-mono text-[10.5px] transition-colors',
                active
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
