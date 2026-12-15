// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { formatSysctlFile, parseSysctlFile } from '../src/settings/advanced/kernel.js';
import { slotFor, slug } from '../src/settings/backup/jobs.js';
import { formatHostsLine, parseHostsLine } from '../src/settings/dns/write-hosts.js';
import { parseResolvedConf } from '../src/settings/dns/write-resolver.js';

describe('/etc/hosts lines', () => {
  it('reads address, name, aliases and the trailing comment', () => {
    expect(parseHostsLine('10.0.0.5\tnas.lan nas storage\t# the big one')).toEqual({ ip: '10.0.0.5', hostname: 'nas.lan', aliases: ['nas', 'storage'], comment: 'the big one' });
    expect(parseHostsLine('::1 ip6-localhost ip6-loopback')).toEqual({ ip: '::1', hostname: 'ip6-localhost', aliases: ['ip6-loopback'], comment: '' });
  });
  it('skips blank lines, comments and lines without a name', () => {
    for (const line of ['', '   ', '# 10.0.0.1 gone', '10.0.0.1']) expect(parseHostsLine(line)).toBeNull();
  });
  it('writes a line that reads back the same', () => {
    const e = { ip: '192.168.1.9', hostname: 'printer', aliases: ['hp'], comment: 'office' };
    expect(parseHostsLine(formatHostsLine(e))).toEqual(e);
  });
});

describe('resolved.conf', () => {
  it('keeps the last assignment of each key and ignores comments and sections', () => {
    expect(parseResolvedConf('[Resolve]\n#DNSSEC=yes\nDNSSEC=no\nLLMNR = resolve\n# /etc/systemd/resolved.conf.d/zz.conf\nDNSSEC=allow-downgrade\n')).toEqual({ DNSSEC: 'allow-downgrade', LLMNR: 'resolve' });
  });
});

describe('sysctl.d file', () => {
  it('parses key = value lines', () => {
    expect(parseSysctlFile('# comment\n; other\nvm.swappiness = 10\nnet.ipv4.ip_forward=1\n-kernel.unknown = 3\n')).toEqual({ 'vm.swappiness': '10', 'net.ipv4.ip_forward': '1', 'kernel.unknown': '3' });
  });
  it('round-trips, sorted by key', () => {
    const v = { 'vm.swappiness': '10', 'fs.file-max': '100000' };
    const text = formatSysctlFile(v);
    expect(parseSysctlFile(text)).toEqual(v);
    expect(text.indexOf('fs.file-max')).toBeLessThan(text.indexOf('vm.swappiness'));
  });
});

describe('backup schedule', () => {
  const now = { ymd: '2026-10-05', hour: 3, minute: 30, weekday: 1, day: 5 };
  it('gives the slot only once the time has passed', () => {
    expect(slotFor({ schedule: 'daily', time: '03:00', weekday: 0 }, now)).toBe('2026-10-05');
    expect(slotFor({ schedule: 'daily', time: '04:00', weekday: 0 }, now)).toBeNull();
    expect(slotFor({ schedule: 'hourly', time: '00:15', weekday: 0 }, now)).toBe('2026-10-05T3');
    expect(slotFor({ schedule: 'hourly', time: '00:45', weekday: 0 }, now)).toBeNull();
  });
  it('runs weekly jobs on their day and monthly jobs on the 1st', () => {
    expect(slotFor({ schedule: 'weekly', time: '03:00', weekday: 1 }, now)).toBe('2026-10-05');
    expect(slotFor({ schedule: 'weekly', time: '03:00', weekday: 2 }, now)).toBeNull();
    expect(slotFor({ schedule: 'monthly', time: '03:00', weekday: 0 }, now)).toBeNull();
    expect(slotFor({ schedule: 'monthly', time: '03:00', weekday: 0 }, { ...now, ymd: '2026-11-01', day: 1 })).toBe('2026-11');
  });
  it('never schedules manual jobs', () => {
    expect(slotFor({ schedule: 'manual', time: '03:00', weekday: 0 }, now)).toBeNull();
  });
  it('makes archive-safe names', () => {
    expect(slug('Config & Home folders!')).toBe('config-home-folders');
    expect(slug('***')).toBe('backup');
  });
});

