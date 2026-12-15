// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  containerActionSchema,
  createContainerSchema,
  deployStackSchema,
  execSchema,
  engineSettingsSchema,
  containerShellSchema,
  imageSchema,
  networkSchema,
  pruneSchema,
  recreateContainerSchema,
  registryLoginSchema,
  registryLogoutSchema,
  removeContainerSchema,
  removeImageSchema,
  stackActionSchema,
  stackNameSchema,
  updateContainerSchema,
  updateStackSchema,
  volumeSchema,
  type CreateContainerInput,
  type DeployStackInput,
  type RecreateContainerInput,
  type UpdateContainerInput,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { problem } from '../../core/errors/problem.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { CheckImageUpdatesCommand } from './commands/check-image-updates.command.js';
import { UpdateContainerImageCommand } from './commands/update-container-image.command.js';
import { DockerUpdatesQuery } from './queries/docker-updates.query.js';
import { ContainerActionCommand } from './commands/container-action.command.js';
import { CreateContainerCommand } from './commands/create-container.command.js';
import { CreateNetworkCommand } from './commands/create-network.command.js';
import { CreateVolumeCommand } from './commands/create-volume.command.js';
import { DeployStackCommand } from './commands/deploy-stack.command.js';
import { OpenContainerShellCommand } from './commands/open-container-shell.command.js';
import { DockerCreateOptionsQuery } from './queries/docker-create-options.query.js';
import { GetEngineSettingsQuery } from './queries/get-engine-settings.query.js';
import { SaveEngineSettingsCommand } from './commands/save-engine-settings.command.js';
import { RestartEngineCommand } from './commands/restart-engine.command.js';
import { ExecInContainerCommand } from './commands/exec-in-container.command.js';
import { PullImageCommand } from './commands/pull-image.command.js';
import { RemoveContainerCommand } from './commands/remove-container.command.js';
import { RemoveImageCommand } from './commands/remove-image.command.js';
import { RemoveNetworkCommand } from './commands/remove-network.command.js';
import { RemoveVolumeCommand } from './commands/remove-volume.command.js';
import { StackActionCommand } from './commands/stack-action.command.js';
import { UpdateContainerCommand } from './commands/update-container.command.js';
import { RecreateContainerCommand } from './commands/recreate-container.command.js';
import { PruneCommand } from './commands/prune.command.js';
import { RegistryLoginCommand } from './commands/registry-login.command.js';
import { RegistryLogoutCommand } from './commands/registry-logout.command.js';
import { UpdateStackCommand } from './commands/update-stack.command.js';
import { StackFileQuery } from './queries/stack-file.query.js';
import { ContainerInspectQuery } from './queries/container-inspect.query.js';
import { ContainerLogsQuery } from './queries/container-logs.query.js';
import { ContainerSettingsQuery } from './queries/container-settings.query.js';
import { DockerSummaryQuery } from './queries/docker-summary.query.js';
import { GetContainerQuery } from './queries/get-container.query.js';
import { ListContainersQuery } from './queries/list-containers.query.js';
import { ListImagesQuery } from './queries/list-images.query.js';
import { ListNetworksQuery } from './queries/list-networks.query.js';
import { ListRegistriesQuery } from './queries/list-registries.query.js';
import { ListStackTemplatesQuery } from './queries/list-stack-templates.query.js';
import { ListStacksQuery } from './queries/list-stacks.query.js';
import { ListVolumesQuery } from './queries/list-volumes.query.js';

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/, 'Invalid container').meta({ example: 'nginx' });
const logsQuery = z.object({ tail: z.coerce.number().int().min(10).max(2000).default(200) });

