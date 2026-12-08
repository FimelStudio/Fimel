import React, { useRef } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useFinePointer } from '../hooks/useAnimationActivity';

interface MagneticLinkProps extends LinkProps {
  strength?: number;
}

/**
 * Isolated motion leaf providing subtle magnetic pointer pull without React re-renders.
 */
export const MagneticLink: React.FC<MagneticLinkProps> = ({
  strength = 5,
  className = '',
  children,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const finePointer = useFinePointer();
  const reducedMotion = Boolean(useReducedMotion());
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 280, damping: 22, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 280, damping: 22, mass: 0.4 });
  const active = finePointer && !reducedMotion;

  return (
    <motion.div
      ref={ref}
      style={active ? { x: springX, y: springY } : undefined}
      onPointerMove={(event) => {
        if (!active || event.pointerType !== 'mouse' || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const relX = (event.clientX - rect.left) / rect.width - 0.5;
        const relY = (event.clientY - rect.top) / rect.height - 0.5;
        x.set(relX * strength * 2);
        y.set(relY * strength * 2);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className="inline-flex w-full sm:w-auto"
    >
      <Link className={className} {...rest}>
        {children}
      </Link>
    </motion.div>
  );
};
