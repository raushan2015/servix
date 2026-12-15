// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { filePathSchema, hostExecSchema, moveSchema, renameSchema, restoreSchema, writeFileSchema } from '@servix/validation';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { RequireStepUp, StepUpService } from '../../core/auth/step-up.js';
import { currentContext } from '../../core/context/request-context.js';
import { problem } from '../../core/errors/problem.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { CopyEntryCommand } from './commands/copy-entry.command.js';
import { CreateFileCommand } from './commands/create-file.command.js';
import { DeleteEntryCommand } from './commands/delete-entry.command.js';
import { MakeFolderCommand } from './commands/make-folder.command.js';
import { MoveEntryCommand } from './commands/move-entry.command.js';
import { RenameEntryCommand } from './commands/rename-entry.command.js';
import { RevokeFileShareCommand } from './commands/revoke-file-share.command.js';
import { RestoreVersionCommand } from './commands/restore-version.command.js';
import { RunHostCommandCommand } from './commands/run-host-command.command.js';
import { ShareFileCommand } from './commands/share-file.command.js';
import { UploadFileCommand } from './commands/upload-file.command.js';
import { WriteFileCommand } from './commands/write-file.command.js';
import { DownloadFileQuery } from './queries/download-file.query.js';
import { FileStatQuery } from './queries/file-stat.query.js';
import { FileStorageQuery } from './queries/file-storage.query.js';
import { ListFileSharesQuery } from './queries/list-file-shares.query.js';
import { ListFolderQuery } from './queries/list-folder.query.js';
import { ListRootsQuery } from './queries/list-roots.query.js';
import { ListVersionsQuery } from './queries/list-versions.query.js';
import { ReadFileQuery } from './queries/read-file.query.js';
import { SearchFilesQuery } from './queries/search-files.query.js';

const path = z.string().startsWith('/').max(4096).meta({ example: '/srv/data' });
const pathQuery = z.object({ path });
const searchQuery = z.object({ path, q: z.string().trim().min(2).max(100) });
const downloadQuery = z.object({ path, inline: z.enum(['0', '1']).default('0') });
const uploadQuery = z.object({ dir: path, name: z.string().min(1).max(255), overwrite: z.enum(['0', '1']).default('0') });
const MAX_UPLOAD = 4 * 1024 ** 3;

/** My Server › Files. Reads: server:read. Changes: server:manage (owner); overwrite/delete/restore/share/commands need step-up. */
@ApiTags('Files')
@Controller('server/files')
export class ServerFilesController {
  constructor(
    private readonly rootsQuery: ListRootsQuery,
    private readonly listQuery: ListFolderQuery,
    private readonly statQuery: FileStatQuery,
    private readonly readQuery: ReadFileQuery,
    private readonly storageQuery: FileStorageQuery,
    private readonly searchQuery: SearchFilesQuery,
    private readonly versionsQuery: ListVersionsQuery,
    private readonly downloadQuery: DownloadFileQuery,
    private readonly writeFile: WriteFileCommand,
    private readonly uploadFile: UploadFileCommand,
    private readonly makeFolder: MakeFolderCommand,
    private readonly createFile: CreateFileCommand,
    private readonly renameEntry: RenameEntryCommand,
    private readonly moveEntry: MoveEntryCommand,
    private readonly copyEntry: CopyEntryCommand,
    private readonly deleteEntry: DeleteEntryCommand,
    private readonly restoreVersion: RestoreVersionCommand,
    private readonly hostCommand: RunHostCommandCommand,
    private readonly share: ShareFileCommand,
    private readonly shares: ListFileSharesQuery,
    private readonly revokeShare: RevokeFileShareCommand,
    private readonly stepUp: StepUpService,
  ) {}

  @ApiOperation({ summary: 'List the folders the file manager may reach' })
  @Get('roots')
  @RequirePermission('server:read')
  roots() {
    return this.rootsQuery.run();
  }

  @ApiOperation({ summary: 'List a folder' })
  @Get('list')
  @RequirePermission('server:read')
  list(@Query(zod(pathQuery)) q: { path: string }) {
    return this.listQuery.run(q.path);
  }

  @ApiOperation({ summary: 'Get a file\'s details: owner, permissions, size' })
  @Get('stat')
  @RequirePermission('server:read')
  stat(@Query(zod(pathQuery)) q: { path: string }) {
    return this.statQuery.run(q.path);
  }

  @ApiOperation({ summary: 'Read a text file (up to 2 MB)' })
  @Get('read')
  @RequirePermission('server:read')
  read(@Query(zod(pathQuery)) q: { path: string }) {
    return this.readQuery.run(q.path);
  }

  @ApiOperation({ summary: 'Get the filesystem a folder is on' })
  @Get('storage')
  @RequirePermission('server:read')
  storage(@Query(zod(pathQuery)) q: { path: string }) {
    return this.storageQuery.run(q.path);
  }

