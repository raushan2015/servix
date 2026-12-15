// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { HostAgentModule } from '../../../../core/host-agent/host-agent.module.js';
import { ServerToolsController } from './server-tools.controller.js';

@Module({
  imports: [HostAgentModule],
  controllers: [ServerToolsController],
})
export class ServerToolsModule {}
