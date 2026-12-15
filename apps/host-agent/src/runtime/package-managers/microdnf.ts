// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Minimal RHEL-family images (UBI minimal, Rocky/Alma minimal). */
export default definePackageManager({
  key: 'microdnf',
  bin: 'microdnf',
  refresh: null,
  install: (p) => `microdnf install -y --nodocs --setopt=install_weak_deps=0 ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: null, procps: 'procps-ng' },
});
