// Author: RAUSHAN KUMAR CHAUDHARY
import { SERVER_MCP } from './server-mcp.js';

/**
 * What Antigravity CLI may use in an answer of AI Chat. It has no flag and no setting that takes a tool away, but
 * it asks a hook before every tool call (hooks.json, PreToolUse), and the hook's "deny" holds even with
 * --dangerously-skip-permissions. The hook lies in the folder answers are written from (`.agents/hooks.json`), so
 * the person's own Antigravity in a terminal keeps all its tools.
 *
 * Allowed: reading (files, folders, the web) and Servix's own server tools. Everything else — its shell, its file
 * writing, its browser, its sub-agents, other MCP servers, a tool a later version adds — is refused: the list says
 * what is allowed, not what is forbidden. Checked against agy 1.3.3 (2026-10-12).
 */
export const ANTIGRAVITY_CHAT = {
  /** Under the home folder the CLIs run in. */
  script: '.servix/antigravity-chat-hook.js',
  /** Under the folder answers are written from. */
  hooks: '.agents/hooks.json',
  allowed: ['read_file', 'view_file', 'list_dir', 'grep_search', 'find_by_name', 'search_web', 'read_url_content'],
} as const;

const DENIED = 'Your own shell and file tools are switched off here. Use the run_command tool of the servix server for everything on this server.';

/**
 * The hook as a program of its own (node, which the CLIs need anyway). Antigravity writes the tool call to its
 * stdin as JSON and reads the decision from its stdout; a call it cannot read is refused.
 */
export const ANTIGRAVITY_CHAT_HOOK = `// servix:managed — Servix, what Antigravity CLI may use in AI Chat. Rewritten at every run.
const allowed = ${JSON.stringify(ANTIGRAVITY_CHAT.allowed)};
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  let call = {};
  try {
    call = JSON.parse(input).toolCall || {};
  } catch {}
  const args = call.args && typeof call.args === 'object' ? call.args : {};
  const ok = allowed.includes(call.name) || (call.name === 'call_mcp_tool' && args.ServerName === ${JSON.stringify(SERVER_MCP.serverName)});
  process.stdout.write(JSON.stringify(ok ? { decision: 'allow' } : { decision: 'deny', reason: ${JSON.stringify(DENIED)} }));
});
`;

/** hooks.json of the folder answers are written from. A hook that cannot run (no node, a broken file) refuses the call. */
export const antigravityChatHooks = (home: string) =>
  JSON.stringify(
    {
      'servix-chat': {
        PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `PATH="$PATH:/opt/servix/node/bin:/opt/servix/tools/node/bin:/usr/local/bin" node "${home}/${ANTIGRAVITY_CHAT.script}" || printf '%s' '{"decision":"deny","reason":"Servix could not check this tool call"}'`, timeout: 10 }] }],
      },
    },
    null,
    2,
  );
