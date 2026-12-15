// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

/** Service Templates: starting points for Custom Service, filled with this host's runtime paths. */
export interface ServiceTemplate {
  id: string;
  label: string;
  /** Runtime it needs (key of ServicesOverview.runtimes). */
  needs: string | null;
  make: (bin: (name: string) => string) => {
    name: string;
    description: string;
    execStart: string;
    workingDirectory: string;
    environment: string;
    restart: 'always' | 'on-failure' | 'no';
    after: string;
  };
}

const net = 'network-online.target';

export const TEMPLATES: ServiceTemplate[] = [
  { id: 'node', get label() { return t('Node.js App'); }, needs: 'node', make: (b) => ({ name: 'node-app', description: t('Node.js application'), execStart: `${b('node')} /srv/node-app/index.js`, workingDirectory: '/srv/node-app', environment: 'NODE_ENV=production\nPORT=3000', restart: 'always', after: net }) },
  { id: 'python', get label() { return t('Python App'); }, needs: 'python3', make: (b) => ({ name: 'python-app', description: t('Python application'), execStart: `${b('python3')} /srv/python-app/main.py`, workingDirectory: '/srv/python-app', environment: 'PYTHONUNBUFFERED=1', restart: 'always', after: net }) },
  { id: 'docker', get label() { return t('Docker Service'); }, needs: 'docker', make: (b) => ({ name: 'container-app', description: t('Container run by systemd'), execStart: `${b('docker')} run --rm --name container-app -p 8080:80 nginx:alpine`, workingDirectory: '', environment: '', restart: 'always', after: 'docker.service' }) },
  { id: 'web', get label() { return t('Web Service'); }, needs: 'python3', make: (b) => ({ name: 'static-web', description: t('Static web server for /srv/www'), execStart: `${b('python3')} -m http.server 8080 --directory /srv/www`, workingDirectory: '/srv/www', environment: '', restart: 'on-failure', after: net }) },
  { id: 'db', get label() { return t('Database Service'); }, needs: 'docker', make: (b) => ({ name: 'redis-db', description: t('Redis database (local only)'), execStart: `${b('docker')} run --rm --name redis-db -p 127.0.0.1:6379:6379 -v /srv/redis:/data redis:7-alpine redis-server --appendonly yes`, workingDirectory: '', environment: '', restart: 'always', after: 'docker.service' }) },
  { id: 'java', get label() { return t('Java App'); }, needs: 'java', make: (b) => ({ name: 'java-app', description: t('Java application'), execStart: `${b('java')} -jar /srv/java-app/app.jar`, workingDirectory: '/srv/java-app', environment: 'JAVA_OPTS=-Xmx512m', restart: 'always', after: net }) },
  { id: 'php', get label() { return t('PHP App'); }, needs: 'php', make: (b) => ({ name: 'php-app', description: t('PHP built-in web server'), execStart: `${b('php')} -S 0.0.0.0:8081 -t /srv/php-app`, workingDirectory: '/srv/php-app', environment: '', restart: 'on-failure', after: net }) },
  { id: 'podman', get label() { return t('Podman Container'); }, needs: 'podman', make: (b) => ({ name: 'podman-app', description: t('Container run by systemd (Podman)'), execStart: `${b('podman')} run --rm --name podman-app -p 8080:80 docker.io/library/nginx:alpine`, workingDirectory: '', environment: '', restart: 'always', after: net }) },
  { id: 'script', get label() { return t('Shell Script'); }, needs: 'bash', make: (b) => ({ name: 'my-script', description: t('Long-running script'), execStart: `${b('bash')} /usr/local/bin/my-script.sh`, workingDirectory: '', environment: '', restart: 'on-failure', after: net }) },
  { id: 'binary', get label() { return t('Binary / Go App'); }, needs: null, make: () => ({ name: 'my-app', description: t('Compiled application'), execStart: '/usr/local/bin/my-app', workingDirectory: '/srv/my-app', environment: '', restart: 'always', after: net }) },
];

/** The five shown as buttons; the rest sit under More Templates. */
export const MAIN_TEMPLATES = ['node', 'python', 'docker', 'web', 'db'];
