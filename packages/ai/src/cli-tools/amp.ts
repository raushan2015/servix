// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Amp (`amp`) — Amp / Sourcegraph coding agent.
 * https://ampcode.com/manual
 */
export default defineCliTool({
  key: 'amp',
  name: 'Amp',
  vendor: 'Amp',
  providerKey: 'amp',
  binary: 'amp',
  homepage: 'https://ampcode.com',
  docs: 'https://ampcode.com/manual',
  install: [{ kind: 'npm', package: '@sourcegraph/amp', minNode: 20 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.config/amp',
  commands: {
    version: ['amp', '--version'],
    status: { kind: 'file', path: '.local/share/amp/secrets.json' },
    login: ['amp', 'login'],
    logout: ['amp', 'logout'],
  },
  latest: { npm: '@sourcegraph/amp' },
});
