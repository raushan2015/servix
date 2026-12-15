// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmDetail } from '@servix/types';
import { useRef } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { VmConsoleToolbar } from '../vm-console-toolbar';
import { VmLiveConsole, type VmLiveConsoleHandle } from '../vm-live-console';
import { VmScreen } from '../vm-screen';
import { t } from '@/lib/i18n';

/** The VM's own screen, keyboard and mouse, live in the page (the API lets the server owner in); a picture of it while it is off. */
export function VmConsole({ vm }: { vm: VmDetail }) {
  const { activeId, isRemote, hasScope } = useActiveServer();
  const canConsole = !isRemote || hasScope('vms:console');
  const consoleRef = useRef<VmLiveConsoleHandle>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const live = vm.state === 'running' && !!vm.vnc && canConsole;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.55rem]">
      {live ? (
        <>
          <div ref={frameRef} className="flex min-h-[14rem] flex-1 flex-col bg-[#050b14]">
            <VmLiveConsole
              key={`${activeId}:${vm.name}`}
              ref={consoleRef}
              name={vm.name}
              serverId={activeId}
              className="min-h-0 flex-1"
            />
          </div>
          <VmConsoleToolbar name={vm.name} serverId={activeId} consoleRef={consoleRef} frameRef={frameRef} />
        </>
      ) : (
        <>
          <VmScreen vm={vm} everyMs={2_000} className="min-h-0 flex-1" />
          <p className="text-[0.74rem] text-ink-2">
            {vm.state !== 'running'
              ? t('Start the VM to open its console.')
              : !canConsole
                ? t('Live VM console access requires the VM Consoles permission.')
                : t('This VM has no VNC display, so it has no console here.')}
          </p>
        </>
      )}
    </div>
  );
}
