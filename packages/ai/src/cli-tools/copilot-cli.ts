// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';
import { plain } from './parse-util.js';

/**
 * GitHub Copilot CLI. Sign-in with `copilot login` (GitHub OAuth device flow);
 * usage draws the plan's AI credits. Config: ~/.copilot (COPILOT_HOME).
 * https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli
 */
export default defineCliTool({
  key: 'copilot-cli',
  name: 'Copilot CLI',
  vendor: 'GitHub',
  providerKey: 'copilot',
  binary: 'copilot',
  homepage: 'https://github.com/features/copilot/cli',
  docs: 'https://docs.github.com/en/copilot/reference/cli-command-reference',
  install: [
    { kind: 'npm', package: '@github/copilot', minNode: 22 },
    {
      kind: 'script',
      command: 'curl -fsSL https://gh.io/copilot-install | PREFIX="$HOME/.local" bash',
      binDir: '$HOME/.local/bin',
    },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git'],
  configDir: '.copilot',
  configDirEnv: 'COPILOT_HOME',
  commands: {
    version: ['copilot', 'version'],
    // Written by `copilot login`; its content is never read.
    status: { kind: 'file', path: '.copilot/config.json' },
    // Always the device code: in a runtime the CLI may take itself for a desktop and wait on 127.0.0.1 for an answer
    // the member's browser, on another machine, can never deliver (2026-10-07).
    login: ['copilot', 'login', '--device-code'],
    logout: ['copilot', 'logout'],
  },
  latest: { npm: '@github/copilot' },
  headless: (o) => [
    'copilot',
    // No -p: the prompt is piped in (headlessInput), which runs it once and ends like -p does.
    '--allow-all',
    // Only what the agent says: without it the answer ends in a block of statistics (credits, tokens, how to resume).
    '--silent',
    '--deny-tool=shell',
    '--deny-tool=write',
    ...(o.model ? ['--model', o.model] : []),
    ...(o.mcpConfigPath ? ['--additional-mcp-config', `@${o.mcpConfigPath}`] : []),
  ],
  headlessInput: (o) => (o.systemPrompt ? `${o.systemPrompt}\n\n${o.prompt}` : o.prompt),
  streamsJson: false,
  // Plain text; the runner takes the closing lines as the summary.
  createParser: () => plain,
});
