// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Qwen Code (`qwen`) — Alibaba Qwen, Apache 2.0.
 * https://github.com/QwenLM/qwen-code
 */
export default defineCliTool({
  key: 'qwen-code',
  name: 'Qwen Code',
  vendor: 'Alibaba Qwen',
  providerKey: 'qwen',
  binary: 'qwen',
  homepage: 'https://qwenlm.github.io/qwen-code-docs/',
  docs: 'https://github.com/QwenLM/qwen-code',
  install: [{ kind: 'npm', package: '@qwen-code/qwen-code', minNode: 20 }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep'],
  configDir: '.qwen',
  loginEnv: { NO_BROWSER: 'true' },
  commands: {
    version: ['qwen', '--version'],
    status: { kind: 'file', path: '.qwen/oauth_creds.json' },
    login: ['qwen'],
    logout: null,
  },
  latest: { npm: '@qwen-code/qwen-code' },
});
