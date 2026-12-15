// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain, toolLine } from './parse-util.js';

/**
 * Claude Code — Anthropic. Runs unmodified, installed with Anthropic's own
 * installer; the user signs in with `claude auth login` (Anthropic's flow) and
 * the login stays in ~/.claude of their runtime volume.
 * https://code.claude.com/docs/en/legal-and-compliance
 */
export default defineCliTool({
  key: 'claude-code',
  name: 'Claude Code',
  vendor: 'Anthropic',
  providerKey: 'anthropic',
  binary: 'claude',
  homepage: 'https://claude.com/product/claude-code',
  docs: 'https://code.claude.com/docs/en/setup',
  install: [
    {
      kind: 'script',
      command: 'curl -fsSL https://claude.ai/install.sh | CLAUDE_INSTALL_ALLOW_SUDO=1 bash -s -- latest',
      binDir: '$HOME/.local/bin',
    },
    { kind: 'npm', package: '@anthropic-ai/claude-code', minNode: 18 },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep', 'procps'],
  configDir: '.claude',
  configDirEnv: 'CLAUDE_CONFIG_DIR',
  commands: {
    version: ['claude', '--version'],
    // JSON by default; exit code 0 = signed in, 1 = not.
    status: { kind: 'command', argv: ['claude', 'auth', 'status'], json: true },
    login: ['claude', 'auth', 'login'],
    logout: ['claude', 'auth', 'logout'],
  },
  // Claude Code has no command that lists models: these are the current ones by their exact names. Which of them a
  // plan may use is the plan's matter — Claude Code says so in its answer when one is not included.
  latest: { npm: '@anthropic-ai/claude-code' },
  update: 'claude install --force latest || claude update',
  chatModels: {
    list: [
      { id: 'claude-fable-5-1', name: 'Claude Fable 5.1' },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
      { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5' },
    ],
  },
  headless: (o) => [
    'claude',
    // The prompt is read from standard input (headlessInput).
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    // Only ever inside an isolated runtime or an owner-approved host session.
    '--permission-mode',
    'bypassPermissions',
    ...(o.model ? ['--model', o.model] : []),
    ...(o.systemPrompt ? ['--append-system-prompt', o.systemPrompt] : []),
    ...(o.mcpConfigPath ? ['--mcp-config', o.mcpConfigPath] : []),
    ...(o.maxTurns ? ['--max-turns', String(o.maxTurns)] : []),
    // Last: the flag takes every word after it. Reading and the web stay; running and writing go through run_command.
    '--disallowedTools',
    'Bash,Edit,Write,NotebookEdit',
  ],
  headlessInput: (o) => o.prompt,
  streamsJson: true,
  // --output-format stream-json: system(init) · assistant(text|tool_use|thinking) · user(tool_result) · result(totals).
  createParser: () => (line) => {
    const e = json(line);
    if (!e) return plain(line);
    const out: ParsedOutput = { events: [] };
    if (e.type === 'system' && e.subtype === 'init') {
      out.model = e.model;
      out.events.push({
        kind: 'system',
        text: `Claude Code started (${e.model ?? 'default model'})`,
      });
    } else if (e.type === 'assistant') {
      for (const c of e.message?.content ?? []) {
        if (c.type === 'text' && c.text?.trim())
          out.events.push({ kind: 'text', text: clip(c.text, 4000) });
        else if (c.type === 'tool_use')
          out.events.push({ kind: 'tool', text: toolLine(c.name, c.input) });
        else if (c.type === 'thinking' && c.thinking)
          out.events.push({ kind: 'thinking', text: clip(c.thinking, 1000) });
      }
    } else if (e.type === 'user') {
      for (const c of e.message?.content ?? []) {
        if (c.type === 'tool_result') {
          const text = Array.isArray(c.content)
            ? c.content.map((x: { text?: string }) => x.text ?? '').join('\n')
            : c.content;
          out.events.push({ kind: c.is_error ? 'error' : 'tool_result', text: clip(text, 800) });
        }
      }
    } else if (e.type === 'result') {
      const u = e.usage ?? {};
      out.usage = {
        inputTokens:
          (u.input_tokens ?? 0) +
          (u.cache_read_input_tokens ?? 0) +
          (u.cache_creation_input_tokens ?? 0),
        outputTokens: u.output_tokens ?? 0,
        costUsd: typeof e.total_cost_usd === 'number' ? e.total_cost_usd : null,
      };
      out.final = {
        ok: e.subtype === 'success' && !e.is_error,
        summary: clip(e.result ?? e.subtype ?? '', 8000),
      };
    }
    return out;
  },
});
