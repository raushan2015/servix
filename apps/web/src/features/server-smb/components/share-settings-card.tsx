// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import { Pencil } from 'lucide-react';
import { Toggle } from '@/components/form/toggle';
import { t } from '@/lib/i18n';

export type SettingKey = 'browseable' | 'guest' | 'readOnly' | 'hide' | 'recycle';

/** Quick switches for the selected share; each change is saved right away. */
export function ShareSettingsCard({ share, busy, onToggle, onEdit }: { share: SmbShare | null; busy: boolean; onToggle: (k: SettingKey, on: boolean) => void; onEdit: () => void }) {
  const readOnly = !!share && !share.grants.some((g) => g.level === 'write' || g.level === 'full');
  const rows: [SettingKey, string, boolean][] = share
    ? [
        ['browseable', 'Browsable', share.browseable],
        ['guest', 'Guest Access', share.guestOk],
        ['readOnly', 'Read Only', readOnly],
        ['hide', 'Hide in Network Neighborhood', share.hideUnreadable],
      ]
    : [];
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-panel px-[0.8rem] pt-[0.6rem] pb-[0.5rem]">
      <header className="flex items-center">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Share Settings')}</h2>
        <button type="button" disabled={!share} onClick={onEdit} className="ml-auto flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.6rem] text-[0.78rem] text-ink hover:border-brand/60 disabled:opacity-40">
          <Pencil className="h-[0.8rem] w-[0.8rem]" /> {t('Edit')}
        </button>
      </header>
      {share ? (
        <ul className="mt-[0.35rem] space-y-[0.12rem] text-[0.78rem]">
          {rows.map(([k, label, on]) => (
            <li key={k} className="flex items-center gap-[0.6rem]">
              <span className="text-ink">{label}</span>
              <span className="ml-auto flex w-[4.2rem] items-center gap-[0.45rem]">
                <Toggle label={label} checked={on} onChange={(v) => !busy && onToggle(k, v)} />
                <span className={on ? 'text-green' : 'text-ink-2'}>{on ? t('Yes') : t('No')}</span>
              </span>
            </li>
          ))}
          <li className="flex items-center">
            <span className="text-ink">{t('Custom VFS')}</span>
            <span className="ml-auto w-[4.2rem] truncate text-ink-2" title={share.customVfs}>
              {share.customVfs || t('None')}
            </span>
          </li>
          <li className="flex items-center gap-[0.6rem]">
            <span className="text-ink">{t('Recycle Bin')}</span>
            <span className="ml-auto flex w-[4.2rem] items-center gap-[0.45rem]">
              <Toggle label={t('Recycle Bin')} checked={share.recycleBin} onChange={(v) => !busy && onToggle('recycle', v)} />
              <span className={share.recycleBin ? 'text-green' : 'text-ink-2'}>{share.recycleBin ? t('Yes') : t('No')}</span>
            </span>
          </li>
        </ul>
      ) : (
        <p className="mt-[0.5rem] text-[0.8rem] text-ink-2">{t('Select a share.')}</p>
      )}
    </section>
  );
}
