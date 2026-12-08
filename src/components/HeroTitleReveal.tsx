import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export function HeroTitleReveal({ children, className, delay = 0 }: { children: ReactNode, className?: string, delay?: number }) {
  const reducedMotion = useReducedMotion();
  return (
    <div className="overflow-x-visible overflow-y-clip pt-3 pb-5 -mt-3">
      <motion.h1 
        initial={reducedMotion ? false : { y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ 
          duration: reducedMotion ? 0 : 1.2,
          ease: [0.16, 1, 0.3, 1],
          delay: reducedMotion ? 0 : delay
        }}
        className={className + " origin-bottom"}
      >
        {children}
      </motion.h1>
    </div>
  );
}
