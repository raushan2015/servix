// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { openSecret, sealSecret, storedSecretKey } from '@servix/database';
import { ENV, type Env } from '../../config/env.js';

/**
 * AES-256-GCM for credentials kept in the database (see @servix/database stored-secret). The key is derived
 * from BETTER_AUTH_SECRET; rotating that secret requires re-entering the keys.
 */
@Injectable()
export class SecretBox {
  private readonly key: Buffer;

  constructor(@Inject(ENV) env: Env) {
    this.key = storedSecretKey(env.BETTER_AUTH_SECRET);
  }

  seal(plain: string): string {
    return sealSecret(this.key, plain);
  }

  open(sealed: string): string {
    return openSecret(this.key, sealed);
  }
}

/** "••••••••••••abcd" */
export const secretHint = (plain: string) => `${'•'.repeat(12)}${plain.slice(-4)}`;
