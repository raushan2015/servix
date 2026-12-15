// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SystemInfo } from '@servix/types';
import { Check, Copy, Info, Pencil } from 'lucide-react';
import { useState } from 'react';
import { TuxIcon } from '../../boot/components/tux-icon';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { t } from '@/lib/i18n';

const uptime = (s: number) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return [d && `${d} day${d === 1 ? '' : 's'}`, h && `${h} hour${h === 1 ? '' : 's'}`, `${m} minute${m === 1 ? '' : 's'}`].filter(Boolean).join(', ');
};
/** "3f2e8c4a-*****-****-9d21" */
const maskId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}-*****-****-${id.slice(-4)}` : id);

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid h-[1.42rem] grid-cols-[6.6rem_minmax(0,1fr)] items-center border-b border-line-soft text-[0.76rem] last:border-0">
      <span className="text-ink">{k}</span>
      <span className="flex min-w-0 items-center justify-between gap-[0.4rem] text-white">{children}</span>
    </div>
  );
}

/** Distribution, kernel and update state on the left; identity and firmware facts on the right. */
export function SystemInfoCard({ s, canManage, onEditHostname }: { s?: SystemInfo; canManage: boolean; onEditHostname: () => void }) {
  const [copied, setCopied] = useState(false);
  const pending = s?.updates.available ?? null;
  return (
    <Panel
      icon={Info}
      title={t('System Information')} tight
     
      actions={
        <Btn size="md" disabled={!canManage} onClick={onEditHostname} icon={<Pencil className="h-[0.85rem] w-[0.85rem]" />}>
          {t('Edit Hostname')}
        </Btn>
      }
    >
      <div className="mx-[0.8rem] mt-[0.45rem] mb-[0.6rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19.5rem] gap-[0.8rem]">
        <div className="flex items-center gap-[1.1rem] pl-[0.4rem]">
          <TuxIcon color="full" className="h-[6rem] w-[5.3rem] shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-[1.15rem] font-semibold text-white">{s?.osName ?? '—'}</p>
            <p className="mt-[0.3rem] truncate text-[0.84rem] text-ink">{t('Linux')} {s?.kernel ?? ''}</p>
            <p className="mt-[0.7rem]">
              {!s ? null : pending == null ? (
                <StatusDot tone="gray">{t('Updates unknown')}</StatusDot>
              ) : pending === 0 ? (
                <StatusDot tone="green" className="text-[0.84rem]">
                  {t('System is up to date')}
                </StatusDot>
              ) : (
                <StatusDot tone="amber" className="text-[0.84rem]">
                  {pending} {t('update')}{pending === 1 ? '' : 's'} {t('available')}{s.updates.security ? t(' ({security} security)', { security: s.updates.security }) : ''}
                </StatusDot>
              )}
            </p>
          </div>
        </div>
        <div className="border-l border-line-soft pl-[0.8rem]">
          <Row k="Hostname">
            <span className="truncate">{s?.hostname ?? '—'}</span>
            <Btn size="xs" disabled={!canManage} onClick={onEditHostname}>
              {t('Edit')}
            </Btn>
          </Row>
          <Row k="Architecture">{s?.arch ?? '—'}</Row>
          <Row k="Kernel Version">{s?.kernel ?? '—'}</Row>
          <Row k="Uptime">{s ? uptime(s.uptimeSeconds) : '—'}</Row>
          <Row k="System UUID">
            <span className="truncate font-mono text-[0.74rem]">{s?.machineId ? maskId(s.machineId) : '—'}</span>
            {s?.machineId && (
              <button
                type="button"
                aria-label={t('Copy system UUID')}
                onClick={() => {
                  void navigator.clipboard?.writeText(s.machineId!);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-brand-2 hover:text-white"
              >
                {copied ? <Check className="h-[0.9rem] w-[0.9rem] text-green" /> : <Copy className="h-[0.9rem] w-[0.9rem]" />}
              </button>
            )}
          </Row>
          <Row k="Boot Mode">{s ? (s.bootMode === 'uefi' ? 'UEFI' : t('Legacy BIOS')) : '—'}</Row>
          <Row k="Secure Boot">{!s ? '—' : s.secureBoot == null ? <span className="text-ink-2">{t('Unknown')}</span> : <StatusDot tone={s.secureBoot ? 'green' : 'amber'}>{s.secureBoot ? t('Enabled') : t('Disabled')}</StatusDot>}</Row>
        </div>
      </div>
    </Panel>
  );
}
