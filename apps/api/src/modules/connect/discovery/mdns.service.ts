// Author: RAUSHAN KUMAR CHAUDHARY
import { createSocket, type Socket } from 'node:dgram';
import { hostname, networkInterfaces } from 'node:os';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { CONNECT_PROTOCOL_VERSION } from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { APP_VERSION } from '../../../core/app-version.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';
import { shortFingerprint } from '../shared/connect-crypto.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { isProtocolCompatible } from '../shared/connect-mapper.js';
import {
  decodeMdnsPacket,
  decodeSrvRdata,
  decodeTxtRdata,
  DNS_CLASS_CACHE_FLUSH,
  DNS_CLASS_IN,
  DNS_SD_ENUM_TYPE,
  DNS_TYPE,
  encodeDnsName,
  encodeIpv4Rdata,
  encodeMdnsQuery,
  encodeMdnsResponse,
  encodeSrvRdata,
  encodeTxtRdata,
  MDNS_SERVICE_TYPE,
  type DnsRecord,
} from './mdns-packet.js';

const MDNS_ADDR_V4 = '224.0.0.251';
const MDNS_PORT = 5353;

export interface RawDiscoveredPeer {
  installationId: string;
  displayName: string;
  hostname: string;
  addresses: string[];
  port: number;
  tls: boolean;
  appVersion: string;
  protocolVersion: string;
  compatible: boolean;
  shortFingerprint: string;
  discoveredAt: string;
}

/**
 * Lightweight RFC 6762/6763 mDNS + DNS-SD service for `_servix._tcp.local.`.
 * Responds quietly when queried (if discovery is enabled) and performs bounded on-demand scans.
 */
