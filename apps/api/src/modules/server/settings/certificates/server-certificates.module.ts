// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerCertificatesController } from './server-certificates.controller.js';

@Module({
  controllers: [ServerCertificatesController],
})
export class ServerCertificatesModule {}
