import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

const CPP_IDENTIFIERS: readonly string[] = [
  'constexpr',
  'template<T>',
  'std::vector',
  'std::ranges',
  'co_await',
  'operator<=>',
  'noexcept',
  'requires',
  'std::span',
  'decltype',
  'std::expected',
  'nullptr',
  'std::atomic',
  '[[nodiscard]]',
  'std::move',
  'std::format',
  'consteval',
  'std::unique_ptr',
  'std::mdspan',
  'module',
  'std::variant',
  'std::jthread',
  'sizeof...',
  'concept',
  '#include',
  'static_assert',
  'std::print',
  'std::flat_map',
  'co_yield',
  'std::forward',
  'contract_assert',
  'auto&&',
  'std::optional',
  'namespace',
  'virtual',
  'override',
  'std::bit_cast',
  'std::views',
  'std::tuple',
  'typename',
  'std::shared_ptr',
  'alignas',
  'export',
  'std::string_view',
  '[[likely]]',
  'std::execution',
  'std::source_location',
  'std::coroutine',
  'constinit',
  'std::generator',
  'std::hive',
  'std::inplace_vector',
  'std::simd',
  'std::linalg',
  'std::latch',
  'std::function_ref',
];

const MICRO_FLICKER_GLYPHS = [':', '<', '=', '>', '+', '&', '*', '{', '}', ';', '#', '~'];
const HEX_EDGE_GLYPHS = ['#', ':', '=', '/', '\\', '<', '>', '{', '}', ';', '*'];
const CPP_CORE_GLYPHS = ['C', '+', ':', '=', '<', '>', '&', '*', '{', '}', ';', '#', 'T', '0', '1'];
const PLUS_GLYPHS = ['+', '+', '+', '=', ':', '#', '*'];
const DIM_GLYPHS = ['.', ':', '-', ';'];

type LatticePart = 'hex' | 'c' | 'plus';
type LatticeLayer = 'front' | 'wall' | 'back' | 'shadow';

interface LatticeNode {
  hx: number;
  hy: number;
  hz: number;
  nx: number;
  ny: number;
  nz: number;
  part: LatticePart;
  layer: LatticeLayer;
  glyph: string;
  altGlyph: string;
  // Convergence trajectory (screen-relative offsets from emblem center in radius units)
  sx: number;
  sy: number;
  sz: number;
  swirl: number;
  delay: number;
  duration: number;
  lockedAt: number;
  // Interactive spring displacement
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  spark: number;
  seed: number;
}

interface InboundToken {
  text: string;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  targetOffsetX: number;
  targetOffsetY: number;
  zDepth: number;
  delay: number;
  duration: number;
  fontSize: number;
  accent: boolean;
}

interface AmbientToken {
  text: string;
  angle: number;
  speed: number;
  radiusX: number;
  radiusY: number;
  phase: number;
  fontSize: number;
}

interface StageGeometry {
  width: number;
  height: number;
  cx: number;
  cy: number;
  radius: number;
  splitX: number;
}

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexMetric(x: number, y: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return Math.max(ax, ax * 0.5 + ay * 0.8660254) / 0.8660254;
}

function classifyPoint(x: number, y: number): LatticePart | null {
  // 1. Hollow pointy-top hexagon ring (outer 1.0, inner 0.81 => inner x-wall at ±0.701)
  const hm = hexMetric(x, y);
  if (hm >= 0.81 && hm <= 1.0) {
    return 'hex';
  }

  // 2. Bold geometric C left-centered at (-0.28, 0) => x ∈ [-0.615, -0.05]
  const cdx = x + 0.28;
  const cdy = y;
  const cr = Math.hypot(cdx, cdy);
  if (cr >= 0.16 && cr <= 0.34) {
    const ang = Math.atan2(cdy, cdx);
    if (Math.abs(ang) >= 0.78) {
      return 'c';
    }
  }

  // 3. First + centered at (0.16, 0) => x ∈ [0.025, 0.295], crisp 2-3 cell stroke
  const p1x = Math.abs(x - 0.16);
  const p1y = Math.abs(y);
  if ((p1x <= 0.135 && p1y <= 0.054) || (p1x <= 0.054 && p1y <= 0.135)) {
    return 'plus';
  }

  // 4. Second + centered at (0.48, 0) => x ∈ [0.345, 0.615], generous 0.086 clearance from inner wall 0.701
  const p2x = Math.abs(x - 0.48);
  const p2y = Math.abs(y);
  if ((p2x <= 0.135 && p2y <= 0.054) || (p2x <= 0.054 && p2y <= 0.135)) {
    return 'plus';
  }

  return null;
}

