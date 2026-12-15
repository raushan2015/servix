// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Network: interfaces, IP configuration, DNS, routes and diagnostics. */

/** The tool that owns an interface's saved configuration. */
export type NetBackend = 'netplan' | 'NetworkManager' | 'systemd-networkd' | 'ifupdown' | 'wicked' | 'unraid';

export type NetKind = 'ethernet' | 'wifi' | 'bridge' | 'bond' | 'vlan' | 'virtual' | 'tunnel' | 'loopback' | 'other';

export interface NetAddress {
  /** "192.168.1.100/24" */
  cidr: string;
  address: string;
  prefix: number;
  /** Leased from DHCP (or SLAAC for IPv6). */
  dynamic: boolean;
  scope: string;
}

export interface NetInterface {
  name: string;
  kind: NetKind;
  /** "Ethernet", "Wi-Fi", "Bridge", "VLAN 10"… */
  typeLabel: string;
  /** Kernel operational state. */
  state: 'up' | 'down' | 'dormant' | 'unknown';
  /** Administratively up (`ip link set up`). */
  adminUp: boolean;
  carrier: boolean;
  ipv4: NetAddress[];
  ipv6: NetAddress[];
  mac: string | null;
  mtu: number;
  speedMbps: number | null;
  duplex: string | null;
  driver: string | null;
  /** Hardware name from the PCI/USB database ("Intel I219-V Gigabit Network Connection"). */
  model: string | null;
  /** Bridge or bond this port belongs to. */
  master: string | null;
  /** VLAN parent. */
  parent: string | null;
  vlanId: number | null;
  /** Created by Docker / libvirt / a VPN: shown, not configured here. */
  managedBy: string | null;
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrors: number;
  txErrors: number;
  rxDropped: number;
  txDropped: number;
  /** Bytes per second over the last sample. */
  rxRate: number | null;
  txRate: number | null;
}

export interface NetRoute {
  family: 4 | 6;
  /** "default", "192.168.1.0/24" */
  destination: string;
  gateway: string | null;
  dev: string | null;
  metric: number | null;
  /** "kernel", "dhcp", "static", "boot", "ra"… */
  protocol: string | null;
  scope: string | null;
  /** Saved in the interface's configuration (survives a reboot). */
  saved: boolean;
}

export type DnsManager = 'systemd-resolved' | 'NetworkManager' | 'resolvconf' | 'unraid' | 'file';

export interface DnsServerEntry {
  address: string;
  /** Interface the server came from (DHCP / per-link), null = system-wide. */
  iface: string | null;
  /** Set here (system-wide list), as opposed to learned from DHCP. */
  configured: boolean;
  /** Answered a test query. null = not tested. */
  reachable: boolean | null;
}

export interface DnsSettings {
  manager: DnsManager;
  servers: DnsServerEntry[];
  searchDomains: string[];
  /** resolv.conf "options" (ndots:2, edns0, rotate…). */
  options: string[];
  /** File the system-wide list is saved in. */
  configPath: string;
  /** Fallback servers used when nothing else is configured (systemd-resolved). */
  fallback: string[];
}

export interface NetworkOverview {
  interfaces: NetInterface[];
  routes: NetRoute[];
  defaultRoute: { gateway: string; dev: string; metric: number | null } | null;
  defaultRoute6: { gateway: string; dev: string } | null;
  dns: DnsSettings;
  /** Tool used for new configuration on this server. */
  backend: NetBackend | null;
  /** Interface the default route goes through (the one browsers most likely reach Servix on). */
  primary: string | null;
  /** A change waiting to be confirmed (rolled back otherwise). */
  pending: NetPending | null;
}

export interface StaticRoute {
  to: string;
  via: string;
  metric: number | null;
}

export interface InterfaceConfig {
  name: string;
  backend: NetBackend | null;
  /** File or connection the settings live in. */
  source: string | null;
  ipv4: { method: 'dhcp' | 'static' | 'disabled' | 'unknown'; addresses: string[]; gateway: string | null };
  ipv6: { method: 'auto' | 'dhcp' | 'static' | 'disabled' | 'unknown'; addresses: string[] };
  dns: string[];
  mtu: number | null;
  routes: StaticRoute[];
  /** Why this interface can't be changed here (Docker bridge…), else null. */
  readOnly: string | null;
}

/** A network change waiting for the browser to confirm it can still reach the server. */
export interface NetPending {
  id: string;
  /** Rolled back at this time unless confirmed. */
  revertAt: string;
  summary: string;
}

export interface NetTrafficPoint {
  t: string;
  rx: number;
  tx: number;
}

export type NetDiagTool = 'ping' | 'traceroute' | 'dns' | 'port' | 'interface' | 'speed';

export interface NetDiagResult {
  tool: NetDiagTool;
  ok: boolean;
  /** One-line result ("4/4 replies, avg 12.3 ms"). */
  summary: string;
  output: string;
}

// ── Wi-Fi ──

export interface WifiNetwork {
  /** Empty for a network that hides its name. */
  ssid: string;
  /** The strongest access point of this name. */
  bssid: string;
  /** 0–100. */
  signal: number;
  channel: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  /** 'WPA2', 'WPA2 WPA3', 'WPA2 Enterprise', 'Open'. */
  security: string;
  /** How it is joined: with nothing, a password, or a user name and password (802.1X). */
  auth: 'open' | 'password' | 'enterprise';
  /** The adapter is on this network now. */
  inUse: boolean;
  /** uuid of the saved connection for this name, when there is one. */
  savedUuid: string | null;
}

