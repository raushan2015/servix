// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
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
import { ServerBluetoothController } from './server-bluetooth.controller.js';
import { ServerNetworkController } from './server-network.controller.js';
import { ServerTailscaleController } from './server-tailscale.controller.js';
import { ServerWifiController } from './server-wifi.controller.js';
import { ServerWireguardController } from './server-wireguard.controller.js';

@Module({ controllers: [ServerNetworkController, ServerWifiController, ServerBluetoothController, ServerWireguardController, ServerTailscaleController], providers: [AddGroupCommand, AddRouteCommand, AddVlanCommand, ConfirmNetworkChangeCommand, DeleteRouteCommand, RemoveInterfaceCommand, RestartInterfaceCommand, RevertNetworkChangeCommand, RunNetworkDiagnosticCommand, SetDnsCommand, SetInterfaceConfigCommand, SetLinkStateCommand, InterfaceConfigQuery, InterfaceTrafficQuery, NetworkOverviewQuery, NetworkReportQuery] })
export class ServerNetworkModule {}
