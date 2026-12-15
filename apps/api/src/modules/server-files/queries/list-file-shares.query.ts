// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileShareLink } from '@servix/types';
import { FileShares } from '../shared/file-shares.js';

/** GET /server/files/shares — the download links that still work: which file, who made it, when it ends. Never the link itself. */
@Injectable()
export class ListFileSharesQuery {
  constructor(private readonly shares: FileShares) {}

  run(): Promise<FileShareLink[]> {
    return this.shares.list();
  }
}
