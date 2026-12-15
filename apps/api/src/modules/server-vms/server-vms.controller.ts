// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createVmSchema,
  deleteVolumeSchema,
  downloadIsoSchema,
  poolActionSchema,
  snapshotSchema,
  storagePoolSchema,
  undefineVmSchema,
  editVmSchema,
  vmActionSchema,
  vmNameSchema,
  vmNetworkActionSchema,
  vmNetworkSchema,
  type CreateVmInput,
  addVmDiskSchema,
  cloneVmSchema,
  removeVmDiskSchema,
  resizeVmDiskSchema,
  vmMediaSchema,
  addVmNicSchema,
  updateVmNicSchema,
  removeVmNicSchema,
  vmBootSchema,
} from '@servix/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { AddVmNicCommand } from './commands/add-vm-nic.command.js';
import { UpdateVmNicCommand } from './commands/update-vm-nic.command.js';
import { RemoveVmNicCommand } from './commands/remove-vm-nic.command.js';
import { SetVmBootCommand } from './commands/set-vm-boot.command.js';
import { ListVmNicSourcesQuery } from './queries/list-vm-nic-sources.query.js';
import { AddVmDiskCommand } from './commands/add-vm-disk.command.js';
import { ResizeVmDiskCommand } from './commands/resize-vm-disk.command.js';
import { RemoveVmDiskCommand } from './commands/remove-vm-disk.command.js';
import { SetVmMediaCommand } from './commands/set-vm-media.command.js';
import { CloneVmCommand } from './commands/clone-vm.command.js';
import { CreateSnapshotCommand } from './commands/create-snapshot.command.js';
import { CreateStoragePoolCommand } from './commands/create-storage-pool.command.js';
import { CreateVmNetworkCommand } from './commands/create-vm-network.command.js';
import { CreateVmCommand } from './commands/create-vm.command.js';
import { DeleteSnapshotCommand } from './commands/delete-snapshot.command.js';
import { DeleteVmCommand } from './commands/delete-vm.command.js';
import { DeleteVolumeCommand } from './commands/delete-volume.command.js';
import { DownloadIsoCommand } from './commands/download-iso.command.js';
import { ForceOffVmCommand } from './commands/force-off-vm.command.js';
import { RemoveStoragePoolCommand } from './commands/remove-storage-pool.command.js';
import { RemoveVmNetworkCommand } from './commands/remove-vm-network.command.js';
import { RevertSnapshotCommand } from './commands/revert-snapshot.command.js';
import { StoragePoolActionCommand } from './commands/storage-pool-action.command.js';
import { EditVmCommand } from './commands/edit-vm.command.js';
import { VmConfigQuery } from './queries/vm-config.query.js';
import { VmActionCommand } from './commands/vm-action.command.js';
import { VmNetworkActionCommand } from './commands/vm-network-action.command.js';
import { GetVmQuery } from './queries/get-vm.query.js';
import { VmLoginQuery } from './queries/vm-login.query.js';
import { ListIsosQuery } from './queries/list-isos.query.js';
import { ListSnapshotsQuery } from './queries/list-snapshots.query.js';
import { ListStoragePoolsQuery } from './queries/list-storage-pools.query.js';
import { ListVmNetworksQuery } from './queries/list-vm-networks.query.js';
import { ListVmTasksQuery } from './queries/list-vm-tasks.query.js';
import { ListVmTemplatesQuery } from './queries/list-vm-templates.query.js';
import { VmCreateOptionsQuery } from './queries/vm-create-options.query.js';
import { ListVmsQuery } from './queries/list-vms.query.js';
import { ListVolumesQuery } from './queries/list-volumes.query.js';
import { VmActivityQuery } from './queries/vm-activity.query.js';
import { VmLogsQuery } from './queries/vm-logs.query.js';
import { VmScreenshotQuery } from './queries/vm-screenshot.query.js';
import { VmSummaryQuery } from './queries/vm-summary.query.js';

const name = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/, 'Invalid VM').meta({ example: 'win11' });
const logsQuery = z.object({ tail: z.coerce.number().int().min(10).max(2000).default(200) });
const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) });
const snapshotsQuery = z.object({ name: name.optional() });

/**
 * My Server › Virtual Machines (libvirt on the host). Reads: server:read.
 * Changes: server:manage (owner); anything destructive or that writes new
 * data to the host (create, delete, force off, revert, downloads) needs step-up.
 */
