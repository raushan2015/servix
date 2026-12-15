// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { notFound } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { FileShares } from '../shared/file-shares.js';

/** POST /server/files/shares/revoke — take a download link back before it ends: from now on it answers "not found" (audited). */
@Injectable()
export class RevokeFileShareCommand {
  constructor(
    private readonly shares: FileShares,
    private readonly host: HostActions,
  ) {}

  async execute(id: string): Promise<{ ok: true }> {
    const path = await this.shares.revoke(id);
    if (path === null) throw notFound('Link');
    this.host.record('file.unshare', path, `Took back the download link of ${path}`);
    return { ok: true };
  }
}
