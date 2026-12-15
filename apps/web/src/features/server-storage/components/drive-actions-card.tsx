// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageDrive } from '@servix/types';
import { Activity, ArchiveRestore, Eraser, Gauge, HardDriveDownload, HardDriveUpload, ListChecks, SquarePlus, SquareX, type LucideIcon } from 'lucide-react';
import { Panel } from './panel';
import { t } from '@/lib/i18n';

export type DriveTileAction = 'mount' | 'unmount' | 'format' | 'create' | 'delete' | 'check' | 'smart' | 'benchmark' | 'wipe';

const TILES: [DriveTileAction, string, LucideIcon, 'primary' | 'plain' | 'danger'][] = [
  ['mount', 'Mount', HardDriveDownload, 'primary'],
  ['unmount', 'Unmount', HardDriveUpload, 'plain'],
  ['format', 'Format', ArchiveRestore, 'danger'],
  ['create', 'Create Partition', SquarePlus, 'plain'],
  ['delete', 'Delete Partition', SquareX, 'danger'],
  ['check', 'Check Disk', ListChecks, 'plain'],
  ['smart', 'SMART Info', Activity, 'plain'],
  ['benchmark', 'Benchmark', Gauge, 'plain'],
  ['wipe', 'Wipe Drive', Eraser, 'plain'],
];

const TONE = {
  primary: 'border-brand bg-brand-deep text-white hover:bg-brand',
  plain: 'border-line-strong bg-[#0b1d36] text-ink hover:border-brand/60',
  danger: 'border-red/50 bg-red/20 text-red hover:bg-red/30',
};

/** Nine shortcuts for the selected drive/partition; each explains itself when unavailable. */
export function DriveActionsCard({ drive, blocked, busy, onAction }: { drive: StorageDrive | null; blocked: (a: DriveTileAction) => string | null; busy: DriveTileAction | null; onAction: (a: DriveTileAction) => void }) {
  return (
    <Panel title={t('Drive Actions')}>
      <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.5rem] px-[0.7rem] pb-[0.7rem]">
        {TILES.map(([a, label, Icon, tone]) => {
          const why = drive ? blocked(a) : 'Select a drive';
          return (
            <button key={a} type="button" disabled={!!why || busy === a} title={why ?? undefined} onClick={() => onAction(a)} className={`flex flex-col items-center justify-center gap-[0.3rem] rounded-[0.4rem] border text-[0.76rem] disabled:cursor-not-allowed disabled:opacity-40 ${TONE[tone]}`}>
              <Icon className={`h-[1.1rem] w-[1.1rem] ${busy === a ? 'animate-pulse' : ''}`} />
              {busy === a ? t('Working…') : label}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
