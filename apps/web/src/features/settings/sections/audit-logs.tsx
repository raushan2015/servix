// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useAuditLogs } from '../api/queries';
import { SectionCard } from './section-card';
import { t, tk } from '@/lib/i18n';

const FILTERS: [string, string][] = [
  ['', tk('All events')],
  ['user.', tk('Sign-ins & account')],
  ['api_key.', tk('API keys')],
  ['server.', tk('My Server')],
  ['chat.', tk('AI Chat')],
  ['security.', tk('Security')],
  ['organization.', tk('Organization')],
  ['settings.', tk('Settings')],
];

/** Audit log with cursor paging ("Load older"). */
export function AuditLogsSection() {
  const [action, setAction] = useState('');
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const { data, isFetching } = useAuditLogs({ ...(action && { action }), ...(cursor && { cursor }) });
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  return (
    <SectionCard
      title={t('Audit Log')}
      action={
        <select
          aria-label={t('Filter events')}
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setCursors([]);
          }}
          className="h-[2rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.6rem] text-[0.78rem] text-ink outline-none focus:border-brand"
        >
          {FILTERS.map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </select>
      }
    >
      <div className="scrollbar-thin max-h-[calc(100dvh-17rem)] overflow-y-auto">
        <table className="w-full text-left text-[0.8rem]">
          <thead className="sticky top-0 bg-panel text-[0.7rem] text-muted uppercase">
            <tr className="border-b border-line">
              <th className="py-[0.4rem] font-normal">{t('When')}</th>
              <th className="font-normal">{t('Event')}</th>
              <th className="font-normal">{t('Actor')}</th>
              <th className="font-normal">{t('IP address')}</th>
              <th className="font-normal">{t('Details')}</th>
            </tr>
          </thead>
          <tbody>
            {data?.data.map((r) => (
              <tr key={r.id} className="border-b border-line-soft align-top">
                <td className="py-[0.45rem] whitespace-nowrap text-ink-2">{fmt.format(new Date(r.createdAt))}</td>
                <td className="font-mono text-[0.74rem] text-ink">{r.action}</td>
                <td className="text-ink">{r.actor}</td>
                <td className="font-mono text-[0.72rem] text-ink-2">{r.ipAddress ?? '—'}</td>
                <td className="max-w-[24rem] truncate font-mono text-[0.68rem] text-ink-2" title={JSON.stringify(r.metadata)}>
                  {r.metadata ? Object.entries(r.metadata).filter(([k]) => k !== 'userId').map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join('  ') : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.data.length === 0 && <p className="py-[1.5rem] text-center text-ink-2">{t('No events.')}</p>}
      </div>
      <div className="mt-[0.7rem] flex justify-end gap-[0.6rem]">
        {cursors.length > 0 && (
          <button type="button" onClick={() => setCursors(cursors.slice(0, -1))} className="h-[2rem] rounded-[0.35rem] border border-line-strong px-[0.9rem] text-[0.78rem] text-ink hover:border-brand/60">
            {t('Newer')}
          </button>
        )}
        {data?.nextCursor && (
          <button type="button" disabled={isFetching} onClick={() => setCursors([...cursors, data.nextCursor!])} className="h-[2rem] rounded-[0.35rem] border border-line-strong px-[0.9rem] text-[0.78rem] text-ink hover:border-brand/60">
            {t('Older')}
          </button>
        )}
      </div>
    </SectionCard>
  );
}