describe('backup: RAID state and off-site targets', () => {
  it('reads arrays, their drives and a missing member from /proc/mdstat', async () => {
    const { parseMdstat } = await import('../src/settings/backup/real.js');
    expect(parseMdstat('Personalities : \nunused devices: <none>\n')).toMatchObject({ status: 'None', arrays: [] });
    const healthy = parseMdstat('Personalities : [raid1]\nmd0 : active raid1 sdb1[1] sda1[0] nvme0n1p2[2](S)\n      976630464 blocks super 1.2 [2/2] [UU]\n\nunused devices: <none>\n');
    expect(healthy).toMatchObject({ status: 'Healthy', type: 'raid1', arrays: ['md0'], parityCount: 0, usableBytes: 976630464 * 1024 });
    expect([...healthy.members]).toEqual([['sdb', 'Data'], ['sda', 'Data'], ['nvme0n1', 'Spare']]);
    const degraded = parseMdstat('md1 : active raid6 sdc[0] sdd[1](F) sde[2] sdf[3]\n      1953260544 blocks super 1.2 level 6 [4/3] [U_UU]\n');
    expect(degraded).toMatchObject({ status: 'Degraded', type: 'raid6', parityCount: 2 });
    expect(degraded.members.get('sdd')).toBe('Failed');
  });

  it('accepts a folder, an rsync target or an rclone remote and nothing a shell could misread', async () => {
    const { targetKind } = await import('../src/settings/backup/dr.js');
    expect(targetKind('/mnt/usb/backups')).toBe('local');
    expect(targetKind('backup@nas.lan:/srv/backups')).toBe('rsync');
    expect(targetKind('b2:my-bucket/server')).toBe('rclone');
    for (const bad of ['relative/path', '/mnt/usb; rm -rf /', "/mnt/it's", '/mnt/$(id)', 'user@host:/a`b`', 'remote:a|b', '']) expect(targetKind(bad), bad).toBeNull();
  });
});

