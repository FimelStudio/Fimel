import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, useTexture } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { Layers } from 'lucide-react';
import * as THREE from 'three';
import { useAnimationActivity } from '../hooks/useAnimationActivity';
import { SceneReady } from './SceneReady';
import { useSceneFailureGuard, type SceneLifecycleProps } from './sceneLifecycle';
import { playUiTone, unlockAchievement } from '../lib/fimel-experience';

type BlockKind =
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'cobblestone'
  | 'obsidian'
  | 'diamond'
  | 'redstone'
  | 'emerald'
  | 'crafting'
  | 'oak_log'
  | 'cherry'
  | 'ice';

interface VoxelSpec {
  pos: [number, number, number];
  kind: BlockKind;
  layer: 'top' | 'mid' | 'base';
}

// Handcrafted miniature Minecraft cherry floating island diorama (3 architectural layers).
const ISLAND_VOXELS: readonly VoxelSpec[] = [
  // Base layer: Obsidian & Redstone logic core forming the tapered island underside
  { pos: [0, -2, 0], kind: 'obsidian', layer: 'base' },
  { pos: [0, -1, 0], kind: 'redstone', layer: 'base' },
  { pos: [1, -1, 0], kind: 'cobblestone', layer: 'base' },
  { pos: [-1, -1, 0], kind: 'stone', layer: 'base' },
  { pos: [0, -1, 1], kind: 'stone', layer: 'base' },
  { pos: [0, -1, -1], kind: 'obsidian', layer: 'base' },

  // Mid layer: Underground crust concealing a diamond & emerald gameplay core
  { pos: [0, 0, 0], kind: 'diamond', layer: 'mid' },
  { pos: [1, 0, 0], kind: 'stone', layer: 'mid' },
  { pos: [-1, 0, 0], kind: 'dirt', layer: 'mid' },
  { pos: [0, 0, 1], kind: 'dirt', layer: 'mid' },
  { pos: [0, 0, -1], kind: 'stone', layer: 'mid' },
  { pos: [1, 0, 1], kind: 'dirt', layer: 'mid' },
  { pos: [-1, 0, 1], kind: 'emerald', layer: 'mid' },
  { pos: [1, 0, -1], kind: 'cobblestone', layer: 'mid' },
  { pos: [-1, 0, -1], kind: 'stone', layer: 'mid' },

  // Top layer: Lush surface, miniature cherry tree, ice spring & crafting table
  { pos: [-1, 1, -1], kind: 'grass', layer: 'top' },
  { pos: [0, 1, -1], kind: 'grass', layer: 'top' },
  { pos: [1, 1, -1], kind: 'grass', layer: 'top' },
  { pos: [-1, 1, 0], kind: 'grass', layer: 'top' },
  { pos: [0, 1, 0], kind: 'grass', layer: 'top' },
  { pos: [1, 1, 0], kind: 'ice', layer: 'top' },
  { pos: [-1, 1, 1], kind: 'grass', layer: 'top' },
  { pos: [0, 1, 1], kind: 'grass', layer: 'top' },
  { pos: [1, 1, 1], kind: 'crafting', layer: 'top' },

  // Miniature cherry blossom tree perched on the island
  { pos: [-1, 2, -1], kind: 'oak_log', layer: 'top' },
  { pos: [-1, 3, -1], kind: 'oak_log', layer: 'top' },
  { pos: [-1, 4, -1], kind: 'cherry', layer: 'top' },
  { pos: [0, 3, -1], kind: 'cherry', layer: 'top' },
  { pos: [-1, 3, 0], kind: 'cherry', layer: 'top' },
  { pos: [-2, 3, -1], kind: 'cherry', layer: 'top' },
  { pos: [-1, 3, -2], kind: 'cherry', layer: 'top' },
  { pos: [0, 4, -1], kind: 'cherry', layer: 'top' },
  { pos: [-1, 4, 0], kind: 'cherry', layer: 'top' },
];

const TEXTURE_PATHS = {
  grassTop: 'block_top.png',
  grassSide: 'block_side.png',
  dirt: 'dirt.png',
  stone: 'stone.png',
  cobblestone: 'cobblestone.png',
  obsidian: 'obsidian.png',
  diamond: 'diamond_block.png',
  redstone: 'redstone_block.png',
  emerald: 'emerald_block.png',
  craftTop: 'crafting_table_top.png',
  craftSide: 'crafting_table_side.png',
  planks: 'oak_planks.png',
  logTop: 'oak_log_top.png',
  logSide: 'oak_log.png',
  cherry: 'cherry_leaves.png',
  ice: 'ice.png',
} as const;

function setupPixel(tex: THREE.Texture) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
}

interface IslandSceneProps {
  isDark: boolean;
  reducedMotion: boolean;
  exploded: boolean;
  stepDrag: (dt: number) => { x: number; y: number };
}

