'use client';

import type { VmItem } from '@servix/types';
import { useEffect, useState } from 'react';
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
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string>();
  const on = vm.state === 'running';
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setTick((n) => n + 1), everyMs);
    return () => clearInterval(t);
  }, [on, everyMs]);
  const key = `${vm.name}:${tick}`;
  const show = on && failed !== vm.name;
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden rounded-[0.35rem] border border-line-strong bg-[#050b14] ${className ?? ''}`}
    >
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={key}
          src={`/api/v1/server/vms/${encodeURIComponent(vm.name)}/screen?t=${tick}`}
          alt={tr('Screen of {name}', { name: vm.name })}
          className="h-full w-full object-contain"
          onError={() => setFailed(vm.name)}
          onLoad={() => failed && setFailed(undefined)}
        />
      ) : (
        <span className="flex flex-col items-center gap-[0.4rem] text-[0.66rem] text-ink-2">
          <OsMark family={vm.osFamily} size="2.2rem" />
          {on ? tr('No display') : tr('Powered off')}
        </span>
      )}
    </div>
  );
}
