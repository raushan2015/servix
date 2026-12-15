// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AiAgentsOverview } from '@servix/types';
import { AgentTools } from '../shared/agent-tools.js';

/** GET /ai-agents — this server as the installer sees it, and every AI agent Servix can put on it. */
@Injectable()
export class AiAgentsOverviewQuery {
  constructor(private readonly tools: AgentTools) {}

  run(fresh: boolean): Promise<AiAgentsOverview> {
    return this.tools.overview(fresh);
  }
}
