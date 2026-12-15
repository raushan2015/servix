// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { HostAgentModule } from '../../../../core/host-agent/host-agent.module.js';
import { ServerAdvancedController } from './server-advanced.controller.js';

@Module({
  imports: [HostAgentModule],
  controllers: [ServerAdvancedController],
})
export class ServerAdvancedModule {}
