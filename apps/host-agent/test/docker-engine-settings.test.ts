// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { changedKeys, formOf, parseDaemonJson, withForm } from '../src/docker/daemon-config.js';

const FILE = { 'log-driver': 'json-file', 'log-opts': { 'max-size': '10m', 'max-file': '3', compress: 'true' }, 'default-address-pools': [{ base: '10.0.0.0/8', size: 24 }], dns: ['1.1.1.1'] };

describe('Docker engine settings', () => {
  it('reads the file, an empty one and a broken one', () => {
    expect(parseDaemonJson('')).toEqual({});
    expect(parseDaemonJson('{"debug":true}')).toEqual({ debug: true });
    expect(parseDaemonJson('{"debug":')).toBeNull();
    expect(parseDaemonJson('[1]')).toBeNull();
  });
  it('shows the form fields of a file', () => {
    expect(formOf(FILE)).toEqual({ logDriver: 'json-file', logMaxSize: '10m', logMaxFile: '3', registryMirrors: [], insecureRegistries: [], dns: ['1.1.1.1'], liveRestore: false, debug: false });
  });
  it('writes the form into the file and keeps what the form does not know', () => {
    const next = withForm(FILE, { logMaxSize: '50M', registryMirrors: ['https://mirror.example.com', ' '], dns: [], liveRestore: true, debug: false });
    expect(next['default-address-pools']).toEqual(FILE['default-address-pools']);
    expect(next['log-opts']).toEqual({ 'max-size': '50m', 'max-file': '3', compress: 'true' });
    expect(next['registry-mirrors']).toEqual(['https://mirror.example.com']);
    expect(next).not.toHaveProperty('dns');
    expect(next['live-restore']).toBe(true);
    expect(next).not.toHaveProperty('debug');
    expect(changedKeys(FILE, next)).toEqual(['dns', 'live-restore', 'log-opts', 'registry-mirrors']);
    expect(changedKeys(FILE, withForm(FILE, formOf(FILE)))).toEqual([]);
  });
  it('drops the size limits for a log driver that would refuse them', () => {
    const next = withForm(FILE, { logDriver: 'journald' });
    expect(next['log-driver']).toBe('journald');
    expect(next['log-opts']).toEqual({ compress: 'true' });
    expect(withForm({}, { logDriver: '', logMaxSize: '', logMaxFile: '' })).toEqual({});
  });
  it('refuses values the engine could not start with', () => {
    expect(() => withForm({}, { logMaxSize: 'ten' })).toThrow(/Largest log file/);
    expect(() => withForm({}, { logMaxFile: '0' })).toThrow(/Log files kept/);
    expect(() => withForm({}, { registryMirrors: ['mirror.example.com'] })).toThrow(/Registry mirrors/);
    expect(() => withForm({}, { dns: ['one.one.one.one'] })).toThrow(/DNS servers/);
    expect(() => withForm({}, { insecureRegistries: ['bad host'] })).toThrow(/without TLS/);
  });
});
