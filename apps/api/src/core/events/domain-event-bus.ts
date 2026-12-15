// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { DomainEvents, EventName } from '@servix/events';

/** Fan-out channel every handler interested in *all* events listens on. */
export const ANY_EVENT = 'domain.any';

export interface AnyEvent<K extends EventName = EventName> {
  name: K;
  payload: DomainEvents[K];
}

/**
 * Typed domain events (docs/BACKEND-ARCHITECTURE.md §7). Services call
 * `emit` *after* their transaction commits. Handlers run asynchronously and
 * their failures are logged, never propagated to the request.
 */
@Injectable()
export class DomainEventBus {
  private readonly logger = new Logger('DomainEvents');

  constructor(private readonly emitter: EventEmitter2) {}

  emit<K extends EventName>(name: K, payload: DomainEvents[K]): void {
    const any: AnyEvent<K> = { name, payload };
    for (const [event, data] of [
      [name, payload],
      [ANY_EVENT, any],
    ] as const) {
      this.emitter.emitAsync(event, data).catch((err: unknown) => {
        this.logger.error(`Handler for ${event} failed: ${err instanceof Error ? err.stack : String(err)}`);
      });
    }
  }
}
