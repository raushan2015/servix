// Author: RAUSHAN KUMAR CHAUDHARY
import { ArrowUp, FileText, FileBarChart, Power, RefreshCw, Settings, SquarePen } from 'lucide-react';
import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

export type SystemAction = 'hostname' | 'reboot' | 'shutdown' | 'update' | 'logs' | 'report';

const TILES: { id: SystemAction; icon: ComponentType<LucideProps>; title: string; body: string; tone: string; owner: boolean }[] = [
  { id: 'hostname', icon: SquarePen, get title() { return t('Edit Hostname'); }, get body() { return t('Change server hostname'); }, tone: 'text-[#2b8dff]', owner: true },
  { id: 'reboot', icon: RefreshCw, get title() { return t('Reboot Server'); }, get body() { return t('Restart your server'); }, tone: 'text-green', owner: true },
  { id: 'shutdown', icon: Power, get title() { return t('Shutdown Server'); }, get body() { return t('Safely shutdown server'); }, tone: 'text-[#ff4d5e]', owner: true },
  { id: 'update', icon: ArrowUp, get title() { return t('Update System'); }, get body() { return t('Check and install updates'); }, tone: 'text-green', owner: true },
  { id: 'logs', icon: FileText, get title() { return t('View System Logs'); }, get body() { return t('Open system logs'); }, tone: 'text-[#2b8dff]', owner: false },
  { id: 'report', icon: FileBarChart, get title() { return t('Generate Report'); }, get body() { return t('Create system info report'); }, tone: 'text-[#2b8dff]', owner: false },
];

export function SystemActionsCard({ canManage, busy, onAction }: { canManage: boolean; busy: SystemAction | null; onAction: (a: SystemAction) => void }) {
  return (
    <Panel icon={Settings} title={t('System Actions')} tight>
      <div className="mx-[0.7rem] mt-[0.5rem] mb-[0.6rem] grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-[0.4rem]">
        {TILES.map(({ id, icon: Icon, title, body, tone, owner }) => (
          <button
            key={id}
            type="button"
            disabled={(owner && !canManage) || busy === id}
            onClick={() => onAction(id)}
            className={`flex items-start gap-[0.35rem] rounded-[0.45rem] border px-[0.4rem] pt-[0.5rem] text-left disabled:cursor-not-allowed disabled:opacity-50 ${id === 'shutdown' ? 'border-red/50 bg-[#3a0f1c] hover:bg-[#4a1424]' : 'border-line-strong bg-[#0a1f3b] hover:border-brand/60'}`}
          >
            <Icon className={`mt-[0.1rem] h-[1.3rem] w-[1.3rem] shrink-0 drop-shadow-[0_0_0.4rem_currentColor] ${tone}`} strokeWidth={2.2} />
            <span className="min-w-0">
              <span className="block truncate text-[0.72rem] font-medium text-white">{busy === id ? t('Working…') : title}</span>
              <span className="mt-[0.15rem] block text-[0.66rem] leading-[0.85rem] text-ink-2">{body}</span>
            </span>
          </button>
        ))}
      </div>
    </Panel>
  );
}
