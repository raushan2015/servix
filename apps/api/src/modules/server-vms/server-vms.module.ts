// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { GetVmQuery } from './queries/get-vm.query.js';
import { VmLoginQuery } from './queries/vm-login.query.js';
import { ListIsosQuery } from './queries/list-isos.query.js';
import { ListSnapshotsQuery } from './queries/list-snapshots.query.js';
import { ListStoragePoolsQuery } from './queries/list-storage-pools.query.js';
import { ListVmNetworksQuery } from './queries/list-vm-networks.query.js';
import { ListVmTasksQuery } from './queries/list-vm-tasks.query.js';
import { ListVmTemplatesQuery } from './queries/list-vm-templates.query.js';
import { ListVmsQuery } from './queries/list-vms.query.js';
import { ListVolumesQuery } from './queries/list-volumes.query.js';
import { VmActivityQuery } from './queries/vm-activity.query.js';
import { VmLogsQuery } from './queries/vm-logs.query.js';
import { VmScreenshotQuery } from './queries/vm-screenshot.query.js';
import { VmSummaryQuery } from './queries/vm-summary.query.js';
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
import { AddVmDiskCommand } from './commands/add-vm-disk.command.js';
import { ResizeVmDiskCommand } from './commands/resize-vm-disk.command.js';
import { RemoveVmDiskCommand } from './commands/remove-vm-disk.command.js';
import { SetVmMediaCommand } from './commands/set-vm-media.command.js';
import { CloneVmCommand } from './commands/clone-vm.command.js';
import { AddVmNicCommand } from './commands/add-vm-nic.command.js';
import { UpdateVmNicCommand } from './commands/update-vm-nic.command.js';
import { RemoveVmNicCommand } from './commands/remove-vm-nic.command.js';
import { SetVmBootCommand } from './commands/set-vm-boot.command.js';
import { ListVmNicSourcesQuery } from './queries/list-vm-nic-sources.query.js';
import { VmCreateOptionsQuery } from './queries/vm-create-options.query.js';
import { ServerVmsController } from './server-vms.controller.js';

import { VmConsoleGateway } from './console/vm-console.gateway.js';

@Module({
  controllers: [ServerVmsController],
  providers: [
    GetVmQuery,
    VmLoginQuery,
    ListIsosQuery,
    ListSnapshotsQuery,
    ListStoragePoolsQuery,
    ListVmNetworksQuery,
    ListVmTasksQuery,
    ListVmTemplatesQuery,
    ListVmsQuery,
    ListVolumesQuery,
    VmActivityQuery,
    VmLogsQuery,
    VmScreenshotQuery,
    VmSummaryQuery,
    CreateSnapshotCommand,
    CreateStoragePoolCommand,
    CreateVmNetworkCommand,
    CreateVmCommand,
    DeleteSnapshotCommand,
    DeleteVmCommand,
    DeleteVolumeCommand,
    DownloadIsoCommand,
    ForceOffVmCommand,
    RemoveStoragePoolCommand,
    RemoveVmNetworkCommand,
    RevertSnapshotCommand,
    StoragePoolActionCommand,
    EditVmCommand,
    VmConfigQuery,
    VmActionCommand,
    VmNetworkActionCommand,
    VmConsoleGateway,
    AddVmDiskCommand,
    ResizeVmDiskCommand,
    RemoveVmDiskCommand,
    SetVmMediaCommand,
    CloneVmCommand,
    AddVmNicCommand,
    UpdateVmNicCommand,
    RemoveVmNicCommand,
    SetVmBootCommand,
    ListVmNicSourcesQuery,
    VmCreateOptionsQuery,
  ],
})
export class ServerVmsModule {}
