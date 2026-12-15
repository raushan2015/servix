// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BenchmarkResult, ExecResult, StorageDrive, StorageDriveDetail, StoragePartition } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useBenchmarkDrive } from './api/actions/use-benchmark-drive';
import { useCheckFilesystem } from './api/actions/use-check-filesystem';
import { useDeletePartition } from './api/actions/use-delete-partition';
import { useRenameDrive } from './api/actions/use-rename-drive';
import { useRepairFilesystem } from './api/actions/use-repair-filesystem';
import { useRescanDrives } from './api/actions/use-rescan-drives';
import { useSetPartitionLabel } from './api/actions/use-set-partition-label';
import { useUnmountPartition } from './api/actions/use-unmount-partition';
import { useWipeDrive } from './api/actions/use-wipe-drive';
import { useDrive, useFsInfo, useMountContents, useStorageOverview } from './api/queries';
import { CreatePartitionDialog } from './components/dialogs/create-partition-dialog';
import { FormatDialog } from './components/dialogs/format-dialog';
import { MountDialog } from './components/dialogs/mount-dialog';
import { OutputDialog } from './components/dialogs/output-dialog';
import { SmartDialog } from './components/dialogs/smart-dialog';
import { TextDialog } from './components/dialogs/text-dialog';
import { DiskUsageCard } from './components/disk-usage-card';
import { DriveActionsCard, type DriveTileAction } from './components/drive-actions-card';
import { DriveDetailsCard } from './components/drive-details-card';
import { DrivesTable, type DriveAction } from './components/drives-table';
import { FsInfoCard } from './components/fs-info-card';
import { MountContentsCard } from './components/mount-contents-card';
import { blocked, PartitionsCard, type PartitionAction } from './components/partitions-card';
import { SmartCard } from './components/smart-card';
import { StorageHeader, type StorageMenuAction, type ViewOptions } from './components/storage-header';
import { EncryptedDrivesDialog } from './components/dialogs/encrypted-drives-dialog';
import { NetworkDrivesDialog } from './components/dialogs/network-drives-dialog';
import { NfsExportsDialog } from './components/dialogs/nfs-exports-dialog';
import { SwapDialog } from './components/dialogs/swap-dialog';
import { RaidManageDialog } from '@/features/server/settings/backup/components/raid-manage-dialog';
import { StorageStats } from './components/storage-stats';
import { useMe } from '@/features/profile/api/queries';
import { bytes, driveTitle, mountable } from './storage-format';
import { t } from '@/lib/i18n';

type Dialog =
  | { kind: 'mount'; initial?: string; drive?: string }
  | { kind: 'create'; disk?: string }
  | { kind: 'format'; device: string; whole: boolean; description: string }
  | { kind: 'label'; part: StoragePartition }
  | { kind: 'rename'; drive: StorageDrive }
  | { kind: 'smart' }
  | { kind: 'pools' }
  | { kind: 'network' }
  | { kind: 'nfs' }
  | { kind: 'encrypted' }
  | { kind: 'swap' }
  | { kind: 'output'; title: string; result?: ExecResult; bench?: BenchmarkResult; repair?: string }
  | { kind: 'confirm'; title: string; body: string; confirm: string; option?: string; run: (opt: boolean) => Promise<unknown> }
  | null;

/** The partition the page opens on: the root filesystem, else the first mounted one, else the first. */
const defaultPart = (d?: StorageDrive) => d?.partitions.find((p) => p.mountPoint === '/') ?? d?.partitions.find((p) => p.mountPoint && p.mountPoint !== 'swap') ?? d?.partitions[0];

