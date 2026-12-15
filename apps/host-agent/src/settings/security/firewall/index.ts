// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import type { FirewallBackend, FirewallRule, FirewallStatus, HostTask, NetPending } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { hostPackageManager } from '../../install-package.js';
import { installTool } from '../../tools/actions.js';
import { applyWithRollback } from '../../network/pending.js';
import { sq } from '../../network/backends/types.js';
import { firewalldState, richRule } from './firewalld.js';
import { serviceNames } from './services.js';
import { ufwArgs, ufwState } from './ufw.js';

const has = async (bin: string) => (await hostCmd(['sh', '-c', `command -v ${bin}`])).code === 0;

export async function firewallBackend(): Promise<{ backend: FirewallBackend | null; installed: boolean }> {
  const [ufw, fwd, nft, ipt] = await Promise.all([has('ufw'), has('firewall-cmd'), has('nft'), has('iptables')]);
  if (fwd && (!ufw || (await hostCmd(['firewall-cmd', '--state'])).out.trim() === 'running')) return { backend: 'firewalld', installed: true };
  if (ufw) return { backend: 'ufw', installed: true };
  if (nft) return { backend: 'nftables', installed: false };
  if (ipt) return { backend: 'iptables', installed: false };
  return { backend: null, installed: false };
}

export async function firewallStatus(): Promise<FirewallStatus> {
  const { backend, installed } = await firewallBackend();
  const names = await serviceNames();
  const docker = (await hostCmd(['sh', '-c', 'pgrep -x dockerd >/dev/null && iptables -S DOCKER >/dev/null 2>&1'])).code === 0;
  const base = { backend, installed, dockerBypass: docker && (backend === 'ufw' || backend === 'firewalld'), packageManager: installed ? null : await hostPackageManager() };
  if (backend === 'ufw') {
    const s = await ufwState(names);
    return { ...base, active: s.active, manageable: true, defaultIncoming: s.incoming, defaultOutgoing: s.outgoing, rules: s.rules, raw: null };
  }
  if (backend === 'firewalld') {
    const s = await firewalldState(names);
    return { ...base, active: s.active, manageable: true, defaultIncoming: s.incoming, defaultOutgoing: s.outgoing, rules: s.rules, raw: null };
  }
  // Read-only: whatever nftables / iptables hold (Docker, libvirt, hand-written rules…).
  const raw = backend === 'nftables' ? await hostCmd(['nft', 'list', 'ruleset'], 15_000) : backend === 'iptables' ? await hostCmd(['iptables-save'], 15_000) : null;
  const text = raw?.out.trim() ?? '';
  const count = (text.match(/^\s*(ip|ip6|tcp|udp|iif|oif|ct|meta|counter|-A)\b/gm) ?? []).length;
  return { ...base, active: count > 0, manageable: false, defaultIncoming: /chain input[^}]*policy drop/i.test(text) || /^:INPUT DROP/m.test(text) ? 'deny' : 'allow', defaultOutgoing: 'allow', rules: [], raw: text.slice(0, 200_000) || null };
}

/**
 * ufw keeps its rules in these two files. Undoing a change puts the files back
 * and reloads, rather than running the opposite command: adding "deny 22" where
 * "allow 22" exists replaces that rule, and deleting the new one afterwards
 * would leave neither — with the firewall on, nobody could log in again.
 */
const UFW_RULES = ['/etc/ufw/user.rules', '/etc/ufw/user6.rules'];
const UFW_RELOAD_IF_ON = 'if ufw status | grep -q "^Status: active"; then ufw reload; fi; true';

const PORT = /^(\d{1,5})(?:[:-](\d{1,5}))?$/;

