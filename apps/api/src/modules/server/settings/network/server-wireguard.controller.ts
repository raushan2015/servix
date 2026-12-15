// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { HostTask, WireguardOverview } from '@servix/types';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

const name = z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_-]{0,14}$/, 'A letter, then letters, digits, - or _ (at most 15)').meta({ example: 'wg0' });
const key = z.string().regex(/^[A-Za-z0-9+/]{43}=$/, 'A WireGuard public key').meta({ example: 'xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=' });
const tunnel = z.object({ name });
const createSchema = z.object({ name, address: z.string().trim().regex(/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/, 'An address with its network size, like 10.8.0.1/24').meta({ example: '10.8.0.1/24' }), listenPort: z.number().int().min(1).max(65535), nat: z.boolean().default(true) });
const importSchema = z.object({ name, config: z.string().min(20).max(32_000) });
const stateSchema = tunnel.extend({ up: z.boolean() });
const enabledSchema = tunnel.extend({ enabled: z.boolean() });
const peer = z.object({ tunnel: name, publicKey: key });
const addPeerSchema = z.object({
  tunnel: name,
  name: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/, 'Letters, digits, spaces or . _ - (at most 40)').meta({ example: 'laptop' }),
  endpoint: z.string().trim().min(1).max(270),
  allowed: z.enum(['all', 'tunnel']).default('all'),
  dns: z.string().trim().max(200).optional(),
});

/**
 * WireGuard tunnels on the Network page. Reads: server:read (keys are never
 * part of them). A tunnel opens the server to other devices or sends its
 * traffic elsewhere, and a device's configuration holds its private key:
 * server:manage + step-up.
 */
@ApiTags('Server Settings › Network')
@Controller('server/network/wireguard')
export class ServerWireguardController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'List WireGuard tunnels and peers' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<WireguardOverview>('/v1/network/wireguard', 60_000);
  }

  @ApiOperation({ summary: 'Install WireGuard' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('network.wireguard.install', 'wireguard', 'Started installing WireGuard', '/v1/network/wireguard/install', {}, 60_000);
  }

  @ApiOperation({ summary: 'Create a WireGuard tunnel' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createSchema)) body: z.infer<typeof createSchema>) {
    return this.host.run<{ name: string }>('network.wireguard.create', body.name, `Created the WireGuard tunnel ${body.name} (${body.address}, port ${body.listenPort})`, '/v1/network/wireguard/create', body, 120_000);
  }

  @ApiOperation({ summary: 'Import a WireGuard tunnel' })
  @Post('import')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  import(@Body(zod(importSchema)) body: z.infer<typeof importSchema>) {
    // The file holds a private key: only the tunnel's name is logged.
    return this.host.run<{ name: string }>('network.wireguard.import', body.name, `Imported the WireGuard tunnel ${body.name}`, '/v1/network/wireguard/import', body, 60_000);
  }

  @ApiOperation({ summary: 'Bring a WireGuard tunnel up or down' })
  @Post('state')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  state(@Body(zod(stateSchema)) body: z.infer<typeof stateSchema>) {
    return this.host.run<{ ok: true }>('network.wireguard.state', body.name, `${body.up ? 'Started' : 'Stopped'} the WireGuard tunnel ${body.name}`, '/v1/network/wireguard/state', body, 120_000);
  }

  @ApiOperation({ summary: 'Start a WireGuard tunnel at boot or not' })
  @Post('enabled')
  @HttpCode(200)
  @RequirePermission('server:manage')
  enabled(@Body(zod(enabledSchema)) body: z.infer<typeof enabledSchema>) {
    return this.host.run<{ ok: true }>('network.wireguard.enabled', body.name, `${body.enabled ? 'Turned on' : 'Turned off'} starting ${body.name} with the server`, '/v1/network/wireguard/enabled', body, 60_000);
  }

  @ApiOperation({ summary: 'Delete a WireGuard tunnel' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  delete(@Body(zod(tunnel)) body: z.infer<typeof tunnel>) {
    return this.host.run<{ ok: true }>('network.wireguard.delete', body.name, `Deleted the WireGuard tunnel ${body.name}`, '/v1/network/wireguard/delete', body, 120_000);
  }

  @ApiOperation({ summary: 'Add a WireGuard peer' })
  @Post('peer/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addPeer(@Body(zod(addPeerSchema)) body: z.infer<typeof addPeerSchema>) {
    return this.host.run<{ publicKey: string; name: string; config: string }>('network.wireguard.peer.add', body.tunnel, `Added the device ${body.name} to the WireGuard tunnel ${body.tunnel}`, '/v1/network/wireguard/peer/add', body, 60_000);
  }

  // Shows the device's private key again: step-up, and it is logged.
  @ApiOperation({ summary: 'Get a WireGuard peer\'s configuration' })
  @Post('peer/config')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  peerConfig(@Body(zod(peer)) body: z.infer<typeof peer>) {
    return this.host.run<{ name: string; config: string }>('network.wireguard.peer.config', body.tunnel, `Viewed the configuration of a device of the WireGuard tunnel ${body.tunnel}`, '/v1/network/wireguard/peer/config', body, 30_000);
  }

  @ApiOperation({ summary: 'Remove a WireGuard peer' })
  @Post('peer/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  removePeer(@Body(zod(peer.extend({ name: z.string().max(40).optional() }))) body: { tunnel: string; publicKey: string; name?: string }) {
    return this.host.run<{ ok: true }>('network.wireguard.peer.remove', body.tunnel, `Removed the device ${body.name ?? body.publicKey.slice(0, 8)} from the WireGuard tunnel ${body.tunnel}`, '/v1/network/wireguard/peer/remove', body, 60_000);
  }
}
