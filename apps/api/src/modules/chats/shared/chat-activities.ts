// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { classifyActivityEvent, classifyShellActivity, type RunEvent } from '@servix/ai';
import type { ChatActivity } from '@servix/types';

export const MAX_ACTIVITIES = 80;

const VALID_ACTIONS = new Set([
  'thinking',
  'reading',
  'searching',
  'writing',
  'editing',
  'creating',
  'deleting',
  'fetching',
  'running',
  'planning',
]);

/** Validates and extracts stored activities from a ChatMessage.activities JSON column. */
export function activitiesOf(value: unknown): ChatActivity[] {
  if (!Array.isArray(value)) return [];
  return (value as ChatActivity[]).filter(
    (a) =>
      a &&
      typeof a === 'object' &&
      typeof a.id === 'string' &&
      typeof a.action === 'string' &&
      VALID_ACTIONS.has(a.action) &&
      typeof a.target === 'string' &&
      (a.state === 'running' || a.state === 'done' || a.state === 'failed'),
  );
}

/** Tracks real-time CLI stream events and Servix `run_command` steps as a clean bounded ChatActivity[] list. */
export class ActivityTracker {
  readonly items: ChatActivity[] = [];
  private readonly stepToActivity = new Map<string, string>();
  private readonly activeStepActivityIds = new Set<string>();
  private pendingStreamRunId: string | null = null;

  private push(entry: Omit<ChatActivity, 'id' | 'at'> & { state?: ChatActivity['state'] }): ChatActivity {
    const item: ChatActivity = {
      id: randomUUID(),
      action: entry.action,
      target: entry.target,
      tool: entry.tool ?? null,
      state: entry.state ?? 'running',
      at: new Date().toISOString(),
    };
    this.items.push(item);
    if (this.items.length > MAX_ACTIVITIES) this.items.shift();
    return item;
  }

  private finishNonCommandRunning(failed = false): boolean {
    let changed = false;
    for (let i = 0; i < this.items.length; i++) {
      const cur = this.items[i]!;
      if (cur.state === 'running' && !this.activeStepActivityIds.has(cur.id)) {
        this.items[i] = { ...cur, state: failed ? 'failed' : 'done' };
        changed = true;
      }
    }
    return changed;
  }

  onEvent(event: RunEvent): boolean {
    if (event.kind === 'tool_result' || event.kind === 'error') {
      const idx = this.items.findLastIndex(
        (a) => a.state === 'running' && a.action !== 'thinking' && !this.activeStepActivityIds.has(a.id),
      );
      if (idx < 0) return false;
      const cur = this.items[idx]!;
      this.items[idx] = { ...cur, state: event.kind === 'error' ? 'failed' : 'done' };
      return true;
    }

    if (event.kind === 'text') {
      let changed = false;
      for (let i = 0; i < this.items.length; i++) {
        const cur = this.items[i]!;
        if (cur.state === 'running' && !this.activeStepActivityIds.has(cur.id) && (cur.action === 'thinking' || cur.tool !== 'run_command')) {
          this.items[i] = { ...cur, state: 'done' };
          changed = true;
        }
      }
      return changed;
    }

    const cls = classifyActivityEvent(event);
    if (!cls) return false;

    if (cls.isServixRunCommand) {
      if (this.pendingStreamRunId || this.activeStepActivityIds.size > 0) return false;
      const prevChanged = this.finishNonCommandRunning();
      const created = this.push({ action: cls.action, target: cls.target, tool: 'run_command', state: 'running' });
      this.pendingStreamRunId = created.id;
      return prevChanged || true;
    }

    if (cls.action === 'thinking') {
      const last = this.items.at(-1);
      if (last && last.state === 'running' && last.action === 'thinking') {
        if (last.target === cls.target) return false;
        this.items[this.items.length - 1] = { ...last, target: cls.target };
        return true;
      }
      this.finishNonCommandRunning();
      this.push({ action: 'thinking', target: cls.target, tool: null, state: 'running' });
      return true;
    }

    this.finishNonCommandRunning();
    this.push({ action: cls.action, target: cls.target, tool: cls.tool, state: 'running' });
    return true;
  }

  onCommandStart(stepId: string, command: string, reason: string | null, waitingApproval: boolean): boolean {
    this.finishNonCommandRunning();
    const { action, target } = classifyShellActivity(command, reason);
    const nextState: ChatActivity['state'] = waitingApproval ? 'done' : 'running';

    if (this.pendingStreamRunId) {
      const streamId = this.pendingStreamRunId;
      this.pendingStreamRunId = null;
      const idx = this.items.findIndex((a) => a.id === streamId);
      if (idx >= 0) {
        this.items[idx] = { ...this.items[idx]!, action, target, tool: 'run_command', state: nextState };
        if (!waitingApproval) {
          this.stepToActivity.set(stepId, streamId);
          this.activeStepActivityIds.add(streamId);
        }
        return true;
      }
    }

    const created = this.push({ action, target, tool: 'run_command', state: nextState });
    if (!waitingApproval) {
      this.stepToActivity.set(stepId, created.id);
      this.activeStepActivityIds.add(created.id);
    }
    return true;
  }

  onCommandFinish(stepId: string, exitCode: number | null): boolean {
    const actId = this.stepToActivity.get(stepId);
    if (!actId) return false;
    this.stepToActivity.delete(stepId);
    this.activeStepActivityIds.delete(actId);
    const idx = this.items.findIndex((a) => a.id === actId);
    if (idx < 0) return false;
    this.items[idx] = { ...this.items[idx]!, state: exitCode === 0 ? 'done' : 'failed' };
    return true;
  }

  finishAll(failed: boolean): boolean {
    let changed = false;
    this.pendingStreamRunId = null;
    this.activeStepActivityIds.clear();
    for (let i = 0; i < this.items.length; i++) {
      const cur = this.items[i]!;
      if (cur.state === 'running') {
        this.items[i] = { ...cur, state: failed ? 'failed' : 'done' };
        changed = true;
      }
    }
    return changed;
  }
}
