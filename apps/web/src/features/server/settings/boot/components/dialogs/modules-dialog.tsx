// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { psSize } from '@/features/server/settings/settings-format';
import { useKernelModules } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Loaded kernel modules (lsmod), searchable; Unload asks the parent to confirm. */
export function ModulesDialog({ canManage, onUnload, onClose }: { canManage: boolean; onUnload: (name: string) => void; onClose: () => void }) {
  const modules = useKernelModules(true);
  const [q, setQ] = useState('');
  const list = (modules.data ?? []).filter((m) => !q || m.name.includes(q.toLowerCase()));
  return (
    <Dialog title={t('Kernel Modules')} subtitle={t('{v1} modules loaded', { v1: modules.data?.length ?? '…' })} width="44rem" onClose={onClose}>
      <label className="mb-[0.6rem] flex h-[2.2rem] items-center gap-[0.5rem] rounded-[0.4rem] border border-line-strong bg-field px-[0.7rem]">
        <Search className="h-[0.9rem] w-[0.9rem] text-ink-2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search modules…')} aria-label={t('Search modules')} className="flex-1 bg-transparent text-[0.82rem] text-ink outline-none" data-autofocus />
      </label>
      <div className="scrollbar-thin h-[24rem] overflow-y-auto rounded-[0.4rem] border border-line-strong">
        <table className="w-full text-[0.78rem]">
          <thead className="sticky top-0 bg-[#0a1a30] text-left text-ink-2">
            <tr>
              <th className="px-[0.7rem] py-[0.4rem] font-normal">{t('Module')}</th>
              <th className="font-normal">{t('Size')}</th>
              <th className="font-normal">{t('Used by')}</th>
              <th>
                <span className="sr-only">{t('Actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {modules.isLoading && (
              <tr>
                <td className="p-[0.7rem] text-ink-2">{t('Loading…')}</td>
              </tr>
            )}
            {list.map((m) => (
              <tr key={m.name} className="border-t border-line-soft">
                <td className="px-[0.7rem] py-[0.3rem] text-white">{m.name}</td>
                <td className="text-ink">{psSize(m.size)}</td>
                <td className="max-w-[14rem] truncate text-ink-2">{m.usedBy.join(', ') || (m.instances ? t('{instances} reference{v2}', { instances: m.instances, v2: m.instances === 1 ? '' : 's' }) : '—')}</td>
                <td className="pr-[0.5rem] text-right">
                  <Btn size="xs" disabled={!canManage || m.instances > 0} title={m.instances > 0 ? t('In use') : undefined} onClick={() => onUnload(m.name)}>
                    {t('Unload')}
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
