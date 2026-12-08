import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFinePointer } from '../hooks/useAnimationActivity';
import type { ProjectType } from '../content/projects';
import type { TooltipLore } from '../lib/tooltip-lore';

const TYPE_TITLE_COLOR: Record<ProjectType, string> = {
  bedrock: '#FFFF55',
  java: '#FFAA00',
  mods: '#55FFFF',
  tools: '#55FF55',
  datapacks: '#FF55FF',
};

// Track the latest pointer position globally so tooltips position immediately on mouseenter without flashing at (0, 0).
const lastPointer = { x: -9999, y: -9999, ready: false };

export const MinecraftTooltip: React.FC<{ lore: TooltipLore; id?: string }> = ({
  lore,
  id = 'home-tooltip-follower',
}) => {
  const { t } = useTranslation();
  const finePointer = useFinePointer();
  const basePath = import.meta.env.BASE_URL;
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!finePointer) return;
    const positionAt = (clientX: number, clientY: number) => {
      const node = tooltipRef.current;
      if (!node) return;
      const offsetX = 18;
      const offsetY = 18;
      const rect = node.getBoundingClientRect();
      const x = clientX + offsetX + rect.width > window.innerWidth - 12
        ? Math.max(12, clientX - rect.width - 14)
        : clientX + offsetX;
      const y = clientY + offsetY + rect.height > window.innerHeight - 12
        ? Math.max(12, clientY - rect.height - 14)
        : clientY + offsetY;
      node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const handlePointerMove = (e: PointerEvent) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      lastPointer.ready = true;
      if (lore.visible) positionAt(e.clientX, e.clientY);
    };

    if (lore.visible && lastPointer.ready) {
      positionAt(lastPointer.x, lastPointer.y);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [finePointer, lore.visible]);

  if (!finePointer) return null;

  const titleColor = lore.type ? TYPE_TITLE_COLOR[lore.type] : '#FFFF55';
  const shouldShow = lore.visible && lastPointer.ready;

  return (
    <div
      ref={tooltipRef}
      id={id}
      aria-hidden="true"
      className="fixed top-0 left-0 pointer-events-none z-[110] px-3.5 py-2.5 transition-opacity duration-150 image-rendering-pixelated hidden md:block"
      style={{
        opacity: shouldShow ? 1 : 0,
        borderStyle: 'solid',
        borderWidth: '8px',
        borderImageSource: `url(${basePath}assets/images/ui/minecraft/Tooltip_background.png)`,
        borderImageSlice: '6 fill',
        borderImageRepeat: 'stretch',
        textShadow: '2px 2px 0px #2a2a2a',
        width: 'max-content',
        maxWidth: '300px',
      }}
    >
      <div className="flex flex-col gap-1 font-pixel text-xs leading-snug -mt-0.5">
        <span className="text-[15px] font-bold tracking-wide" style={{ color: titleColor }}>
          {lore.title}
        </span>
        {lore.statusLabel && (
          <span className="text-[#AAAAAA] text-[11px]">
            {lore.statusLabel}{lore.version ? ` · ${lore.version}` : ''}
          </span>
        )}
        <div className="mt-1 space-y-0.5 text-[11px]">
          {lore.platform && (
            <div className="text-[#55FF55]">
              + {t('experience.tooltip_platform')}: <span className="text-white">{lore.platform}</span>
            </div>
          )}
          {lore.creators && (
            <div className="text-[#55FFFF]">
              + {t('experience.tooltip_creators')}: <span className="text-white">{lore.creators}</span>
            </div>
          )}
          {lore.tags && lore.tags.length > 0 && (
            <div className="pt-0.5 text-[#D8B4FE]">
              {lore.tags.join(' · ')}
            </div>
          )}
        </div>
        <span className="mt-1 pt-1 border-t border-white/10 text-[10px] italic text-[#9CA3AF]">
          {t('experience.tooltip_action')}
        </span>
      </div>
    </div>
  );
};
