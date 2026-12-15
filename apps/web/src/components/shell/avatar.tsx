// Author: RAUSHAN KUMAR CHAUDHARY
import type { ShellUser } from './types';

/** User photo, or initials when there is none. */
export function Avatar({ user, className }: { user: ShellUser; className?: string }) {
  const initials = user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return user.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.image} alt="" className={`rounded-full border border-line-strong object-cover ${className ?? ''}`} />
  ) : (
    <span
      className={`inline-flex items-center justify-center rounded-full border-2 border-[#2a4a7a] bg-gradient-to-br from-[#1e3a6b] to-[#0d2044] font-semibold text-white ${className ?? ''}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
