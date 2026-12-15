// Author: RAUSHAN KUMAR CHAUDHARY
import { definePackageManager, pkgList } from './types.js';

/** Alpine Linux (musl: Node.js comes from Alpine's own packages). */
export default definePackageManager({
  key: 'apk',
  bin: 'apk',
  refresh: 'apk update -q',
  install: (p) => `apk add -q --no-cache ${pkgList(p)}`,
  names: { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'ripgrep', procps: 'procps' },
  node: ['nodejs', 'npm'],
});
