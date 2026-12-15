// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootKernel, BootloaderConfig } from '@servix/types';
import { kernelParamsText } from '@servix/validation';
import { MessageSquare, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { IconTile } from '@/features/server/settings/components/icon-tile';
import { t } from '@/lib/i18n';

/** Kernel command-line parameters for every kernel, or one kernel where the bootloader keeps them per entry. */
export function KernelParamsCard({ cfg, kernels, kernel, onKernel, busy, canManage, onApply }: { cfg?: BootloaderConfig; kernels: BootKernel[]; kernel: string; onKernel: (v: string) => void; busy: boolean; canManage: boolean; onApply: (params: string, kernel: string | null) => void }) {
  const perKernel = !!cfg?.perKernelParams;
  const target = perKernel && kernel !== '*' ? kernel : null;
  const current = target ? (cfg?.entries.find((e) => e.kernel === target && !/recovery|rescue/i.test(e.title))?.options ?? '') : (cfg?.cmdline ?? '');
  // The edit belongs to the value it started from; a new value from the server replaces it.
  const [edit, setEdit] = useState({ base: current, value: current });
  const params = edit.base === current ? edit.value : current;
  const setParams = (value: string) => setEdit({ base: current, value });
  const valid = kernelParamsText.safeParse(params);
  const disabled = !cfg || cfg.bootloader === 'unknown' || !canManage;
  return (
    <section className="grid min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_13.2rem] lg:grid-rows-[auto_minmax(0,1fr)] gap-x-[0.6rem] rounded-card border border-line bg-panel px-[0.7rem] pt-[0.5rem] pb-[0.55rem] [grid-area:params]">
      <header className="flex items-center gap-[0.7rem]">
        <IconTile icon={SlidersHorizontal} size="sm" />
        <div className="min-w-0">
          <h2 className="truncate text-[0.84rem] font-semibold text-white">{t('Kernel Parameters')}</h2>
          <p className="truncate text-[0.62rem] text-ink-2">{t('Manage kernel boot parameters (cmdline).')}</p>
        </div>
      </header>
      <div className="min-w-0">
        <label htmlFor="kernel-params" className="text-[0.68rem] text-ink">
          {t('Parameters')}
        </label>
        <input id="kernel-params" value={params} disabled={disabled} onChange={(e) => setParams(e.target.value)} aria-invalid={!valid.success} className="h-[1.65rem] w-full rounded-[0.3rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.7rem] text-white" />
        <p className={`mt-[0.1rem] truncate text-[0.6rem] ${valid.success ? 'text-ink-2' : 'text-red'}`}>{valid.success ? t('Multiple parameters can be separated by spaces.') : valid.error.issues[0]?.message}</p>
      </div>
      <div className="lg:col-span-2 flex items-end gap-[0.6rem] self-end">
        <label className="flex min-w-0 flex-col gap-[0.2rem] text-[0.7rem] text-ink">
          {t('Kernel Version')}
          <select value={perKernel ? kernel : '*'} disabled={!perKernel} onChange={(e) => onKernel(e.target.value)} title={perKernel ? undefined : t('With this bootloader, parameters apply to every kernel')} className="h-[1.9rem] w-[8.3rem] rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.5rem] text-[0.74rem] text-white">
            <option value="*">{t('All kernels')}</option>
            {kernels.map((k) => (
              <option key={k.version} value={k.version}>
                {k.version}
              </option>
            ))}
          </select>
        </label>
        <Btn variant="primary" size="md" className="!h-[1.9rem] flex-1 !justify-start" disabled={disabled || busy || !valid.success || params.trim() === current.trim()} onClick={() => onApply(params.trim(), target)} icon={<MessageSquare className="h-[0.95rem] w-[0.95rem]" />}>
          {busy ? t('Applying…') : t('Apply Parameters')}
        </Btn>
      </div>
    </section>
  );
}
