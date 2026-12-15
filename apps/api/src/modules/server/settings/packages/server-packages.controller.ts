// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { autoUpdatesSchema, packageChangelogQuery, packageCleanupSchema, packageNamesSchema, packageRemoveSchema, packageSearchQuery, packageUpgradeSchema, ppaSchema, repoEnabledSchema, repoIdSchema, repoInputSchema, repoKeyAddSchema, repoKeyIdSchema, repoUpdateSchema } from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { CheckUpdatesCommand } from './commands/check-updates.command.js';
import { StartUpgradeCommand } from './commands/start-upgrade.command.js';
import { HostTaskQuery } from './queries/host-task.query.js';

import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';

type Json = Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string').join(', ').slice(0, 200);
const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');

/**
 * Packages & Updates for whichever package manager the host has (apt, dnf, yum,
 * zypper, pacman, apk). Reads: server:read. Changes: server:manage, recorded in
 * the audit log; installing, removing, upgrading and repository or key changes
 * also need step-up. The host agent validates names and refuses to remove
 * packages the server or Servix depend on.
 */
@ApiTags('Server Settings › Packages & Updates')
@Controller('server')
export class ServerPackagesController {
  constructor(
    private readonly taskQ: HostTaskQuery,
    private readonly checkCmd: CheckUpdatesCommand,
    private readonly upgradeCmd: StartUpgradeCommand,
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'Get the progress and log of a background task' })
  @Get('tasks/:id')
  @RequirePermission('server:read')
  task(@Param('id', zod(z.uuid())) id: string) {
    return this.taskQ.run(id);
  }

  @ApiOperation({ summary: 'Get the package overview' })
  @Get('packages')
  @RequirePermission('server:read')
  overview() {
    return this.agent.get('/v1/packages');
  }

  /** Automatic updates state (unattended-upgrades / dnf-automatic / cron). */
  @ApiOperation({ summary: 'Get the automatic update settings' })
  @Get('packages/auto')
  @RequirePermission('server:read')
  autoUpdates() {
    return this.agent.get('/v1/packages/auto');
  }

  @ApiOperation({ summary: 'Save the automatic update settings' })
  @Post('packages/auto')
  @HttpCode(200)
  @RequirePermission('server:manage')
  saveAutoUpdates(@Body(zod(autoUpdatesSchema)) body: Record<string, unknown>) {
    return this.host.run('packages.auto', 'packages', 'Changed automatic updates', '/v1/packages/auto', body);
  }

  @ApiOperation({ summary: 'Install the automatic updater' })
  @Post('packages/auto/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  installAutoUpdater() {
    return this.host.run('packages.auto.install', 'packages', 'Started installing automatic updates', '/v1/packages/auto/install', {});
  }

  @ApiOperation({ summary: 'Look for updates' })
  @Post('updates/check')
  @HttpCode(200)
  @RequirePermission('server:manage')
  check() {
    return this.checkCmd.execute();
  }

  @ApiOperation({ summary: 'Upgrade every package in the background' })
  @Post('updates/upgrade')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  upgrade() {
    return this.upgradeCmd.execute();
  }

  // ── Packages ────────────────────────────────────────────────────────────
  @ApiOperation({ summary: 'Search packages' })
  @Get('packages/search')
  @RequirePermission('server:read')
  search(@Query(zod(packageSearchQuery)) { q }: z.infer<typeof packageSearchQuery>) {
    return this.agent.get(`/v1/packages/search?q=${encodeURIComponent(q)}`, 120_000);
  }

  @ApiOperation({ summary: 'List installed packages' })
  @Get('packages/installed')
  @RequirePermission('server:read')
  installed() {
    return this.agent.get('/v1/packages/installed', 60_000);
  }

  @ApiOperation({ summary: 'List packages that can be upgraded' })
  @Get('packages/upgradable')
  @RequirePermission('server:read')
  upgradable() {
    return this.agent.get('/v1/packages/upgradable', 120_000);
  }

  @ApiOperation({ summary: 'Get a package\'s changelog' })
  @Get('packages/changelog')
  @RequirePermission('server:read')
  changelog(@Query(zod(packageChangelogQuery)) { name }: z.infer<typeof packageChangelogQuery>) {
    return this.agent.get(`/v1/packages/changelog?name=${encodeURIComponent(name)}`, 130_000);
  }

  @ApiOperation({ summary: 'Install packages' })
  @Post('packages/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install(@Body(zod(packageNamesSchema)) body: Json) {
    return this.host.run('packages.install', 'packages', `Started installing ${list(body.names)}`, '/v1/packages/install', body);
  }

  @ApiOperation({ summary: 'Preview what removing packages would take with them' })
  @Post('packages/remove/preview')
  @HttpCode(200)
  @RequirePermission('server:manage')
  previewRemove(@Body(zod(packageRemoveSchema)) body: Json) {
    return this.agent.post('/v1/packages/remove/preview', body, 130_000);
  }

  @ApiOperation({ summary: 'Remove packages' })
  @Post('packages/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(packageRemoveSchema)) body: Json) {
    return this.host.run('packages.remove', 'packages', `Started removing ${list(body.names)}${body.purge === true ? ' (with configuration)' : ''}`, '/v1/packages/remove', body, 150_000);
  }

  @ApiOperation({ summary: 'Upgrade some packages' })
  @Post('packages/upgrade')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  upgradeSome(@Body(zod(packageUpgradeSchema)) body: Json) {
    return this.host.run('packages.upgrade', 'packages', `Started upgrading ${list(body.names) || 'all packages'}`, '/v1/packages/upgrade', body);
  }

  @ApiOperation({ summary: 'Preview a package change' })
  @Post('packages/dry-run')
  @HttpCode(200)
  @RequirePermission('server:read')
  dryRun() {
    return this.agent.post('/v1/packages/dry-run', {}, 200_000);
  }

  @ApiOperation({ summary: 'Clean up the package cache and unused packages' })
  @Post('packages/cleanup')
  @HttpCode(200)
  @RequirePermission('server:manage')
  cleanup(@Body(zod(packageCleanupSchema)) body: Json) {
    return this.host.run('packages.cleanup', 'packages', `Started package cleanup (${text(body.what)})`, '/v1/packages/cleanup', body);
  }

  // ── Repositories and signing keys ───────────────────────────────────────
  @ApiOperation({ summary: 'List package repositories' })
  @Get('packages/repos')
  @RequirePermission('server:read')
  repos() {
    return this.agent.get('/v1/packages/repos', 30_000);
  }

  @ApiOperation({ summary: 'Add a package repository' })
  @Post('packages/repos/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addRepo(@Body(zod(repoInputSchema)) body: Json) {
    return this.host.run('packages.repo.add', text(body.url), `Added package repository ${text(body.url)}`, '/v1/packages/repos/add', body);
  }

  @ApiOperation({ summary: 'Update a package repository' })
  @Post('packages/repos/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateRepo(@Body(zod(repoUpdateSchema)) body: Json) {
    return this.host.run('packages.repo.update', text(body.url), `Changed package repository ${text(body.url)}`, '/v1/packages/repos/update', body);
  }

  @ApiOperation({ summary: 'Enable or disable a package repository' })
  @Post('packages/repos/enabled')
  @HttpCode(200)
  @RequirePermission('server:manage')
  setRepoEnabled(@Body(zod(repoEnabledSchema)) body: Json) {
    return this.host.run('packages.repo.enabled', text(body.id), `${body.enabled === true ? 'Enabled' : 'Disabled'} a package repository`, '/v1/packages/repos/enabled', body);
  }

  @ApiOperation({ summary: 'Delete a package repository' })
  @Post('packages/repos/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteRepo(@Body(zod(repoIdSchema)) body: Json) {
    return this.host.run('packages.repo.delete', text(body.id), 'Removed a package repository', '/v1/packages/repos/delete', body);
  }

  @ApiOperation({ summary: 'Add a PPA' })
  @Post('packages/repos/ppa')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addPpa(@Body(zod(ppaSchema)) body: Json) {
    return this.host.run('packages.repo.ppa', text(body.ppa), `Started adding ppa:${text(body.ppa).replace(/^ppa:/, '')}`, '/v1/packages/repos/ppa', body);
  }

  @ApiOperation({ summary: 'List repository signing keys' })
  @Get('packages/keys')
  @RequirePermission('server:read')
  keys() {
    return this.agent.get('/v1/packages/keys', 60_000);
  }

  @ApiOperation({ summary: 'Add a repository signing key' })
  @Post('packages/keys/add')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addKey(@Body(zod(repoKeyAddSchema)) body: Json) {
    return this.host.run('packages.key.add', text(body.name) || 'key', 'Trusted a new repository signing key', '/v1/packages/keys/add', body, 90_000);
  }

  @ApiOperation({ summary: 'Delete a repository signing key' })
  @Post('packages/keys/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteKey(@Body(zod(repoKeyIdSchema)) body: Json) {
    return this.host.run('packages.key.delete', text(body.id), 'Removed a repository signing key', '/v1/packages/keys/delete', body, 90_000);
  }
}
