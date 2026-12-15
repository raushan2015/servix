// Author: RAUSHAN KUMAR CHAUDHARY
import { Socket } from 'node:net';
import type { SshConnectionInfo, SshUser } from '@servix/types';
import { defaultInterface, ipv4Of } from '../../collectors/network.js';
import { hostCmd } from '../../host-cmd.js';
import { effectiveConfig } from './effective.js';

export async function connectionInfo(users: SshUser[]): Promise<SshConnectionInfo> {
  const [h, f, cfg, def] = await Promise.all([hostCmd(['hostname']), hostCmd(['hostname', '-f']), effectiveConfig(), defaultInterface()]);
  const hostname = h.out.trim();
  const user = users.find((u) => u.uid !== 0 && u.access === 'enabled') ?? users.find((u) => u.access === 'enabled') ?? null;
  return { hostname, fqdn: f.code === 0 && f.out.trim() ? f.out.trim() : hostname, ip: def ? await ipv4Of(def.name) : null, port: cfg?.ports[0] ?? 22, user: user?.name ?? null };
}

/** Connect to the SSH port and read the server's greeting ("SSH-2.0-OpenSSH_9.6…"). */
export async function testConnection(host: string | null, port: number): Promise<{ ok: boolean; banner: string | null; ms: number; target: string; error: string | null }> {
  const target = host ?? '127.0.0.1';
  const t0 = Date.now();
  return new Promise((resolve) => {
    const s = new Socket();
    let buf = '';
    const done = (ok: boolean, error: string | null) => {
      s.destroy();
      resolve({ ok, banner: buf.split('\n')[0]?.trim() || null, ms: Date.now() - t0, target: `${target}:${port}`, error });
    };
    s.setTimeout(5000);
    s.on('data', (d) => {
      buf += d.toString('utf8');
      if (buf.includes('\n')) done(/^SSH-/.test(buf), /^SSH-/.test(buf) ? null : 'Not an SSH server');
    });
    s.once('timeout', () => done(false, 'No answer within 5 s'));
    s.once('error', (e: NodeJS.ErrnoException) => done(false, e.code === 'ECONNREFUSED' ? 'Connection refused (sshd not listening)' : (e.code ?? e.message)));
    s.connect(port, target);
  });
}