/** My Server › Docker. Reads: server:read. Changes: server:manage (owner), destructive ones need step-up. */
@ApiTags('Docker')
@Controller('server/docker')
export class ServerDockerController {
  constructor(
    private readonly summaryQuery: DockerSummaryQuery,
    private readonly containersQuery: ListContainersQuery,
    private readonly containerQuery: GetContainerQuery,
    private readonly logsQuery: ContainerLogsQuery,
    private readonly inspectQuery: ContainerInspectQuery,
    private readonly imagesQuery: ListImagesQuery,
    private readonly volumesQuery: ListVolumesQuery,
    private readonly networksQuery: ListNetworksQuery,
    private readonly stacksQuery: ListStacksQuery,
    private readonly templatesQuery: ListStackTemplatesQuery,
    private readonly registriesQuery: ListRegistriesQuery,
    private readonly containerAction: ContainerActionCommand,
    private readonly removeContainer: RemoveContainerCommand,
    private readonly createContainer: CreateContainerCommand,
    private readonly execInContainer: ExecInContainerCommand,
    private readonly openShell: OpenContainerShellCommand,
    private readonly engineQuery: GetEngineSettingsQuery,
    private readonly createOptionsQuery: DockerCreateOptionsQuery,
    private readonly saveEngine: SaveEngineSettingsCommand,
    private readonly restartEngine: RestartEngineCommand,
    private readonly pullImage: PullImageCommand,
    private readonly removeImage: RemoveImageCommand,
    private readonly createVolume: CreateVolumeCommand,
    private readonly removeVolume: RemoveVolumeCommand,
    private readonly createNetwork: CreateNetworkCommand,
    private readonly removeNetwork: RemoveNetworkCommand,
    private readonly deployStack: DeployStackCommand,
    private readonly stackAction: StackActionCommand,
    private readonly updateContainer: UpdateContainerCommand,
    private readonly recreateContainer: RecreateContainerCommand,
    private readonly settingsQuery: ContainerSettingsQuery,
    private readonly pruneCommand: PruneCommand,
    private readonly registryLogin: RegistryLoginCommand,
    private readonly registryLogout: RegistryLogoutCommand,
    private readonly updateStack: UpdateStackCommand,
    private readonly stackFileQuery: StackFileQuery,
    private readonly updatesQuery: DockerUpdatesQuery,
    private readonly checkUpdates: CheckImageUpdatesCommand,
    private readonly updateImage: UpdateContainerImageCommand,
  ) {}

  // ── Reads ──
  @ApiOperation({ summary: 'Get the Docker summary: totals and engine' })
  @Get('summary')
  @RequirePermission('server:read')
  summary() {
    return this.summaryQuery.run();
  }

  @ApiOperation({ summary: 'List containers with live CPU and memory' })
  @Get('containers')
  @RequirePermission('server:read')
  containers() {
    return this.containersQuery.run();
  }

  @ApiOperation({ summary: 'When the containers were last checked for newer images, and how many have one' })
  @Get('updates')
  @RequirePermission('server:read')
  updates() {
    return this.updatesQuery.run();
  }

  @ApiOperation({ summary: 'Check the containers for newer images now' })
  @Post('updates/check')
  @HttpCode(200)
  @RequirePermission('server:manage')
  updatesCheck() {
    return this.checkUpdates.execute();
  }

  @ApiOperation({ summary: 'Update a container to the newest image of its tag (a task: pull, make it again, delete the old image)' })
  @Post('containers/update-image')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateToNewest(@Body(zod(z.object({ id, label: z.string().max(128).optional() }))) body: { id: string; label?: string }) {
    return this.updateImage.execute(body.id, body.label);
  }

  @ApiOperation({ summary: 'Get a container' })
  @Get('containers/:id')
  @RequirePermission('server:read')
  container(@Param('id', zod(id)) cid: string) {
    return this.containerQuery.run(cid);
  }

  @ApiOperation({ summary: 'Get a container\'s latest log lines' })
  @Get('containers/:id/logs')
  @RequirePermission('server:read')
  logs(@Param('id', zod(id)) cid: string, @Query(zod(logsQuery)) q: { tail: number }) {
    return this.logsQuery.run(cid, q.tail);
  }

  @ApiOperation({ summary: 'Get a container\'s raw inspect (environment values masked)' })
  @Get('containers/:id/inspect')
  @RequirePermission('server:read')
  inspect(@Param('id', zod(id)) cid: string) {
    return this.inspectQuery.run(cid);
  }

