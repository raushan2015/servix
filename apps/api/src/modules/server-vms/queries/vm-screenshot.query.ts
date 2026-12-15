// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/:name/screen — current screen of a running VM (PNG). */
@Injectable()
export class VmScreenshotQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string, res: Response): Promise<void> {
    return this.agent.download(`/v1/vms/screenshot?name=${encodeURIComponent(name)}`, res);
  }
}
