// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { cliTool, type RunUsage } from '@servix/ai';
import type { ChatAttachment, ChatCommandPolicy, ChatStep } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { RUN_COMMAND, withoutRecord } from './assistant-prompt.js';
import { activitiesOf, ActivityTracker } from './chat-activities.js';
import { clipEnd, OUTPUT_KEPT, stepsOf } from './chat-steps.js';
import { commandRisk, needsApproval } from './command-risk.js';

const POLL_MS = 1_000;
const MAX_SECONDS = 30 * 60;
/** Commands in one answer: an answer that needs more has lost its way. */
const MAX_COMMANDS = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const qs = (params: Record<string, string>) => new URLSearchParams(params).toString();

export interface AnswerJob {
  orgId: string;
  userId: string;
  userName: string;
  chatId: string;
  channel: string;
  messageId: string;
  cliKey: string;
  /** undefined: the plan's default model. */
  model?: string;
  system: string;
  prompt: string;
  /** Current turn delta alone (used when resuming an existing isolated Hermes session). */
  turnPrompt?: string;
  policy: ChatCommandPolicy;
}

interface HostRun {
  state: 'running' | 'exited' | 'cancelled';
  exitCode: number | null;
  lines: string[];
  next: number;
  calls: { key: string; name: string; args: Record<string, unknown> }[];
}

/**
 * Writes one answer of AI Chat: the agent CLI the server is signed in to runs once, on the server, and what it
 * says goes into the pending message as it arrives. What it wants done on the server comes here as a call of
 * run_command: the command is judged (command-risk.ts), then either run and written down with its output, or
 * left waiting for the person's yes — never run behind their back.
 */
@Injectable()
export class Assistant implements OnApplicationBootstrap {
  private readonly log = new Logger('Assistant');
  private readonly live = new Map<string, () => void>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  /** An answer that was being written when the API stopped will never end by itself: it is closed, and so are its commands. */
  async onApplicationBootstrap() {
    const stale = await this.prisma.chatMessage.findMany({ where: { status: 'pending' }, select: { id: true, content: true, steps: true, activities: true } }).catch(() => []);
    for (const m of stale) {
      const steps = stepsOf(m.steps).map((s) => (s.state === 'running' ? { ...s, state: 'expired' as const } : s));
      const activities = activitiesOf(m.activities).map((a) => (a.state === 'running' ? { ...a, state: 'failed' as const } : a));
      await this.prisma.chatMessage.update({ where: { id: m.id }, data: { status: 'failed', content: `${m.content ? `${m.content}\n\n` : ''}_The server restarted before this answer was finished._`, steps: steps as object[], activities: activities as object[] } });
    }
    // What the agent CLIs of those answers are still doing on the server is stopped too: this API follows none of them. No agent (tests, the agent not up yet): it stops its own leftovers when it starts.
    void this.agent.post('/v1/runtime/runs/cancel-all', {}, 60_000).catch(() => undefined);
  }

  start(job: AnswerJob) {
    void this.run(job);
  }

  /** Stops an answer that is being written; false when none is. */
  stop(messageId: string): boolean {
    const stop = this.live.get(messageId);
    stop?.();
    return !!stop;
  }

  /** Collects any files the AI agent created or modified inside this chat's workspace folder. */
  async collectAttachments(chatId: string): Promise<ChatAttachment[]> {
    if (!this.agent.configured) return [];
    return this.agent.post<ChatAttachment[]>('/v1/runtime/chat-files/collect', { chatId }, 60_000).catch((e: unknown) => {
      this.log.warn(`collect chat attachments failed: ${e instanceof Error ? e.message : String(e)}`);
      return [];
    });
  }

  /**
   * One command on the server, for a step that may run: its output and exit code go onto the step, and into the
   * audit log with the command itself. Used by an answer under way and by an approval given afterwards.
   */
  async execute(job: Pick<AnswerJob, 'orgId' | 'userId' | 'userName' | 'chatId' | 'channel'>, step: ChatStep, approved: boolean, timeoutSeconds = 120): Promise<ChatStep> {
    return (await this.exec(job, step, approved, timeoutSeconds)).step;
  }

