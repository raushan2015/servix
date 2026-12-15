// Author: RAUSHAN KUMAR CHAUDHARY
import { Download, GitFork, Search, ShieldX, SquareX, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export type QuickAction = 'find' | 'kill-name' | 'kill-pid' | 'tree' | 'export';

function Tile({ icon, children, onClick, danger, disabled }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={`flex h-[2.8rem] items-center justify-center gap-[0.4rem] rounded-[0.4rem] border px-[0.3rem] text-left whitespace-nowrap text-[0.72rem] leading-[0.85rem] text-white disabled:opacity-45 ${danger ? 'border-red/60 bg-[#4a1020] hover:bg-[#5e1428]' : 'border-line-strong bg-[#071d39] hover:border-brand/60'}`}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

export function QuickProcessActions({ canManage, onAction }: { canManage: boolean; onAction: (a: QuickAction) => void }) {
  const i = 'h-[1rem] w-[1rem] shrink-0';
  return (
    <Panel icon={Settings} title={t('Quick Process Actions')} subtitle={t('Common process management tasks.')} compact>
      <div className="mx-[0.6rem] mt-[0.6rem] grid grid-cols-1 lg:grid-cols-[1.35fr_1fr_0.9fr] gap-[0.4rem]">
        <Tile icon={<Search className={i} />} onClick={() => onAction('find')}>
          {t('Find Process')}
        </Tile>
        <Tile icon={<ShieldX className={i} />} disabled={!canManage} onClick={() => onAction('kill-name')}>
          {t('Kill')}
          <br />
          {t('by Name')}
        </Tile>
        <Tile icon={<SquareX className={i} />} danger disabled={!canManage} onClick={() => onAction('kill-pid')}>
          {t('Kill')}
          <br />
          {t('by PID')}
        </Tile>
      </div>
      <div className="mx-[0.6rem] mt-[0.45rem] mb-[0.55rem] grid grid-cols-2 gap-[0.45rem]">
        <Tile icon={<GitFork className={i} />} onClick={() => onAction('tree')}>
          {t('Show Tree')}
        </Tile>
        <Tile icon={<Download className={i} />} onClick={() => onAction('export')}>
          {t('Export List')}
        </Tile>
      </div>
    </Panel>
  );
}
