// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useContainerInspect } from '../../api/queries';

/** docker inspect (environment values masked by the server). */
export function InspectorInspect({ id }: { id: string }) {
  const { data, isLoading } = useContainerInspect(id);
  return (
    <pre className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-[0.45rem] border border-line bg-[#020b18] p-[0.55rem] font-mono text-[0.64rem] leading-[0.95rem] text-ink">
      {isLoading ? 'Loading…' : JSON.stringify(data, null, 2)}
    </pre>
  );
}
