// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Cursor CLI (`cursor-agent`) — Cursor. Uses the user's Cursor subscription.
 * https://docs.cursor.com/en/cli/overview
 */
export default defineCliTool({
  key: 'cursor-cli',
  name: 'Cursor CLI',
  vendor: 'Cursor',
  providerKey: 'cursor',
  binary: 'cursor-agent',
  homepage: 'https://cursor.com/cli',
  docs: 'https://docs.cursor.com/en/cli/overview',
  install: [{ kind: 'script', command: 'curl -fsSL https://cursor.com/install | bash', binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'tar', 'gzip'],
  configDir: '.cursor',
  loginEnv: { NO_OPEN_BROWSER: '1' },
  commands: {
    version: ['cursor-agent', '--version'],
    status: { kind: 'command', argv: ['sh', '-c', 'out=$(cursor-agent status 2>&1) && ! printf %s "$out" | grep -qi "not logged in"'], json: false },
    login: ['cursor-agent', 'login'],
    logout: ['cursor-agent', 'logout'],
  },
  latest: { url: 'https://cursor.com/install', pattern: 'Installing Cursor CLI ([0-9]+\\.[0-9]+\\.[0-9]+[^.\\s]*)' },
  uninstall: 'rm -f "$HOME/.local/bin/cursor-agent" "$HOME/.local/bin/agent" && rm -rf "$HOME/.local/share/cursor-agent"',
});
