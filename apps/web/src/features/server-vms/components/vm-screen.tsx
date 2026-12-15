// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { useEffect, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { OsMark } from './os-icon';
import { t as tr } from '@/lib/i18n';

/**
 * Live picture of a running VM's display (PNG from the host, owner only),
 * re-fetched every `everyMs`. Falls back to the OS mark when there is none.
 */
export function VmScreen({
  vm,
  everyMs = 10_000,
  className,
}: {
  vm: Pick<VmItem, 'name' | 'state' | 'osFamily'>;
  everyMs?: number;
  className?: string;
}) {
  const { activeId, isRemote, hasScope } = useActiveServer();
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string>();
  const on = vm.state === 'running';
  const allowed = !isRemote || hasScope('vms:console');
  useEffect(() => {
    if (!on || !allowed) return;
    const t = setInterval(() => setTick((n) => n + 1), everyMs);
    return () => clearInterval(t);
  }, [on, allowed, everyMs]);
  const key = `${activeId}:${vm.name}:${tick}`;
  const show = on && allowed && failed !== key.slice(0, key.lastIndexOf(':'));
  const src = isRemote
    ? `/api/v1/connect/peers/${encodeURIComponent(activeId)}/vms/${encodeURIComponent(vm.name)}/screen?t=${tick}`
    : `/api/v1/server/vms/${encodeURIComponent(vm.name)}/screen?t=${tick}`;
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-[0.35rem] border border-line-strong bg-[#050b14] ${className ?? ''}`}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={key}
          src={src}
          alt={tr('Screen of {name}', { name: vm.name })}
          className="h-full w-full object-contain"
          onError={() => setFailed(`${activeId}:${vm.name}`)}
          onLoad={() => failed && setFailed(undefined)}
        />
      ) : (
        <span className="flex flex-col items-center gap-[0.4rem] text-[0.66rem] text-ink-2">
          <OsMark family={vm.osFamily} size="2.2rem" />
          {!on ? tr('Powered off') : !allowed ? tr('Console permission required') : tr('No display')}
        </span>
      )}
    </div>
  );
}
