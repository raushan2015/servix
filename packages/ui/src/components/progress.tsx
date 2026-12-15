// Author: RAUSHAN KUMAR CHAUDHARY
import { cn } from '../cn';

export function ProgressBar({
  value,
  color = 'var(--color-green)',
  className,
  label,
}: {
  /** 0–100 */
  value: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn('h-[0.4rem] overflow-hidden rounded-full bg-white/10', className)}
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
