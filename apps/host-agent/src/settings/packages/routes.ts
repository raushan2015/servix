// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { changelog, cleanup, dryRun, installedPackages, installPackagesTask, previewRemove, removePackagesTask, searchPackages, upgradablePackages, upgradePackagesTask } from './actions.js';
import { packagesOverview } from './overview.js';
import { addKey, addPpa, addRepo, deleteKey, deleteRepo, getAutoUpdates, installUpdater, listKeys, listRepos, saveAutoUpdates, setRepoEnabled, updateRepo } from './repo-actions.js';

/** My Server › Settings › Packages & Updates (check/upgrade-all and tasks live in systemRoutes). */
export function packageRoutes(): Routes {
  return {
    'GET /v1/packages': () => packagesOverview(),
    'GET /v1/packages/search': ({ url }) => searchPackages(url.searchParams.get('q')),
    'GET /v1/packages/installed': () => installedPackages(),
    'GET /v1/packages/upgradable': () => upgradablePackages(),
    'GET /v1/packages/changelog': ({ url }) => changelog(url.searchParams.get('name')),
    'POST /v1/packages/install': ({ body }) => installPackagesTask(body),
    'POST /v1/packages/remove/preview': ({ body }) => previewRemove(body),
    'POST /v1/packages/remove': ({ body }) => removePackagesTask(body),
    'POST /v1/packages/upgrade': ({ body }) => upgradePackagesTask(body),
    'POST /v1/packages/dry-run': () => dryRun(),
    'POST /v1/packages/cleanup': ({ body }) => cleanup(body.what),

    'GET /v1/packages/repos': () => listRepos(),
    'POST /v1/packages/repos/add': ({ body }) => addRepo(body),
    'POST /v1/packages/repos/update': ({ body }) => updateRepo(body),
    'POST /v1/packages/repos/enabled': ({ body }) => setRepoEnabled(body),
    'POST /v1/packages/repos/delete': ({ body }) => deleteRepo(body),
    'POST /v1/packages/repos/ppa': ({ body }) => addPpa(body),
    'GET /v1/packages/keys': () => listKeys(),
    'POST /v1/packages/keys/add': ({ body }) => addKey(body),
    'POST /v1/packages/keys/delete': ({ body }) => deleteKey(body),

    'GET /v1/packages/auto': () => getAutoUpdates(),
    'POST /v1/packages/auto': ({ body }) => saveAutoUpdates(body),
    'POST /v1/packages/auto/install': () => installUpdater(),
  };
}
