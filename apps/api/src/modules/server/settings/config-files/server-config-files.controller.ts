// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ConfigDirEntry, ConfigFile } from '@servix/types';
import { configModeSchema, configPathQuery, configSearchQuery, configWriteSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { RestoreConfigFileCommand } from './commands/restore-config-file.command.js';
import { WriteConfigFileCommand } from './commands/write-config-file.command.js';
import { ConfigDirQuery } from './queries/config-dir.query.js';
import { ConfigFileQuery } from './queries/config-file.query.js';
import { ListConfigBackupsQuery } from './queries/list-config-backups.query.js';

/** System files under /etc. Owner only (they can hold credentials); saving also needs step-up. */
@ApiTags('Server Settings › Configuration Files')
@Controller('server/config-files')
export class ServerConfigFilesController {
  constructor(
    private readonly fileQ: ConfigFileQuery,
    private readonly dirQ: ConfigDirQuery,
    private readonly writeCmd: WriteConfigFileCommand,
    private readonly restoreCmd: RestoreConfigFileCommand,
    private readonly backupsQ: ListConfigBackupsQuery,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Read a file under /etc' })
  @Get()
  @RequirePermission('server:manage')
  file(@Query(zod(configPathQuery)) q: z.infer<typeof configPathQuery>) {
    return this.fileQ.run(q.path);
  }

  /** The agent's own pre-edit copies (<file>.servix-bak) — System Restore. */
  @ApiOperation({ summary: 'List the copies kept from before each edit' })
  @Get('backups')
  @RequirePermission('server:read')
  backups() {
    return this.backupsQ.run();
  }

  @ApiOperation({ summary: 'List a folder under /etc' })
  @Get('list')
  @RequirePermission('server:manage')
  list(@Query(zod(configPathQuery)) q: z.infer<typeof configPathQuery>) {
    return this.dirQ.run(q.path);
  }

  @ApiOperation({ summary: 'Save a file under /etc (the previous version is kept)' })
  @Post()
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  write(@Body(zod(configWriteSchema)) body: z.infer<typeof configWriteSchema>) {
    return this.writeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Restore a file to before its last save' })
  @Post('restore')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  restore(@Body(zod(configPathQuery)) body: z.infer<typeof configPathQuery>) {
    return this.restoreCmd.execute(body);
  }

  /** The kept previous version of one file, for a diff. */
  @ApiOperation({ summary: 'Get the backup copy of a file under /etc' })
  @Get('backup')
  @RequirePermission('server:manage')
  backup(@Query(zod(configPathQuery)) q: z.infer<typeof configPathQuery>) {
    return this.host.agent.get<{ path: string; content: string; modifiedAt: string | null }>(`/v1/config-files/backup?path=${encodeURIComponent(q.path)}`, 30_000);
  }

  @ApiOperation({ summary: 'Search for files under /etc' })
  @Get('search')
  @RequirePermission('server:manage')
  search(@Query(zod(configSearchQuery)) q: z.infer<typeof configSearchQuery>) {
    return this.host.agent.get<ConfigDirEntry[]>(`/v1/config-files/search?q=${encodeURIComponent(q.q)}`, 40_000);
  }

  @ApiOperation({ summary: 'Back up a file under /etc' })
  @Post('backup')
  @HttpCode(200)
  @RequirePermission('server:manage')
  makeBackup(@Body(zod(configPathQuery)) body: z.infer<typeof configPathQuery>) {
    return this.host.run<ConfigFile>('config.backup', body.path, `Backed up ${body.path}`, '/v1/config-files/backup', body);
  }

  @ApiOperation({ summary: 'Delete a file under /etc' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(configPathQuery)) body: z.infer<typeof configPathQuery>) {
    return this.host.run<{ ok: true }>('config.delete', body.path, `Deleted ${body.path}`, '/v1/config-files/delete', body);
  }

  @ApiOperation({ summary: 'Set a file\'s permissions' })
  @Post('mode')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  mode(@Body(zod(configModeSchema)) body: z.infer<typeof configModeSchema>) {
    return this.host.run<ConfigFile>('config.mode', body.path, `Changed permissions of ${body.path}`, '/v1/config-files/mode', body);
  }
}
