// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdvancedOverview } from '@servix/types';
import { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

type Json = Record<string, unknown>;

// The shape of each request; the host agent checks the names and values (unknown fields pass on to it).
const paramsSchema = z.looseObject({
  changes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).describe('Parameter → new value (up to 50)').meta({ example: { 'vm.swappiness': '10' } }),
});
const paramKeySchema = z.looseObject({ key: z.string().meta({ example: 'vm.swappiness' }) });
const thpSchema = z.looseObject({ mode: z.string().describe('One of the modes this kernel offers (always, madvise, never)').meta({ example: 'madvise' }) });

/**
 * My Server › Settings › Advanced: the host's kernel parameters (sysctl).
 * Reads: server:read. Changes: server:manage + step-up, recorded in the audit
 * log. The host agent validates every name and value, applies it to the
 * running kernel first and only then persists it.
 */
@ApiTags('Server Settings › Advanced')
@Controller('server/settings/advanced')
export class ServerAdvancedController {
  constructor(private readonly host: HostActions) {}

  @ApiOperation({ summary: 'Get kernel parameters and memory settings' })
  @Get()
  @RequirePermission('server:read')
  overview(): Promise<AdvancedOverview> {
    return this.host.agent.get<AdvancedOverview>('/v1/advanced', 30_000);
  }

  @ApiOperation({ summary: 'Set kernel parameters' })
  @Post('params')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setParams(@Body(zod(paramsSchema)) body: Json) {
    const keys = body.changes && typeof body.changes === 'object' ? Object.keys(body.changes).join(', ').slice(0, 200) : '';
    return this.host.run('kernel.params', 'sysctl', `Changed kernel parameters: ${keys}`, '/v1/advanced/params', body);
  }

  @ApiOperation({ summary: 'Stop keeping a kernel parameter after a restart' })
  @Post('params/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  forget(@Body(zod(paramKeySchema)) body: Json) {
    return this.host.run('kernel.params.remove', 'sysctl', `Stopped persisting kernel parameter ${typeof body.key === 'string' ? body.key.slice(0, 100) : ''}`, '/v1/advanced/params/remove', body);
  }

  @ApiOperation({ summary: 'Reset kernel parameters to the distribution defaults' })
  @Post('reset')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reset() {
    return this.host.run('kernel.params.reset', 'sysctl', 'Reset kernel parameters to the distribution defaults', '/v1/advanced/reset', {});
  }

  @ApiOperation({ summary: 'Set transparent huge pages' })
  @Post('thp')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  thp(@Body(zod(thpSchema)) body: Json) {
    return this.host.run('kernel.thp', 'thp', `Set transparent huge pages to ${typeof body.mode === 'string' ? body.mode.slice(0, 20) : ''}`, '/v1/advanced/thp', body);
  }

  @ApiOperation({ summary: 'Drop the kernel\'s page cache' })
  @Post('cache/clear')
  @HttpCode(200)
  @RequirePermission('server:manage')
  clearCache() {
    return this.host.run<{ ok: true; freedBytes: number }>('kernel.drop-caches', 'memory', 'Dropped the page cache', '/v1/advanced/cache/clear', {}, 150_000);
  }
}
