// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/**
 * My Server › Settings › Packages & Updates. The shape of each request; the host agent checks the values (package
 * names, repository URLs, keys) and says what is wrong, so unknown fields pass on to it unchanged.
 */
const pkg = z.string().meta({ example: 'htop' });

export const packageSearchQuery = z.object({
  q: z.string().trim().regex(/^[A-Za-z0-9+._-]{2,64}$/, 'Search for 2–64 letters, digits or + . _ -').meta({ example: 'htop' }),
});
export const packageChangelogQuery = z.object({ name: z.string().min(1).meta({ example: 'htop' }) });
const names = z.union([pkg, z.array(pkg).max(50)]).describe('One package name, or a list of up to 50');

export const packageNamesSchema = z.looseObject({ names: names.meta({ example: ['htop', 'curl'] }) });
export const packageRemoveSchema = z.looseObject({ names: names.meta({ example: ['htop'] }), purge: z.boolean().optional().describe('Also delete their configuration') });
export const packageUpgradeSchema = z.looseObject({ names: names.nullable().optional().describe('Packages to upgrade; none or an empty list upgrades everything') });
export const packageCleanupSchema = z.looseObject({ what: z.enum(['cache', 'old', 'unused']).describe('cache: downloaded packages; old: old kernels or versions; unused: dependencies nothing needs') });

const words = z.union([z.array(z.string()), z.string()]).optional().describe("A list, or one text separated by spaces or commas");
export const repoInputSchema = z.looseObject({
  url: z.string().meta({ example: 'https://download.docker.com/linux/ubuntu' }),
  name: z.string().optional().meta({ example: 'Docker' }),
  type: z.string().optional().describe('apt: deb (the default) or deb-src'),
  suites: words.meta({ example: ['noble'] }),
  components: words.meta({ example: ['stable'] }),
  key: z.string().optional().describe('The signing key: a key file path or an https URL').meta({ example: 'https://download.docker.com/linux/ubuntu/gpg' }),
});
const repoId = z.string().describe('The repository id from the list: its file and entry').meta({ example: '/etc/apt/sources.list.d/docker.list#0' });
export const repoUpdateSchema = repoInputSchema.extend({ id: repoId });
export const repoIdSchema = z.looseObject({ id: repoId });
export const repoEnabledSchema = z.looseObject({ id: repoId, enabled: z.boolean() });
export const ppaSchema = z.looseObject({ ppa: z.string().meta({ example: 'ppa:deadsnakes/ppa' }) });
export const repoKeyAddSchema = z.looseObject({
  name: z.string().optional().meta({ example: 'docker' }),
  text: z.string().optional().describe('An ASCII-armored PGP public key (-----BEGIN PGP PUBLIC KEY BLOCK-----)'),
  url: z.string().optional().describe('Or where to download it').meta({ example: 'https://download.docker.com/linux/ubuntu/gpg' }),
});
export const repoKeyIdSchema = z.looseObject({ id: z.string().meta({ example: '/etc/apt/keyrings/docker.gpg' }) });

/** Every field optional: what this host's updater does not support is kept as it is. */
export const autoUpdatesSchema = z.looseObject({
  enabled: z.boolean().optional(),
  security: z.boolean().optional(),
  regular: z.boolean().optional(),
  kernel: z.boolean().optional(),
  removeUnused: z.boolean().optional(),
  download: z.boolean().optional(),
  schedule: z.enum(['daily', 'weekly']).optional(),
  time: z.string().optional().describe('Local time, HH:MM').meta({ example: '03:00' }),
  onBattery: z.enum(['run', 'skip']).optional(),
  notify: z.boolean().optional(),
});
