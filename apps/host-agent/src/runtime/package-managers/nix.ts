// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager } from './types.js';

/** NixOS / Nix: user-profile installs from the first configured channel. */
export default definePackageManager({
  key: 'nix',
  bin: 'nix-env',
  refresh: null,
  install: (p) =>
    `ch=$(nix-channel --list 2>/dev/null | awk 'NR==1{print $1}'); ch=\${ch:-nixpkgs}; nix-env -iA ${p.map((x) => `"$ch.${x.replace(/[^A-Za-z0-9_.-]/g, '')}"`).join(' ')}`,
  names: { curl: 'curl', 'ca-certificates': 'cacert', git: 'git', bash: 'bash', tar: 'gnutar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps' },
  node: ['nodejs_22'],
});
