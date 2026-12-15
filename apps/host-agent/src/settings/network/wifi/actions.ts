// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { nmRunning } from '../backends/network-manager.js';
import { savedWifi, wifiAdapters } from './overview.js';
import { parseWifiList } from './parse.js';

const conflict = (message: string) => new AgentError(409, 'WIFI_CONFLICT', message);
const ok = { ok: true } as const;

async function requireNm() {
  if (!(await nmRunning())) throw new AgentError(422, 'UNSUPPORTED', 'Wi-Fi is set up through NetworkManager here, and it is not running on this server');
}

async function adapter(name: unknown) {
  await requireNm();
  const a = (await wifiAdapters()).find((x) => x.name === name);
  if (!a) throw notFound('Wi-Fi adapter');
  if (a.state === 'unmanaged') throw conflict(`${a.name} is not handled by NetworkManager on this server`);
  return a;
}

async function saved(uuid: unknown) {
  await requireNm();
  const s = (await savedWifi()).find((x) => x.uuid === uuid);
  if (!s) throw notFound('Saved network');
  return s;
}

/** nmcli's failure, in words for the page. */
function why(err: string): string {
  if (/Secrets were required|secrets were required|802-11-wireless-security\.psk|property is invalid|No secrets/i.test(err)) return 'The password was not accepted';
  if (/No network with SSID|not found/i.test(err)) return 'That network is not in range any more';
  if (/timeout|timed out/i.test(err)) return 'The network did not answer in time — it may be out of range, or the password is wrong';
  const lines = err.trim().split('\n').filter((l) => l.trim() && !/^Hint:/.test(l));
  return lines.pop()?.replace(/^Error:\s*/, '') || 'The network could not be joined — it may be out of range, or the password is wrong';
}

/** Bring a saved connection up; the password, when given, travels on stdin and never in the command line. */
async function activate(uuid: string, ifname: string, password: string | null) {
  if (password === null) return hostCmd(['nmcli', '--wait', '30', 'connection', 'up', 'uuid', uuid, 'ifname', ifname], 60_000);
  // nmcli opens the file by name, and the agent's own stdin is a socket that cannot be opened that way: `cat` turns it into a pipe.
  return hostCmd(['sh', '-c', 'cat | nmcli --wait 30 connection up uuid "$1" ifname "$2" passwd-file /dev/stdin', 'sh', uuid, ifname], 60_000, `802-11-wireless-security.psk:${password}\n`);
}

/**
 * Join a network. A saved one is simply brought up; a new one is saved first
 * (so it is joined again after a restart) and deleted again when joining fails.
 */
export async function connectWifi(body: Record<string, unknown>): Promise<{ ok: true; ssid: string }> {
  const a = await adapter(body.name);
  if (a.state === 'unavailable') throw conflict('Wi-Fi is switched off — switch it on first');
  const ssid = typeof body.ssid === 'string' ? body.ssid : '';
  if (!ssid || Buffer.byteLength(ssid) > 32) throw bad('INVALID_INPUT', 'ssid: the name of the network (at most 32 bytes)');
  const password = typeof body.password === 'string' && body.password.length ? body.password : null;
  if (password !== null && (password.length < 8 || password.length > 63) && !/^[0-9a-fA-F]{64}$/.test(password)) throw bad('INVALID_INPUT', 'A Wi-Fi password has 8 to 63 characters');
  if (password !== null && /[\r\n]/.test(password)) throw bad('INVALID_INPUT', 'The password cannot hold a line break');

  const known = (await savedWifi()).find((s) => s.ssid === ssid);
  if (!known && password === null && body.hidden !== true) {
    const heard = parseWifiList((await hostCmd(['nmcli', '-t', '-f', 'IN-USE,BSSID,SSID,CHAN,FREQ,SIGNAL,SECURITY', 'device', 'wifi', 'list', 'ifname', a.name, '--rescan', 'no'], 20_000)).out).find((n) => n.ssid === ssid);
    if (heard?.auth === 'password') throw bad('PASSWORD_REQUIRED', `${ssid} needs a password`);
    if (heard?.auth === 'enterprise') throw new AgentError(422, 'UNSUPPORTED', `${ssid} asks for a user name and password (802.1X), which cannot be set up from this page yet`);
  }
  if (known && password === null) {
    const r = await activate(known.uuid, a.name, null);
    if (r.code !== 0) throw new AgentError(422, 'WIFI_FAILED', why(r.err || r.out));
    return { ok: true, ssid };
  }
  // A new password for a known network replaces the old entry.
  if (known) await hostCmd(['nmcli', 'connection', 'delete', 'uuid', known.uuid], 20_000);
  const security = password === null ? [] : ['wifi-sec.key-mgmt', body.wpa3 === true ? 'sae' : 'wpa-psk'];
  const add = await hostCmdOk(['nmcli', '-t', 'connection', 'add', 'type', 'wifi', 'ifname', a.name, 'con-name', ssid, 'ssid', ssid, 'connection.autoconnect', 'yes', ...(body.hidden === true ? ['wifi.hidden', 'yes'] : []), ...security], 30_000);
  const uuid = /\(([0-9a-f-]{36})\)/.exec(add)?.[1];
  if (!uuid) throw new AgentError(422, 'WIFI_FAILED', 'NetworkManager did not save the network');
  const r = await activate(uuid, a.name, password);
  if (r.code !== 0) {
    await hostCmd(['nmcli', 'connection', 'delete', 'uuid', uuid], 20_000);
    throw new AgentError(422, 'WIFI_FAILED', why(r.err || r.out));
  }
  return { ok: true, ssid };
}

/** Leave the current network; it stays saved but is not joined again until asked. */
export async function disconnectWifi(body: Record<string, unknown>): Promise<typeof ok> {
  const a = await adapter(body.name);
  if (a.state !== 'connected' && a.state !== 'connecting') throw conflict(`${a.name} is not on a network`);
  await hostCmdOk(['nmcli', 'device', 'disconnect', a.name], 30_000);
  return ok;
}

/** Delete a saved network with its password. */
export async function forgetWifi(body: Record<string, unknown>): Promise<typeof ok> {
  const s = await saved(body.uuid);
  await hostCmdOk(['nmcli', 'connection', 'delete', 'uuid', s.uuid], 30_000);
  return ok;
}

/** Whether a saved network is joined by itself when in range. */
export async function setWifiAutoconnect(body: Record<string, unknown>): Promise<typeof ok> {
  const s = await saved(body.uuid);
  await hostCmdOk(['nmcli', 'connection', 'modify', 'uuid', s.uuid, 'connection.autoconnect', body.autoconnect === true ? 'yes' : 'no'], 30_000);
  return ok;
}

/** Switch the Wi-Fi radio on or off (every Wi-Fi adapter of the server). */
export async function setWifiRadio(body: Record<string, unknown>): Promise<typeof ok> {
  await requireNm();
  await hostCmdOk(['nmcli', 'radio', 'wifi', body.on === true ? 'on' : 'off'], 30_000);
  return ok;
}
