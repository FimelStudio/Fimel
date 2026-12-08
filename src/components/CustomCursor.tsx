import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { useFinePointer, usePageVisible } from '../hooks/useAnimationActivity';
import { useExperience } from '../lib/fimel-experience';

export default function CustomCursor({ isDark, subtle = false }: { isDark: boolean; subtle?: boolean }) {
  const cursorRef = useRef<HTMLDivElement>(null);
  const followerRef = useRef<HTMLDivElement>(null);
  const crosshairRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const finePointer = useFinePointer();
  const pageVisible = usePageVisible();
  const reducedMotion = useReducedMotion();
  const { cursorHint } = useExperience();

  useEffect(() => {
    if (!finePointer || !pageVisible || reducedMotion) return;

    const cursor = cursorRef.current;
    const follower = followerRef.current;
    const crosshair = crosshairRef.current;
    const textEl = textRef.current;
    if (!cursor || !follower || !crosshair || !textEl) return;

    const restingBorder = isDark ? '1px solid rgba(145,152,161,0.55)' : '1px solid rgba(10,10,10,0.32)';
    const hoverBorder = isDark ? '1.5px solid rgba(0,210,211,0.85)' : '1.5px solid rgba(0,125,126,0.85)';

    gsap.set(cursor, { scale: 1 });
    gsap.set(follower, {
      scale: 1,
      backgroundColor: 'transparent',
      border: restingBorder,
      opacity: subtle ? 0.55 : 0.9,
    });
    gsap.set(textEl, { opacity: 0 });
    textEl.textContent = '';

    const xToCursor = gsap.quickTo(cursor, 'x', { duration: 0.08, ease: 'power3' });
    const yToCursor = gsap.quickTo(cursor, 'y', { duration: 0.08, ease: 'power3' });
    const xToFollower = gsap.quickTo(follower, 'x', { duration: 0.36, ease: 'power3' });
    const yToFollower = gsap.quickTo(follower, 'y', { duration: 0.36, ease: 'power3' });
    const xToCrosshair = gsap.quickTo(crosshair, 'x', { duration: 0.06, ease: 'power2' });
    const yToCrosshair = gsap.quickTo(crosshair, 'y', { duration: 0.06, ease: 'power2' });

    let frame = 0;
    let pointerX = -100;
    let pointerY = -100;
    let hoveredTarget: HTMLElement | null = null;

    const onMouseMove = (e: MouseEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        xToCursor(pointerX);
        yToCursor(pointerY);
        xToFollower(pointerX);
        yToFollower(pointerY);
        xToCrosshair(pointerX);
        yToCrosshair(pointerY);
      });
    };

    const enterHover = (target: HTMLElement) => {
      const dataText = target.getAttribute('data-cursor');
      if (dataText) {
        textEl.textContent = dataText;
        gsap.to(cursor, { scale: 0, duration: 0.2 });
        gsap.to(follower, {
          scale: 2.1,
          backgroundColor: isDark ? 'rgba(0,210,211,0.16)' : 'rgba(0,125,126,0.12)',
          border: hoverBorder,
          opacity: 1,
          duration: 0.25,
          ease: 'power3.out',
        });
        gsap.to(textEl, { opacity: 1, duration: 0.2 });
      } else {
        textEl.textContent = '';
        gsap.to(cursor, { scale: 0.65, duration: 0.2 });
        // Transparent hollow ring with crisp brand stroke never occludes text or HUD icons.
        gsap.to(follower, {
          scale: subtle ? 1.2 : 1.45,
          backgroundColor: isDark ? 'rgba(0,210,211,0.07)' : 'rgba(0,125,126,0.06)',
          border: hoverBorder,
          opacity: 1,
          duration: 0.25,
          ease: 'power3.out',
        });
        gsap.to(textEl, { opacity: 0, duration: 0.1 });
      }
    };

    const leaveHover = () => {
      textEl.textContent = '';
      gsap.to(cursor, { scale: 1, duration: 0.25 });
      gsap.to(follower, {
        scale: 1,
        backgroundColor: 'transparent',
        border: restingBorder,
        opacity: subtle ? 0.55 : 0.9,
        duration: 0.25,
      });
      gsap.to(textEl, { opacity: 0, duration: 0.1 });
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>('a, button, .hover-target, [data-cursor]') : null;
      if (target && target !== hoveredTarget) {
        hoveredTarget = target;
        enterHover(target);
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const fromTarget = e.target instanceof Element ? e.target.closest<HTMLElement>('a, button, .hover-target, [data-cursor]') : null;
      const toTarget = e.relatedTarget instanceof Element ? e.relatedTarget.closest<HTMLElement>('a, button, .hover-target, [data-cursor]') : null;
      if (fromTarget && fromTarget !== toTarget) {
        hoveredTarget = null;
        leaveHover();
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseover', onMouseOver, { passive: true });
    window.addEventListener('mouseout', onMouseOut, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseover', onMouseOver);
      window.removeEventListener('mouseout', onMouseOut);
      cancelAnimationFrame(frame);
      xToCursor.tween.kill();
      yToCursor.tween.kill();
      xToFollower.tween.kill();
      yToFollower.tween.kill();
      xToCrosshair.tween.kill();
      yToCrosshair.tween.kill();
      gsap.killTweensOf([cursor, follower, textEl]);
    };
  }, [isDark, subtle, finePointer, pageVisible, reducedMotion]);

  if (!finePointer || reducedMotion) return null;

  const isCrosshair = cursorHint?.mode === 'crosshair';

  return (
    <>
      <div
        ref={cursorRef}
        className={`fixed top-0 left-0 w-1.5 h-1.5 -ml-[3px] -mt-[3px] bg-obsidian dark:bg-diamond rounded-full pointer-events-none z-[9999] hidden lg:block transition-opacity duration-150 ${isCrosshair ? 'opacity-0' : 'opacity-100'}`}
        style={{ transformOrigin: 'center center' }}
      />
      <div
        ref={followerRef}
        className={`fixed top-0 left-0 w-7 h-7 -ml-3.5 -mt-3.5 rounded-full pointer-events-none z-[9998] hidden lg:flex items-center justify-center transition-opacity duration-150 ${isCrosshair ? '!opacity-0' : ''}`}
        style={{ transformOrigin: 'center center' }}
      >
        <span ref={textRef} className="opacity-0 font-pixel text-[6px] tracking-widest uppercase font-bold text-obsidian dark:text-diamond whitespace-nowrap pointer-events-none" />
      </div>
      {/* Minecraft precision crosshair shown when pointing at interactive 3D TNT or mineable blocks */}
      <div
        ref={crosshairRef}
        className={`fixed top-0 left-0 -ml-3 -mt-3 w-6 h-6 pointer-events-none z-[9999] hidden lg:flex items-center justify-center transition-opacity duration-150 ${isCrosshair ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden="true"
      >
        <span className="absolute h-4 w-[2px]" style={{ backgroundColor: cursorHint?.accent || '#00d2d3' }} />
        <span className="absolute w-4 h-[2px]" style={{ backgroundColor: cursorHint?.accent || '#00d2d3' }} />
        {cursorHint?.label && (
          <span
            className="absolute top-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-black/85 border px-1.5 py-0.5 font-pixel text-[9px] tracking-wider text-white"
            style={{ borderColor: cursorHint.accent || '#00d2d3' }}
          >
            {cursorHint.label}
          </span>
        )}
      </div>
    </>
  );
}
