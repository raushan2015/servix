// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerDnsController } from './server-dns.controller.js';

@Module({
  controllers: [ServerDnsController],
})
export class ServerDnsModule {}
