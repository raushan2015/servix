// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

const APT_OPTS = '-o DPkg::Lock::Timeout=120 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 -o Acquire::Retries=2';

/** Debian, Ubuntu, Mint, Pop!_OS, Kali, Raspberry Pi OS, Proxmox VE. */
export default definePackageManager({
  key: 'apt',
  bin: 'apt-get',
  refresh: `DEBIAN_FRONTEND=noninteractive apt-get ${APT_OPTS} update -q`,
  install: (p) => `DEBIAN_FRONTEND=noninteractive apt-get ${APT_OPTS} install -y -q --no-install-recommends ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz-utils', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps' },
});
