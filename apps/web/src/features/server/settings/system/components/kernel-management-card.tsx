// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootSummary } from '@servix/types';
import { Cpu, Star, Trash2, Upload } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { Badge } from '../../components/status-dot';
import { t } from '@/lib/i18n';

/** Installed kernels (same data as Boot & Kernel): pick one to set as default or remove. */
export function KernelManagementCard({ s, selected, canManage, busy, onSelect, onInstall, onDefault, onRemove }: { s?: BootSummary; selected: string | null; canManage: boolean; busy: boolean; onSelect: (v: string) => void; onInstall: () => void; onDefault: () => void; onRemove: () => void }) {
  const kernels = s?.kernels ?? [];
  const k = kernels.find((x) => x.version === selected);
  return (
    <Panel icon={Cpu} title={t('Kernel Management')} tight>
      <div className="mx-[0.8rem] mt-[0.4rem] mb-[0.55rem] flex min-h-0 flex-1 flex-col">
        <div className="flex items-center text-[0.76rem]">
          <span className="w-[7.3rem] text-white">{t('Current Kernel')}</span>
          <span className="flex-1 truncate text-white">{s?.kernel ?? '—'}</span>
          {s && (
            <Badge tone="green">
              <span className="mr-[0.3rem] h-[0.45rem] w-[0.45rem] rounded-full bg-green" /> {t('Active')}
            </Badge>
          )}
        </div>
        <p className="mt-[0.45rem] text-[0.76rem] font-medium text-white">{t('Installed Kernels')}</p>
        <div role="radiogroup" aria-label={t('Installed kernels')} className="scrollbar-thin mt-[0.25rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line-soft">
          {kernels.map((x) => (
            <label key={x.version} className={`flex h-[1.55rem] cursor-pointer items-center gap-[0.7rem] border-b border-line-soft px-[0.6rem] text-[0.76rem] last:border-0 ${selected === x.version ? 'bg-brand/10' : ''}`}>
              <input type="radio" name="sys-kernel" checked={selected === x.version} onChange={() => onSelect(x.version)} className="h-[0.8rem] w-[0.8rem] accent-brand-deep" />
              <span className="flex-1 truncate text-white">{x.version}</span>
              {x.running && <Badge tone="green">{t('Current')}</Badge>}
              {x.isDefault && !x.running && <Badge tone="blue">{t('Default')}</Badge>}
            </label>
          ))}
          {s && !kernels.length && <p className="p-[0.5rem] text-[0.74rem] text-ink-2">{t('No kernels found')}</p>}
        </div>
        <div className="mt-[0.45rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.4rem]">
          <Btn size="sm" className="!h-[1.8rem] !text-[0.7rem]" disabled={!canManage || !s?.packageManager} title={s?.packageManager ? undefined : t('Kernels here are not managed by a supported package manager')} onClick={onInstall} icon={<Upload className="h-[0.8rem] w-[0.8rem]" />}>
            {t('Install Kernel')}
          </Btn>
          <Btn size="sm" className="!h-[1.8rem] !text-[0.7rem]" disabled={!canManage || !k?.entryId || k.isDefault || busy} title={k && !k.entryId ? t('No boot menu entry for this kernel') : undefined} onClick={onDefault} icon={<Star className="h-[0.8rem] w-[0.8rem]" />}>
            {t('Set as Default')}
          </Btn>
          <Btn variant="danger" size="sm" className="!h-[1.8rem] !text-[0.7rem]" disabled={!canManage || !k || k.running || !k.package || busy} title={k?.running ? t('The running kernel cannot be removed') : undefined} onClick={onRemove} icon={<Trash2 className="h-[0.8rem] w-[0.8rem]" />}>
            {t('Remove')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
