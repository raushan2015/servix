// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** openSUSE Leap/Tumbleweed, SLES. */
export default definePackageManager({
  key: 'zypper',
  bin: 'zypper',
  refresh: 'zypper --non-interactive --quiet refresh',
  install: (p) => `zypper --non-interactive --quiet install --no-recommends ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps' },
});
