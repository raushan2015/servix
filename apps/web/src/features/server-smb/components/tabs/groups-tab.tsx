// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbGroup, SmbShare } from '@servix/types';
import { Trash2, UsersRound } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Groups used for share access, with the shares that name them. */
export function GroupsTab({ groups, shares, loading, onAdd, onEdit, onDelete }: { groups: SmbGroup[]; shares: SmbShare[]; loading: boolean; onAdd: () => void; onEdit: (g: SmbGroup) => void; onDelete: (g: SmbGroup) => void }) {
  const th = 'px-[0.6rem] pb-[0.5rem] text-left text-[0.8rem] font-normal text-ink';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center px-[0.95rem] pb-[0.5rem]">
        <p className="text-[0.8rem] text-ink-2">{t('Give several people the same access at once.')}</p>
        <button type="button" onClick={onAdd} className="ml-auto flex h-[2.1rem] items-center gap-[0.45rem] rounded-[0.4rem] bg-brand-deep px-[0.9rem] text-[0.82rem] text-white hover:bg-brand">
          <UsersRound className="h-[0.95rem] w-[0.95rem]" /> {t('Add Group')}
        </button>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed text-[0.82rem]">
          <thead className="sticky top-0 bg-panel">
            <tr className="border-b border-line">
              <th className={`${th} w-[10rem] pl-[0.95rem]`}>{t('Group')}</th>
              <th className={th}>{t('Members')}</th>
              <th className={th}>{t('Used by shares')}</th>
              <th className={`${th} w-[10rem]`}>{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && !groups.length && (
              <tr>
                <td colSpan={4} className="px-[0.95rem] py-[1rem] text-ink-2">
                  {t('Loading…')}
                </td>
              </tr>
            )}
            {!loading && !groups.length && (
              <tr>
                <td colSpan={4} className="px-[0.95rem] py-[1rem] text-ink-2">
                  {t('No groups yet.')}
                </td>
              </tr>
            )}
            {groups.map((g) => {
              const used = shares.filter((s) => s.grants.some((x) => x.kind === 'group' && x.name === g.name && x.level !== 'none')).map((s) => s.name);
              return (
                <tr key={g.name} className="h-[2.4rem] border-b border-line/60">
                  <td className="truncate pl-[0.95rem] font-medium text-white">{g.name}</td>
                  <td className="truncate px-[0.6rem] text-ink">{g.members.join(', ') || '—'}</td>
                  <td className="truncate px-[0.6rem] text-ink">{used.join(', ') || '—'}</td>
                  <td className="px-[0.6rem]">
                    <span className="flex items-center gap-[0.35rem]">
                      <button type="button" onClick={() => onEdit(g)} className="rounded-[0.3rem] border border-line-strong px-[0.5rem] py-[0.1rem] text-[0.76rem] text-ink hover:border-brand/60">
                        {t('Members')}
                      </button>
                      <button type="button" aria-label={t('Delete {name}', { name: g.name })} disabled={!g.managed} title={g.managed ? t('Delete group') : t('System group — not deleted here')} onClick={() => onDelete(g)} className="rounded-[0.3rem] p-[0.3rem] text-red hover:bg-red/15 disabled:opacity-30">
                        <Trash2 className="h-[0.9rem] w-[0.9rem]" />
                      </button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