@ApiTags('Virtual Machines')
@Controller('server/vms')
export class ServerVmsController {
  constructor(
    private readonly summaryQuery: VmSummaryQuery,
    private readonly listQuery: ListVmsQuery,
    private readonly vmQuery: GetVmQuery,
    private readonly vmLoginQuery: VmLoginQuery,
    private readonly logsQuery: VmLogsQuery,
    private readonly screenQuery: VmScreenshotQuery,
    private readonly tasksQuery: ListVmTasksQuery,
    private readonly templatesQuery: ListVmTemplatesQuery,
    private readonly createOptionsQuery: VmCreateOptionsQuery,
    private readonly activityQuery: VmActivityQuery,
    private readonly snapshotsQuery: ListSnapshotsQuery,
    private readonly networksQuery: ListVmNetworksQuery,
    private readonly poolsQuery: ListStoragePoolsQuery,
    private readonly isosQuery: ListIsosQuery,
    private readonly nicSourcesQuery: ListVmNicSourcesQuery,
    private readonly addNic: AddVmNicCommand,
    private readonly updateNic: UpdateVmNicCommand,
    private readonly removeNic: RemoveVmNicCommand,
    private readonly setBoot: SetVmBootCommand,
    private readonly volumesQuery: ListVolumesQuery,
    private readonly vmAction: VmActionCommand,
    private readonly forceOff: ForceOffVmCommand,
    private readonly editVm: EditVmCommand,
    private readonly configQuery: VmConfigQuery,
    private readonly deleteVm: DeleteVmCommand,
    private readonly createVm: CreateVmCommand,
    private readonly createSnapshot: CreateSnapshotCommand,
    private readonly revertSnapshot: RevertSnapshotCommand,
    private readonly deleteSnapshot: DeleteSnapshotCommand,
    private readonly createNetwork: CreateVmNetworkCommand,
    private readonly networkAction: VmNetworkActionCommand,
    private readonly removeNetwork: RemoveVmNetworkCommand,
    private readonly createPool: CreateStoragePoolCommand,
    private readonly poolAction: StoragePoolActionCommand,
    private readonly removePool: RemoveStoragePoolCommand,
    private readonly downloadIso: DownloadIsoCommand,
    private readonly deleteVolume: DeleteVolumeCommand,
    private readonly addDisk: AddVmDiskCommand,
    private readonly resizeDisk: ResizeVmDiskCommand,
    private readonly removeDisk: RemoveVmDiskCommand,
    private readonly setMedia: SetVmMediaCommand,
    private readonly cloneVm: CloneVmCommand,
  ) {}

  // ── Reads ──
  @ApiOperation({ summary: 'Get the VM summary: totals, host use and whether libvirt is there' })
  @Get('summary')
  @RequirePermission('server:read')
  summary() {
    return this.summaryQuery.run();
  }

  @ApiOperation({ summary: 'List VMs with live CPU and memory' })
  @Get()
  @RequirePermission('server:read')
  list() {
    return this.listQuery.run();
  }

  @ApiOperation({ summary: 'List ISO downloads and VM creations, running and finished' })
  @Get('tasks')
  @RequirePermission('server:read')
  tasks() {
    return this.tasksQuery.run();
  }

  @ApiOperation({ summary: 'List VM templates' })
  @Get('templates')
  @RequirePermission('server:read')
  templates() {
    return this.templatesQuery.run();
  }

  @ApiOperation({ summary: 'List the processors, firmware and devices a new VM can have' })
  @Get('create-options')
  @RequirePermission('server:read')
  createOptions() {
    return this.createOptionsQuery.run();
  }

  @ApiOperation({ summary: 'List VM activity: starts, stops and snapshots' })
  @Get('activity')
  @RequirePermission('server:read')
  activity(@Query(zod(limitQuery)) q: { limit: number }) {
    return this.activityQuery.run(q.limit);
  }

  @ApiOperation({ summary: 'List snapshots, of one VM or all' })
  @Get('snapshots')
  @RequirePermission('server:read')
  snapshots(@Query(zod(snapshotsQuery)) q: { name?: string }) {
    return this.snapshotsQuery.run(q.name);
  }

  @ApiOperation({ summary: 'List virtual networks' })
  @Get('networks')
  @RequirePermission('server:read')
  networks() {
    return this.networksQuery.run();
  }

  @ApiOperation({ summary: 'List storage pools' })
  @Get('pools')
  @RequirePermission('server:read')
  pools() {
    return this.poolsQuery.run();
  }

  @ApiOperation({ summary: 'List the networks and bridges a VM\'s network card can use' })
  @Get('nic-sources')
  @RequirePermission('server:read')
  nicSources() {
    return this.nicSourcesQuery.run();
  }

