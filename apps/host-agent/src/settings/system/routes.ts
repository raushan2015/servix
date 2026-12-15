// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { backupConfigFile, deleteConfigFile, listConfigDir, readConfigBackup, readConfigFile, restoreConfigFile, searchConfigFiles, setConfigFileMode, writeConfigFile } from '../config-files/ops.js';
import { configBackups } from '../backup/real.js';
import { checkUpdates, startUpgrade } from '../packages/updates.js';
import { hostTask } from '../tasks.js';
import { setNtpEnabled, setNtpServers, syncNow } from '../time/ntp.js';
import { timeSettings } from '../time/status.js';
import { listTimeZones, setTimeZone } from '../time/timezone.js';
import { environmentSettings, setEnvironment } from './environment.js';
import { setDomain, setHostname, setPromptHostname } from './identity.js';
import { systemInfo } from './info.js';
import { localeSettings, setConsoleFont, setKeyboard, setLocaleVars, setUtf8 } from './locale.js';
import { shutdown } from './power.js';
import { systemReport } from './report.js';

/** My Server › Settings › System (+ time, system files, updates and tasks shared with later pages). */
export function systemRoutes(): Routes {
  return {
    'GET /v1/system': () => systemInfo(),
    'GET /v1/system/report': () => systemReport(),
    'POST /v1/system/hostname': ({ body }) => setHostname(body.hostname),
    'POST /v1/system/domain': ({ body }) => setDomain(body.domain),
    'POST /v1/system/prompt': ({ body }) => setPromptHostname(body.show),
    'POST /v1/system/shutdown': () => shutdown(),

    'GET /v1/time': () => timeSettings(),
    'GET /v1/time/zones': () => listTimeZones(),
    'POST /v1/time/zone': ({ body }) => setTimeZone(body.timeZone),
    'POST /v1/time/ntp': ({ body }) => setNtpEnabled(body.enabled),
    'POST /v1/time/servers': ({ body }) => setNtpServers(body.servers),
    'POST /v1/time/sync': () => syncNow(),

    'GET /v1/locale': () => localeSettings(),
    'POST /v1/locale': ({ body }) => setLocaleVars(body),
    'POST /v1/locale/utf8': ({ body }) => setUtf8(body.on),
    'POST /v1/locale/keyboard': ({ body }) => setKeyboard(body.layout),
    'POST /v1/locale/font': ({ body }) => setConsoleFont(body.font),

    'GET /v1/environment': () => environmentSettings(),
    'POST /v1/environment': ({ body }) => setEnvironment(body.vars),

    'GET /v1/config-files/read': ({ url }) => readConfigFile(url.searchParams.get('path')),
    'GET /v1/config-files/list': ({ url }) => listConfigDir(url.searchParams.get('path')),
    'GET /v1/config-files/backups': () => configBackups(),
    'POST /v1/config-files/write': ({ body }) => writeConfigFile(body),
    'POST /v1/config-files/restore': ({ body }) => restoreConfigFile(body.path),
    'GET /v1/config-files/backup': ({ url }) => readConfigBackup(url.searchParams.get('path')),
    'GET /v1/config-files/search': ({ url }) => searchConfigFiles(url.searchParams.get('q')),
    'POST /v1/config-files/backup': ({ body }) => backupConfigFile(body.path),
    'POST /v1/config-files/delete': ({ body }) => deleteConfigFile(body.path),
    'POST /v1/config-files/mode': ({ body }) => setConfigFileMode(body),

    'POST /v1/updates/check': () => checkUpdates(),
    'POST /v1/updates/upgrade': () => startUpgrade(),
    'GET /v1/tasks': async ({ url }) => hostTask(url.searchParams.get('id')),
  };
}
