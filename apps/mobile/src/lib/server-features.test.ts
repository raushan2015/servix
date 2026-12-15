// Author: RAUSHAN KUMAR CHAUDHARY
import {
  OLDEST_SUPPORTED_RELEASE,
  isVersionAtLeast,
  parseSemver,
  requiredVersionFor,
  supportsFeature,
} from './server-features';

describe('server-features (§12)', () => {
  it('parses release tags and dev versions', () => {
    expect(parseSemver('v1.0.315')).toEqual([1, 0, 315]);
    expect(parseSemver('1.2.0')).toEqual([1, 2, 0]);
    expect(parseSemver('dev')).toBe('dev');
    expect(parseSemver('invalid')).toBeNull();
  });

  it('treats dev as the newest version and compares semver releases', () => {
    expect(OLDEST_SUPPORTED_RELEASE).toBe('v1.0.316');
    expect(isVersionAtLeast('dev', '99.0.0')).toBe(true);
    expect(isVersionAtLeast('v1.0.316', 'v1.0.315')).toBe(true);
    expect(isVersionAtLeast('v1.0.314', 'v1.0.315')).toBe(false);
    expect(supportsFeature('v1.0.316', 'dockerContainers')).toBe(true);
    expect(supportsFeature('dev', 'aiChat')).toBe(true);
    expect(requiredVersionFor('panel')).toBe('v1.0.316');
  });
});