function buildLatticeNodes(seedOffset: number): LatticeNode[] {
  const rng = createRng(0x20260502 ^ seedOffset);
  const glyphPool = CPP_IDENTIFIERS.join('').replace(/\s+/g, '');
  let poolCursor = Math.floor(rng() * glyphPool.length);

  const nextChar = () => {
    const ch = glyphPool[poolCursor % glyphPool.length];
    poolCursor += 1;
    return ch;
  };

  // Crisp non-overlapping monospace lattice spacing
  const stepX = 0.045;
  const stepY = 0.064;
  const hexFrontZ = 0.14;
  const hexBackZ = -0.16;
  const cppFrontZ = 0.2;
  const cppShadowZ = 0.05;

  const nodes: LatticeNode[] = [];

  for (let y = -1.0; y <= 1.001; y += stepY) {
    for (let x = -1.0; x <= 1.001; x += stepX) {
      const part = classifyPoint(x, y);
      if (!part) continue;

      const leftOut = classifyPoint(x - stepX, y) !== part;
      const rightOut = classifyPoint(x + stepX, y) !== part;
      const topOut = classifyPoint(x, y - stepY) !== part;
      const botOut = classifyPoint(x, y + stepY) !== part;
      const isEdge = leftOut || rightOut || topOut || botOut;

      let enx = (rightOut ? 1 : 0) - (leftOut ? 1 : 0);
      let eny = (botOut ? 1 : 0) - (topOut ? 1 : 0);
      const elen = Math.hypot(enx, eny);
      if (elen > 0.001) {
        enx /= elen;
        eny /= elen;
      }

      // Dramatic 360° spawn across the entire masthead width
      const angle = Math.atan2(y, x) + (rng() - 0.5) * 1.1;
      const fromFarLeft = rng() < 0.36;
      const spawnDist = fromFarLeft ? 3.0 + rng() * 4.2 : 2.0 + rng() * 2.9;
      const sx = fromFarLeft
        ? -(2.2 + rng() * 4.6)
        : Math.cos(angle) * spawnDist * (1.28 + rng() * 0.42);
      const sy = fromFarLeft
        ? (rng() - 0.5) * 2.4
        : Math.sin(angle) * spawnDist * 0.85;
      const sz = (rng() - 0.5) * 2.4;

      // Spiraling crystallization timing: fast immediate action, tight unified lock-in by ~2.0s
      const radialNorm = Math.min(1, Math.hypot(x, y));
      const baseDelay =
        part === 'hex'
          ? 0.08 + ((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 0.52 + rng() * 0.28
          : 0.26 + radialNorm * 0.42 + rng() * 0.32;
      const baseDur = 0.82 + rng() * 0.38;

      let ch: string;
      if (part === 'plus') {
        ch = PLUS_GLYPHS[Math.floor(rng() * PLUS_GLYPHS.length)];
      } else if (part === 'c') {
        ch = rng() < 0.52
          ? CPP_CORE_GLYPHS[Math.floor(rng() * CPP_CORE_GLYPHS.length)]
          : nextChar();
      } else {
        ch = isEdge && rng() < 0.45
          ? HEX_EDGE_GLYPHS[Math.floor(rng() * HEX_EDGE_GLYPHS.length)]
          : nextChar();
      }

      const frontZ = part === 'hex' ? hexFrontZ : cppFrontZ;

      nodes.push({
        hx: x,
        hy: y,
        hz: frontZ,
        nx: isEdge ? enx * 0.22 : 0,
        ny: isEdge ? eny * 0.22 : 0,
        nz: 0.97,
        part,
        layer: 'front',
        glyph: ch,
        altGlyph: MICRO_FLICKER_GLYPHS[Math.floor(rng() * MICRO_FLICKER_GLYPHS.length)],
        sx,
        sy,
        sz,
        swirl: (rng() < 0.5 ? 1 : -1) * (0.9 + rng() * 1.4),
        delay: baseDelay,
        duration: baseDur,
        lockedAt: baseDelay + baseDur,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
        spark: 0,
        seed: rng() * Math.PI * 2,
      });

      // Extruded 3D bevel walls & back silhouette ONLY on the hexagon frame
      // so the floating inner C++ reads with razor-sharp, museum-grade figure-ground clarity!
      if (part === 'hex' && isEdge) {
        for (const wz of [0.03, -0.06]) {
          nodes.push({
            hx: x,
            hy: y,
            hz: wz,
            nx: enx * 0.92,
            ny: eny * 0.92,
            nz: 0.22,
            part: 'hex',
            layer: 'wall',
            glyph: HEX_EDGE_GLYPHS[Math.floor(rng() * HEX_EDGE_GLYPHS.length)],
            altGlyph: ':',
            sx: sx * 0.9,
            sy: sy * 0.9,
            sz: sz - 0.35,
            swirl: (rng() < 0.5 ? 1 : -1) * (0.65 + rng() * 0.9),
            delay: baseDelay + 0.06,
            duration: baseDur,
            lockedAt: baseDelay + 0.06 + baseDur,
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            spark: 0,
            seed: rng() * Math.PI * 2,
          });
        }

        nodes.push({
          hx: x,
          hy: y,
          hz: hexBackZ,
          nx: 0,
          ny: 0,
          nz: -1,
          part: 'hex',
          layer: 'back',
          glyph: DIM_GLYPHS[Math.floor(rng() * DIM_GLYPHS.length)],
          altGlyph: '.',
          sx: sx * 1.05,
          sy: sy * 1.05,
          sz: sz - 0.65,
          swirl: (rng() < 0.5 ? 1 : -1) * 0.7,
          delay: baseDelay + 0.1,
          duration: baseDur,
          lockedAt: baseDelay + 0.1 + baseDur,
          ox: 0,
          oy: 0,
          vx: 0,
          vy: 0,
          spark: 0,
          seed: rng() * Math.PI * 2,
        });
      }

      // Subtle floating 3D parallax echo plane behind inner C++ for crisp depth without clutter
      if (part !== 'hex' && !isEdge && rng() < 0.55) {
        nodes.push({
          hx: x,
          hy: y,
          hz: cppShadowZ,
          nx: 0,
          ny: 0,
          nz: 0.6,
          part,
          layer: 'shadow',
          glyph: ':',
          altGlyph: '.',
          sx: sx * 0.95,
          sy: sy * 0.95,
          sz: sz - 0.2,
          swirl: (rng() < 0.5 ? 1 : -1) * 0.8,
          delay: baseDelay + 0.08,
          duration: baseDur,
          lockedAt: baseDelay + 0.08 + baseDur,
          ox: 0,
          oy: 0,
          vx: 0,
          vy: 0,
          spark: 0,
          seed: rng() * Math.PI * 2,
        });
      }
    }
  }

  return nodes;
}

function buildInboundTokens(geo: StageGeometry, seedOffset: number): InboundToken[] {
  const rng = createRng(0xc0de2026 ^ seedOffset);
  const { width, height, cx, cy, radius } = geo;
  const tokens: InboundToken[] = [];

  for (let i = 0; i < CPP_IDENTIFIERS.length; i++) {
    const text = CPP_IDENTIFIERS[i];
    const sector = i % 6;
    let startX: number;
    let startY: number;

    if (sector === 0 || sector === 3) {
      // Far left & mid-left sweeping all the way across the masthead into the emblem
      startX = -30 + rng() * (width * 0.28);
      startY = 8 + rng() * (height - 16);
    } else if (sector === 1) {
      // Top edge across the masthead
      startX = width * (0.14 + rng() * 0.86);
      startY = -18 - rng() * 22;
    } else if (sector === 2) {
      // Far right edge
      startX = width + 22 + rng() * 68;
      startY = 4 + rng() * (height - 8);
    } else if (sector === 4) {
      // Bottom edge sweeping upward
      startX = width * (0.18 + rng() * 0.82);
      startY = height + 18 + rng() * 24;
    } else {
      // Wide radial surround around the emblem
      const a = rng() * Math.PI * 2;
      startX = cx + Math.cos(a) * Math.max(width * 0.4, radius * 2.7);
      startY = cy + Math.sin(a) * Math.max(height * 0.62, radius * 1.8);
    }

    const ta = rng() * Math.PI * 2;
    const tr = radius * (0.1 + rng() * 0.72);
    const targetOffsetX = Math.cos(ta) * tr;
    const targetOffsetY = Math.sin(ta) * tr;

    const midX = (startX + (cx + targetOffsetX)) * 0.5;
    const midY = (startY + (cy + targetOffsetY)) * 0.5;
    const dx = cx + targetOffsetX - startX;
    const dy = cy + targetOffsetY - startY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const perpScale = (rng() < 0.5 ? 1 : -1) * Math.min(108, dist * (0.16 + rng() * 0.18));
    const ctrlX = midX - (dy / dist) * perpScale;
    const ctrlY = midY + (dx / dist) * perpScale;

    // Immediate energetic launch wave from t = 0.00s..0.95s so action starts on frame 1!
    tokens.push({
      text,
      startX,
      startY,
      ctrlX,
      ctrlY,
      targetOffsetX,
      targetOffsetY,
      zDepth: (rng() - 0.5) * 0.85,
      delay: (i / CPP_IDENTIFIERS.length) * 0.92 + rng() * 0.08,
      duration: 0.74 + rng() * 0.42,
      fontSize: 10.5 + rng() * 2.2,
      accent: i % 4 === 0,
    });
  }

  return tokens;
}

function buildAmbientTokens(): AmbientToken[] {
  const picks = [
    'constexpr',
    'std::ranges',
    'co_await',
    'operator<=>',
    'template<T>',
    'noexcept',
  ];
  // Strictly clear of the hexagon silhouette (radiusX >= 1.56, radiusY >= 1.2)
  return picks.map((text, idx) => ({
    text,
    angle: (idx / picks.length) * Math.PI * 2 + 0.3,
    speed: (idx % 2 === 0 ? 1 : -1) * (0.065 + (idx % 3) * 0.018),
    radiusX: 1.58 + (idx % 2) * 0.18,
    radiusY: 1.18 + ((idx + 1) % 2) * 0.14,
    phase: idx * 1.37,
    fontSize: 9.5 + (idx % 2) * 0.5,
  }));
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export interface CppAsciiEmblemProps {
  isDark: boolean;
  stageRef: React.RefObject<HTMLElement | null>;
  anchorRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Full-masthead ASCII C++ convergence sculpture:
 * 56 curated C++ identifiers streak in from all directions across the masthead canvas
 * with tapered vector trails, dissociate into ASCII glyphs, and lock into an interactive
 * rotating 3D extruded C++ hexagon monolith anchored in the right negative space.
 */
export function CppAsciiEmblem({ isDark, stageRef, anchorRef }: CppAsciiEmblemProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDarkRef = useRef(isDark);
  const [settled, setSettled] = useState(false);

  const animStateRef = useRef({
    runStart: 0,
    seed: 1,
    reducedMotion: false,
    nodes: [] as LatticeNode[],
    tokens: [] as InboundToken[],
    ambient: buildAmbientTokens(),
    geo: {
      width: 1280,
      height: 290,
      cx: 1020,
      cy: 145,
      radius: 108,
      splitX: 680,
    } as StageGeometry,
    dragYaw: 0,
    dragPitch: 0,
    velYaw: 0,
    velPitch: 0,
    dragging: false,
    dragMoved: false,
    lastPointerX: 0,
    lastPointerY: 0,
    hoverActive: false,
    hoverX: -9999,
    hoverY: -9999,
    settledNotified: false,
  });

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  const triggerReplay = useCallback(() => {
    const st = animStateRef.current;
    st.seed += 1;
    st.nodes = buildLatticeNodes(st.seed);
    st.tokens = buildInboundTokens(st.geo, st.seed);
    st.runStart = performance.now();
    st.settledNotified = false;
    setSettled(false);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const anchor = anchorRef.current;
    const canvas = canvasRef.current;
    if (!stage || !anchor || !canvas) return;

    const st = animStateRef.current;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    st.reducedMotion = mq.matches;

    const measure = () => {
      const stageRect = stage.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();
      const width = Math.max(1, Math.round(stageRect.width));
      const height = Math.max(1, Math.round(stageRect.height));

      const anchorVisible = anchorRect.width > 40 && anchorRect.height > 40;
      const cx = anchorVisible
        ? anchorRect.left - stageRect.left + anchorRect.width * 0.5
        : width * 0.78;
      const cy = anchorVisible
        ? anchorRect.top - stageRect.top + anchorRect.height * 0.5
        : height * 0.5;
      const radius = anchorVisible
        ? Math.min(anchorRect.width * 0.39, anchorRect.height * 0.44, 114)
        : 92;
      const splitX = anchorVisible
        ? Math.max(0, anchorRect.left - stageRect.left - 36)
        : width * 0.56;

      st.geo = { width, height, cx, cy, radius, splitX };

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (st.nodes.length === 0) {
        st.nodes = buildLatticeNodes(st.seed);
      }
      st.tokens = buildInboundTokens(st.geo, st.seed);
    };

    measure();
    st.runStart = st.reducedMotion ? performance.now() - 4000 : performance.now();
    if (st.reducedMotion) {
      st.settledNotified = true;
      setSettled(true);
    }

    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(anchor);

    const onMotionChange = () => {
      st.reducedMotion = mq.matches;
    };
    mq.addEventListener('change', onMotionChange);

    interface ProjectedCell {
      sx: number;
      sy: number;
      z: number;
      scale: number;
      alpha: number;
      lum: number;
      cobaltMix: number;
      glyph: string;
      part: LatticePart;
      layer: LatticeLayer;
    }
    const drawList: ProjectedCell[] = [];

    let rafId = 0;
    let prevTime = performance.now();

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (document.visibilityState === 'hidden') {
        prevTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const anchorRect = anchor.getBoundingClientRect();
      if (anchorRect.width < 40) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height, cx, cy, radius, splitX } = st.geo;
      const dpr = canvas.width / Math.max(1, width);
      const dark = isDarkRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const elapsed = st.reducedMotion ? 5.0 : (now - st.runStart) / 1000;
      const settleTime = 2.0;

      if (!st.settledNotified && elapsed >= settleTime) {
        st.settledNotified = true;
        setSettled(true);
      }

      if (!st.dragging) {
        st.dragYaw += st.velYaw * dt;
        st.dragPitch += st.velPitch * dt;
        const damp = Math.exp(-3.8 * dt);
        st.velYaw *= damp;
        st.velPitch *= damp;
        const recenter = Math.exp(-0.55 * dt);
        st.dragYaw *= recenter;
        st.dragPitch *= recenter;
      }

      // Gentle 3D sculptural turntable keeping C++ prominently readable while revealing bevel depth
      const idleBlend = Math.min(1, Math.max(0, (elapsed - 1.15) / 1.0));
      const idleYaw = st.reducedMotion ? 0.14 : Math.sin(elapsed * 0.56) * 0.28 * idleBlend;
      const idlePitch = st.reducedMotion ? -0.05 : Math.cos(elapsed * 0.39) * 0.12 * idleBlend;

      let pointerTiltY = 0;
      let pointerTiltX = 0;
      if (st.hoverActive && !st.dragging) {
        pointerTiltY = Math.max(-0.22, Math.min(0.22, ((st.hoverX - cx) / (radius * 2.2)) * 0.22));
        pointerTiltX = Math.max(-0.18, Math.min(0.18, -((st.hoverY - cy) / (radius * 2.2)) * 0.18));
      }

      const yaw = idleYaw + st.dragYaw + pointerTiltY;
      const pitch = idlePitch + st.dragPitch + pointerTiltX;
      const floatY = st.reducedMotion ? 0 : Math.sin(elapsed * 1.3) * 3.0 * idleBlend;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      // Sweeping studio key light vector
      const lightAngle = elapsed * 0.85;
      const lx = Math.cos(lightAngle) * 0.58;
      const ly = -0.5 + Math.sin(lightAngle * 0.7) * 0.16;
      const lz = 0.82;
      const lLen = Math.hypot(lx, ly, lz);
      const nlx = lx / lLen;
      const nly = ly / lLen;
      const nlz = lz / lLen;

      const monoFont =
        'ui-monospace, "JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, monospace';

      // High-contrast monochrome + surgical cobalt highlight
      const inkBase = dark ? [244, 244, 245] : [18, 18, 21];
      const inkDim = dark ? [113, 113, 122] : [128, 128, 138];
      const cobalt = dark ? [96, 165, 250] : [9, 125, 246];

      const blendColor = (lum: number, cobaltMix: number, alpha: number) => {
        const clampedLum = Math.max(0, Math.min(1, lum));
        let r = inkDim[0] + (inkBase[0] - inkDim[0]) * clampedLum;
        let g = inkDim[1] + (inkBase[1] - inkDim[1]) * clampedLum;
        let b = inkDim[2] + (inkBase[2] - inkDim[2]) * clampedLum;
        if (cobaltMix > 0.01) {
          const m = Math.min(1, cobaltMix);
          r = r + (cobalt[0] - r) * m;
          g = g + (cobalt[1] - g) * m;
          b = b + (cobalt[2] - b) * m;
        }
        return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha.toFixed(3)})`;
      };

      const leftZoneAttenuation = (x: number) => {
        if (x >= splitX) return 1;
        const t = Math.max(0, Math.min(1, x / Math.max(1, splitX)));
        return 0.26 + t * 0.36;
      };

      // ================================================================
      // PASS 1: Whisper-quiet orbital satellite tokens outside hexagon
      // ================================================================
      if (!st.reducedMotion && elapsed > 1.75) {
        const ambFade = Math.min(1, (elapsed - 1.75) / 1.2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const amb of st.ambient) {
          const a = amb.angle + elapsed * amb.speed;
          const ax = cx + Math.cos(a) * radius * amb.radiusX;
          const ay = cy + floatY + Math.sin(a) * radius * amb.radiusY;
          // Keep completely inside masthead vertical bounds without clipping
          if (ay < 16 || ay > height - 16 || ax < -30 || ax > width + 30) continue;
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 0.85 + amb.phase);
          const alpha = ambFade * (0.12 + pulse * 0.13) * leftZoneAttenuation(ax);
          if (alpha < 0.02) continue;
          ctx.font = `500 ${amb.fontSize}px ${monoFont}`;
          ctx.fillStyle = blendColor(0.55, 0.14, alpha);
          ctx.fillText(amb.text, ax, ay);
        }
      }

      // ================================================================
      // PASS 2: 56 Inbound C++ Identifiers with crisp vector streak trails
      // ================================================================
      if (!st.reducedMotion && elapsed < 2.25) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (const tok of st.tokens) {
          const local = (elapsed - tok.delay) / tok.duration;
          if (local <= 0 || local >= 1.04) continue;

          const u = Math.min(1, local);
          const eased = easeInOutCubic(u);
          const inv = 1 - eased;

          const tx = cx + tok.targetOffsetX;
          const ty = cy + floatY + tok.targetOffsetY;

          const px = inv * inv * tok.startX + 2 * inv * eased * tok.ctrlX + eased * eased * tx;
          const py = inv * inv * tok.startY + 2 * inv * eased * tok.ctrlY + eased * eased * ty;

          const fadeIn = Math.min(1, u / 0.12);
          const fadeOut = u > 0.68 ? Math.max(0, 1 - (u - 0.68) / 0.34) : 1;
          const alpha = fadeIn * fadeOut * (dark ? 0.92 : 0.84) * leftZoneAttenuation(px);
          if (alpha <= 0.02) continue;

          // Tapered ASCII vector tail along Bezier curve behind the identifier (no blurry double-text)
          const tailSteps = 4;
          ctx.font = `500 8.5px ${monoFont}`;
          for (let step = 1; step <= tailSteps; step++) {
            const tu = Math.max(0, u - step * 0.048);
            const te = easeInOutCubic(tu);
            const tinv = 1 - te;
            const gx = tinv * tinv * tok.startX + 2 * tinv * te * tok.ctrlX + te * te * tx;
            const gy = tinv * tinv * tok.startY + 2 * tinv * te * tok.ctrlY + te * te * ty;
            const tailAlpha = alpha * (0.42 * (1 - step / (tailSteps + 1)));
            ctx.fillStyle = blendColor(0.65, tok.accent ? 0.85 : 0.45, tailAlpha);
            ctx.fillText(step === 1 ? '·' : '.', gx, gy);
          }

          // Character-by-character dissociation as token enters capture zone
          let display = tok.text;
          if (u > 0.64) {
            const keep = Math.max(2, Math.ceil(tok.text.length * (1 - (u - 0.64) / 0.42)));
            display = tok.text.slice(0, keep);
          }

          const depthScale = 0.88 + (1 - Math.abs(tok.zDepth)) * 0.16 + eased * 0.06;
          const fSize = Math.max(9, tok.fontSize * depthScale);
          ctx.font = `600 ${fSize.toFixed(1)}px ${monoFont}`;

          const cobaltBoost = tok.accent ? 0.78 : u > 0.56 ? (u - 0.56) * 1.5 : 0.12;
          ctx.fillStyle = blendColor(0.95, cobaltBoost, alpha);
          ctx.fillText(display, px, py);
        }
      }

      // ================================================================
      // PASS 3: Converging & 3D-Projected ASCII Lattice (C++ Hexagon)
      // ================================================================
      const focal = 3.5;
      drawList.length = 0;

      for (let i = 0; i < st.nodes.length; i++) {
        const n = st.nodes[i];
        const rawP = st.reducedMotion ? 1 : (elapsed - n.delay) / n.duration;
        if (rawP <= 0) continue;

        const p = Math.min(1, rawP);
        const ep = easeOutQuint(p);
        const remain = 1 - ep;

        const rx1 = n.hx * cosY + n.hz * sinY;
        const rz1 = -n.hx * sinY + n.hz * cosY;
        const ry2 = n.hy * cosP - rz1 * sinP;
        const rz2 = n.hy * sinP + rz1 * cosP;

        const rnx1 = n.nx * cosY + n.nz * sinY;
        const rnz1 = -n.nx * sinY + n.nz * cosY;
        const rny2 = n.ny * cosP - rnz1 * sinP;
        const rnz2 = n.ny * sinP + rnz1 * cosP;

        let x3 = rx1;
        let y3 = ry2;
        let z3 = rz2;

        if (remain > 0.0005) {
          const swirlAngle = n.swirl * remain * remain * 2.05;
          const sc = Math.cos(swirlAngle);
          const ss = Math.sin(swirlAngle);
          const ox = n.sx * remain;
          const oy = n.sy * remain;
          x3 = rx1 + ox * sc - oy * ss;
          y3 = ry2 + ox * ss + oy * sc;
          z3 = rz2 + n.sz * remain;
        }

        const persp = focal / Math.max(0.85, focal - z3);
        let screenX = cx + x3 * radius * persp;
        let screenY = cy + floatY + y3 * radius * persp;

        // Magnetic pointer wake on settled front glyphs
        if (p >= 0.99 && st.hoverActive && !st.dragging && n.layer === 'front') {
          const mdx = screenX - st.hoverX;
          const mdy = screenY - st.hoverY;
          const mDist = Math.hypot(mdx, mdy);
          const magnetR = radius * 0.42;
          if (mDist < magnetR && mDist > 0.5) {
            const force = (1 - mDist / magnetR) * 15;
            n.vx += (mdx / mDist) * force * dt * 26;
            n.vy += (mdy / mDist) * force * dt * 26;
            n.spark = Math.max(n.spark, (1 - mDist / magnetR) * 0.85);
          }
        }

        const springK = 120;
        const springDamp = Math.exp(-10.8 * dt);
        n.vx += -n.ox * springK * dt;
        n.vy += -n.oy * springK * dt;
        n.vx *= springDamp;
        n.vy *= springDamp;
        n.ox += n.vx * dt;
        n.oy += n.vy * dt;
        n.spark = Math.max(0, n.spark - dt * 2.8);

        screenX += n.ox;
        screenY += n.oy;

        if (screenX < -24 || screenX > width + 24 || screenY < -24 || screenY > height + 24) {
          continue;
        }

        let lockFlash = 0;
        if (!st.reducedMotion && p >= 0.92) {
          const sinceLock = elapsed - n.lockedAt;
          if (sinceLock >= -0.05 && sinceLock < 0.34) {
            lockFlash = Math.max(0, 1 - Math.abs(sinceLock) / 0.34);
          }
        }

        const ndotl = Math.max(0, rnx1 * nlx + rny2 * nly + rnz2 * nlz);
        const sweepBand = Math.max(
          0,
          1 - Math.abs((rx1 * 0.72 + ry2 * 0.48) - Math.sin(elapsed * 0.85) * 1.15) * 2.2,
        );
        const spec = Math.pow(ndotl, 3) * 0.42 + sweepBand * 0.3;

        let lum = 0.38 + ndotl * 0.52 + spec * 0.22;
        let alpha = Math.min(1, rawP / 0.2);
        let cobaltMix = lockFlash * 0.95 + n.spark * 0.85;

        if (n.layer === 'back') {
          alpha *= dark ? 0.2 : 0.16;
          lum *= 0.4;
        } else if (n.layer === 'wall') {
          alpha *= dark ? 0.48 : 0.42;
          lum = 0.24 + ndotl * 0.62;
          cobaltMix += spec * 0.32;
        } else if (n.layer === 'shadow') {
          alpha *= dark ? 0.22 : 0.18;
          lum = 0.5;
          cobaltMix += 0.45;
        } else if (n.part === 'plus') {
          // Crisp, bright twin ++ with subtle cobalt tint so `C++` reads in 0.05s!
          alpha *= 1.0;
          lum = 1.0;
          cobaltMix += (dark ? 0.48 : 0.42) + sweepBand * 0.35;
        } else if (n.part === 'c') {
          // Crisp high-contrast geometric C centerpiece
          alpha *= 1.0;
          lum = Math.min(1, 0.88 + ndotl * 0.16 + spec * 0.15);
          cobaltMix += sweepBand * (dark ? 0.32 : 0.26);
        } else {
          // Sculptural monochrome hexagon frame
          alpha *= dark ? 0.78 : 0.74;
          lum = Math.min(1, 0.42 + ndotl * 0.46 + spec * 0.2);
          cobaltMix += sweepBand * 0.14;
        }

        if (remain > 0.05) {
          alpha *= leftZoneAttenuation(screenX);
          cobaltMix = Math.max(cobaltMix, remain * 0.46);
        }

        const glyph =
          n.spark > 0.35 || (remain > 0.25 && Math.sin(elapsed * 18 + n.seed) > 0.4)
            ? n.altGlyph
            : n.glyph;

        drawList.push({
          sx: screenX,
          sy: screenY,
          z: z3,
          scale: persp,
          alpha,
          lum,
          cobaltMix,
          glyph,
          part: n.part,
          layer: n.layer,
        });
      }

      drawList.sort((a, b) => a.z - b.z);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Razor-sharp non-overlapping monospace sizing
      const baseFontPx = Math.max(6.8, Math.min(8.2, radius * 0.072));
      for (let i = 0; i < drawList.length; i++) {
        const cell = drawList[i];
        const isCppFront = (cell.part === 'c' || cell.part === 'plus') && cell.layer === 'front';
        const weight = isCppFront ? 700 : 500;
        const sizeMult = cell.part === 'plus' ? 1.12 : cell.part === 'c' ? 1.04 : 0.94;
        const size = (baseFontPx * cell.scale * sizeMult).toFixed(1);
        ctx.font = `${weight} ${size}px ${monoFont}`;
        ctx.fillStyle = blendColor(cell.lum, cell.cobaltMix, cell.alpha);
        ctx.fillText(cell.glyph, cell.sx, cell.sy);
      }

      // ================================================================
      // PASS 4: Subtle Hexagonal ASCII Crystallization Ripple at Lock-In
      // ================================================================
      if (!st.reducedMotion && elapsed >= 1.72 && elapsed <= 2.48) {
        const rp = (elapsed - 1.72) / 0.76;
        const rr = radius * (1.0 + easeOutQuint(rp) * 0.54);
        const rAlpha = (1 - rp) * (1 - rp) * (dark ? 0.55 : 0.45);
        const dots = 36;
        ctx.font = `600 9px ${monoFont}`;
        ctx.fillStyle = blendColor(0.9, 0.82, rAlpha);
        for (let k = 0; k < dots; k++) {
          const t = (k / dots) * 6;
          const side = Math.floor(t);
          const frac = t - side;
          const a0 = -Math.PI / 2 + (side * Math.PI) / 3;
          const a1 = -Math.PI / 2 + ((side + 1) * Math.PI) / 3;
          const x = cx + (Math.cos(a0) * (1 - frac) + Math.cos(a1) * frac) * rr;
          const y = cy + floatY + (Math.sin(a0) * (1 - frac) + Math.sin(a1) * frac) * rr;
          ctx.fillText(k % 3 === 0 ? '+' : '·', x, y);
        }
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      mq.removeEventListener('change', onMotionChange);
    };
  }, [stageRef, anchorRef]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const stage = stageRef.current;
    if (!anchor || !stage) return;

    const st = animStateRef.current;

    const toStageCoords = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onPointerEnter = (e: PointerEvent) => {
      const p = toStageCoords(e);
      st.hoverActive = true;
      st.hoverX = p.x;
      st.hoverY = p.y;
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = toStageCoords(e);
      st.hoverActive = true;
      st.hoverX = p.x;
      st.hoverY = p.y;

      if (st.dragging) {
        const dx = e.clientX - st.lastPointerX;
        const dy = e.clientY - st.lastPointerY;
        if (Math.hypot(dx, dy) > 2) st.dragMoved = true;
        st.dragYaw += dx * 0.011;
        st.dragPitch = Math.max(-0.9, Math.min(0.9, st.dragPitch + dy * 0.009));
        st.velYaw = dx * 0.06;
        st.velPitch = dy * 0.05;
        st.lastPointerX = e.clientX;
        st.lastPointerY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      st.dragging = true;
      st.dragMoved = false;
      st.lastPointerX = e.clientX;
      st.lastPointerY = e.clientY;
      st.velYaw = 0;
      st.velPitch = 0;
      anchor.setPointerCapture?.(e.pointerId);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!st.dragging) return;
      st.dragging = false;
      anchor.releasePointerCapture?.(e.pointerId);
      if (!st.dragMoved && !(e.target as HTMLElement | null)?.closest('button')) {
        triggerReplay();
      }
    };

    const onPointerLeave = () => {
      st.hoverActive = false;
      st.hoverX = -9999;
      st.hoverY = -9999;
      st.dragging = false;
    };

    anchor.addEventListener('pointerenter', onPointerEnter);
    anchor.addEventListener('pointermove', onPointerMove);
    anchor.addEventListener('pointerdown', onPointerDown);
    anchor.addEventListener('pointerup', onPointerUp);
    anchor.addEventListener('pointercancel', onPointerLeave);
    anchor.addEventListener('pointerleave', onPointerLeave);

    return () => {
      anchor.removeEventListener('pointerenter', onPointerEnter);
      anchor.removeEventListener('pointermove', onPointerMove);
      anchor.removeEventListener('pointerdown', onPointerDown);
      anchor.removeEventListener('pointerup', onPointerUp);
      anchor.removeEventListener('pointercancel', onPointerLeave);
      anchor.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [anchorRef, stageRef, triggerReplay]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] hidden lg:block"
      />

      {settled && (
        <button
          type="button"
          onClick={triggerReplay}
          title="重新播放 C++ 标识符汇聚动画（或直接点击徽标）"
          aria-label="重新播放 C++ 标识符汇聚动画"
          className={cn(
            'absolute right-4 bottom-3 z-20 hidden cursor-pointer items-center gap-1 rounded-md border border-border/75 bg-background/75 px-2 py-1 font-mono text-[10.5px] text-muted-foreground opacity-55 backdrop-blur-sm transition-all hover:border-foreground/30 hover:text-foreground hover:opacity-100 lg:inline-flex',
          )}
        >
          <RotateCcw className="h-3 w-3" />
          <span>重聚</span>
        </button>
      )}
    </>
  );
}
