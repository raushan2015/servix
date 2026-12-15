// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import hermes, { hermesModel } from '../src/cli-tools/hermes.js';

describe('Hermes Agent', () => {
  it('answers in AI Chat: hardened toolsets, ignore-rules, direct in-process runner, no prompt on argv', () => {
    const argv = hermes.headless({
      prompt: '- do it',
      systemPrompt: 'You look after this server.',
      model: 'nvidia:openai/gpt-oss-20b',
      mcpServers: ['servix'],
    });
    expect(argv[0]).toBe('sh');
    expect(argv[1]).toBe('-c');
    expect(argv[2]).toContain('HERMES_IGNORE_RULES=1');
    expect(argv[2]).toContain('skip_context_files=True');
    expect(argv[2]).toContain('from tools.mcp.runtime import shutdown_mcp_servers');
    expect(argv[2]).toContain('from tools.mcp.lifecycle import shutdown_mcp_servers');
    expect(argv[2]).not.toContain('--yolo');
    const meta = JSON.parse(argv[4]!);
    expect(meta).toEqual({
      toolsets: 'todo,servix',
      provider: 'nvidia',
      model: 'openai/gpt-oss-20b',
    });
    expect(JSON.stringify(argv)).not.toContain('- do it');
    expect(JSON.stringify(argv)).not.toContain('You look after this server.');
    expect(hermes.headlessInput({ prompt: '- do it', systemPrompt: 'You look after this server.' })).toBe(
      'You look after this server.\n\n- do it',
    );
    expect(meta.toolsets.split(',')).toEqual(['todo', 'servix']);
  });

  it('scopes execution to an isolated user profile and resumes mapped sessions cleanly', () => {
    const argv = hermes.headless({
      prompt: 'Follow-up question',
      systemPrompt: 'Ignored on resume',
      profile: 'u1234abcd',
      resumeSessionId: 'sess_99',
      mcpServers: ['servix'],
    });
    expect(JSON.parse(argv[4]!)).toEqual({
      toolsets: 'todo,servix',
      profile: 'u1234abcd',
      resumeSessionId: 'sess_99',
    });
    expect(
      hermes.headlessInput({
        prompt: 'Follow-up question',
        systemPrompt: 'Ignored on resume',
        profile: 'u1234abcd',
        resumeSessionId: 'sess_99',
      }),
    ).toBe('Follow-up question');
  });

  it('reads "provider:model", and a model alone', () => {
    expect(hermesModel('openrouter:anthropic/claude-sonnet-4.6:beta')).toEqual({
      provider: 'openrouter',
      model: 'anthropic/claude-sonnet-4.6:beta',
    });
    expect(hermesModel('anthropic/claude:free')).toEqual({ model: 'anthropic/claude:free' });
    expect(hermesModel(undefined)).toEqual({});
  });

  it('reads a run as Hermes writes it (hermes_cli/stream_json.py) including session_id', () => {
    const parse = hermes.createParser();
    const out = [
      '{"type":"system","subtype":"init","model":"openai/gpt-oss-20b","session_id":"s1","timestamp":1}',
      '{"type":"text","text":"<｜DSML｜ calls>I will look ","timestamp":2}',
      '{"type":"text","text":"first.","timestamp":3}',
      '{"type":"tool_use","name":"terminal","tool_call_id":"c1","input":{"command":"ls -la"},"timestamp":4}',
      '{"type":"tool_result","name":"terminal","tool_call_id":"c1","output":"{\\"output\\": \\"a.txt\\", \\"exit_code\\": 0, \\"error\\": null}","duration_ms":12,"is_error":false,"timestamp":5}',
      '{"type":"tool_use","name":"read_file","input":{"path":"missing.txt"},"timestamp":6}',
      '{"type":"tool_result","name":"read_file","output":"No such file","duration_ms":3,"is_error":true,"timestamp":7}',
      '{"type":"text","text":"TASK COMPLETED","timestamp":8}',
      '{"type":"result","session_id":"s1","exit_code":0,"text":"TASK COMPLETED","tokens":{"input":100,"output":20,"total":160,"cache_read":40,"cache_write":0},"duration_ms":900,"timestamp":9}',
    ].map(parse);
    expect(out.flatMap((o) => o.events)).toEqual([
      { kind: 'system', text: 'Hermes Agent started' },
      { kind: 'text', text: 'I will look first.' },
      { kind: 'tool', text: 'terminal: ls -la' },
      { kind: 'tool_result', text: 'a.txt' },
      { kind: 'tool', text: 'read_file: missing.txt' },
      { kind: 'error', text: 'No such file' },
      { kind: 'text', text: 'TASK COMPLETED' },
    ]);
    expect(out[0]!.model).toBe('openai/gpt-oss-20b');
    expect(out[0]!.sessionId).toBe('s1');
    expect(out.at(-1)!.sessionId).toBe('s1');
    expect(out.at(-1)!.usage).toEqual({ inputTokens: 140, outputTokens: 20, costUsd: null });
    expect(out.at(-1)!.final).toEqual({ ok: true, summary: 'TASK COMPLETED' });
  });

  it('ends as failed when Hermes says so, and shows what it prints when it has no provider', () => {
    const parse = hermes.createParser();
    const end = parse('{"type":"result","exit_code":1,"text":"","error":"429 too many requests","tokens":{}}');
    expect(end.final).toEqual({ ok: false, summary: '429 too many requests' });
    expect(end.events).toEqual([{ kind: 'error', text: '429 too many requests' }]);
    expect(hermes.createParser()("It looks like Hermes isn't configured yet -- no API keys or providers found.").events).toHaveLength(1);
    expect(hermes.createParser()('session_id: 20261010_065347_5ce7a3').events).toEqual([]);
  });
});
