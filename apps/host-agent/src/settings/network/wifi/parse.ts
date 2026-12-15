// Author: RAUSHAN KUMAR CHAUDHARY
import type { WifiNetwork } from '@servix/types';
import { splitTerse } from '../backends/network-manager.js';

type Heard = Omit<WifiNetwork, 'savedUuid'>;

const band = (mhz: number): Heard['band'] => (mhz >= 5925 ? '6 GHz' : mhz >= 4900 ? '5 GHz' : '2.4 GHz');

/** nmcli's SECURITY column ('WPA1 WPA2', 'WPA2 802.1X', '--') → what to show and how the network is joined. Pure (tested). */
export function wifiSecurity(raw: string): Pick<Heard, 'security' | 'auth'> {
  const words = raw.split(/\s+/).filter((w) => w && w !== '--');
  if (!words.length) return { security: 'Open', auth: 'open' };
  const enterprise = words.includes('802.1X');
  const kinds = words.filter((w) => w !== '802.1X').map((w) => (w === 'WPA1' ? 'WPA' : w));
  // Opportunistic encryption (OWE) needs no password.
  if (kinds.length && kinds.every((k) => k === 'OWE')) return { security: 'Open (encrypted)', auth: 'open' };
  return { security: `${kinds.join(' ') || 'WPA'}${enterprise ? ' Enterprise' : ''}`, auth: enterprise ? 'enterprise' : 'password' };
}

/**
 * `nmcli -t -f IN-USE,BSSID,SSID,CHAN,FREQ,SIGNAL,SECURITY device wifi list`
 * → one entry per network name (its strongest access point), strongest
 * first; the network in use stays on top. Pure (tested).
 */
export function parseWifiList(text: string): Heard[] {
  const best = new Map<string, Heard>();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const [inUse, bssid, ssid, chan, freq, signal, sec] = splitTerse(line);
    if (!bssid) continue;
    const n: Heard = { ssid: ssid ?? '', bssid, signal: Number(signal) || 0, channel: Number(chan) || 0, band: band(parseInt(freq ?? '', 10) || 0), ...wifiSecurity(sec ?? ''), inUse: inUse?.trim() === '*' };
    // Hidden networks have no name to group by: each access point stands alone.
    const key = n.ssid || `\0${n.bssid}`;
    const cur = best.get(key);
    if (!cur || (n.inUse && !cur.inUse) || (n.inUse === cur.inUse && n.signal > cur.signal)) best.set(key, n);
  }
  return [...best.values()].sort((a, b) => Number(b.inUse) - Number(a.inUse) || b.signal - a.signal || a.ssid.localeCompare(b.ssid));
}
