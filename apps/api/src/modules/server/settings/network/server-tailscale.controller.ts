// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { HostTask, TailscaleOverview } from '@servix/types';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

const connectSchema = z.object({ authKey: z.string().trim().regex(/^tskey-[A-Za-z0-9_-]{10,200}$/, 'An auth key starts with "tskey-"').meta({ example: 'tskey-auth-k7Lq2NCNTRL-5aD9vW3xYz8bQ' }).optional() });
const settingsSchema = z
  .object({
    acceptRoutes: z.boolean().optional(),
    advertiseExitNode: z.boolean().optional(),
    advertisedRoutes: z.array(z.string().trim().regex(/^[0-9A-Fa-f.:]+\/\d{1,3}$/, 'A network like 192.168.1.0/24').meta({ example: '192.168.1.0/24' })).max(50).optional(),
    ssh: z.boolean().optional(),
    shieldsUp: z.boolean().optional(),
    /** A device's id, or null to stop using an exit node. */
    exitNode: z.string().max(80).nullable().optional(),
    /** Only what the activity log says. */
    summary: z.string().max(200).optional(),
  })
  .refine((b) => Object.keys(b).some((k) => k !== 'summary'), { message: 'Nothing to change' });

/**
 * Tailscale in the VPN window of the Network page. Reads: server:read. Every
 * change decides who reaches the server and where its traffic goes — the
 * owner may well be reaching this page through it: server:manage + step-up.
 */
@ApiTags('Server Settings › Network')
@Controller('server/network/tailscale')
export class ServerTailscaleController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get Tailscale state' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<TailscaleOverview>('/v1/network/tailscale', 40_000);
  }

  @ApiOperation({ summary: 'Install Tailscale' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('network.tailscale.install', 'tailscale', 'Started installing Tailscale', '/v1/network/tailscale/install', {}, 60_000);
  }

  @ApiOperation({ summary: 'Connect to Tailscale' })
  @Post('connect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  connect(@Body(zod(connectSchema)) body: z.infer<typeof connectSchema>) {
    // The auth key never reaches the activity log.
    return this.host.run<{ authUrl: string | null }>('network.tailscale.connect', 'tailscale', body.authKey ? 'Connected Tailscale with an auth key' : 'Connected Tailscale', '/v1/network/tailscale/connect', body, 90_000);
  }

  @ApiOperation({ summary: 'Disconnect from Tailscale' })
  @Post('disconnect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  disconnect() {
    return this.host.run<{ ok: true }>('network.tailscale.disconnect', 'tailscale', 'Disconnected Tailscale', '/v1/network/tailscale/disconnect', {}, 60_000);
  }

  @ApiOperation({ summary: 'Save the Tailscale settings' })
  @Post('settings')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  settings(@Body(zod(settingsSchema)) { summary, ...body }: z.infer<typeof settingsSchema>) {
    return this.host.run<{ ok: true }>('network.tailscale.settings', 'tailscale', summary ?? 'Changed Tailscale settings', '/v1/network/tailscale/settings', body, 60_000);
  }
}