function FloatingIsland({ isDark, reducedMotion, exploded, stepDrag }: IslandSceneProps) {
  const basePath = import.meta.env.BASE_URL;
  const rootRef = useRef<THREE.Group>(null);
  const topRef = useRef<THREE.Group>(null);
  const midRef = useRef<THREE.Group>(null);
  const baseRef = useRef<THREE.Group>(null);
  const explodeLerp = useRef(0);

  const textureUrls = useMemo(
    () => Object.fromEntries(
      Object.entries(TEXTURE_PATHS).map(([k, file]) => [k, `${basePath}assets/textures/minecraft/${file}`]),
    ) as Record<keyof typeof TEXTURE_PATHS, string>,
    [basePath],
  );

  const tex = useTexture(textureUrls);

  useEffect(() => {
    Object.values(tex).forEach(setupPixel);
  }, [tex]);

  const materialMap = useMemo(() => {
    const std = (map: THREE.Texture, opts?: Partial<THREE.MeshStandardMaterialParameters>) =>
      new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.06, ...opts });

    const grassSide = std(tex.grassSide);
    const grassTop = std(tex.grassTop, { color: '#7cb342' });
    const dirt = std(tex.dirt);
    const stone = std(tex.stone);
    const cobble = std(tex.cobblestone);
    const obsidian = std(tex.obsidian, { roughness: 0.52, metalness: 0.18 });
    const diamond = std(tex.diamond, { roughness: 0.35, metalness: 0.25, emissive: '#00d2d3', emissiveIntensity: isDark ? 0.22 : 0.08 });
    const redstone = std(tex.redstone, { roughness: 0.45, emissive: '#ef4444', emissiveIntensity: isDark ? 0.28 : 0.1 });
    const emerald = std(tex.emerald, { roughness: 0.38, metalness: 0.2 });
    const craftTop = std(tex.craftTop);
    const craftSide = std(tex.craftSide);
    const planks = std(tex.planks);
    const logTop = std(tex.logTop);
    const logSide = std(tex.logSide);
    const cherry = std(tex.cherry, { roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide });
    const ice = std(tex.ice, { roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.88 });

    const map: Record<BlockKind, THREE.Material | THREE.Material[]> = {
      grass: [grassSide, grassSide, grassTop, dirt, grassSide, grassSide],
      dirt,
      stone,
      cobblestone: cobble,
      obsidian,
      diamond,
      redstone,
      emerald,
      crafting: [craftSide, craftSide, craftTop, planks, craftSide, craftSide],
      oak_log: [logSide, logSide, logTop, logTop, logSide, logSide],
      cherry,
      ice,
    };
    const unique = [grassSide, grassTop, dirt, stone, cobble, obsidian, diamond, redstone, emerald, craftTop, craftSide, planks, logTop, logSide, cherry, ice];
    return { map, unique };
  }, [tex, isDark]);

  useEffect(() => () => materialMap.unique.forEach(m => m.dispose()), [materialMap]);

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(0.992, 0.992, 0.992), []);
  useEffect(() => () => boxGeometry.dispose(), [boxGeometry]);

  const layers = useMemo(() => ({
    top: ISLAND_VOXELS.filter(v => v.layer === 'top'),
    mid: ISLAND_VOXELS.filter(v => v.layer === 'mid'),
    base: ISLAND_VOXELS.filter(v => v.layer === 'base'),
  }), []);

  useFrame((state, delta) => {
    if (reducedMotion || !rootRef.current) return;
    const dt = Math.min(delta, 0.05);
    const drag = stepDrag(dt);

    const idleSpin = state.clock.elapsedTime * 0.22;
    const targetRotX = THREE.MathUtils.clamp(drag.x + state.pointer.y * 0.14, -0.85, 0.95);
    const targetRotY = drag.y + idleSpin + state.pointer.x * 0.2;

    rootRef.current.rotation.x = THREE.MathUtils.lerp(rootRef.current.rotation.x, targetRotX, Math.min(1, dt * 7));
    rootRef.current.rotation.y = THREE.MathUtils.lerp(rootRef.current.rotation.y, targetRotY, Math.min(1, dt * 7));

    explodeLerp.current = THREE.MathUtils.lerp(explodeLerp.current, exploded ? 1 : 0, Math.min(1, dt * 6));
    const e = explodeLerp.current;

    if (topRef.current) topRef.current.position.y = e * 0.68;
    if (midRef.current) midRef.current.position.y = 0;
    if (baseRef.current) baseRef.current.position.y = -e * 0.68;
  });

  const renderLayer = (voxels: VoxelSpec[]) => voxels.map((v, idx) => (
    <mesh key={`${v.kind}-${idx}`} position={v.pos} geometry={boxGeometry} material={materialMap.map[v.kind]} />
  ));

  return (
    <group ref={rootRef} position={[0, -0.26, 0]} scale={0.56}>
      <Float speed={reducedMotion ? 0 : 1.5} rotationIntensity={0} floatIntensity={reducedMotion ? 0 : 0.25}>
        <group position={[0, -0.9, 0]}>
          <group ref={topRef}>{renderLayer(layers.top)}</group>
          <group ref={midRef}>{renderLayer(layers.mid)}</group>
          <group ref={baseRef}>{renderLayer(layers.base)}</group>
        </group>
      </Float>
    </group>
  );
}

