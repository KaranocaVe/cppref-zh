import { Suspense, lazy } from 'react';

const AsciiObject = lazy(() => import('@/components/canvasui/AsciiObject'));

const EMBLEM_SRC = '/cpp-emblem.svg';
const STAGE_CLASS = 'h-[224px] w-full cursor-grab active:cursor-grabbing';

interface CppSculptureProps {
  isDark: boolean;
}

export function CppSculpture({ isDark }: CppSculptureProps) {
  return (
    <div className="flex w-full max-w-[300px] items-center justify-center">
      <div className="h-[224px] w-full">
        <Suspense
          fallback={
            <div
              className="flex h-[224px] w-full items-center justify-center"
              aria-hidden="true"
            >
              <span className="font-mono text-[11px] tracking-widest text-muted-foreground/35">
                C++
              </span>
            </div>
          }
        >
          <AsciiObject
            src={EMBLEM_SRC}
            ascii={true}
            cellSize={6}
            cellAspect={0.58}
            colored={false}
            color={isDark ? '#e4e4e7' : '#18181b'}
            contrast={1.55}
            edgeContrast={3.0}
            exposure={1.25}
            invert={true}
            highlight={isDark ? '#60a5fa' : '#097df6'}
            environmentIntensity={1.4}
            roughness={0.35}
            scale={2.9}
            fov={54}
            cameraDistance={3.9}
            floatIntensity={0.55}
            rotationIntensity={0.65}
            floatSpeed={1.5}
            orbit={true}
            zoom={false}
            autoRotate={true}
            autoRotateSpeed={0.35}
            className={STAGE_CLASS}
          />
        </Suspense>
      </div>
    </div>
  );
}
