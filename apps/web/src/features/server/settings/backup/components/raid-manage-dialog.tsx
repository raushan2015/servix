// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { HostTask } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { HostTaskDialog } from '@/features/server/settings/components/host-task-dialog';
import { TextViewerDialog } from '@/features/server/settings/components/text-viewer-dialog';
import { invalidateBtrfs, invalidateLvm, invalidateZfs } from '../api/invalidate';
import { useRaidOverview } from '../api/queries';
import { BtrfsPanel } from './btrfs-panel';
import { LvmPanel } from './lvm-panel';
import { RaidMdadmPanel } from './raid-mdadm-panel';
import { SnapshotSchedulesPanel } from './snapshot-schedules-panel';
import { ZfsPanel } from './zfs-panel';
import { t as tr } from '@/lib/i18n';

const TABS = [
  { key: 'mdadm', get label() { return tr('RAID arrays'); } },
  { key: 'zfs', get label() { return tr('ZFS pools'); } },
  { key: 'btrfs', get label() { return tr('Btrfs volumes'); } },
  { key: 'lvm', label: 'LVM' },
  { key: 'snapshots', get label() { return tr('Scheduled snapshots'); } },
] as const;
type Tab = (typeof TABS)[number]['key'];

/** "Manage RAID": mdadm arrays, ZFS pools, Btrfs volumes and LVM — build, repair, grow, check and delete — and their scheduled snapshots. */
export function RaidManageDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('mdadm');
  const [report, setReport] = useState(false);
  const [task, setTask] = useState<HostTask | null>(null);
  const raid = useRaidOverview(report);

  if (report) return <TextViewerDialog title={tr('RAID arrays and pools')} subtitle={tr('As the server reports them: mdadm arrays, ZFS pools and multi-device Btrfs volumes.')} fileName="raid-status.txt" text={raid.data?.text} loading={raid.isLoading} onClose={() => setReport(false)} />;
  if (task)
    return (
      <HostTaskDialog
        title={task.title}
        taskId={task.id}
        onDone={() => {
          invalidateZfs(qc);
          invalidateBtrfs(qc);
          invalidateLvm(qc);
        }}
        onClose={() => setTask(null)}
      />
    );

  return (
    <Dialog
      title={tr('Manage RAID')}
      subtitle={tr('Drives joined for safety or space: software RAID arrays, ZFS pools, Btrfs volumes and LVM volume groups.')}
      width="56rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[0.5rem]">
          <Btn onClick={() => setReport(true)}>{tr('Server report')}</Btn>
          <Btn onClick={onClose}>{tr('Close')}</Btn>
        </div>
      }
    >
      <div role="tablist" className="mb-[0.8rem] flex gap-[0.4rem] border-b border-line pb-[0.6rem]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={t.key === tab}
            onClick={() => setTab(t.key)}
            className={`h-[1.9rem] rounded-[0.35rem] border px-[0.8rem] text-[0.76rem] font-medium transition-colors ${t.key === tab ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white/5 text-ink-2 hover:text-white'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="min-h-[18rem]">
        {tab === 'mdadm' && <RaidMdadmPanel onTask={setTask} />}
        {tab === 'zfs' && <ZfsPanel onTask={setTask} />}
        {tab === 'btrfs' && <BtrfsPanel onTask={setTask} />}
        {tab === 'lvm' && <LvmPanel onTask={setTask} />}
        {tab === 'snapshots' && <SnapshotSchedulesPanel />}
      </div>
    </Dialog>
  );
}
