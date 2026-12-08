import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';

const GRID = 23; // Classic Minecraft Java spawn chunk radius (11 chunks each direction + center)
const CENTER = 11;
const TOTAL_CHUNKS = GRID * GRID;
const GENERATION_DURATION_MS = 1180;

// Exact Mojang Minecraft Java Edition LevelLoadingScreen ChunkStatus colors
const COLOR_STRUCTURE_STARTS = '#999999';
const COLOR_STRUCTURE_REFS = '#525c86';
const COLOR_BIOMES = '#84ab54';
const COLOR_NOISE = '#d1d1d1';
const COLOR_SURFACE = '#745633';
const COLOR_CARVERS = '#31517d';
const COLOR_FEATURES = '#22ab22';
const COLOR_LIGHT = '#cccccc';
const COLOR_SPAWN = '#e65a5a';
const COLOR_FULL = '#ffffff';

interface ChunkMeta {
  x: number;
  y: number;
  start: number;
  span: number;
  showSpawnRed: boolean;
}

function createChunkMap(): ChunkMeta[] {
  const list: ChunkMeta[] = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const dx = Math.abs(x - CENTER);
      const dy = Math.abs(y - CENTER);
      const chebyshev = Math.max(dx, dy) / CENTER; // Square ring distance 0..1
      const euclidean = Math.hypot(dx, dy) / Math.hypot(CENTER, CENTER);
      // Authentic MC Java square-dominant expansion with subtle corner lag & per-chunk async jitter.
      const ring = chebyshev * 0.78 + euclidean * 0.22;
      const hashA = ((Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1 + 1) % 1;
      const hashB = ((Math.sin(x * 269.5 + y * 183.3) * 19283.1234) % 1 + 1) % 1;
      const isOrigin = x === CENTER && y === CENTER;
      const start = isOrigin ? 0 : Math.max(0, ring * 0.72 + (hashA - 0.5) * 0.13);
      const span = 0.22 + hashB * 0.14;
      list.push({
        x,
        y,
        start,
        span,
        showSpawnRed: hashB > 0.68,
      });
    }
  }
  return list;
}

const CHUNK_MAP = createChunkMap();

function pickChunkColor(local: number, showSpawnRed: boolean): string | null {
  if (local < -0.16) return null;
  if (local < 0) return '#000000'; // Outer EMPTY frontier pixel just entering generation queue
  if (local < 0.09) return COLOR_STRUCTURE_STARTS;
  if (local < 0.18) return COLOR_STRUCTURE_REFS;
  if (local < 0.27) return COLOR_BIOMES;
  if (local < 0.38) return COLOR_NOISE;
  if (local < 0.48) return COLOR_SURFACE;
  if (local < 0.62) return COLOR_CARVERS;
  if (local < 0.77) return COLOR_FEATURES;
  if (local < 0.87) return COLOR_LIGHT;
  if (local < 0.94 && showSpawnRed) return COLOR_SPAWN;
  return COLOR_FULL;
}

function LevelLoadingScreen({ reducedMotion }: { reducedMotion: boolean }) {
  const { t } = useTranslation();
  const basePath = import.meta.env.BASE_URL;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (reducedMotion) {
      ctx.fillStyle = COLOR_FULL;
      ctx.fillRect(0, 0, GRID, GRID);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / GENERATION_DURATION_MS);
      // Slight ease-out matches how MC Java spawn chunks accelerate then finish outer corners.
      const globalP = 1 - Math.pow(1 - raw, 1.45);
      const timeline = globalP * 1.18;

      ctx.clearRect(0, 0, GRID, GRID);
      let fullCount = 0;

      for (let i = 0; i < CHUNK_MAP.length; i++) {
        const c = CHUNK_MAP[i];
        const local = raw >= 1 ? 1 : (timeline - c.start) / c.span;
        const color = pickChunkColor(local, c.showSpawnRed);
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(c.x, c.y, 1, 1);
          if (color === COLOR_FULL) fullCount++;
        }
      }

      const nextPercent = raw >= 1 ? 100 : Math.min(99, Math.round((fullCount / TOTAL_CHUNKS) * 100));
      setPercent((prev) => (prev === nextPercent ? prev : nextPercent));

      if (raw < 1) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const displayPercent = reducedMotion ? 100 : percent;
  const stageText =
    displayPercent < 30
      ? t('experience.load_terrain')
      : displayPercent < 88
        ? t('experience.load_spawn_chunks')
        : t('experience.load_joining');

  return (
    <motion.div
      className="fixed inset-0 z-[150] flex flex-col items-center justify-center pointer-events-none select-none overflow-hidden"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.03 }}
      transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      {/* Classic Minecraft Java darkened dirt tile backdrop */}
      <div
        className="absolute inset-0 image-rendering-pixelated"
        style={{
          backgroundImage: `url('${basePath}assets/textures/minecraft/dirt.png')`,
          backgroundRepeat: 'repeat',
          backgroundSize: '64px 64px',
        }}
      />
      <div className="absolute inset-0 bg-[#0d1117]/78" />

      {/* Authentic centered Minecraft Java LevelLoadingScreen stack */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Centered white pixel percentage directly above the chunk map */}
        <div
          className="mb-4 font-pixel text-2xl sm:text-3xl tracking-wider text-white tabular-nums"
          style={{ textShadow: '2px 2px 0 #1f1f1f' }}
        >
          {displayPercent}%
        </div>

        {/* Crisp 23x23 zero-gap pixel chunk map canvas floating directly over the dirt wall (no artificial box) */}
        <canvas
          ref={canvasRef}
          width={GRID}
          height={GRID}
          className="h-[161px] w-[161px] sm:h-[184px] sm:w-[184px] image-rendering-pixelated block"
        />

        {/* Authentic subtle MC loading caption below */}
        <p
          className="mt-5 font-mono text-xs sm:text-sm tracking-wide text-[#e2e8f0]"
          style={{ textShadow: '2px 2px 0 #1a1a1a' }}
        >
          {stageText}
        </p>
        <span
          className="mt-2 font-pixel text-[10px] tracking-[0.26em] text-white/45 uppercase"
          style={{ textShadow: '1px 1px 0 #111' }}
        >
          FIMEL STUDIO
        </span>
      </div>
    </motion.div>
  );
}

export function CurtainLoading({ isLoading, runKey = 0 }: { isLoading: boolean; runKey?: number }) {
  const reducedMotion = Boolean(useReducedMotion());

  return (
    <AnimatePresence>
      {isLoading && <LevelLoadingScreen key={runKey} reducedMotion={reducedMotion} />}
    </AnimatePresence>
  );
}
