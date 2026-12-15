// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CacheService } from '../redis/redis.module.js';
import { ANY_EVENT, type AnyEvent } from './domain-event-bus.js';

/** Whatever happened changed something: the organization's cached read models are dropped. */
@Injectable()
export class CoreEventHandlers {
  constructor(private readonly cache: CacheService) {}

  @OnEvent(ANY_EVENT, { async: true, promisify: true })
  async onAny({ payload }: AnyEvent) {
    await this.cache.invalidateOrg(payload.orgId);
  }
}
