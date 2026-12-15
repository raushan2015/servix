// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { processReniceSchema, processSignalByNameSchema, processSignalSchema } from '@servix/validation';
import { z } from 'zod';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { ReniceProcessCommand } from './commands/renice-process.command.js';
import { SignalProcessesByNameCommand } from './commands/signal-processes-by-name.command.js';
import { SignalProcessesCommand } from './commands/signal-processes.command.js';
import { ListProcessesQuery } from './queries/list-processes.query.js';
import { ProcessDetailQuery } from './queries/process-detail.query.js';
import { ProcessEnvQuery } from './queries/process-env.query.js';
import { ProcessFilesQuery } from './queries/process-files.query.js';
import { ProcessSocketsQuery } from './queries/process-sockets.query.js';

const pidParam = z.coerce.number().int().min(1).max(4_194_304);

/**
 * My Server › Settings › Processes. Reads: server:read; a process's
 * environment and every signal/priority change: server:manage (owner).
 */
@ApiTags('Server Settings › Processes')
@Controller('server/processes')
export class ServerProcessesController {
  constructor(
    private readonly listQ: ListProcessesQuery,
    private readonly detailQ: ProcessDetailQuery,
    private readonly envQ: ProcessEnvQuery,
    private readonly filesQ: ProcessFilesQuery,
    private readonly socketsQ: ProcessSocketsQuery,
    private readonly signalCmd: SignalProcessesCommand,
    private readonly byNameCmd: SignalProcessesByNameCommand,
    private readonly reniceCmd: ReniceProcessCommand,
  ) {}

  @ApiOperation({ summary: 'List processes with CPU and memory use' })
  @Get()
  @RequirePermission('server:read')
  list() {
    return this.listQ.run();
  }

  @ApiOperation({ summary: 'Get a process' })
  @Get(':pid')
  @RequirePermission('server:read')
  detail(@Param('pid', zod(pidParam)) pid: number) {
    return this.detailQ.run(pid);
  }

  /** Environment variables can hold credentials even with masking: owner only. */
  @ApiOperation({ summary: 'Get a process\'s environment (secret-looking values hidden)' })
  @Get(':pid/env')
  @RequirePermission('server:manage')
  env(@Param('pid', zod(pidParam)) pid: number) {
    return this.envQ.run(pid);
  }

  @ApiOperation({ summary: 'List a process\'s open files' })
  @Get(':pid/files')
  @RequirePermission('server:read')
  files(@Param('pid', zod(pidParam)) pid: number) {
    return this.filesQ.run(pid);
  }

  @ApiOperation({ summary: 'List a process\'s network sockets' })
  @Get(':pid/sockets')
  @RequirePermission('server:read')
  sockets(@Param('pid', zod(pidParam)) pid: number) {
    return this.socketsQ.run(pid);
  }

  @ApiOperation({ summary: 'Send a signal to processes' })
  @Post('signal')
  @HttpCode(200)
  @RequirePermission('server:manage')
  signal(@Body(zod(processSignalSchema)) body: z.infer<typeof processSignalSchema>) {
    return this.signalCmd.execute(body);
  }

  @ApiOperation({ summary: 'Send a signal to every process with a name' })
  @Post('signal-name')
  @HttpCode(200)
  @RequirePermission('server:manage')
  signalByName(@Body(zod(processSignalByNameSchema)) body: z.infer<typeof processSignalByNameSchema>) {
    return this.byNameCmd.execute(body);
  }

  @ApiOperation({ summary: 'Change a process\'s priority' })
  @Post('renice')
  @HttpCode(200)
  @RequirePermission('server:manage')
  renice(@Body(zod(processReniceSchema)) body: z.infer<typeof processReniceSchema>) {
    return this.reniceCmd.execute(body);
  }
}
