import React from 'react';

interface PixelBlockIconProps {
  top: string;
  side: string;
  size?: number;
  tintTop?: string;
  className?: string;
}

/**
 * Isometric miniature Minecraft voxel rendered with real 16x16 pixel textures.
 * Zero extra network requests: reuses textures already bundled under public/assets/textures/minecraft/.
 */
export const PixelBlockIcon: React.FC<PixelBlockIconProps> = ({
  top,
  side,
  size = 22,
  tintTop,
  className = '',
}) => {
  const basePath = import.meta.env.BASE_URL;
  const topUrl = `${basePath}assets/textures/minecraft/${top}`;
  const sideUrl = `${basePath}assets/textures/minecraft/${side}`;
  const faceSize = Math.round(size * 0.62);
  const half = faceSize / 2;

  return (
    <span
      aria-hidden="true"
      className={`pixel-voxel-wrap relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size, perspective: `${size * 6}px` }}
    >
      <span
        className="pixel-voxel-cube relative block transform-style-3d"
        style={{
          width: faceSize,
          height: faceSize,
          transform: 'rotateX(-30deg) rotateY(42deg)',
        }}
      >
        <span
          className="pixel-voxel-face"
          style={{
            backgroundImage: `url('${topUrl}')`,
            backgroundColor: tintTop || 'transparent',
            backgroundBlendMode: tintTop ? 'multiply' : 'normal',
            transform: `rotateX(90deg) translateZ(${half}px)`,
            filter: 'brightness(1.08)',
          }}
        />
        <span
          className="pixel-voxel-face"
          style={{
            backgroundImage: `url('${sideUrl}')`,
            transform: `translateZ(${half}px)`,
            filter: 'brightness(0.92)',
          }}
        />
        <span
          className="pixel-voxel-face"
          style={{
            backgroundImage: `url('${sideUrl}')`,
            transform: `rotateY(-90deg) translateZ(${half}px)`,
            filter: 'brightness(0.74)',
          }}
        />
      </span>
    </span>
  );
};
