import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, Canvas, useThree } from '@react-three/fiber';
import { Float, Box, Stars, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useAnimationActivity } from '../hooks/useAnimationActivity';
import { SceneReady } from './SceneReady';
import { useSceneFailureGuard, type SceneLifecycleProps } from './sceneLifecycle';
import {
  getExperienceSnapshot,
  playUiTone,
  recordBlockMined,
  recordTntExplosion,
  setCursorHint,
  subscribeSceneCommands,
} from '../lib/fimel-experience';

const BLOCK_TEXTURES = [
  { id: 'grass', top: 'block_top.png', side: 'block_side.png', bottom: 'dirt.png', particleColor: '#7cb342' },
  { id: 'stone', top: 'stone.png', side: 'stone.png', bottom: 'stone.png', particleColor: '#9ca3af' },
  { id: 'oak_planks', top: 'oak_planks.png', side: 'oak_planks.png', bottom: 'oak_planks.png', particleColor: '#c29b61' },
  { id: 'oak_log', top: 'oak_log_top.png', side: 'oak_log.png', bottom: 'oak_log_top.png', particleColor: '#8d6e4c' },
  { id: 'diamond_block', top: 'diamond_block.png', side: 'diamond_block.png', bottom: 'diamond_block.png', particleColor: '#00d2d3' },
  { id: 'crafting_table', top: 'crafting_table_top.png', side: 'crafting_table_side.png', bottom: 'oak_planks.png', particleColor: '#b98856' },
  { id: 'dirt', top: 'dirt.png', side: 'dirt.png', bottom: 'dirt.png', particleColor: '#8c6239' },
  { id: 'sand', top: 'sand.png', side: 'sand.png', bottom: 'sand.png', particleColor: '#e5d9a8' },
  { id: 'gravel', top: 'gravel.png', side: 'gravel.png', bottom: 'gravel.png', particleColor: '#8a8884' },
  { id: 'ice', top: 'ice.png', side: 'ice.png', bottom: 'ice.png', particleColor: '#93c5fd' },
  { id: 'cobblestone', top: 'cobblestone.png', side: 'cobblestone.png', bottom: 'cobblestone.png', particleColor: '#7d8287' },
  { id: 'emerald_block', top: 'emerald_block.png', side: 'emerald_block.png', bottom: 'emerald_block.png', particleColor: '#22c55e' },
  { id: 'gold_block', top: 'gold_block.png', side: 'gold_block.png', bottom: 'gold_block.png', particleColor: '#facc15' },
  { id: 'redstone_block', top: 'redstone_block.png', side: 'redstone_block.png', bottom: 'redstone_block.png', particleColor: '#ef4444' },
  { id: 'iron_block', top: 'iron_block.png', side: 'iron_block.png', bottom: 'iron_block.png', particleColor: '#d1d5db' },
  { id: 'obsidian', top: 'obsidian.png', side: 'obsidian.png', bottom: 'obsidian.png', particleColor: '#6d28d9' },
  { id: 'cherry_leaves', top: 'cherry_leaves.png', side: 'cherry_leaves.png', bottom: 'cherry_leaves.png', particleColor: '#f9a8d4' },
  { id: 'cactus', top: 'cactus_top.png', side: 'cactus_side.png', bottom: 'cactus_bottom.png', particleColor: '#4d7c0f' },
  { id: 'TNT', top: 'TNT_top.png', side: 'TNT_side.png', bottom: 'TNT_bottom.png', particleColor: '#ef4444' },
] as const;

const TNT_INDEX = BLOCK_TEXTURES.length - 1;
const MINEABLE_IDS = new Set(['diamond_block', 'emerald_block', 'crafting_table', 'grass', 'redstone_block', 'gold_block']);

export interface BlastWave {
  id: number;
  origin: [number, number, number];
  strength: number;
}

function configurePixelTexture(texture: THREE.Texture) {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
}

function createCrackTextures(): THREE.CanvasTexture[] {
  const stages: [number, number][][] = [
    [[7, 7], [8, 7], [8, 8], [7, 9], [9, 8]],
    [[6, 6], [7, 7], [8, 7], [8, 8], [9, 8], [10, 9], [7, 9], [6, 10], [9, 6]],
    [[5, 5], [6, 6], [7, 7], [8, 7], [8, 8], [9, 8], [10, 9], [11, 10], [7, 9], [6, 10], [5, 11], [9, 6], [10, 5], [7, 4], [8, 11]],
    [[4, 4], [5, 5], [6, 6], [7, 7], [8, 7], [8, 8], [9, 8], [10, 9], [11, 10], [12, 11], [7, 9], [6, 10], [5, 11], [4, 12], [9, 6], [10, 5], [11, 4], [7, 4], [6, 3], [8, 11], [9, 12], [3, 8], [4, 8], [12, 7]],
    [[3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 7], [8, 8], [9, 8], [10, 9], [11, 10], [12, 11], [13, 12], [7, 9], [6, 10], [5, 11], [4, 12], [3, 13], [9, 6], [10, 5], [11, 4], [12, 3], [7, 4], [6, 3], [5, 2], [8, 11], [9, 12], [10, 13], [2, 8], [3, 8], [4, 8], [12, 7], [13, 7], [14, 7]],
  ];
  return stages.map((pixels) => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 16, 16);
      ctx.fillStyle = 'rgba(10, 10, 10, 0.72)';
      for (const [x, y] of pixels) ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (const [x, y] of pixels) if (x + 1 < 16) ctx.fillRect(x + 1, y, 1, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    configurePixelTexture(texture);
    return texture;
  });
}

