// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { dnsConfigSchema, dnsResolverSchema, dnsTestSchema, hostEntryKeySchema, hostEntrySchema, hostEntryUpdateSchema } from '@servix/validation';
import type { DnsOverview, DnsTestResult } from '@servix/types';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

type Body_ = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * My Server › Settings › DNS & Host Resolution. Reads: server:read. Changes:
 * server:manage, each recorded in the audit log. The host agent validates
 * every value before it touches /etc/hosts or the resolver's configuration.
 */
@ApiTags('Server Settings › DNS')
@Controller('server/dns')
export class ServerDnsController {
  constructor(private readonly host: HostActions) {}

  @ApiOperation({ summary: 'Get the DNS overview: resolver, servers and hosts file' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<DnsOverview> {
    return this.host.agent.get<DnsOverview>('/v1/dns', 30_000);
  }

  @ApiOperation({ summary: 'Save the DNS servers and search domains' })
  @Post('config')
  @HttpCode(200)
  @RequirePermission('server:manage')
  config(@Body(zod(dnsConfigSchema)) body: Body_) {
    return this.host.run('dns.servers', 'dns', 'Changed the DNS servers and search domains', '/v1/dns/config', body, 60_000);
  }

  @ApiOperation({ summary: 'Choose the DNS resolver' })
  @Post('resolver')
  @HttpCode(200)
  @RequirePermission('server:manage')
  resolver(@Body(zod(dnsResolverSchema)) body: Body_) {
    return this.host.run('dns.resolver', 'dns', 'Changed the DNS resolver options', '/v1/dns/resolver', body, 90_000);
  }

  @ApiOperation({ summary: 'Add a hosts file entry' })
  @Post('hosts/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  addHost(@Body(zod(hostEntrySchema)) body: Body_) {
    return this.host.run('dns.hosts.add', text(body.hostname), `Added host entry ${text(body.hostname)} → ${text(body.ip)}`, '/v1/dns/hosts/add', body);
  }

  @ApiOperation({ summary: 'Update a hosts file entry' })
  @Post('hosts/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  updateHost(@Body(zod(hostEntryUpdateSchema)) body: Body_) {
    return this.host.run('dns.hosts.update', text(body.hostname), `Changed host entry ${text(body.oldHostname)} to ${text(body.hostname)} → ${text(body.ip)}`, '/v1/dns/hosts/update', body);
  }

  @ApiOperation({ summary: 'Delete a hosts file entry' })
  @Post('hosts/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  deleteHost(@Body(zod(hostEntryKeySchema)) body: Body_) {
    return this.host.run('dns.hosts.delete', text(body.hostname), `Removed host entry ${text(body.hostname)} → ${text(body.ip)}`, '/v1/dns/hosts/delete', body);
  }

  @ApiOperation({ summary: 'Look up a name' })
  @Post('test')
  @HttpCode(200)
  @RequirePermission('server:read')
  test(@Body(zod(dnsTestSchema)) body: Body_) {
    return this.host.agent.post<DnsTestResult>('/v1/dns/test', body, 30_000);
  }

  @ApiOperation({ summary: 'Clear the DNS cache' })
  @Post('cache/clear')
  @HttpCode(200)
  @RequirePermission('server:manage')
  clearCache() {
    return this.host.run('dns.cache.clear', 'dns', 'Cleared the DNS cache', '/v1/dns/cache/clear', {});
  }
}
