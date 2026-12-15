// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import { FileCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { useBackupConfigFile } from '../config-files/api/actions/use-backup-config-file';
import { useDeleteConfigFile } from '../config-files/api/actions/use-delete-config-file';
import { useRestoreConfigFile } from '../config-files/api/actions/use-restore-config-file';
import { useSetConfigMode } from '../config-files/api/actions/use-set-config-mode';
import { useWriteConfigFile } from '../config-files/api/actions/use-write-config-file';
import { bytes, dateTime, downloadText } from '../settings-format';
import { useFeedback } from '../use-feedback';
import { DiffDialog } from './components/diff-dialog';
import { PermissionsDialog } from './components/permissions-dialog';
import { SettingsHeader } from '../components/settings-header';
import { FileExplorer } from './components/file-explorer';
import { CodeEditorPanel } from './components/code-editor-panel';
import { FileInformation } from './components/file-information';
import { QuickActions, type QuickAction } from './components/quick-actions';
import { RecentFiles, type RecentFile } from './components/recent-files';
import { Templates } from './components/templates';
import { CuratedFileList, type CandidateFile } from './components/curated-file-list';
import { HistoryTab } from './components/history-tab';
import { EnvironmentTab } from './components/environment-tab';
import { t, tk } from '@/lib/i18n';

const TABS = [tk('Configuration Files'), tk('Application Configs'), tk('Service Configs'), tk('System Configs'), tk('Templates'), tk('History'), tk('Environment Variables')] as const;
type Tab = (typeof TABS)[number];

const APPLICATION: CandidateFile[] = [
  { path: '/etc/docker/daemon.json', get note() { return t('Docker daemon settings'); } },
  { path: '/etc/nginx/nginx.conf', get note() { return t('Nginx main configuration'); } },
  { path: '/etc/letsencrypt/cli.ini', get note() { return t('certbot account defaults'); } },
  { path: '/etc/chrony/chrony.conf', get note() { return t('chrony (NTP) sources and options'); } },
  { path: '/etc/default/tailscaled', get note() { return t('Tailscale daemon flags'); } },
  { path: '/etc/gitconfig', get note() { return t('System-wide git defaults'); } },
];

const SERVICES: CandidateFile[] = [
  { path: '/etc/ssh/sshd_config', get note() { return t('OpenSSH daemon'); } },
  { path: '/etc/systemd/timesyncd.conf', get note() { return t('systemd-timesyncd (NTP)'); } },
  { path: '/etc/samba/smb.conf', get note() { return t('Samba file sharing'); } },
  { path: '/etc/fail2ban/jail.local', note: 'fail2ban local overrides' },
  { path: '/etc/dnsmasq.conf', get note() { return t('dnsmasq DNS/DHCP'); } },
  { path: '/etc/postgresql/postgresql.conf', get note() { return t('PostgreSQL main configuration'); } },
  { path: '/etc/redis/redis.conf', get note() { return t('Redis server'); } },
  { path: '/etc/openvpn/server.conf', get note() { return t('OpenVPN server'); } },
  { path: '/etc/apache2/apache2.conf', get note() { return t('Apache web server'); } },
];

const SYSTEM: CandidateFile[] = [
  { path: '/etc/hostname', get note() { return t('Server hostname'); } },
  { path: '/etc/hosts', get note() { return t('Local name resolution'); } },
  { path: '/etc/resolv.conf', get note() { return t('DNS resolver configuration'); } },
  { path: '/etc/fstab', get note() { return t('Filesystem mounts'); } },
  { path: '/etc/timezone', get note() { return t('Time zone'); } },
  { path: '/etc/sysctl.conf', get note() { return t('Kernel parameters'); } },
  { path: '/etc/default/locale', get note() { return t('System locale'); } },
  { path: '/etc/environment', get note() { return t('System-wide environment'); } },
  { path: '/etc/crontab', get note() { return t('System crontab'); } },
  { path: '/etc/apt/sources.list', get note() { return t('APT package sources'); } },
];

const RECENT_KEY = 'servix.config-files.recent';
/** Where versions before 1.0.314 kept them. */
const OLD_RECENT_KEY = 'techshan.config-files.recent';

