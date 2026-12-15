// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  bootDefaultSchema,
  bootEntryActionSchema,
  bootloaderContentSchema,
  bootloaderSaveSchema,
  bootOrderSchema,
  kernelConfigQuery,
  kernelInstallSchema,
  kernelModuleSchema,
  kernelParamsSchema,
  kernelRemoveSchema,
  rebootSchema,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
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

const bootLogQuery = z.object({ lines: z.coerce.number().int().min(10).max(5000).default(400) });

/**
 * My Server › Settings › Boot & Kernel. Reads: server:read. Changes: server:manage
 * (owner); anything that can stop the server from booting also needs step-up.
 */
@ApiTags('Server Settings › Boot & Kernel')
@Controller('server/boot')
export class ServerBootController {
  constructor(
    private readonly summaryQ: BootSummaryQuery,
    private readonly kernelQ: KernelInfoQuery,
    private readonly bootloaderQ: BootloaderConfigQuery,
    private readonly orderQ: BootOrderQuery,
    private readonly modulesQ: KernelModulesQuery,
    private readonly logQ: BootLogQuery,
    private readonly configQ: KernelConfigQuery,
    private readonly availableQ: AvailableKernelsQuery,
    private readonly saveCmd: SaveBootloaderCommand,
    private readonly writeCmd: WriteBootloaderConfigCommand,
    private readonly resetCmd: ResetBootloaderCommand,
    private readonly updateCmd: UpdateBootloaderCommand,
    private readonly paramsCmd: SetKernelParamsCommand,
    private readonly defaultCmd: SetDefaultKernelCommand,
    private readonly orderCmd: SetBootOrderCommand,
    private readonly entryCmd: BootEntryActionCommand,
    private readonly moduleCmd: KernelModuleCommand,
    private readonly initramfsCmd: RegenerateInitramfsCommand,
    private readonly installCmd: InstallKernelCommand,
    private readonly removeCmd: RemoveKernelCommand,
    private readonly rebootCmd: RebootServerCommand,
  ) {}

  // ── Reads ──
  @ApiOperation({ summary: 'Get the boot summary: mode, default entry, kernels' })
  @Get()
  @RequirePermission('server:read')
  summary() {
    return this.summaryQ.run();
  }

  @ApiOperation({ summary: 'Get the running kernel and hardware support' })
  @Get('kernel')
  @RequirePermission('server:read')
  kernel() {
    return this.kernelQ.run();
  }

  @ApiOperation({ summary: 'Get the bootloader configuration and menu entries' })
  @Get('bootloader')
  @RequirePermission('server:read')
  bootloader() {
    return this.bootloaderQ.run();
  }

  @ApiOperation({ summary: 'List UEFI boot entries in firmware order' })
  @Get('order')
  @RequirePermission('server:read')
  order() {
    return this.orderQ.run();
  }

  @ApiOperation({ summary: 'List loaded kernel modules' })
  @Get('modules')
  @RequirePermission('server:read')
  modules() {
    return this.modulesQ.run();
  }

  @ApiOperation({ summary: 'Get the log of this boot' })
  @Get('logs')
  @RequirePermission('server:read')
  logs(@Query(zod(bootLogQuery)) q: z.infer<typeof bootLogQuery>) {
    return this.logQ.run(q.lines);
  }

  @ApiOperation({ summary: 'Get a kernel\'s build configuration' })
  @Get('kernel-config')
  @RequirePermission('server:read')
  kernelConfig(@Query(zod(kernelConfigQuery)) q: z.infer<typeof kernelConfigQuery>) {
    return this.configQ.run(q.version);
  }

  @ApiOperation({ summary: 'List kernels that can be installed' })
  @Get('available')
  @RequirePermission('server:manage')
  available() {
    return this.availableQ.run();
  }

  // ── Changes ──
  @ApiOperation({ summary: 'Set the default boot entry and menu timeout' })
  @Post('bootloader')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  save(@Body(zod(bootloaderSaveSchema)) body: z.infer<typeof bootloaderSaveSchema>) {
    return this.saveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Replace the bootloader configuration file' })
  @Post('bootloader/content')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  write(@Body(zod(bootloaderContentSchema)) body: z.infer<typeof bootloaderContentSchema>) {
    return this.writeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Restore the bootloader configuration from before Servix' })
  @Post('bootloader/reset')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reset() {
    return this.resetCmd.execute();
  }

  @ApiOperation({ summary: 'Regenerate the boot menu' })
  @Post('bootloader/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  update() {
    return this.updateCmd.execute();
  }

  @ApiOperation({ summary: 'Set kernel boot parameters' })
  @Post('params')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  params(@Body(zod(kernelParamsSchema)) body: z.infer<typeof kernelParamsSchema>) {
    return this.paramsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the default boot entry' })
  @Post('default')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setDefault(@Body(zod(bootDefaultSchema)) body: z.infer<typeof bootDefaultSchema>) {
    return this.defaultCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the UEFI boot order' })
  @Post('order')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setOrder(@Body(zod(bootOrderSchema)) body: z.infer<typeof bootOrderSchema>) {
    return this.orderCmd.execute(body);
  }

  @ApiOperation({ summary: 'Enable, disable or boot once a UEFI entry' })
  @Post('order/entry')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  entry(@Body(zod(bootEntryActionSchema)) body: z.infer<typeof bootEntryActionSchema>) {
    return this.entryCmd.execute(body);
  }

  @ApiOperation({ summary: 'Load or unload a kernel module' })
  @Post('modules')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  module(@Body(zod(kernelModuleSchema)) body: z.infer<typeof kernelModuleSchema>) {
    return this.moduleCmd.execute(body);
  }

  @ApiOperation({ summary: 'Rebuild the initramfs' })
  @Post('initramfs')
  @HttpCode(200)
  @RequirePermission('server:manage')
  initramfs() {
    return this.initramfsCmd.execute();
  }

  @ApiOperation({ summary: 'Install a kernel' })
  @Post('kernels/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install(@Body(zod(kernelInstallSchema)) body: z.infer<typeof kernelInstallSchema>) {
    return this.installCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a kernel' })
  @Post('kernels/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(kernelRemoveSchema)) body: z.infer<typeof kernelRemoveSchema>) {
    return this.removeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Reboot (normally, into firmware setup, recovery or one entry)' })
  @Post('reboot')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reboot(@Body(zod(rebootSchema)) body: z.infer<typeof rebootSchema>) {
    return this.rebootCmd.execute(body);
  }
}
