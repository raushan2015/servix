// Author: RAUSHAN KUMAR CHAUDHARY
import type { CSSProperties, ReactNode } from 'react';
import { StatusText, type NodeState } from './status-text';

/** A box on the topology: icon, name, status, subtitle. Clickable when it maps to a registry service. */
export function TopologyNode({
  icon,
  name,
  sub,
  state,
  style,
  selected,
  onSelect,
  compact,
}: {
  icon: ReactNode;
  name: string;
  sub: ReactNode;
  state: NodeState;
  style: CSSProperties;
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
}) {
  const cls =
    'absolute flex items-center gap-[0.5rem] rounded-[0.5rem] border px-[0.55rem] text-left transition ' +
    (selected ? 'border-brand bg-[#0b2a55] shadow-[0_0_1.1rem_rgba(47,132,252,0.55)]' : 'border-[#1f4f8f] bg-[#071a33]/95 shadow-[0_0_0.8rem_rgba(47,132,252,0.25)]') +
    (onSelect ? ' hover:border-brand' : '');
  const body = (
    <>
      <span className="flex h-[1.9rem] w-[1.9rem] shrink-0 items-center justify-center">{icon}</span>
      <span className="min-w-0 leading-[0.95rem]">
        <span className={`block truncate font-medium text-white ${compact ? 'text-[0.64rem]' : 'text-[0.68rem]'}`}>{name}</span>
        <StatusText state={state} />
        <span className="block truncate text-[0.58rem] text-ink-2">{sub}</span>
      </span>
    </>
  );
  return onSelect ? (
    <button type="button" onClick={onSelect} style={style} className={cls} aria-pressed={selected}>
      {body}
    </button>
  ) : (
    <div style={style} className={cls}>
      {body}
    </div>
  );
}