  @ApiOperation({ summary: 'Get a container\'s settings, as Create Container takes them' })
  @Get('containers/:id/settings')
  @RequirePermission('server:manage')
  settings(@Param('id', zod(id)) cid: string) {
    return this.settingsQuery.run(cid);
  }

  @ApiOperation({ summary: 'List images' })
  @Get('images')
  @RequirePermission('server:read')
  images() {
    return this.imagesQuery.run();
  }

  @ApiOperation({ summary: 'List volumes' })
  @Get('volumes')
  @RequirePermission('server:read')
  volumes() {
    return this.volumesQuery.run();
  }

  @ApiOperation({ summary: 'List networks' })
  @Get('networks')
  @RequirePermission('server:read')
  networks() {
    return this.networksQuery.run();
  }

  @ApiOperation({ summary: 'List Compose stacks' })
  @Get('stacks')
  @RequirePermission('server:read')
  stacks() {
    return this.stacksQuery.run();
  }

  @ApiOperation({ summary: 'List stack templates' })
  @Get('templates')
  @RequirePermission('server:read')
  templates() {
    return this.templatesQuery.run();
  }

  @ApiOperation({ summary: 'List the graphics cards and devices a container can be given' })
  @Get('create-options')
  @RequirePermission('server:manage')
  createOptions() {
    return this.createOptionsQuery.run();
  }

  @ApiOperation({ summary: 'Get the Docker engine settings (daemon.json)' })
  @Get('engine')
  @RequirePermission('server:manage')
  engine() {
    return this.engineQuery.run();
  }

  @ApiOperation({ summary: 'List the registries the server is signed in to' })
  @Get('registries')
  @RequirePermission('server:read')
  registries() {
    return this.registriesQuery.run();
  }

  @ApiOperation({ summary: 'Get a stack\'s Compose file' })
  @Get('stacks/:name/file')
  @RequirePermission('server:manage')
  stackFile(@Param(zod(stackNameSchema)) params: { name: string }) {
    return this.stackFileQuery.run(params.name);
  }

  // ── Changes ──
  @ApiOperation({ summary: 'Update a container: name, restart policy, memory and CPU limits' })
  @Post('containers/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  update(@Body(zod(updateContainerSchema)) body: UpdateContainerInput) {
    return this.updateContainer.execute(body);
  }

  @ApiOperation({ summary: 'Save the Docker engine settings' })
  @Post('engine')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  engineSave(@Body(zod(engineSettingsSchema)) body: z.infer<typeof engineSettingsSchema>) {
    return this.saveEngine.execute(body);
  }

  @ApiOperation({ summary: 'Restart Docker' })
  @Post('engine/restart')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  engineRestart() {
    return this.restartEngine.execute();
  }

  @ApiOperation({ summary: 'Open a container shell (checks step-up before the WebSocket)' })
  @Post('containers/shell')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  shell(@Body(zod(containerShellSchema)) body: z.infer<typeof containerShellSchema>) {
    return this.openShell.execute(body);
  }

  @ApiOperation({ summary: 'Delete everything nothing uses (prune)' })
  @Post('prune')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  prune(@Body(zod(pruneSchema)) body: z.infer<typeof pruneSchema>) {
    return this.pruneCommand.execute(body.kind);
  }

  @ApiOperation({ summary: 'Sign in to a registry' })
  @Post('registries/login')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  login(@Body(zod(registryLoginSchema)) body: z.infer<typeof registryLoginSchema>) {
    return this.registryLogin.execute(body);
  }

  @ApiOperation({ summary: 'Sign out of a registry' })
  @Post('registries/logout')
  @HttpCode(200)
  @RequirePermission('server:manage')
  logout(@Body(zod(registryLogoutSchema)) body: z.infer<typeof registryLogoutSchema>) {
    return this.registryLogout.execute(body.host);
  }

  @ApiOperation({ summary: 'Save a stack\'s Compose file and apply it' })
  @Post('stacks/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  saveStack(@Body(zod(updateStackSchema)) body: z.infer<typeof updateStackSchema>) {
    return this.updateStack.execute(body);
  }

