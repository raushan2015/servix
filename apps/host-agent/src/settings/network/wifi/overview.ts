// Author: RAUSHAN KUMAR CHAUDHARY
import type { WifiAdapter, WifiOverview, WifiSaved } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { splitTerse } from '../backends/network-manager.js';
import { nmRunning } from '../backends/network-manager.js';
import { listInterfaces } from '../links.js';
import { parseWifiList } from './parse.js';

const STATE = (s: string): WifiAdapter['state'] => (s.startsWith('connected') ? 'connected' : s.startsWith('connecting') ? 'connecting' : s === 'unmanaged' ? 'unmanaged' : s === 'unavailable' ? 'unavailable' : 'disconnected');

/** Saved Wi-Fi connections with the network name each one joins. */
export async function savedWifi(): Promise<WifiSaved[]> {
  const r = await hostCmd(['nmcli', '-t', '-f', 'NAME,UUID,TYPE,AUTOCONNECT,DEVICE', 'connection', 'show'], 15_000);
  const rows = r.out.split('\n').filter(Boolean).map(splitTerse).filter((c) => c[2] === '802-11-wireless');
  return Promise.all(
    rows.map(async ([name, uuid, , auto, device]) => {
      const ssid = (await hostCmd(['nmcli', '-g', '802-11-wireless.ssid', 'connection', 'show', 'uuid', uuid!], 10_000)).out.trim();
      return { uuid: uuid!, name: name!, ssid: ssid || name!, autoconnect: auto === 'yes', activeOn: device || null };
    }),
  );
}

export async function wifiAdapters(): Promise<WifiAdapter[]> {
  const [ifaces, dev] = await Promise.all([listInterfaces(), hostCmd(['nmcli', '-t', '-f', 'DEVICE,TYPE,STATE,CONNECTION', 'device'], 15_000)]);
  const nm = new Map(dev.out.split('\n').filter(Boolean).map(splitTerse).filter((c) => c[1] === 'wifi').map((c) => [c[0]!, c]));
  return ifaces
    .filter((i) => i.kind === 'wifi')
    .map((i) => {
      const row = nm.get(i.name);
      return { name: i.name, model: i.model, state: row ? STATE(row[2] ?? '') : 'unmanaged', ssid: null, ipv4: i.ipv4[0]?.address ?? null, signal: null };
    });
}

/**
 * GET /v1/network/wifi?name=&rescan=1 — adapters, what the chosen one hears,
 * and the saved networks. A rescan takes a few seconds.
 */
export async function wifiOverview(nameRaw: string | null, rescan: boolean): Promise<WifiOverview> {
  const hardware = (await listInterfaces()).filter((i) => i.kind === 'wifi');
  const empty = { radio: false, adapters: hardware.map((i) => ({ name: i.name, model: i.model, state: 'unmanaged' as const, ssid: null, ipv4: i.ipv4[0]?.address ?? null, signal: null })), networks: [], saved: [] };
  if (!hardware.length) return { ...empty, backend: null, reason: 'This server has no Wi-Fi adapter.' };
  if (!(await nmRunning())) return { ...empty, backend: null, reason: 'Wi-Fi is set up through NetworkManager here, and it is not running on this server. Install and start NetworkManager (Packages & Updates, Services) to join networks from this page.' };

  const [adapters, saved, radio] = await Promise.all([wifiAdapters(), savedWifi(), hostCmd(['nmcli', 'radio', 'wifi'], 10_000)]);
  const chosen = adapters.find((a) => a.name === nameRaw) ?? adapters.find((a) => a.state !== 'unmanaged') ?? adapters[0]!;
  const usable = chosen.state !== 'unmanaged' && chosen.state !== 'unavailable';
  const list = usable ? await hostCmd(['nmcli', '-t', '-f', 'IN-USE,BSSID,SSID,CHAN,FREQ,SIGNAL,SECURITY', 'device', 'wifi', 'list', 'ifname', chosen.name, '--rescan', rescan ? 'yes' : 'auto'], 40_000) : { out: '' };
  const heard = parseWifiList(list.out);
  const bySsid = new Map(saved.map((s) => [s.ssid, s.uuid]));
  for (const a of adapters) {
    const active = saved.find((s) => s.activeOn === a.name);
    a.ssid = active?.ssid ?? null;
    if (a.name === chosen.name) a.signal = heard.find((n) => n.inUse)?.signal ?? null;
  }
  return {
    backend: 'NetworkManager',
    reason: chosen.state === 'unmanaged' ? `${chosen.name} is not handled by NetworkManager on this server.` : null,
    radio: radio.out.trim() === 'enabled',
    adapters,
    networks: heard.map((n) => ({ ...n, savedUuid: bySsid.get(n.ssid) ?? null })),
    saved,
  };
}
