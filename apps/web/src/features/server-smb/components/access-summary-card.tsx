// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbAccessLevel, SmbAccessSummary } from '@servix/types';
import { Pencil, UserRoundCheck, UserRoundPen, UserRoundSearch, UserRoundX } from 'lucide-react';
import { LEVEL_LABEL } from '../smb-format';
import { t } from '@/lib/i18n';

const STYLE: Record<SmbAccessLevel, [string, typeof UserRoundCheck]> = {
  full: ['bg-[#0f7a3c]', UserRoundCheck],
  write: ['bg-[#1c5fd6]', UserRoundPen],
  read: ['bg-[#c7700f]', UserRoundSearch],
  none: ['bg-[#c0283e]', UserRoundX],
};

const n = (v: number, one: string) => `${v} ${one}${v === 1 ? '' : 's'}`;

/** Users and groups per access level on the selected share; Manage opens the Permissions tab. */
export function AccessSummaryCard({ summary, onManage }: { summary?: SmbAccessSummary[]; onManage: () => void }) {
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.7rem] pb-[0.6rem]">
      <header className="flex items-center">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Access Summary')}</h2>
        <button type="button" onClick={onManage} className="ml-auto flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.6rem] text-[0.78rem] text-ink hover:border-brand/60">
          <Pencil className="h-[0.8rem] w-[0.8rem]" /> {t('Manage')}
        </button>
      </header>
      <ul className="mt-[0.45rem] flex-1 space-y-[0.35rem]">
        {(['full', 'write', 'read', 'none'] as const).map((level) => {
          const [bg, Icon] = STYLE[level];
          const row = summary?.find((s) => s.level === level);
          return (
            <li key={level} className="flex items-center gap-[0.7rem] text-[0.82rem]">
              <span className={`flex h-[1.7rem] w-[1.7rem] items-center justify-center rounded-[0.35rem] ${bg}`}>
                <Icon className="h-[1rem] w-[1rem] text-white" />
              </span>
              <span className="text-white">{LEVEL_LABEL[level]}</span>
              <span className="ml-auto text-ink">{row ? `${n(row.users, 'user')} / ${n(row.groups, 'group')}` : '—'}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
