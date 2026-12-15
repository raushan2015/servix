// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { openSecret, sealSecret, storedSecretKey, type Prisma } from '@servix/database';
import { ENV, type Env } from '../../config/env.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * Settings of the whole install, entered in the panel (table server_setting): the mail server and the
 * panel's address. Read once at start and kept in memory — there is one API process — so
 * reading is free; whoever depends on a setting is told when it changes.
 */
@Injectable()
export class ServerSettings {
  private readonly rows = new Map<string, unknown>();
  private readonly listeners: ((key: string) => void | Promise<void>)[] = [];
  private readonly key: Buffer;
  private loading?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) env: Env,
  ) {
    this.key = storedSecretKey(env.BETTER_AUTH_SECRET);
  }

  /** The stored settings are in memory after this. */
  ready(): Promise<void> {
    this.loading ??= this.prisma.serverSetting.findMany().then((rows) => {
      for (const r of rows) this.rows.set(r.key, r.value);
    });
    return this.loading;
  }

  get<T>(key: string): T | undefined {
    return this.rows.get(key) as T | undefined;
  }

  /** null removes the setting: what the install's settings file says counts again. */
  async set(key: string, value: object | null): Promise<void> {
    await this.ready();
    if (value === null) {
      await this.prisma.serverSetting.deleteMany({ where: { key } });
      this.rows.delete(key);
    } else {
      const json = value as Prisma.InputJsonValue;
      await this.prisma.serverSetting.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
      this.rows.set(key, value);
    }
    for (const fn of this.listeners) await fn(key);
  }

  onChange(fn: (key: string) => void | Promise<void>) {
    this.listeners.push(fn);
  }

  seal(plain: string): string {
    return sealSecret(this.key, plain);
  }

  /** '' when the value cannot be opened (the install's secret was changed): the secret has to be entered again. */
  open(sealed: string): string {
    try {
      return sealed ? openSecret(this.key, sealed) : '';
    } catch {
      return '';
    }
  }
}

/** "••••••••••••abcd" for a stored secret; null for none. */
export const hintOf = (plain: string) => (plain ? `${'•'.repeat(12)}${plain.slice(-4)}` : null);
