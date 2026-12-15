// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbActivity } from '@servix/types';
import { FilePen, FilePlus2, FileX2, FolderPlus, KeyRound, Replace, Settings2 } from 'lucide-react';
import { useNow } from '@/lib/use-now';
import { t } from '@/lib/i18n';

export const ACTION_ICON = {
  created: [FilePlus2, 'text-green'],
  folder: [FolderPlus, 'text-green'],
  modified: [FilePen, 'text-link'],
  deleted: [FileX2, 'text-red'],
  renamed: [Replace, 'text-amber'],
  permissions: [KeyRound, 'text-ink'],
  other: [Settings2, 'text-ink'],
} as const;

export const clock = (iso: string, now: Date | null) => (now ? new Date(iso).toLocaleTimeString(undefined, { hour12: false }) : '');

/** Share-relative path: /mnt/user/public/report.pdf → /public/report.pdf */
export const shortPath = (p: string) => p.replace(/^\/mnt\/user/, '').replace(/^\/(srv|data|media)/, '');

/** Latest file activity on audited shares. */
export function RecentActivityCard({ items, onViewAll, max = 4 }: { items: SmbActivity[]; onViewAll: () => void; max?: number }) {
  const now = useNow();
  const th = 'pb-[0.3rem] text-left text-[0.76rem] font-normal text-ink';
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.85rem] pt-[0.7rem] pb-[0.4rem]">
      <header className="flex items-center">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Recent Activity')}</h2>
        <button type="button" onClick={onViewAll} className="ml-auto text-[0.82rem] text-link hover:underline">
          {t('View All')}
        </button>
      </header>
      <table className="mt-[0.45rem] w-full table-fixed text-[0.8rem]">
        <colgroup>
          <col className="w-[4.6rem]" />
          <col className="w-[6.2rem]" />
          <col className="w-[8.8rem]" />
          <col />
          <col className="w-[6.4rem]" />
        </colgroup>
        <thead>
          <tr className="border-b border-line">
            <th className={th}>{t('Time')}</th>
            <th className={th}>{t('User')}</th>
            <th className={th}>{t('Action')}</th>
            <th className={th}>{t('File / Folder')}</th>
            <th className={th}>{t('IP Address')}</th>
          </tr>
        </thead>
        <tbody>
          {!items.length && (
            <tr>
              <td colSpan={5} className="py-[0.5rem] text-ink-2">
                {t('No file activity yet. Activity is logged on shares with “Activity log” on.')}
              </td>
            </tr>
          )}
          {items.slice(0, max).map((a, i) => {
            const [Icon, tone] = ACTION_ICON[a.action];
            return (
              <tr key={`${a.at}${i}`} className="h-[1.45rem]">
                <td className="text-white">{clock(a.at, now)}</td>
                <td className="truncate text-white">
                  <span className="flex items-center gap-[0.35rem]">
                    <Icon className={`h-[0.85rem] w-[0.85rem] shrink-0 ${tone}`} /> <span className="truncate">{a.user}</span>
                  </span>
                </td>
                <td className="truncate text-white">{a.label}</td>
                <td className="truncate text-white" title={a.path}>
                  {shortPath(a.path)}
                </td>
                <td className="truncate text-white">{a.ip}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
