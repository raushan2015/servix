// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pi from '../src/cli-tools/pi.js';

describe('Pi', () => {
  it('runs unattended: JSON events, no session kept, project code not trusted', () => {
    expect(pi.headless({ prompt: '- do it', systemPrompt: 'You are QA.', model: 'nvidia/z-ai/glm-5.3' })).toEqual(['pi', '--print', '--mode', 'json', '--no-session', '--no-approve', '--tools', 'read,grep,find,ls', '--model', 'nvidia/z-ai/glm-5.3', '--append-system-prompt', 'You are QA.']);
    expect(pi.headless({ prompt: '- do it', mcpServers: ['servix'] })).toEqual(['pi', '--print', '--mode', 'json', '--no-session', '--no-approve', '--tools', 'read,grep,find,ls,mcp__servix__*']);
    expect(pi.headlessInput({ prompt: '- do it', systemPrompt: 'You are QA.' })).toBe('- do it');
  });

  it('reads a run as Pi writes it (docs/json.md)', () => {
    const parse = pi.createParser();
    const lines = [
      '{"type":"session","version":3,"id":"x","timestamp":"2026-10-09T11:20:06.916Z","cwd":"/workspaces/p"}',
      '{"type":"agent_start"}',
      '{"type":"message_end","message":{"role":"user","content":"hi"}}',
      '{"type":"message_end","message":{"role":"assistant","provider":"nvidia","model":"glm-5.3","stopReason":"toolUse","content":[{"type":"thinking","thinking":"look first"},{"type":"toolCall","id":"c1","name":"bash","arguments":{"command":"ls"}}],"usage":{"input":100,"output":10,"cacheRead":20,"cacheWrite":0,"cost":{"total":0.01}}}}',
      '{"type":"tool_execution_start","toolCallId":"c1","toolName":"bash","args":{"command":"ls -la"}}',
      '{"type":"tool_execution_end","toolCallId":"c1","toolName":"bash","result":{"content":[{"type":"text","text":"a.txt"}],"details":{}},"isError":false}',
      '{"type":"message_end","message":{"role":"assistant","provider":"nvidia","model":"glm-5.3","stopReason":"stop","content":[{"type":"text","text":"TASK COMPLETED"}],"usage":{"input":200,"output":30,"cost":{"total":0.02}}}}',
      '{"type":"agent_end","messages":[],"willRetry":false}',
      '{"type":"agent_settled","aborted":false}',
    ];
    const out = lines.map(parse);
    expect(out.flatMap((o) => o.events)).toEqual([
      { kind: 'system', text: 'Pi started' },
      { kind: 'thinking', text: 'look first' },
      { kind: 'tool', text: 'bash: ls -la' },
      { kind: 'tool_result', text: 'a.txt' },
      { kind: 'text', text: 'TASK COMPLETED' },
    ]);
    expect(out[6]!.usage).toEqual({ inputTokens: 320, outputTokens: 40, costUsd: 0.03 });
    expect(out[6]!.model).toBe('nvidia/glm-5.3');
    expect(out.at(-1)!.final).toEqual({ ok: true, summary: 'TASK COMPLETED' });
  });

  it('ends as failed when the provider gave an error, and shows what Pi prints when nobody is signed in', () => {
    const parse = pi.createParser();
    parse('{"type":"message_end","message":{"role":"assistant","stopReason":"error","errorMessage":"429 too many requests","content":[],"usage":{"input":0,"output":0}}}');
    expect(parse('{"type":"agent_settled","aborted":false}').final).toEqual({ ok: false, summary: '429 too many requests' });
    expect(pi.createParser()('No API key found for the selected model.').events).toEqual([{ kind: 'text', text: 'No API key found for the selected model.' }]);
  });

  it('reads a real run of Pi 1.1.0 (one bash call, then the report)', () => {
    const parse = pi.createParser();
    const out = readFileSync(new URL('./fixtures/pi-1.1.0-run.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).map(parse);
    expect(out.flatMap((o) => o.events).map((e) => [e.kind, e.text.split('\n')[0]])).toEqual([
      ['system', 'Pi started'],
      ['tool', 'bash: echo hi > a.txt && cat a.txt; ls /workspaces/B'],
      // The run was fenced into /workspaces/A: Pi's own shell could not look into another folder.
      ['error', 'hi'],
      ['text', 'TASK COMPLETED: wrote a.txt'],
    ]);
    expect(out.findLast((o) => o.usage)!.usage).toEqual({ inputTokens: 300, outputTokens: 30, costUsd: 0 });
    expect(out.find((o) => o.model)!.model).toBe('fake/fake-1');
    expect(out.at(-1)!.final).toEqual({ ok: true, summary: 'TASK COMPLETED: wrote a.txt' });
  });
});
