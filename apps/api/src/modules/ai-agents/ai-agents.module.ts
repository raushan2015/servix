// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { AiAgentsController } from './ai-agents.controller.js';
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
import { AgentTools } from './shared/agent-tools.js';
import { TerminalGateway } from './terminal/terminal.gateway.js';

@Module({
  controllers: [AiAgentsController],
  providers: [
    AgentTools,
    AiAgentsOverviewQuery,
    GetInstallTaskQuery,
    GetHermesConfigQuery,
    GetHermesMessagingQuery,
    GetWhatsAppOnboardingQuery,
    InstallAiAgentsCommand,
    RemoveAiAgentCommand,
    SignOutAiAgentCommand,
    ConfigureHermesProviderCommand,
    SetHermesModelCommand,
    RemoveHermesProviderCommand,
    ResetHermesSessionsCommand,
    UpdateHermesPlatformCommand,
    TestHermesPlatformCommand,
    InstallHermesCatalogPlatformCommand,
    ControlHermesGatewayCommand,
    ApproveHermesPairingCommand,
    RevokeHermesPairingCommand,
    StartWhatsAppOnboardingCommand,
    ApplyWhatsAppOnboardingCommand,
    CancelWhatsAppOnboardingCommand,
    TerminalGateway,
  ],
  exports: [AgentTools],
})
export class AiAgentsModule {}
