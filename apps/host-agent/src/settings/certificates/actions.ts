// Author: RAUSHAN KUMAR CHAUDHARY
import { X509Certificate } from 'node:crypto';
import { join } from 'node:path';
import { hostCmd } from '../../host-cmd.js';
import { hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { startHostTask } from '../tasks.js';
import { certById, forgetCertificates, scanCertificates } from './scan.js';
import { certbotPath, setRenewalSchedule } from './schedule.js';

const IMPORT_DIR = '/etc/servix/certs';
/** Everything below travels inside a shell script run as root. */
const sq = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]+\.)+[A-Za-z]{2,63}$/;

async function requireCertbot(): Promise<string> {
  const p = await certbotPath();
  if (!p) throw new AgentError(422, 'CERTBOT_MISSING', 'certbot is not installed on this server');
  return p;
}

/** Import a pasted PEM (leaf first, chain may follow). Written under /etc/servix/certs. */
export async function importCertificate(body: { name?: string; pem?: string }) {
  const pem = typeof body.pem === 'string' ? body.pem.trim() : '';
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  if (!blocks) throw bad('INVALID_INPUT', 'Paste a PEM certificate (-----BEGIN CERTIFICATE-----)');
  let leaf: X509Certificate;
  try {
    leaf = new X509Certificate(blocks[0]!);
    for (const b of blocks.slice(1)) new X509Certificate(b);
  } catch {
    throw bad('INVALID_PEM', 'The certificate could not be parsed — is it a valid PEM certificate?');
  }
  // The list shows server certificates only: a CA would be stored and then never appear.
  if (leaf.ca) throw bad('INVALID_PEM', 'This is a CA certificate. Paste the server certificate first; its chain may follow.');
  const name = (typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'imported').replace(/[^\w.-]/g, '_').replace(/^\.+/, '_').slice(0, 60);
  const file = join(IMPORT_DIR, `${name}.crt`);
  if (await hostStat(file)) throw bad('ALREADY_EXISTS', `A certificate named "${name}" was already imported — choose another name or delete that one first`);
  await hostCmd(['mkdir', '-p', IMPORT_DIR]);
  // Only the certificates: a private key pasted along by mistake is not written to a world-readable file.
  await hostWrite(file, `${blocks.join('\n')}\n`);
  forgetCertificates();
  return { ok: true, path: file };
}

/** Renew by source: certbot renew for Let's Encrypt, `tailscale cert` for Tailscale certs. */
export async function renewCertificate(body: { id?: string }) {
  const cert = await certById(String(body.id ?? ''));
  if (cert.source === 'letsencrypt' && cert.lineage) {
    // Asked for by hand: renew even when certbot would not find it due yet, and without the random wait (up to 8 minutes) it adds for scheduled runs.
    return startHostTask(`Renew certificate ${cert.name}`, `${sq(await requireCertbot())} renew --cert-name ${sq(cert.lineage)} --force-renewal --no-random-sleep-on-renew --non-interactive 2>&1`);
  }
  if (cert.source === 'tailscale') {
    if ((await hostCmd(['sh', '-c', 'command -v tailscale'])).code !== 0) throw new AgentError(422, 'TAILSCALE_MISSING', 'tailscale is not installed on this server');
    // tailscaled keeps the certificate itself: asking for one with at least 30 days left makes it fetch a new one when needed.
    return startHostTask(`Renew certificate ${cert.name}`, `tailscale cert --min-validity 720h --cert-file - ${sq(cert.name)} > /dev/null && echo "The certificate is valid for at least 30 more days (Tailscale renews it when less is left)." 2>&1`);
  }
  throw new AgentError(422, 'NOT_RENEWABLE', "Only Let's Encrypt (certbot) and Tailscale certificates can be renewed here. Replace this certificate by hand or import the new one.");
}

