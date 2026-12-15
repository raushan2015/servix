// Author: RAUSHAN KUMAR CHAUDHARY
import { connect as tcp, isIP, type Socket } from 'node:net';
import { connect as tls, type TLSSocket } from 'node:tls';
import { hostname } from 'node:os';

export interface SmtpTarget {
  host: string;
  port: number;
  /** smtps:// — TLS from the first byte (port 465); smtp:// upgrades with STARTTLS when the server offers it. */
  implicitTls: boolean;
  user: string;
  password: string;
  from: string;
  to: string[];
}

const ADDRESS = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}$/;

/**
 * "smtp://user:password@smtp.example.com:587?to=ops@example.com&from=server@example.com".
 * `from` defaults to the user when that is an address. Pure (tested).
 */
export function parseSmtpUrl(details: string): SmtpTarget | null {
  let u: URL;
  try {
    u = new URL(details);
  } catch {
    return null;
  }
  if (u.protocol !== 'smtp:' && u.protocol !== 'smtps:') return null;
  const user = decodeURIComponent(u.username);
  const to = (u.searchParams.get('to') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const from = u.searchParams.get('from')?.trim() || (ADDRESS.test(user) ? user : '');
  if (!u.hostname || !to.length || !to.every((a) => ADDRESS.test(a)) || !ADDRESS.test(from)) return null;
  const implicitTls = u.protocol === 'smtps:';
  return { host: u.hostname, port: Number(u.port) || (implicitTls ? 465 : 587), implicitTls, user, password: decodeURIComponent(u.password), from, to };
}

/** The same URL with the password hidden, for showing it back. */
export function maskSmtpUrl(details: string): string {
  // Only a password: "user:password@" before the host, never the port or an address in the query.
  return details.replace(/^(smtps?:\/\/[^:@/?]*):[^@/?]*@/, '$1:••••••@');
}

/** The formatted side of a message: its HTML and the pictures the HTML shows (`cid:`), PNG in base64. */
export interface RichMail {
  html: string;
  images: { cid: string; filename: string; content: string }[];
}

/** Base64 in lines of 76 characters, as mail wants it. */
const wrap76 = (base64: string) => base64.replace(/(.{76})(?=.)/g, '$1\r\n');

/**
 * RFC 5322 message; lines end in CRLF and a leading dot is doubled for DATA. Pure (tested).
 * With `rich` the message has both sides — plain text, and the HTML with its pictures inside the message.
 */
export function buildMessage(t: Pick<SmtpTarget, 'from' | 'to'>, subject: string, text: string, at = new Date(), rich?: RichMail): string {
  const safe = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
  const utf8 = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`);
  const id = `${at.getTime()}.${Math.random().toString(36).slice(2)}`;
  const head = [
    `From: Servix <${t.from}>`,
    `To: ${t.to.join(', ')}`,
    `Subject: ${utf8(safe(subject))}`,
    `Date: ${at.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${id}@${t.from.split('@')[1]}>`,
    'MIME-Version: 1.0',
  ];
  const plain = ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit'];
  const body = text.replace(/\r?\n/g, '\r\n');
  const stuffed = (s: string) => s.replace(/^\./gm, '..');
  if (!rich) return `${[...head, ...plain].join('\r\n')}\r\n\r\n${stuffed(body)}\r\n`;
  const [alt, rel] = [`alt-${id}`, `rel-${id}`];
  const parts = [
    `--${rel}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    '',
    `--${alt}`,
    ...plain,
    '',
    body,
    `--${alt}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(rich.html).toString('base64')),
    `--${alt}--`,
    ...rich.images.flatMap((i) => [`--${rel}`, `Content-Type: image/png; name="${i.filename}"`, 'Content-Transfer-Encoding: base64', `Content-ID: <${i.cid}>`, `Content-Disposition: inline; filename="${i.filename}"`, '', wrap76(i.content)]),
    `--${rel}--`,
  ];
  return `${[...head, `Content-Type: multipart/related; type="multipart/alternative"; boundary="${rel}"`].join('\r\n')}\r\n\r\n${stuffed(parts.join('\r\n'))}\r\n`;
}

/** The server name goes into the TLS handshake only when it is a name (an IP address is checked against the certificate without it). */
const sni = (host: string) => (isIP(host) ? {} : { servername: host });

/** One SMTP conversation: greet, upgrade to TLS, sign in, hand over the message. Throws with the server's own words. */
export async function sendMail(t: SmtpTarget, subject: string, text: string, rich?: RichMail, timeoutMs = 20_000): Promise<void> {
  let socket: Socket | TLSSocket = t.implicitTls ? tls({ host: t.host, port: t.port, ...sni(t.host) }) : tcp({ host: t.host, port: t.port });
  let buffer = '';
  let waiting: ((line: string) => void) | null = null;
  let failed: ((e: Error) => void) | null = null;
  const onData = (c: Buffer) => {
    buffer += c.toString('utf8');
    // A reply ends with a line "250 text" (a space after the code); "250-text" lines continue it.
    const m = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n$/.exec(buffer);
    if (m && waiting) {
      const [reply, done] = [buffer, waiting];
      buffer = '';
      waiting = null;
      done(reply);
    }
  };
  const wire = (s: Socket | TLSSocket) => {
    s.setTimeout(timeoutMs, () => s.destroy(new Error(`${t.host}:${t.port} did not answer in ${timeoutMs / 1000} s`)));
    s.on('data', onData);
    s.on('error', (e) => failed?.(e));
    s.on('close', () => failed?.(new Error(`${t.host} closed the connection`)));
  };
  wire(socket);
  const reply = () =>
    new Promise<string>((resolve, reject) => {
      waiting = resolve;
      failed = reject;
      // An answer that came in before anyone waited for it.
      onData(Buffer.alloc(0));
    });
  const say = async (line: string | null, expect: number, what: string): Promise<string> => {
    const answer = reply();
    if (line != null) socket.write(`${line}\r\n`);
    const r = await answer;
    if (!r.trimEnd().split('\r\n').pop()!.startsWith(String(expect))) throw new Error(`${t.host} refused ${what}: ${r.trim().split('\r\n').pop()}`);
    return r;
  };
  try {
    const me = hostname() || 'localhost';
    await say(null, 220, 'the connection');
    let hello = await say(`EHLO ${me}`, 250, 'EHLO');
    if (!t.implicitTls && /STARTTLS/i.test(hello)) {
      await say('STARTTLS', 220, 'STARTTLS');
      const plain = socket;
      plain.removeAllListeners('data');
      socket = await new Promise<TLSSocket>((resolve, reject) => {
        const s = tls({ socket: plain, host: t.host, ...sni(t.host) }, () => resolve(s));
        s.once('error', reject);
      });
      wire(socket);
      hello = await say(`EHLO ${me}`, 250, 'EHLO');
    }
    if (t.user) {
      // Never send a password over a connection that is not encrypted.
      if (!('encrypted' in socket && socket.encrypted)) throw new Error(`${t.host} offers no encryption (STARTTLS) — refusing to send the password in clear text`);
      await say(`AUTH PLAIN ${Buffer.from(`\0${t.user}\0${t.password}`).toString('base64')}`, 235, 'the sign-in');
    }
    await say(`MAIL FROM:<${t.from}>`, 250, `the sender ${t.from}`);
    for (const to of t.to) await say(`RCPT TO:<${to}>`, 250, `the recipient ${to}`);
    await say('DATA', 354, 'DATA');
    await say(`${buildMessage(t, subject, text, new Date(), rich)}.`, 250, 'the message');
    socket.write('QUIT\r\n');
  } finally {
    failed = null;
    socket.destroy();
  }
}