  @ApiOperation({ summary: 'Search for files by name below a folder' })
  @Get('search')
  @RequirePermission('server:read')
  search(@Query(zod(searchQuery)) q: { path: string; q: string }) {
    return this.searchQuery.run(q.path, q.q);
  }

  @ApiOperation({ summary: 'List the versions kept of a file' })
  @Get('versions')
  @RequirePermission('server:read')
  versions(@Query(zod(pathQuery)) q: { path: string }) {
    return this.versionsQuery.run(q.path);
  }

  @ApiOperation({ summary: 'Download a file' })
  @ApiOkResponse({ description: "The file, with its own type; as an attachment, or shown in the browser with inline=1", content: { '*/*': { schema: { type: 'string', format: 'binary' } } } })
  @Get('download')
  @RequirePermission('server:read')
  download(@Query(zod(downloadQuery)) q: { path: string; inline: '0' | '1' }, @Res() res: Response) {
    return this.downloadQuery.run(q.path, q.inline === '1', res);
  }

  @ApiOperation({ summary: 'Save a text file (the previous content is kept)' })
  @Post('write')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  write(@Body(zod(writeFileSchema)) body: z.infer<typeof writeFileSchema>) {
    return this.writeFile.execute(body);
  }

  @ApiOperation({ summary: 'Upload a file' })
  @Put('upload')
  @RequirePermission('server:manage')
  async upload(@Query(zod(uploadQuery)) q: { dir: string; name: string; overwrite: '0' | '1' }, @Req() req: Request) {
    if (Number(req.headers['content-length'] ?? 0) > MAX_UPLOAD) throw problem(413, 'TOO_LARGE', 'Files up to 4 GB can be uploaded here');
    if (q.overwrite === '1' && !(await this.stepUp.until(currentContext().sessionId))) throw problem(403, 'STEP_UP_REQUIRED', 'Replacing a file needs your password');
    return this.uploadFile.execute(req, q.dir, q.name, q.overwrite === '1');
  }

  @ApiOperation({ summary: 'Create a folder' })
  @Post('mkdir')
  @HttpCode(200)
  @RequirePermission('server:manage')
  mkdir(@Body(zod(filePathSchema)) body: { path: string }) {
    return this.makeFolder.execute(body.path);
  }

  @ApiOperation({ summary: 'Create an empty file' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  create(@Body(zod(filePathSchema)) body: { path: string }) {
    return this.createFile.execute(body.path);
  }

  @ApiOperation({ summary: 'Rename a file or folder' })
  @Post('rename')
  @HttpCode(200)
  @RequirePermission('server:manage')
  rename(@Body(zod(renameSchema)) body: { path: string; name: string }) {
    return this.renameEntry.execute(body.path, body.name);
  }

  @ApiOperation({ summary: 'Move files or folders' })
  @Post('move')
  @HttpCode(200)
  @RequirePermission('server:manage')
  move(@Body(zod(moveSchema)) body: { path: string; to: string }) {
    return this.moveEntry.execute(body.path, body.to);
  }

  @ApiOperation({ summary: 'Copy files or folders' })
  @Post('copy')
  @HttpCode(200)
  @RequirePermission('server:manage')
  copy(@Body(zod(moveSchema)) body: { path: string; to: string }) {
    return this.copyEntry.execute(body.path, body.to);
  }

  @ApiOperation({ summary: 'Delete files or folders (a version is kept)' })
  @Post('delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(filePathSchema)) body: { path: string }) {
    return this.deleteEntry.execute(body.path);
  }

  @ApiOperation({ summary: 'Restore a kept version of a file' })
  @Post('restore')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  restore(@Body(zod(restoreSchema)) body: { path: string; version: string }) {
    return this.restoreVersion.execute(body.path, body.version);
  }

  @ApiOperation({ summary: 'Run one shell command on the server, in a folder' })
  @Post('exec')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  exec(@Body(zod(hostExecSchema)) body: { command: string; cwd: string }) {
    return this.hostCommand.execute(body.command, body.cwd);
  }

  @ApiOperation({ summary: 'Make a download link for a file' })
  @Post('share')
  @RequirePermission('server:manage')
  @RequireStepUp()
  shareFile(@Body(zod(z.object({ path, hours: z.number().int().min(0).max(8760).nullable().default(24) }))) body: { path: string; hours: number | null }) {
    return this.share.execute(body.path, body.hours);
  }

  /** The links that still work. They lead to files of the whole server, so the list is the administrators'. */
  @ApiOperation({ summary: 'List the download links that still work' })
  @Get('shares')
  @RequirePermission('server:manage')
  listShares() {
    return this.shares.run();
  }

  @ApiOperation({ summary: 'Revoke a download link' })
  @Post('shares/revoke')
  @HttpCode(200)
  @RequirePermission('server:manage')
  revokeShareLink(@Body(zod(z.object({ id: z.string().regex(/^[0-9a-f]{16}$/).meta({ example: '3f9a1c7e5b2d8a40' }) }))) body: { id: string }) {
    return this.revokeShare.execute(body.id);
  }
}
