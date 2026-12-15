// Author: RAUSHAN KUMAR CHAUDHARY
import { siCaddy, siCoolify, siDocker, siGo, siGrafana, siMariadb, siMinio, siMongodb, siMysql, siNginx, siNodedotjs, siObsidian, siPhp, siPortainer, siPostgresql, siPrometheus, siPython, siRabbitmq, siRedis, siTraefikproxy, type SimpleIcon } from 'simple-icons';

/** Brand mark for a container/image by its image name. */
const ICONS: [RegExp, SimpleIcon][] = [
  [/nginx/, siNginx],
  [/postgres/, siPostgresql],
  [/redis/, siRedis],
  [/mongo/, siMongodb],
  [/grafana|loki/, siGrafana],
  [/prometheus/, siPrometheus],
  [/mysql/, siMysql],
  [/mariadb/, siMariadb],
  [/traefik/, siTraefikproxy],
  [/portainer/, siPortainer],
  [/caddy/, siCaddy],
  [/python/, siPython],
  [/golang|\/go:/, siGo],
  [/rabbitmq/, siRabbitmq],
  [/minio/, siMinio],
  [/obsidian/, siObsidian],
  [/coolify|coollabs/, siCoolify],
  [/php|phpmyadmin/, siPhp],
  [/node|next|servix/, siNodedotjs],
];
export const imageIcon = (image: string): SimpleIcon => ICONS.find(([re]) => re.test(image.toLowerCase()))?.[1] ?? siDocker;

/**
 * The address of a container's web page as the browser opens it, or null when it has none to open: the one set in
 * Create Container ([IP] = the server as this browser reaches it, [PORT:80] = the server port mapped to the
 * container's 80), else the first port mapped to the server.
 */
export function webUiUrl(c: { webUi: string | null; ports: string[] }, host: string): string | null {
  const mapped = c.ports.filter((p) => p.includes(':') && !p.endsWith('/udp')).map((p) => p.split(':') as [string, string]);
  const first = mapped[0];
  const template = c.webUi ?? (first ? `${['443', '8443'].includes(first[1]) ? 'https' : 'http'}://[IP]:[PORT:${first[1]}]` : null);
  if (!template || !host) return null;
  // A port that is not mapped is the container's own: on the server's network the two are the same.
  return template.replaceAll('[IP]', host).replace(/\[PORT:(\d{1,5})\]/g, (_, port: string) => mapped.find(([, inside]) => inside === port)?.[0] ?? port);
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
export function size(n: number | null | undefined, digits = 1): string {
  if (n == null) return '—';
  let v = n;
  let i = 0;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i < 2 ? 0 : digits)} ${UNITS[i]}`;
}

/** "2 days", "6 hours", "12 minutes" since a timestamp. */
export function since(iso: string | null, now: number): string {
  if (!iso) return '-';
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  const n = (v: number, u: string) => `${v} ${u}${v === 1 ? '' : 's'}`;
  if (s < 3600) return n(Math.max(1, Math.floor(s / 60)), 'minute');
  if (s < 86_400) return n(Math.floor(s / 3600), 'hour');
  return n(Math.floor(s / 86_400), 'day');
}

export function ago(iso: string, now: number): string {
  const d = Math.floor((now - Date.parse(iso)) / 86_400_000);
  if (d < 1) return 'today';
  if (d < 7) return `${d} day${d > 1 ? 's' : ''} ago`;
  if (d < 30) return `${Math.floor(d / 7)} week${d >= 14 ? 's' : ''} ago`;
  if (d < 365) return `${Math.floor(d / 30)} month${d >= 60 ? 's' : ''} ago`;
  return `${Math.floor(d / 365)} year${d >= 730 ? 's' : ''} ago`;
}

export const STATE_LOOK: Record<string, [string, string, string]> = {
  running: ['Running', 'text-green', 'bg-green'],
  exited: ['Stopped', 'text-red', 'bg-red'],
  created: ['Created', 'text-ink-2', 'bg-subtle'],
  paused: ['Paused', 'text-brand-2', 'bg-brand-2'],
  restarting: ['Restarting', 'text-amber', 'bg-amber'],
  dead: ['Dead', 'text-red', 'bg-red'],
  removing: ['Removing', 'text-amber', 'bg-amber'],
};
