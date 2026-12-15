// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { cliTool } from '../src/index.js';

const run = (tool: string, lines: unknown[]) => {
  const parse = cliTool(tool)!.createParser!();
  return lines.map((l) => parse(typeof l === 'string' ? l : JSON.stringify(l)));
};

describe('Claude Code stream-json', () => {
  it('turns messages, tool calls and the result into events, usage and a verdict', () => {
    const out = run('claude-code', [
      { type: 'system', subtype: 'init', model: 'claude-opus-5-5', cwd: '/workspaces/p' },
      { type: 'assistant', message: { content: [{ type: 'text', text: 'Reading the project.' }, { type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', content: [{ type: 'text', text: '12 passed' }] }] } },
      { type: 'result', subtype: 'success', is_error: false, result: 'TASK COMPLETED', total_cost_usd: 0.42, usage: { input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 50 } },
    ]);
    expect(out[0]).toMatchObject({ model: 'claude-opus-5-5', events: [{ kind: 'system' }] });
    expect(out[1]!.events).toEqual([
      { kind: 'text', text: 'Reading the project.' },
      { kind: 'tool', text: 'Bash: npm test' },
    ]);
    expect(out[2]!.events).toEqual([{ kind: 'tool_result', text: '12 passed' }]);
    expect(out[3]).toMatchObject({ usage: { inputTokens: 1000, outputTokens: 50, costUsd: 0.42 }, final: { ok: true, summary: 'TASK COMPLETED' } });
  });

  it('keeps non-JSON output as text', () => {
    expect(run('claude-code', ['Some banner'])[0]!.events).toEqual([{ kind: 'text', text: 'Some banner' }]);
  });
});

describe('Codex exec --json', () => {
  it('reports commands, file changes and the last message as the summary', () => {
    const out = run('codex', [
      { type: 'thread.started', thread_id: 't1' },
      { type: 'item.completed', item: { type: 'command_execution', command: 'pnpm test', aggregated_output: 'ok', exit_code: 0 } },
      { type: 'item.completed', item: { type: 'file_change', changes: [{ path: 'src/a.ts', kind: 'update' }] } },
      { type: 'item.completed', item: { type: 'agent_message', text: 'Done: fixed the bug.' } },
      { type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 5, output_tokens: 7 } },
    ]);
    expect(out[1]!.events.map((e) => e.text)).toEqual(['Shell: pnpm test', 'ok']);
    expect(out[2]!.events[0]!.text).toBe('Edit: update src/a.ts');
    expect(out[4]).toMatchObject({ usage: { inputTokens: 15, outputTokens: 7 }, final: { ok: true, summary: 'Done: fixed the bug.' } });
  });

  it('marks a failed turn', () => {
    expect(run('codex', [{ type: 'turn.failed', error: { message: 'quota exceeded' } }])[0]!.final).toEqual({ ok: false, summary: 'quota exceeded' });
  });
});

describe('Gemini CLI stream-json', () => {
  it('joins streamed message deltas into one text event', () => {
    const out = run('gemini-cli', [
      { type: 'init', model: 'gemini-3-pro' },
      { type: 'message', role: 'assistant', content: 'Hello ', delta: true },
      { type: 'message', role: 'assistant', content: 'there.', delta: true },
      { type: 'tool_use', tool_name: 'run_shell_command', parameters: { command: 'ls' } },
      { type: 'result', status: 'success', stats: { input_tokens: 30, output_tokens: 9 } },
    ]);
    expect(out[3]!.events).toEqual([
      { kind: 'text', text: 'Hello there.' },
      { kind: 'tool', text: 'run_shell_command: ls' },
    ]);
    expect(out[4]).toMatchObject({ usage: { inputTokens: 30, outputTokens: 9, costUsd: null }, final: { ok: true, summary: 'Hello there.' } });
  });
});

describe('Antigravity CLI stream-json', () => {
  // The lines agy 1.3.0 wrote for a real run (2026-10-07), with the paths shortened.
  it('reads steps, the answer in pieces and the result', () => {
    const step = (s: Record<string, unknown>) => ({ event: 'step_update', step_update: { conversation_id: 'c1', ...s } });
    const out = run('antigravity-cli', [
      { event: 'init', conversation_id: 'c1', init: { model: 'gemini-3.8-flash-low', cwd: '/workspaces/p', tools: ['view_file'], permission_mode: 'always-proceed' } },
      step({ step_index: 0, state: 'DONE', step_type: 'user_input' }),
      step({ step_index: 1, state: 'DONE', step_type: 'agent_response', usage: { input_tokens: 21181, output_tokens: 126 } }),
      step({ step_index: 2, state: 'ACTIVE', step_type: 'tool', tool_name: 'write_to_file', tool_info: { name: 'write_to_file', parameters: { TargetFile: '/workspaces/p/hello.txt' } } }),
      step({ step_index: 2, state: 'DONE', step_type: 'tool', tool_name: 'write_to_file', tool_info: { name: 'write_to_file', parameters: { TargetFile: '/workspaces/p/hello.txt' } } }),
      step({ step_index: 4, state: 'DONE', step_type: 'tool', tool_name: 'view_file', tool_info: { name: 'view_file', parameters: { AbsolutePath: '/workspaces/p/hello.txt' }, output: '2 lines, 3 bytes' } }),
      step({ step_index: 5, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'The content ' }),
      step({ step_index: 5, state: 'ACTIVE', step_type: 'agent_response', text_delta: 'is hi.' }),
      step({ step_index: 5, state: 'DONE', step_type: 'agent_response', text_delta: '\n', usage: { input_tokens: 5523, output_tokens: 81 } }),
      { event: 'result', result: { conversation_id: 'c1', status: 'SUCCESS', response: 'The content is hi.\n', num_turns: 1, usage: { input_tokens: 31885, output_tokens: 305, cache_read_tokens: 32582 } } },
    ]);
    expect(out[0]).toMatchObject({ model: 'gemini-3.8-flash-low', events: [{ kind: 'system' }] });
    expect(out.slice(1, 3).flatMap((o) => o.events)).toEqual([]);
    expect(out[3]!.events).toEqual([{ kind: 'tool', text: 'write_to_file: /workspaces/p/hello.txt' }]);
    expect(out[4]!.events).toEqual([{ kind: 'tool_result', text: 'done' }]);
    expect(out[5]!.events).toEqual([{ kind: 'tool_result', text: '2 lines, 3 bytes' }]);
    expect(out[6]!.events).toEqual([]);
    expect(out[8]!.events).toEqual([{ kind: 'text', text: 'The content is hi.' }]);
    expect(out[9]).toMatchObject({ usage: { inputTokens: 31885, outputTokens: 305, costUsd: null }, final: { ok: true, summary: 'The content is hi.\n' } });
  });
});
