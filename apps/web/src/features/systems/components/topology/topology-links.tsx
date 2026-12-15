// Author: RAUSHAN KUMAR CHAUDHARY
import { useId } from 'react';
import { BOX, links } from './topology-layout';

/** Glowing connector lines between topology nodes. */
export function TopologyLinks() {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        {/* The whole box, not each line's own: a straight vertical or horizontal line has no width or height of its
            own, and a filter region made from it is empty, so the line was not drawn at all. */}
        <filter id={`${id}-glow`} filterUnits="userSpaceOnUse" x={-10} y={-10} width={BOX.w + 20} height={BOX.h + 20}>
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <marker id={`${id}-arrow`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="#4fbffd" />
        </marker>
      </defs>
      {links().map(({ d, arrow }) => (
        <path key={d} d={d} fill="none" stroke="#2f9cfd" strokeWidth="1.6" filter={`url(#${id}-glow)`} markerEnd={arrow ? `url(#${id}-arrow)` : undefined} />
      ))}
    </svg>
  );
}
