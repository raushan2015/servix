// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { BackupJobDef, BackupOverviewData, HostTask, RaidOverview, RestorePlan } from '@servix/types';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';

const drSchema = z.object({
  offsiteEnabled: z.boolean().optional(),
  offsiteTarget: z.string().trim().max(300).optional(),
  replicationEnabled: z.boolean().optional(),
  plan: z.string().max(4000).optional(),
});

const jobIdSchema = z.object({ id: z.uuid() });
// The shape of a job; the host agent checks the paths and fills in what is left out.
const jobSchema = z.looseObject({
  id: z.string().optional().describe('The job to change; without one a new job is made'),
  name: z.string().meta({ example: 'Documents' }),
  sources: z.array(z.string()).describe('Absolute folders or files').meta({ example: ['/home/alice/Documents'] }),
  destination: z.string().optional().describe('Folder the archives are written to').meta({ example: '/mnt/backup' }),
  schedule: z.enum(['manual', 'hourly', 'daily', 'weekly', 'monthly']).optional(),
  time: z.string().optional().describe("HH:MM in the server's time zone (the minute, for hourly)").meta({ example: '03:00' }),
  weekday: z.number().int().optional().describe('0 = Sunday … 6 = Saturday (weekly)'),
  keep: z.number().int().optional().describe('How many archives to keep (1 to 365)'),
  active: z.boolean().optional(),
});

const deleteRestoreSchema = z.object({
  id: z.string().trim().min(1),
  source: z.string().trim().min(1),
});

const recoveryMediaSchema = z.object({
  iso: z.string().trim().min(1),
  device: z.string().trim().min(1),
});

const raidDevice = z.string().trim().regex(/^\/dev\/[A-Za-z0-9._/-]+$/).max(80).meta({ example: '/dev/sdb' });
const raidArraySchema = z.object({ array: z.string().trim().regex(/^md[A-Za-z0-9_]+$/).max(32).meta({ example: 'md0' }) });
const raidMemberSchema = raidArraySchema.extend({ device: raidDevice });
const raidCreateSchema = z.object({
  level: z.enum(['raid0', 'raid1', 'raid5', 'raid6', 'raid10']),
  devices: z.array(raidDevice).min(2).max(32),
});

/**
 * My Server › Settings › Backup & Recovery. Reads: server:read;
 * verifying backups: server:manage; the off-site target and DR plan,
 * deleting, restoring and recovery media also need step-up.
 */
