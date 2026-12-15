// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { VmConsoleToolbar } from './components/vm-console-toolbar';
import { VmLiveConsole, type VmLiveConsoleHandle } from './components/vm-live-console';
import { t } from '@/lib/i18n';

/** A VM's console filling a browser tab of its own. */
export function VmConsoleWindow() {
  const params = useSearchParams();
  const name = params.get('name') ?? '';
  const serverId = params.get('serverId') || 'local';
  const consoleRef = useRef<VmLiveConsoleHandle>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (name) document.title = `${name} · Console`;
  }, [name]);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(name)) return <p className="p-[1.5rem] text-[0.85rem] text-ink">{t('No virtual machine was chosen. Open the console from My Server › Virtual Machines.')}</p>;
  return (
    <div className="flex h-dvh flex-col bg-black">
      <div className="flex items-center gap-[0.8rem] border-b border-line bg-[#020b18] px-[0.6rem] py-[0.35rem]">
        <h1 className="text-[0.85rem] font-medium text-white">{name}</h1>
        <div className="min-w-0 flex-1">
          <VmConsoleToolbar name={name} serverId={serverId} consoleRef={consoleRef} frameRef={frameRef} popOut={false} />
        </div>
      </div>
      <div ref={frameRef} className="flex min-h-0 flex-1 flex-col bg-black">
        <VmLiveConsole ref={consoleRef} name={name} serverId={serverId} className="min-h-0 flex-1 rounded-none border-0" />
      </div>
    </div>
  );
}