export interface WifiSaved {
  uuid: string;
  name: string;
  ssid: string;
  /** Joined by itself when in range. */
  autoconnect: boolean;
  /** Adapter it is active on now, else null. */
  activeOn: string | null;
}

export interface WifiAdapter {
  name: string;
  model: string | null;
  /** 'connected', 'disconnected', 'connecting', 'unavailable' (radio off or no driver), 'unmanaged'. */
  state: 'connected' | 'disconnected' | 'connecting' | 'unavailable' | 'unmanaged';
  ssid: string | null;
  ipv4: string | null;
  signal: number | null;
}

export interface WifiOverview {
  /** The tool that runs Wi-Fi here; null when there is none this page can drive. */
  backend: 'NetworkManager' | null;
  /** Why nothing can be done here, when so. */
  reason: string | null;
  /** The Wi-Fi radio is switched on. */
  radio: boolean;
  adapters: WifiAdapter[];
  /** What the chosen adapter hears, strongest first. */
  networks: WifiNetwork[];
  saved: WifiSaved[];
}

// ── Bluetooth ──

export interface BluetoothDevice {
  address: string;
  name: string;
  /** 'audio-headset', 'input-keyboard', 'phone'… as BlueZ classes it; null when unknown. */
  icon: string | null;
  paired: boolean;
  trusted: boolean;
  blocked: boolean;
  connected: boolean;
  /** dBm, while the device is in range during a search. */
  rssi: number | null;
  /** Percent, when the device reports it. */
  battery: number | null;
}

export interface BluetoothAdapter {
  address: string;
  name: string;
  powered: boolean;
  discoverable: boolean;
  pairable: boolean;
  discovering: boolean;
}

export interface BluetoothOverview {
  /** BlueZ (bluetoothctl) is on the server and its service runs. */
  available: boolean;
  /** Why nothing can be done here, when so. */
  reason: string | null;
  adapter: BluetoothAdapter | null;
  devices: BluetoothDevice[];
}

// ── WireGuard ──

export interface WireguardPeer {
  publicKey: string;
  /** The name given on this page ('Phone'); null for a peer written by hand. */
  name: string | null;
  allowedIps: string[];
  /** Where it was last heard from, or where it is reached. */
  endpoint: string | null;
  /** Last time the two sides exchanged keys; null when never (or the tunnel is off). */
  latestHandshake: string | null;
  rxBytes: number;
  txBytes: number;
  /** Its configuration file is kept on this server and can be shown again. */
  hasConfig: boolean;
}

export interface WireguardTunnel {
  /** 'wg0' — also the name of the network interface. */
  name: string;
  up: boolean;
  /** Started with the server; null where this page cannot arrange that (no systemd). */
  enabled: boolean | null;
  addresses: string[];
  listenPort: number | null;
  publicKey: string | null;
  /** 'server': other devices connect to this one. 'client': it connects out to another server. */
  role: 'server' | 'client';
  /** Peers reach the internet and the local network through this server. */
  nat: boolean;
  /** All of this server's own traffic goes through the tunnel (a peer has 0.0.0.0/0). */
  routesAll: boolean;
  /** Made on this page: peers can be added and it can be deleted here. */
  ours: boolean;
  peers: WireguardPeer[];
}

export interface WireguardOverview {
  /** The wg and wg-quick tools are on the server. */
  installed: boolean;
  tunnels: WireguardTunnel[];
  /** A free name, subnet and port for a new tunnel. */
  suggestion: { name: string; address: string; listenPort: number };
}

// ── Tailscale ──

export interface TailscalePeer {
  id: string;
  name: string;
  /** 'ipad.tail1234.ts.net' */
  dnsName: string;
  addresses: string[];
  os: string;
  online: boolean;
  lastSeen: string | null;
  /** This server sends its internet traffic through it now. */
  exitNode: boolean;
  /** It offers to be an exit node. */
  exitNodeOption: boolean;
  /** Talking to it straight (true) or through a relay (false); null when idle. */
  direct: boolean | null;
}

export interface TailscaleOverview {
  installed: boolean;
  /** 'no-service': the tailscaled service is not running. */
  state: 'running' | 'stopped' | 'needs-login' | 'starting' | 'no-service';
  /** The page to sign in at, while a sign-in is waiting. */
  authUrl: string | null;
  version: string | null;
  /** The account or organisation the tailnet belongs to. */
  tailnet: string | null;
  self: { name: string; dnsName: string; addresses: string[] } | null;
  /** Use the subnets other devices share. */
  acceptRoutes: boolean;
  /** Offer this server as an exit node. */
  advertiseExitNode: boolean;
  /** Subnets of this server's network shared with the tailnet. */
  advertisedRoutes: string[];
  /** Other devices may open a shell on this server through Tailscale SSH. */
  ssh: boolean;
  /** Nothing in the tailnet may connect to this server. */
  shieldsUp: boolean;
  /** Tailscale's own warnings. */
  health: string[];
  peers: TailscalePeer[];
}
