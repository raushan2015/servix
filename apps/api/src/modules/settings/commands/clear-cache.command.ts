// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { CacheService } from '../../../core/redis/redis.module.js';

/** POST /settings/cache/clear — drops this organization's cached read models. */
@Injectable()
export class ClearCacheCommand {
  constructor(
    private readonly cache: CacheService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(): Promise<{ cleared: true }> {
    await this.cache.invalidateOrg(currentOrgId());
    this.bus.emit('cache.cleared', { orgId: currentOrgId(), actor: currentActor() });
    return { cleared: true };
  }
}
