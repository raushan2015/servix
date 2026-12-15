// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Aider (`aider`) — Open-source AI pair programming CLI, Apache 2.0.
 * https://aider.chat/docs/
 */
export default defineCliTool({
  key: 'aider',
  name: 'Aider',
  vendor: 'Aider',
  providerKey: 'aider',
  binary: 'aider',
  homepage: 'https://aider.chat',
  docs: 'https://aider.chat/docs/',
  install: [
    {
      kind: 'script',
      command: 'if command -v uv >/dev/null 2>&1; then uv tool install --force --python python3.12 --with pip aider-chat@latest; else curl -LsSf https://aider.chat/install.sh | sh; fi',
      binDir: '$HOME/.local/bin',
    },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'tar', 'gzip'],
  configDir: '.aider',
  commands: {
    version: ['aider', '--version'],
    status: { kind: 'command', argv: ['aider', '--version'], json: false },
    login: ['aider'],
    logout: null,
  },
  latest: { github: 'Aider-AI/aider' },
  update: 'uv tool install --force --python python3.12 --with pip aider-chat@latest',
  uninstall: 'if command -v uv >/dev/null 2>&1; then uv tool uninstall aider-chat >/dev/null 2>&1 || true; fi; rm -f "$HOME/.local/bin/aider"',
});
