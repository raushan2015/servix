// Author: RAUSHAN KUMAR CHAUDHARY
import { bad } from '../../http.js';
import { syncAutomationCrontab } from './crontab.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { ensureRunnerInstalled } from './runner-script.js';
import {
  MANIFEST_SCHEMA_VERSION,
  ensureAutomationLayout,
  readManifest,
  readVersionSource,
  stageImmutableVersion,
  writeManifest,
  type StoredAutomation,
} from './store.js';

export interface AutomationBackupBundle {
  format: 'servix-automation-backup-v1';
  schemaVersion: number;
  createdAt: string;
  automations: Array<{
    automation: StoredAutomation;
    versionSources: Record<string, string>;
  }>;
}

/**
 * Exports the authoritative host manifest and immutable version source files
 * (excluding raw secret values and large run logs) for durable backup/restore.
 */
export async function exportAutomationBackup(ops: AutomationHostOps = defaultHostOps): Promise<AutomationBackupBundle> {
  const manifest = await readManifest(ops);
  const automations: AutomationBackupBundle['automations'] = [];

  for (const a of manifest.automations) {
    const versionSources: Record<string, string> = {};
    for (const v of a.versions) {
      const src = await readVersionSource(a.id, v, ops);
      if (src !== null) versionSources[v.id] = src;
    }
    automations.push({ automation: a, versionSources });
  }

  return {
    format: 'servix-automation-backup-v1',
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    automations,
  };
}

/**
 * Restores automations from a backup bundle and reconciles root's crontab
 * atomically with zero duplicate entries. Rejects newer incompatible schemas
 * instead of silently corrupting host state.
 */
export async function restoreAutomationBackup(
  bundle: AutomationBackupBundle,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ restored: number; activeCronCount: number }> {
  if (!bundle || bundle.format !== 'servix-automation-backup-v1') {
    throw bad('INVALID_BACKUP', 'Unsupported automation backup format');
  }
  if (typeof bundle.schemaVersion === 'number' && bundle.schemaVersion > MANIFEST_SCHEMA_VERSION) {
    throw bad(
      'INCOMPATIBLE_BACKUP',
      `Backup schema v${bundle.schemaVersion} is newer than this Servix version (supports up to v${MANIFEST_SCHEMA_VERSION}). Upgrade Servix before restoring.`,
    );
  }

  await ensureAutomationLayout(ops);
  await ensureRunnerInstalled(ops);

  const restoredList: StoredAutomation[] = [];
  for (const entry of bundle.automations ?? []) {
    const a = entry.automation;
    const versions = [];
    for (const v of a.versions) {
      const src = entry.versionSources[v.id];
      if (typeof src !== 'string') continue;
      const staged = await stageImmutableVersion(
        {
          automationId: a.id,
          version: v.version,
          language: v.language,
          interpreter: v.interpreter,
          source: src,
          runAs: a.policy.runAs,
          authoredBy: v.authoredBy,
          authoredByName: v.authoredByName,
          note: v.note,
        },
        ops,
      );
      versions.push(staged);
    }
    if (!versions.length) continue;
    const current = versions.find((v) => v.id === a.currentVersionId) ?? versions[versions.length - 1]!;
    restoredList.push({
      ...a,
      currentVersionId: current.id,
      publishedVersion: current.version,
      versions,
    });
  }

  await writeManifest(
    { schemaVersion: MANIFEST_SCHEMA_VERSION, updatedAt: new Date().toISOString(), automations: restoredList },
    ops,
  );
  const { activeCount } = await syncAutomationCrontab(restoredList, { removeLegacyBlock: true }, ops);
  return { restored: restoredList.length, activeCronCount: activeCount };
}
