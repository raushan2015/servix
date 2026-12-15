// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ReniceProcessCommand } from './commands/renice-process.command.js';
import { SignalProcessesByNameCommand } from './commands/signal-processes-by-name.command.js';
import { SignalProcessesCommand } from './commands/signal-processes.command.js';
import { ListProcessesQuery } from './queries/list-processes.query.js';
import { ProcessDetailQuery } from './queries/process-detail.query.js';
import { ProcessEnvQuery } from './queries/process-env.query.js';
import { ProcessFilesQuery } from './queries/process-files.query.js';
import { ProcessSocketsQuery } from './queries/process-sockets.query.js';
import { ServerProcessesController } from './server-processes.controller.js';

@Module({ controllers: [ServerProcessesController], providers: [ReniceProcessCommand, SignalProcessesByNameCommand, SignalProcessesCommand, ListProcessesQuery, ProcessDetailQuery, ProcessEnvQuery, ProcessFilesQuery, ProcessSocketsQuery] })
export class ServerProcessesModule {}
