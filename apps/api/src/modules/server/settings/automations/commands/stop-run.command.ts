// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationStopResult } from '@servix/types';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/automations/runs/:runId/stop — terminate a specific running execution by run ID. */
@Injectable()
export class StopRunCommand {
  constructor(
    private readonly host: HostActions,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(runId: string): Promise<AutomationStopResult> {
    const res = await this.host.run<AutomationStopResult>(
      'automation.stop',
      runId,
      `Stopped automation run ${runId}`,
      '/v1/automations/stop',
      { runId },
      30_000,
    );

    this.bus.emit('automation.run_stopped', {
      orgId: currentOrgId(),
      actor: currentActor(),
      automationId: res.automationId,
      runId: res.runId,
    });
    return res;
  }
}
