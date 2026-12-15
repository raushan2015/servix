// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HermesProviderId } from '@servix/types';
import {
  applyHermesWhatsAppSchema,
  approveHermesPairingSchema,
  cliKeySchema,
  configureHermesProviderSchema,
  controlHermesGatewaySchema,
  freshQuerySchema,
  hermesPlatformIdSchema,
  hermesProviderIdSchema,
  installAiAgentsSchema,
  resetHermesSessionsSchema,
  revokeHermesPairingSchema,
  setHermesModelSchema,
  startHermesWhatsAppSchema,
  updateHermesPlatformSchema,
  type ApplyHermesWhatsAppInput,
  type ApproveHermesPairingInput,
  type ConfigureHermesProviderInput,
  type ControlHermesGatewayInput,
  type InstallAiAgentsInput,
  type ResetHermesSessionsInput,
  type RevokeHermesPairingInput,
  type SetHermesModelInput,
  type StartHermesWhatsAppInput,
  type UpdateHermesPlatformInput,
} from '@servix/validation';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { ApplyWhatsAppOnboardingCommand } from './commands/apply-whatsapp-onboarding.command.js';
import { ApproveHermesPairingCommand } from './commands/approve-hermes-pairing.command.js';
import { CancelWhatsAppOnboardingCommand } from './commands/cancel-whatsapp-onboarding.command.js';
import { ConfigureHermesProviderCommand } from './commands/configure-hermes-provider.command.js';
import { ControlHermesGatewayCommand } from './commands/control-hermes-gateway.command.js';
import { InstallAiAgentsCommand } from './commands/install-ai-agents.command.js';
import { InstallHermesCatalogPlatformCommand } from './commands/install-hermes-catalog-platform.command.js';
import { RemoveAiAgentCommand } from './commands/remove-ai-agent.command.js';
import { RemoveHermesProviderCommand } from './commands/remove-hermes-provider.command.js';
import { ResetHermesSessionsCommand } from './commands/reset-hermes-sessions.command.js';
import { RevokeHermesPairingCommand } from './commands/revoke-hermes-pairing.command.js';
import { SetHermesModelCommand } from './commands/set-hermes-model.command.js';
import { SignOutAiAgentCommand } from './commands/sign-out-ai-agent.command.js';
import { StartWhatsAppOnboardingCommand } from './commands/start-whatsapp-onboarding.command.js';
import { TestHermesPlatformCommand } from './commands/test-hermes-platform.command.js';
import { UpdateHermesPlatformCommand } from './commands/update-hermes-platform.command.js';
import { AiAgentsOverviewQuery } from './queries/ai-agents-overview.query.js';
import { GetHermesConfigQuery } from './queries/get-hermes-config.query.js';
import { GetHermesMessagingQuery } from './queries/get-hermes-messaging.query.js';
import { GetInstallTaskQuery } from './queries/get-install-task.query.js';
import { GetWhatsAppOnboardingQuery } from './queries/get-whatsapp-onboarding.query.js';

/**
 * AI › AI Agents: the AI agents of the internet (Claude Code, Codex, Antigravity, Gemini CLI, Copilot CLI, Pi,
 * Hermes Agent) on this server — install, see the version and whether a newer one is out, update, sign in, remove.
 * Orca, the app those agents are run from, stands among them as a service of its own: running or not, no sign-in.
 * They are installed for the server itself and run isolated/audited, so all of it is the server owner's: server:manage.
 */