  @ApiOperation({ summary: 'List ISO images' })
  @Get('isos')
  @RequirePermission('server:read')
  isos() {
    return this.isosQuery.run();
  }

  @ApiOperation({ summary: 'List every volume in the storage pools (disks to import)' })
  @Get('volumes')
  @RequirePermission('server:read')
  volumes() {
    return this.volumesQuery.run();
  }

  @ApiOperation({ summary: 'Get a VM with 30 minutes of metrics' })
  @Get(':name')
  @RequirePermission('server:read')
  vm(@Param('name', zod(name)) n: string) {
    return this.vmQuery.run(n);
  }

  // Edit VM. It holds the console password: for those who may change the server.
  @ApiOperation({ summary: 'Get a VM\'s definition, as the Edit VM form takes it' })
  @Get(':name/config')
  @RequirePermission('server:manage')
  config(@Param('name', zod(name)) n: string) {
    return this.configQuery.run(n);
  }

  // A password: for those who may change the server, not for those who may only look.
  @ApiOperation({ summary: 'Get the user names and password a VM was installed with' })
  @Get(':name/login')
  @RequirePermission('server:manage')
  vmLogin(@Param('name', zod(name)) n: string) {
    return this.vmLoginQuery.run(n);
  }

  @ApiOperation({ summary: 'Get the latest lines of a VM\'s QEMU log' })
  @Get(':name/logs')
  @RequirePermission('server:read')
  logs(@Param('name', zod(name)) n: string, @Query(zod(logsQuery)) q: { tail: number }) {
    return this.logsQuery.run(n, q.tail);
  }

  /** The VM's screen can show a signed-in desktop: owner only. */
  @ApiOperation({ summary: 'Get a running VM\'s screen (PNG)' })
  @ApiOkResponse({ description: 'The screen as a PNG picture', content: { 'image/png': { schema: { type: 'string', format: 'binary' } } } })
  @Get(':name/screen')
  @RequirePermission('server:manage')
  screen(@Param('name', zod(name)) n: string, @Res() res: Response) {
    return this.screenQuery.run(n, res);
  }

  // ── Changes ──
  @ApiOperation({ summary: 'Start, shut down, reboot, suspend, resume or autostart a VM' })
  @Post('action')
  @HttpCode(200)
  @RequirePermission('server:operate')
  action(@Body(zod(vmActionSchema)) body: z.infer<typeof vmActionSchema>) {
    return this.vmAction.execute(body);
  }

  @ApiOperation({ summary: 'Force a VM off' })
  @Post('force-off')
  @HttpCode(200)
  @RequirePermission('server:operate')
  @RequireStepUp()
  off(@Body(zod(vmNameSchema)) body: z.infer<typeof vmNameSchema>) {
    return this.forceOff.execute(body);
  }

  @ApiOperation({ summary: 'Edit a VM (a running VM takes it at its next start)' })
  @Post('edit')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  edit(@Body(zod(editVmSchema)) body: z.infer<typeof editVmSchema>) {
    return this.editVm.execute(body);
  }

  @ApiOperation({ summary: 'Delete a VM, optionally with its disks' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(undefineVmSchema)) body: z.infer<typeof undefineVmSchema>) {
    return this.deleteVm.execute(body);
  }

