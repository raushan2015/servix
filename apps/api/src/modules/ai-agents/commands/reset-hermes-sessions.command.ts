// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ResetHermesSessionsInput } from '@servix/validation';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/sessions/reset — clears persisted Hermes chat sessions for the caller or the workspace. */
@Injectable()
export class ResetHermesSessionsCommand {
  constructor(private readonly actions: HostActions) {}

  execute(input: ResetHermesSessionsInput): Promise<{ cleared: number }> {
    return this.actions.run<{ cleared: number }>(
      'ai_agent.hermes_sessions_reset',
      'hermes',
      `Reset Hermes chat sessions (${input.scope})`,
      '/v1/runtime/hermes/sessions/reset',
      { orgId: currentOrgId(), userId: currentContext().userId, scope: input.scope },
      60_000,
    );
  }
}
