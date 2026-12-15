// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { AgentError, bad } from '../../http.js';
import { backupOverview } from './overview.js';
import { saveDrConfig, testOffsiteTarget } from './dr.js';
import { testBackups } from './real.js';
import { raidOverview } from './raid/overview.js';
import { addMember, checkArray, createArray, deleteArray, failMember, installMdadm, removeMember } from './raid/actions.js';
import * as zfs from './zfs/actions.js';
import { zfsOverview } from './zfs/overview.js';
import * as btrfs from './btrfs/actions.js';
import { btrfsOverview } from './btrfs/overview.js';
import * as lvm from './lvm/actions.js';
import { lvmOverview } from './lvm/overview.js';
import { listDrives } from '../../storage/inventory.js';
import { startHostTask } from '../tasks.js';
import { hostCmd } from '../../host-cmd.js';
import { hostStat } from '../../host-fs.js';
import { deleteBackup, restoreBackup, restorePlan, createSnapshot } from './actions.js';
import { deleteSnapshotSchedule, runSnapshotSchedule, saveSnapshotSchedule, setSnapshotScheduleActive, snapshotSchedules } from './snapshot-schedules.js';
import { deleteBackupJob, listBackupJobs, runBackupJob, saveBackupJob, setBackupJobActive } from './jobs.js';

