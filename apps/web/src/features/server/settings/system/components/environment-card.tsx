// Author: RAUSHAN KUMAR CHAUDHARY
import type { EnvVar } from '@servix/types';
import { Pencil, SquareTerminal } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

const SHOWN = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'SHELL', 'USER', 'TERM'];

/** A root login's key variables; Edit changes /etc/environment. */
export function EnvironmentCard({ login, canManage, error, onEdit, onViewAll }: { login?: EnvVar[]; canManage: boolean; error?: string; onEdit: () => void; onViewAll: () => void }) {
  const rows = login ? [...SHOWN.map((k) => login.find((v) => v.key === k) ?? { key: k, value: '—', masked: false }), ...login.filter((v) => !SHOWN.includes(v.key))].slice(0, 7) : [];
  return (
    <Panel
      icon={SquareTerminal}
      title={t('Environment Variables')} tight
     
      actions={
        <Btn size="sm" disabled={!canManage} onClick={onEdit} icon={<Pencil className="h-[0.8rem] w-[0.8rem]" />}>
          {t('Edit')}
        </Btn>
      }
    >
      <div className="mx-[0.8rem] mt-[0.3rem] mb-[0.5rem] flex min-h-0 flex-1 flex-col">
        <dl className="min-h-0 flex-1 overflow-hidden rounded-[0.35rem] border border-line-soft px-[0.5rem]">
          {!canManage && <p className="py-[0.6rem] text-[0.74rem] text-ink-2">{t('Only the server owner can see environment variables.')}</p>}
          {canManage && error && <p className="py-[0.6rem] text-[0.74rem] text-red">{error}</p>}
          {rows.map((v) => (
            <div key={v.key} className="grid h-[1.34rem] grid-cols-[6.4rem_minmax(0,1fr)] items-center border-b border-line-soft text-[0.74rem] last:border-0">
              <dt className="truncate text-white">{v.key}</dt>
              <dd className={`truncate ${v.masked ? 'text-ink-2' : 'text-white'}`} title={v.masked ? t('Hidden: looks like a secret') : v.value}>
                {v.value}
              </dd>
            </div>
          ))}
        </dl>
        <Btn size="sm" className="mt-[0.35rem] !h-[1.65rem] w-full" disabled={!canManage} onClick={onViewAll}>
          {t('View All Variables')}
        </Btn>
      </div>
    </Panel>
  );
}
