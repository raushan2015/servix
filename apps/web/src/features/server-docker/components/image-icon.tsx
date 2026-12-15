// Author: RAUSHAN KUMAR CHAUDHARY
import { imageIcon } from '../docker-format';

/** Brand mark for an image, on a light tile (like the mockup's app icons). */
export function ImageIcon({ image, size = '1.9rem' }: { image: string; size?: string }) {
  const icon = imageIcon(image);
  return (
    <span className="flex shrink-0 items-center justify-center rounded-[0.35rem] bg-white/95" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" style={{ width: `calc(${size} * 0.64)`, height: `calc(${size} * 0.64)` }} aria-hidden="true">
        <path d={icon.path} fill={`#${icon.hex}`} />
      </svg>
    </span>
  );
}