@ApiTags('AI Agents')
@Controller('ai-agents')
@RequirePermission('server:manage')
export class AiAgentsController {
  constructor(
    private readonly overview: AiAgentsOverviewQuery,
    private readonly task: GetInstallTaskQuery,
    private readonly install: InstallAiAgentsCommand,
    private readonly remove: RemoveAiAgentCommand,
    private readonly signOut: SignOutAiAgentCommand,
    private readonly hermesConfig: GetHermesConfigQuery,
    private readonly configureHermes: ConfigureHermesProviderCommand,
    private readonly setHermesModelCmd: SetHermesModelCommand,
    private readonly removeHermesProv: RemoveHermesProviderCommand,
    private readonly resetHermesSess: ResetHermesSessionsCommand,
    private readonly hermesMessaging: GetHermesMessagingQuery,
    private readonly updateHermesPlatformCmd: UpdateHermesPlatformCommand,
    private readonly testHermesPlatformCmd: TestHermesPlatformCommand,
    private readonly installHermesCatalogCmd: InstallHermesCatalogPlatformCommand,
    private readonly controlHermesGatewayCmd: ControlHermesGatewayCommand,
    private readonly approveHermesPairingCmd: ApproveHermesPairingCommand,
    private readonly revokeHermesPairingCmd: RevokeHermesPairingCommand,
    private readonly startWhatsAppCmd: StartWhatsAppOnboardingCommand,
    private readonly getWhatsAppStatus: GetWhatsAppOnboardingQuery,
    private readonly applyWhatsAppCmd: ApplyWhatsAppOnboardingCommand,
    private readonly cancelWhatsAppCmd: CancelWhatsAppOnboardingCommand,
  ) {}

  @ApiOperation({ summary: 'Get the server as the AI agent installer sees it, with every agent' })
  @Get()
  list(@Query(zod(freshQuerySchema)) { fresh }: z.infer<typeof freshQuerySchema>) {
    return this.overview.run(fresh === 'true');
  }

  @ApiOperation({ summary: 'Install or update AI agents on this server' })
  @Post('install')
  installTools(@Body(zod(installAiAgentsSchema)) body: InstallAiAgentsInput) {
    return this.install.execute(body);
  }

  @ApiOperation({ summary: 'Get the steps and output of an AI agent install or update' })
  @Get('tasks/:id')
  getTask(@Param('id', zod(z.uuid())) id: string) {
    return this.task.run(id);
  }

  @ApiOperation({ summary: 'Get configuration and session overview of the managed Hermes Agent runtime' })
  @Get('hermes')
  getHermes() {
    return this.hermesConfig.run();
  }

  @ApiOperation({ summary: 'Configure a provider key or local endpoint for Hermes Agent' })
  @Post('hermes/providers')
  addHermesProvider(@Body(zod(configureHermesProviderSchema)) body: ConfigureHermesProviderInput) {
    return this.configureHermes.execute(body);
  }

