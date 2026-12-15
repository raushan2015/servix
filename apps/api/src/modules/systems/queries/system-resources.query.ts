// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SystemResources } from '@servix/types';
import { ResourceSampler } from '../shared/resource-sampler.js';

/** GET /systems/resources — Infrastructure Resources gauges. */
@Injectable()
export class SystemResourcesQuery {
  constructor(private readonly sampler: ResourceSampler) {}

  run(window: 'now' | '24h' = 'now'): Promise<SystemResources> {
    return this.sampler.read(window);
  }
}
