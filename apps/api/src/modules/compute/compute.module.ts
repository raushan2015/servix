import { Module } from '@nestjs/common';
import { ConnectModule } from '../connect/connect.module.js';
import { GetComputeCapacityQuery } from './capacity/queries/get-capacity.query.js';
import { GetComputePoolQuery } from './capacity/queries/get-pool.query.js';
import { ComputePeerController } from './compute-peer.controller.js';
import { ComputeController } from './compute.controller.js';
import { CancelComputeDiagnosticCommand } from './diagnostics/commands/cancel-diagnostic.command.js';
import { RunComputeDiagnosticCommand } from './diagnostics/commands/run-diagnostic.command.js';
import { ListComputeDiagnosticsQuery } from './diagnostics/queries/list-diagnostics.query.js';
import { GetLocalInventoryQuery } from './inventory/queries/get-local-inventory.query.js';
import { HandlePeerComputeCapacityCommand } from './peer/commands/handle-peer-capacity.command.js';
import { SyncPeerComputeCapacityCommand } from './peer/commands/sync-peer-capacity.command.js';
import { UpdateComputePolicyCommand } from './policies/commands/update-policy.command.js';
import { UpsertComputePeerGrantCommand } from './policies/commands/upsert-peer-grant.command.js';
import { GetComputePolicyQuery } from './policies/queries/get-policy.query.js';
import { ListComputePeerGrantsQuery } from './policies/queries/list-peer-grants.query.js';
import { ActivateComputeEmergencyStopCommand } from './protection/commands/activate-emergency-stop.command.js';
import { ClearComputeEmergencyStopCommand } from './protection/commands/clear-emergency-stop.command.js';
import { GetComputeProtectionStatusQuery } from './protection/queries/get-protection-status.query.js';
import { ListComputeProtectionEventsQuery } from './protection/queries/list-protection-events.query.js';
import { CreateComputeReservationCommand } from './reservations/commands/create-reservation.command.js';
import { HandlePeerComputeReservationCommand } from './reservations/commands/handle-peer-reservation.command.js';
import { ReleaseComputeReservationCommand } from './reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from './reservations/commands/renew-reservation.command.js';
import { ListComputeReservationsQuery } from './reservations/queries/list-reservations.query.js';
import { ComputePolicyService } from './shared/compute-policy.service.js';

@Module({
  imports: [ConnectModule],
  controllers: [ComputeController, ComputePeerController],
  providers: [
    ComputePolicyService,
    GetLocalInventoryQuery,
    GetComputePolicyQuery,
    UpdateComputePolicyCommand,
    ListComputePeerGrantsQuery,
    UpsertComputePeerGrantCommand,
    GetComputeCapacityQuery,
    GetComputePoolQuery,
    SyncPeerComputeCapacityCommand,
    HandlePeerComputeCapacityCommand,
    ListComputeReservationsQuery,
    CreateComputeReservationCommand,
    RenewComputeReservationCommand,
    ReleaseComputeReservationCommand,
    HandlePeerComputeReservationCommand,
    GetComputeProtectionStatusQuery,
    ListComputeProtectionEventsQuery,
    ActivateComputeEmergencyStopCommand,
    ClearComputeEmergencyStopCommand,
    ListComputeDiagnosticsQuery,
    RunComputeDiagnosticCommand,
    CancelComputeDiagnosticCommand,
  ],
})
export class ComputeModule {}