/** My Server › Settings › Configuration Files (My-server-Settings-Configuration-Files.png): the server's real /etc. */
export function ConfigurationFilesView() {
  const { activeId, can, api: serverApi } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('system:config');
  const fb = useFeedback();
  const [activeTab, setActiveTab] = useState<Tab>('Configuration Files');
  const [file, setFile] = useState<ConfigFile | null>(null);
  const [text, setText] = useState('');
  const [revision, setRevision] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshedAt, setRefreshedAt] = useState<number>();
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [dialog, setDialog] = useState<'diff' | 'mode' | 'delete' | 'restore' | { leaveFor: string } | null>(null);
  const write = useWriteConfigFile();
  const restore = useRestoreConfigFile();
  const backup = useBackupConfigFile();
  const remove = useDeleteConfigFile();
  const setMode = useSetConfigMode();
  const dirty = !!file && text !== file.content;
  const busy = write.isPending || restore.isPending || backup.isPending || remove.isPending;

  // The recent list lives in this browser only.
  useEffect(() => {
    try {
      setRecentFiles(JSON.parse(localStorage.getItem(RECENT_KEY) ?? localStorage.getItem(OLD_RECENT_KEY) ?? '[]') as RecentFile[]);
    } catch {
      /* unreadable list: start empty */
    }
  }, []);
  const remember = (next: RecentFile[]) => {
    setRecentFiles(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  };

  /** Put a freshly read file in the editor. */
  const show = (f: ConfigFile) => {
    setFile(f);
    setText(f.content);
    setRevision((r) => r + 1);
    setRefreshedAt(Date.now());
    if (f.exists) remember([{ name: f.path.split('/').pop() ?? '', path: f.path, modified: f.modifiedAt ? dateTime(f.modifiedAt) : '—', size: bytes(f.size) }, ...recentFiles.filter((r) => r.path !== f.path)].slice(0, 10));
  };

  const open = async (path: string) => {
    const f = await fb.run(serverApi<ConfigFile>(`/server/config-files?path=${encodeURIComponent(path)}`));
    if (!f) return;
    show(f);
    if (!f.exists) fb.setNotice(t('{path} does not exist yet — saving will create it.', { path }));
    setActiveTab('Configuration Files');
  };
  /** Opening another file would drop unsaved edits: ask first. */
  const handleSelectFile = (path: string) => {
    if (dirty && path !== file?.path) return setDialog({ leaveFor: path });
    void open(path);
  };

  const save = async () => {
    if (!file) return;
    const saved = await fb.run(write.mutateAsync({ path: file.path, content: text, expectedModifiedAt: file.modifiedAt ?? undefined }), `Saved ${file.path}. The previous version is kept in History.`);
    if (saved) {
      show(saved);
      setRefreshKey((k) => k + 1);
    }
  };

  const onAction = (a: QuickAction) => {
    if (!file) return;
    if (a === 'save') void save();
    else if (a === 'discard') {
      setText(file.content);
      setRevision((r) => r + 1);
    } else if (a === 'download') downloadText(file.path.split('/').pop() ?? 'file', text);
    else if (a === 'backup') void fb.run(backup.mutateAsync({ path: file.path }), `Backup of ${file.path} saved.`).then((f) => f && setFile({ ...f, content: file.content }));
    else if (a === 'diff') setDialog('diff');
    else if (a === 'template') setActiveTab('Templates');
    else if (a === 'restore') setDialog('restore');
    else if (a === 'delete') setDialog('delete');
  };

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={FileCode}
        crumb={t('Configuration Files')}
        title={t('Configuration Files')}
        subtitle={t('View and manage system configuration files. Edit with care and back up before making changes.')}
        updatedAt={refreshedAt}
        refreshing={false}
        onRefresh={() => {
          setRefreshKey((k) => k + 1);
          setRefreshedAt(Date.now());
          if (file && !dirty) void open(file.path);
        }}
      />

      <div className="mt-[0.9rem] flex min-h-0 flex-1 flex-col gap-[0.7rem]">
        <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />
        {/* Tabs */}
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-line pb-2">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab ? 'bg-brand text-white shadow-[0_0_15px_rgba(37,99,235,0.3)]' : 'text-ink-3 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t(tab)}
            </button>
          ))}
        </div>

        {/* Content */}
        {activeTab === 'Configuration Files' && (
          <div className="flex flex-col gap-4 min-h-0 flex-1 h-full max-lg:h-auto">
            <div className="flex min-h-0 flex-1 gap-4 items-stretch max-lg:flex-col">
              <FileExplorer onSelectFile={handleSelectFile} refreshKey={refreshKey} onRefresh={() => setRefreshKey((k) => k + 1)} />

              <CodeEditorPanel
                file={file}
                text={text}
                revision={revision}
                dirty={dirty}
                busy={busy}
                canManage={canManage}
                onChange={setText}
                onClose={() => (dirty ? setDialog({ leaveFor: '' }) : setFile(null))}
                onSave={() => void save()}
                onDiscard={() => onAction('discard')}
              />

              <div className="w-[280px] max-lg:w-full flex-shrink-0 flex flex-col gap-4 min-h-0 overflow-y-auto no-scrollbar">
                <FileInformation file={file} canManage={canManage} onEditPermissions={() => setDialog('mode')} />
                <QuickActions
                  file={file}
                  dirty={dirty}
                  canManage={canManage}
                  busy={busy}
                  onAction={onAction}
                  onUpload={(uploaded) => {
                    if (uploaded.includes('\0') || uploaded.length > 1024 * 1024) return fb.setError(t('Choose a text file up to 1 MB.'));
                    setText(uploaded);
                    setRevision((r) => r + 1);
                    fb.setNotice(t('Loaded into the editor — review it, then Save to write it to the server.'));
                  }}
                />
              </div>
            </div>

            <div className="grid h-[28%] min-h-[12rem] flex-shrink-0 grid-cols-2 gap-4 max-lg:h-auto max-lg:grid-cols-1">
              <RecentFiles files={recentFiles} onSelectFile={handleSelectFile} onForget={(path) => remember(recentFiles.filter((r) => r.path !== path))} />
              <Templates onOpen={handleSelectFile} />
            </div>
          </div>
        )}

        {activeTab === 'Application Configs' && <CuratedFileList title={t('Application Configs')} hint={t('the apps installed on this server')} candidates={APPLICATION} onSelect={handleSelectFile} />}
        {activeTab === 'Service Configs' && <CuratedFileList title={t('Service Configs')} hint={t('daemon configuration that exists here')} candidates={SERVICES} onSelect={handleSelectFile} />}
        {activeTab === 'System Configs' && <CuratedFileList title={t('System Configs')} hint={t('core /etc files')} candidates={SYSTEM} onSelect={handleSelectFile} />}
        {activeTab === 'Templates' && (
          <div className="flex min-h-[28rem] flex-1 items-stretch">
            <Templates onOpen={handleSelectFile} />
          </div>
        )}
        {activeTab === 'History' && <HistoryTab onOpen={handleSelectFile} />}
        {activeTab === 'Environment Variables' && <EnvironmentTab />}
      </div>

      {file && dialog === 'diff' && <DiffDialog path={file.path} saved={file.content} draft={text} onClose={() => setDialog(null)} />}
      {file && dialog === 'mode' && <PermissionsDialog file={file} onClose={() => setDialog(null)} onSave={(v) => setMode.mutateAsync({ path: file.path, ...v }).then((f) => (setFile({ ...f, content: file.content }), fb.setNotice(t('Permissions of {path} changed.', { path: file.path }))))} />}
      {file && dialog === 'restore' && (
        <ConfirmDialog
          title={t('Restore previous version')}
          body={<>{t('Replace')} <b className="text-white">{file.path}</b> {t('with the copy kept before its last change? Unsaved edits are dropped.')}</>}
          confirm={t('Restore')}
          onClose={() => setDialog(null)}
          onConfirm={() => restore.mutateAsync({ path: file.path }).then((f) => (show(f), fb.setNotice(t('Restored the previous version of {path}.', { path: file.path }))))}
        />
      )}
      {file && dialog === 'delete' && (
        <ConfirmDialog
          title={t('Delete file')}
          body={<>{t('Delete')} <b className="text-white">{file.path}</b> {t('from this server? A copy stays in History so it can be restored.')}</>}
          confirm={t('Delete File')}
          onClose={() => setDialog(null)}
          onConfirm={() =>
            remove.mutateAsync({ path: file.path }).then(() => {
              remember(recentFiles.filter((r) => r.path !== file.path));
              setFile(null);
              setRefreshKey((k) => k + 1);
              fb.setNotice(t('Deleted {path}.', { path: file.path }));
            })
          }
        />
      )}
      {dialog && typeof dialog === 'object' && (
        <ConfirmDialog
          title={t('Unsaved changes')}
          body={<>{t('You have unsaved edits in')} <b className="text-white">{file?.path}</b>{t('. Continue without saving?')}</>}
          confirm={t('Discard Edits')}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            if (dialog.leaveFor) await open(dialog.leaveFor);
            else setFile(null);
          }}
        />
      )}
    </section>
  );
}
