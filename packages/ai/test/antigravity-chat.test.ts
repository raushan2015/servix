// Author: RAUSHAN KUMAR CHAUDHARY
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ANTIGRAVITY_CHAT_HOOK, antigravityChatHooks } from '../src/antigravity-chat.js';

/** The hook as Antigravity runs it: the tool call on stdin, the decision on stdout. */
const decide = (input: unknown) => JSON.parse(spawnSync(process.execPath, ['-e', ANTIGRAVITY_CHAT_HOOK], { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' }).stdout) as { decision: string; reason?: string };
const call = (name: string, args: Record<string, unknown> = {}) => ({ conversationId: 'c', stepIdx: 1, toolCall: { name, args } });

describe('Antigravity CLI in AI Chat', () => {
  it('refuses its own shell, its file writing and everything else that changes something', () => {
    for (const name of ['run_command', 'write_to_file', 'replace_file_content', 'invoke_subagent', 'manage_subagents', 'schedule', 'browser_click_element', 'execute_browser_javascript', 'a_tool_of_a_later_version']) {
      expect(decide(call(name, { CommandLine: 'id -u' })), name).toMatchObject({ decision: 'deny' });
    }
  });

  it('allows reading and the server tools of Servix, and no other MCP server', () => {
    for (const name of ['view_file', 'list_dir', 'grep_search', 'find_by_name', 'search_web', 'read_url_content']) expect(decide(call(name)), name).toEqual({ decision: 'allow' });
    expect(decide(call('call_mcp_tool', { ServerName: 'servix', ToolName: 'run_command', Arguments: { command: 'uptime' } }))).toEqual({ decision: 'allow' });
    expect(decide(call('call_mcp_tool', { ServerName: 'browser-use', ToolName: 'browser_exec' })).decision).toBe('deny');
    // The name of the tool is read from the call, not from a text inside its arguments.
    expect(decide(call('run_command', { CommandLine: 'echo \'"name":"view_file"\'', ServerName: 'servix' })).decision).toBe('deny');
  });

  it('refuses what it cannot read', () => {
    expect(decide('').decision).toBe('deny');
    expect(decide('not json').decision).toBe('deny');
    expect(decide({}).decision).toBe('deny');
  });

  it('asks the hook before every tool, and a hook that cannot run refuses', () => {
    const h = JSON.parse(antigravityChatHooks('/root'))['servix-chat'].PreToolUse[0];
    expect(h.matcher).toBe('*');
    expect(h.hooks[0].command).toContain('node "/root/.servix/antigravity-chat-hook.js" || ');
    expect(h.hooks[0].command).toContain('"decision":"deny"');
  });
});
