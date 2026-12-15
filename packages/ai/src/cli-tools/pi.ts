// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain, toolLine } from './parse-util.js';

/**
 * Pi (`pi`) — Earendil Works. An open coding agent that is not tied to one
 * vendor: the member signs in to the provider of their choice inside it
 * (`/login`: OAuth plans such as ChatGPT, Claude, GitHub Copilot, or an API
 * key for NVIDIA NIM, OpenRouter, DeepSeek and thirty more), and picks the
 * model as "provider/model". The login stays in their runtime
 * (~/.pi/agent/auth.json). Servix never touches it.
 * https://pi.dev · docs ship with the package (docs/cli.md, json.md, providers.md, mcp.md).
 */
export default defineCliTool({
  key: 'pi',
  name: 'Pi',
  // Shown where the sign-in is pointed to (AI Providers › Pi › Subscription); the maker is Earendil Works.
  vendor: 'Pi',
  providerKey: 'pi',
  binary: 'pi',
  homepage: 'https://pi.dev',
  docs: 'https://pi.dev/docs',
  install: [
    // --ignore-scripts is how pi.dev says to install it.
    { kind: 'npm', package: '@earendil-works/pi-coding-agent', minNode: 22, flags: '--ignore-scripts' },
    { kind: 'script', command: 'curl -fsSL https://pi.dev/install.sh | sh </dev/null', binDir: '$HOME/.local/bin' },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.pi',
  commands: {
    version: ['pi', '--version'],
    // Signed in to at least one provider = it has models to offer. The list says "No models available" (exit 0) otherwise.
    status: { kind: 'command', argv: ['sh', '-c', 'out=$(pi --list-models --offline 2>&1) && ! printf %s "$out" | grep -q "No models available"'], json: false },
    // Starting Pi and typing /login signs in: it lists the providers and walks through each one's own flow.
    login: ['pi'],
    // Signing out is the /logout command inside Pi.
    logout: null,
  },
  // A table: provider, model, context, … — one model per line under a header. The model is named "provider/model".
  latest: { npm: '@earendil-works/pi-coding-agent' },
  update: 'pi update --self --no-approve',
  uninstall: 'rm -f "$HOME/.local/bin/pi" && rm -rf "$HOME/.pi/agent/bin" "$HOME/.pi/agent/install"',
  chatModels: { command: `pi --list-models --offline 2>/dev/null | awk 'NR>1 && NF>=6 { print $1 "/" $2 "\\t" $2 " · " $1 }'` },
  headless: (o) => [
    'pi',
    '--print',
    '--mode',
    'json',
    // Every run starts from the prompt Servix gives it; nothing is carried over in Pi's own session files.
    '--no-session',
    // Files in the project that would load code into Pi (.pi extensions, settings) are not trusted in an unattended run. AGENTS.md is read all the same.
    '--no-approve',
    // Reading only; configured Servix MCP tools (`mcp__servix__*`) stay directly active (Pi 1.8+ hides unmatched MCP tools).
    '--tools',
    ['read', 'grep', 'find', 'ls', ...(o.mcpServers ?? []).map((s) => `mcp__${s.replace(/[^a-zA-Z0-9_]/g, '_')}__*`)].join(','),
    ...(o.model ? ['--model', o.model] : []),
    ...(o.systemPrompt ? ['--append-system-prompt', o.systemPrompt] : []),
  ],
  // What is piped in is the first prompt (docs/cli.md).
  headlessInput: (o) => o.prompt,
  streamsJson: true,
  // --mode json as Pi 1.1.0 documents it (docs/json.md) and writes it (test/fixtures/pi-1.1.0-run.jsonl, a real run, 2026-10-09): a {"type":"session"} header, then session events —
  // message_end carries each finished message (assistant: content blocks, usage, stopReason, errorMessage),
  // tool_execution_start / tool_execution_end each tool call, and agent_settled closes the run.
  createParser: () => {
    let last = '';
    let failed = '';
    const usage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const textOf = (content: unknown, type: string, field: string) =>
      (Array.isArray(content) ? content : [])
        .filter((b) => b && typeof b === 'object' && b.type === type && typeof b[field] === 'string')
        .map((b) => b[field] as string)
        .join('\n')
        .trim();
    return (line) => {
      const e = json(line);
      if (!e) return plain(line);
      const out: ParsedOutput = { events: [] };
      switch (e.type) {
        case 'session':
          out.events.push({ kind: 'system', text: 'Pi started' });
          break;
        case 'message_end': {
          const m: Record<string, any> = e.message ?? {};
          if (m.role !== 'assistant') break;
          const thinking = textOf(m.content, 'thinking', 'thinking');
          const text = textOf(m.content, 'text', 'text');
          if (thinking) out.events.push({ kind: 'thinking', text: clip(thinking, 2000) });
          if (text) {
            last = text;
            out.events.push({ kind: 'text', text: clip(text, 4000) });
          }
          if (m.stopReason === 'error' || m.stopReason === 'aborted') {
            failed = clip(m.errorMessage ?? m.stopReason, 800);
            out.events.push({ kind: 'error', text: failed });
          } else failed = '';
          // Usage is per answer of the model: the run's total is their sum.
          const u: Record<string, any> = m.usage ?? {};
          usage.inputTokens += (u.input ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0);
          usage.outputTokens += u.output ?? 0;
          usage.costUsd += u.cost?.total ?? 0;
          out.usage = { ...usage };
          const model = m.responseModel ?? m.model;
          if (typeof model === 'string' && model) out.model = typeof m.provider === 'string' && m.provider ? `${m.provider}/${model}` : model;
          break;
        }
        case 'tool_execution_start':
          out.events.push({ kind: 'tool', text: toolLine(String(e.toolName ?? 'tool'), e.args) });
          break;
        case 'tool_execution_end':
          out.events.push({ kind: e.isError ? 'error' : 'tool_result', text: clip(textOf(e.result?.content, 'text', 'text') || 'done', 800) });
          break;
        case 'auto_retry_start':
          out.events.push({ kind: 'system', text: `Pi asks the provider again (${e.attempt} of ${e.maxAttempts}): ${clip(e.errorMessage, 200)}` });
          break;
        case 'compaction_start':
          out.events.push({ kind: 'system', text: 'Pi is shortening the conversation to make room' });
          break;
        case 'agent_settled':
          out.final = { ok: !e.aborted && !failed, summary: clip(last || failed || (e.aborted ? 'Stopped' : ''), 8000) };
          break;
        default:
          break;
      }
      return out;
    };
  },
});
