// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { CiRepository } from '@servix/types';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { requireCiOwner } from '../ci-access.js';

@Injectable()
export class CiRepositoriesQuery {
  constructor(private agent: HostAgentClient) {}

  run(): Promise<CiRepository[]> {
    requireCiOwner();
    return this.agent.get('/v1/ci/repositories', 45000);
  }
}
