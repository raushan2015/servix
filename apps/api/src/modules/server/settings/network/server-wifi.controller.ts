// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ifName } from '@servix/validation';
import { z } from 'zod';
import type { WifiOverview } from '@servix/types';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

const overviewQuery = z.object({ name: ifName.optional(), rescan: z.enum(['0', '1']).optional() });
const adapter = z.object({ name: ifName });
const connectSchema = adapter.extend({
  ssid: z.string().min(1).max(32),
  password: z.string().min(8).max(64).optional(),
  hidden: z.boolean().optional(),
  wpa3: z.boolean().optional(),
});
/** `ssid` is only what the activity log calls the network. */
const savedSchema = z.object({ uuid: z.uuid(), ssid: z.string().max(32).optional() });
const autoconnectSchema = savedSchema.extend({ autoconnect: z.boolean() });
const radioSchema = z.object({ on: z.boolean() });

/**
 * Wi-Fi on the Network page. Reads: server:read. Joining and leaving networks
 * can cut the server off, and a join hands over a password: server:manage + step-up.
 */
@ApiTags('Server Settings › Network')
@Controller('server/network/wifi')
export class ServerWifiController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get Wi-Fi networks and state' })
  @Get()
  @RequirePermission('server:read')
  overview(@Query(zod(overviewQuery)) q: z.infer<typeof overviewQuery>) {
    const params = new URLSearchParams({ ...(q.name && { name: q.name }), ...(q.rescan === '1' && { rescan: '1' }) });
    return this.agent.get<WifiOverview>(`/v1/network/wifi?${params.toString()}`, 60_000);
  }

  @ApiOperation({ summary: 'Connect to a Wi-Fi network' })
  @Post('connect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  connect(@Body(zod(connectSchema)) body: z.infer<typeof connectSchema>) {
    // The password never reaches the activity log.
    return this.host.run<{ ok: true; ssid: string }>('network.wifi.connect', body.name, `Joined the Wi-Fi network ${body.ssid} on ${body.name}`, '/v1/network/wifi/connect', body, 90_000);
  }

  @ApiOperation({ summary: 'Disconnect from Wi-Fi' })
  @Post('disconnect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  disconnect(@Body(zod(adapter)) body: z.infer<typeof adapter>) {
    return this.host.run('network.wifi.disconnect', body.name, `Left the Wi-Fi network on ${body.name}`, '/v1/network/wifi/disconnect', body, 60_000);
  }

  @ApiOperation({ summary: 'Forget a Wi-Fi network' })
  @Post('forget')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  forget(@Body(zod(savedSchema)) body: z.infer<typeof savedSchema>) {
    return this.host.run('network.wifi.forget', body.ssid ?? body.uuid, `Forgot the Wi-Fi network ${body.ssid ?? body.uuid}`, '/v1/network/wifi/forget', body, 60_000);
  }

  @ApiOperation({ summary: 'Connect to a Wi-Fi network automatically or not' })
  @Post('autoconnect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  autoconnect(@Body(zod(autoconnectSchema)) body: z.infer<typeof autoconnectSchema>) {
    return this.host.run('network.wifi.autoconnect', body.ssid ?? body.uuid, `${body.autoconnect ? 'Turned on' : 'Turned off'} joining ${body.ssid ?? body.uuid} automatically`, '/v1/network/wifi/autoconnect', body, 60_000);
  }

  @ApiOperation({ summary: 'Turn Wi-Fi on or off' })
  @Post('radio')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  radio(@Body(zod(radioSchema)) body: z.infer<typeof radioSchema>) {
    return this.host.run('network.wifi.radio', 'wifi', `Switched Wi-Fi ${body.on ? 'on' : 'off'}`, '/v1/network/wifi/radio', body, 60_000);
  }
}
