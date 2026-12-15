// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain, toolLine } from './parse-util.js';

/**
 * Antigravity CLI (`agy`) — Google. The official successor of Gemini CLI for
 * Google AI Pro / Ultra and free Google accounts: Gemini CLI stopped serving
 * those on 18 June 2026. Installed with Google's own script; the user signs in
 * in the web terminal (it prints a Google sign-in URL and takes the code), and
 * the login stays in their runtime (~/.gemini). Servix never touches it.
 * https://github.com/google-antigravity/antigravity-cli
 * https://github.com/google-gemini/gemini-cli/discussions/27274
 */
export default defineCliTool({
  key: 'antigravity-cli',
  name: 'Antigravity CLI',
  vendor: 'Google',
  providerKey: 'google',
  binary: 'agy',
  homepage: 'https://antigravity.google',
  docs: 'https://github.com/google-antigravity/antigravity-cli',
  install: [
    {
      kind: 'script',
      command: 'tmp=$(mktemp -d) && trap \'rm -rf "$tmp"\' EXIT && curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir "$tmp" && mkdir -p "$HOME/.local/bin" && mv -f "$tmp/agy" "$HOME/.local/bin/agy"',
      binDir: '$HOME/.local/bin',
    },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.gemini',
  // Reads AGENTS.md (and GEMINI.md) from the project.
  commands: {
    version: ['agy', '--version'],
    // Lists models when signed in (exit 0); "Please sign in…" with exit 1 otherwise.
    status: { kind: 'command', argv: ['agy', 'models'], json: false },
    // Starting the CLI signs in: it prints the Google URL and waits for the pasted code.
    login: ['agy'],
    // Signing out is the /logout command inside the CLI.
    logout: null,
  },
  latest: { url: 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/linux_amd64.json', field: 'version' },
  update: 'agy update',
  chatModels: { command: 'agy models' },
  // It has no flag that takes a tool away: its shell, its file writing and the rest are refused by a hook in the
  // folder of the run (antigravity-chat.ts; host agent: server-mcp-setup.ts), and a run does not start without it.
  // --dangerously-skip-permissions stays, because without it the CLI refuses the server tools too (nobody is there to ask).
  headless: (o) => [
    'agy',
    // Print mode with nothing after it: the prompt comes as one message on standard input (headlessInput).
    '-p=',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--dangerously-skip-permissions',
    ...(o.model ? ['--model', o.model] : []),
  ],
  // One message per line, as agy 1.3.3 reads it (--input-format stream-json): {"event":"user","message":{"content":…}}.
  headlessInput: (o) => `${JSON.stringify({ event: 'user', message: { content: o.systemPrompt ? `${o.systemPrompt}\n\n${o.prompt}` : o.prompt } })}\n`,
  streamsJson: true,
  // stream-json as agy 1.3.0 writes it (read from a real run, 2026-10-07): one {"event": …} object per line —
  // {"event":"init","init":{model}}, then {"event":"step_update","step_update":{step_type, state, …}} for every step
  // (a tool: tool_name + tool_info{parameters, output}; an answer: text_delta in small pieces), and at the end
  // {"event":"result","result":{status, response, error, usage{input_tokens, output_tokens}}}.
  createParser: () => {
    let text = '';
    let said = '';
    const pick = (e: Record<string, any>, ...keys: string[]) => keys.map((k) => e[k]).find((v) => typeof v === 'string' && v);
    // Its tools name their arguments TargetFile, AbsolutePath, CommandLine…: the first short text among them says what the call is about.
    const about = (params: unknown) => Object.values(params && typeof params === 'object' ? params : {}).find((v) => typeof v === 'string' && v) as string | undefined;
    return (line) => {
      const e = json(line);
      if (!e) return plain(line);
      const out: ParsedOutput = { events: [] };
      const kind = String(e.event ?? e.type ?? '');
      const body: Record<string, any> = e[kind] && typeof e[kind] === 'object' ? e[kind] : (e.data ?? e);
      if (kind === 'result') {
        const r = e.result ?? {};
        const u = r.usage ?? {};
        out.usage = { inputTokens: u.input_tokens ?? 0, outputTokens: u.output_tokens ?? 0, costUsd: null };
        if (r.model) out.model = r.model;
        const ok = String(r.status ?? '').toUpperCase() === 'SUCCESS' || (!r.error && String(r.status ?? '').toUpperCase() !== 'ERROR');
        if (!ok && r.error) out.events.push({ kind: 'error', text: clip(r.error, 800) });
        out.final = { ok, summary: clip(r.response || text || r.error || r.status, 8000) };
        return out;
      }
      if (kind === 'step_update') {
        const done = body.state === 'DONE';
        if (body.step_type === 'tool') {
          const info: Record<string, any> = body.tool_info ?? {};
          const name = pick(body, 'tool_name') ?? pick(info, 'name') ?? 'tool';
          // A tool of an MCP server is called through one tool of the CLI's own: the server alone ("team") says nothing.
          const params: Record<string, unknown> = info.parameters && typeof info.parameters === 'object' ? info.parameters : {};
          const mcpTool = Object.entries(params).find(([k, v]) => /tool.?name/i.test(k) && typeof v === 'string' && v)?.[1] as string | undefined;
          const hint = mcpTool ? [Object.entries(params).find(([k, v]) => /server/i.test(k) && typeof v === 'string' && v)?.[1], mcpTool].filter(Boolean).join(' › ') : about(info.parameters);
          if (body.state === 'ACTIVE') out.events.push({ kind: 'tool', text: `${name}${hint ? `: ${clip(hint, 200)}` : ''}` });
          else if (done || info.error) out.events.push({ kind: info.error ? 'error' : 'tool_result', text: clip(pick(info, 'error', 'output') ?? 'done', 800) });
        } else if (body.step_type === 'agent_response') {
          // An answer comes a few characters at a time: it is shown once the step is over.
          if (typeof body.text_delta === 'string') said += body.text_delta;
          if (done && said.trim()) {
            text += said;
            out.events.push({ kind: 'text', text: clip(said.trim(), 4000) });
          }
          if (done) said = '';
        }
        return out;
      }
      if (/init|start|session/.test(kind) && (body.model || e.model)) {
        out.model = body.model ?? e.model;
        out.events.push({ kind: 'system', text: `Antigravity CLI started (${out.model})` });
      } else if (/tool/.test(kind) && /result|output|end/.test(kind)) {
        out.events.push({ kind: body.error || body.status === 'error' ? 'error' : 'tool_result', text: clip(pick(body, 'output', 'result', 'error', 'status') ?? body, 800) });
      } else if (/tool/.test(kind)) {
        out.events.push({ kind: 'tool', text: toolLine(pick(body, 'name', 'tool_name', 'tool') ?? 'tool', body.input ?? body.args ?? body.parameters) });
      } else if (/think|reason/.test(kind)) {
        const t = pick(body, 'text', 'content', 'delta');
        if (t) out.events.push({ kind: 'thinking', text: clip(t, 2000) });
      } else if (/error/.test(kind)) {
        out.events.push({ kind: 'error', text: clip(pick(body, 'message', 'error') ?? body, 800) });
      } else {
        const t = pick(body, 'text', 'content', 'delta', 'response');
        if (t) {
          text += t;
          out.events.push({ kind: 'text', text: clip(t, 4000) });
        }
      }
      return out;
    };
  },
});
