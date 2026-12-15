// Author: RAUSHAN KUMAR CHAUDHARY
import { cn } from '../cn';

/** Small robot head used for AI agents in lists (matches the 3D robot sheet). */
export function RobotAvatar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('h-8 w-8 shrink-0', className)} aria-hidden="true">
      <defs>
        <radialGradient id="ra-shell" cx="40%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#c9d3e3" />
        </radialGradient>
      </defs>
      <rect x="4" y="7" width="32" height="27" rx="11" fill="url(#ra-shell)" />
      <rect x="1.5" y="15" width="4" height="10" rx="2" fill="#2f84fc" />
      <rect x="34.5" y="15" width="4" height="10" rx="2" fill="#2f84fc" />
      <rect x="8" y="12" width="24" height="17" rx="7.5" fill="#0a1020" />
      <ellipse cx="15" cy="20.5" rx="2.6" ry="3.2" fill="#38bdf8" />
      <ellipse cx="25" cy="20.5" rx="2.6" ry="3.2" fill="#38bdf8" />
      <rect x="19.25" y="2" width="1.5" height="5" fill="#c9d3e3" />
      <circle cx="20" cy="2.5" r="1.8" fill="#38bdf8" />
    </svg>
  );
}
