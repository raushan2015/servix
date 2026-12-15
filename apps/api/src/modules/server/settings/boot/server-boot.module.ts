// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { BootEntryActionCommand } from './commands/boot-entry-action.command.js';
import { InstallKernelCommand } from './commands/install-kernel.command.js';
import { KernelModuleCommand } from './commands/kernel-module.command.js';
import { RebootServerCommand } from './commands/reboot-server.command.js';
import { RegenerateInitramfsCommand } from './commands/regenerate-initramfs.command.js';
import { RemoveKernelCommand } from './commands/remove-kernel.command.js';
import { ResetBootloaderCommand } from './commands/reset-bootloader.command.js';
import { SaveBootloaderCommand } from './commands/save-bootloader.command.js';
import { SetBootOrderCommand } from './commands/set-boot-order.command.js';
import { SetDefaultKernelCommand } from './commands/set-default-kernel.command.js';
import { SetKernelParamsCommand } from './commands/set-kernel-params.command.js';
import { UpdateBootloaderCommand } from './commands/update-bootloader.command.js';
import { WriteBootloaderConfigCommand } from './commands/write-bootloader-config.command.js';
import { AvailableKernelsQuery } from './queries/available-kernels.query.js';
import { BootLogQuery } from './queries/boot-log.query.js';
import { BootOrderQuery } from './queries/boot-order.query.js';
import { BootSummaryQuery } from './queries/boot-summary.query.js';
import { BootloaderConfigQuery } from './queries/bootloader-config.query.js';
import { KernelConfigQuery } from './queries/kernel-config.query.js';
import { KernelInfoQuery } from './queries/kernel-info.query.js';
import { KernelModulesQuery } from './queries/kernel-modules.query.js';
import { ServerBootController } from './server-boot.controller.js';

@Module({ controllers: [ServerBootController], providers: [BootEntryActionCommand, InstallKernelCommand, KernelModuleCommand, RebootServerCommand, RegenerateInitramfsCommand, RemoveKernelCommand, ResetBootloaderCommand, SaveBootloaderCommand, SetBootOrderCommand, SetDefaultKernelCommand, SetKernelParamsCommand, UpdateBootloaderCommand, WriteBootloaderConfigCommand, AvailableKernelsQuery, BootLogQuery, BootOrderQuery, BootSummaryQuery, BootloaderConfigQuery, KernelConfigQuery, KernelInfoQuery, KernelModulesQuery] })
export class ServerBootModule {}
