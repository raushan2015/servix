import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ComputeAggregatePoolView,
  ComputeCapacityAdvertisement,
  ComputeCapacityBreakdown,
  ComputeContributionPolicyView,
  ComputeDiagnosticRunView,
  ComputeNodeHardwareInventory,
  ComputePeerGrantView,
  ComputeProtectionEventView,
  ComputeProtectionStatusView,
  ComputeReservationView,
} from '@servix/types';
import {
  createComputeReservationSchema,
  emergencyStopComputeSchema,
  renewComputeReservationSchema,
  runComputeDiagnosticSchema,
  updateComputePolicySchema,
  upsertComputePeerGrantSchema,
  type CreateComputeReservationInput,
  type EmergencyStopComputeInput,
  type RenewComputeReservationInput,
  type RunComputeDiagnosticInput,
  type UpdateComputePolicyInput,
  type UpsertComputePeerGrantInput,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { GetComputeCapacityQuery } from './capacity/queries/get-capacity.query.js';
import { GetComputePoolQuery } from './capacity/queries/get-pool.query.js';
import { CancelComputeDiagnosticCommand } from './diagnostics/commands/cancel-diagnostic.command.js';
import { RunComputeDiagnosticCommand } from './diagnostics/commands/run-diagnostic.command.js';
import { ListComputeDiagnosticsQuery } from './diagnostics/queries/list-diagnostics.query.js';
import { GetLocalInventoryQuery } from './inventory/queries/get-local-inventory.query.js';
import { UpdateComputePolicyCommand } from './policies/commands/update-policy.command.js';
import { UpsertComputePeerGrantCommand } from './policies/commands/upsert-peer-grant.command.js';
import { GetComputePolicyQuery } from './policies/queries/get-policy.query.js';
import { ListComputePeerGrantsQuery } from './policies/queries/list-peer-grants.query.js';
import { ActivateComputeEmergencyStopCommand } from './protection/commands/activate-emergency-stop.command.js';
import { ClearComputeEmergencyStopCommand } from './protection/commands/clear-emergency-stop.command.js';
import { GetComputeProtectionStatusQuery } from './protection/queries/get-protection-status.query.js';
import { ListComputeProtectionEventsQuery } from './protection/queries/list-protection-events.query.js';
import { CreateComputeReservationCommand } from './reservations/commands/create-reservation.command.js';
import { ReleaseComputeReservationCommand } from './reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from './reservations/commands/renew-reservation.command.js';
import { ListComputeReservationsQuery } from './reservations/queries/list-reservations.query.js';

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });
const poolQuery = z.object({ refresh: z.enum(['0', '1', 'true', 'false']).optional() });

@ApiTags('Servix Compute')
@Controller('compute')
export class ComputeController {
  constructor(
    private readonly localInvQ: GetLocalInventoryQuery,
    private readonly policyQ: GetComputePolicyQuery,
    private readonly updatePolicyCmd: UpdateComputePolicyCommand,
    private readonly listGrantsQ: ListComputePeerGrantsQuery,
    private readonly upsertGrantCmd: UpsertComputePeerGrantCommand,
    private readonly capacityQ: GetComputeCapacityQuery,
    private readonly poolQ: GetComputePoolQuery,
    private readonly listReservationsQ: ListComputeReservationsQuery,
    private readonly createReservationCmd: CreateComputeReservationCommand,
    private readonly renewReservationCmd: RenewComputeReservationCommand,
    private readonly releaseReservationCmd: ReleaseComputeReservationCommand,
    private readonly protectionQ: GetComputeProtectionStatusQuery,
    private readonly protectionEventsQ: ListComputeProtectionEventsQuery,
    private readonly emergencyStopCmd: ActivateComputeEmergencyStopCommand,
    private readonly clearEmergencyStopCmd: ClearComputeEmergencyStopCommand,
    private readonly listDiagnosticsQ: ListComputeDiagnosticsQuery,
    private readonly runDiagnosticCmd: RunComputeDiagnosticCommand,
    private readonly cancelDiagnosticCmd: CancelComputeDiagnosticCommand,
  ) {}

  @Get('pool')
  @RequirePermission('compute:capacity:read')
  @ApiOperation({ summary: 'Get aggregate infrastructure resource pool and connected nodes' })
  pool(@Query(zod(poolQuery)) query: { refresh?: string }): Promise<ComputeAggregatePoolView> {
    const refreshPeers = query.refresh !== '0' && query.refresh !== 'false';
    return this.poolQ.run({ refreshPeers });
  }

  @Get('inventory')
  @RequirePermission('compute:inventory:read')
  @ApiOperation({ summary: 'Get local node hardware inventory and OS enforcement capabilities' })
  inventory(): Promise<ComputeNodeHardwareInventory> {
    return this.localInvQ.run();
  }

  @Get('capacity')
  @RequirePermission('compute:capacity:read')
  @ApiOperation({ summary: 'Get local node capacity breakdown and advertisement snapshot' })
  capacity(): Promise<ComputeCapacityAdvertisement> {
    return this.capacityQ.run();
  }

