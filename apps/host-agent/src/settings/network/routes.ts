// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { setDns } from '../dns/write-dns.js';
import * as bluetooth from './bluetooth/actions.js';
import { bluetoothOverview } from './bluetooth/overview.js';
import { interfaceConfig, setInterfaceConfig } from './config.js';
import { runDiagnostic } from './diagnostics.js';
import { restartInterface, setLinkState } from './link-actions.js';
import { addGroup } from './group.js';
import { networkOverview } from './overview.js';
import { confirmChange, revertChange } from './pending.js';
import { networkReport } from './report.js';
import { addRoute, deleteRoute } from './route-ops.js';
import * as tailscale from './tailscale/actions.js';
import { NetTraffic } from './traffic.js';
import { addVlan, removeInterface } from './vlan.js';
import { connectWifi, disconnectWifi, forgetWifi, setWifiAutoconnect, setWifiRadio } from './wifi/actions.js';
import { wifiOverview } from './wifi/overview.js';
import * as wireguard from './wireguard/actions.js';
import { wireguardOverview } from './wireguard/overview.js';

/** My Server › Settings › Network. */
export function networkRoutes(): Routes {
  const traffic = new NetTraffic();
  traffic.start();
  return {
    'GET /v1/network': () => networkOverview(traffic),
    'GET /v1/network/traffic': async ({ url }) => traffic.history(url.searchParams.get('name') ?? ''),
    'GET /v1/network/config': ({ url }) => interfaceConfig(url.searchParams.get('name')),
    'GET /v1/network/report': () => networkReport(),
    'POST /v1/network/config': ({ body }) => setInterfaceConfig(body),
    'POST /v1/network/link': ({ body }) => setLinkState(body.name, body.up),
    'POST /v1/network/restart': ({ body }) => restartInterface(body.name),
    'POST /v1/network/vlan': ({ body }) => addVlan(body),
    'POST /v1/network/group': ({ body }) => addGroup(body),
    'POST /v1/network/remove': ({ body }) => removeInterface(body.name),
    'POST /v1/network/route': ({ body }) => addRoute(body),
    'POST /v1/network/route/delete': ({ body }) => deleteRoute(body),
    'POST /v1/network/dns': ({ body }) => setDns(body),
    'POST /v1/network/confirm': ({ body }) => confirmChange(body.id),
    'POST /v1/network/revert': ({ body }) => revertChange(body.id),
    'POST /v1/network/diagnose': ({ body }) => runDiagnostic(body),

    'GET /v1/network/wifi': ({ url }) => wifiOverview(url.searchParams.get('name'), url.searchParams.get('rescan') === '1'),
    'POST /v1/network/wifi/connect': ({ body }) => connectWifi(body),
    'POST /v1/network/wifi/disconnect': ({ body }) => disconnectWifi(body),
    'POST /v1/network/wifi/forget': ({ body }) => forgetWifi(body),
    'POST /v1/network/wifi/autoconnect': ({ body }) => setWifiAutoconnect(body),
    'POST /v1/network/wifi/radio': ({ body }) => setWifiRadio(body),

    'GET /v1/network/tailscale': () => tailscale.tailscaleOverview(),
    'POST /v1/network/tailscale/install': () => tailscale.installTailscale(),
    'POST /v1/network/tailscale/connect': ({ body }) => tailscale.connectTailscale(body),
    'POST /v1/network/tailscale/disconnect': () => tailscale.disconnectTailscale(),
    'POST /v1/network/tailscale/settings': ({ body }) => tailscale.setTailscale(body),

    'GET /v1/network/wireguard': () => wireguardOverview(),
    'POST /v1/network/wireguard/install': () => wireguard.installWireguard(),
    'POST /v1/network/wireguard/create': ({ body }) => wireguard.createTunnel(body),
    'POST /v1/network/wireguard/import': ({ body }) => wireguard.importTunnel(body),
    'POST /v1/network/wireguard/state': ({ body }) => wireguard.setTunnelState(body),
    'POST /v1/network/wireguard/enabled': ({ body }) => wireguard.setTunnelEnabled(body),
    'POST /v1/network/wireguard/delete': ({ body }) => wireguard.deleteTunnel(body),
    'POST /v1/network/wireguard/peer/add': ({ body }) => wireguard.addPeer(body),
    'POST /v1/network/wireguard/peer/config': ({ body }) => wireguard.peerConfig(body),
    'POST /v1/network/wireguard/peer/remove': ({ body }) => wireguard.removePeer(body),

    'GET /v1/network/bluetooth': () => bluetoothOverview(),
    'POST /v1/network/bluetooth/install': () => bluetooth.installBluetooth(),
    'POST /v1/network/bluetooth/power': ({ body }) => bluetooth.setPower(body),
    'POST /v1/network/bluetooth/discoverable': ({ body }) => bluetooth.setDiscoverable(body),
    'POST /v1/network/bluetooth/rename': ({ body }) => bluetooth.rename(body),
    'POST /v1/network/bluetooth/search': ({ body }) => bluetooth.search(body),
    'POST /v1/network/bluetooth/pair': ({ body }) => bluetooth.pair(body),
    'POST /v1/network/bluetooth/connect': ({ body }) => bluetooth.connect(body),
    'POST /v1/network/bluetooth/disconnect': ({ body }) => bluetooth.disconnect(body),
    'POST /v1/network/bluetooth/trust': ({ body }) => bluetooth.trust(body),
    'POST /v1/network/bluetooth/remove': ({ body }) => bluetooth.remove(body),
  };
}
