// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

const ENSURE_BZIP2 = `if ! command -v bzip2 >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1; then DEBIAN_FRONTEND=noninteractive apt-get update -qq || true; apt-get install -y -qq --no-install-recommends bzip2 || true
  elif command -v dnf >/dev/null 2>&1; then dnf install -y bzip2 || true
  elif command -v yum >/dev/null 2>&1; then yum install -y bzip2 || true
  elif command -v apk >/dev/null 2>&1; then apk add --no-cache bzip2 || true
  elif command -v pacman >/dev/null 2>&1; then pacman -S --noconfirm --needed bzip2 || true
  elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install bzip2 || true
  fi
fi`;

/**
 * Goose (`goose`) — Block / AAIF, Apache 2.0.
 * https://block.github.io/goose/docs/quickstart/
 */
export default defineCliTool({
  key: 'goose',
  name: 'Goose',
  vendor: 'Block',
  providerKey: 'goose',
  binary: 'goose',
  homepage: 'https://block.github.io/goose/',
  docs: 'https://block.github.io/goose/docs/quickstart/',
  install: [
    {
      kind: 'script',
      command: `${ENSURE_BZIP2}\ncurl -fsSL https://github.com/aaif-goose/goose/releases/download/stable/download_cli.sh | CONFIGURE=false GOOSE_BIN_DIR="$HOME/.local/bin" bash`,
      binDir: '$HOME/.local/bin',
    },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'tar'],
  configDir: '.config/goose',
  commands: {
    version: ['goose', '--version'],
    status: { kind: 'file', path: '.config/goose/config.yaml' },
    login: ['goose', 'configure'],
    logout: null,
  },
  latest: { github: 'aaif-goose/goose' },
  update: 'goose update',
});
