import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useMotionValue, useSpring, useReducedMotion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { useFinePointer } from '../hooks/useAnimationActivity';

export interface TeamWorkChip {
  slug: string;
  title: string;
}

export interface TeamMember {
  name: string;
  role: string;
  letter: string;
  color: string;
  avatar: string;
  profileUrl: string;
  works?: TeamWorkChip[];
}

function TeamAvatar({
  member,
  isHovered,
  rotateX,
  rotateY,
  interactive,
}: {
  member: TeamMember;
  isHovered: boolean;
  rotateX: ReturnType<typeof useSpring>;
  rotateY: ReturnType<typeof useSpring>;
  interactive: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const activeTilt = interactive && isHovered;
  const boxClasses = `h-12 w-12 shrink-0 border bg-surface p-1 md:h-16 md:w-16 transition-colors duration-500 ${isHovered ? 'border-diamond/60 shadow-[0_10px_24px_rgba(0,210,211,0.18)]' : 'border-obsidian/20 dark:border-line'}`;
  const inner = failedSource === member.avatar ? (
    <span aria-hidden="true" className={`flex h-full w-full items-center justify-center text-xl font-bold ${member.color}`}>
      {member.letter}
    </span>
  ) : (
    <img
      src={member.avatar}
      alt={member.name}
      width={64}
      height={64}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="h-full w-full object-contain [image-rendering:pixelated]"
      onError={() => setFailedSource(member.avatar)}
    />
  );

  if (!interactive) {
    return <div className={boxClasses}>{inner}</div>;
  }

  return (
    <motion.div
      style={activeTilt ? { perspective: 480, rotateX, rotateY } : undefined}
      className={boxClasses}
    >
      {inner}
    </motion.div>
  );
}

function TeamMemberRow({
  member,
  idx,
  isHovered,
  onEnter,
  onLeave,
  interactive,
}: {
  member: TeamMember;
  idx: number;
  isHovered: boolean;
  onEnter: () => void;
  onLeave: () => void;
  interactive: boolean;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rotateX = useSpring(rawX, { stiffness: 220, damping: 20 });
  const rotateY = useSpring(rawY, { stiffness: 220, damping: 20 });

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !rowRef.current) return;
    const rect = rowRef.current.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    // Pixel head turns subtly toward the visitor's pointer.
    rawY.set(nx * 26);
    rawX.set(-ny * 18);
  };

  const resetTilt = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <div
      ref={rowRef}
      data-team-member={member.name}
      onMouseEnter={onEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        resetTilt();
        onLeave();
      }}
      onFocusCapture={onEnter}
      onBlurCapture={onLeave}
      className="group relative flex flex-col md:flex-row md:items-center justify-between py-8 md:py-11 border-b border-obsidian/10 dark:border-line transition-colors duration-500 hover:bg-obsidian hover:text-white focus-within:bg-obsidian focus-within:text-white dark:hover:bg-surface-raised dark:hover:text-content dark:focus-within:bg-surface-raised dark:focus-within:text-content px-5 sm:px-6 md:px-12 cursor-default overflow-hidden"
    >
      {/* Background wipe effect on hover */}
      <div className="absolute inset-0 bg-obsidian dark:bg-surface-raised origin-left scale-x-0 group-hover:scale-x-100 group-focus-within:scale-x-100 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none z-0" />

      <div className="relative z-10 flex min-w-0 items-center gap-4 md:gap-8 lg:gap-14">
        <span className={`font-mono text-sm tracking-widest ${isHovered ? 'text-white/70 dark:text-content-muted' : 'text-gray-400'}`}>0{idx + 1}</span>
        <div className="min-w-0">
          <h3 className="min-w-0 break-words text-3xl md:text-5xl lg:text-6xl font-black tracking-tighter uppercase leading-none">
            <a
              href={member.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover-target inline-block underline decoration-transparent decoration-[0.08em] underline-offset-[0.16em] transition-[color,text-decoration-color] duration-300 hover:decoration-current focus-visible:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-diamond motion-reduce:transition-none"
            >
              {member.name}
            </a>
          </h3>
          {member.works && member.works.length > 0 && (
            <div className="mt-3 hidden md:flex flex-wrap items-center gap-2">
              {member.works.map((work) => (
                <Link
                  key={work.slug}
                  to={`/works/${work.slug}`}
                  className={`hover-target inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[11px] transition-colors ${isHovered ? 'border-white/25 text-white/85 hover:border-diamond hover:text-diamond dark:border-line dark:text-content-muted' : 'border-line/80 text-content-muted hover:border-brand hover:text-brand'}`}
                >
                  <span>{work.title}</span>
                  <ArrowUpRight size={11} aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative z-10 mt-4 md:mt-0 flex min-w-0 items-center justify-between gap-6 md:justify-start">
        <p className="min-w-0 font-mono text-xs md:text-sm tracking-widest uppercase opacity-75">
          {member.role}
        </p>
        <TeamAvatar member={member} isHovered={isHovered} rotateX={rotateX} rotateY={rotateY} interactive={interactive} />
      </div>
    </div>
  );
}

export function TeamHoverRoster({ team }: { team: TeamMember[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const finePointer = useFinePointer();
  const reducedMotion = useReducedMotion();
  const interactive = finePointer && !reducedMotion;

  // Warm the browser cache for the four tiny (64x64) pixel portraits so scrolling to the roster never flashes empty frames.
  useEffect(() => {
    team.forEach((member) => {
      const preloader = new Image();
      preloader.src = member.avatar;
    });
  }, [team]);

  return (
    <div className="w-full border-t border-obsidian/10 dark:border-line mt-8 relative">
      <AnimatePresence>
        {hoveredIdx !== null && (
          <motion.div
            key="watermark"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 0.05, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.35 }}
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[36vw] font-black pointer-events-none select-none ${team[hoveredIdx].color}`}
          >
            {team[hoveredIdx].letter}
          </motion.div>
        )}
      </AnimatePresence>

      {team.map((member, idx) => (
        <TeamMemberRow
          key={member.name}
          member={member}
          idx={idx}
          isHovered={hoveredIdx === idx}
          onEnter={() => setHoveredIdx(idx)}
          onLeave={() => setHoveredIdx(null)}
          interactive={interactive}
        />
      ))}
    </div>
  );
}
