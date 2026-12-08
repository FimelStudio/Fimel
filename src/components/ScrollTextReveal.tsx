import { useMemo, useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion, MotionValue } from 'motion/react';

export function ScrollTextReveal({ children, className }: { children: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();

  // Calibrated offset so every line including the final sentence reaches full contrast comfortably in view.
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 94%', 'end 72%'],
  });

  const tokens = useMemo(
    () => Array.from((children || '').matchAll(/([a-zA-Z0-9]+|[^a-zA-Z0-9])/g)).map(m => m[0]),
    [children],
  );
  let totalChars = 0;
  tokens.forEach(t => { totalChars += t.length; });

  let charIndex = 0;

  if (reduce) return <p ref={ref} className={className}>{children}</p>;

  return (
    <p ref={ref} className={className}>
      {tokens.map((token, tokenIdx) => {
        if (token === ' ') {
          charIndex++;
          return <span key={tokenIdx}> </span>;
        }

        const tokenElement = (
          <span key={tokenIdx} className="inline-block">
            {Array.from(token).map((char, charIdx) => {
              const start = totalChars > 0 ? (charIndex / totalChars) * 0.82 : 0;
              const end = Math.min(1, start + Math.max(0.12, 4 / Math.max(1, totalChars)));
              charIndex++;
              return (
                <Char
                  key={charIdx}
                  char={char}
                  progress={scrollYProgress}
                  range={[start, end]}
                  reduce={reduce}
                />
              );
            })}
          </span>
        );
        return tokenElement;
      })}
    </p>
  );
}

function Char({
  char,
  progress,
  range,
  reduce,
}: {
  char: string;
  progress: MotionValue<number>;
  range: [number, number];
  reduce: boolean | null;
}) {
  const opacity = useTransform(progress, range, [0.32, 1]);
  return (
    <motion.span style={{ opacity: reduce ? 1 : opacity }}>
      {char}
    </motion.span>
  );
}