@Injectable()
export class MdnsDiscoveryService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ServixConnectMdns');
  private responderSocket: Socket | null = null;
  private scanning = false;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly identityService: ConnectIdentityService,
    private readonly panelAddress: PanelAddress,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    void this.syncResponder();
  }

  onModuleDestroy() {
    this.stopResponder();
  }

  async syncResponder(): Promise<void> {
    if (this.env.NODE_ENV === 'test') return;
    const identity = await this.identityService.getHostIdentity().catch(() => null);
    if (!identity || !identity.discoveryEnabled) {
      this.stopResponder();
      return;
    }
    if (!this.responderSocket) {
      this.startResponder();
    }
  }

  private startResponder() {
    try {
      const sock = createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('error', (err) => {
        this.log.debug(`mDNS responder unavailable: ${err.message}`);
        this.stopResponder();
      });
      sock.on('message', (msg, rinfo) => {
        void this.handleIncomingQuery(sock, msg, rinfo.address, rinfo.port);
      });
      sock.bind(MDNS_PORT, () => {
        try {
          sock.setMulticastTTL(255);
          sock.setMulticastLoopback(true);
          for (const ip of this.localIpv4Addresses()) {
            try {
              sock.addMembership(MDNS_ADDR_V4, ip);
            } catch {
              /* ignore per-interface join errors */
            }
          }
          try {
            sock.addMembership(MDNS_ADDR_V4);
          } catch {
            /* already joined */
          }
        } catch (err) {
          this.log.debug(`mDNS multicast setup skipped: ${String(err)}`);
        }
      });
      this.responderSocket = sock;
    } catch (err) {
      this.log.debug(`Could not bind mDNS responder: ${String(err)}`);
    }
  }

  private stopResponder() {
    if (this.responderSocket) {
      try {
        this.responderSocket.close();
      } catch {
        /* ignore */
      }
      this.responderSocket = null;
    }
  }

  private localIpv4Addresses(): string[] {
    const ips: string[] = [];
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (!a.internal && a.family === 'IPv4') ips.push(a.address);
      }
    }
    return [...new Set(ips)];
  }

  private async buildAdvertisementPacket(): Promise<Buffer | null> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity || !identity.discoveryEnabled) return null;

    const port = this.identityService.panelPort();
    const isTls = this.panelAddress.url().startsWith('https://');
    const hostLabel = (hostname() || 'servix').replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 48) || 'servix';
    const targetHost = `${hostLabel}.local.`;
    const safeName = identity.displayName.replace(/[^\w .-]/g, '').trim().slice(0, 40) || 'Servix';
    const instanceName = `${safeName}-${identity.installationId.slice(0, 8)}.${MDNS_SERVICE_TYPE}`;

    const answers: DnsRecord[] = [
      {
        name: MDNS_SERVICE_TYPE,
        type: DNS_TYPE.PTR,
        rclass: DNS_CLASS_IN,
        ttl: 120,
        rdata: encodeDnsName(instanceName),
      },
    ];

    const additionals: DnsRecord[] = [
      {
        name: instanceName,
        type: DNS_TYPE.SRV,
        rclass: DNS_CLASS_CACHE_FLUSH,
        ttl: 120,
        rdata: encodeSrvRdata(0, 0, port, targetHost),
      },
      {
        name: instanceName,
        type: DNS_TYPE.TXT,
        rclass: DNS_CLASS_CACHE_FLUSH,
        ttl: 120,
        rdata: encodeTxtRdata({
          id: identity.installationId,
          name: identity.displayName.slice(0, 48),
          ver: APP_VERSION,
          proto: CONNECT_PROTOCOL_VERSION,
          fp: shortFingerprint(identity.fingerprint),
          port: String(port),
          tls: isTls ? '1' : '0',
        }),
      },
    ];

    for (const ip of this.localIpv4Addresses()) {
      const rdata = encodeIpv4Rdata(ip);
      if (rdata) {
        additionals.push({
          name: targetHost,
          type: DNS_TYPE.A,
          rclass: DNS_CLASS_CACHE_FLUSH,
          ttl: 120,
          rdata,
        });
      }
    }

    return encodeMdnsResponse(answers, additionals);
  }

  private async handleIncomingQuery(sock: Socket, msg: Buffer, remoteAddress: string, remotePort: number): Promise<void> {
    const packet = decodeMdnsPacket(msg);
    if (!packet || packet.isResponse) return;
    const interested = packet.questions.some(
      (q) =>
        q.name.toLowerCase() === MDNS_SERVICE_TYPE ||
        q.name.toLowerCase() === DNS_SD_ENUM_TYPE ||
        q.name.toLowerCase().endsWith(`.${MDNS_SERVICE_TYPE}`),
    );
    if (!interested) return;

    const response = await this.buildAdvertisementPacket().catch(() => null);
    if (!response) return;
    // Answer via multicast (or unicast to non-5353 ephemeral scanner port)
    const destAddr = remotePort === MDNS_PORT ? MDNS_ADDR_V4 : remoteAddress;
    const destPort = remotePort === MDNS_PORT ? MDNS_PORT : remotePort;
    sock.send(response, destPort, destAddr, () => undefined);
  }

  /** Performs a bounded, on-demand mDNS browse for `_servix._tcp.local.` across local interfaces. */
  async discover(localInstallationId: string, timeoutMs = 2_400): Promise<{ servers: RawDiscoveredPeer[]; warning?: string }> {
    if (this.scanning) {
      return { servers: [], warning: 'A local network discovery scan is already in progress.' };
    }
    this.scanning = true;
    const byId = new Map<string, RawDiscoveredPeer>();
    let warning: string | undefined;

    try {
      const sock = createSocket({ type: 'udp4', reuseAddr: true });
      await new Promise<void>((resolve) => {
        let closed = false;
        const finish = () => {
          if (closed) return;
          closed = true;
          clearTimeout(doneTimer);
          clearInterval(burstTimer);
          try {
            sock.close();
          } catch {
            /* ignore */
          }
          resolve();
        };

        const doneTimer = setTimeout(finish, timeoutMs);
        let burstTimer: NodeJS.Timeout;

        sock.on('error', (err) => {
          warning = `Local multicast discovery unavailable (${err.message}). Use Add Server to connect manually.`;
          finish();
        });

        sock.on('message', (msg, rinfo) => {
          const parsed = decodeMdnsPacket(msg);
          if (!parsed || !parsed.isResponse) return;

          const srvByInstance = new Map<string, { port: number; target: string }>();
          const txtByInstance = new Map<string, Record<string, string>>();
          const ipsByHost = new Map<string, string[]>();

          for (const rec of parsed.records) {
            const lname = rec.name.toLowerCase();
            if (rec.type === DNS_TYPE.SRV) {
              const srv = decodeSrvRdata(msg, rec.packetOffset, rec.rdata.length);
              if (srv) srvByInstance.set(lname, srv);
            } else if (rec.type === DNS_TYPE.TXT) {
              txtByInstance.set(lname, decodeTxtRdata(rec.rdata));
            } else if (rec.type === DNS_TYPE.A && rec.rdata.length === 4) {
              const ip = `${rec.rdata[0]}.${rec.rdata[1]}.${rec.rdata[2]}.${rec.rdata[3]}`;
              const list = ipsByHost.get(lname) ?? [];
              if (!list.includes(ip)) list.push(ip);
              ipsByHost.set(lname, list);
            }
          }

          for (const [instance, txt] of txtByInstance) {
            if (!instance.endsWith(`.${MDNS_SERVICE_TYPE}`)) continue;
            const id = txt.id?.trim();
            if (!id || id === localInstallationId) continue;

            const srv = srvByInstance.get(instance);
            const targetHost = srv?.target.toLowerCase();
            const hostIps = targetHost ? ipsByHost.get(targetHost) ?? [] : [];
            const allIps = [...new Set([...hostIps, rinfo.address].filter((ip) => ip && !ip.startsWith('127.')))];
            const port = srv?.port || Number(txt.port) || 3210;
            const tls = txt.tls === '1';
            const proto = txt.proto || '1.0';
            const cleanHost = (srv?.target ?? '').replace(/\.local\.?$/i, '').replace(/\.$/, '') || rinfo.address;

            const existing = byId.get(id);
            const mergedAddresses = existing ? [...new Set([...existing.addresses, ...allIps])] : allIps;
            byId.set(id, {
              installationId: id,
              displayName: txt.name || cleanHost,
              hostname: cleanHost,
              addresses: mergedAddresses,
              port,
              tls,
              appVersion: txt.ver || 'unknown',
              protocolVersion: proto,
              compatible: isProtocolCompatible(proto),
              shortFingerprint: txt.fp || '',
              discoveredAt: new Date().toISOString(),
            });
          }
        });

        sock.bind(0, () => {
          try {
            sock.setMulticastTTL(255);
          } catch {
            /* ignore */
          }
          const query = encodeMdnsQuery([{ name: MDNS_SERVICE_TYPE, type: DNS_TYPE.PTR }]);
          const sendBurst = () => {
            for (const ip of this.localIpv4Addresses()) {
              try {
                sock.setMulticastInterface(ip);
                sock.send(query, MDNS_PORT, MDNS_ADDR_V4, () => undefined);
              } catch {
                /* ignore interface send errors */
              }
            }
            try {
              sock.send(query, MDNS_PORT, MDNS_ADDR_V4, () => undefined);
            } catch {
              /* ignore */
            }
          };
          sendBurst();
          let sent = 1;
          burstTimer = setInterval(() => {
            if (sent >= 3) {
              clearInterval(burstTimer);
              return;
            }
            sent++;
            sendBurst();
          }, 650);
        });
      });
    } finally {
      this.scanning = false;
    }

    return { servers: [...byId.values()], ...(warning ? { warning } : {}) };
  }
}
