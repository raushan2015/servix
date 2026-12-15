// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbActivity, SmbConnection } from '@servix/types';
import { Button } from '@servix/ui';
import { Dialog } from '@/components/form/dialog';
import { useNow } from '@/lib/use-now';
import { since } from '../active-connections-card';
import { ACTION_ICON, shortPath } from '../recent-activity-card';
import { t } from '@/lib/i18n';

const th = 'px-[0.5rem] pb-[0.4rem] text-left text-[0.76rem] font-normal text-ink-2';

/** Every live session (View All). */
export function ConnectionsDialog({ connections, onDisconnect, onClose }: { connections: SmbConnection[]; onDisconnect: (c: SmbConnection) => void; onClose: () => void }) {
  const now = useNow();
  return (
    <Dialog title={t('Active Connections ({length})', { length: connections.length })} width="52rem" onClose={onClose} footer={<Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">{t('Close')}</Button>}>
      <table className="w-full text-[0.82rem]">
        <thead>
          <tr className="border-b border-line">
            {['User', 'IP Address', 'Machine', 'Protocol', 'Shares', 'Open files', 'Connected', ''].map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {connections.map((c) => (
            <tr key={c.pid} className="border-b border-line/50">
              <td className="px-[0.5rem] py-[0.35rem] text-white">{c.user}</td>
              <td className="px-[0.5rem] text-ink">{c.ip}</td>
              <td className="px-[0.5rem] text-ink">{c.machine}</td>
              <td className="px-[0.5rem] text-ink">
                {c.protocol ?? '—'}
                {c.encrypted ? t(' · encrypted') : ''}
              </td>
              <td className="px-[0.5rem] text-ink">{c.shares.join(', ') || '—'}</td>
              <td className="px-[0.5rem] text-ink">{c.openFiles}</td>
              <td className="px-[0.5rem] text-ink">{since(c.connectedAt, now)}</td>
              <td className="px-[0.5rem]">
                <button type="button" onClick={() => onDisconnect(c)} className="rounded-[0.3rem] border border-red/50 bg-red/15 px-[0.55rem] py-[0.1rem] text-[0.76rem] text-red hover:bg-red/25">
                  {t('Disconnect')}
                </button>
              </td>
            </tr>
          ))}
          {!connections.length && (
            <tr>
              <td colSpan={8} className="px-[0.5rem] py-[0.6rem] text-ink-2">
                {t('No one is connected.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Dialog>
  );
}

/** File activity (View All). */
export function ActivityDialog({ items, onClose }: { items: SmbActivity[]; onClose: () => void }) {
  const now = useNow();
  return (
    <Dialog title={t('Recent Activity')} subtitle={t('From shares with the activity log on.')} width="52rem" onClose={onClose} footer={<Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">{t('Close')}</Button>}>
      <table className="w-full text-[0.82rem]">
        <thead>
          <tr className="border-b border-line">
            {['When', 'User', 'Action', 'Share', 'File / Folder', 'IP Address'].map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((a, i) => {
            const [Icon, tone] = ACTION_ICON[a.action];
            return (
              <tr key={`${a.at}${i}`} className="border-b border-line/50">
                <td className="px-[0.5rem] py-[0.35rem] whitespace-nowrap text-ink">{now ? new Date(a.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : ''}</td>
                <td className="px-[0.5rem] text-white">{a.user}</td>
                <td className="px-[0.5rem] text-white">
                  <span className="flex items-center gap-[0.35rem]">
                    <Icon className={`h-[0.85rem] w-[0.85rem] ${tone}`} /> {a.label}
                  </span>
                </td>
                <td className="px-[0.5rem] text-ink">{a.share}</td>
                <td className="max-w-[16rem] truncate px-[0.5rem] text-ink" title={a.path}>
                  {shortPath(a.path)}
                </td>
                <td className="px-[0.5rem] text-ink">{a.ip}</td>
              </tr>
            );
          })}
          {!items.length && (
            <tr>
              <td colSpan={6} className="px-[0.5rem] py-[0.6rem] text-ink-2">
                {t('No file activity yet.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Dialog>
  );
}