@ApiTags('Server Settings › Backup & Recovery')
@Controller('server/backup')
export class ServerBackupController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get the backup overview' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<BackupOverviewData> {
    return this.agent.get<BackupOverviewData>('/v1/backup', 45_000);
  }

  @ApiOperation({ summary: 'Verify the backups' })
  @Post('test')
  @HttpCode(200)
  @RequirePermission('server:manage')
  test() {
    return this.agent.post('/v1/backup/test', {}, 31 * 60_000);
  }

  @ApiOperation({ summary: 'List RAID arrays' })
  @Get('raid')
  @RequirePermission('server:read')
  raid() {
    return this.agent.get<RaidOverview>('/v1/backup/raid', 60_000);
  }

  @ApiOperation({ summary: 'Install mdadm' })
  @Post('raid/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installMdadm() {
    return this.host.run<HostTask>('backup.raid.install', 'mdadm', 'Started installing mdadm', '/v1/backup/raid/install', {});
  }

  // Building an array erases its drives; deleting one loses what it stored: step-up.
  @ApiOperation({ summary: 'Create a RAID array' })
  @Post('raid/create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createRaid(@Body(zod(raidCreateSchema)) body: z.infer<typeof raidCreateSchema>) {
    return this.host.run<{ name: string }>('backup.raid.create', body.devices.join(' '), `Built a ${body.level.replace('raid', 'RAID ')} array from ${body.devices.join(', ')}`, '/v1/backup/raid/create', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Add a drive to a RAID array' })
  @Post('raid/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addRaidMember(@Body(zod(raidMemberSchema)) body: z.infer<typeof raidMemberSchema>) {
    return this.host.run('backup.raid.add', body.array, `Added ${body.device} to RAID array ${body.array}`, '/v1/backup/raid/add', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Mark a RAID member as failed' })
  @Post('raid/fail')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  failRaidMember(@Body(zod(raidMemberSchema)) body: z.infer<typeof raidMemberSchema>) {
    return this.host.run('backup.raid.fail', body.array, `Marked ${body.device} as failed in RAID array ${body.array}`, '/v1/backup/raid/fail', body, 90_000);
  }

  @ApiOperation({ summary: 'Remove a drive from a RAID array' })
  @Post('raid/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeRaidMember(@Body(zod(raidMemberSchema)) body: z.infer<typeof raidMemberSchema>) {
    return this.host.run('backup.raid.remove', body.array, `Removed ${body.device} from RAID array ${body.array}`, '/v1/backup/raid/remove', body, 2 * 60_000);
  }

  @ApiOperation({ summary: 'Check a RAID array' })
  @Post('raid/check')
  @HttpCode(200)
  @RequirePermission('server:manage')
  checkRaid(@Body(zod(raidArraySchema)) body: z.infer<typeof raidArraySchema>) {
    return this.host.run('backup.raid.check', body.array, `Started a consistency check of RAID array ${body.array}`, '/v1/backup/raid/check', body, 60_000);
  }

  @ApiOperation({ summary: 'Delete a RAID array' })
  @Post('raid/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteRaid(@Body(zod(raidArraySchema)) body: z.infer<typeof raidArraySchema>) {
    return this.host.run('backup.raid.delete', body.array, `Deleted RAID array ${body.array}`, '/v1/backup/raid/delete', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Test the off-site backup target' })
  @Post('dr/test')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  testOffsite(@Body(zod(z.object({ target: z.string().trim().min(1).max(300) }))) body: { target: string }) {
    return this.agent.post<{ ok: boolean; message: string }>('/v1/backup/dr/test', body, 60_000);
  }

  // Where backups are sent is as sensitive as the backups: step-up.
  @ApiOperation({ summary: 'Save the off-site backup settings' })
  @Post('dr')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  disasterRecovery(@Body(zod(drSchema)) body: z.infer<typeof drSchema>) {
    return this.host.run('backup.dr', 'backup', 'Changed the off-site backup settings', '/v1/backup/dr', body);
  }

  @ApiOperation({ summary: 'Back up now' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  create() {
    return this.host.run('backup.create', 'backup', 'Started a backup', '/v1/backup/create', {});
  }

  @ApiOperation({ summary: 'Delete a backup' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteBackup(@Body(zod(deleteRestoreSchema)) body: { id: string; source: string }) {
    return this.host.run('backup.delete', body.id.slice(0, 200), `Deleted backup ${body.id.slice(0, 200)}`, '/v1/backup/delete', body);
  }

  /** What a restore will write over or destroy, by name: read before the person says yes. */
  @ApiOperation({ summary: 'Preview what a restore would change' })
  @Post('restore/plan')
  @HttpCode(200)
  @RequirePermission('server:manage')
  restorePlan(@Body(zod(deleteRestoreSchema)) body: { id: string; source: string }): Promise<RestorePlan> {
    return this.agent.post<RestorePlan>('/v1/backup/restore/plan', body, 150_000);
  }

  @ApiOperation({ summary: 'Restore a backup' })
  @Post('restore')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  restoreBackup(@Body(zod(deleteRestoreSchema)) body: { id: string; source: string }) {
    return this.host.run('backup.restore', body.id.slice(0, 200), `Started restoring backup ${body.id.slice(0, 200)}`, '/v1/backup/restore', body);
  }

  @ApiOperation({ summary: 'Write recovery media (a bootable ISO) to a drive' })
  @Post('recovery-media')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  recoveryMedia(@Body(zod(recoveryMediaSchema)) body: { iso: string; device: string }) {
    return this.host.run('backup.recovery-media', body.device, `Started writing recovery media ${body.iso} to ${body.device}`, '/v1/backup/recovery-media', body);
  }

  // ── Backup jobs Servix runs itself (tar archives on a schedule) ────────
  @ApiOperation({ summary: 'List backup jobs' })
  @Get('jobs')
  @RequirePermission('server:read')
  jobs() {
    return this.agent.get<BackupJobDef[]>('/v1/backup/jobs');
  }

  @ApiOperation({ summary: 'Save a backup job' })
  @Post('jobs')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  saveJob(@Body(zod(jobSchema)) body: Record<string, unknown>) {
    const name = typeof body.name === 'string' ? body.name.slice(0, 60) : '';
    return this.host.run<BackupJobDef>('backup.job.save', name, `Saved backup job ${name}`, '/v1/backup/jobs', body);
  }

  @ApiOperation({ summary: 'Delete a backup job (its archives are kept)' })
  @Post('jobs/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteJob(@Body(zod(jobIdSchema)) body: z.infer<typeof jobIdSchema>) {
    return this.host.run('backup.job.delete', body.id, 'Deleted a backup job (its archives are kept)', '/v1/backup/jobs/delete', body);
  }

  @ApiOperation({ summary: 'Turn a backup job on or off' })
  @Post('jobs/active')
  @HttpCode(200)
  @RequirePermission('server:manage')
  setJobActive(@Body(zod(jobIdSchema.extend({ active: z.boolean() }))) body: { id: string; active: boolean }) {
    return this.host.run('backup.job.active', body.id, `${body.active ? 'Enabled' : 'Paused'} a backup job`, '/v1/backup/jobs/active', body);
  }

  @ApiOperation({ summary: 'Run a backup job now' })
  @Post('jobs/run')
  @HttpCode(200)
  @RequirePermission('server:manage')
  runJob(@Body(zod(jobIdSchema)) body: z.infer<typeof jobIdSchema>) {
    return this.host.run<HostTask>('backup.job.run', body.id, 'Started a backup job', '/v1/backup/jobs/run', body);
  }
}
