// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { HostTask, NfsExportsOverview } from '@servix/types';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { HostActions } from '../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../core/host-agent/host-agent.client.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';

const path = z.string().trim().min(2).max(400).regex(/^\/(mnt|srv|home|media|data|opt|storage|tank|pool)(\/[A-Za-z0-9._@+ -]+)*\/?$/, 'Share a folder under /mnt, /srv, /home, /media, /data or /opt').meta({ example: '/mnt/user/media' });
const client = z.object({ host: z.string().trim().regex(/^(\*|[A-Za-z0-9*?_.:-]{1,253}(\/\d{1,3})?)$/, 'An address, a network like 192.168.1.0/24, a name, or * for everyone').meta({ example: '192.168.1.0/24' }), readOnly: z.boolean().default(false) });
const saveSchema = z.object({ path, clients: z.array(client).min(1, 'Say who may mount the folder').max(50), squash: z.enum(['root', 'all', 'none']).default('root'), create: z.boolean().optional() });
const pathSchema = z.object({ path });
const serverSchema = z.object({ on: z.boolean() });

/**
 * This server's own folders shared over NFS (Storage › NFS shares). Reads:
 * server:read. Sharing a folder hands its files to other machines: step-up.
 */
@ApiTags('Storage')
@Controller('server/storage/nfs-exports')
export class ServerNfsExportsController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'List NFS exports and the NFS server state' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<NfsExportsOverview>('/v1/storage/nfs-exports', 60_000);
  }

  @ApiOperation({ summary: 'Install the NFS server' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('storage.nfs-export.install', 'nfs-server', 'Started installing the NFS server', '/v1/storage/nfs-exports/install', {}, 60_000);
  }

  @ApiOperation({ summary: 'Save an NFS export' })
  @Post('save')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  save(@Body(zod(saveSchema)) body: z.infer<typeof saveSchema>) {
    return this.host.run<{ ok: true }>('storage.nfs-export.save', body.path, `Shared ${body.path} over NFS with ${body.clients.map((c) => `${c.host} (${c.readOnly ? 'read-only' : 'read and write'})`).join(', ')}`, '/v1/storage/nfs-exports/save', body, 120_000);
  }

  @ApiOperation({ summary: 'Remove an NFS export' })
  @Post('remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  remove(@Body(zod(pathSchema)) body: z.infer<typeof pathSchema>) {
    return this.host.run<{ ok: true }>('storage.nfs-export.remove', body.path, `Stopped sharing ${body.path} over NFS`, '/v1/storage/nfs-exports/remove', body, 120_000);
  }

  @ApiOperation({ summary: 'Start, stop or restart the NFS server' })
  @Post('server')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  server(@Body(zod(serverSchema)) body: z.infer<typeof serverSchema>) {
    return this.host.run<{ ok: true }>('storage.nfs-export.server', 'nfs-server', `${body.on ? 'Started' : 'Stopped'} the NFS server`, '/v1/storage/nfs-exports/server', body, 120_000);
  }
}
