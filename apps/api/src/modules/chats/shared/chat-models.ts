// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { cliTool, type CliToolDefinition } from '@servix/ai';
import type { ChatModelProvider, ChatModelRef } from '@servix/types';
import { badRequest } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { AgentTools } from '../../ai-agents/shared/agent-tools.js';

/** The model a plan answers with when none is chosen. */
export const DEFAULT_MODEL = 'default';
const LIST_TTL_MS = 30 * 60_000;

/**
 * Who can answer in AI Chat: every AI agent the server is signed in to (AI › AI Agents), with the models its
 * plan offers. Nothing is billed per token by Servix — an answer uses the plan the agent is signed in with.
 */
@Injectable()
export class ChatModels {
  private readonly lists = new Map<string, { at: number; models: { id: string; name: string }[] }>();
  private readonly reading = new Map<string, Promise<{ id: string; name: string }[]>>();
  private toolsGen = -1;

  constructor(
    private readonly tools: AgentTools,
    private readonly agent: HostAgentClient,
  ) {}

  async list(): Promise<ChatModelProvider[]> {
    const tools = await this.tools.signedIn();
    if (this.tools.generation !== this.toolsGen) {
      this.lists.clear();
      this.toolsGen = this.tools.generation;
    }
    // Side by side: each CLI that lists its models takes seconds the first time.
    const lists = await Promise.all(tools.map((tool) => this.modelsOf(tool)));
    return tools.map((tool, i) => ({
      tool: tool.key,
      name: tool.name,
      fromAccount: !!tool.chatModels?.command && lists[i]!.length > 0,
      models: [{ id: DEFAULT_MODEL, name: `${tool.name} (plan default)` }, ...lists[i]!],
    }));
  }

  /** The lists are asked from the agents again at the next read. */
  forget(): void {
    this.lists.clear();
    this.tools.forget();
  }

  /** The agent that answers a chat: the one chosen for it when it is still signed in, else managed Hermes when ready, else the first signed-in tool. */
  async pick(chat: { tool: string | null; model: string | null }): Promise<{ tool: CliToolDefinition; model: string } | null> {
    const tools = await this.tools.signedIn();
    const chosen = tools.find((t) => t.key === chat.tool);
    if (chosen) return { tool: chosen, model: chat.model ?? DEFAULT_MODEL };
    const preferred = tools.find((t) => t.key === 'hermes') ?? tools[0];
    return preferred ? { tool: preferred, model: DEFAULT_MODEL } : null;
  }

  /** A choice made in the chat: the agent must be signed in. */
  async require(key: string): Promise<CliToolDefinition> {
    const tool = (await this.tools.signedIn()).find((t) => t.key === key);
    if (!tool) throw badRequest('AGENT_NOT_SIGNED_IN', `${cliTool(key)?.name ?? 'This AI agent'} is not signed in on this server — sign in under AI › AI Agents`);
    return tool;
  }

  async ref(key: string | null, model: string | null): Promise<ChatModelRef | null> {
    const tool = key ? cliTool(key) : undefined;
    if (!tool) return null;
    const id = model ?? DEFAULT_MODEL;
    const known = id === DEFAULT_MODEL ? null : (this.lists.get(tool.key)?.models ?? tool.chatModels?.list ?? []).find((m) => m.id === id);
    return { tool: tool.key, toolName: tool.name, id, name: id === DEFAULT_MODEL ? `${tool.name} (plan default)` : (known?.name ?? id) };
  }

  /**
   * The models beside the default: the CLI's fixed list, or what it prints on the server. That takes seconds,
   * so a list older than half an hour is still given at once and read again behind it.
   */
  private async modelsOf(tool: CliToolDefinition): Promise<{ id: string; name: string }[]> {
    const fixed = tool.chatModels?.list ?? [];
    const command = tool.chatModels?.command;
    if (!command) return fixed;
    const have = this.lists.get(tool.key);
    if (have && Date.now() - have.at < LIST_TTL_MS) return have.models;
    const reading = this.reading.get(tool.key) ?? this.read(tool.key, command);
    if (have) return have.models;
    const models = await reading;
    return models.length ? models : fixed;
  }

  private read(key: string, command: string): Promise<{ id: string; name: string }[]> {
    const reading = this.agent
      .post<{ code: number; output: string }>('/v1/runtime/exec', { command, timeoutSeconds: 45 }, 60_000)
      .then((r) =>
        r.code !== 0
          ? []
          : r.output
              .split('\n')
              .map((l) => l.split('\t'))
              .filter((c) => c.length >= 2 && /^[\w.:@/-]{1,100}$/.test(c[0]!.trim()))
              .map((c) => ({ id: c[0]!.trim(), name: c[1]!.trim() })),
      )
      .catch(() => [])
      .then((models) => {
        // An empty answer (the agent signed out meanwhile) is asked again next time.
        if (models.length) this.lists.set(key, { at: Date.now(), models });
        this.reading.delete(key);
        return models;
      });
    this.reading.set(key, reading);
    return reading;
  }
}
