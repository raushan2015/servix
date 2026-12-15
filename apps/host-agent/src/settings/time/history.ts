// Author: RAUSHAN KUMAR CHAUDHARY
import { appendFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../../env.js';

export interface NtpSample {
  at: string;
  /** address → offset in ms (as the daemon reported at sample time). */
  offsets: Record<string, number | null>;
}

const FILE = () => join(env.stateDir, 'ntp-history.jsonl');
const DAY_MS = 24 * 60 * 60 * 1000;
let lastWrite = 0;

/** Append one sample of per-server offsets (at most once a minute, kept 24 h). */
export async function recordNtpSample(sample: NtpSample): Promise<void> {
  if (Date.parse(sample.at) - lastWrite < 60_000) return;
  lastWrite = Date.parse(sample.at);
  await mkdir(env.stateDir, { recursive: true });
  await appendFile(FILE(), `${JSON.stringify(sample)}\n`);
}

/** The last 24 hours of recorded samples (pruned as a side effect). */
export async function ntpHistory(): Promise<NtpSample[]> {
  let text = '';
  try {
    text = await readFile(FILE(), 'utf8');
  } catch {
    return [];
  }
  const cutoff = Date.now() - DAY_MS;
  const kept: NtpSample[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let s: NtpSample;
    try {
      s = JSON.parse(line) as NtpSample;
    } catch {
      continue;
    }
    if (Date.parse(s.at) >= cutoff) kept.push(s);
  }
  return kept.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
