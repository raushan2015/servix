// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbUser } from '@servix/types';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import { LEVEL_LABEL } from '../../smb-format';
import { t } from '@/lib/i18n';

/** Samba users: who they are, their groups, what they can open. */
export function UsersTab({ users, loading, onAdd, onEdit, onToggle, onDelete }: { users: SmbUser[]; loading: boolean; onAdd: () => void; onEdit: (u: SmbUser) => void; onToggle: (u: SmbUser) => void; onDelete: (u: SmbUser) => void }) {
  const th = 'px-[0.6rem] pb-[0.5rem] text-left text-[0.8rem] font-normal text-ink';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center px-[0.95rem] pb-[0.5rem]">
        <p className="text-[0.8rem] text-ink-2">{t('People who sign in to shares with a username and password.')}</p>
        <button type="button" onClick={onAdd} className="ml-auto flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] bg-brand-deep px-[0.9rem] text-[0.82rem] text-white hover:bg-brand">
          <UserPlus className="h-[0.95rem] w-[0.95rem]" /> {t('Add User')}
        </button>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-[0.82rem]">
          <colgroup>
            <col className="w-[9rem]" />
            <col className="w-[9rem]" />
            <col className="w-[6rem]" />
            <col className="w-[9rem]" />
            <col />
            <col className="w-[9.5rem]" />
          </colgroup>
          <thead className="sticky top-0 bg-panel">
            <tr className="border-b border-line">
              <th className={`${th} pl-[0.95rem]`}>{t('Username')}</th>
              <th className={th}>{t('Full name')}</th>
              <th className={th}>{t('Status')}</th>
              <th className={th}>{t('Groups')}</th>
              <th className={th}>{t('Shares')}</th>
              <th className={th}>{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && !users.length && (
              <tr>
                <td colSpan={6} className="px-[0.95rem] py-[1rem] text-ink-2">
                  {t('Loading…')}
                </td>
              </tr>
            )}
            {!loading && !users.length && (
              <tr>
                <td colSpan={6} className="px-[0.95rem] py-[1rem] text-ink-2">
                  {t('No Samba users yet — shares open to guests work without one.')}
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.name} className="h-[2.4rem] border-b border-line/60">
                <td className="truncate pl-[0.95rem] font-medium text-white">{u.name}</td>
                <td className="truncate px-[0.6rem] text-ink">{u.fullName || '—'}</td>
                <td className="px-[0.6rem]">
                  <span className={u.enabled ? 'text-green' : 'text-red'}>{u.enabled ? t('Enabled') : t('Disabled')}</span>
                </td>
                <td className="truncate px-[0.6rem] text-ink">{u.groups.join(', ') || '—'}</td>
                <td className="truncate px-[0.6rem] text-ink" title={u.access.map((a) => `${a.share}: ${LEVEL_LABEL[a.level]}`).join('\n')}>
                  {u.access.map((a) => `${a.share} (${a.level === 'full' ? 'full' : a.level === 'write' ? 'rw' : 'ro'})`).join(', ') || t('No shares')}
                </td>
                <td className="px-[0.6rem]">
                  <span className="flex items-center gap-[0.35rem]">
                    <button type="button" aria-label={t('Edit {name}', { name: u.name })} onClick={() => onEdit(u)} className="rounded-[0.3rem] p-[0.3rem] text-ink hover:bg-white/10">
                      <Pencil className="h-[0.9rem] w-[0.9rem]" />
                    </button>
                    <button type="button" onClick={() => onToggle(u)} className="rounded-[0.3rem] border border-line-strong px-[0.5rem] py-[0.1rem] text-[0.76rem] text-ink hover:border-brand/60">
                      {u.enabled ? t('Disable') : t('Enable')}
                    </button>
                    <button type="button" aria-label={t('Delete {name}', { name: u.name })} onClick={() => onDelete(u)} className="rounded-[0.3rem] p-[0.3rem] text-red hover:bg-red/15">
                      <Trash2 className="h-[0.9rem] w-[0.9rem]" />
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
