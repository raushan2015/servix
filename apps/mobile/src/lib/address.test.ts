// Author: RAUSHAN KUMAR CHAUDHARY
import { flipAddressScheme, hasExplicitScheme, isPrivateHostname, parseServerAddress } from './address';

describe('address rules (§2.1 & §2.3)', () => {
  it('identifies private, Tailscale, local and IPv6 ULA/link-local addresses', () => {
    expect(isPrivateHostname('localhost')).toBe(true);
    expect(isPrivateHostname('127.0.0.1')).toBe(true);
    expect(isPrivateHostname('10.0.1.5')).toBe(true);
    expect(isPrivateHostname('192.168.1.10')).toBe(true);
    expect(isPrivateHostname('172.16.0.1')).toBe(true);
    expect(isPrivateHostname('172.31.255.254')).toBe(true);
    expect(isPrivateHostname('172.15.0.1')).toBe(false);
    expect(isPrivateHostname('172.32.0.1')).toBe(false);
    expect(isPrivateHostname('100.64.0.1')).toBe(true);
    expect(isPrivateHostname('100.101.102.103')).toBe(true);
    expect(isPrivateHostname('100.127.255.254')).toBe(true);
    expect(isPrivateHostname('100.63.0.1')).toBe(false);
    expect(isPrivateHostname('100.128.0.1')).toBe(false);
    expect(isPrivateHostname('myserver.local')).toBe(true);
    expect(isPrivateHostname('homelab.ts.net')).toBe(true);
    expect(isPrivateHostname('[fd12:3456:789a::1]')).toBe(true);
    expect(isPrivateHostname('[fe80::1]')).toBe(true);
    expect(isPrivateHostname('panel.example.com')).toBe(false);
    expect(isPrivateHostname('203.0.113.10')).toBe(false);
  });

  it('defaults to http:// for private addresses and https:// for public ones when no scheme is given', () => {
    const lan = parseServerAddress('192.168.1.10:3210');
    expect(lan).toEqual({
      url: 'http://192.168.1.10:3210',
      hostname: '192.168.1.10',
      host: '192.168.1.10:3210',
      security: 'http-private',
      isPrivate: true,
    });

    const tailscale = parseServerAddress('100.101.102.103:3210/');
    expect(tailscale?.url).toBe('http://100.101.102.103:3210');
    expect(tailscale?.security).toBe('http-private');

    const tsNetFunnel = parseServerAddress('demo-server.tail1234.ts.net');
    expect(tsNetFunnel).toEqual({
      url: 'https://demo-server.tail1234.ts.net',
      hostname: 'demo-server.tail1234.ts.net',
      host: 'demo-server.tail1234.ts.net',
      security: 'https',
      isPrivate: true,
    });
    expect(hasExplicitScheme('demo-server.tail1234.ts.net')).toBe(false);
    expect(flipAddressScheme(tsNetFunnel!).url).toBe('http://demo-server.tail1234.ts.net');

    const tsNetWithPort = parseServerAddress('homelab.ts.net:3210');
    expect(tsNetWithPort?.url).toBe('http://homelab.ts.net:3210');
    expect(tsNetWithPort?.security).toBe('http-private');

    const pub = parseServerAddress('panel.example.com');
    expect(pub).toEqual({
      url: 'https://panel.example.com',
      hostname: 'panel.example.com',
      host: 'panel.example.com',
      security: 'https',
      isPrivate: false,
    });
  });

  it('flags plain http:// on a public address as http-public so the app asks before connecting', () => {
    const unencryptedPublic = parseServerAddress('http://panel.example.com:3210');
    expect(unencryptedPublic?.security).toBe('http-public');
    expect(unencryptedPublic?.isPrivate).toBe(false);
  });

  it('returns null for empty or invalid addresses', () => {
    expect(parseServerAddress('')).toBeNull();
    expect(parseServerAddress('   ')).toBeNull();
    expect(parseServerAddress('ftp://panel.example.com')).toBeNull();
  });
});
