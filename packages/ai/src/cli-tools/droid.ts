// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Factory Droid (`droid`) — Factory AI.
 * https://docs.factory.ai/cli
 */
export default defineCliTool({
  key: 'droid',
  name: 'Factory Droid',
  vendor: 'Factory AI',
  providerKey: 'factory',
  binary: 'droid',
  homepage: 'https://factory.ai',
  docs: 'https://docs.factory.ai/cli',
  install: [{ kind: 'script', command: 'curl -fsSL https://app.factory.ai/cli | sh', binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.factory',
  commands: {
    version: ['droid', '--version'],
    status: { kind: 'command', argv: ['droid', '--version'], json: false },
    login: ['droid'],
    logout: null,
  },
  latest: { url: 'https://app.factory.ai/cli', pattern: 'VER="([0-9]+\\.[0-9]+\\.[0-9]+[^"]*)"' },
});
