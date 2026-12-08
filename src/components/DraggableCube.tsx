import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { useAnimationActivity, useFinePointer } from '../hooks/useAnimationActivity';
import { BLOCK_SPECIMENS, type BlockSpecimen } from '../lib/block-specimens';

interface DraggableCubeProps {
  basePath: string;
  specimen?: BlockSpecimen;
  onCycle?: () => void;
}

export const DraggableCube: React.FC<DraggableCubeProps> = ({
  basePath,
  specimen = BLOCK_SPECIMENS[0],
  onCycle,
}) => {
  const container = useRef<HTMLDivElement>(null);
  const { active, reducedMotion } = useAnimationActivity(container);
  const finePointer = useFinePointer();
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const pointerRef = useRef<{
    id: number;
    lastX: number;
    lastY: number;
    distance: number;
  } | null>(null);

  // Single unified 3D orientation + true Z-axis pop (never 2D scale which distorts cube Z depth).
  const rotateX = useMotionValue(-22);
  const rotateY = useMotionValue(36);
  const translateZ = useMotionValue(0);

  const springX = useSpring(rotateX, { stiffness: 150, damping: 24 });
  const springY = useSpring(rotateY, { stiffness: 150, damping: 24 });
  const springZ = useSpring(translateZ, { stiffness: 220, damping: 24 });

  useEffect(() => {
    translateZ.set(!reducedMotion && (isHovered || isDragging) ? 24 : 0);
  }, [isDragging, isHovered, reducedMotion, translateZ]);

  // Gentle auto-spin inside the same coordinate space (avoids nested CSS 3D flattening).
  useEffect(() => {
    if (!active || reducedMotion || isHovered || isDragging) return;
    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      rotateY.set(rotateY.get() + dt * 22);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [active, isDragging, isHovered, reducedMotion, rotateY]);

  const tex = (file: string) => `url('${basePath}assets/textures/minecraft/${file}')`;

  return (
    <div
      ref={container}
      className="relative z-10 flex items-center justify-center w-[210px] h-[210px] select-none cursor-grab active:cursor-grabbing touch-pan-y"
      style={{ perspective: '900px', perspectiveOrigin: '50% 50%' }}
      data-cursor={isDragging ? 'DRAGGING' : 'DRAG'}
      onPointerEnter={(e) => {
        if (finePointer && e.pointerType === 'mouse') setIsHovered(true);
      }}
      onPointerLeave={() => {
        setIsHovered(false);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, distance: 0 };
        setIsDragging(true);
      }}
      onPointerMove={(e) => {
        const ptr = pointerRef.current;
        if (!ptr || ptr.id !== e.pointerId) return;
        const dx = e.clientX - ptr.lastX;
        const dy = e.clientY - ptr.lastY;
        ptr.distance += Math.hypot(dx, dy);
        ptr.lastX = e.clientX;
        ptr.lastY = e.clientY;
        rotateY.set(rotateY.get() + dx * 0.65);
        rotateX.set(Math.max(-85, Math.min(85, rotateX.get() - dy * 0.65)));
      }}
      onPointerUp={(e) => {
        const ptr = pointerRef.current;
        if (!ptr || ptr.id !== e.pointerId) return;
        pointerRef.current = null;
        setIsDragging(false);
        if (ptr.distance < 8 && onCycle) {
          if (!reducedMotion) rotateY.set(rotateY.get() + 180);
          onCycle();
        }
      }}
      onPointerCancel={() => {
        pointerRef.current = null;
        setIsDragging(false);
      }}
    >
      <motion.div
        className="relative w-[128px] h-[128px] sm:w-[148px] sm:h-[148px] mc-block"
        style={{
          transformStyle: 'preserve-3d',
          rotateX: springX,
          rotateY: springY,
          z: springZ,
        }}
      >
        {/* Front (+Z) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15"
          style={{ transform: 'rotateY(0deg) translateZ(var(--tz))', backgroundImage: tex(specimen.side) }}
        />
        {/* Back (-Z) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15"
          style={{ transform: 'rotateY(180deg) translateZ(var(--tz))', backgroundImage: tex(specimen.side) }}
        />
        {/* Right (+X) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15"
          style={{ transform: 'rotateY(90deg) translateZ(var(--tz))', backgroundImage: tex(specimen.side) }}
        />
        {/* Left (-X) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15"
          style={{ transform: 'rotateY(-90deg) translateZ(var(--tz))', backgroundImage: tex(specimen.side) }}
        />
        {/* Top (+Y) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15"
          style={{
            transform: 'rotateX(90deg) translateZ(var(--tz))',
            backgroundImage: tex(specimen.top),
            backgroundColor: specimen.tintTop || 'transparent',
            backgroundBlendMode: specimen.tintTop ? 'multiply' : 'normal',
          }}
        />
        {/* Bottom (-Y) */}
        <div
          className="mc-face border border-black/25 dark:border-white/15 bg-obsidian/20 dark:bg-canvas"
          style={{ transform: 'rotateX(-90deg) translateZ(var(--tz))', backgroundImage: tex(specimen.bottom) }}
        />
      </motion.div>
    </div>
  );
};
