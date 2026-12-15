// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import type { JobCategory } from '@servix/types';
import { hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';

/**
 * Servix's scheduled jobs live on the host (root-only folder): the job list,
 * one script per job, the run wrapper and the run history. Cron only sees
 * "<dir>/run <id>" lines, so a job's command never sits in a crontab.
 */
export const JOBS_DIR = '/var/lib/servix/cron';
export const RUNNER = `${JOBS_DIR}/run`;

export interface StoredJob {
  id: string;
  name: string;
  description: string;
  command: string;
  schedule: string;
  category: JobCategory;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

/** POSIX sh (bash, dash, busybox): runs one job and records start, end, exit code and output. */
const RUNNER_SCRIPT = `#!/bin/sh
# Servix scheduled-job runner (My Server > Settings > Scheduled Jobs).
# Usage: run <job-id> [cron|manual]. Records every run so the page can show its history.
D=${JOBS_DIR}
id="$1"; trigger="\${2:-cron}"
case "$id" in ""|*[!a-z0-9]*) exit 64;; esac
job="$D/jobs/$id.sh"
[ -f "$job" ] || exit 66
mkdir -p "$D/runs/$id"
run="$(date +%s)-$$"
echo "S $id $run $trigger" >> "$D/history.log"
/bin/sh "$job" > "$D/runs/$id/$run.log" 2>&1 < /dev/null
code=$?
echo "E $id $run $(date +%s) $code" >> "$D/history.log"
# Keep the newest 50 outputs per job and the last 10000 history lines.
ls -1t "$D/runs/$id" 2>/dev/null | tail -n +51 | while read -r f; do rm -f "$D/runs/$id/$f"; done
if [ "$(wc -l < "$D/history.log")" -gt 20000 ]; then tail -n 10000 "$D/history.log" > "$D/history.tmp" && mv "$D/history.tmp" "$D/history.log"; fi
exit $code
`;

export const newJobId = () => randomBytes(6).toString('hex');

export async function readJobs(): Promise<StoredJob[]> {
  const t = await hostRead(`${JOBS_DIR}/jobs.json`);
  if (!t) return [];
  try {
    const v = JSON.parse(t) as { jobs?: StoredJob[] };
    return Array.isArray(v.jobs) ? v.jobs.filter((j) => /^[a-z0-9]{6,32}$/.test(j.id)) : [];
  } catch {
    return [];
  }
}

/** Write the list and every job's script; remove scripts of deleted jobs. */
export async function writeJobs(jobs: StoredJob[]): Promise<void> {
  await hostCmdOk(['sh', '-c', `mkdir -p "$1/jobs" "$1/runs" && chmod 700 "$1"`, 'sh', JOBS_DIR]);
  if ((await hostRead(RUNNER)) !== RUNNER_SCRIPT) await hostWrite(RUNNER, RUNNER_SCRIPT, '700');
  for (const j of jobs) await hostWrite(`${JOBS_DIR}/jobs/${j.id}.sh`, `#!/bin/sh\n# ${j.name.replace(/\n/g, ' ')}\n${j.command}\n`, '700');
  const keep = new Set(jobs.map((j) => `${j.id}.sh`));
  await hostCmdOk(['sh', '-c', 'cd "$1/jobs" && for f in *.sh; do [ -f "$f" ] || continue; case " $2 " in *" $f "*) ;; *) rm -f "$f";; esac; done', 'sh', JOBS_DIR, [...keep].join(' ')]);
  await hostWrite(`${JOBS_DIR}/jobs.json`, `${JSON.stringify({ version: 1, jobs }, null, 2)}\n`, '600');
}