describe('monitoring: alert rules and channels', () => {
  it('compares numbers by the rule\'s condition and fires state rules while something is wrong', async () => {
    const { breaks, describe: say } = await import('../src/settings/monitoring/evaluate.js');
    const rule = (metric: string, condition: string, threshold: string) => ({ metric, condition, threshold });
    expect(breaks(rule('CPU', '>', '80%'), { value: 81 })).toBe(true);
    expect(breaks(rule('CPU', '>', '80%'), { value: 80 })).toBe(false);
    expect(breaks(rule('Certificate', '<', '14'), { value: 9, of: 'example.com' })).toBe(true);
    expect(breaks(rule('Certificate', '<', '14'), { value: 30 })).toBe(false);
    expect(breaks(rule('Temperature', '>=', '85'), { value: 85 })).toBe(true);
    // No reading (no sensor, no certificate) never fires.
    expect(breaks(rule('Temperature', '>', '85'), { value: null })).toBe(false);
    expect(breaks(rule('Load', '>', 'lots'), { value: 99 })).toBe(false);
    expect(breaks(rule('Service', '=', 'Down'), { value: null, wrong: ['nginx'] })).toBe(true);
    expect(breaks(rule('Service', '=', 'sshd'), { value: null, wrong: ['nginx'] })).toBe(false);
    expect(breaks(rule('Backup', '=', 'Failed'), { value: null, wrong: [] })).toBe(false);
    expect(say(rule('Certificate', '<', '14'), { value: 9, of: 'example.com' })).toBe('The certificate for example.com has 9 days left (below 14)');
    expect(say(rule('Filesystem', '>', '90%'), { value: 93, of: '/mnt/data' })).toBe('/mnt/data is 93% full (above 90%)');
    expect(say(rule('Container', '=', 'Exited'), { value: null, wrong: ['a', 'b', 'c', 'd'] })).toBe('Exited containers: a, b, c…');
  });

  it('finds the fullest real file system', async () => {
    const { fullestFilesystem } = await import('../src/settings/monitoring/evaluate.js');
    const df = ['Filesystem 1024-blocks Used Available Capacity Mounted on', 'tmpfs 2392456 2392000 456 100% /run', '/dev/mapper/vg-lv 489592144 219800000 248900000 47% /', '/dev/sdb1 1000 930 70 93% /mnt/my data', '/dev/loop3 100 100 0 100% /snap/core/1', 'overlay 100 99 1 99% /var/lib/docker/overlay2/x/merged'].join('\n');
    expect(fullestFilesystem(df)).toEqual({ value: 93, of: '/mnt/my data' });
    expect(fullestFilesystem('')).toEqual({ value: null });
  });

  it('reads an SMTP URL, hides its password and writes a correct message', async () => {
    const { buildMessage, maskSmtpUrl, parseSmtpUrl } = await import('../src/settings/monitoring/smtp.js');
    expect(parseSmtpUrl('smtp://ops%40example.com:p%40ss@smtp.example.com:587?to=a@example.org,b@example.org')).toEqual({ host: 'smtp.example.com', port: 587, implicitTls: false, user: 'ops@example.com', password: 'p@ss', from: 'ops@example.com', to: ['a@example.org', 'b@example.org'] });
    expect(parseSmtpUrl('smtps://apikey:secret@smtp.sendgrid.net?to=a@example.org&from=server@example.org')).toMatchObject({ port: 465, implicitTls: true, from: 'server@example.org' });
    // A user name that is not an address needs from=; a recipient is always needed.
    expect(parseSmtpUrl('smtp://apikey:secret@smtp.example.com?to=a@example.org')).toBeNull();
    expect(parseSmtpUrl('smtp://ops@example.com:x@smtp.example.com')).toBeNull();
    expect(parseSmtpUrl('https://example.com/hook')).toBeNull();
    expect(maskSmtpUrl('smtp://ops%40example.com:p%40ss@smtp.example.com:587?to=a@example.org')).toBe('smtp://ops%40example.com:••••••@smtp.example.com:587?to=a@example.org');
    expect(maskSmtpUrl('https://hooks.slack.com/services/T/B/x')).toBe('https://hooks.slack.com/services/T/B/x');
    // No password: the port and the addresses in the query stay as they are.
    expect(maskSmtpUrl('smtp://localhost:1025?to=ops@example.org&from=server@example.org')).toBe('smtp://localhost:1025?to=ops@example.org&from=server@example.org');
    const msg = buildMessage({ from: 'server@example.org', to: ['a@example.org'] }, 'Disk füll\r\nBcc: evil@example.org', 'line one\n.hidden\nend', new Date(0));
    expect(msg).toContain('Subject: =?UTF-8?B?');
    expect(msg).not.toMatch(/^Bcc:/m);
    expect(msg.endsWith('\r\n\r\nline one\r\n..hidden\r\nend\r\n')).toBe(true);
  });

  it('writes an email with both sides and its pictures inside, and the same alert for Telegram', async () => {
    const { buildMessage } = await import('../src/settings/monitoring/smtp.js');
    const { emailImages, renderEmail, telegramButton, telegramNotice } = await import('@servix/events');
    const notice = { icon: 'alert', tone: 'danger', label: 'Critical alert', title: 'Disk <full>', text: 'Usage is 93% & rising', rows: [{ label: 'Severity', value: 'Critical', tone: 'danger' }], action: { label: 'Open in Servix', url: 'https://panel.example.org/systems' }, footer: 'Sent by Servix' } as const;
    const mail = renderEmail(notice);
    expect(mail.html).toContain('Disk &lt;full&gt;');
    expect(mail.html).not.toContain('<full>');
    expect(mail.text).toBe('CRITICAL ALERT\nDisk <full>\n\nUsage is 93% & rising\n\nSeverity: Critical\n\nOpen in Servix: https://panel.example.org/systems\n\n— Sent by Servix');
    // Only the pictures this email shows: the logo and its own icon.
    const images = emailImages(mail.html);
    expect(images.map((i) => i.cid)).toEqual(['logo@servix', 'icon-alert@servix']);
    const msg = buildMessage({ from: 'server@example.org', to: ['a@example.org'] }, 'Disk', mail.text, new Date(0), { html: mail.html, images });
    expect(msg).toMatch(/^Content-Type: multipart\/related; type="multipart\/alternative"; boundary="rel-0\.\w+"$/m);
    expect(msg).toContain('Content-ID: <icon-alert@servix>');
    const html = /Content-Type: text\/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--alt-/.exec(msg)![1]!;
    expect(Buffer.from(html, 'base64').toString()).toBe(mail.html);
    // No line longer than a mail server takes.
    expect(Math.max(...msg.split('\r\n').map((l) => l.length))).toBeLessThan(999);
    expect(msg.endsWith('--\r\n')).toBe(true);

    expect(telegramNotice(notice)).toBe('🚨 CRITICAL ALERT\n<b>Disk &lt;full&gt;</b>\n\n<blockquote>Usage is 93% &amp; rising</blockquote>\n\n🔴 Severity: <b>Critical</b>');
    expect(telegramButton(notice)).toEqual({ inline_keyboard: [[{ text: 'Open in Servix', url: 'https://panel.example.org/systems' }]] });
    // Telegram takes no button for an address only this machine can open.
    expect(telegramButton({ ...notice, action: { label: 'Open', url: 'http://localhost:3210/systems' } })).toBeUndefined();
  });

  it('turns what an AI wrote into Telegram messages that are complete in themselves', async () => {
    const { telegramFromMarkdown, telegramPlain } = await import('@servix/events');
    const [one, ...more] = telegramFromMarkdown('## Plan\n\nDo **this** and *that* with `a*b` — see [the board](https://example.org/b?x=1&y=2).\n- [x] done <1>\n- open snake_case_name\n\n| A | B |\n|---|---|\n| 1 | 22 |\n\n```sh\nls <dir>\n```');
    expect(more).toEqual([]);
    expect(one).toBe('<b>Plan</b>\n\nDo <b>this</b> and <i>that</i> with <code>a*b</code> — see <a href="https://example.org/b?x=1&amp;y=2">the board</a>.\n☑ done &lt;1&gt;\n• open snake_case_name\n\n<pre>A │ B\n──┼───\n1 │ 22</pre>\n\n<pre><code class="language-sh">ls &lt;dir&gt;</code></pre>');
    expect(telegramPlain(one!)).toContain('see the board (https://example.org/b?x=1&y=2).');
    // A wide table does not fit a phone in fixed-width type: each row becomes a record.
    expect(telegramFromMarkdown('| Server | What happened during the night |\n|---|---|\n| tower | The backup **failed** |')).toEqual(['• <b>tower</b>\n   What happened during the night: The backup failed']);
    // A long answer is cut between lines and inside long code, never inside a tag.
    const long = telegramFromMarkdown(`${'word '.repeat(3000)}\n\`\`\`\n${'x'.repeat(9000)}\n${'line\n'.repeat(2000)}\`\`\``);
    expect(long.length).toBeGreaterThan(5);
    for (const piece of long) {
      expect(piece.length).toBeLessThanOrEqual(4096);
      expect(piece.split('<pre>').length).toBe(piece.split('</pre>').length);
    }
    expect(telegramFromMarkdown('  \n')).toEqual([]);
  });

  it('tells an ntfy topic from a generic webhook', async () => {
    const { pushKind } = await import('../src/settings/monitoring/notify.js');
    expect(pushKind('https://ntfy.sh/my-server-alerts')).toBe('ntfy');
    expect(pushKind('https://example.com/hooks/alerts/in')).toBe('webhook');
    expect(pushKind('https://gotify.example.com/message?token=abc')).toBe('webhook');
  });
});

