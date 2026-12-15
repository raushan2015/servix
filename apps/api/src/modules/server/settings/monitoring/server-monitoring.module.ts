// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerMonitoringController } from './server-monitoring.controller.js';
import { HostAgentModule } from '../../../../core/host-agent/host-agent.module.js';

@Module({
  imports: [HostAgentModule],
  controllers: [ServerMonitoringController],
})
export class ServerMonitoringModule {}
