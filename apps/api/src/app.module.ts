// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ENV, loadEnv, type Env } from './config/env.js';
import { AuthModule } from './core/auth/auth.module.js';
import { AuthProvidersController } from './core/auth/auth-providers.controller.js';
import { DatabaseModule } from './core/database/database.module.js';
import { ServerSettingsModule } from './core/server-settings/server-settings.module.js';
import { ProblemDetailsFilter } from './core/errors/problem-details.filter.js';
import { EventsModule } from './core/events/events.module.js';
import { HostAgentModule } from './core/host-agent/host-agent.module.js';
import { HealthController } from './core/health/health.controller.js';
import { IdempotencyInterceptor } from './core/http/idempotency.interceptor.js';
import { loggerParams } from './core/logging.js';
import { QueueModule } from './core/queue/queue.module.js';
import { RedisModule } from './core/redis/redis.module.js';
import { ActivityModule } from './modules/activity/activity.module.js';
import { ApiKeysModule } from './modules/api-keys/api-keys.module.js';
import { MeModule } from './modules/me/me.module.js';
import { UpdatesModule } from './modules/updates/updates.module.js';
import { OnboardingModule } from './modules/onboarding/onboarding.module.js';
import { PanelModule } from './modules/panel/panel.module.js';
import { ServerBootModule } from './modules/server/settings/boot/server-boot.module.js';
import { ServerConfigFilesModule } from './modules/server/settings/config-files/server-config-files.module.js';
import { ServerBackupModule } from "./modules/server/settings/backup/server-backup.module.js";
import { ServerMonitoringModule } from "./modules/server/settings/monitoring/server-monitoring.module.js";
import { ServerTerminalModule } from "./modules/server/settings/terminal/server-terminal.module.js";
import { ServerCertificatesModule } from "./modules/server/settings/certificates/server-certificates.module.js";
import { ServerDiagnosticsModule } from "./modules/server/settings/diagnostics/server-diagnostics.module.js";
import { ServerAdvancedModule } from './modules/server/settings/advanced/server-advanced.module.js';
import { ServerToolsModule } from './modules/server/settings/tools/server-tools.module.js';
import { ServerDnsModule } from "./modules/server/settings/dns/server-dns.module.js";
import { ServerPackagesModule } from './modules/server/settings/packages/server-packages.module.js';
import { ServerSystemModule } from './modules/server/settings/system/server-system.module.js';
import { ServerNetworkModule } from './modules/server/settings/network/server-network.module.js';
import { ServerRemoteAccessModule } from './modules/server/settings/remote-access/server-remote-access.module.js';
import { ServerAccountsModule } from './modules/server/settings/accounts/server-accounts.module.js';
import { ServerSecurityModule } from './modules/server/settings/security/server-security.module.js';
import { ServerServicesModule } from './modules/server/settings/services/server-services.module.js';
import { ServerTimeModule } from './modules/server/settings/time/server-time.module.js';
import { ServerDockerModule } from './modules/server-docker/server-docker.module.js';
import { ServerFilesModule } from './modules/server-files/server-files.module.js';
import { ServerJobsModule } from './modules/server/settings/jobs/server-jobs.module.js';
import { ServerAutomationsModule } from './modules/server/settings/automations/automations.module.js';
import { ServerUpsModule } from './modules/server/settings/ups/server-ups.module.js';
import { ServerLogsModule } from './modules/server/settings/logs/server-logs.module.js';
import { ServerProcessesModule } from './modules/server/settings/processes/server-processes.module.js';
import { ServerSmbModule } from './modules/server-smb/server-smb.module.js';
import { ServerStorageModule } from './modules/server-storage/server-storage.module.js';
import { ServerVmsModule } from './modules/server-vms/server-vms.module.js';
import { AiAgentsModule } from './modules/ai-agents/ai-agents.module.js';
import { ChatsModule } from './modules/chats/chats.module.js';
import { SkillsModule } from './modules/skills/skills.module.js';
import { FeedbackModule } from './modules/feedback/feedback.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ServerModule } from './modules/server/server.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { SystemsModule } from './modules/systems/systems.module.js';
import { ConnectModule } from './modules/connect/connect.module.js';
import { ComputeModule } from './modules/compute/compute.module.js';

const EnvModule = {
  module: class EnvModule {},
  global: true,
  providers: [{ provide: ENV, useFactory: loadEnv }],
  exports: [ENV],
};

@Module({
  imports: [
    EnvModule,
    LoggerModule.forRootAsync({ inject: [ENV], useFactory: (env: Env) => loggerParams(env) }),
    // core (docs/BACKEND-ARCHITECTURE.md §2)
    DatabaseModule,
    ServerSettingsModule,
    RedisModule,
    EventsModule,
    QueueModule,
    AuthModule,
    HostAgentModule,
    // domains — one folder each, see docs/CONVENTIONS.md
    ActivityModule,
    ApiKeysModule,
    UpdatesModule,
    MeModule,
    OnboardingModule,
    PanelModule,
    ServerModule,
    ServerDockerModule,
    ServerFilesModule,
    ServerVmsModule,
    ServerStorageModule,
    ServerSmbModule,
    ServerBootModule,
    ServerSystemModule,
    ServerNetworkModule,
    ServerRemoteAccessModule,
    ServerAccountsModule,
    ServerSecurityModule,
    ServerServicesModule,
    ServerTimeModule,
    ServerConfigFilesModule,
    ServerBackupModule,
    ServerMonitoringModule,
    ServerTerminalModule,
    ServerCertificatesModule,
    ServerDiagnosticsModule,
    ServerAdvancedModule,
    ServerToolsModule,

    ServerDnsModule,
    ServerPackagesModule,
    ServerProcessesModule,
    ServerLogsModule,
    ServerJobsModule,
    ServerAutomationsModule,
    ServerUpsModule,
    AiAgentsModule,
    ChatsModule,
    SkillsModule,
    NotificationsModule,
    FeedbackModule,
    SettingsModule,
    SystemsModule,
    ConnectModule,
    ComputeModule,
  ],
  controllers: [HealthController, AuthProvidersController],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule {}
