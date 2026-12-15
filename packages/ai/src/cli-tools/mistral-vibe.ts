// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Mistral Vibe (`vibe`) — Mistral AI, Apache 2.0.
 * https://github.com/mistralai/mistral-vibe
 */
export default defineCliTool({
  key: 'mistral-vibe',
  name: 'Mistral Vibe',
  vendor: 'Mistral AI',
  providerKey: 'mistral',
  binary: 'vibe',
  homepage: 'https://mistral.ai',
  docs: 'https://github.com/mistralai/mistral-vibe',
  install: [{ kind: 'script', command: 'curl -fsSL https://mistral.ai/vibe/install.sh | bash', binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'tar', 'gzip'],
  configDir: '.vibe',
  commands: {
    version: ['vibe', '--version'],
    status: { kind: 'file', path: '.vibe/.env' },
    login: ['vibe', '--setup'],
    logout: null,
  },
  latest: { github: 'mistralai/mistral-vibe' },
  uninstall: 'if command -v uv >/dev/null 2>&1; then uv tool uninstall mistral-vibe >/dev/null 2>&1 || true; fi; rm -f "$HOME/.local/bin/vibe" "$HOME/.local/bin/vibe-acp"',
});