/** My-server-Storage.png — ?drive= is the selected drive, ?part= the partition, ?dir= the folder in Mount Point Contents. */
export function StorageView() {
  const { activeId, isRemote } = useActiveServer();
  return <StorageViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function StorageViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const { hasScope } = useActiveServer();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && (!isRemote || hasScope('storage:manage'));
  const overview = useStorageOverview();
  const [view, setView] = useState<ViewOptions>({ images: true, free: true });
  const drives = (overview.data?.drives ?? []).filter((d) => view.images || d.kind !== 'virtual');
  const drive = drives.find((d) => d.name === params.get('drive')) ?? drives[0] ?? null;
  const detail = useDrive(drive?.name ?? null);
  const part = drive?.partitions.find((p) => p.path === params.get('part')) ?? defaultPart(drive ?? undefined) ?? null;
  const fs = useFsInfo(part?.fsType ? part.path : null);
  const mounted = drive?.partitions.filter((p) => p.mountPoint && p.mountPoint !== 'swap' && p.usedBytes != null) ?? [];
  const usage = mounted.find((p) => p.path === params.get('usage')) ?? mounted.find((p) => p.path === part?.path) ?? mounted[0] ?? null;
  const dir = params.get('dir') ?? '';
  const contentsMount = part?.mountPoint && part.mountPoint !== 'swap' ? part.mountPoint : null;
  const contents = useMountContents(contentsMount, dir);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<DriveTileAction | null>(null);

  const rescan = useRescanDrives();
  const unmount = useUnmountPartition();
  const del = useDeletePartition();
  const wipe = useWipeDrive();
  const label = useSetPartitionLabel();
  const rename = useRenameDrive();
  const check = useCheckFilesystem();
  const repair = useRepairFilesystem();
  const bench = useBenchmarkDrive();

  const nav = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k);
      else next.set(k, v);
    }
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const run = (p: Promise<unknown>) => p.catch((e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message));

  // Every unmounted filesystem the Mount dialog can offer (all drives).
  const candidates = drives.flatMap((d) => d.partitions.filter((p) => mountable(p) && !p.mountPoint));

  // ?action=scan|mount|partition|format (sidebar Quick Actions) opens once, then leaves the URL.
  const intent = params.get('action');
  const [handled, setHandled] = useState<string | null>(null);
  if (intent && intent !== handled && overview.data) {
    setHandled(intent);
    if (intent === 'scan') void run(rescan.mutateAsync());
    if (intent === 'mount') setDialog({ kind: 'mount', initial: part?.path });
    if (intent === 'partition') setDialog({ kind: 'create', disk: drive?.path });
    if (intent === 'format') {
      if (part && !blocked(part, 'format')) setDialog({ kind: 'format', device: part.path, whole: false, description: `${part.path} on ${drive ? driveTitle(drive) : ''}` });
      else setError(part ? t('{path}: {v2}. Pick another partition below, then Format.', { path: part.path, v2: blocked(part, 'format') }) : t('Select a partition to format.'));
    }
  } else if (!intent && handled) setHandled(null);
  useEffect(() => {
    if (!intent || !overview.data) return;
    const next = new URLSearchParams(params);
    next.delete('action');
    router.replace(`${pathname}?${next}`, { scroll: false });
  }, [intent, overview.data, params, pathname, router]);

  const confirmUnmount = (p: StoragePartition) =>
    setDialog({
      kind: 'confirm',
      title: t('Unmount {path}?', { path: p.path }),
      body: t('{mountPoint} will no longer be available. Anything using it (containers, shares, VMs) must be stopped first.', { mountPoint: p.mountPoint }),
      confirm: t('Unmount'),
      option: 'Also stop mounting it at boot (remove the Servix fstab line)',
      run: (forget) => unmount.mutateAsync({ device: p.path, forget }),
    });
  const confirmDelete = (p: StoragePartition) =>
    setDialog({
      kind: 'confirm',
      title: t('Delete partition {path}?', { path: p.path }),
      body: t('The {v1} partition{v2} and all data on it are erased. This cannot be undone.', { v1: bytes(p.sizeBytes), v2: p.label ? ` "${p.label}"` : '' }),
      confirm: t('Delete Partition'),
      run: async () => {
        await del.mutateAsync({ device: p.path });
        nav({ part: null, dir: null });
      },
    });
  const confirmWipe = (d: StorageDrive) =>
    setDialog({
      kind: 'confirm',
      title: t('Wipe {path}?', { path: d.path }),
      body: t('Every partition table, filesystem signature and partition on {v1} ({v2}) is erased. The data becomes unreachable. This cannot be undone.', { v1: driveTitle(d), v2: bytes(d.sizeBytes) }),
      confirm: t('Wipe Drive'),
      run: async () => {
        await wipe.mutateAsync({ disk: d.path });
        nav({ part: null, dir: null });
      },
    });
  const runCheck = async (p: StoragePartition) => {
    setBusy('check');
    try {
      const result = await check.mutateAsync({ device: p.path });
      setDialog({ kind: 'output', title: t('Check Disk — {path}', { path: p.path }), result, repair: p.path });
    } catch (e) {
      if (e instanceof Error) setError(e.message);
    } finally {
      setBusy(null);
    }
  };
  const runBench = async (d: StorageDrive) => {
    setBusy('benchmark');
    try {
      const b = await bench.mutateAsync({ disk: d.path });
      setDialog({ kind: 'output', title: t('Benchmark — {path}', { path: d.path }), bench: b });
    } catch (e) {
      if (e instanceof Error) setError(e.message);
    } finally {
      setBusy(null);
    }
  };
  const openSmart = (d: StorageDrive) => {
    if (d.name !== drive?.name) nav({ drive: d.name, part: null, dir: null, usage: null });
    setDialog({ kind: 'smart' });
  };
  const formatDrive = (d: StorageDrive) => setDialog({ kind: 'format', device: d.path, whole: true, description: t('{v1}, {v2} — a new GPT table with one partition.', { v1: driveTitle(d), v2: bytes(d.sizeBytes) }) });

  const onDriveAction = (d: StorageDrive, a: DriveAction) => {
    if (a === 'details') return nav({ drive: d.name, part: null, dir: null, usage: null });
    if (a === 'rename') return setDialog({ kind: 'rename', drive: d });
    if (a === 'mount') return setDialog({ kind: 'mount', initial: d.partitions.find((p) => mountable(p) && !p.mountPoint)?.path });
    if (a === 'unmount') {
      const p = d.partitions.find((x) => x.mountPoint && !x.system);
      return p ? confirmUnmount(p) : setError(t('Nothing on {path} can be unmounted here.', { path: d.path }));
    }
    if (a === 'partition') return setDialog({ kind: 'create', disk: d.path });
    if (a === 'benchmark') return void runBench(d);
    if (a === 'smart') return openSmart(d);
    if (a === 'format') return formatDrive(d);
    if (a === 'wipe') return confirmWipe(d);
  };

  const onPartitionAction = (a: PartitionAction, p: StoragePartition | null) => {
    if (a === 'create') return setDialog({ kind: 'create', disk: drive?.path });
    if (!p) return;
    if (a === 'mount') return setDialog({ kind: 'mount', initial: p.path });
    if (a === 'unmount') return confirmUnmount(p);
    if (a === 'label') return setDialog({ kind: 'label', part: p });
    if (a === 'delete') return confirmDelete(p);
    if (a === 'format') return setDialog({ kind: 'format', device: p.path, whole: false, description: `${p.path} (${bytes(p.sizeBytes)}) on ${drive ? driveTitle(drive) : ''}` });
  };

  const tileBlocked = (a: DriveTileAction): string | null => {
    if (!drive) return 'Select a drive';
    switch (a) {
      case 'mount':
        return drive.partitions.some((p) => mountable(p) && !p.mountPoint) ? null : 'Nothing to mount on this drive';
      case 'unmount':
        return drive.partitions.some((p) => p.mountPoint && !p.system) ? null : 'Nothing on this drive can be unmounted';
      case 'format':
        return part && !blocked(part, 'format') ? null : drive.system ? 'Holds the running system' : drive.partitions.some((p) => p.mountPoint) ? 'Unmount its partitions first' : null;
      case 'create':
        return drive.system ? 'Holds the running system' : drive.wholeDiskFs ? 'Filesystem on the whole disk — wipe it first' : drive.partitionTable && !drive.free.length ? 'No unallocated space' : null;
      case 'delete':
        return blocked(part, 'delete') ?? (part?.number == null ? 'Not a partition' : null);
      case 'check':
        return !part?.fsType || !mountable(part) ? 'Select a partition with a filesystem' : part.mountPoint ? 'Unmount it to check the filesystem' : null;
      case 'smart':
        return detail.data && !detail.data.smart.available ? (detail.data.smart.reason ?? 'SMART unavailable') : null;
      case 'benchmark':
        return null;
      case 'wipe':
        return drive.system ? 'Holds the running system' : drive.partitions.some((p) => p.mountPoint) ? 'Unmount its partitions first' : null;
    }
  };
  const onTile = (a: DriveTileAction) => {
    if (!drive) return;
    if (a === 'mount') return setDialog({ kind: 'mount', initial: drive.partitions.find((p) => mountable(p) && !p.mountPoint)?.path });
    if (a === 'unmount') {
      const p = part?.mountPoint && !part.system ? part : drive.partitions.find((x) => x.mountPoint && !x.system);
      return p && confirmUnmount(p);
    }
    if (a === 'format') return part && !blocked(part, 'format') ? onPartitionAction('format', part) : formatDrive(drive);
    if (a === 'create') return setDialog({ kind: 'create', disk: drive.path });
    if (a === 'delete') return part && confirmDelete(part);
    if (a === 'check') return part && void runCheck(part);
    if (a === 'smart') return openSmart(drive);
    if (a === 'benchmark') return void runBench(drive);
    if (a === 'wipe') return confirmWipe(drive);
  };

  const onMenu = async (a: StorageMenuAction) => {
    if (a === 'pools' || a === 'swap' || a === 'network' || a === 'nfs' || a === 'encrypted') return setDialog({ kind: a });
    if (a === 'files') return router.push(`/server/files?path=${encodeURIComponent(contentsMount ?? '/mnt')}`);
    if (!drive) return;
    const fresh = await serverAwareApi<StorageDriveDetail>(
      activeId,
      `/server/storage/drives/${encodeURIComponent(drive.name)}?fresh=1`,
    ).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : t('Could not read SMART data'));
      return null;
    });
    if (fresh) qc.setQueryData(qk.scoped(activeId, qk.storage.drive(drive.name)), fresh);
  };

  const d = dialog;
  const close = () => setDialog(null);
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <StorageHeader rescanning={rescan.isPending} onRescan={() => void run(rescan.mutateAsync())} view={view} onView={setView} onMenu={(a) => void onMenu(a)} />
      <div className="mt-[0.75rem]">
        <StorageStats s={overview.data?.summary} />
      </div>
      {error && (
        <p role="alert" className="mt-[0.5rem] flex justify-between rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.8rem] py-[0.3rem] text-[0.8rem] text-red">
          {error}
          <button type="button" onClick={() => setError(undefined)} className="text-ink-2">
            {t('Dismiss')}
          </button>
        </p>
      )}
      <div className="mt-[0.75rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20.2rem] lg:grid-rows-[15rem_minmax(0,1fr)_12.3rem] gap-[0.75rem]">
        <DrivesTable drives={drives} selected={drive?.name ?? null} loading={overview.isLoading} error={overview.error?.message} onSelect={(name) => nav({ drive: name, part: null, dir: null, usage: null })} onAction={onDriveAction} />
        <DriveDetailsCard drive={detail.data?.name === drive?.name ? detail.data : undefined} onEdit={() => drive && setDialog({ kind: 'rename', drive })} />
        <PartitionsCard drive={drive} selected={part} showFree={view.free} onSelect={(path) => nav({ part: path, dir: null })} onAction={onPartitionAction} />
        <SmartCard smart={detail.data?.name === drive?.name ? detail.data?.smart : undefined} onViewAll={() => setDialog({ kind: 'smart' })} />
        <div className="grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[18.6rem_17.7rem_minmax(0,1fr)] gap-[0.75rem]">
          <DiskUsageCard mounted={mounted} value={usage} onChange={(path) => nav({ usage: path })} />
          <FsInfoCard part={part} info={fs.data} />
          <MountContentsCard mountPoint={contentsMount} path={dir} data={contents.data} loading={contents.isLoading} error={contents.error?.message} onOpen={(sub) => nav({ dir: sub || null })} />
        </div>
        <DriveActionsCard drive={drive} blocked={tileBlocked} busy={busy} onAction={onTile} />
      </div>

      {d?.kind === 'mount' && <MountDialog candidates={candidates} initial={d.initial} onClose={close} />}
      {d?.kind === 'create' && <CreatePartitionDialog drives={drives} initial={d.disk} onClose={close} />}
      {d?.kind === 'format' && <FormatDialog device={d.device} whole={d.whole} description={d.description} onClose={close} />}
      {d?.kind === 'label' && (
        <TextDialog title={t('Label of {path}', { path: d.part.path })} subtitle={t('{fsType} filesystem', { fsType: d.part.fsType })} label={t('Label')} initial={d.part.label ?? ''} placeholder={t('data')} maxLength={32} submit={t('Save')} onSubmit={(v) => label.mutateAsync({ device: d.part.path, label: v })} onClose={close} />
      )}
      {d?.kind === 'rename' && (
        <TextDialog title={t('Name {path}', { path: d.drive.path })} subtitle={t('Shown instead of the model in Servix. Leave empty to show the model.')} label={t('Drive name')} initial={d.drive.alias ?? ''} placeholder={d.drive.model ?? t('Backup drive')} maxLength={60} submit={t('Save')} onSubmit={(v) => rename.mutateAsync({ name: d.drive.name, alias: v })} onClose={close} />
      )}
      {d?.kind === 'smart' && detail.data && <SmartDialog drive={detail.data} onClose={close} />}
      {d?.kind === 'pools' && <RaidManageDialog onClose={close} />}
      {d?.kind === 'swap' && <SwapDialog canManage={canManage} onClose={close} />}
      {d?.kind === 'network' && <NetworkDrivesDialog canManage={canManage} onClose={close} />}
      {d?.kind === 'nfs' && <NfsExportsDialog canManage={canManage} onClose={close} />}
      {d?.kind === 'encrypted' && <EncryptedDrivesDialog canManage={canManage} onClose={close} />}
      {d?.kind === 'output' && (
        <OutputDialog
          title={d.title}
          result={d.result}
          bench={d.bench}
          onRepair={
            d.repair
              ? () => {
                  const device = d.repair!;
                  setDialog({
                    kind: 'confirm',
                    title: t('Repair {device}?', { device }),
                    body: t('The filesystem check runs again and fixes the errors it finds. Back up anything important first.'),
                    confirm: t('Repair'),
                    run: async () => {
                      const result = await repair.mutateAsync({ device });
                      setTimeout(() => setDialog({ kind: 'output', title: t('Repair — {device}', { device }), result }), 0);
                    },
                  });
                }
              : undefined
          }
          onClose={close}
        />
      )}
      {d?.kind === 'confirm' && <ConfirmDialog title={d.title} body={d.body} confirm={d.confirm} option={d.option} onConfirm={d.run} onClose={close} />}
    </section>
  );
}
