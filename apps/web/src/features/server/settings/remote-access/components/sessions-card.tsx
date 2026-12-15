// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshSession } from '@servix/types';
import { CircleStop, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { duration } from '../../settings-format';
import { t } from '@/lib/i18n';

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

/** Active SSH Sessions with Terminate. `now` keeps server and browser rendering in step. */
export function SessionsCard({ sessions, now, canManage, refreshing, onRefresh, onTerminate }: { sessions: SshSession[]; now: number; canManage: boolean; refreshing: boolean; onRefresh: () => void; onTerminate: (s: SshSession) => void }) {
  return (
    <Panel
      icon={SlidersHorizontal}
      title={t('Active SSH Sessions')}
      subtitle={t('Currently active SSH connections.')}
      tight
      className="lg:col-start-1 lg:row-start-1"
      actions={
        <Btn onClick={onRefresh} icon={<RefreshCw className={`h-[0.85rem] w-[0.85rem] ${refreshing ? 'animate-spin' : ''}`} />}>
          {t('Refresh')}
        </Btn>
      }
    >
      <div className="mx-[0.45rem] mt-[0.45rem] mb-[0.45rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
        <table className="w-full table-fixed text-left text-[0.72rem]">
          <colgroup>
            <col className="w-[4.4rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[5.4rem]" />
            <col className="w-[3.9rem]" />
            <col className="w-[5.3rem]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
            <tr className="h-[1.7rem]">
              <th className="pl-[0.6rem] font-normal">{t('User')}</th>
              <th className="font-normal">{t('IP Address')}</th>
              <th className="font-normal">{t('Login Time')}</th>
              <th className="font-normal">{t('Duration')}</th>
              <th className="font-normal">{t('Client')}</th>
              <th className="pr-[0.5rem] font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.pid} className="h-[1.95rem] border-t border-line text-ink">
                <td className="truncate pl-[0.6rem] text-white">{s.user}</td>
                <td className="truncate" title={s.port ? `${s.ip}:${s.port}` : undefined}>
                  {s.ip ?? '-'}
                </td>
                <td className="truncate">{when(s.startedAt)}</td>
                <td>{duration(Math.max(0, Math.round((now - Date.parse(s.startedAt)) / 1000)))}</td>
                <td className="truncate" title={s.idleSec != null ? t('Idle {v1}', { v1: duration(s.idleSec) }) : undefined}>
                  {s.kind === 'shell' ? (s.tty ?? 'shell') : s.kind === 'sftp' ? 'SFTP' : 'command'}
                </td>
                <td className="pr-[0.5rem]">
                  <Btn size="xs" variant="danger" disabled={!canManage} onClick={() => onTerminate(s)} icon={<CircleStop className="h-[0.75rem] w-[0.75rem]" />}>
                    {t('Terminate')}
                  </Btn>
                </td>
              </tr>
            ))}
            {!sessions.length && (
              <tr>
                <td colSpan={6} className="py-[1rem] text-center text-muted">
                  {t('No one is logged in over SSH')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
