// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Kimi Code (`kimi`) — Moonshot AI.
 * https://moonshotai.github.io/kimi-cli/
 */
export default defineCliTool({
  key: 'kimi-cli',
  name: 'Kimi Code',
  vendor: 'Moonshot AI',
  providerKey: 'kimi',
  binary: 'kimi',
  homepage: 'https://www.kimi.com/code',
  docs: 'https://moonshotai.github.io/kimi-cli/',
  install: [{ kind: 'script', command: 'curl -fsSL https://code.kimi.ai/kimi-code/install.sh | KIMI_INSTALL_DIR="$HOME/.local" KIMI_NO_MODIFY_PATH=1 bash', binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'tar', 'gzip'],
  configDir: '.kimi-code',
  commands: {
    version: ['kimi', '--version'],
    status: { kind: 'command', argv: ['sh', '-c', 'test -s "$HOME/.kimi-code/config.toml" || test -d "$HOME/.kimi/credentials"'], json: false },
    login: ['kimi', 'login'],
    logout: ['kimi', 'logout'],
  },
  latest: { url: 'https://code.kimi.ai/kimi-code/latest' },
  uninstall: 'rm -f "$HOME/.local/bin/kimi" "$HOME/.local/bin/kimi.bak"',
});