/** My Server › Settings › Backup & Recovery — real snapshots, RAID, schedule and DR state. */
export function backupRoutes(): Routes {
  return {
    'GET /v1/backup': () => backupOverview(),
    'GET /v1/backup/raid': () => raidOverview(),
    'POST /v1/backup/raid/install': () => installMdadm(),
    'POST /v1/backup/raid/create': ({ body }) => createArray(body),
    'POST /v1/backup/raid/add': ({ body }) => addMember(body),
    'POST /v1/backup/raid/fail': ({ body }) => failMember(body),
    'POST /v1/backup/raid/remove': ({ body }) => removeMember(body),
    'POST /v1/backup/raid/check': ({ body }) => checkArray(body),
    'POST /v1/backup/raid/delete': ({ body }) => deleteArray(body),

    'GET /v1/backup/zfs': () => zfsOverview(),
    'POST /v1/backup/zfs/install': () => zfs.installZfs(),
    'POST /v1/backup/zfs/create': ({ body }) => zfs.createPool(body),
    'POST /v1/backup/zfs/destroy': ({ body }) => zfs.destroyPool(body),
    'POST /v1/backup/zfs/scrub': ({ body }) => zfs.scrubPool(body),
    'POST /v1/backup/zfs/clear': ({ body }) => zfs.clearPool(body),
    'POST /v1/backup/zfs/export': ({ body }) => zfs.exportPool(body),
    'POST /v1/backup/zfs/import': ({ body }) => zfs.importPool(body),
    'POST /v1/backup/zfs/device/add': ({ body }) => zfs.addDevice(body),
    'POST /v1/backup/zfs/device/remove': ({ body }) => zfs.removeDevice(body),
    'POST /v1/backup/zfs/device/online': ({ body }) => zfs.setDeviceOnline(body),
    'POST /v1/backup/zfs/dataset/create': ({ body }) => zfs.createDataset(body),
    'POST /v1/backup/zfs/dataset/update': ({ body }) => zfs.updateDataset(body),
    'POST /v1/backup/zfs/dataset/destroy': ({ body }) => zfs.destroyDataset(body),
    'POST /v1/backup/zfs/snapshot/create': ({ body }) => zfs.createSnapshot(body),
    'POST /v1/backup/zfs/snapshot/rollback': ({ body }) => zfs.rollbackSnapshot(body),
    'POST /v1/backup/zfs/snapshot/destroy': ({ body }) => zfs.destroySnapshot(body),

    'GET /v1/backup/btrfs': () => btrfsOverview(),
    'POST /v1/backup/btrfs/install': () => btrfs.installBtrfs(),
    'POST /v1/backup/btrfs/create': ({ body }) => btrfs.createVolume(body),
    'POST /v1/backup/btrfs/mount': ({ body }) => btrfs.mountVolume(body),
    'POST /v1/backup/btrfs/unmount': ({ body }) => btrfs.unmountVolume(body),
    'POST /v1/backup/btrfs/delete': ({ body }) => btrfs.deleteVolume(body),
    'POST /v1/backup/btrfs/scrub': ({ body }) => btrfs.scrubVolume(body),
    'POST /v1/backup/btrfs/balance': ({ body }) => btrfs.balanceVolume(body),
    'POST /v1/backup/btrfs/device/add': ({ body }) => btrfs.addDevice(body),
    'POST /v1/backup/btrfs/device/remove': ({ body }) => btrfs.removeDevice(body),
    'POST /v1/backup/btrfs/device/replace': ({ body }) => btrfs.replaceDevice(body),
    'POST /v1/backup/btrfs/subvolume/create': ({ body }) => btrfs.createSubvolume(body),
    'POST /v1/backup/btrfs/subvolume/snapshot': ({ body }) => btrfs.snapshotSubvolume(body),
    'POST /v1/backup/btrfs/subvolume/delete': ({ body }) => btrfs.deleteSubvolume(body),

    'GET /v1/backup/lvm': () => lvmOverview(),
    'POST /v1/backup/lvm/install': () => lvm.installLvm(),
    'POST /v1/backup/lvm/group/create': ({ body }) => lvm.createGroup(body),
    'POST /v1/backup/lvm/group/extend': ({ body }) => lvm.extendGroup(body),
    'POST /v1/backup/lvm/group/reduce': ({ body }) => lvm.reduceGroup(body),
    'POST /v1/backup/lvm/group/delete': ({ body }) => lvm.deleteGroup(body),
    'POST /v1/backup/lvm/volume/create': ({ body }) => lvm.createVolume(body),
    'POST /v1/backup/lvm/volume/extend': ({ body }) => lvm.extendVolume(body),
    'POST /v1/backup/lvm/volume/mount': ({ body }) => lvm.mountVolume(body),
    'POST /v1/backup/lvm/volume/unmount': ({ body }) => lvm.unmountVolume(body),
    'POST /v1/backup/lvm/volume/delete': ({ body }) => lvm.deleteVolume(body),
    'POST /v1/backup/lvm/volume/snapshot': ({ body }) => lvm.snapshotVolume(body),
    'POST /v1/backup/lvm/volume/rollback': ({ body }) => lvm.rollbackSnapshot(body),

    'GET /v1/backup/snapshot-schedules': () => snapshotSchedules(),
    'POST /v1/backup/snapshot-schedules': ({ body }) => saveSnapshotSchedule(body),
    'POST /v1/backup/snapshot-schedules/delete': ({ body }) => deleteSnapshotSchedule(body),
    'POST /v1/backup/snapshot-schedules/active': ({ body }) => setSnapshotScheduleActive(body),
    'POST /v1/backup/snapshot-schedules/run': ({ body }) => runSnapshotSchedule(body),

    'POST /v1/backup/dr/test': ({ body }) => testOffsiteTarget(body.target),
    'POST /v1/backup/test': () => testBackups(),
    'POST /v1/backup/delete': ({ body }) => deleteBackup(String(body.id), String(body.source)),
    'POST /v1/backup/restore/plan': ({ body }) => restorePlan(String(body.id), String(body.source)),
    'POST /v1/backup/restore': ({ body }) => restoreBackup(String(body.id), String(body.source)),
    'POST /v1/backup/create': () => createSnapshot(),

    'GET /v1/backup/jobs': () => listBackupJobs(),
    'POST /v1/backup/jobs': ({ body }) => saveBackupJob(body),
    'POST /v1/backup/jobs/delete': ({ body }) => deleteBackupJob(body.id),
    'POST /v1/backup/jobs/active': ({ body }) => setBackupJobActive(body.id, body.active),
    'POST /v1/backup/jobs/run': ({ body }) => runBackupJob(body.id),
    
    'POST /v1/backup/recovery-media': async ({ body }) => {
      const iso = typeof body.iso === 'string' ? body.iso.trim() : '';
      const device = typeof body.device === 'string' ? body.device.trim() : '';
      if (!/^\/[A-Za-z0-9_@%+=:,.\/ -]+\.(iso|img)$/i.test(iso)) throw bad('INVALID_INPUT', 'iso: path to an .iso or .img file on this server');
      if (!/^\/dev\/(sd[a-z]|nvme[0-9]n[0-9]|sd[a-z]\d+|mmcblk[0-9])$/.test(device)) throw bad('INVALID_INPUT', 'device: a whole-disk device like /dev/sdb (a partition would not boot)');
      // dd erases the whole target: it must be a real, idle drive that the system does not live on.
      const drive = (await listDrives(false)).find((d) => d.path === device);
      if (!drive) throw bad('INVALID_INPUT', `${device} is not a drive of this server`);
      if (drive.system) throw new AgentError(422, 'SYSTEM_DISK', `${device} holds the running system (or Servix's data) and cannot be overwritten`);
      const inUse = drive.partitions.find((p) => p.mountPoint);
      if (inUse) throw new AgentError(422, 'IN_USE', `${inUse.path} is mounted at ${inUse.mountPoint} — unmount it on the Storage page first`);
      if ((await hostCmd(['sh', '-c', 'grep -qE "(^| )$1[0-9p]*\\[" /proc/mdstat 2>/dev/null', 'sh', device.replace('/dev/', '')])).code === 0) throw new AgentError(422, 'IN_USE', `${device} is part of a RAID array`);
      if (!(await hostStat(iso))) throw bad('INVALID_INPUT', `${iso} does not exist on this server`);
      return startHostTask(`Write recovery media ${iso} → ${device}`, `{ dd if='${iso}' of='${device}' bs=4M conv=fsync && sync && echo "Recovery media written to ${device}."; } 2>&1`, 30 * 60_000);
    },

    'POST /v1/backup/dr': ({ body }) =>
      saveDrConfig({
        offsiteEnabled: body.offsiteEnabled === true,
        ...(typeof body.offsiteTarget === 'string' && { offsiteTarget: body.offsiteTarget.slice(0, 300) }),
        replicationEnabled: body.replicationEnabled === true,
        ...(typeof body.plan === 'string' && { plan: body.plan.slice(0, 4000) }),
      }),
  };
}
