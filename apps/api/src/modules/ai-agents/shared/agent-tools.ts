// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { aiProviderDefinition, CLI_TOOLS, cliTool, type CliToolDefinition } from '@servix/ai';
import type { AiAgentsOverview, AiAgentTool, RuntimeDetection, RuntimeToolStatus } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

const TTL_MS = 2 * 60_000;

/**
 * The AI agents on this server as the host agent answers for them: installed, version, newer release, signed in.
 * Asking takes seconds (each tool is started to say who is signed in), so an answer is kept for two minutes;
 * whatever changes it here (an install ending, a sign-out, a terminal closing) asks again.
 */
@Injectable()
export class AgentTools {
  private have: { at: number; overview: AiAgentsOverview } | null = null;
  private asking: Promise<AiAgentsOverview> | null = null;
  private gen = 0;

  constructor(private readonly agent: HostAgentClient) {}

  /** `fresh`: ask the server now, and the makers for their newest releases. */
  async overview(fresh = false): Promise<AiAgentsOverview> {
    if (!fresh && this.have && Date.now() - this.have.at < TTL_MS) return this.have.overview;
    if (fresh) this.asking = null;
    this.asking ??= this.ask(fresh).finally(() => (this.asking = null));
    return this.asking;
  }

  forget(): void {
    this.gen++;
    this.have = null;
    this.asking = null;
  }

  get generation(): number {
    return this.gen;
  }

  /** The tools a chat can be answered by right now: installed and signed in. A tool that is no agent itself (Orca) answers nothing. */
  async signedIn(): Promise<CliToolDefinition[]> {
    const { tools } = await this.overview();
    return tools.filter((t) => t.installed && t.signedIn).map((t) => cliTool(t.key)!).filter((t) => !!t.headless);
  }

  private async ask(fresh: boolean): Promise<AiAgentsOverview> {
    const g = this.gen;
    const keys = CLI_TOOLS.map((t) => t.key).join(',');
    const [server, status] = await Promise.all([
      this.agent.get<RuntimeDetection>('/v1/runtime/detect', 60_000),
      this.agent.get<RuntimeToolStatus[]>(`/v1/runtime/tools?${new URLSearchParams({ tools: keys, ...(fresh && { fresh: 'true' }) })}`, 120_000),
    ]);
    const tools: AiAgentTool[] = status.map((s) => {
      const tool = cliTool(s.key)!;
      const sub = tool.providerKey ? aiProviderDefinition(tool.providerKey)?.subscription : undefined;
      return { ...s, vendor: tool.vendor, homepage: tool.homepage, docs: tool.docs, server: tool.server === true, plans: sub?.plans ?? [], billing: sub?.billing ?? '', policy: sub?.policy ?? null };
    });
    const overview = { server, tools, checkedAt: new Date().toISOString() };
    if (g === this.gen) this.have = { at: Date.now(), overview };
    return overview;
  }
}
