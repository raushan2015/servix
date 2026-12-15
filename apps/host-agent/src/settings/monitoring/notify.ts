// Author: RAUSHAN KUMAR CHAUDHARY
import { hostname } from 'node:os';
import { emailImages, renderEmail, telegramNotice, telegramPlain, type Notice, type NoticeTone } from '@servix/events';
import type { NotificationChannel } from '@servix/types';
import { AgentError } from '../../http.js';
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { buildMessage, parseSmtpUrl, sendMail } from './smtp.js';
import { loadConfig } from './state.js';

export interface AlertMessage {
  title: string;
  description: string;
  severity: string;
  time: string;
}

const TONE: Record<string, NoticeTone> = { Critical: 'danger', Warning: 'warning', Info: 'info', Success: 'success' };

/** The alert as email and Telegram show it: what happened, then where, how serious and when. */
const notice = (a: AlertMessage, server: string): Notice => ({
  icon: 'alert',
  tone: TONE[a.severity] ?? 'warning',
  label: `${a.severity} alert`,
  title: a.title,
  text: a.description,
  rows: [
    { label: 'Server', value: server },
    { label: 'Severity', value: a.severity, tone: TONE[a.severity] ?? 'warning' },
    { label: 'Time', value: Number.isNaN(Date.parse(a.time)) ? a.time : new Date(a.time).toUTCString() },
  ],
  footer: 'Sent by Servix › My Server › Monitoring & Alerts',
});

const serverName = async () => (await hostRead('/etc/hostname'))?.trim() || hostname();

/**
 * Send one alert to one channel.
 * - Slack, Discord: the incoming-webhook URL.
 * - Telegram: https://api.telegram.org/bot<token>/sendMessage?chat_id=<id>.
 * - Email: smtp://user:password@host:587?to=a@b.c (smtps:// for port 465), or
 *   just an address, sent with the server's own sendmail.
 * - Push: an ntfy topic URL (https://ntfy.sh/my-topic) or a Gotify message URL
 *   (https://gotify.example/message?token=…).
 * Any other https URL on Email or Push receives the alert as JSON.
 */
