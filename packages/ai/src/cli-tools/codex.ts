// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain } from './parse-util.js';

/**
 * Codex CLI — OpenAI. "Sign in with ChatGPT" uses the user's ChatGPT plan;
 * headless machines use the device-code flow. Credentials: ~/.codex/auth.json.
 * https://learn.chatgpt.com/docs/auth
 */
export default defineCliTool({
  key: 'codex',
  name: 'Codex CLI',
  vendor: 'OpenAI',
  providerKey: 'openai',
  binary: 'codex',
  homepage: 'https://openai.com/codex',
  docs: 'https://learn.chatgpt.com/docs/codex/cli',
  install: [
    {
      kind: 'script',
      command: 'curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh',
      binDir: '$HOME/.local/bin',
    },
    { kind: 'npm', package: '@openai/codex', minNode: 18 },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.codex',
  configDirEnv: 'CODEX_HOME',
  commands: {
    version: ['codex', '--version'],
    status: { kind: 'command', argv: ['codex', 'login', 'status'], json: false },
    login: ['codex', 'login', '--device-auth'],
    logout: ['codex', 'logout'],
  },
  // Codex has no system-prompt flag: the role and rules come from AGENTS.md,
  // anything run-specific is prepended to the prompt. MCP servers live in
  // $CODEX_HOME/config.toml, written by the runtime before the run.
  // Codex keeps the models of the signed-in plan in a file of its own, refreshed whenever it runs.
  latest: { npm: '@openai/codex' },
  update: 'codex update',
  uninstall: 'rm -f "$HOME/.local/bin/codex" "$HOME/.local/bin/codex-code-mode-host" && rm -rf "$HOME/.codex/packages/standalone"',
  chatModels: {
    command: `node -e 'const m=require(process.env.HOME+"/.codex/models_cache.json").models||[];for(const x of m)if(x.visibility==="list")console.log(x.slug+"\\t"+x.display_name)'`,
  },
  headless: (o) => [
    'codex',
    '-a',
    'never',
    'exec',
    '--json',
    // Its own shell may read the server and change nothing; what changes something goes through run_command.
    '--sandbox',
    'read-only',
    '--skip-git-repo-check',
    ...(o.model ? ['--model', o.model] : []),
    // "-": the instructions are read from standard input (headlessInput).
    '-',
  ],
  headlessInput: (o) => (o.systemPrompt ? `${o.systemPrompt}\n\n${o.prompt}` : o.prompt),
  streamsJson: true,
  // exec --json: thread.started · item.completed{agent_message|reasoning|command_execution|file_change|mcp_tool_call|error} · turn.completed{usage} · turn.failed.
  createParser: () => {
    let last = '';
    const total = { inputTokens: 0, outputTokens: 0, costUsd: null as number | null };
    return (line) => {
      const e = json(line);
      if (!e) return plain(line);
      const out: ParsedOutput = { events: [] };
      const item = e.item ?? {};
      if (e.type === 'thread.started') out.events.push({ kind: 'system', text: 'Codex started' });
      else if (e.type === 'item.completed') {
        if (item.type === 'agent_message' && item.text) {
          last = item.text;
          out.events.push({ kind: 'text', text: clip(item.text, 4000) });
        } else if (item.type === 'reasoning' && item.text)
          out.events.push({ kind: 'thinking', text: clip(item.text, 1000) });
        else if (item.type === 'command_execution') {
          out.events.push({ kind: 'tool', text: `Shell: ${clip(item.command, 200)}` });
          out.events.push({
            kind: item.exit_code === 0 ? 'tool_result' : 'error',
            text: clip(item.aggregated_output ?? `exit ${item.exit_code}`, 800),
          });
        } else if (item.type === 'file_change')
          out.events.push({
            kind: 'tool',
            text: `Edit: ${(item.changes ?? []).map((c: { path: string; kind: string }) => `${c.kind} ${c.path}`).join(', ')}`,
          });
        else if (item.type === 'mcp_tool_call')
          out.events.push({ kind: 'tool', text: `${item.server ?? 'mcp'}.${item.tool ?? 'tool'}` });
        else if (item.type === 'error')
          out.events.push({ kind: 'error', text: clip(item.message, 800) });
      } else if (e.type === 'turn.completed') {
        const u = e.usage ?? {};
        total.inputTokens += (u.input_tokens ?? 0) + (u.cached_input_tokens ?? 0);
        total.outputTokens += u.output_tokens ?? 0;
        out.usage = { ...total };
        out.final = { ok: true, summary: clip(last, 8000) };
      } else if (e.type === 'turn.failed' || e.type === 'error') {
        const msg = e.error?.message ?? e.message ?? 'Codex failed';
        out.events.push({ kind: 'error', text: clip(msg, 800) });
        out.final = { ok: false, summary: clip(msg, 2000) };
      }
      return out;
    };
  },
});
