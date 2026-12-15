// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ClipboardPaste, ExternalLink, Keyboard, Maximize2 } from 'lucide-react';
import type { RefObject } from 'react';
import type { VmLiveConsoleHandle } from './vm-live-console';
import { t } from '@/lib/i18n';

const btn = 'flex h-[1.9rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong px-[0.6rem] text-[0.72rem] text-ink hover:border-brand/60 hover:text-white';

/** Keys a browser never passes on, clipboard, full screen and the console's own browser tab. */
export function VmConsoleToolbar({
  name,
  serverId = 'local',
  consoleRef,
  frameRef,
  popOut = true,
}: {
  name: string;
  serverId?: string;
  consoleRef: RefObject<VmLiveConsoleHandle | null>;
  frameRef: RefObject<HTMLElement | null>;
  popOut?: boolean;
}) {
  const paste = async () => {
    try {
      consoleRef.current?.paste(await navigator.clipboard.readText());
    } catch {
      const text = window.prompt('Text to send to the VM clipboard');
      if (text) consoleRef.current?.paste(text);
    }
    consoleRef.current?.focus();
  };
  return (
    <div className="flex flex-wrap items-center gap-[0.4rem]">
      <button type="button" className={btn} onClick={() => (consoleRef.current?.ctrlAltDel(), consoleRef.current?.focus())}>
        <Keyboard className="h-[0.8rem] w-[0.8rem]" /> {t('Ctrl+Alt+Del')}
      </button>
      <button type="button" className={btn} title={t("Put text on the VM's clipboard (paste it there with the VM's own shortcut)")} onClick={() => void paste()}>
        <ClipboardPaste className="h-[0.8rem] w-[0.8rem]" /> {t('Send clipboard')}
      </button>
      <button
        type="button"
        className={btn}
        onClick={() =>
          void (document.fullscreenElement ? document.exitFullscreen() : frameRef.current?.requestFullscreen())?.then(() => consoleRef.current?.focus())
        }
      >
        <Maximize2 className="h-[0.8rem] w-[0.8rem]" /> {t('Full screen')}
      </button>
      {popOut && (
        <button
          type="button"
          className={btn}
          onClick={() => {
            const q = new URLSearchParams({ name });
            if (serverId !== 'local') q.set('serverId', serverId);
            window.open(`/vm-console?${q.toString()}`, `vm-console-${serverId}-${name}`);
          }}
        >
          <ExternalLink className="h-[0.8rem] w-[0.8rem]" /> {t('Open in new tab')}
        </button>
      )}
      <span className="ml-auto text-[0.68rem] text-ink-2">{t('Click the screen to type')}</span>
    </div>
  );
}