  @ApiOperation({ summary: 'Set active provider and default model for Hermes Agent' })
  @Patch('hermes/model')
  updateHermesModel(@Body(zod(setHermesModelSchema)) body: SetHermesModelInput) {
    return this.setHermesModelCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a configured provider from Hermes Agent' })
  @Delete('hermes/providers/:provider')
  deleteHermesProvider(@Param('provider', zod(hermesProviderIdSchema)) provider: HermesProviderId) {
    return this.removeHermesProv.execute(provider);
  }

  @ApiOperation({ summary: 'Reset persisted Hermes chat sessions for the caller or workspace' })
  @Post('hermes/sessions/reset')
  resetHermesSessions(@Body(zod(resetHermesSessionsSchema)) body: ResetHermesSessionsInput) {
    return this.resetHermesSess.execute(body);
  }

  @ApiOperation({ summary: 'Get Hermes messaging gateway status, supported platforms, and pairing requests' })
  @Get('hermes/messaging')
  getHermesMessaging() {
    return this.hermesMessaging.run();
  }

  @ApiOperation({ summary: 'Configure a Hermes messaging platform credential, allowlist, or enablement state' })
  @Put('hermes/messaging/platforms/:platform')
  updateHermesMessagingPlatform(
    @Param('platform', zod(hermesPlatformIdSchema)) platform: string,
    @Body(zod(updateHermesPlatformSchema)) body: UpdateHermesPlatformInput,
  ) {
    return this.updateHermesPlatformCmd.execute(platform, body);
  }

  @ApiOperation({ summary: 'Test a configured Hermes messaging platform connection and authorization posture' })
  @Post('hermes/messaging/platforms/:platform/test')
  testHermesMessagingPlatform(@Param('platform', zod(hermesPlatformIdSchema)) platform: string) {
    return this.testHermesPlatformCmd.execute(platform);
  }

  @ApiOperation({ summary: 'Install a community catalog messaging adapter for Hermes Agent' })
  @Post('hermes/messaging/catalog/:name/install')
  installHermesCatalogPlatform(@Param('name', zod(hermesPlatformIdSchema)) name: string) {
    return this.installHermesCatalogCmd.execute(name);
  }

  @ApiOperation({ summary: 'Start, stop, or restart the isolated Hermes messaging gateway service' })
  @Post('hermes/messaging/gateway')
  controlHermesMessagingGateway(@Body(zod(controlHermesGatewaySchema)) body: ControlHermesGatewayInput) {
    return this.controlHermesGatewayCmd.execute(body);
  }

  @ApiOperation({ summary: 'Approve a pending DM pairing code for a Hermes messaging platform' })
  @Post('hermes/messaging/pairing/approve')
  approveHermesMessagingPairing(@Body(zod(approveHermesPairingSchema)) body: ApproveHermesPairingInput) {
    return this.approveHermesPairingCmd.execute(body);
  }

  @ApiOperation({ summary: 'Revoke a paired user from a Hermes messaging platform' })
  @Post('hermes/messaging/pairing/revoke')
  revokeHermesMessagingPairing(@Body(zod(revokeHermesPairingSchema)) body: RevokeHermesPairingInput) {
    return this.revokeHermesPairingCmd.execute(body);
  }

  @ApiOperation({ summary: 'Start WhatsApp Web QR pairing for Hermes messaging gateway' })
  @Post('hermes/messaging/whatsapp/onboarding/start')
  startHermesWhatsAppOnboarding(@Body(zod(startHermesWhatsAppSchema)) body: StartHermesWhatsAppInput) {
    return this.startWhatsAppCmd.execute(body);
  }

  @ApiOperation({ summary: 'Poll status and QR code for an active WhatsApp Web pairing session' })
  @Get('hermes/messaging/whatsapp/onboarding/:pairingId')
  getHermesWhatsAppOnboardingStatus(@Param('pairingId', zod(z.uuid())) pairingId: string) {
    return this.getWhatsAppStatus.run(pairingId);
  }

  @ApiOperation({ summary: 'Save linked WhatsApp configuration and optionally start the gateway' })
  @Post('hermes/messaging/whatsapp/onboarding/:pairingId/apply')
  applyHermesWhatsAppOnboarding(
    @Param('pairingId', zod(z.uuid())) pairingId: string,
    @Body(zod(applyHermesWhatsAppSchema)) body: ApplyHermesWhatsAppInput,
  ) {
    return this.applyWhatsAppCmd.execute(pairingId, body);
  }

  @ApiOperation({ summary: 'Cancel an active WhatsApp Web QR pairing session' })
  @Delete('hermes/messaging/whatsapp/onboarding/:pairingId')
  cancelHermesWhatsAppOnboarding(@Param('pairingId', zod(z.uuid())) pairingId: string) {
    return this.cancelWhatsAppCmd.execute(pairingId);
  }

  @ApiOperation({ summary: 'Sign an AI agent out of its maker\'s account' })
  @Post(':tool/sign-out')
  @HttpCode(204)
  signOutOf(@Param('tool', zod(cliKeySchema)) tool: string) {
    return this.signOut.execute(tool);
  }

  @ApiOperation({ summary: 'Remove an AI agent from this server' })
  @Delete(':tool')
  @HttpCode(204)
  removeTool(@Param('tool', zod(cliKeySchema)) tool: string) {
    return this.remove.execute(tool);
  }
}
