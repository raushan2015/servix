// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerTerminalController } from './server-terminal.controller.js';
import { HostAgentModule } from '../../../../core/host-agent/host-agent.module.js';

@Module({
  imports: [HostAgentModule],
  controllers: [ServerTerminalController],
})
export class ServerTerminalModule {}
