// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { isNewer } from '../src/modules/updates/shared/versions.js';
import { hostCompany, newCompany } from './client.js';

describe('check for updates', () => {
  it('a version is newer by its numbers, and nothing is newer than a copy without a version', () => {
    expect(isNewer('v1.0.263', 'v1.0.262')).toBe(true);
    expect(isNewer('v1.1.0', 'v1.0.999')).toBe(true);
    expect(isNewer('v1.0.10', 'v1.0.9')).toBe(true);
    expect(isNewer('v1.0.262', 'v1.0.262')).toBe(false);
    expect(isNewer('v1.0.261', 'v1.0.262')).toBe(false);
    expect(isNewer('v2.0.0', 'dev')).toBe(false);
    expect(isNewer('nonsense', 'v1.0.0')).toBe(false);
  });

  it('everyone signed in reads it; without an answer from GitHub Releases there is no update to show', async () => {
    const { client: c } = await newCompany();
    const s = (await c.get('/updates')).body;
    expect(s).toMatchObject({ latest: null, available: false, checkedAt: null });
    expect(typeof s.current).toBe('string');
    expect((await c.post('/updates/check')).body).toMatchObject({ available: false });
  });
});

describe('update from the panel', () => {
  const task = (log: string, state: 'running' | 'done' | 'failed' = 'running') => ({ id: 't', title: 'Servix update', state, log, exitCode: state === 'running' ? null : state === 'done' ? 0 : 1, startedAt: '2026-10-09T00:00:00.000Z', finishedAt: state === 'running' ? null : '2026-10-09T00:05:00.000Z' });
  const E = '\x1b';
  const say = (text: string, pct?: number) => `${E}[1;34m==>${E}[0m ${pct !== undefined ? `${E}[2m[${String(pct).padStart(3, ' ')}%]${E}[0m ` : ''}${text}\n`;

  it('the bar follows what the installer writes: its steps, and how much of the download is in', async () => {
    const { updateProgress, installerLines } = await import('../src/modules/updates/shared/update-progress.js');
    expect(updateProgress(null)).toMatchObject({ state: 'idle', percent: 0 });
    expect(updateProgress(task(''))).toMatchObject({ state: 'running', percent: 1, step: 'Starting the update' });
    let log = say('A new version is available: v1.0.315 → v1.0.316') + say('Downloading Servix', 2);
    expect(updateProgress(task(log))).toMatchObject({ percent: 5, step: 'Downloading Servix' });
    // curl draws its bar over and over on one line.
    log += '\r#####                 10.0%\r###########           50.0%';
    expect(updateProgress(task(log)).percent).toBe(31);
    expect(installerLines(log).at(-1)).toBe('###########           50.0%');
    log += '\r###################### 100.0%\n' + say('Unpacking', 20);
    expect(updateProgress(task(log))).toMatchObject({ percent: 58, step: 'Unpacking' });
    log += say('Installing Servix on Ubuntu 26.04.1 LTS (x64, systemd)', 27) + say('Installing system packages (Ubuntu 26.04.1 LTS, apt)', 33);
    expect(updateProgress(task(log))).toMatchObject({ percent: 68, step: 'Installing system packages (Ubuntu 26.04.1 LTS, apt)' });
    log += say('Checking for a newer Node.js 24', 50) + '\r###########           50.0%\r###################### 100.0%\n';
    expect(updateProgress(task(log))).toMatchObject({ percent: 73, step: 'Checking for a newer Node.js 24' });
    log += say('Keeping the settings in /etc/servix/servix.env', 58);
    expect(updateProgress(task(log))).toMatchObject({ percent: 74, step: 'Keeping the settings in /etc/servix/servix.env' });
    // Both a terminal line with its icon + bar and the plain file lines are understood.
    log += ' 💾  ━━━━━━━━────  60%  ==> Preparing the database\n';
    expect(updateProgress(task(log))).toMatchObject({ percent: 78, step: 'Preparing the database' });
    log += say('Keeping a copy of the database in /var/lib/servix/backups/servix-v1.0.315.pgdump', 70);
    expect(updateProgress(task(log))).toMatchObject({ percent: 81, step: 'Keeping a copy of the database in /var/lib/servix/backups/servix-v1.0.315.pgdump' });
    log += say('Updating the database', 84) + say('Registering the services (systemd)', 90) + say('Starting Servix', 91);
    expect(updateProgress(task(log))).toMatchObject({ state: 'running', percent: 94, step: 'Starting Servix' });
    expect(updateProgress(task(`${log}\n${E}[1;32mServix v1.0.316 is running.${E}[0m\n  Open:      http://10.10.70.13:3210\n`, 'done'))).toMatchObject({ state: 'done', percent: 100, step: 'Servix v1.0.316 is running.', finishedAt: '2026-10-09T00:05:00.000Z' });
    expect(updateProgress(task(`${say('Downloading Servix', 2)}${E}[1;31mError:${E}[0m The download is damaged (checksum mismatch). Run the installer again.\n`, 'failed'))).toMatchObject({ state: 'failed', percent: 5, step: 'The download is damaged (checksum mismatch). Run the installer again.' });
  });

  it('only the owner of the server may start it, with their password confirmed, and only when there is something newer', async () => {
    const { client: tenant } = await newCompany();
    expect((await tenant.get('/updates/install')).status).toBe(403);
    expect((await tenant.post('/updates/install')).status).toBe(403);
    const { client: owner, password } = await hostCompany();
    expect((await owner.get('/updates')).body.canInstall).toBe(false);
    expect((await owner.get('/updates/install')).body).toMatchObject({ state: 'idle', percent: 0 });
    expect((await owner.post('/updates/install')).body.code).toBe('STEP_UP_REQUIRED');
    expect((await owner.post('/me/step-up', { password })).status).toBe(200);
    expect((await owner.post('/updates/install')).body.code).toBe('UP_TO_DATE');
  });
});