export function WorldCore3D({ isDark, onReady, onUnavailable }: { isDark: boolean } & SceneLifecycleProps) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [exploded, setExploded] = useState(false);
  const { active, reducedMotion, constrained } = useAnimationActivity(container);
  useSceneFailureGuard(container, onUnavailable);

  const dragRotation = useRef({ x: 0.34, y: -0.62, vx: 0, vy: 0, dragging: false });
  const pointerDownPos = useRef<{ x: number; y: number; lastX: number; lastY: number; moved: boolean } | null>(null);

  const stepDrag = useCallback((dt: number) => {
    const drag = dragRotation.current;
    if (!drag.dragging) {
      drag.x += drag.vx * dt;
      drag.y += drag.vy * dt;
      drag.vx *= Math.exp(-3.8 * dt);
      drag.vy *= Math.exp(-3.8 * dt);
    }
    return { x: drag.x, y: drag.y };
  }, []);

  const markReady = useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);

  const toggleExplode = () => {
    setExploded((prev) => !prev);
    playUiTone('command');
    unlockAchievement('world_architect');
  };

  return (
    <div
      ref={container}
      className="absolute inset-0 z-10 w-full h-full cursor-grab active:cursor-grabbing pointer-events-auto select-none touch-pan-y"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        pointerDownPos.current = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
        dragRotation.current.dragging = true;
      }}
      onPointerMove={(e) => {
        const start = pointerDownPos.current;
        if (!start || !dragRotation.current.dragging) return;
        const dx = e.clientX - start.lastX;
        const dy = e.clientY - start.lastY;
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          start.moved = true;
        }
        dragRotation.current.y += dx * 0.011;
        dragRotation.current.x += dy * 0.009;
        dragRotation.current.vy = dx * 0.2;
        dragRotation.current.vx = dy * 0.16;
        start.lastX = e.clientX;
        start.lastY = e.clientY;
      }}
      onPointerUp={() => {
        const start = pointerDownPos.current;
        dragRotation.current.dragging = false;
        pointerDownPos.current = null;
        if (start && !start.moved) {
          toggleExplode();
        } else if (start?.moved) {
          unlockAchievement('world_architect');
        }
      }}
      onPointerLeave={() => {
        dragRotation.current.dragging = false;
        pointerDownPos.current = null;
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 z-10">
        <Canvas
          camera={{ position: [0, 1.4, 9.8], fov: 38 }}
          gl={{ alpha: true, antialias: !constrained }}
          dpr={constrained ? 1 : [1, 1.5]}
          frameloop={active && ready && !reducedMotion ? 'always' : 'demand'}
        >
          <ambientLight intensity={isDark ? 0.8 : 1.05} />
          <directionalLight position={[6, 10, 7]} intensity={isDark ? 1.85 : 1.5} color={isDark ? '#fff5eb' : '#ffffff'} />
          <directionalLight position={[-6, -4, -5]} intensity={isDark ? 1.15 : 0.45} color={isDark ? '#00d2d3' : '#e0f2fe'} />
          <Suspense fallback={null}>
            <FloatingIsland isDark={isDark} reducedMotion={reducedMotion} exploded={exploded} stepDrag={stepDrag} />
            <SceneReady onReady={markReady} />
          </Suspense>
        </Canvas>
      </div>

      {/* Exploded anatomy legend chips */}
      <div
        className={`pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap gap-1.5 transition-all duration-300 ${exploded ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1'}`}
        aria-hidden={!exploded}
      >
        <span className="border border-line bg-surface/92 backdrop-blur-sm px-2.5 py-1 font-mono text-[10px] text-content shadow-sm">
          ■ {t('experience.core_layer_build')}
        </span>
        <span className="border border-diamond/50 bg-surface/92 backdrop-blur-sm px-2.5 py-1 font-mono text-[10px] text-brand dark:text-diamond shadow-sm">
          ■ {t('experience.core_layer_gameplay')}
        </span>
        <span className="border border-red-400/50 bg-surface/92 backdrop-blur-sm px-2.5 py-1 font-mono text-[10px] text-red-500 dark:text-red-400 shadow-sm">
          ■ {t('experience.core_layer_systems')}
        </span>
      </div>

      {/* Bottom interactive controls */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2">
        <span className="hidden sm:inline-block bg-surface/85 backdrop-blur-sm border border-line/80 px-2.5 py-1 font-mono text-[10px] text-content-muted">
          {t('experience.core_drag_hint')}
        </span>
        <button
          type="button"
          onClick={toggleExplode}
          className="hover-target pointer-events-auto ml-auto inline-flex items-center gap-1.5 border border-line bg-surface/92 hover:border-brand hover:text-brand backdrop-blur-sm px-3 py-1.5 font-mono text-[11px] text-content transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
        >
          <Layers size={13} aria-hidden="true" />
          <span>{exploded ? t('experience.core_exploded') : t('experience.core_explode')}</span>
        </button>
      </div>
    </div>
  );
}
