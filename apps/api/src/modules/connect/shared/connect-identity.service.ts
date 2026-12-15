// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes, randomUUID } from 'node:crypto';
import { hostname, networkInterfaces } from 'node:os';
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectIdentity } from '@servix/database';
import {
  CONNECT_PROTOCOL_VERSION,
  CONNECT_SCOPES,
  CONNECT_SUPPORTED_PROTOCOL_VERSIONS,
  type ConnectIdentityView,
  type ConnectPairingCodeView,
  type ConnectPeerInfo,
  type ConnectRoleLabel,
  type SystemInfo,
} from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { APP_VERSION } from '../../../core/app-version.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';
import {
  generateEd25519Identity,
  generateX25519Keypair,
  sha256Hex,
} from './connect-crypto.js';

const CAPABILITIES = [...CONNECT_SCOPES];
const PAIRING_CODE_TTL_MS = 10 * 60_000;

@Injectable()
export class ConnectIdentityService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly panelAddress: PanelAddress,
    private readonly agent: HostAgentClient,
  ) {}

  async hostOwnerOrgId(): Promise<string | null> {
    const org = await this.prisma.organization.findFirst({
      where: { hostOwner: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return org?.id ?? null;
  }

  private async currentHostBindingHash(): Promise<string | null> {
    if (!this.agent.configured) return null;
    try {
      const info = await this.agent.get<SystemInfo>('/v1/system/info', 2_500);
      if (info?.machineId) return sha256Hex(`servix-host-binding:${info.machineId}`);
    } catch {
      /* agent unavailable */
    }
    return null;
  }

  private async defaultDisplayName(): Promise<string> {
    if (this.agent.configured) {
      try {
        const info = await this.agent.get<SystemInfo>('/v1/system/info', 2_500);
        if (info?.hostname) return info.hostname.slice(0, 80);
      } catch {
        /* fallback */
      }
    }
    return (hostname() || 'Servix Server').slice(0, 80);
  }

  async ensureIdentity(orgId: string): Promise<ConnectIdentity> {
    const existing = await this.prisma.connectIdentity.findUnique({ where: { organizationId: orgId } });
    if (existing) {
      const hostHash = await this.currentHostBindingHash();
      if (hostHash && existing.hostBindingHash && hostHash !== existing.hostBindingHash && !existing.cloneDetected) {
        return this.prisma.connectIdentity.update({
          where: { id: existing.id },
          data: { cloneDetected: true },
        });
      }
      if (hostHash && !existing.hostBindingHash) {
        return this.prisma.connectIdentity.update({
          where: { id: existing.id },
          data: { hostBindingHash: hostHash },
        });
      }
      return existing;
    }

    const ed = generateEd25519Identity();
    const kx = generateX25519Keypair();
    const [displayName, hostBindingHash] = await Promise.all([
      this.defaultDisplayName(),
      this.currentHostBindingHash(),
    ]);

    try {
      return await this.prisma.connectIdentity.create({
        data: {
          organizationId: orgId,
          installationId: randomUUID(),
          displayName,
          roleLabel: 'development',
          publicKey: ed.publicKeyB64,
          privateKeySealed: this.secrets.seal(ed.privateKeyPem),
          kxPublicKey: kx.kxPublicKeyB64,
          kxPrivateKeySealed: this.secrets.seal(kx.kxPrivateKeyPem),
          fingerprint: ed.fingerprint,
          hostBindingHash,
          cloneDetected: false,
          discoveryEnabled: this.env.NODE_ENV !== 'test',
          heartbeatIntervalSec: 30,
        },
      });
    } catch {
      // Handle concurrent first-create race safely.
      const raced = await this.prisma.connectIdentity.findUnique({ where: { organizationId: orgId } });
      if (raced) return raced;
      throw new Error('Failed to initialize Servix Connect identity');
    }
  }

  async getHostIdentity(): Promise<ConnectIdentity | null> {
    const orgId = await this.hostOwnerOrgId();
    if (!orgId) return null;
    return this.ensureIdentity(orgId);
  }

  unsealPrivateKey(identity: ConnectIdentity): string {
    return this.secrets.open(identity.privateKeySealed);
  }

  unsealKxPrivateKey(identity: ConnectIdentity): string {
    return this.secrets.open(identity.kxPrivateKeySealed);
  }

  panelPort(): number {
    if (this.env.WEB_PORT) return this.env.WEB_PORT;
    try {
      const parsed = new URL(this.panelAddress.url());
      if (parsed.port) return Number(parsed.port);
      return parsed.protocol === 'https:' ? 443 : 80;
    } catch {
      return 3210;
    }
  }

  advertisedAddresses(): string[] {
    const out = new Set<string>();
    const configuredUrl = this.panelAddress.url();
    try {
      const u = new URL(configuredUrl);
      if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1' && u.hostname !== '::1') {
        out.add(configuredUrl);
      }
    } catch {
      /* ignore */
    }
    const port = this.panelPort();
    const scheme = configuredUrl.startsWith('https://') ? 'https' : 'http';
    for (const list of Object.values(networkInterfaces())) {
      for (const addr of list ?? []) {
        if (addr.internal) continue;
        if (addr.family === 'IPv4') {
          out.add(`${scheme}://${addr.address}${port === 80 || port === 443 ? '' : `:${port}`}`);
        } else if (!addr.address.toLowerCase().startsWith('fe80')) {
          out.add(`${scheme}://[${addr.address}]${port === 80 || port === 443 ? '' : `:${port}`}`);
        }
      }
    }
    if (!out.size) out.add(configuredUrl);
    return [...out].slice(0, 12);
  }

  toView(identity: ConnectIdentity): ConnectIdentityView {
    return {
      installationId: identity.installationId,
      displayName: identity.displayName,
      roleLabel: (identity.roleLabel as ConnectRoleLabel | null) ?? null,
      customRoleLabel: identity.customRoleLabel,
      fingerprint: identity.fingerprint,
      publicKey: identity.publicKey,
      kxPublicKey: identity.kxPublicKey,
      appVersion: APP_VERSION,
      protocolVersion: CONNECT_PROTOCOL_VERSION,
      supportedProtocolVersions: [...CONNECT_SUPPORTED_PROTOCOL_VERSIONS],
      capabilities: CAPABILITIES,
      advertisedAddresses: this.advertisedAddresses(),
      cloneDetected: identity.cloneDetected,
      discoveryEnabled: identity.discoveryEnabled,
      heartbeatIntervalSec: identity.heartbeatIntervalSec,
      createdAt: identity.createdAt.toISOString(),
      rotatedAt: identity.rotatedAt ? identity.rotatedAt.toISOString() : null,
    };
  }

  toPeerInfo(identity: ConnectIdentity): ConnectPeerInfo {
    const primaryUrl = this.panelAddress.url();
    const isHttps = primaryUrl.startsWith('https://');
    return {
      product: 'servix',
      installationId: identity.installationId,
      displayName: identity.displayName,
      roleLabel: (identity.roleLabel as ConnectRoleLabel | null) ?? null,
      customRoleLabel: identity.customRoleLabel,
      appVersion: APP_VERSION,
      protocolVersion: CONNECT_PROTOCOL_VERSION,
      supportedProtocolVersions: [...CONNECT_SUPPORTED_PROTOCOL_VERSIONS],
      compatible: true,
      fingerprint: identity.fingerprint,
      publicKey: identity.publicKey,
      kxPublicKey: identity.kxPublicKey,
      capabilities: CAPABILITIES,
      transportSecurity: isHttps ? 'https' : 'http_e2ee',
      authMethods: {
        emailPassword: true,
        twoFactor: true,
        pairingCode: true,
      },
    };
  }

  async rotateKeys(orgId: string): Promise<ConnectIdentity> {
    const existing = await this.ensureIdentity(orgId);
    const ed = generateEd25519Identity();
    const kx = generateX25519Keypair();
    return this.prisma.connectIdentity.update({
      where: { id: existing.id },
      data: {
        publicKey: ed.publicKeyB64,
        privateKeySealed: this.secrets.seal(ed.privateKeyPem),
        kxPublicKey: kx.kxPublicKeyB64,
        kxPrivateKeySealed: this.secrets.seal(kx.kxPrivateKeyPem),
        fingerprint: ed.fingerprint,
        rotatedAt: new Date(),
      },
    });
  }

  async resetIdentity(orgId: string): Promise<{ oldInstallationId: string; identity: ConnectIdentity }> {
    const existing = await this.ensureIdentity(orgId);
    const oldInstallationId = existing.installationId;
    const ed = generateEd25519Identity();
    const kx = generateX25519Keypair();
    const hostBindingHash = await this.currentHostBindingHash();
    const now = new Date();

    const identity = await this.prisma.$transaction(async (tx) => {
      await tx.connectPeer.updateMany({
        where: { organizationId: orgId, trustStatus: 'trusted' },
        data: {
          trustStatus: 'revoked',
          availabilityStatus: 'offline',
          revokedAt: now,
          lastError: 'Local installation identity was reset',
        },
      });
      await tx.connectRequest.updateMany({
        where: { organizationId: orgId, status: { in: ['connecting', 'pending_approval'] } },
        data: { status: 'cancelled', respondedAt: now },
      });
      return tx.connectIdentity.update({
        where: { id: existing.id },
        data: {
          installationId: randomUUID(),
          publicKey: ed.publicKeyB64,
          privateKeySealed: this.secrets.seal(ed.privateKeyPem),
          kxPublicKey: kx.kxPublicKeyB64,
          kxPrivateKeySealed: this.secrets.seal(kx.kxPrivateKeyPem),
          fingerprint: ed.fingerprint,
          hostBindingHash,
          cloneDetected: false,
          rotatedAt: now,
        },
      });
    });

    return { oldInstallationId, identity };
  }

  async createPairingCode(orgId: string, userId: string | null): Promise<ConnectPairingCodeView> {
    const raw = randomBytes(6).toString('hex').toUpperCase();
    const code = `SVX-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
    const codeHash = sha256Hex(`servix-pairing:${code}`);
    const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
    await this.prisma.connectPairingCode.create({
      data: {
        organizationId: orgId,
        codeHash,
        hint: `SVX-••••-••••-${raw.slice(8, 12)}`,
        createdByUserId: userId,
        expiresAt,
      },
    });
    return { code, hint: `SVX-••••-••••-${raw.slice(8, 12)}`, expiresAt: expiresAt.toISOString() };
  }

  async consumePairingCode(orgId: string, rawCode: string): Promise<boolean> {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) return false;
    const codeHash = sha256Hex(`servix-pairing:${normalized}`);
    const now = new Date();
    const res = await this.prisma.connectPairingCode.updateMany({
      where: {
        organizationId: orgId,
        codeHash,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    return res.count === 1;
  }
}