function checkRule(b: Record<string, unknown>) {
  const action = b.action as FirewallRule['action'];
  if (!['allow', 'deny', 'reject', 'limit'].includes(action)) throw bad('INVALID_INPUT', 'Action: allow, deny, reject or limit');
  const direction = b.direction === 'out' ? 'out' : 'in';
  const protocol = (['tcp', 'udp', 'any'].includes(b.protocol as string) ? b.protocol : 'tcp') as FirewallRule['protocol'];
  const port = typeof b.port === 'string' && b.port.trim() ? b.port.trim().replace('-', ':') : null;
  if (port) {
    const m = PORT.exec(port);
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 65535 || (m[2] && (Number(m[2]) > 65535 || Number(m[2]) <= Number(m[1])))) throw bad('INVALID_INPUT', 'Port: 1–65535 or a range like 8000:8100');
    if (m[2] && protocol === 'any') throw bad('INVALID_INPUT', 'A port range needs TCP or UDP');
  }
  const source = typeof b.source === 'string' && b.source.trim() && b.source.trim() !== 'any' ? b.source.trim() : null;
  if (source) {
    const [a, p] = source.split('/');
    if (!isIP(a ?? '') || (p !== undefined && !/^\d{1,3}$/.test(p))) throw bad('INVALID_INPUT', 'Source: an IP address or range, e.g. 192.168.1.0/24');
  }
  if (!port && !source) throw bad('INVALID_INPUT', 'Give a port or a source address');
  const description = typeof b.description === 'string' ? b.description.replace(/[\r\n']/g, ' ').trim().slice(0, 60) : '';
  return { action, direction, protocol, port, source, description } as const;
}

/** Add a rule (rolled back unless the page can still reach the server). */
export async function addFirewallRule(b: Record<string, unknown>): Promise<NetPending> {
  const { backend } = await firewallBackend();
  const r = checkRule(b);
  const label = `${r.action} ${r.direction} ${r.port ?? 'any port'}${r.protocol !== 'any' ? `/${r.protocol}` : ''}${r.source ? ` ${r.direction === 'out' ? 'to' : 'from'} ${r.source}` : ''}`;
  if (backend === 'ufw') {
    const args = ufwArgs(r);
    return applyWithRollback(`Firewall: ${label}`, { files: UFW_RULES, run: async () => undefined, apply: `ufw ${args}`, revert: UFW_RELOAD_IF_ON });
  }
  if (backend === 'firewalld') {
    if (r.direction === 'out') throw new AgentError(422, 'UNSUPPORTED', 'firewalld zones filter incoming traffic; outgoing rules are not supported here');
    const simple = r.action === 'allow' && !r.source && r.port;
    const spec = simple ? `--add-port=${r.port!.replace(':', '-')}/${r.protocol === 'any' ? 'tcp' : r.protocol}` : `--add-rich-rule=${sq(richRule(r))}`;
    const undo = spec.replace('--add-', '--remove-');
    return applyWithRollback(`Firewall: ${label}`, { files: [], run: async () => undefined, apply: `firewall-cmd ${spec} && firewall-cmd --permanent ${spec}`, revert: `firewall-cmd ${undo}; firewall-cmd --permanent ${undo}` });
  }
  throw new AgentError(422, 'NO_FIREWALL_TOOL', 'Install ufw or firewalld to manage rules here');
}

export async function deleteFirewallRule(id: unknown): Promise<NetPending> {
  const s = await firewallStatus();
  const r = s.rules.find((x) => x.id === id);
  if (!r) throw notFound('Rule');
  if (s.backend === 'ufw') {
    if (!/^[A-Za-z0-9 .:/,_-]+$/.test(r.id)) throw bad('INVALID_INPUT', 'This rule has unusual characters; remove it with ufw directly');
    return applyWithRollback(`Firewall: delete ${r.action} ${r.port ?? ''} ${r.source ?? ''}`.trim(), { files: UFW_RULES, run: async () => undefined, apply: `ufw delete ${r.id}`, revert: UFW_RELOAD_IF_ON });
  }
  if (s.backend === 'firewalld') {
    const [kind, value] = [r.id.slice(0, r.id.indexOf(':')), r.id.slice(r.id.indexOf(':') + 1)];
    const flag = kind === 'service' ? 'service' : kind === 'port' ? 'port' : 'rich-rule';
    const v = sq(value);
    return applyWithRollback(`Firewall: remove ${value}`, { files: [], run: async () => undefined, apply: `firewall-cmd --remove-${flag}=${v}; firewall-cmd --permanent --remove-${flag}=${v}`, revert: `firewall-cmd --add-${flag}=${v}; firewall-cmd --permanent --add-${flag}=${v}` });
  }
  throw new AgentError(422, 'NO_FIREWALL_TOOL', 'Rules are read-only here');
}

/**
 * `ufw disable` sets the FORWARD policy to ACCEPT. Docker starts with it at
 * DROP (only its own chains let container traffic through), so on a Docker
 * host that policy is put back; otherwise turning the firewall off would open
 * forwarding between networks until Docker restarts.
 */
const KEEP_DOCKER_POLICY = 'for t in iptables ip6tables; do if $t -S DOCKER-FORWARD >/dev/null 2>&1 || $t -S DOCKER-USER >/dev/null 2>&1; then $t -P FORWARD DROP; fi; done; true';
const UFW_OFF = `ufw --force disable; ${KEEP_DOCKER_POLICY}`;

/**
 * Turn the firewall on/off. Turning it on first allows the ports this page
 * and SSH use, and is rolled back unless the page confirms it can still
 * reach the server.
 */
export async function setFirewallEnabled(b: Record<string, unknown>): Promise<NetPending | { ok: true }> {
  const { backend } = await firewallBackend();
  const on = b.enabled === true;
  const keep = (Array.isArray(b.keepPorts) ? b.keepPorts : []).map(Number).filter((p) => Number.isInteger(p) && p > 0 && p < 65536);
  if (backend === 'ufw') {
    if (!on) {
      await hostCmd(['sh', '-c', UFW_OFF]);
      return { ok: true };
    }
    const allow = keep.map((p) => `ufw allow ${p}/tcp comment 'Kept open by Servix'`).join('; ');
    // Undoing puts the rule files back (so the kept-port rules go too) and turns it off again.
    return applyWithRollback('Firewall: turn on', { files: UFW_RULES, run: async () => undefined, apply: `${allow ? `${allow}; ` : ''}ufw --force enable`, revert: UFW_OFF });
  }
  if (backend === 'firewalld') {
    if (!on) {
      await hostCmd(['sh', '-c', 'systemctl disable --now firewalld 2>/dev/null || rc-service firewalld stop']);
      return { ok: true };
    }
    const allow = keep.map((p) => `firewall-offline-cmd --add-port=${p}/tcp 2>/dev/null`).join('; ');
    return applyWithRollback('Firewall: turn on', { files: [], run: async () => undefined, apply: `${allow ? `${allow}; ` : ''}systemctl enable --now firewalld || rc-service firewalld start`, revert: 'systemctl disable --now firewalld 2>/dev/null || rc-service firewalld stop' });
  }
  throw new AgentError(422, 'NO_FIREWALL_TOOL', 'Install ufw or firewalld first');
}

export async function reloadFirewall(): Promise<{ ok: true }> {
  const { backend } = await firewallBackend();
  const r = await hostCmd(backend === 'ufw' ? ['ufw', 'reload'] : backend === 'firewalld' ? ['firewall-cmd', '--reload'] : ['true'], 60_000);
  if (r.code !== 0) throw new AgentError(422, 'RELOAD_FAILED', (r.err || r.out).trim());
  return { ok: true };
}

/** ufw: delete every rule and turn it off (the rules are saved first so the rollback can restore them). */
export async function resetFirewall(): Promise<NetPending> {
  const { backend } = await firewallBackend();
  if (backend !== 'ufw') throw new AgentError(422, 'UNSUPPORTED', 'Reset is available for ufw');
  const s = await firewallStatus();
  return applyWithRollback('Firewall: reset', { files: UFW_RULES, run: async () => undefined, apply: `ufw --force reset && { ${KEEP_DOCKER_POLICY}; }`, revert: s.active ? 'ufw --force enable' : 'true' });
}

/** ufw on Debian/Ubuntu/Arch/Alpine; firewalld on RHEL/Fedora/Rocky/Alma/openSUSE (the catalog decides). */
export const installFirewall = (): Promise<HostTask> => installTool('firewall');
