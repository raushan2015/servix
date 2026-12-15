// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { useAuditLog } from '../api/queries';
import { t, tk } from '@/lib/i18n';

const CATS = [
  ['auth', tk('Authentication Logs')],
  ['sudo', tk('Sudo Logs')],
  ['fail2ban', tk('Fail2ban Logs')],
  ['firewall', tk('Firewall Logs')],
] as const;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(',', '') : '—');

/** Audit Logs: the latest security events of one kind. */
export function AuditLogsCard({ onFull }: { onFull: (category: string) => void }) {
  const [cat, setCat] = useState<string>('auth');
  const log = useAuditLog(cat);
  return (
    <Panel
      icon={FileText}
      title={t('Audit Logs')}
      subtitle={t('View security related logs.')}
      tight
      actions={
        <select aria-label={t('Log category')} value={cat} onChange={(e) => setCat(e.target.value)} className="h-[1.85rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.4rem] text-[0.72rem] text-white">
          {CATS.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </select>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.55rem] pt-[0.35rem] pb-[0.45rem]">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {(log.data ?? []).slice(0, 30).map((l, i) => (
            <div key={i} className="grid grid-cols-[6.4rem_minmax(0,1fr)] border-b border-line/50 py-[0.15rem] text-[0.68rem]">
              <span className="text-ink-2">{when(l.at)}</span>
              <span className="truncate text-ink" title={l.message}>
                {l.message}
              </span>
            </div>
          ))}
          {log.data && !log.data.length && <p className="py-[0.6rem] text-[0.72rem] text-muted">{t('No entries.')}</p>}
        </div>
        <div className="mt-[0.3rem] flex justify-end">
          <Btn size="xs" onClick={() => onFull(cat)}>
            {t('View Full Logs')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
