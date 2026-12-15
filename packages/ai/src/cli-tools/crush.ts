// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Crush (`crush`) — Charmbracelet terminal coding agent.
 * https://github.com/charmbracelet/crush
 */
export default defineCliTool({
  key: 'crush',
  name: 'Crush',
  vendor: 'Charm',
  providerKey: 'crush',
  binary: 'crush',
  homepage: 'https://github.com/charmbracelet/crush',
  docs: 'https://github.com/charmbracelet/crush',
  install: [{ kind: 'npm', package: '@charmland/crush', minNode: 20 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.config/crush',
  commands: {
    version: ['crush', '--version'],
    status: { kind: 'command', argv: ['crush', '--version'], json: false },
    login: ['crush'],
    logout: null,
  },
  latest: { npm: '@charmland/crush' },
});
