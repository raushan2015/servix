// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { HostTask, TailscaleOverview } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { serviceCtl } from '../../service-ctl.js';
import { startHostTask } from '../../tasks.js';
import { v4Net } from '../wireguard/parse.js';
import { tailscaleOverview as build, type TsPrefs, type TsStatus } from './parse.js';

const ok = { ok: true } as const;

const json = <T>(text: string): T | null => {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

/** GET /v1/network/tailscale */
export async function tailscaleOverview(): Promise<TailscaleOverview> {
  if (!(await hostWhich('tailscale'))) return { installed: false, ...build(null, null) };
  const [status, prefs] = await Promise.all([hostCmd(['tailscale', 'status', '--json'], 15_000), hostCmd(['tailscale', 'debug', 'prefs'], 15_000)]);
  // Without its service the tool has nobody to ask and prints no JSON.
  return { installed: true, ...build(json<TsStatus>(status.out), json<TsPrefs>(prefs.out)) };
}

/** Tailscale's own installer: it adds their package source for this distribution and installs from it. */
export async function installTailscale(): Promise<HostTask> {
  return startHostTask('Install Tailscale', 'set -e; s=$(if command -v curl >/dev/null; then curl -fsSL https://tailscale.com/install.sh; else wget -qO- https://tailscale.com/install.sh; fi) && [ -n "$s" ] && printf "%s\\n" "$s" | sh; command -v tailscale >/dev/null 2>&1; if [ -d /run/systemd/system ]; then systemctl enable --now tailscaled; fi', 20 * 60_000);
}

async function current(): Promise<TailscaleOverview> {
  const t = await tailscaleOverview();
  if (!t.installed) throw new AgentError(422, 'NOT_INSTALLED', 'Tailscale is not installed on this server — install it first');
  return t;
}

const why = (r: { err: string; out: string }, fallback: string) => (r.err || r.out).trim().split('\n').filter(Boolean).pop() ?? fallback;

/**
 * Connect. A server that is not signed in yet gets a sign-in page to open
 * (returned here), or is signed in at once with an auth key from the admin console.
 */
export async function connectTailscale(body: Record<string, unknown>): Promise<{ authUrl: string | null }> {
  let t = await current();
  if (t.state === 'no-service') {
    if (!(await serviceCtl(['tailscaled'], 'enable'))) throw new AgentError(422, 'COMMAND_FAILED', 'The Tailscale service (tailscaled) could not be started — look at it under Services');
    await new Promise((r) => setTimeout(r, 2000));
    t = await current();
  }
  const key = typeof body.authKey === 'string' ? body.authKey.trim() : '';
  if (key && !/^tskey-[A-Za-z0-9_-]{10,200}$/.test(key)) throw bad('INVALID_INPUT', 'An auth key starts with "tskey-" (Tailscale admin console › Settings › Keys)');
  if (key) {
    // Through a file in memory: a key on the command line would show in the process list.
    const tmp = `/run/servix-ts-${randomBytes(8).toString('hex')}`;
    try {
      await hostCmdOk(['sh', '-c', 'umask 077; cat > "$1"', 'sh', tmp], 15_000, key);
      const r = await hostCmd(['tailscale', 'up', `--auth-key=file:${tmp}`, '--timeout=40s'], 60_000);
      if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Tailscale did not accept the key: ${why(r, 'tailscale up failed')}`);
    } finally {
      await hostCmd(['rm', '-f', tmp]);
    }
    return { authUrl: null };
  }
  if (t.state !== 'needs-login') {
    const r = await hostCmd(['tailscale', 'up', '--timeout=20s'], 40_000);
    if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Tailscale did not connect: ${why(r, 'tailscale up failed')}`);
    return { authUrl: null };
  }
  // Not signed in: "up" waits for the sign-in, so it is given a moment only; the page to open then shows in its
  // output, or a little later in the status.
  const r = await hostCmd(['tailscale', 'up', '--timeout=12s'], 30_000);
  let url = /https:\/\/\S+/.exec(r.err + r.out)?.[0] ?? null;
  for (let i = 0; i < 4 && !url; i++) {
    url = (await current()).authUrl;
    if (!url) await new Promise((done) => setTimeout(done, 1500));
  }
  if (!url && r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Tailscale did not start the sign-in: ${why(r, 'tailscale up failed')}`);
  return { authUrl: url };
}

/** Leave the tailnet until connected again. The sign-in is kept. */
export async function disconnectTailscale(): Promise<typeof ok> {
  await current();
  const r = await hostCmd(['tailscale', 'down'], 30_000);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Tailscale did not disconnect: ${why(r, 'tailscale down failed')}`);
  return ok;
}

/** Change settings; only the ones given are touched (`tailscale set`). */
export async function setTailscale(body: Record<string, unknown>): Promise<typeof ok> {
  const t = await current();
  if (t.state === 'no-service') throw new AgentError(422, 'NOT_RUNNING', 'The Tailscale service is not running — connect first');
  const args: string[] = [];
  const flag = (key: string, name: string) => typeof body[key] === 'boolean' && args.push(`--${name}=${String(body[key])}`);
  flag('acceptRoutes', 'accept-routes');
  flag('advertiseExitNode', 'advertise-exit-node');
  flag('ssh', 'ssh');
  flag('shieldsUp', 'shields-up');
  if (Array.isArray(body.advertisedRoutes)) {
    const routes = body.advertisedRoutes.map((r) => (typeof r === 'string' ? r.trim() : ''));
    if (routes.length > 50 || routes.some((r) => !v4Net(r) && !/^[0-9A-Fa-f:]+\/\d{1,3}$/.test(r))) throw bad('INVALID_INPUT', 'Networks look like 192.168.1.0/24');
    args.push(`--advertise-routes=${routes.join(',')}`);
  }
  if (body.exitNode === null || body.exitNode === '') args.push('--exit-node=');
  else if (typeof body.exitNode === 'string') {
    const p = t.peers.find((x) => x.id === body.exitNode);
    if (!p) throw notFound('Device');
    if (!p.exitNodeOption || !p.addresses[0]) throw new AgentError(409, 'TAILSCALE_CONFLICT', `${p.name} does not offer to be an exit node`);
    // The local network stays reachable directly, or this page would be cut off from it.
    args.push(`--exit-node=${p.addresses[0]}`, '--exit-node-allow-lan-access=true');
  }
  if (!args.length) throw bad('INVALID_INPUT', 'Nothing to change');
  const r = await hostCmd(['tailscale', 'set', ...args], 40_000);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Tailscale refused the change: ${why(r, 'tailscale set failed')}`);
  return ok;
}
