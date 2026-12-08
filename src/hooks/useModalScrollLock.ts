import { useEffect, type RefObject } from 'react';

/**
 * Prevents background page scrolling (wheel, touchmove, and scroll-chaining)
 * whenever a modal overlay is open, while preserving smooth inner scrolling
 * inside an optional scrollable container.
 */
export function useModalScrollLock(
  active: boolean,
  overlayRef: RefObject<HTMLElement | null>,
  scrollContainerRef?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!active) return;
    const overlay = overlayRef.current;
    if (!overlay) return;

    const shouldBlockWheel = (event: WheelEvent) => {
      const container = scrollContainerRef?.current;
      if (!container || !container.contains(event.target as Node)) return true;

      const { scrollTop, scrollHeight, clientHeight } = container;
      const canScroll = scrollHeight > clientHeight + 1;
      if (!canScroll) return true;

      if (event.deltaY < 0 && scrollTop <= 0) return true;
      if (event.deltaY > 0 && scrollTop + clientHeight >= scrollHeight - 1) return true;
      return false;
    };

    const onWheel = (event: WheelEvent) => {
      if (shouldBlockWheel(event)) {
        event.preventDefault();
      }
      event.stopPropagation();
    };

    let lastTouchY = 0;
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        lastTouchY = event.touches[0].clientY;
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      const container = scrollContainerRef?.current;
      if (!container || !container.contains(event.target as Node)) {
        event.preventDefault();
        return;
      }
      const { scrollTop, scrollHeight, clientHeight } = container;
      const canScroll = scrollHeight > clientHeight + 1;
      if (!canScroll) {
        event.preventDefault();
        return;
      }
      const currentY = event.touches[0]?.clientY ?? lastTouchY;
      const deltaY = lastTouchY - currentY;
      lastTouchY = currentY;
      if ((deltaY < 0 && scrollTop <= 0) || (deltaY > 0 && scrollTop + clientHeight >= scrollHeight - 1)) {
        event.preventDefault();
      }
    };

    overlay.addEventListener('wheel', onWheel, { passive: false });
    overlay.addEventListener('touchstart', onTouchStart, { passive: true });
    overlay.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      overlay.removeEventListener('wheel', onWheel);
      overlay.removeEventListener('touchstart', onTouchStart);
      overlay.removeEventListener('touchmove', onTouchMove);
    };
  }, [active, overlayRef, scrollContainerRef]);
}
