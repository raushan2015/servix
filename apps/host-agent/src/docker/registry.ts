// Author: RAUSHAN KUMAR CHAUDHARY
import type { RegistryItem } from '@servix/types';
import { AgentError, bad } from '../http.js';
import { hostRead, hostWrite } from '../host-fs.js';
import { hostCmd } from '../host-cmd.js';
import { engine } from './engine.js';

/** The server's own `docker login` file: sign-ins made here also work for `docker pull` in a terminal. */
const CONFIG = '/root/.docker/config.json';
const HUB = 'docker.io';
const HUB_KEY = 'https://index.docker.io/v1/';

interface Entry {
  auth?: string;
  identitytoken?: string;
}
interface ClientConfig {
  auths?: Record<string, Entry>;
  credsStore?: string;
  [key: string]: unknown;
}

async function readConfig(): Promise<ClientConfig> {
  const text = await hostRead(CONFIG);
  if (!text?.trim()) return {};
  try {
    return JSON.parse(text) as ClientConfig;
  } catch {
    throw bad('CONFIG_UNREADABLE', `${CONFIG} on the server is not valid JSON; fix or remove it first`);
  }
}

/** docker.io for Docker Hub (in any of its spellings), otherwise the registry's host[:port]. */
function hostOf(key: string): string {
  const h = key.replace(/^https?:\/\//, '').split('/')[0]!.toLowerCase();
  return ['index.docker.io', 'registry-1.docker.io', 'registry.hub.docker.com', HUB].includes(h) ? HUB : h;
}
const keyOf = (host: string) => (host === HUB ? HUB_KEY : host);
/** Docker Hub keeps extra token entries (…/access-token) next to the sign-in itself; only the registry root is a sign-in. */
const isSignIn = (key: string) => !/\/(access|refresh)-token$/.test(key);

function registryHost(v: unknown): string {
  if (typeof v !== 'string' || !/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/i.test(v.trim())) throw bad('INVALID_INPUT', 'Registry: a host name such as ghcr.io or registry.example.com:5000');
  return hostOf(v.trim());
}

/** Registries with a saved sign-in (names only, never credentials). Docker Hub is always listed. */
export async function listRegistries(): Promise<RegistryItem[]> {
  const out: RegistryItem[] = [{ host: HUB, authenticated: false, username: null }];
  const cfg = await readConfig().catch(() => ({}) as ClientConfig);
  for (const [key, entry] of Object.entries(cfg.auths ?? {})) {
    if (!isSignIn(key)) continue;
    const host = hostOf(key);
    const username = entry.auth ? Buffer.from(entry.auth, 'base64').toString('utf8').split(':')[0] || null : null;
    const existing = out.find((r) => r.host === host);
    if (existing) Object.assign(existing, { authenticated: true, username });
    else out.push({ host, authenticated: true, username });
  }
  return out;
}

/** Which registry an image comes from: the part before the first "/" when it looks like a host, else Docker Hub. */
export function registryOfImage(image: string): string {
  const first = image.split('/')[0]!;
  return image.includes('/') && (first.includes('.') || first.includes(':') || first === 'localhost') ? first.toLowerCase() : HUB;
}

/** `X-Registry-Auth` for a pull, from the saved sign-in of the image's registry (nothing when there is none). */
export async function registryAuthHeader(image: string): Promise<Record<string, string>> {
  const host = registryOfImage(image);
  const cfg = await readConfig().catch(() => ({}) as ClientConfig);
  const found = Object.entries(cfg.auths ?? {}).find(([key]) => isSignIn(key) && hostOf(key) === host);
  if (!found?.[1].auth) return {};
  const [username, ...rest] = Buffer.from(found[1].auth, 'base64').toString('utf8').split(':');
  const serveraddress = keyOf(host);
  const auth = found[1].identitytoken ? { identitytoken: found[1].identitytoken, serveraddress } : { username, password: rest.join(':'), serveraddress };
  // URL-safe base64 with its padding: the engine refuses the unpadded form.
  return { 'X-Registry-Auth': Buffer.from(JSON.stringify(auth)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_') };
}

async function writeConfig(cfg: ClientConfig): Promise<void> {
  await hostCmd(['mkdir', '-p', '-m', '700', '/root/.docker']);
  await hostWrite(CONFIG, JSON.stringify(cfg, null, '\t'), '600');
}

/** Check the user name and password with the registry, then save the sign-in on the server. */
export async function registryLogin(hostRaw: unknown, username: string, password: string): Promise<void> {
  const host = registryHost(hostRaw);
  if (!username || /[:\s]/.test(username)) throw bad('INVALID_INPUT', 'User name must not be empty or contain ":" or spaces');
  if (!password) throw bad('INVALID_INPUT', 'Enter the password or access token');
  const cfg = await readConfig();
  if (cfg.credsStore) throw bad('CREDENTIAL_STORE', `This server keeps Docker sign-ins in a credential store (${cfg.credsStore}); use \`docker login\` in the terminal`);
  const r = await engine('POST', '/auth', { username, password, serveraddress: keyOf(host) }, 60_000);
  if (r.status >= 300) {
    let message = r.body.toString('utf8');
    try {
      message = (JSON.parse(message) as { message?: string }).message ?? message;
    } catch {
      /* plain text */
    }
    throw new AgentError(422, 'LOGIN_FAILED', `${host} did not accept the sign-in: ${message.trim().slice(0, 300) || `answer ${r.status}`}`);
  }
  let identitytoken: string | undefined;
  try {
    identitytoken = (JSON.parse(r.body.toString('utf8')) as { IdentityToken?: string }).IdentityToken || undefined;
  } catch {
    /* no token */
  }
  const auths = { ...(cfg.auths ?? {}) };
  for (const key of Object.keys(auths)) if (hostOf(key) === host) delete auths[key];
  auths[keyOf(host)] = { auth: Buffer.from(`${username}:${identitytoken ? '' : password}`).toString('base64'), ...(identitytoken ? { identitytoken } : {}) };
  await writeConfig({ ...cfg, auths });
}

/** Forget the saved sign-in of a registry. */
export async function registryLogout(hostRaw: unknown): Promise<void> {
  const host = registryHost(hostRaw);
  const cfg = await readConfig();
  const auths = { ...(cfg.auths ?? {}) };
  const keys = Object.keys(auths).filter((key) => hostOf(key) === host);
  if (!keys.length) throw bad('NOT_SIGNED_IN', `The server is not signed in to ${host}`);
  for (const key of keys) delete auths[key];
  await writeConfig({ ...cfg, auths });
}
