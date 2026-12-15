// Author: RAUSHAN KUMAR CHAUDHARY
import { Download, MonitorSmartphone, Settings, ShieldCheck, Upload, UserPlus, UsersRound, type LucideIcon } from 'lucide-react';
import { Panel } from '../../components/panel';
import { t, tk } from '@/lib/i18n';

export type AccountAction = 'user' | 'group' | 'sudo' | 'import' | 'sessions' | 'export';
const TILES: [AccountAction, string, LucideIcon, boolean][] = [
  ['user', tk('Create New User'), UserPlus, true],
  ['group', tk('Create New Group'), UsersRound, true],
  ['sudo', tk('Manage Sudo Access'), ShieldCheck, true],
  ['import', tk('Import Users (CSV)'), Upload, true],
  ['sessions', tk('View Login Sessions'), MonitorSmartphone, false],
  ['export', tk('Export User List'), Download, false],
];

/** User Management Actions: shortcuts. Import needs server:manage; viewing and export don't. */
export function UserActionsCard({ canManage, onAction }: { canManage: boolean; onAction: (a: AccountAction) => void }) {
  return (
    <Panel icon={Settings} title={t('User Management Actions')} subtitle={t('Common user management tasks.')} tight className="min-h-0 flex-1">
      <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.45rem] px-[0.55rem] pt-[0.5rem] pb-[0.55rem]">
        {TILES.map(([a, label, Icon, manage]) => (
          <button key={a} type="button" disabled={manage && !canManage} onClick={() => onAction(a)} className="flex items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.55rem] text-left text-[0.72rem] leading-[0.95rem] text-white hover:border-brand/60 disabled:cursor-not-allowed disabled:opacity-45">
            <Icon className="h-[1.3rem] w-[1.3rem] shrink-0" strokeWidth={1.8} />
            {t(label)}
          </button>
        ))}
      </div>
    </Panel>
  );
}
