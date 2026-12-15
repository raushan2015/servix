// Author: RAUSHAN KUMAR CHAUDHARY
import type { BackupOverviewData, RaidDevice } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { listDrives } from '../../storage/inventory.js';
import { realBackups, scheduledBackupJobs, fmtBytes } from './real.js';
import { redundancy } from './redundancy.js';
import { listBackupJobs } from './jobs.js';
import { drConfig } from './dr.js';

const fmtDate = (iso: string, timeZone: string) => new Date(iso).toLocaleDateString('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric' });
const fmtDateTime = (iso: string, timeZone: string) => new Date(iso).toLocaleString('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** GET /v1/backup — real snapshots (tools + /var/backups), real RAID, real schedule. */
export async function backupOverview(): Promise<BackupOverviewData> {
  // Times are the server's own, like the schedule the jobs run on.
  const zone = await hostTimeZone();
  const [{ tools, backups }, raid, jobs, drives, dr, own] = await Promise.all([realBackups(), redundancy(), scheduledBackupJobs(), listDrives(false), drConfig(), listBackupJobs()]);

  // Real storage usage of the filesystem holding /var/backups.
  const df = await hostCmd(['df', '-B1', '/var/backups'], 8000);
  const parts = df.out.trim().split('\n')[1]?.trim().split(/\s+/) ?? [];
  const totalBytes = Number(parts[1]) || 0;
  const usedBytes = Number(parts[2]) || 0;
  const freeBytes = Number(parts[3]) || 0;

  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const successfulToday = backups.filter((b) => b.date.slice(0, 10) === today).length;
  const newest = backups[0];

  // Backup files per day over the last 30 days — a real histogram.
  const chart: { date: string; full: number; incremental: number; snapshot: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
    const ofDay = backups.filter((b) => b.date.slice(0, 10) === day);
    chart.push({
      date: new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }),
      full: ofDay.filter((b) => b.type === 'Archive' || b.type === 'Full').reduce((a, b) => a + b.sizeBytes / 1024 ** 3, 0),
      incremental: ofDay.filter((b) => b.type === 'State' || b.type === 'Incremental').reduce((a, b) => a + b.sizeBytes / 1024 ** 3, 0),
      snapshot: ofDay.filter((b) => b.type === 'Snapshot').length,
    });
  }

  const raidDevices: RaidDevice[] = drives
    .filter((d) => d.kind !== 'virtual')
    .map((d): RaidDevice => ({
      device: d.path,
      model: d.model || 'Unknown',
      size: fmtBytes(d.sizeBytes),
      temperature: d.temperatureC ? `${d.temperatureC}°C` : 'N/A',
      // What mdadm, ZFS or Btrfs says about this drive, not a guess.
      status: raid.members.get(d.name) === 'Failed' ? 'Failed' : 'Online',
      role: raid.members.get(d.name) ?? 'None',
    }));

  return {
    summary: {
      status: own.some((j) => j.lastStatus === 'Failed') ? 'Warning' : tools.length || backups.length ? 'Healthy' : 'Warning',
      lastBackup: newest ? fmtDateTime(newest.date, zone) : 'Never',
      totalSize: fmtBytes(backups.reduce((a, b) => a + b.sizeBytes, 0)),
      snapshotCount: backups.filter((b) => b.type === 'Snapshot').length,
      scheduledJobs: jobs.length + own.length,
      successfulToday,
      recoveryReady: tools.length > 0 || backups.some((b) => b.source === 'servix'),
    },
    raidStatus: {
      status: raid.arrays.length ? (raid.status === 'Degraded' ? 'Degraded' : 'Healthy') : 'None',
      type: raid.type,
      diskCount: raid.arrays.length ? raid.members.size : drives.filter((d) => d.kind !== 'virtual').length,
    },
    storageUsage: {
      // The disk the backups are written to (the file system of /var/backups).
      totalSize: fmtBytes(totalBytes),
      categories: [
        { name: 'Used', size: fmtBytes(usedBytes), percentage: totalBytes ? Math.round((usedBytes / totalBytes) * 100) : 0, color: '#3b82f6' },
        { name: 'Free', size: fmtBytes(freeBytes), percentage: totalBytes ? Math.round((freeBytes / totalBytes) * 100) : 0, color: 'rgba(255,255,255,0.1)' },
      ],
    },
    backupChart: chart,
    recentBackups: backups.map((b, i) => ({
      id: b.id,
      source: b.source,
      type: (b.type === 'Snapshot' ? 'Snapshot' : b.type === 'Archive' || b.type === 'Full' ? 'Full' : 'Incremental') as 'Full' | 'Incremental' | 'Snapshot',
      name: b.name,
      size: b.sizeBytes ? fmtBytes(b.sizeBytes) : '—',
      date: b.date ? fmtDateTime(b.date, zone) : '—',
      status: b.status,
    })),
    scheduledJobs: [
      ...own.map((j) => ({
        id: j.id,
        name: j.name,
        type: 'Full' as const,
        schedule: j.schedule === 'manual' ? 'Manual' : j.schedule === 'hourly' ? `Hourly at :${j.time.slice(3)}` : j.schedule === 'daily' ? `Daily ${j.time}` : j.schedule === 'weekly' ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][j.weekday]} ${j.time}` : `Monthly, 1st ${j.time}`,
        lastRun: j.lastRunAt ? fmtDateTime(j.lastRunAt, zone) : 'Never',
        status: j.lastStatus,
        active: j.active,
        managed: true,
      })),
      // Cron lines that run a backup program: shown, but owned by cron.
      ...jobs.map((j, i) => ({ id: `cron-${i}`, name: j.name, type: 'Full' as const, schedule: j.schedule, lastRun: '—', status: 'Pending' as const, active: true, managed: false })),
    ],
    raidConfig: {
      status: raid.arrays.length ? (raid.status === 'Degraded' ? 'Degraded' : 'Healthy') : 'None',
      type: raid.type,
      diskCount: raid.arrays.length ? raid.members.size : drives.filter((d) => d.kind !== 'virtual').length,
      parityCount: raid.parityCount,
      usableCapacity: raid.usableBytes ? fmtBytes(raid.usableBytes) : '—',
      devices: raidDevices,
    },
    disasterRecovery: {
      offsiteEnabled: dr.offsiteEnabled,
      replicationEnabled: dr.replicationEnabled,
      planConfigured: !!dr.plan,
      offsiteTarget: dr.offsiteTarget,
      plan: dr.plan,
    },
  };
}
