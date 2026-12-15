// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshUser } from '@servix/types';
import { Plus, Users, X } from 'lucide-react';
import { Btn } from '../../components/btn';
import { IconTile } from '../../components/icon-tile';
import { StatusDot } from '../../components/status-dot';
import { SshUserRowMenu, type SshUserAction } from './ssh-user-row-menu';
import { t } from '@/lib/i18n';

/**
 * SSH Users: who can log in. The card wraps under Connection Information
 * (My-server-Settings-Remote-Access.png): the header stays in the middle
 * column, the table runs full width below.
 */
export function SshUsersCard({ users, canManage, headerWidth, onAdd, onAction }: { users: SshUser[]; canManage: boolean; headerWidth: string; onAdd: () => void; onAction: (u: SshUser, a: SshUserAction) => void }) {
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-2 flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-panel">
      <header className="flex h-[3.4rem] shrink-0 items-center gap-[0.7rem] px-[0.7rem]" style={{ width: headerWidth }}>
        <IconTile icon={Users} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[0.95rem] font-semibold text-white">{t('SSH Users')}</h2>
          <p className="truncate text-[0.66rem] text-ink-2">{t('Manage users who can access via SSH.')}</p>
        </div>
        <Btn variant="primary" disabled={!canManage} onClick={onAdd} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
          {t('Add User')}
        </Btn>
      </header>
      <div className="mx-[0.45rem] mt-[0.4rem] mb-[0.45rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
        <table className="w-full table-fixed text-left text-[0.74rem]">
          <colgroup>
            <col className="w-[6.8rem]" />
            <col className="w-[6.9rem]" />
            <col className="w-[7.6rem]" />
            <col className="w-[9.2rem]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
            <tr className="h-[1.65rem]">
              <th className="pl-[0.6rem] font-normal">{t('Username')}</th>
              <th className="font-normal">{t('Groups')}</th>
              <th className="font-normal">{t('Shell')}</th>
              <th className="font-normal">{t('SSH Access')}</th>
              <th className="pr-[0.6rem] font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.name} className="h-[1.6rem] border-t border-line text-ink">
                <td className="truncate pl-[0.6rem] text-white">{u.name}</td>
                <td className="truncate" title={u.groups.join(', ')}>
                  {u.groups.find((g) => g === 'sudo' || g === 'wheel' || g === 'sftponly') ?? u.groups[0] ?? '-'}
                </td>
                <td className="truncate" title={u.shell}>
                  {u.shell}
                </td>
                <td className="truncate" title={u.reason ?? undefined}>
                  {u.access === 'disabled' ? (
                    <span className="inline-flex items-center gap-[0.3rem] text-red">
                      <X className="h-[0.85rem] w-[0.85rem]" />
                      {t('Disabled')}
                    </span>
                  ) : (
                    <StatusDot tone="green">{u.access === 'sftp' ? t('SFTP Only') : t('Enabled')}</StatusDot>
                  )}
                </td>
                <td className="pr-[0.6rem]">
                  <SshUserRowMenu u={u} canManage={canManage} onAction={(a) => onAction(u, a)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
