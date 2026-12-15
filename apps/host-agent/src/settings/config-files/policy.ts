// Author: RAUSHAN KUMAR CHAUDHARY
import { posix } from 'node:path';
import { bad } from '../../http.js';

/** Files under /etc Servix may show and edit; secrets are never read (shadow files, private keys). */
const DENY = [/^\/etc\/(g?shadow|g?shadow-|security\/opasswd)$/, /^\/etc\/ssh\/ssh_host_[^/]*_key$/, /^\/etc\/ssl\/private(\/|$)/, /^\/etc\/pki\/tls\/private(\/|$)/, /\.key$/, /^\/etc\/wireguard\//, /^\/etc\/NetworkManager\/system-connections\//, /^\/etc\/(krb5\.keytab|ppp\/(chap|pap)-secrets)$/];

export function checkEtcPath(v: unknown, what: 'file' | 'dir' = 'file'): string {
  if (typeof v !== 'string' || !v.startsWith('/') || v.length > 512 || /[\0\n]/.test(v)) throw bad('INVALID_PATH', 'Invalid path');
  const p = posix.normalize(v).replace(/\/+$/, '') || '/';
  if (p !== '/etc' && !p.startsWith('/etc/')) throw bad('INVALID_PATH', 'Only files under /etc can be opened here');
  if (what === 'file' && p === '/etc') throw bad('INVALID_PATH', 'Choose a file');
  if (DENY.some((re) => re.test(p))) throw bad('FORBIDDEN_PATH', `${p} holds secrets and is not shown here`);
  return p;
}
