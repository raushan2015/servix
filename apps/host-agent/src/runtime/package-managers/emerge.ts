// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Gentoo (packages build from source — first installs can take a while). */
export default definePackageManager({
  key: 'emerge',
  bin: 'emerge',
  refresh: 'emerge --sync --quiet',
  install: (p) => `emerge --quiet-build --noreplace ${pkgList(p)}`,
  names: {
    curl: 'net-misc/curl',
    'ca-certificates': 'app-misc/ca-certificates',
    git: 'dev-vcs/git',
    bash: 'app-shells/bash',
    tar: 'app-arch/tar',
    xz: 'app-arch/xz-utils',
    gzip: 'app-arch/gzip',
    unzip: 'app-arch/unzip',
    ripgrep: 'sys-apps/ripgrep',
    procps: 'sys-process/procps',
  },
});
