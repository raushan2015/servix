// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideProps } from 'lucide-react';

/** Linux penguin: outline in `currentColor` (tiles), or full colour (Kernel Information). */
export function TuxIcon({ className, color }: LucideProps & { color?: string }) {
  if (color === 'full') {
    return (
      <svg viewBox="0 0 64 72" className={className} aria-hidden>
        <ellipse cx="32" cy="40" rx="20" ry="26" fill="#111" />
        <ellipse cx="32" cy="46" rx="13" ry="18" fill="#f5f5f5" />
        <ellipse cx="32" cy="18" rx="13" ry="13" fill="#111" />
        <ellipse cx="27" cy="16" rx="3.2" ry="4" fill="#fff" />
        <ellipse cx="37" cy="16" rx="3.2" ry="4" fill="#fff" />
        <circle cx="27.6" cy="17" r="1.6" fill="#111" />
        <circle cx="36.4" cy="17" r="1.6" fill="#111" />
        <path d="M26 23c3 3 9 3 12 0-1 4-3 6-6 6s-5-2-6-6z" fill="#f4b41a" />
        <path d="M10 64c2-8 8-11 14-8l2 8c-4 3-12 3-16 0zM54 64c-2-8-8-11-14-8l-2 8c4 3 12 3 16 0z" fill="#f4b41a" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden>
      <path d="M12 2.5c-2.6 0-4 2.1-4 4.6 0 1.6-.6 2.7-1.6 4.2C5 13.3 4 15 4 17c0 1.6.8 2.6 2 3.2M12 2.5c2.6 0 4 2.1 4 4.6 0 1.6.6 2.7 1.6 4.2C19 13.3 20 15 20 17c0 1.6-.8 2.6-2 3.2" />
      <path d="M9.2 12.5c-1 1.4-1.6 3-1.6 4.6 0 2 1.9 3.3 4.4 3.3s4.4-1.3 4.4-3.3c0-1.6-.6-3.2-1.6-4.6" />
      <circle cx="10.4" cy="7" r=".6" fill="currentColor" />
      <circle cx="13.6" cy="7" r=".6" fill="currentColor" />
      <path d="M10.6 9.3h2.8L12 10.8z" fill="currentColor" />
      <path d="M5 21.5h4.2l-.6-2.6M19 21.5h-4.2l.6-2.6" />
    </svg>
  );
}
