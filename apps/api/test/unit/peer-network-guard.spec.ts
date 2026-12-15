// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import {
  isBlockedIpAddress,
  parsePeerTargetUrl,
  resolveSafePeerTarget,
} from '../../src/modules/connect/shared/peer-network-guard.js';

describe('Servix Connect SSRF & Network Guard', () => {
  it('blocks cloud metadata, link-local, multicast, unspecified, and loopback by default', () => {
    expect(isBlockedIpAddress('169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('100.100.100.200')).toBe(true);
    expect(isBlockedIpAddress('::ffff:169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('::ffff:a9fe:a9fe')).toBe(true);
    expect(isBlockedIpAddress('::ffff:7f00:1', { allowLoopback: false })).toBe(true);
    expect(isBlockedIpAddress('0:0:0:0:0:ffff:7f00:1', { allowLoopback: false })).toBe(true);
    expect(isBlockedIpAddress('64:ff9b::169.254.169.254')).toBe(true);
    expect(isBlockedIpAddress('fe80::1')).toBe(true);
    expect(isBlockedIpAddress('fd00:ec2::254')).toBe(true);
    expect(isBlockedIpAddress('0.0.0.0')).toBe(true);
    expect(isBlockedIpAddress('224.0.0.1')).toBe(true);
    expect(isBlockedIpAddress('127.0.0.1', { allowLoopback: false })).toBe(true);
    expect(isBlockedIpAddress('::1', { allowLoopback: false })).toBe(true);
  });

  it('allows private LAN, Tailscale CGNAT, and IPv6 ULA addresses', () => {
    expect(isBlockedIpAddress('192.168.1.100')).toBe(false);
    expect(isBlockedIpAddress('::ffff:c0a8:164')).toBe(false);
    expect(isBlockedIpAddress('10.20.30.40')).toBe(false);
    expect(isBlockedIpAddress('172.16.5.9')).toBe(false);
    expect(isBlockedIpAddress('100.64.10.20')).toBe(false);
    expect(isBlockedIpAddress('fd12:3456:789a::10')).toBe(false);
    expect(isBlockedIpAddress('127.0.0.1', { allowLoopback: true })).toBe(false);
    expect(isBlockedIpAddress('::ffff:7f00:1', { allowLoopback: true })).toBe(false);
  });

  it('parses URLs safely and rejects non-HTTP(S) schemes and embedded credentials', () => {
    expect(parsePeerTargetUrl('192.168.1.101', 3210).toString()).toBe('http://192.168.1.101:3210/');
    expect(parsePeerTargetUrl('https://prod.internal:8443/extra?x=1').toString()).toBe('https://prod.internal:8443/');
    expect(() => parsePeerTargetUrl('file:///etc/passwd')).toThrow();
    expect(() => parsePeerTargetUrl('http://user:pass@192.168.1.101')).toThrow();
  });

  it('rejects metadata hosts, internal DB/Redis ports, IPv6-mapped bypass URLs, and self-loopback port', async () => {
    await expect(resolveSafePeerTarget(new URL('http://metadata.google.internal'))).rejects.toThrow();
    await expect(resolveSafePeerTarget(new URL('http://169.254.169.254'))).rejects.toThrow();
    await expect(resolveSafePeerTarget(new URL('http://[::ffff:169.254.169.254]'))).rejects.toThrow();
    await expect(
      resolveSafePeerTarget(new URL('http://[::ffff:127.0.0.1]:3210'), { allowLoopback: false }),
    ).rejects.toThrow();
    await expect(resolveSafePeerTarget(new URL('http://192.168.1.101:5432'))).rejects.toThrow();
    await expect(resolveSafePeerTarget(new URL('http://192.168.1.101:6379'))).rejects.toThrow();
    await expect(
      resolveSafePeerTarget(new URL('http://127.0.0.1:3221'), { allowLoopback: true, blockedLoopbackPort: 3221 }),
    ).rejects.toThrow();
    await expect(
      resolveSafePeerTarget(new URL('http://[::ffff:127.0.0.1]:3221'), { allowLoopback: true, blockedLoopbackPort: 3221 }),
    ).rejects.toThrow();

    const ok = await resolveSafePeerTarget(new URL('http://192.168.1.101:3210'), { allowLoopback: false });
    expect(ok.pinnedIp).toBe('192.168.1.101');
    expect(ok.family).toBe(4);
  });
});
