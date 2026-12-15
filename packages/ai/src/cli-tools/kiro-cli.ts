// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/**
 * Kiro CLI (`kiro-cli`) — AWS Kiro coding agent.
 * https://kiro.dev/docs/cli/
 */
export default defineCliTool({
  key: 'kiro-cli',
  name: 'Kiro CLI',
  vendor: 'AWS',
  providerKey: 'kiro',
  binary: 'kiro-cli',
  homepage: 'https://kiro.dev/cli/',
  docs: 'https://kiro.dev/docs/cli/',
  install: [{ kind: 'script', command: 'curl -fsSL https://cli.kiro.dev/install | bash -s -- --force --no-modify-path', binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'unzip'],
  configDir: '.kiro',
  commands: {
    version: ['kiro-cli', '--version'],
    status: { kind: 'command', argv: ['kiro-cli', 'whoami'], json: false },
    login: ['kiro-cli', 'login', '--use-device-flow'],
    logout: ['kiro-cli', 'logout'],
  },
  latest: { url: 'https://prod.download.cli.kiro.dev/stable/latest/manifest.json', field: 'version' },
  uninstall: 'rm -f "$HOME/.local/bin/kiro-cli" "$HOME/.local/bin/kiro-cli-chat"',
});
