// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { EncryptionOverview, HostTask } from '@servix/types';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { HostActions } from '../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../core/host-agent/host-agent.client.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';

const device = z.string().trim().regex(/^\/dev\/[A-Za-z0-9._/-]+$/).max(80).meta({ example: '/dev/sdb1' });
const passphrase = z.string().min(8, 'At least 8 characters').max(512).regex(/^[^\r\n\0]*$/, 'One line').meta({ example: 'correct horse battery staple' });
const createSchema = z.object({
  device,
  passphrase,
  fsType: z.enum(['ext4', 'xfs', 'btrfs']).default('ext4'),
  label: z.string().trim().regex(/^[A-Za-z0-9._-]{0,16}$/, 'Letters, digits, . _ - (max 16)').meta({ example: 'backup' }).optional(),
  mountPoint: z.string().trim().max(300).regex(/^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/, 'A folder under /mnt, /media or /srv').meta({ example: '/mnt/secure' }).optional(),
  autoUnlock: z.boolean().default(false),
});
const deviceSchema = z.object({ device });
const unlockSchema = z.object({ device, passphrase });
const autoSchema = z.object({ device, on: z.boolean(), passphrase: passphrase.optional() }).refine((b) => !b.on || !!b.passphrase, { message: 'The passphrase is needed to add a key file', path: ['passphrase'] });
const changeSchema = z.object({ device, current: passphrase, next: passphrase });

/**
 * LUKS-encrypted drives (Storage › Encrypted drives). Reads: server:read.
 * Passphrases pass through to the host agent and are never written to the
 * activity log. Erasing drives and changing who can open them: step-up.
 */
@ApiTags('Storage')
@Controller('server/storage/encrypted')
export class ServerEncryptionController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: 'List encrypted volumes' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.agent.get<EncryptionOverview>('/v1/storage/encrypted', 90_000);
  }

  @ApiOperation({ summary: 'Install the encryption tools' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.host.run<HostTask>('storage.encryption.install', 'cryptsetup', 'Started installing drive encryption (cryptsetup)', '/v1/storage/encrypted/install', {}, 60_000);
  }

  // Erases the drive: step-up.
  @ApiOperation({ summary: 'Encrypt a partition or drive' })
  @Post('create')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  create(@Body(zod(createSchema)) body: z.infer<typeof createSchema>) {
    return this.host.run<{ device: string; mountPoint: string }>('storage.encryption.create', body.device, `Encrypted ${body.device} (${body.fsType}${body.autoUnlock ? ', unlocked at start-up' : ''})`, '/v1/storage/encrypted/create', body, 15 * 60_000);
  }

  // The passphrase is the proof here.
  @ApiOperation({ summary: 'Unlock an encrypted volume' })
  @Post('unlock')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unlock(@Body(zod(unlockSchema)) body: z.infer<typeof unlockSchema>) {
    return this.host.run<{ mountPoint: string | null }>('storage.encryption.unlock', body.device, `Unlocked the encrypted drive ${body.device}`, '/v1/storage/encrypted/unlock', body, 4 * 60_000);
  }

  @ApiOperation({ summary: 'Lock an encrypted volume' })
  @Post('lock')
  @HttpCode(200)
  @RequirePermission('server:manage')
  lock(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run<{ ok: true }>('storage.encryption.lock', body.device, `Locked the encrypted drive ${body.device}`, '/v1/storage/encrypted/lock', body, 3 * 60_000);
  }

  @ApiOperation({ summary: 'Unlock an encrypted volume at every boot, or not' })
  @Post('auto-unlock')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  autoUnlock(@Body(zod(autoSchema)) body: z.infer<typeof autoSchema>) {
    return this.host.run<{ ok: true }>('storage.encryption.auto-unlock', body.device, `${body.on ? 'Turned on' : 'Turned off'} unlocking ${body.device} at start-up`, '/v1/storage/encrypted/auto-unlock', body, 4 * 60_000);
  }

  @ApiOperation({ summary: 'Change an encrypted volume\'s passphrase' })
  @Post('passphrase')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  passphrase(@Body(zod(changeSchema)) body: z.infer<typeof changeSchema>) {
    return this.host.run<{ ok: true }>('storage.encryption.passphrase', body.device, `Changed the passphrase of ${body.device}`, '/v1/storage/encrypted/passphrase', body, 5 * 60_000);
  }

  @ApiOperation({ summary: 'Erase an encrypted volume' })
  @Post('erase')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  erase(@Body(zod(deviceSchema)) body: z.infer<typeof deviceSchema>) {
    return this.host.run<{ ok: true }>('storage.encryption.erase', body.device, `Erased the encrypted drive ${body.device}`, '/v1/storage/encrypted/erase', body, 5 * 60_000);
  }
}
