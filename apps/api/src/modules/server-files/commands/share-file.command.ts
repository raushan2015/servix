// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { currentActor } from '../../../core/context/request-context.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { FileShares } from '../shared/file-shares.js';

/** POST /server/files/share — a download link anyone can open until it expires or is taken back (step-up, audited). */
@Injectable()
export class ShareFileCommand {
  constructor(
    private readonly host: HostActions,
    private readonly shares: FileShares,
  ) {}

  async execute(path: string, hours: number | null): Promise<{ url: string; expiresAt: string | null }> {
    // Must be a readable file right now.
    await this.host.agent.get(`/v1/files/stat?path=${encodeURIComponent(path)}`);
    const { token, expiresAt } = await this.shares.add(path, hours, currentActor().name);
    this.host.record('file.share', path, hours && hours > 0 ? `Shared ${path} (link expires in ${hours} h)` : `Shared ${path} (no expiry)`);
    return { url: `/api/v1/public/files/${token}`, expiresAt };
  }
}
