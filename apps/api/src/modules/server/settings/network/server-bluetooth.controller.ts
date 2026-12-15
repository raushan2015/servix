// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { BluetoothOverview, HostTask } from '@servix/types';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';

const onSchema = z.object({ on: z.boolean() });
const renameSchema = z.object({ name: z.string().trim().min(1).max(60) });
const searchSchema = z.object({ seconds: z.number().int().min(5).max(60).optional() });
/** `label` is only what the activity log calls the device. */
const deviceSchema = z.object({ address: z.string().regex(/^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/).meta({ example: 'A4:C1:38:12:34:56' }), label: z.string().max(80).optional() });
const trustSchema = deviceSchema.extend({ on: z.boolean() });

const called = (b: { address: string; label?: string }) => b.label || b.address;

/**
 * Bluetooth on the Network page (BlueZ). Reads: server:read. Changes:
 * server:manage; pairing lets another device talk to the server, and
 * installing changes its software: those also need step-up.
 */
@ApiTags('Server Settings › Network')
@Controller('server/network/bluetooth')
export class ServerBluetoothController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get Bluetooth adapters and devices' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<BluetoothOverview>('/v1/network/bluetooth', 60_000);
  }

  @ApiOperation({ summary: 'Install Bluetooth' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('network.bluetooth.install', 'bluez', 'Started installing Bluetooth', '/v1/network/bluetooth/install', {});
  }

  @ApiOperation({ summary: 'Turn Bluetooth on or off' })
  @Post('power')
  @HttpCode(200)
  @RequirePermission('server:manage')
  power(@Body(zod(onSchema)) body: z.infer<typeof onSchema>) {
    return this.host.run('network.bluetooth.power', 'bluetooth', `Switched Bluetooth ${body.on ? 'on' : 'off'}`, '/v1/network/bluetooth/power', body, 30_000);
  }

  @ApiOperation({ summary: 'Make the server discoverable or not' })
  @Post('discoverable')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  discoverable(@Body(zod(onSchema)) body: z.infer<typeof onSchema>) {
    return this.host.run('network.bluetooth.discoverable', 'bluetooth', body.on ? 'Made the server visible to Bluetooth devices' : 'Hid the server from Bluetooth devices', '/v1/network/bluetooth/discoverable', body, 30_000);
  }

  @ApiOperation({ summary: 'Rename the Bluetooth adapter' })
  @Post('rename')
  @HttpCode(200)
  @RequirePermission('server:manage')
  rename(@Body(zod(renameSchema)) body: z.infer<typeof renameSchema>) {
    return this.host.run('network.bluetooth.rename', 'bluetooth', `Renamed the Bluetooth adapter to ${body.name}`, '/v1/network/bluetooth/rename', body, 30_000);
  }

  // Looking around changes nothing: no activity record.
  @ApiOperation({ summary: 'Search for Bluetooth devices' })
  @Post('search')
  @HttpCode(200)
  @RequirePermission('server:manage')
  search(@Body(zod(searchSchema)) body: z.infer<typeof searchSchema>) {
    return this.agent.post<{ seconds: number }>('/v1/network/bluetooth/search', body, 30_000);
  }

  @ApiOperation({ summary: 'Pair a Bluetooth device' })
  @Post('pair')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  pair(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run('network.bluetooth.pair', body.address, `Paired the Bluetooth device ${called(body)}`, '/v1/network/bluetooth/pair', body, 120_000);
  }

  @ApiOperation({ summary: 'Connect a Bluetooth device' })
  @Post('connect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  connect(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run('network.bluetooth.connect', body.address, `Connected the Bluetooth device ${called(body)}`, '/v1/network/bluetooth/connect', body, 60_000);
  }

  @ApiOperation({ summary: 'Disconnect a Bluetooth device' })
  @Post('disconnect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  disconnect(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run('network.bluetooth.disconnect', body.address, `Disconnected the Bluetooth device ${called(body)}`, '/v1/network/bluetooth/disconnect', body, 60_000);
  }

  @ApiOperation({ summary: 'Trust a Bluetooth device or not' })
  @Post('trust')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  trust(@Body(zod(trustSchema)) body: z.infer<typeof trustSchema>) {
    return this.host.run('network.bluetooth.trust', body.address, `${body.on ? 'Trusted' : 'Stopped trusting'} the Bluetooth device ${called(body)}`, '/v1/network/bluetooth/trust', body, 30_000);
  }

  @ApiOperation({ summary: 'Remove a Bluetooth device' })
  @Post('remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run('network.bluetooth.remove', body.address, `Forgot the Bluetooth device ${called(body)}`, '/v1/network/bluetooth/remove', body, 30_000);
  }
}