  /** The same, with everything the command printed (the assistant reads more of it than is kept). */
  private async exec(job: Pick<AnswerJob, 'orgId' | 'userId' | 'userName' | 'chatId' | 'channel'>, step: ChatStep, approved: boolean, timeoutSeconds: number): Promise<{ step: ChatStep; output: string }> {
    const seconds = Math.min(1800, Math.max(5, Math.floor(timeoutSeconds) || 120));
    let exitCode = 1;
    let output = '';
    try {
      const r = await this.agent.post<{ code: number; output: string }>('/v1/runtime/exec', { command: step.command, timeoutSeconds: seconds }, (seconds + 30) * 1000);
      exitCode = r.code;
      output = r.output;
    } catch (e) {
      output = `The command could not be started: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.bus.emit('chat.command_ran', { orgId: job.orgId, actor: { type: 'user', id: job.userId, name: job.userName }, chatId: job.chatId, command: step.command.slice(0, 4_000), risk: step.risk, exitCode, approved, channel: job.channel });
    return { step: { ...step, state: 'ran', exitCode, output: clipEnd(output.trim(), OUTPUT_KEPT), approved }, output: output.trim() };
  }

  private async run(job: AnswerJob) {
    const tool = cliTool(job.cliKey)!;
    const started = performance.now();
    let text = '';
    let status: 'done' | 'failed' = 'done';
    let usage: RunUsage | null = null;
    let stopped = false;
    const steps: ChatStep[] = [];
    const tracker = new ActivityTracker();
    const save = (content?: string) => this.prisma.chatMessage.update({ where: { id: job.messageId }, data: { steps: steps as object[], activities: tracker.items as object[], ...(content !== undefined && { content }) } });
    try {
      const run = await this.agent.post<{ id: string }>(
        '/v1/runtime/runs',
        {
          orgId: job.orgId,
          userId: job.userId,
          chatId: job.chatId,
          tool: tool.key,
          prompt: job.prompt,
          ...(job.turnPrompt && { turnPrompt: job.turnPrompt }),
          systemPrompt: job.system,
          ...(job.model && { model: job.model }),
          maxSeconds: MAX_SECONDS,
          tools: [RUN_COMMAND],
        },
        120_000,
      );
      this.live.set(job.messageId, () => {
        stopped = true;
        void this.agent.post('/v1/runtime/runs/cancel', { id: run.id, orgId: job.orgId }, 60_000).catch(() => undefined);
      });
      const parse = tool.createParser!();
      const said: string[] = [];
      const errors: string[] = [];
      const answered = new Set<string>();
      let final: { ok: boolean; summary: string } | null = null;
      let cursor = 0;
      for (;;) {
        const batch = await this.agent.get<HostRun>(`/v1/runtime/runs/lines?${qs({ id: run.id, orgId: job.orgId, since: String(cursor) })}`, 30_000);
        let grew = false;
        let actChanged = false;
        for (const line of batch.lines) {
          const p = parse(line);
          usage = p.usage ?? usage;
          final = p.final ?? final;
          for (const e of p.events) {
            if (e.kind === 'text') said.push(e.text);
            if (e.kind === 'error') errors.push(e.text);
            grew ||= e.kind === 'text';
            actChanged ||= tracker.onEvent(e);
          }
        }
        cursor = batch.next;
        if (grew) await save(withoutRecord(said.join('\n\n')));
        else if (actChanged) await save();
        // One at a time, in the order they were asked: the second command of an answer may depend on the first.
        for (const call of batch.calls) {
          if (answered.has(call.key) || stopped) continue;
          answered.add(call.key);
          const result = await this.command(job, steps, tracker, call.args, save);
          await this.agent.post('/v1/runtime/runs/tool-result', { id: run.id, orgId: job.orgId, key: call.key, text: result.text, isError: result.isError }, 30_000).catch(() => undefined);
        }
        if (batch.state !== 'running' && batch.lines.length === 0) {
          const ok = final ? final.ok : batch.exitCode === 0;
          text = withoutRecord(final?.summary || said.join('\n\n'));
          if (stopped) text = text ? `${text}\n\n_Stopped._` : '_Stopped before answering._';
          else if (!ok) text = `${text ? `${text}\n\n` : ''}_${tool.name} could not answer${errors.length ? `: ${errors.at(-1)}` : ` (exit code ${batch.exitCode ?? '?'})`}_`;
          else if (!text) text = steps.some((s) => s.state === 'waiting') ? '_Waiting for your approval._' : '_The assistant returned an empty answer._';
          status = ok || (stopped && text !== '_Stopped before answering._') ? 'done' : 'failed';
          break;
        }
        if (batch.lines.length < 2000 && !batch.calls.length) await sleep(POLL_MS);
      }
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      status = 'failed';
      text = `${tool.name} could not answer: ${why}`;
      this.log.warn(`${tool.key}: ${why}`);
    } finally {
      this.live.delete(job.messageId);
    }
    // A command still marked as running when the answer ends was cut off with it.
    for (const [i, s] of steps.entries()) if (s.state === 'running') steps[i] = { ...s, state: 'expired' };
    tracker.finishAll(status === 'failed');
    const collected = await this.collectAttachments(job.chatId);
    if (!text && collected.length > 0) text = '_Attached the processed files below._';
    // updateMany: the conversation may have been deleted while this was being written — then there is nothing left to save.
    await this.prisma.chatMessage.updateMany({ where: { id: job.messageId }, data: { content: text, status, steps: steps as object[], activities: tracker.items as object[], ...(collected.length > 0 && { attachments: collected as object[] }) } });
    await this.prisma.chat.updateMany({ where: { id: job.chatId }, data: { lastMessageAt: new Date() } });
    const u = usage as RunUsage | null;
    this.log.log(`${tool.key} answered in ${Math.round((performance.now() - started) / 1000)} s: ${steps.filter((s) => s.state === 'ran').length} commands run, ${steps.filter((s) => s.state === 'waiting').length} waiting${u ? `, ${u.inputTokens + u.outputTokens} tokens` : ''}`);
  }

  /** A call of run_command: what goes back to the CLI. */
  private async command(job: AnswerJob, steps: ChatStep[], tracker: ActivityTracker, args: Record<string, unknown>, save: () => Promise<unknown>): Promise<{ text: string; isError: boolean }> {
    const command = typeof args.command === 'string' ? args.command.trim() : '';
    if (!command) return { text: 'Error: "command" is empty.', isError: true };
    if (command.length > 20_000) return { text: 'Error: the command is too long. Write a script to a file first, then run it.', isError: true };
    if (steps.length >= MAX_COMMANDS) return { text: `Error: this answer has already used ${MAX_COMMANDS} commands. Stop here, report what you found and did, and what is left.`, isError: true };
    const risk = commandRisk(command);
    const step: ChatStep = { id: randomUUID(), command, reason: typeof args.reason === 'string' && args.reason.trim() ? args.reason.trim().slice(0, 300) : null, risk, state: 'running', exitCode: null, output: null, approved: false, at: new Date().toISOString() };
    const i = steps.push(step) - 1;
    const waitApproval = needsApproval(job.policy, risk);
    tracker.onCommandStart(step.id, command, step.reason, waitApproval);
    if (waitApproval) {
      steps[i] = { ...step, state: 'waiting' };
      await save();
      return {
        text: `NOT RUN. This command needs ${job.userName}'s approval before it runs, and they have been asked. Do not try it again and do not reach the same result another way. End your answer now: say in one or two sentences what you want to run and why. When they have decided you are told, and the output comes with it.`,
        isError: false,
      };
    }
    await save();
    const done = await this.exec(job, step, false, Number(args.timeout_seconds) || 120);
    steps[i] = done.step;
    tracker.onCommandFinish(step.id, done.step.exitCode);
    await save();
    // The beginning (headings, the first error) and the end (the result) of a long output; the middle is named as left out.
    const out = done.output.length > 24_000 ? `${done.output.slice(0, 8_000)}\n\n[… ${done.output.length - 24_000} characters left out …]\n\n${done.output.slice(-16_000)}` : done.output;
    return { text: `exit code ${done.step.exitCode}\n${out || '(no output)'}`, isError: false };
  }
}
