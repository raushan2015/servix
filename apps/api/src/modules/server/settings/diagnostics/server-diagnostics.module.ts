import { Module } from '@nestjs/common';
import { ServerDiagnosticsController } from './server-diagnostics.controller.js';

@Module({
  controllers: [ServerDiagnosticsController],
})
export class ServerDiagnosticsModule {}
