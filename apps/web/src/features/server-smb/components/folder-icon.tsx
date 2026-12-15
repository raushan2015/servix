// Author: RAUSHAN KUMAR CHAUDHARY
/** Filled folder in a share's colour. */
export function FolderIcon({ color, size = '1.25rem' }: { color: string; size?: string }) {
  return (
    <svg viewBox="0 0 24 20" style={{ width: size, height: `calc(${size} * 0.84)` }} aria-hidden>
      <path d="M1.5 3.2A1.7 1.7 0 0 1 3.2 1.5h5.6l2.2 2.3h9.8a1.7 1.7 0 0 1 1.7 1.7v1.2H1.5z" fill={color} opacity="0.75" />
      <rect x="1.5" y="5.2" width="21" height="13.3" rx="1.7" fill={color} />
    </svg>
  );
}
