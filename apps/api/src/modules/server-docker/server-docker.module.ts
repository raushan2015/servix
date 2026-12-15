// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { CheckImageUpdatesCommand } from './commands/check-image-updates.command.js';
import { UpdateContainerImageCommand } from './commands/update-container-image.command.js';
import { DockerUpdatesQuery } from './queries/docker-updates.query.js';
import { ContainerInspectQuery } from './queries/container-inspect.query.js';
import { ContainerLogsQuery } from './queries/container-logs.query.js';
import { DockerSummaryQuery } from './queries/docker-summary.query.js';
import { GetContainerQuery } from './queries/get-container.query.js';
import { ListContainersQuery } from './queries/list-containers.query.js';
import { ListImagesQuery } from './queries/list-images.query.js';
import { ListNetworksQuery } from './queries/list-networks.query.js';
import { ListRegistriesQuery } from './queries/list-registries.query.js';
import { ListStackTemplatesQuery } from './queries/list-stack-templates.query.js';
import { ListStacksQuery } from './queries/list-stacks.query.js';
import { ListVolumesQuery } from './queries/list-volumes.query.js';
import { ContainerActionCommand } from './commands/container-action.command.js';
import { CreateContainerCommand } from './commands/create-container.command.js';
import { CreateNetworkCommand } from './commands/create-network.command.js';
import { CreateVolumeCommand } from './commands/create-volume.command.js';
import { DeployStackCommand } from './commands/deploy-stack.command.js';
import { ExecInContainerCommand } from './commands/exec-in-container.command.js';
import { PullImageCommand } from './commands/pull-image.command.js';
import { RemoveContainerCommand } from './commands/remove-container.command.js';
import { RemoveImageCommand } from './commands/remove-image.command.js';
import { RemoveNetworkCommand } from './commands/remove-network.command.js';
import { RemoveVolumeCommand } from './commands/remove-volume.command.js';
import { StackActionCommand } from './commands/stack-action.command.js';
import { UpdateContainerCommand } from './commands/update-container.command.js';
import { RecreateContainerCommand } from './commands/recreate-container.command.js';
import { ContainerSettingsQuery } from './queries/container-settings.query.js';
import { PruneCommand } from './commands/prune.command.js';
import { RegistryLoginCommand } from './commands/registry-login.command.js';
import { RegistryLogoutCommand } from './commands/registry-logout.command.js';
import { UpdateStackCommand } from './commands/update-stack.command.js';
import { StackFileQuery } from './queries/stack-file.query.js';
import { OpenContainerShellCommand } from './commands/open-container-shell.command.js';
import { ContainerShellGateway } from './shell/container-shell.gateway.js';
import { DockerCreateOptionsQuery } from './queries/docker-create-options.query.js';
import { GetEngineSettingsQuery } from './queries/get-engine-settings.query.js';
import { SaveEngineSettingsCommand } from './commands/save-engine-settings.command.js';
import { RestartEngineCommand } from './commands/restart-engine.command.js';
import { ServerDockerController } from './server-docker.controller.js';

@Module({
  controllers: [ServerDockerController],
  providers: [
    CheckImageUpdatesCommand,
    UpdateContainerImageCommand,
    DockerUpdatesQuery,
    ContainerInspectQuery,
    ContainerLogsQuery,
    DockerSummaryQuery,
    GetContainerQuery,
    ListContainersQuery,
    ListImagesQuery,
    ListNetworksQuery,
    ListRegistriesQuery,
    ListStackTemplatesQuery,
    ListStacksQuery,
    ListVolumesQuery,
    ContainerActionCommand,
    CreateContainerCommand,
    CreateNetworkCommand,
    CreateVolumeCommand,
    DeployStackCommand,
    ExecInContainerCommand,
    PullImageCommand,
    RemoveContainerCommand,
    RemoveImageCommand,
    RemoveNetworkCommand,
    RemoveVolumeCommand,
    StackActionCommand,
    UpdateContainerCommand,
    RecreateContainerCommand,
    ContainerSettingsQuery,
    PruneCommand,
    RegistryLoginCommand,
    RegistryLogoutCommand,
    UpdateStackCommand,
    StackFileQuery,
    OpenContainerShellCommand,
    GetEngineSettingsQuery,
    DockerCreateOptionsQuery,
    SaveEngineSettingsCommand,
    RestartEngineCommand,
    ContainerShellGateway,
  ],
})
export class ServerDockerModule {}
