// Author: RAUSHAN KUMAR CHAUDHARY
import { ROLES, can, opens } from '@servix/permissions';
import { loginSchema } from '@servix/validation';
import { LANGUAGES, isLanguage, isRtlLanguage, setActiveLanguage, t, tk } from './index';

describe('i18n and workspace packages', () => {
  it('translates English keys and interpolates placeholders', () => {
    setActiveLanguage('en');
    expect(t('Save')).toBe('Save');
    expect(t('{count} containers', { count: 4 })).toBe('4 containers');
    expect(tk('Running')).toBe('Running');
  });

  it('loads non-English dictionaries from the web panel locale files', () => {
    setActiveLanguage('ja');
    const translated = t('Save');
    expect(typeof translated).toBe('string');
    expect(translated.length).toBeGreaterThan(0);
    setActiveLanguage('en');
  });

  it('recognizes the 11 supported languages and marks Arabic as RTL', () => {
    expect(Object.keys(LANGUAGES)).toHaveLength(11);
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('ar')).toBe(true);
    expect(isLanguage('xx')).toBe(false);
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
  });

  it('imports and runs @servix/permissions and @servix/validation', () => {
    expect(ROLES).toEqual(['owner', 'admin', 'operator', 'viewer']);
    expect(can('owner', 'server:manage', { hostOwner: true })).toBe(true);
    expect(can('viewer', 'server:manage', { hostOwner: true })).toBe(false);
    expect(opens('operator', ['docker'], 'docker')).toBe(true);
    expect(opens('operator', ['docker'], 'vms')).toBe(false);

    const valid = loginSchema.safeParse({ email: 'admin@example.com', password: 'password123', rememberMe: true });
    expect(valid.success).toBe(true);
  });
});
