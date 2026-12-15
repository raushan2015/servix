// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Calendar } from 'lucide-react';
import Link from 'next/link';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import type { DnsLogEntry } from '@servix/types';
import { t } from '@/lib/i18n';

export function DnsQueryLogs({ logs, queryLogging }: { logs: DnsLogEntry[]; queryLogging?: boolean }) {
  return (
    <Panel
      title={t('DNS Query Logs')}
      subtitle={t('Recent DNS queries and resolution results.')}
      icon={Calendar}
      className="min-h-0 flex-1"
      actions={
        <Link href="/server/settings/logs" className="inline-flex h-[1.85rem] items-center rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.7rem] text-[0.74rem] font-medium text-ink hover:border-brand/60">
          {t('View Full Logs')}
        </Link>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-[0.8rem] pb-[0.8rem]">
        <div className="min-h-0 flex-1 overflow-y-auto rounded-[0.4rem] border border-line">
          <table className="w-full text-left text-[0.8rem]">
            <thead className="sticky top-0 bg-[#0a1e3d] text-ink-2">
              <tr className="h-[2rem]">
                <th className="pl-[0.8rem] font-normal">{t('Time')}</th>
                <th className="font-normal">{t('Query')}</th>
                <th className="font-normal">{t('Type')}</th>
                <th className="font-normal">{t('Result')}</th>
                <th className="font-normal">{t('Response Time')}</th>
                <th className="font-normal">{t('Source')}</th>
              </tr>
            </thead>
            <tbody>
              {logs.length ? (
                logs.map((l, i) => (
                  <tr key={i} className="h-[2.2rem] border-t border-line text-ink hover:bg-white/5">
                    <td className="pl-[0.8rem] whitespace-nowrap">{new Date(l.time).toLocaleTimeString()}</td>
                    <td className="text-white">{l.query}</td>
                    <td>{l.type}</td>
                    <td>
                      <StatusDot tone="green">{l.result}</StatusDot>
                    </td>
                    <td>{l.responseTime}</td>
                    <td>{l.source}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-[1rem] text-center text-muted">
                    {queryLogging === false
                      ? t('Query logging is not enabled on this server’s resolver (dnsmasq/unbound log-queries, or systemd-resolved debug).')
                      : t('No query logs found.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}
