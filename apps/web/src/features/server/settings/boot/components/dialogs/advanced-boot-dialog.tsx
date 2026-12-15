// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootloaderConfig, BootSummary } from '@servix/types';
import { Cpu, Power, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useRebootServer } from '../../api/actions/use-reboot-server';
import { t } from '@/lib/i18n';

type Mode = 'normal' | 'firmware' | 'once';

/** Reboot now, into the firmware (UEFI) setup, or once into a chosen boot entry. */
export function AdvancedBootDialog({ summary, cfg, onDone, onClose }: { summary?: BootSummary; cfg?: BootloaderConfig; onDone: (msg: string) => void; onClose: () => void }) {
  const reboot = useRebootServer();
  const [mode, setMode] = useState<Mode>('normal');
  const [entry, setEntry] = useState(cfg?.entries[0]?.id ?? '');
  const [error, setError] = useState<string>();
  const canOnce = !!cfg && cfg.bootloader !== 'syslinux' && cfg.bootloader !== 'unknown' && cfg.entries.length > 0;
  const options: { id: Mode; icon: typeof Power; title: string; body: string; enabled: boolean }[] = [
    { id: 'normal', icon: Power, title: t('Reboot now'), body: t('Restart the server with the default boot entry.'), enabled: true },
    { id: 'firmware', icon: Cpu, title: t('Reboot into firmware setup'), body: t('Open the UEFI setup screen on the next start (needs a local screen).'), enabled: summary?.bootMode === 'uefi' },
    { id: 'once', icon: RotateCcw, title: t('Boot an entry once'), body: t('Start the chosen entry on the next boot only; later boots use the default again.'), enabled: canOnce },
  ];
  return (
    <Dialog
      title={t('Advanced Options')}
      subtitle={t('Every option restarts the server — running containers, VMs and this app stop until it is back.')}
      width="34rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[18rem] truncate text-[0.78rem] text-red">{error}</p>}
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="danger"
            size="md"
            disabled={reboot.isPending || (mode === 'once' && !entry)}
            onClick={async () => {
              setError(undefined);
              try {
                await reboot.mutateAsync(mode === 'once' ? { mode, entryId: entry } : { mode });
                onDone('The server is restarting. This page reconnects when it is back.');
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {reboot.isPending ? t('Rebooting…') : t('Reboot Server')}
          </Btn>
        </>
      }
    >
      <div role="radiogroup" className="space-y-[0.5rem]">
        {options.map((o) => (
          <label key={o.id} aria-label={o.title} className={`flex items-start gap-[0.7rem] rounded-[0.45rem] border p-[0.7rem] ${mode === o.id ? 'border-brand bg-brand/10' : 'border-line-strong'} ${o.enabled ? 'cursor-pointer' : 'opacity-45'}`}>
            <input type="radio" name="boot-mode" disabled={!o.enabled} checked={mode === o.id} onChange={() => setMode(o.id)} className="mt-[0.2rem] accent-brand-deep" />
            <o.icon className="mt-[0.1rem] h-[1.1rem] w-[1.1rem] text-brand-2" />
            <span>
              <span className="block text-[0.86rem] text-white">{o.title}</span>
              <span className="block text-[0.76rem] text-ink-2">{o.body}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === 'once' && (
        <select value={entry} onChange={(e) => setEntry(e.target.value)} aria-label={t('Entry to boot once')} className="mt-[0.7rem] h-[2.3rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-ink">
          {cfg?.entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      )}
    </Dialog>
  );
}
