// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Void Linux. xbps refuses to install anything until xbps itself is current. */
export default definePackageManager({
  key: 'xbps',
  bin: 'xbps-install',
  refresh: 'xbps-install -S && xbps-install -yu xbps',
  install: (p) => `xbps-install -y ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps-ng' },
});