describe('VM console', () => {
  it('turns a VNC display into its TCP port', async () => {
    const { vncPort } = await import('../src/vm/console-relay.js');
    expect(vncPort('127.0.0.1:0\n')).toBe(5900);
    expect(vncPort(':12')).toBe(5912);
    expect(vncPort('0.0.0.0:5903')).toBe(5903);
    expect(vncPort('')).toBeNull();
  });
});

describe('storage: RAID members', () => {
  it('lists the devices of running arrays, failed and spare ones included', async () => {
    const { raidMembers } = await import('../src/storage/ops.js');
    const m = raidMembers('Personalities : [raid1]\nmd127 : active raid1 sdc[1](F) sdb[0]\n      203776 blocks super 1.2 [2/1] [U_]\nmd0 : active raid5 nvme0n1p2[0] sdd1[2](S)\nunused devices: <none>\n');
    expect([...m]).toEqual([['sdc', 'md127'], ['sdb', 'md127'], ['nvme0n1p2', 'md0'], ['sdd1', 'md0']]);
  });
});

describe('systemd-boot: kernel parameters', () => {
  it('keeps each entry\'s root file system settings unless the new parameters name them', async () => {
    const { keepRoot } = await import('../src/settings/boot/systemd-boot.js');
    expect(keepRoot('root=UUID=1111 rw quiet splash', 'loglevel=3')).toBe('root=UUID=1111 rw loglevel=3');
    expect(keepRoot('root=UUID=1111 rw rd.luks.name=abc=cryptroot', 'root=/dev/sda2 ro quiet')).toBe('rd.luks.name=abc=cryptroot root=/dev/sda2 ro quiet');
    expect(keepRoot('root=UUID=1111 rw quiet', '')).toBe('root=UUID=1111 rw');
  });
});

