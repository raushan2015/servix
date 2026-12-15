// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Fedora, RHEL 8+, CentOS Stream, Rocky, AlmaLinux, Oracle Linux, Amazon Linux 2023. */
export default definePackageManager({
  key: 'dnf',
  bin: 'dnf',
  refresh: null,
  install: (p) => `dnf install -y -q ${pkgList(p)}`,
  // ripgrep needs EPEL on RHEL clones; it is optional, so a miss only skips it.
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps-ng' },
});
