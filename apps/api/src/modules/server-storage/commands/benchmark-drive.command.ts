// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BenchmarkResult } from '@servix/types';
import type { storageDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/benchmark — sequential read/write speed. */
@Injectable()
export class BenchmarkDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storageDiskSchema>): Promise<BenchmarkResult> {
    return this.host.run<BenchmarkResult>('storage.benchmark', input.disk, `Benchmarked ${input.disk}`, '/v1/storage/benchmark', input, 300_000);
  }
}
