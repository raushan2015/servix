// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { FsInfoQuery } from './queries/fs-info.query.js';
import { GetDriveQuery } from './queries/get-drive.query.js';
import { MountContentsQuery } from './queries/mount-contents.query.js';
import { StorageOverviewQuery } from './queries/storage-overview.query.js';
import { AddNetworkDriveCommand } from './commands/add-network-drive.command.js';
import { AddSwapFileCommand } from './commands/add-swap-file.command.js';
import { InstallNetworkDriveToolsCommand } from './commands/install-network-drive-tools.command.js';
import { MountNetworkDriveCommand } from './commands/mount-network-drive.command.js';
import { RemoveNetworkDriveCommand } from './commands/remove-network-drive.command.js';
import { UnmountNetworkDriveCommand } from './commands/unmount-network-drive.command.js';
import { NetworkDrivesQuery } from './queries/network-drives.query.js';
import { BenchmarkDriveCommand } from './commands/benchmark-drive.command.js';
import { RemoveSwapCommand } from './commands/remove-swap.command.js';
import { SetSwappinessCommand } from './commands/set-swappiness.command.js';
import { SwapOverviewQuery } from './queries/swap-overview.query.js';
import { CheckFilesystemCommand } from './commands/check-filesystem.command.js';
import { CreatePartitionCommand } from './commands/create-partition.command.js';
import { DeletePartitionCommand } from './commands/delete-partition.command.js';
import { FormatStorageCommand } from './commands/format-storage.command.js';
import { MountPartitionCommand } from './commands/mount-partition.command.js';
import { RenameDriveCommand } from './commands/rename-drive.command.js';
import { RepairFilesystemCommand } from './commands/repair-filesystem.command.js';
import { RescanStorageCommand } from './commands/rescan-storage.command.js';
import { SetPartitionLabelCommand } from './commands/set-partition-label.command.js';
import { SmartSelfTestCommand } from './commands/smart-self-test.command.js';
import { UnmountPartitionCommand } from './commands/unmount-partition.command.js';
import { WipeDriveCommand } from './commands/wipe-drive.command.js';
import { ServerEncryptionController } from './server-encryption.controller.js';
import { ServerNfsExportsController } from './server-nfs-exports.controller.js';
import { ServerStorageController } from './server-storage.controller.js';

@Module({ controllers: [ServerStorageController, ServerNfsExportsController, ServerEncryptionController], providers: [NetworkDrivesQuery, AddNetworkDriveCommand, MountNetworkDriveCommand, UnmountNetworkDriveCommand, RemoveNetworkDriveCommand, InstallNetworkDriveToolsCommand, SwapOverviewQuery, AddSwapFileCommand, RemoveSwapCommand, SetSwappinessCommand, FsInfoQuery, GetDriveQuery, MountContentsQuery, StorageOverviewQuery, BenchmarkDriveCommand, CheckFilesystemCommand, CreatePartitionCommand, DeletePartitionCommand, FormatStorageCommand, MountPartitionCommand, RenameDriveCommand, RepairFilesystemCommand, RescanStorageCommand, SetPartitionLabelCommand, SmartSelfTestCommand, UnmountPartitionCommand, WipeDriveCommand] })
export class ServerStorageModule {}
