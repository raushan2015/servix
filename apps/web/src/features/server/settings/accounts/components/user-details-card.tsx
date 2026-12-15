// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostUser } from '@servix/types';
import { Ban, KeyRound, Pencil, Power, User } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Badge, StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { UserAvatar } from './user-avatar';
import { t } from '@/lib/i18n';

const dt = (iso: string | null) => (iso ? `${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${new Date(iso).toLocaleTimeString('en-GB')}` : '—');
const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

/** User Details: the selected account and its main actions. */
export function UserDetailsCard({ u, canManage, onEdit, onPassword, onToggle }: { u: HostUser | undefined; canManage: boolean; onEdit: () => void; onPassword: () => void; onToggle: () => void }) {
  const cells: [string, string][] = u
    ? [
        ['Full Name', u.fullName || '—'],
        ['User ID (UID)', String(u.uid)],
        ['Primary Group', u.primaryGroup ? `${u.primaryGroup} (${u.gid})` : String(u.gid)],
        ['Home Directory', u.home],
        ['Login Shell', u.shell],
        ['Last Login', dt(u.lastLogin)],
        ['Account Created', d(u.createdAt)],
        ['Sudo Access', u.sudo ? 'Yes' : 'No'],
        ['Password', u.noPassword ? 'None (key login only)' : u.mustChange ? 'Must change at next login' : u.passwordMaxDays ? `Expires every ${u.passwordMaxDays} days` : 'Never expires'],
      ]
    : [];
  return (
    <Panel icon={User} title={t('User Details')} subtitle={t('View and modify user settings, permissions and access.')} tight className="h-[19.3rem] shrink-0">
      {!u ? (
        <p className="p-[1rem] text-[0.78rem] text-muted">{t('Select a user.')}</p>
      ) : (
        <div className="flex flex-1 flex-col px-[0.7rem] pt-[0.55rem] pb-[0.7rem]">
          <div className="flex items-center gap-[0.8rem] rounded-[0.4rem] border border-line px-[0.7rem] py-[0.5rem]">
            <UserAvatar name={u.name} size="lg" />
            <span className="truncate text-[1rem] font-semibold text-white">{u.name}</span>
            {u.system ? <Badge tone="red" solid>{t('System User')}</Badge> : <Badge tone="blue">{t('Regular User')}</Badge>}
            <span className="flex-1" />
            <StatusDot tone={u.locked ? 'red' : u.loginShell ? 'green' : 'gray'}>{u.locked ? t('Disabled') : u.loginShell ? t('Active') : t('Inactive')}</StatusDot>
          </div>
          <dl className="mt-[0.6rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-[0.6rem] gap-y-[0.45rem] text-[0.72rem]">
            {cells.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-ink-2">{k}</dt>
                <dd className={`truncate ${k === 'Sudo Access' && u.sudo ? 'text-green' : 'text-white'}`} title={v}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-auto grid grid-cols-[6.3rem_8.6rem_minmax(0,1fr)] gap-[0.55rem] pt-[0.6rem]">
            <Btn size="md" variant="primary" disabled={!canManage} onClick={onEdit} icon={<Pencil className="h-[0.9rem] w-[0.9rem]" />}>
              {t('Edit User')}
            </Btn>
            <Btn size="md" variant="primary" disabled={!canManage} onClick={onPassword} icon={<KeyRound className="h-[0.9rem] w-[0.9rem]" />}>
              {t('Change Password')}
            </Btn>
            {u.locked ? (
              <Btn size="md" variant="success" disabled={!canManage || u.uid === 0} onClick={onToggle} icon={<Power className="h-[0.9rem] w-[0.9rem]" />}>
                {t('Enable User')}
              </Btn>
            ) : (
              <Btn size="md" variant="danger" disabled={!canManage || u.uid === 0} onClick={onToggle} icon={<Ban className="h-[0.9rem] w-[0.9rem]" />}>
                {t('Disable User')}
              </Btn>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