const generateExplosionParticles = () => Array.from({ length: 18 }).map(() => ({
  velocity: new THREE.Vector3(
    (Math.random() - 0.5) * 2,
    (Math.random() - 0.5) * 2,
    (Math.random() - 0.5) * 2,
  ).normalize().multiplyScalar(Math.random() * 9 + 4),
  scale: Math.random() * 2.1 + 1.0,
  lifetime: Math.random() * 0.75 + 0.25,
  maxLife: 1.0,
}));

function ExplosionEffect({
  position,
  texture,
  onComplete,
}: {
  position: [number, number, number];
  texture: THREE.Texture;
  onComplete: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const finished = useRef(false);
  const [particles] = useState(generateExplosionParticles);

  useFrame((_, delta) => {
    if (finished.current) return;
    delta = Math.min(delta, 0.05);
    let remaining = false;
    if (groupRef.current) {
      groupRef.current.children.forEach((child, i) => {
        const p = particles[i];
        if (p.lifetime > 0) {
          remaining = true;
          p.lifetime -= delta;
          child.position.addScaledVector(p.velocity, delta);
          const progress = Math.max(0, p.lifetime / p.maxLife);
          child.scale.setScalar(p.scale * (1 + (1 - progress) * 1.15));
          (child as THREE.Sprite).material.opacity = progress;
        } else {
          (child as THREE.Sprite).material.opacity = 0;
        }
      });
      if (!remaining) {
        finished.current = true;
        onComplete();
      }
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {particles.map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={texture} transparent opacity={1} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

const generateDebrisShards = () => Array.from({ length: 10 }).map(() => ({
  velocity: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 4.5 + 1.5, (Math.random() - 0.5) * 6),
  rotSpeed: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
  life: 0.75 + Math.random() * 0.25,
  maxLife: 1.0,
}));

function ShatterDebris({ position, color, onComplete }: { position: [number, number, number]; color: string; onComplete: () => void }) {
  const groupRef = useRef<THREE.Group>(null);
  const finished = useRef(false);
  const [shards] = useState(generateDebrisShards);

  useFrame((_, delta) => {
    if (finished.current || !groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    let alive = false;
    groupRef.current.children.forEach((child, i) => {
      const shard = shards[i];
      if (shard.life > 0) {
        alive = true;
        shard.life -= dt;
        shard.velocity.y -= 11 * dt;
        child.position.addScaledVector(shard.velocity, dt);
        child.rotation.x += shard.rotSpeed.x * dt;
        child.rotation.y += shard.rotSpeed.y * dt;
        const scale = Math.max(0.001, (shard.life / shard.maxLife) * 0.28);
        child.scale.setScalar(scale);
      } else {
        child.visible = false;
      }
    });
    if (!alive) {
      finished.current = true;
      onComplete();
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {shards.map((_, i) => (
        <mesh key={i}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={color} roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

const generateSmokeParticles = () => Array.from({ length: 8 }).map(() => ({
  startPos: new THREE.Vector3((Math.random() - 0.5), 0.5, (Math.random() - 0.5)),
  velocity: new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 1.5 + 1.0, (Math.random() - 0.5) * 0.5),
  lifetime: Math.random() * -1.0,
  maxLife: 1.2,
}));

function SmokeEffect({ position, texture }: { position: [number, number, number]; texture: THREE.Texture }) {
  const groupRef = useRef<THREE.Group>(null);
  const [particles] = useState(generateSmokeParticles);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.children.forEach((child, i) => {
        const p = particles[i];
        p.lifetime += delta;
        if (p.lifetime > p.maxLife) {
          p.lifetime = 0;
          p.startPos.set((Math.random() - 0.5), 0.5, (Math.random() - 0.5));
          child.position.copy(p.startPos);
        }

        if (p.lifetime > 0) {
          child.position.addScaledVector(p.velocity, delta);
          const progress = p.lifetime / p.maxLife;
          const fade = progress < 0.2 ? progress / 0.2 : 1.0 - (progress - 0.2) / 0.8;
          child.scale.setScalar(0.5 + progress * 1.5);
          (child as THREE.Sprite).material.opacity = fade * 0.7;
        } else {
          (child as THREE.Sprite).material.opacity = 0;
        }
      });
    }
  });

  return (
    <group ref={groupRef} position={position}>
      {particles.map((p, i) => (
        <sprite key={i} position={p.startPos}>
          <spriteMaterial map={texture} transparent opacity={0} color="#333333" depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export interface CubeData {
  id: string;
  speed: number;
  rotationIntensity: number;
  floatIntensity: number;
  position: [number, number, number];
  size: [number, number, number];
  colorType: number;
  textureIndex: number;
  summoned?: boolean;
}

function TntBlock({
  cube,
  isDark,
  reducedMotion,
  chainSignal,
  smokeTexture,
  explosionTexture,
  onExplode,
}: {
  cube: CubeData;
  isDark: boolean;
  reducedMotion: boolean;
  chainSignal: number;
  smokeTexture: THREE.Texture;
  explosionTexture: THREE.Texture;
  onExplode: (origin: [number, number, number], strength: number) => void;
}) {
  const basePath = import.meta.env.BASE_URL;
  const canvas = useThree(state => state.gl.domElement);
  const config = BLOCK_TEXTURES[TNT_INDEX];

  const [primed, setPrimed] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [explosionFinished, setExplosionFinished] = useState(false);
  const fuseTime = useRef(0);
  const spawnProgress = useRef(cube.summoned ? 0.01 : 1);
  const meshRef = useRef<THREE.Mesh>(null);
  const fuseDuration = cube.summoned ? 2.6 : 3.2;

  useEffect(() => () => {
    canvas.style.removeProperty('cursor');
    setCursorHint(null);
  }, [canvas]);

  useEffect(() => {
    if (!chainSignal || primed || exploded) return;
    const timer = window.setTimeout(() => {
      if (reducedMotion) {
        setExploded(true);
        onExplode(cube.position, 1);
        return;
      }
      setPrimed(true);
      if (getExperienceSnapshot().soundEnabled) {
        const audio = new Audio(`${basePath}assets/audio/minecraft/Fuse.ogg`);
        audio.volume = 0.38;
        audio.play().catch(() => {});
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [basePath, chainSignal, cube.position, exploded, onExplode, primed, reducedMotion]);

  const textures = useTexture({
    mapTop: `${basePath}assets/textures/minecraft/${config.top}`,
    mapSide: `${basePath}assets/textures/minecraft/${config.side}`,
    mapBottom: `${basePath}assets/textures/minecraft/${config.bottom}`,
  });

  useEffect(() => {
    Object.values(textures).forEach(configurePixelTexture);
  }, [textures]);

  const materials = useMemo(() => {
    const initColor = new THREE.Color(isDark ? '#e2e2e2' : '#ffffff');
    const commonProps = { roughness: isDark ? 0.55 : 0.78, metalness: 0.08, color: initColor };
    return [
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...commonProps }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...commonProps }),
      new THREE.MeshStandardMaterial({ map: textures.mapTop, ...commonProps }),
      new THREE.MeshStandardMaterial({ map: textures.mapBottom, ...commonProps }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...commonProps }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...commonProps }),
    ];
  }, [textures.mapSide, textures.mapTop, textures.mapBottom, isDark]);

  useEffect(() => () => materials.forEach(material => material.dispose()), [materials]);

  useFrame((_, delta) => {
    if (exploded || !meshRef.current) return;
    const dt = Math.min(delta, 0.05);

    if (spawnProgress.current < 1) {
      spawnProgress.current = Math.min(1, spawnProgress.current + dt * 3.2);
      const ease = 1 - Math.pow(1 - spawnProgress.current, 3);
      meshRef.current.scale.setScalar(ease);
    }

    if (primed) {
      fuseTime.current += dt;
      if (fuseTime.current >= fuseDuration) {
        setExploded(true);
        setPrimed(false);
        setCursorHint(null);
        onExplode(cube.position, cube.summoned ? 1.45 : 1.05);
        recordTntExplosion();
        if (getExperienceSnapshot().soundEnabled) {
          const audio = new Audio(`${basePath}assets/audio/minecraft/Explosion2.ogg`);
          audio.volume = 0.45;
          audio.play().catch(() => {});
        }
      } else {
        const progress = fuseTime.current / fuseDuration;
        const flashRate = Math.max(2.5, 11 * progress);
        const isWhite = Math.sin(fuseTime.current * flashRate * Math.PI) > 0;
        const swell = 1 + 0.2 * progress;
        meshRef.current.scale.set(swell, swell, swell);

        const mats = meshRef.current.material;
        if (Array.isArray(mats)) {
          mats.forEach((mat) => {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.emissive.set(isWhite ? '#ffffff' : '#ff4422');
              mat.emissiveIntensity = isWhite ? 0.72 : progress * 0.25;
            }
          });
        }
      }
    }
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    if (!primed && !exploded) {
      e.stopPropagation();
      canvas.style.removeProperty('cursor');
      setCursorHint(null);
      if (reducedMotion) {
        setExploded(true);
        onExplode(cube.position, 1);
        recordTntExplosion();
        return;
      }
      setPrimed(true);
      if (getExperienceSnapshot().soundEnabled) {
        const audio = new Audio(`${basePath}assets/audio/minecraft/Fuse.ogg`);
        audio.volume = 0.45;
        audio.play().catch(() => {});
      }
    }
  };

  if (exploded) {
    if (reducedMotion || explosionFinished) return null;
    return (
      <Float speed={0} rotationIntensity={0} floatIntensity={0} position={cube.position}>
        <ExplosionEffect position={[0, 0, 0]} texture={explosionTexture} onComplete={() => setExplosionFinished(true)} />
      </Float>
    );
  }

  return (
    <Float
      speed={primed || reducedMotion ? 0 : cube.speed}
      rotationIntensity={primed || reducedMotion ? 0 : cube.rotationIntensity}
      floatIntensity={primed || reducedMotion ? 0 : cube.floatIntensity}
      position={cube.position}
    >
      {primed && !exploded && <SmokeEffect position={[0, 0, 0]} texture={smokeTexture} />}
      <Box
        ref={meshRef}
        args={cube.size}
        material={materials}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (!primed && !exploded) {
            canvas.style.setProperty('cursor', 'crosshair');
            setCursorHint({ mode: 'crosshair', label: 'TNT', accent: '#ff5555' });
          }
        }}
        onPointerOut={() => {
          canvas.style.removeProperty('cursor');
          setCursorHint(null);
        }}
      />
    </Float>
  );
}

function MineableBlock({
  cube,
  isDark,
  reducedMotion,
  crackTextures,
}: {
  cube: CubeData;
  isDark: boolean;
  reducedMotion: boolean;
  crackTextures: THREE.CanvasTexture[];
}) {
  const basePath = import.meta.env.BASE_URL;
  const canvas = useThree(state => state.gl.domElement);
  const config = BLOCK_TEXTURES[cube.textureIndex];

  const [broken, setBroken] = useState(false);
  const [showDebris, setShowDebris] = useState(false);
  const [crackStage, setCrackStage] = useState(-1);
  const holdingRef = useRef(false);
  const progressRef = useRef(0);
  const meshRef = useRef<THREE.Mesh>(null);
  const respawnScale = useRef(1);

  const textures = useTexture({
    mapTop: `${basePath}assets/textures/minecraft/${config.top}`,
    mapSide: `${basePath}assets/textures/minecraft/${config.side}`,
    mapBottom: `${basePath}assets/textures/minecraft/${config.bottom}`,
  });

  useEffect(() => {
    Object.values(textures).forEach(configurePixelTexture);
  }, [textures]);

  useEffect(() => () => {
    canvas.style.removeProperty('cursor');
    setCursorHint(null);
  }, [canvas]);

  useEffect(() => {
    if (!broken) return;
    const timer = window.setTimeout(() => {
      respawnScale.current = 0.05;
      progressRef.current = 0;
      setCrackStage(-1);
      setBroken(false);
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [broken]);

  const materials = useMemo(() => {
    const base = new THREE.Color(isDark ? '#d6dfe6' : '#ffffff');
    const topColor = config.id === 'grass' ? new THREE.Color('#7cb342').multiply(base) : base;
    const isCutout = config.id === 'cherry_leaves' || config.id === 'cactus';
    const isTranslucent = config.id === 'ice';
    const common: THREE.MeshStandardMaterialParameters = {
      roughness: isTranslucent ? 0.2 : isDark ? 0.58 : 0.78,
      metalness: 0.1,
      color: base,
      ...(isCutout ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}),
      ...(isTranslucent ? { transparent: true, opacity: 0.85 } : {}),
    };
    return [
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...common }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...common }),
      new THREE.MeshStandardMaterial({ map: textures.mapTop, ...common, color: topColor }),
      new THREE.MeshStandardMaterial({ map: textures.mapBottom, ...common }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...common }),
      new THREE.MeshStandardMaterial({ map: textures.mapSide, ...common }),
    ];
  }, [textures.mapSide, textures.mapTop, textures.mapBottom, config.id, isDark]);

  useEffect(() => () => materials.forEach(m => m.dispose()), [materials]);

  useFrame((_, delta) => {
    if (broken || !meshRef.current) return;
    const dt = Math.min(delta, 0.05);

    if (respawnScale.current < 1) {
      respawnScale.current = Math.min(1, respawnScale.current + dt * 2.8);
      const eased = 1 - Math.pow(1 - respawnScale.current, 3);
      meshRef.current.scale.setScalar(eased);
    }

    if (holdingRef.current) {
      progressRef.current += dt * 1.9;
      const nextStage = Math.min(crackTextures.length - 1, Math.floor(progressRef.current * crackTextures.length));
      setCrackStage(prev => (prev === nextStage ? prev : nextStage));
      const jitter = 0.04;
      meshRef.current.position.set(
        (Math.random() - 0.5) * jitter,
        (Math.random() - 0.5) * jitter,
        (Math.random() - 0.5) * jitter,
      );
      if (progressRef.current >= 1) {
        holdingRef.current = false;
        setBroken(true);
        setShowDebris(true);
        setCursorHint(null);
        playUiTone('break');
        recordBlockMined();
      }
    } else if (progressRef.current > 0) {
      progressRef.current = Math.max(0, progressRef.current - dt * 1.8);
      const nextStage = progressRef.current <= 0.05 ? -1 : Math.floor(progressRef.current * crackTextures.length);
      setCrackStage(prev => (prev === nextStage ? prev : nextStage));
      meshRef.current.position.lerp(new THREE.Vector3(0, 0, 0), dt * 10);
    }
  });

  if (broken) {
    if (!showDebris || reducedMotion) return null;
    return <ShatterDebris position={cube.position} color={config.particleColor} onComplete={() => setShowDebris(false)} />;
  }

  return (
    <Float
      speed={reducedMotion ? 0 : cube.speed}
      rotationIntensity={reducedMotion ? 0 : cube.rotationIntensity}
      floatIntensity={reducedMotion ? 0 : cube.floatIntensity}
      position={cube.position}
    >
      <group>
        <Box
          ref={meshRef}
          args={cube.size}
          material={materials}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (reducedMotion) {
              setBroken(true);
              recordBlockMined();
              return;
            }
            holdingRef.current = true;
            progressRef.current = Math.max(progressRef.current, 0.28);
            playUiTone('click');
          }}
          onPointerUp={() => { holdingRef.current = false; }}
          onPointerOver={(e) => {
            e.stopPropagation();
            canvas.style.setProperty('cursor', 'crosshair');
            setCursorHint({ mode: 'crosshair', label: 'MINE', accent: config.particleColor });
          }}
          onPointerOut={() => {
            holdingRef.current = false;
            canvas.style.removeProperty('cursor');
            setCursorHint(null);
          }}
        >
          {crackStage >= 0 && crackTextures[crackStage] && (
            <mesh scale={1.015}>
              <boxGeometry args={cube.size} />
              <meshBasicMaterial map={crackTextures[crackStage]} transparent depthWrite={false} />
            </mesh>
          )}
        </Box>
      </group>
    </Float>
  );
}

const DARK_TINTS = ['#d0d0d0', '#d8cbe0', '#cbd8d8'];
const ignoreDecorativeRaycast = () => {};

function InstancedBlocks({
  cubes,
  textureIndex,
  isDark,
  reducedMotion,
  blastsRef,
}: {
  cubes: CubeData[];
  textureIndex: number;
  isDark: boolean;
  reducedMotion: boolean;
  blastsRef: React.MutableRefObject<BlastWave[]>;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const basePath = import.meta.env.BASE_URL;
  const config = BLOCK_TEXTURES[textureIndex];
  const textures = useTexture([
    `${basePath}assets/textures/minecraft/${config.side}`,
    `${basePath}assets/textures/minecraft/${config.top}`,
    `${basePath}assets/textures/minecraft/${config.bottom}`,
  ]);
  const [side, top, bottom] = textures;
  const invalidate = useThree(state => state.invalidate);
  const elapsed = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const phases = useMemo(() => cubes.map((_, index) => index * 2.399963), [cubes]);
  const colors = useMemo(() => cubes.map(cube => new THREE.Color(DARK_TINTS[cube.colorType])), [cubes]);
  const targetColors = useMemo(() => DARK_TINTS.map(color => new THREE.Color(isDark ? color : '#ffffff')), [isDark]);

  const physicsRef = useRef({
    size: 0,
    offset: new Float32Array(0),
    vel: new Float32Array(0),
    spin: new Float32Array(0),
    lastBlastId: 0,
  });

  useEffect(() => {
    physicsRef.current = {
      size: cubes.length,
      offset: new Float32Array(cubes.length * 3),
      vel: new Float32Array(cubes.length * 3),
      spin: new Float32Array(cubes.length),
      lastBlastId: 0,
    };
  }, [cubes.length]);

  const materials = useMemo(() => {
    const isCutout = config.id === 'cherry_leaves' || config.id === 'cactus';
    const isTranslucent = config.id === 'ice';
    const props: THREE.MeshStandardMaterialParameters = {
      roughness: isTranslucent ? 0.2 : 0.8,
      metalness: 0.1,
      ...(isCutout ? { alphaTest: 0.5, side: THREE.DoubleSide } : {}),
      ...(isTranslucent ? { transparent: true, opacity: 0.85 } : {}),
    };
    const sideMaterial = new THREE.MeshStandardMaterial({ ...props, map: side, color: '#ffffff' });
    const topMaterial = new THREE.MeshStandardMaterial({
      ...props, map: top, color: config.id === 'grass' ? '#7cb342' : '#ffffff',
    });
    const bottomMaterial = new THREE.MeshStandardMaterial({ ...props, map: bottom, color: '#ffffff' });
    return [sideMaterial, sideMaterial, topMaterial, bottomMaterial, sideMaterial, sideMaterial];
  }, [side, top, bottom, config.id]);

  useEffect(() => {
    textures.forEach(configurePixelTexture);
  }, [textures]);

  useEffect(() => () => new Set(materials).forEach(material => material.dispose()), [materials]);

  useEffect(() => {
    const current = mesh.current;
    if (!current) return;
    current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cubes.forEach((cube, index) => {
      dummy.position.set(...cube.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(...cube.size);
      dummy.updateMatrix();
      current.setMatrixAt(index, dummy.matrix);
      colors[index].copy(targetColors[cube.colorType]);
      current.setColorAt(index, colors[index]);
    });
    current.instanceMatrix.needsUpdate = true;
    if (current.instanceColor) current.instanceColor.needsUpdate = true;
    current.computeBoundingSphere();
    if (current.boundingSphere) current.boundingSphere.radius += 12;
    if (config.id !== 'ice') {
      materials.forEach(material => { material.roughness = isDark ? 0.6 : 0.8; });
    }
    invalidate();
  }, [cubes, colors, config.id, dummy, targetColors, materials, isDark, invalidate]);

  useFrame((_, delta) => {
    if (!mesh.current || reducedMotion) return;
    const physics = physicsRef.current;
    if (physics.size !== cubes.length) return;
    const dt = Math.min(delta, 0.05);
    elapsed.current += dt;
    const current = mesh.current;

    const pendingBlasts = blastsRef.current;
    if (pendingBlasts.length > 0 && pendingBlasts[pendingBlasts.length - 1].id > physics.lastBlastId) {
      for (const blast of pendingBlasts) {
        if (blast.id <= physics.lastBlastId) continue;
        const [bx, by, bz] = blast.origin;
        for (let index = 0; index < cubes.length; index++) {
          const i3 = index * 3;
          const dx = cubes[index].position[0] + physics.offset[i3] - bx;
          const dy = cubes[index].position[1] + physics.offset[i3 + 1] - by;
          const dz = cubes[index].position[2] + physics.offset[i3 + 2] - bz;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.5;
          if (dist < 28) {
            const impulse = (1 - dist / 28) * 26 * blast.strength;
            physics.vel[i3] += (dx / dist) * impulse;
            physics.vel[i3 + 1] += (dy / dist) * impulse;
            physics.vel[i3 + 2] += (dz / dist) * impulse;
            physics.spin[index] += impulse * 0.35;
          }
        }
        physics.lastBlastId = blast.id;
      }
    }

    const damping = Math.exp(-2.8 * dt);
    const springReturn = 1.6 * dt;

    cubes.forEach((cube, index) => {
      const i3 = index * 3;
      const p = physicsRef.current;
      p.vel[i3] = (p.vel[i3] - p.offset[i3] * springReturn) * damping;
      p.vel[i3 + 1] = (p.vel[i3 + 1] - p.offset[i3 + 1] * springReturn) * damping;
      p.vel[i3 + 2] = (p.vel[i3 + 2] - p.offset[i3 + 2] * springReturn) * damping;
      p.offset[i3] += p.vel[i3] * dt;
      p.offset[i3 + 1] += p.vel[i3 + 1] * dt;
      p.offset[i3 + 2] += p.vel[i3 + 2] * dt;
      p.spin[index] *= damping;

      const time = phases[index] + elapsed.current * cube.speed;
      dummy.position.set(
        cube.position[0] + p.offset[i3],
        cube.position[1] + p.offset[i3 + 1] + (Math.sin(time / 4) * cube.floatIntensity) / 10,
        cube.position[2] + p.offset[i3 + 2],
      );
      const extraSpin = p.spin[index];
      dummy.rotation.set(
        (Math.cos(time / 4) * cube.rotationIntensity) / 8 + extraSpin * 0.5,
        (Math.sin(time / 4) * cube.rotationIntensity) / 8 + extraSpin * 0.7,
        (Math.sin(time / 4) * cube.rotationIntensity) / 20,
      );
      dummy.scale.set(...cube.size);
      dummy.updateMatrix();
      current.setMatrixAt(index, dummy.matrix);
    });
    current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, cubes.length]} material={materials} raycast={ignoreDecorativeRaycast}>
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
  );
}

/** Preloads smoke & explosion sprite sheets once inside the initial Suspense boundary so clicking TNT never suspends the scene. */
function TntGroup({
  tnts,
  isDark,
  reducedMotion,
  chainSignals,
  onExplode,
}: {
  tnts: CubeData[];
  isDark: boolean;
  reducedMotion: boolean;
  chainSignals: Record<string, number>;
  onExplode: (origin: [number, number, number], strength: number) => void;
}) {
  const basePath = import.meta.env.BASE_URL;
  const [smokeTexture, explosionTexture] = useTexture([
    `${basePath}assets/textures/minecraft/smoke.png`,
    `${basePath}assets/textures/minecraft/explosion.png`,
  ]);

  useEffect(() => {
    configurePixelTexture(smokeTexture);
    configurePixelTexture(explosionTexture);
  }, [smokeTexture, explosionTexture]);

  return (
    <>
      {tnts.map((cube) => (
        <TntBlock
          key={cube.id}
          cube={cube}
          isDark={isDark}
          reducedMotion={reducedMotion}
          chainSignal={chainSignals[cube.id] || 0}
          smokeTexture={smokeTexture}
          explosionTexture={explosionTexture}
          onExplode={onExplode}
        />
      ))}
    </>
  );
}

function SceneLights({ isDark, reducedMotion }: { isDark: boolean; reducedMotion: boolean }) {
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const dirLight1Ref = useRef<THREE.DirectionalLight>(null);
  const dirLight2Ref = useRef<THREE.DirectionalLight>(null);
  const firstColor = useMemo(() => new THREE.Color(isDark ? '#9b59b6' : '#ffffff'), [isDark]);
  const secondColor = useMemo(() => new THREE.Color(isDark ? '#00d2d3' : '#ffffff'), [isDark]);

  useFrame((_, delta) => {
    const lerpFactor = reducedMotion ? 1 : Math.min(delta * 3, 1);
    if (ambientRef.current) {
      ambientRef.current.intensity = THREE.MathUtils.lerp(ambientRef.current.intensity, isDark ? 0.45 : 0.65, lerpFactor);
    }
    if (dirLight1Ref.current) {
      dirLight1Ref.current.intensity = THREE.MathUtils.lerp(dirLight1Ref.current.intensity, isDark ? 4.8 : 1.25, lerpFactor);
      dirLight1Ref.current.color.lerp(firstColor, lerpFactor);
    }
    if (dirLight2Ref.current) {
      dirLight2Ref.current.intensity = THREE.MathUtils.lerp(dirLight2Ref.current.intensity, isDark ? 4.8 : 0.65, lerpFactor);
      dirLight2Ref.current.color.lerp(secondColor, lerpFactor);
    }
  });

  const [initIsDark] = useState(isDark);

  return (
    <>
      <ambientLight ref={ambientRef} intensity={initIsDark ? 0.45 : 0.65} />
      <directionalLight ref={dirLight1Ref} position={[10, 10, 10]} intensity={initIsDark ? 4.8 : 1.25} color={initIsDark ? '#9b59b6' : '#ffffff'} />
      <directionalLight ref={dirLight2Ref} position={[-10, -10, -10]} intensity={initIsDark ? 4.8 : 0.65} color={initIsDark ? '#00d2d3' : '#ffffff'} />
    </>
  );
}

const generateCubes = (): CubeData[] => {
  const generated: CubeData[] = [];
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const constrained = Boolean(device.connection?.saveData) || device.hardwareConcurrency <= 4 ||
    Boolean(device.deviceMemory && device.deviceMemory <= 4);
  const count = isMobile ? (constrained ? 56 : 110) : (constrained ? 160 : 340);

  if (!isMobile) {
    generated.push({
      id: 'hero-tnt-signature',
      speed: 0.9,
      rotationIntensity: 0.8,
      floatIntensity: 1.6,
      position: [1.5, 4.4, -2.5],
      size: [1.55, 1.55, 1.55],
      colorType: 0,
      textureIndex: TNT_INDEX,
    });
  }

  for (let i = 0; i < count; i++) {
    const textureIndex = i % BLOCK_TEXTURES.length;
    const rand = Math.random();
    let sizeScale: number;
    let isSmall = false;
    if (rand < 0.5) {
      sizeScale = Math.random() * 0.3 + 0.2;
      isSmall = true;
    } else if (rand < 0.85) {
      sizeScale = Math.random() * 0.75 + 0.48;
    } else {
      sizeScale = Math.random() * 1.65 + 1.15;
    }

    let finalPos: [number, number, number] = [0, 0, -10];
    for (let attempt = 0; attempt < 40; attempt++) {
      const testPos: [number, number, number] = [
        (Math.random() - 0.5) * (isMobile ? 35 : 88),
        (Math.random() - 0.5) * 48,
        (Math.random() - 0.5) * 38 - 11,
      ];

      let isValid = true;
      if (!isSmall) {
        for (const existingCube of generated) {
          const dx = existingCube.position[0] - testPos[0];
          const dy = existingCube.position[1] - testPos[1];
          const dz = existingCube.position[2] - testPos[2];
          const distSq = dx * dx + dy * dy + dz * dz;
          const minAllowedDistSq = existingCube.textureIndex === textureIndex ? 20 : 7;
          if (distSq < minAllowedDistSq && existingCube.size[0] > 0.5) {
            isValid = false;
            break;
          }
        }
      }

      if (isValid || attempt === 39) {
        finalPos = testPos;
        break;
      }
    }

    generated.push({
      id: `cube-${i}`,
      speed: Math.random() * 1.8 + 0.25,
      rotationIntensity: Math.random() * 1.8,
      floatIntensity: Math.random() * 2.2,
      position: finalPos,
      size: [sizeScale, sizeScale, sizeScale],
      colorType: i % 3,
      textureIndex,
    });
  }
  return generated;
};

/** Camera rig with damped 3D blast impulse shake (replaces DOM shake so edges never flash). */
function CameraRig({
  reducedMotion,
  consumeShake,
}: {
  reducedMotion: boolean;
  consumeShake: (dt: number) => { x: number; y: number };
}) {
  const isInitial = useRef(true);
  const basePos = useRef(new THREE.Vector3(18, 14, 34));

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    if (isInitial.current) {
      state.camera.position.copy(basePos.current);
      isInitial.current = false;
    }

    const targetX = state.pointer.x * 3.6;
    const targetY = state.pointer.y * 3.2;

    basePos.current.x = THREE.MathUtils.lerp(basePos.current.x, targetX, dt * 1.35);
    basePos.current.y = THREE.MathUtils.lerp(basePos.current.y, targetY, dt * 1.35);
    basePos.current.z = THREE.MathUtils.lerp(basePos.current.z, 15, dt * 1.35);

    const shake = consumeShake(dt);
    state.camera.position.set(
      basePos.current.x + shake.x,
      basePos.current.y + shake.y,
      basePos.current.z,
    );
    state.camera.lookAt(shake.x * 0.25, shake.y * 0.25, 0);
  });
  return null;
}

export function ParticleCubes({ isDark, onReady, onUnavailable }: { isDark: boolean } & SceneLifecycleProps) {
  const [cubes] = useState(generateCubes);
  const [summonedTnts, setSummonedTnts] = useState<CubeData[]>([]);
  const [chainSignals, setChainSignals] = useState<Record<string, number>>({});
  const [assetsReady, setAssetsReady] = useState(false);
  const blastsRef = useRef<BlastWave[]>([]);
  const blastCounter = useRef(0);
  const shakeRef = useRef({ power: 0, phase: 0 });
  const container = useRef<HTMLDivElement>(null);
  const { active, reducedMotion, constrained } = useAnimationActivity(container);
  useSceneFailureGuard(container, onUnavailable);

  const crackTextures = useMemo(() => (typeof document === 'undefined' ? [] : createCrackTextures()), []);
  useEffect(() => () => crackTextures.forEach(t => t.dispose()), [crackTextures]);

  const markReady = useCallback(() => {
    setAssetsReady(true);
    onReady?.();
  }, [onReady]);

  const consumeShake = useCallback((dt: number) => {
    const s = shakeRef.current;
    if (s.power <= 0.004) {
      s.power = 0;
      return { x: 0, y: 0 };
    }
    s.phase += dt * 42;
    s.power *= Math.exp(-7.5 * dt);
    return {
      x: Math.sin(s.phase * 1.3) * s.power,
      y: Math.cos(s.phase * 1.7) * s.power * 0.8,
    };
  }, []);

  useEffect(() => subscribeSceneCommands((cmd) => {
    if (cmd !== 'summon-tnt') return;
    const id = `summoned-tnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const x = (Math.random() - 0.5) * 9;
    const y = (Math.random() - 0.5) * 4.5 + 0.5;
    const nextTnt: CubeData = {
      id,
      speed: 1.1,
      rotationIntensity: 1.2,
      floatIntensity: 1.8,
      position: [x, y, 2.5],
      size: [1.75, 1.75, 1.75],
      colorType: 0,
      textureIndex: TNT_INDEX,
      summoned: true,
    };
    setSummonedTnts(prev => [...prev.slice(-7), nextTnt]);
  }), []);

  const { tntCubes, mineableCubes, instancedGroups } = useMemo(() => {
    const tnt: CubeData[] = [];
    const mineable: CubeData[] = [];
    const mineableIds = new Set<string>();

    const candidates = cubes
      .filter((cube) => cube.textureIndex !== TNT_INDEX && MINEABLE_IDS.has(BLOCK_TEXTURES[cube.textureIndex].id) && cube.size[0] >= 0.9 && cube.position[2] > -12)
      .sort((a, b) => b.position[2] - a.position[2])
      .slice(0, 6);
    for (const c of candidates) {
      mineable.push(c);
      mineableIds.add(c.id);
    }

    for (const c of cubes) {
      if (c.textureIndex === TNT_INDEX) tnt.push(c);
    }

    const groups = BLOCK_TEXTURES.map((config, textureIndex) => ({
      config,
      textureIndex,
      cubes: cubes.filter(cube => cube.textureIndex === textureIndex && cube.textureIndex !== TNT_INDEX && !mineableIds.has(cube.id)),
    })).filter(group => group.cubes.length > 0);

    return { tntCubes: tnt, mineableCubes: mineable, instancedGroups: groups };
  }, [cubes]);

  const allTnts = useMemo(() => [...tntCubes, ...summonedTnts], [tntCubes, summonedTnts]);

  const handleExplosion = useCallback((origin: [number, number, number], strength: number) => {
    const id = ++blastCounter.current;
    blastsRef.current = [...blastsRef.current.slice(-6), { id, origin, strength }];
    shakeRef.current.power = Math.min(0.65, shakeRef.current.power + 0.36 * strength);

    const nearby: Record<string, number> = {};
    for (const other of allTnts) {
      const dx = other.position[0] - origin[0];
      const dy = other.position[1] - origin[1];
      const dz = other.position[2] - origin[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 0.2 && dist < 19) nearby[other.id] = id;
    }
    if (Object.keys(nearby).length > 0) {
      setChainSignals(prev => ({ ...prev, ...nearby }));
    }
  }, [allTnts]);

  return (
    <div ref={container} className="w-full h-full pointer-events-auto" aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 15], fov: 45 }}
        gl={{ alpha: false, antialias: !constrained, powerPreference: constrained ? 'low-power' : 'high-performance' }}
        frameloop={active && assetsReady && !reducedMotion ? 'always' : 'demand'}
        dpr={constrained ? 1 : [1, 1.5]}
        performance={{ min: 0.5 }}
      >
        <color attach="background" args={[isDark ? '#0d1117' : '#f4f4f5']} />
        <CameraRig reducedMotion={reducedMotion} consumeShake={consumeShake} />
        <SceneLights isDark={isDark} reducedMotion={reducedMotion} />
        {isDark && <Stars radius={50} depth={50} count={constrained ? 400 : 1200} factor={3} saturation={0} fade speed={reducedMotion ? 0 : 1} />}
        <React.Suspense fallback={null}>
          <TntGroup
            tnts={allTnts}
            isDark={isDark}
            reducedMotion={reducedMotion}
            chainSignals={chainSignals}
            onExplode={handleExplosion}
          />
          {mineableCubes.map((cube) => (
            <MineableBlock
              key={cube.id}
              cube={cube}
              isDark={isDark}
              reducedMotion={reducedMotion}
              crackTextures={crackTextures}
            />
          ))}
          {instancedGroups.map(({ config, textureIndex, cubes: groupCubes }) => (
            <InstancedBlocks
              key={config.id}
              cubes={groupCubes}
              textureIndex={textureIndex}
              isDark={isDark}
              reducedMotion={reducedMotion}
              blastsRef={blastsRef}
            />
          ))}
          <SceneReady onReady={markReady} />
        </React.Suspense>
      </Canvas>
    </div>
  );
}
