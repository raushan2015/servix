// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { addGroupSchema, addRouteSchema, addVlanSchema, deleteRouteSchema, dnsSettingsSchema, ifName, interfaceConfigSchema, interfaceNameSchema, linkStateSchema, netChangeIdSchema, netDiagSchema } from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { AddGroupCommand } from './commands/add-group.command.js';
import { AddRouteCommand } from './commands/add-route.command.js';
import { AddVlanCommand } from './commands/add-vlan.command.js';
import { ConfirmNetworkChangeCommand } from './commands/confirm-network-change.command.js';
import { DeleteRouteCommand } from './commands/delete-route.command.js';
import { RemoveInterfaceCommand } from './commands/remove-interface.command.js';
import { RestartInterfaceCommand } from './commands/restart-interface.command.js';
import { RevertNetworkChangeCommand } from './commands/revert-network-change.command.js';
import { RunNetworkDiagnosticCommand } from './commands/run-network-diagnostic.command.js';
import { SetDnsCommand } from './commands/set-dns.command.js';
import { SetInterfaceConfigCommand } from './commands/set-interface-config.command.js';
import { SetLinkStateCommand } from './commands/set-link-state.command.js';
import { InterfaceConfigQuery } from './queries/interface-config.query.js';
import { InterfaceTrafficQuery } from './queries/interface-traffic.query.js';
import { NetworkOverviewQuery } from './queries/network-overview.query.js';
import { NetworkReportQuery } from './queries/network-report.query.js';

const nameQuery = z.object({ name: ifName });

/**
 * My Server › Settings › Network. Reads: server:read. Changes: server:manage;
 * anything that can cut the server off (addresses, links, routes, DNS) also
 * needs step-up and is rolled back unless the page confirms it.
 */
@ApiTags('Server Settings › Network')
@Controller('server/network')
export class ServerNetworkController {
  constructor(
    private readonly overviewQ: NetworkOverviewQuery,
    private readonly trafficQ: InterfaceTrafficQuery,
    private readonly configQ: InterfaceConfigQuery,
    private readonly reportQ: NetworkReportQuery,
    private readonly configCmd: SetInterfaceConfigCommand,
    private readonly linkCmd: SetLinkStateCommand,
    private readonly restartCmd: RestartInterfaceCommand,
    private readonly vlanCmd: AddVlanCommand,
    private readonly groupCmd: AddGroupCommand,
    private readonly removeCmd: RemoveInterfaceCommand,
    private readonly addRouteCmd: AddRouteCommand,
    private readonly deleteRouteCmd: DeleteRouteCommand,
    private readonly dnsCmd: SetDnsCommand,
    private readonly confirmCmd: ConfirmNetworkChangeCommand,
    private readonly revertCmd: RevertNetworkChangeCommand,
    private readonly diagCmd: RunNetworkDiagnosticCommand,
  ) {}

  @ApiOperation({ summary: 'Get interfaces, routes, DNS and any change waiting to be confirmed' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.overviewQ.run();
  }

  @ApiOperation({ summary: 'Get an interface\'s traffic over the last hour' })
  @Get('traffic')
  @RequirePermission('server:read')
  traffic(@Query(zod(nameQuery)) q: z.infer<typeof nameQuery>) {
    return this.trafficQ.run(q.name);
  }

  @ApiOperation({ summary: 'Get an interface\'s saved IP settings' })
  @Get('config')
  @RequirePermission('server:read')
  config(@Query(zod(nameQuery)) q: z.infer<typeof nameQuery>) {
    return this.configQ.run(q.name);
  }

  @ApiOperation({ summary: 'Get a network report (plain text)' })
  @Get('report')
  @RequirePermission('server:read')
  report() {
    return this.reportQ.run();
  }

  @ApiOperation({ summary: 'Save an interface\'s IP settings (rolled back unless confirmed)' })
  @Post('config')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setConfig(@Body(zod(interfaceConfigSchema)) body: z.infer<typeof interfaceConfigSchema>) {
    return this.configCmd.execute(body);
  }

  @ApiOperation({ summary: 'Enable or disable an interface' })
  @Post('link')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  link(@Body(zod(linkStateSchema)) body: z.infer<typeof linkStateSchema>) {
    return this.linkCmd.execute(body);
  }

  @ApiOperation({ summary: 'Restart an interface' })
  @Post('restart')
  @HttpCode(200)
  @RequirePermission('server:manage')
  restart(@Body(zod(interfaceNameSchema)) body: z.infer<typeof interfaceNameSchema>) {
    return this.restartCmd.execute(body);
  }

  @ApiOperation({ summary: 'Add a VLAN (rolled back unless confirmed)' })
  @Post('vlan')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  vlan(@Body(zod(addVlanSchema)) body: z.infer<typeof addVlanSchema>) {
    return this.vlanCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a bridge or bond (rolled back unless confirmed)' })
  @Post('group')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  group(@Body(zod(addGroupSchema)) body: z.infer<typeof addGroupSchema>) {
    return this.groupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a VLAN, bridge or bond (rolled back unless confirmed)' })
  @Post('remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(interfaceNameSchema)) body: z.infer<typeof interfaceNameSchema>) {
    return this.removeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Add a route (rolled back unless confirmed)' })
  @Post('route')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addRoute(@Body(zod(addRouteSchema)) body: z.infer<typeof addRouteSchema>) {
    return this.addRouteCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a route (rolled back unless confirmed)' })
  @Post('route/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteRoute(@Body(zod(deleteRouteSchema)) body: z.infer<typeof deleteRouteSchema>) {
    return this.deleteRouteCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the system DNS settings' })
  @Post('dns')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  dns(@Body(zod(dnsSettingsSchema)) body: z.infer<typeof dnsSettingsSchema>) {
    return this.dnsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Confirm a network change' })
  @Post('confirm')
  @HttpCode(200)
  @RequirePermission('server:manage')
  confirm(@Body(zod(netChangeIdSchema)) body: z.infer<typeof netChangeIdSchema>) {
    return this.confirmCmd.execute(body);
  }

  @ApiOperation({ summary: 'Undo a network change now' })
  @Post('revert')
  @HttpCode(200)
  @RequirePermission('server:manage')
  revert(@Body(zod(netChangeIdSchema)) body: z.infer<typeof netChangeIdSchema>) {
    return this.revertCmd.execute(body);
  }

  @ApiOperation({ summary: 'Run a network test: ping, traceroute, DNS, port, speed' })
  @Post('diagnose')
  @HttpCode(200)
  @RequirePermission('server:manage')
  diagnose(@Body(zod(netDiagSchema)) body: z.infer<typeof netDiagSchema>) {
    return this.diagCmd.execute(body);
  }
}
