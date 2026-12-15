// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/**
 * Slackware 15+ (needs a mirror enabled in /etc/slackpkg/mirrors). slackpkg
 * resolves no dependencies, so curl brings its libraries along. ripgrep is not
 * in the official tree.
 */
export default definePackageManager({
  key: 'slackpkg',
  bin: 'slackpkg',
  refresh: 'slackpkg -batch=on -default_answer=y update',
  install: (p) => `slackpkg -batch=on -default_answer=y install ${pkgList(p)}`,
  names: { curl: ['curl', 'nghttp2', 'brotli', 'cyrus-sasl'], 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'infozip', ripgrep: null, procps: 'procps-ng' },
});