export async function deliver(ch: NotificationChannel, a: AlertMessage): Promise<{ status: number; ms: number }> {
  const server = await serverName();
  const subject = `[${a.severity}] ${a.title} on ${server}`;
  const text = `${subject}: ${a.description}`;
  const at = Date.now();

  if (ch.channel === 'Email' && !/^https?:\/\//.test(ch.details)) {
    const mail = renderEmail(notice(a, server));
    const body = mail.text;
    const rich = { html: mail.html, images: emailImages(mail.html) };
    const smtp = parseSmtpUrl(ch.details);
    if (smtp) {
      await sendMail(smtp, subject, body, rich).catch((e: Error) => {
        throw new AgentError(422, 'DELIVERY_FAILED', e.message);
      });
      return { status: 250, ms: Date.now() - at };
    }
    if (/^smtps?:/.test(ch.details)) throw new AgentError(400, 'NOT_DELIVERABLE', 'Email: smtp://user:password@smtp.example.com:587?to=you@example.com (add &from=… when the user name is not an address)');
    const to = ch.details.split(',').map((s) => s.trim()).filter(Boolean);
    if (!to.length || !to.every((x) => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$/.test(x))) throw new AgentError(400, 'NOT_DELIVERABLE', 'Email needs an address (sent with the server\'s sendmail) or an smtp:// URL');
    // The server's own mail system, when it has one.
    const r = await hostCmd(['sh', '-c', 'command -v sendmail >/dev/null 2>&1 || [ -x /usr/sbin/sendmail ] || exit 127; exec $(command -v sendmail || echo /usr/sbin/sendmail) -t -i'], 30_000, buildMessage({ from: `servix@${server}`, to }, subject, body, new Date(), rich).replace(/\r\n/g, '\n'));
    if (r.code === 127) throw new AgentError(422, 'DELIVERY_FAILED', 'This server has no mail system (sendmail). Use an smtp:// URL: smtp://user:password@smtp.example.com:587?to=you@example.com');
    if (r.code !== 0) throw new AgentError(422, 'DELIVERY_FAILED', `sendmail failed: ${(r.err || r.out).trim().split('\n').pop() ?? ''}`);
    return { status: 250, ms: Date.now() - at };
  }

  if (!/^https?:\/\/\S+$/.test(ch.details)) throw new AgentError(400, 'NOT_DELIVERABLE', `${ch.channel} needs a URL (https://…) before alerts can be sent to it`);
  let url = ch.details;
  let body: string;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (ch.channel === 'Slack') body = JSON.stringify({ text });
  else if (ch.channel === 'Discord') body = JSON.stringify({ content: text.slice(0, 1900) });
  else if (ch.channel === 'Telegram') {
    const u = new URL(ch.details);
    const chat = u.searchParams.get('chat_id');
    if (!chat) throw new AgentError(400, 'NOT_DELIVERABLE', 'Telegram URL: https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat id>');
    u.search = '';
    url = u.toString();
    const html = telegramNotice(notice(a, server));
    const send = (message: object) => fetch(url, { method: 'POST', headers, body: JSON.stringify({ chat_id: chat, link_preview_options: { is_disabled: true }, ...message }), signal: AbortSignal.timeout(10_000) });
    // Formatted; as plain text when Telegram refuses the formatting.
    let res = await send({ text: html, parse_mode: 'HTML' });
    if (res.status === 400) res = await send({ text: telegramPlain(html) });
    if (!res.ok) throw new AgentError(422, 'DELIVERY_FAILED', `Telegram answered HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 160)}`);
    return { status: res.status, ms: Date.now() - at };
  } else if (ch.channel === 'Push (Web)' && /\/message\?(.*&)?token=/.test(ch.details)) {
    // Gotify.
    body = JSON.stringify({ title: subject, message: a.description, priority: a.severity === 'Critical' ? 8 : 5 });
  } else if (ch.channel === 'Push (Web)' && pushKind(ch.details) === 'ntfy') {
    // ntfy: the body is the notification, the rest travels in headers (ASCII only).
    headers['content-type'] = 'text/plain; charset=utf-8';
    headers.title = subject.replace(/[^\x20-\x7e]/g, '?');
    headers.priority = a.severity === 'Critical' ? 'urgent' : a.severity === 'Warning' ? 'high' : 'default';
    headers.tags = a.severity === 'Critical' ? 'rotating_light' : a.severity === 'Warning' ? 'warning' : 'white_check_mark';
    body = a.description;
  } else body = JSON.stringify({ server, ...a, text });
  const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new AgentError(422, 'DELIVERY_FAILED', `${ch.channel} answered HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 160)}`);
  return { status: res.status, ms: Date.now() - at };
}

/** An ntfy topic URL is a host and one path segment (https://ntfy.sh/my-topic); anything longer is a generic webhook. Pure (tested). */
export function pushKind(details: string): 'ntfy' | 'webhook' {
  try {
    const u = new URL(details);
    return /^\/[A-Za-z0-9_-]{1,64}$/.test(u.pathname) && !u.search ? 'ntfy' : 'webhook';
  } catch {
    return 'webhook';
  }
}

/** Send a fired alert to every enabled channel; one failing channel never blocks the others. */
export async function notifyAll(a: AlertMessage): Promise<void> {
  const { channels } = await loadConfig();
  await Promise.all(
    channels
      .filter((c) => c.status === 'Enabled')
      .map((c) =>
        deliver(c, a).catch((e: Error) => {
          process.stderr.write(`${JSON.stringify({ t: new Date().toISOString(), service: 'host-agent', msg: 'alert delivery failed', channel: c.channel, error: e.message })}\n`);
        }),
      ),
  );
}
