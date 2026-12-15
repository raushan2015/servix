// Author: RAUSHAN KUMAR CHAUDHARY
import { t, tk } from '@/lib/i18n';

export type NodeState = 'online' | 'warning' | 'offline' | 'unknown';

const LOOK: Record<NodeState, [string, string, string]> = {
  online: [tk('Online'), 'bg-green', 'text-green'],
  warning: [tk('Warning'), 'bg-amber', 'text-amber'],
  offline: [tk('Offline'), 'bg-red', 'text-red'],
  unknown: [tk('Not connected'), 'bg-subtle', 'text-muted'],
};

/** "● Online" line used inside topology nodes. */
export function StatusText({ state, className }: { state: NodeState; className?: string }) {
  const [label, dot, text] = LOOK[state];
  return (
    <span className={`flex items-center gap-[0.3rem] text-[0.6rem] ${text} ${className ?? ''}`}>
      <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {t(label)}
    </span>
  );
}
