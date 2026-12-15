// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentActor, currentOrgId } from '../context/request-context.js';
import { DomainEventBus } from '../events/domain-event-bus.js';
import { HostAgentClient } from './host-agent.client.js';

/**
 * Every change on the host goes through here: the agent call, then an audit
 * + activity record ("Stopped container nginx") once it succeeded — or an audit
 * record of what was tried, when it did not.
 */
@Injectable()
export class HostActions {
  constructor(
    readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async run<T>(action: string, target: string, detail: string, path: string, body: unknown, timeoutMs?: number): Promise<T> {
    let result: T;
    try {
      result = await this.agent.post<T>(path, body, timeoutMs);
    } catch (e) {
      // What was tried and refused or failed is part of the record too.
      this.bus.emit('server.action_failed', { orgId: currentOrgId(), actor: currentActor(), action, target, detail, error: (e instanceof Error ? e.message : String(e)).slice(0, 500) });
      throw e;
    }
    this.bus.emit('server.action', { orgId: currentOrgId(), actor: currentActor(), action, target, detail });
    return result;
  }

  record(action: string, target: string, detail: string) {
    this.bus.emit('server.action', { orgId: currentOrgId(), actor: currentActor(), action, target, detail });
  }
}
