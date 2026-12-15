// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Arch Linux, Manjaro, EndeavourOS, CachyOS. */
export default definePackageManager({
  key: 'pacman',
  bin: 'pacman',
  refresh: 'pacman -Sy --noconfirm',
  install: (p) => `pacman -S --noconfirm --needed ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps-ng' },
});