  @ApiOperation({ summary: 'Create a VM in the background (returns the task)' })
  @Post()
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createVmSchema)) body: CreateVmInput) {
    return this.createVm.execute(body);
  }

  @ApiOperation({ summary: 'Add an empty disk to a VM' })
  @Post('disks')
  @RequirePermission('server:manage')
  diskAdd(@Body(zod(addVmDiskSchema)) body: z.infer<typeof addVmDiskSchema>) {
    return this.addDisk.execute(body);
  }

  @ApiOperation({ summary: 'Grow a VM disk' })
  @Post('disks/resize')
  @HttpCode(200)
  @RequirePermission('server:manage')
  diskResize(@Body(zod(resizeVmDiskSchema)) body: z.infer<typeof resizeVmDiskSchema>) {
    return this.resizeDisk.execute(body);
  }

  @ApiOperation({ summary: 'Remove a disk from a VM, optionally deleting its file' })
  @Post('disks/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  diskRemove(@Body(zod(removeVmDiskSchema)) body: z.infer<typeof removeVmDiskSchema>) {
    return this.removeDisk.execute(body);
  }

  @ApiOperation({ summary: 'Insert an ISO in a VM\'s CD drive, or eject it' })
  @Post('media')
  @HttpCode(200)
  @RequirePermission('server:manage')
  media(@Body(zod(vmMediaSchema)) body: z.infer<typeof vmMediaSchema>) {
    return this.setMedia.execute(body);
  }

  @ApiOperation({ summary: 'Add a network card to a VM' })
  @Post('nics')
  @RequirePermission('server:manage')
  nicAdd(@Body(zod(addVmNicSchema)) body: z.infer<typeof addVmNicSchema>) {
    return this.addNic.execute(body);
  }

  @ApiOperation({ summary: 'Change a VM network card: network, type or cable' })
  @Post('nics/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  nicUpdate(@Body(zod(updateVmNicSchema)) body: z.infer<typeof updateVmNicSchema>) {
    return this.updateNic.execute(body);
  }

  @ApiOperation({ summary: 'Remove a network card from a VM' })
  @Post('nics/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  nicRemove(@Body(zod(removeVmNicSchema)) body: z.infer<typeof removeVmNicSchema>) {
    return this.removeNic.execute(body);
  }

  @ApiOperation({ summary: 'Set a VM\'s boot order' })
  @Post('boot')
  @HttpCode(200)
  @RequirePermission('server:manage')
  boot(@Body(zod(vmBootSchema)) body: z.infer<typeof vmBootSchema>) {
    return this.setBoot.execute(body);
  }

  @ApiOperation({ summary: 'Clone a shut-down VM in the background (returns the task)' })
  @Post('clone')
  @RequirePermission('server:manage')
  clone(@Body(zod(cloneVmSchema)) body: z.infer<typeof cloneVmSchema>) {
    return this.cloneVm.execute(body);
  }

  @ApiOperation({ summary: 'Take a VM snapshot' })
  @Post('snapshots')
  @RequirePermission('server:manage')
  snapshot(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.createSnapshot.execute(body);
  }

  @ApiOperation({ summary: 'Revert a VM to a snapshot' })
  @Post('snapshots/revert')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  revert(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.revertSnapshot.execute(body);
  }

  @ApiOperation({ summary: 'Delete a VM snapshot' })
  @Post('snapshots/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  dropSnapshot(@Body(zod(snapshotSchema)) body: z.infer<typeof snapshotSchema>) {
    return this.deleteSnapshot.execute(body);
  }

  @ApiOperation({ summary: 'Create a virtual network (NAT with DHCP)' })
  @Post('networks')
  @RequirePermission('server:manage')
  @RequireStepUp()
  network(@Body(zod(vmNetworkSchema)) body: z.infer<typeof vmNetworkSchema>) {
    return this.createNetwork.execute(body);
  }

  @ApiOperation({ summary: 'Start, stop or autostart a virtual network' })
  @Post('networks/action')
  @HttpCode(200)
  @RequirePermission('server:manage')
  netAction(@Body(zod(vmNetworkActionSchema)) body: z.infer<typeof vmNetworkActionSchema>) {
    return this.networkAction.execute(body);
  }

  @ApiOperation({ summary: 'Remove a virtual network' })
  @Post('networks/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  dropNetwork(@Body(zod(vmNameSchema)) body: z.infer<typeof vmNameSchema>) {
    return this.removeNetwork.execute(body);
  }

  @ApiOperation({ summary: 'Create a storage pool in a folder' })
  @Post('pools')
  @RequirePermission('server:manage')
  @RequireStepUp()
  pool(@Body(zod(storagePoolSchema)) body: z.infer<typeof storagePoolSchema>) {
    return this.createPool.execute(body);
  }

  @ApiOperation({ summary: 'Start, stop or refresh a storage pool' })
  @Post('pools/action')
  @HttpCode(200)
  @RequirePermission('server:manage')
  pAction(@Body(zod(poolActionSchema)) body: z.infer<typeof poolActionSchema>) {
    return this.poolAction.execute(body);
  }

  @ApiOperation({ summary: 'Remove a storage pool (its files stay)' })
  @Post('pools/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  dropPool(@Body(zod(vmNameSchema)) body: z.infer<typeof vmNameSchema>) {
    return this.removePool.execute(body);
  }

  @ApiOperation({ summary: 'Download an ISO into a pool in the background' })
  @Post('isos/download')
  @RequirePermission('server:manage')
  @RequireStepUp()
  iso(@Body(zod(downloadIsoSchema)) body: z.infer<typeof downloadIsoSchema>) {
    return this.downloadIso.execute(body);
  }

  @ApiOperation({ summary: 'Delete a disk or ISO volume' })
  @Post('volumes/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  dropVolume(@Body(zod(deleteVolumeSchema)) body: z.infer<typeof deleteVolumeSchema>) {
    return this.deleteVolume.execute(body);
  }
}
