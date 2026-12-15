// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * OpenCode (`opencode`) — Open-source terminal coding agent supporting 75+ providers.
 * https://opencode.ai/docs
 */
export default defineCliTool({
  key: 'opencode',
  name: 'OpenCode',
  vendor: 'OpenCode',
  providerKey: 'opencode',
  binary: 'opencode',
  homepage: 'https://opencode.ai',
  docs: 'https://opencode.ai/docs',
  install: [{ kind: 'npm', package: 'opencode-ai', minNode: 20 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.config/opencode',
  commands: {
    version: ['opencode', '--version'],
    status: { kind: 'file', path: '.local/share/opencode/auth.json' },
    login: ['opencode', 'auth', 'login'],
    logout: ['opencode', 'auth', 'logout'],
  },
  latest: { npm: 'opencode-ai' },
});
