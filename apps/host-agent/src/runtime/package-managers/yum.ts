// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** CentOS 7, Amazon Linux 2 and other yum-only systems. */
export default definePackageManager({
  key: 'yum',
  bin: 'yum',
  refresh: null,
  install: (p) => `yum install -y -q ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: null, procps: 'procps-ng' },
});
