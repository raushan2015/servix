// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { EventName, EventPayload } from '@servix/events';
import { RequestContextStore } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

@Injectable()
export class ConnectEventRecorder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async record<K extends EventName>(opts: {
    orgId: string;
    peerId?: string | null;
    peerInstallationId?: string | null;
    peerName?: string | null;
    kind: string;
    detail?: string | null;
    actorUserId?: string | null;
    correlationId?: string | null;
    eventName?: K;
    eventPayload?: Omit<EventPayload<K>, 'orgId' | 'actor'>;
  }): Promise<void> {
    const ctx = RequestContextStore.get();
    const actor = ctx?.userId
      ? { type: 'user' as const, id: ctx.userId, name: ctx.userName ?? 'User' }
      : { type: 'system' as const, id: null, name: 'Servix Connect' };

    await this.prisma.connectEvent.create({
      data: {
        organizationId: opts.orgId,
        peerId: opts.peerId ?? null,
        peerInstallationId: opts.peerInstallationId ?? null,
        peerName: opts.peerName ?? null,
        kind: opts.kind,
        detail: opts.detail ?? null,
        actorUserId: opts.actorUserId ?? (actor.type === 'user' ? actor.id : null),
        correlationId: opts.correlationId ?? ctx?.requestId ?? null,
      },
    });

    if (opts.eventName && opts.eventPayload) {
      this.bus.emit(opts.eventName, {
        orgId: opts.orgId,
        actor,
        ...opts.eventPayload,
      } as EventPayload<K>);
    }
  }
}