  @ApiOperation({ summary: 'Start, stop, restart, pause, unpause or kill containers' })
  @Post('containers/action')
  @HttpCode(200)
  @RequirePermission('server:operate')
  action(@Body(zod(containerActionSchema)) body: z.infer<typeof containerActionSchema>) {
    return this.containerAction.execute(body);
  }

  @ApiOperation({ summary: 'Delete containers' })
  @Post('containers/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(removeContainerSchema)) body: z.infer<typeof removeContainerSchema>) {
    return this.removeContainer.execute(body);
  }

  @ApiOperation({ summary: 'Create and start a container (pulls the image if needed)' })
  @Post('containers')
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createContainerSchema)) body: CreateContainerInput) {
    return this.createContainer.execute(body);
  }

  @ApiOperation({ summary: 'Recreate a container with changed settings' })
  @Post('containers/recreate')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  recreate(@Body(zod(recreateContainerSchema)) body: RecreateContainerInput) {
    return this.recreateContainer.execute(body);
  }

  @ApiOperation({ summary: 'Run one shell command in a container' })
  @Post('containers/exec')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  exec(@Body(zod(execSchema)) body: z.infer<typeof execSchema>) {
    return this.execInContainer.execute(body);
  }

  @ApiOperation({ summary: 'Pull an image' })
  @Post('images/pull')
  @HttpCode(200)
  @RequirePermission('server:manage')
  pull(@Body(zod(imageSchema)) body: { image: string }) {
    return this.pullImage.execute(body.image);
  }

  @ApiOperation({ summary: 'Delete images' })
  @Post('images/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeImg(@Body(zod(removeImageSchema)) body: { id: string; force: boolean }) {
    return this.removeImage.execute(body.id, body.force);
  }

  @ApiOperation({ summary: 'Create a volume' })
  @Post('volumes')
  @RequirePermission('server:manage')
  volume(@Body(zod(volumeSchema)) body: { name: string }) {
    return this.createVolume.execute(body.name);
  }

  @ApiOperation({ summary: 'Delete a volume and its data' })
  @Post('volumes/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeVol(@Body(zod(volumeSchema)) body: { name: string }) {
    return this.removeVolume.execute(body.name);
  }

  @ApiOperation({ summary: 'Create a network' })
  @Post('networks')
  @RequirePermission('server:manage')
  network(@Body(zod(networkSchema)) body: { name: string; driver: string }) {
    return this.createNetwork.execute(body.name, body.driver);
  }

  @ApiOperation({ summary: 'Delete a network' })
  @Post('networks/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeNet(@Body(zod(volumeSchema)) body: { name: string }) {
    return this.removeNetwork.execute(body.name);
  }

  @ApiOperation({ summary: 'Deploy a stack (docker compose up -d)' })
  @Post('stacks')
  @RequirePermission('server:manage')
  @RequireStepUp()
  deploy(@Body(zod(deployStackSchema)) body: DeployStackInput) {
    if (body.source === 'template' && (!body.template || !body.basePort)) throw problem(400, 'INVALID_INPUT', 'Pick a template and a base port');
    return this.deployStack.execute(body);
  }

  @ApiOperation({ summary: 'Start, stop or restart a stack' })
  @Post('stacks/action')
  @HttpCode(200)
  @RequirePermission('server:operate')
  stack(@Body(zod(stackActionSchema)) body: z.infer<typeof stackActionSchema>) {
    // "down" removes containers: it goes through the step-up route below.
    if (body.action === 'down') throw problem(400, 'USE_DOWN_ROUTE', 'Use POST /server/docker/stacks/down');
    return this.stackAction.execute(body);
  }

  @ApiOperation({ summary: 'Take a stack down (docker compose down)' })
  @Post('stacks/down')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  down(@Body(zod(stackActionSchema.pick({ name: true }))) body: { name: string }) {
    return this.stackAction.execute({ name: body.name, action: 'down' });
  }
}