/** Delete: certbot-managed certs via certbot; imported ones by file removal. */
export async function deleteCertificate(body: { id?: string }) {
  const cert = await certById(String(body.id ?? ''));
  if (cert.source === 'letsencrypt' && cert.lineage) {
    return startHostTask(`Delete certificate ${cert.name}`, `${sq(await requireCertbot())} delete --cert-name ${sq(cert.lineage)} --non-interactive 2>&1`);
  }
  if (cert.source === 'import' && cert.path.startsWith(`${IMPORT_DIR}/`)) {
    const r = await hostCmd(['rm', '-f', '--', cert.path]);
    if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Could not delete ${cert.path}: ${r.err.trim()}`);
    forgetCertificates();
    return { ok: true };
  }
  throw new AgentError(422, 'NOT_DELETABLE', "Only Let's Encrypt and imported certificates can be deleted here.");
}

/** The ACME switch: the schedule that renews Let's Encrypt certificates (certbot's timer, or a cron.d entry). */
export async function setAcmeEnabled(body: { enabled?: boolean }) {
  await setRenewalSchedule(body.enabled === true);
  forgetCertificates();
  return { ok: true };
}

/** Request a new certificate with certbot (a background task the page follows). */
export async function requestCertificate(body: { domains?: unknown; email?: unknown; challenge?: unknown }) {
  const domains = [...new Set((Array.isArray(body.domains) ? body.domains : []).map((d) => String(d).trim().toLowerCase()))];
  const wrong = domains.find((d) => !DOMAIN.test(d));
  if (wrong != null) throw bad('INVALID_INPUT', `"${wrong}" is not a domain name (wildcards need the DNS challenge, which is not available here)`);
  if (!domains.length || domains.length > 20) throw bad('INVALID_INPUT', 'Enter 1–20 domain names');
  const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim() : null;
  if (email && !EMAIL.test(email)) throw bad('INVALID_INPUT', 'That email address is not valid');
  // certbot's built-in web server answers HTTP-01 only; DNS-01 needs a plugin for the DNS provider.
  if (body.challenge != null && body.challenge !== 'http-01') throw new AgentError(422, 'NOT_SUPPORTED', 'Only the HTTP-01 challenge is available here (certbot --standalone)');
  const certbot = await requireCertbot();
  const cmd = [sq(certbot), 'certonly --non-interactive --agree-tos --standalone --preferred-challenges http', email ? `--email ${sq(email)}` : '--register-unsafely-without-email', ...domains.map((d) => `-d ${sq(d)}`)].join(' ');
  return startHostTask(`Request certificate ${domains.join(', ')}`, `${cmd} 2>&1`);
}

/** Recent certbot/acme activity (journal, or certbot's own log). */
export async function acmeLogs() {
  const journal = await hostCmd(['journalctl', '-u', 'certbot.service', '-u', 'certbot.timer', '-u', 'snap.certbot.renew.service', '-u', 'certbot-renew.service', '-n', '40', '--no-pager', '-o', 'json']);
  if (journal.code === 0 && journal.out.trim()) {
    return journal.out.trim().split('\n').flatMap((line) => {
      try {
        const r = JSON.parse(line) as { __REALTIME_TIMESTAMP?: string; PRIORITY?: string; MESSAGE?: string | number[] };
        const at = r.__REALTIME_TIMESTAMP ? new Date(Number(r.__REALTIME_TIMESTAMP) / 1000) : new Date();
        const msg = Array.isArray(r.MESSAGE) ? Buffer.from(r.MESSAGE).toString('utf8') : r.MESSAGE ?? '';
        return msg ? [{ at: at.toISOString(), message: msg }] : [];
      } catch {
        return [];
      }
    });
  }
  const file = await hostCmd(['sh', '-c', 'tail -n 40 /var/log/letsencrypt/letsencrypt.log 2>/dev/null']);
  return file.out.trim().split('\n').filter(Boolean).map((message) => ({ at: null as string | null, message }));
}

/** Where the scanned list stands — used by /v1/certificates/file to serve one PEM. */
export async function certificateFile(id: string) {
  const cert = await certById(id);
  return { name: cert.name, pem: cert.pem, path: cert.path };
}

export { scanCertificates };

/** Per-certificate auto-renew: certbot only reads *.conf — disable = rename to .conf.disabled. */
export async function setCertAutoRenew(body: { id?: string; enabled?: boolean }) {
  const cert = await certById(String(body.id ?? ''));
  if (cert.source !== 'letsencrypt' || !cert.lineage) throw new AgentError(422, 'NOT_SUPPORTED', `Only Let's Encrypt certificates have a renewal switch here (this one is managed by ${cert.service}).`);
  const conf = `/etc/letsencrypt/renewal/${cert.lineage}.conf`;
  const off = `${conf}.disabled`;
  const [from, to] = body.enabled !== false ? [off, conf] : [conf, off];
  if (await hostStat(from)) {
    const r = await hostCmd(['mv', '-f', '--', from, to]);
    if (r.code !== 0) throw new AgentError(422, 'AUTORENEW_FAILED', `Could not change the renewal setting: ${r.err.trim()}`);
  } else if (!(await hostStat(to))) {
    throw new AgentError(422, 'AUTORENEW_FAILED', `certbot has no renewal settings for ${cert.lineage} (${conf} is missing)`);
  }
  forgetCertificates();
  return { ok: true };
}
