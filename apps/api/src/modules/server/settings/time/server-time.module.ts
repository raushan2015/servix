// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerTimeController } from './server-time.controller.js';

@Module({
  controllers: [ServerTimeController],
})
export class ServerTimeModule {}