  @Get('policy')
  @RequirePermission('compute:policy:read')
  @ApiOperation({ summary: 'Get local resource contribution policy and capacity preview' })
  policy(): Promise<{ policy: ComputeContributionPolicyView; capacity: ComputeCapacityBreakdown }> {
    return this.policyQ.run();
  }

  @Put('policy')
  @RequirePermission('compute:policy:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Update resource contribution policy and apply host cgroup enforcement' })
  updatePolicy(@Body(zod(updateComputePolicySchema)) body: UpdateComputePolicyInput): Promise<ComputeContributionPolicyView> {
    return this.updatePolicyCmd.execute(body);
  }

  @Get('peer-grants')
  @RequirePermission('compute:policy:read')
  @ApiOperation({ summary: 'List explicit peer contribution authorizations' })
  listPeerGrants(): Promise<ComputePeerGrantView[]> {
    return this.listGrantsQ.run();
  }

  @Put('peer-grants/:peerId')
  @RequirePermission('compute:policy:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Grant, update, or revoke Compute contribution access for a connected peer' })
  upsertPeerGrant(
    @Param('peerId', zod(uuidParam)) peerId: string,
    @Body(zod(upsertComputePeerGrantSchema)) body: UpsertComputePeerGrantInput,
  ): Promise<ComputePeerGrantView> {
    return this.upsertGrantCmd.execute(peerId, body);
  }

  @Get('reservations')
  @RequirePermission('compute:reservations:read')
  @ApiOperation({ summary: 'List resource reservations and active workload allocations' })
  listReservations(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeReservationView[]> {
    return this.listReservationsQ.run(query.limit);
  }

  @Post('reservations')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Create an atomic resource reservation for bounded diagnostic verification' })
  createReservation(@Body(zod(createComputeReservationSchema)) body: CreateComputeReservationInput): Promise<ComputeReservationView> {
    return this.createReservationCmd.execute({ input: body });
  }

  @Post('reservations/:id/renew')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Renew an active resource reservation lease' })
  renewReservation(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(renewComputeReservationSchema)) body: RenewComputeReservationInput,
  ): Promise<ComputeReservationView> {
    return this.renewReservationCmd.execute(id, body);
  }

  @Post('reservations/:id/release')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Release a resource reservation and reconcile associated cleanup' })
  releaseReservation(@Param('id', zod(uuidParam)) id: string): Promise<ComputeReservationView> {
    return this.releaseReservationCmd.execute(id);
  }

  @Get('protection')
  @RequirePermission('compute:protection:read')
  @ApiOperation({ summary: 'Get local production protection state, pressure metrics, and recent events' })
  protection(): Promise<ComputeProtectionStatusView> {
    return this.protectionQ.run();
  }

  @Get('protection/events')
  @RequirePermission('compute:protection:read')
  @ApiOperation({ summary: 'List production protection and resource reclamation events' })
  protectionEvents(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeProtectionEventView[]> {
    return this.protectionEventsQ.run(query.limit);
  }

  @Post('emergency-stop')
  @HttpCode(200)
  @RequirePermission('compute:emergency:stop')
  @ApiOperation({ summary: 'Immediately stop Compute contribution and terminate active shared diagnostics' })
  emergencyStop(
    @Body(zod(emergencyStopComputeSchema)) body: EmergencyStopComputeInput,
  ): Promise<{ policy: ComputeContributionPolicyView; terminatedCount: number }> {
    return this.emergencyStopCmd.execute(body);
  }

  @Post('emergency-stop/clear')
  @HttpCode(200)
  @RequirePermission('compute:protection:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Clear an active Compute emergency stop after administrator verification' })
  clearEmergencyStop(): Promise<ComputeContributionPolicyView> {
    return this.clearEmergencyStopCmd.execute();
  }

  @Get('diagnostics')
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'List bounded resource enforcement diagnostic runs' })
  listDiagnostics(@Query(zod(limitQuery)) query: { limit: number }): Promise<ComputeDiagnosticRunView[]> {
    return this.listDiagnosticsQ.run(query.limit);
  }

  @Post('diagnostics/run')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @RequireStepUp()
  @ApiOperation({ summary: 'Run a predefined bounded diagnostic test to verify Linux resource enforcement' })
  runDiagnostic(@Body(zod(runComputeDiagnosticSchema)) body: RunComputeDiagnosticInput): Promise<ComputeDiagnosticRunView> {
    return this.runDiagnosticCmd.execute(body);
  }

  @Post('diagnostics/:id/cancel')
  @HttpCode(200)
  @RequirePermission('compute:diagnostics:run')
  @ApiOperation({ summary: 'Cancel an active diagnostic test and verify cleanup' })
  cancelDiagnostic(@Param('id', zod(uuidParam)) id: string): Promise<ComputeDiagnosticRunView> {
    return this.cancelDiagnosticCmd.execute(id);
  }
}
