// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { DownloadFileQuery } from './queries/download-file.query.js';
import { FileStatQuery } from './queries/file-stat.query.js';
import { FileStorageQuery } from './queries/file-storage.query.js';
import { ListFolderQuery } from './queries/list-folder.query.js';
import { ListRootsQuery } from './queries/list-roots.query.js';
import { ListVersionsQuery } from './queries/list-versions.query.js';
import { ReadFileQuery } from './queries/read-file.query.js';
import { SearchFilesQuery } from './queries/search-files.query.js';
import { ListFileSharesQuery } from './queries/list-file-shares.query.js';
import { SharedDownloadQuery } from './queries/shared-download.query.js';
import { CopyEntryCommand } from './commands/copy-entry.command.js';
import { CreateFileCommand } from './commands/create-file.command.js';
import { DeleteEntryCommand } from './commands/delete-entry.command.js';
import { MakeFolderCommand } from './commands/make-folder.command.js';
import { MoveEntryCommand } from './commands/move-entry.command.js';
import { RenameEntryCommand } from './commands/rename-entry.command.js';
import { RestoreVersionCommand } from './commands/restore-version.command.js';
import { RevokeFileShareCommand } from './commands/revoke-file-share.command.js';
import { RunHostCommandCommand } from './commands/run-host-command.command.js';
import { ShareFileCommand } from './commands/share-file.command.js';
import { UploadFileCommand } from './commands/upload-file.command.js';
import { WriteFileCommand } from './commands/write-file.command.js';
import { FileShares } from './shared/file-shares.js';
import { PublicFilesController } from './public-files.controller.js';
import { ServerFilesController } from './server-files.controller.js';

@Module({
  controllers: [ServerFilesController, PublicFilesController],
  providers: [
    DownloadFileQuery,
    FileStatQuery,
    FileStorageQuery,
    ListFolderQuery,
    ListRootsQuery,
    ListVersionsQuery,
    ReadFileQuery,
    SearchFilesQuery,
    SharedDownloadQuery,
    CopyEntryCommand,
    CreateFileCommand,
    DeleteEntryCommand,
    MakeFolderCommand,
    MoveEntryCommand,
    RenameEntryCommand,
    RestoreVersionCommand,
    RunHostCommandCommand,
    ShareFileCommand,
    UploadFileCommand,
    WriteFileCommand,
    FileShares,
    ListFileSharesQuery,
    RevokeFileShareCommand,
  ],
})
export class ServerFilesModule {}