describe('software RAID (mdadm)', () => {
  const detail = `/dev/md0:
           Version : 1.2
        Raid Level : raid5
        Array Size : 405504 (396.00 MiB 415.24 MB)
      Raid Devices : 3
     Total Devices : 4
             State : clean, degraded, recovering
    Active Devices : 2
    Rebuild Status : 12% complete

              Name : host:0  (local to host host)
              UUID : 6f2a1c3e:9b1d4a77:0c5e88aa:1f2b3c4d
            Events : 21

    Number   Major   Minor   RaidDevice State
       0       7       10        0      active sync   /dev/loop10
       4       7       13        1      spare rebuilding   /dev/loop13
       3       7       12        2      active sync   /dev/loop12

       1       7       11        -      faulty   /dev/loop11
`;

  it('reads level, state, size, progress and each drive from mdadm --detail', async () => {
    const { parseMdadmDetail, canLoseDrive } = await import('../src/settings/backup/raid/detail.js');
    const a = parseMdadmDetail(detail);
    expect(a).toMatchObject({ level: 'raid5', status: 'Rebuilding', sizeBytes: 405504 * 1024, raidDevices: 3, progress: 'Rebuild 12%', uuid: '6f2a1c3e:9b1d4a77:0c5e88aa:1f2b3c4d' });
    expect(a.members).toEqual([
      { device: '/dev/loop10', state: 'active' },
      { device: '/dev/loop13', state: 'rebuilding' },
      { device: '/dev/loop12', state: 'active' },
      { device: '/dev/loop11', state: 'faulty' },
    ]);
    // Two of three working: a RAID 5 cannot give up another one.
    expect(canLoseDrive(a)).toBe(false);
    expect(canLoseDrive({ level: 'raid5', raidDevices: 3, members: a.members.map((m) => ({ ...m, state: 'active' as const })).slice(0, 3) })).toBe(true);
    expect(canLoseDrive({ level: 'raid1', raidDevices: 2, members: [{ device: '/dev/sdb', state: 'active' }] })).toBe(false);
    expect(canLoseDrive({ level: 'raid0', raidDevices: 2, members: [{ device: '/dev/sdb', state: 'active' }, { device: '/dev/sdc', state: 'active' }] })).toBe(false);
    expect(parseMdadmDetail(detail.replace('clean, degraded, recovering', 'clean, degraded').replace(/.*Rebuild Status.*\n/, ''))).toMatchObject({ status: 'Degraded', progress: null });
    expect(parseMdadmDetail(detail.replace('clean, degraded, recovering', 'clean')).status).toBe('Healthy');
  });

  it('keeps mdadm.conf in step: one ARRAY line per array, the rest untouched', async () => {
    const { withArrayLine } = await import('../src/settings/backup/raid/detail.js');
    const conf = 'HOMEHOST <system>\nMAILADDR root\nARRAY /dev/md1 metadata=1.2 UUID=aaaa:bbbb:cccc:dddd\n';
    const added = withArrayLine(conf, '1111:2222:3333:4444', 'ARRAY /dev/md0 metadata=1.2 UUID=1111:2222:3333:4444');
    expect(added).toBe(`${conf}ARRAY /dev/md0 metadata=1.2 UUID=1111:2222:3333:4444\n`);
    expect(withArrayLine(added, '1111:2222:3333:4444', 'ARRAY /dev/md0 metadata=1.2 UUID=1111:2222:3333:4444')).toBe(added);
    expect(withArrayLine(added, '1111:2222:3333:4444', null)).toBe(conf);
  });

  it('counts loop and NVMe members as whole drives in /proc/mdstat', async () => {
    const { parseMdstat } = await import('../src/settings/backup/real.js');
    const m = parseMdstat('md0 : active raid1 loop11[1] loop10[0] nvme0n1p2[2](S)\n      203776 blocks super 1.2 [2/2] [UU]\n');
    expect([...m.members.keys()].sort()).toEqual(['loop10', 'loop11', 'nvme0n1']);
  });
});
