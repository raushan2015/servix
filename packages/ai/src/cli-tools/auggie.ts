// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Auggie CLI (`auggie`) — Augment Code.
 * https://docs.augmentcode.com/cli/overview
 */
export default defineCliTool({
  key: 'auggie',
  name: 'Auggie CLI',
  vendor: 'Augment Code',
  providerKey: 'augment',
  binary: 'auggie',
  homepage: 'https://www.augmentcode.com',
  docs: 'https://docs.augmentcode.com/cli/overview',
  install: [{ kind: 'npm', package: '@augmentcode/auggie', minNode: 22 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git'],
  configDir: '.augment',
  commands: {
    version: ['auggie', '--version'],
    status: { kind: 'file', path: '.augment/session.json' },
    login: ['auggie', 'login', '--headless'],
    logout: ['auggie', 'logout'],
  },
  latest: { npm: '@augmentcode/auggie' },
});
