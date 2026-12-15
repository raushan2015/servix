// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain, toolLine } from './parse-util.js';

/**
 * Gemini CLI — Google. Only the official CLI may use a Google sign-in; tools
 * that reuse its OAuth tokens get accounts suspended, so Servix only ever
 * runs this binary and never touches ~/.gemini/oauth_creds.json.
 * https://geminicli.com/docs/resources/tos-privacy/
 */
export default defineCliTool({
  key: 'gemini-cli',
  name: 'Gemini CLI',
  vendor: 'Google',
  providerKey: 'google',
  binary: 'gemini',
  homepage: 'https://geminicli.com',
  docs: 'https://geminicli.com/docs/get-started/authentication/',
  install: [{ kind: 'npm', package: '@google/gemini-cli', minNode: 20 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.gemini',
  commands: {
    version: ['gemini', '--version'],
    // No status command: the CLI writes this file after a Google sign-in (existence only is checked).
    status: { kind: 'file', path: '.gemini/oauth_creds.json' },
    login: ['gemini'],
    logout: null,
  },
  // Print the sign-in URL and ask for the code instead of opening a browser.
  loginEnv: { NO_BROWSER: 'true' },
  latest: { npm: '@google/gemini-cli' },
  // Its shell and its file writing are taken away by a settings file of the run (host agent: server-mcp-setup.ts).
  headlessEnv: (home) => ({ GEMINI_CLI_SYSTEM_SETTINGS_PATH: `${home}/.servix/gemini-chat.json` }),
  headless: (o) => [
    'gemini',
    // No -p: input that is piped in is the prompt, and makes the run a non-interactive one (packages/cli/src/utils/readStdin.ts, up to 8 MB).
    '--output-format',
    'stream-json',
    '--yolo',
    ...(o.model ? ['--model', o.model] : []),
  ],
  headlessInput: (o) => (o.systemPrompt ? `${o.systemPrompt}\n\n${o.prompt}` : o.prompt),
  streamsJson: true,
  // --output-format stream-json: init · message(delta) · tool_use · tool_result · error · result{stats}.
  createParser: () => {
    let text = '';
    let all = '';
    const flush = (out: ParsedOutput) => {
      if (text.trim()) out.events.push({ kind: 'text', text: clip(text, 4000) });
      text = '';
    };
    return (line) => {
      const e = json(line);
      if (!e) return plain(line);
      const out: ParsedOutput = { events: [] };
      if (e.type === 'message' && e.role === 'assistant') {
        const c = typeof e.content === 'string' ? e.content : '';
        text += c;
        all += c;
        return out;
      }
      flush(out);
      if (e.type === 'init') {
        out.model = e.model;
        out.events.push({
          kind: 'system',
          text: `Gemini CLI started (${e.model ?? 'default model'})`,
        });
      } else if (e.type === 'tool_use')
        out.events.push({ kind: 'tool', text: toolLine(e.tool_name ?? 'tool', e.parameters) });
      else if (e.type === 'tool_result')
        out.events.push({
          kind: e.status === 'error' ? 'error' : 'tool_result',
          text: clip(e.output ?? e.error?.message ?? e.status, 800),
        });
      else if (e.type === 'error') out.events.push({ kind: 'error', text: clip(e.message, 800) });
      else if (e.type === 'result') {
        const s = e.stats ?? {};
        out.usage = {
          inputTokens: s.input_tokens ?? 0,
          outputTokens: s.output_tokens ?? 0,
          costUsd: null,
        };
        out.final = {
          ok: e.status === 'success',
          summary: clip(all || e.error?.message || e.status, 8000),
        };
      }
      return out;
    };
  },
});
