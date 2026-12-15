// Author: RAUSHAN KUMAR CHAUDHARY
import type { LocaleOption, LocaleSettings } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWhich, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { removeShellVar, setShellVar, shellVars } from '../shell-vars.js';

const DEBIAN_LOCALE = '/etc/default/locale';
const LOCALE_CONF = '/etc/locale.conf';
const VCONSOLE = '/etc/vconsole.conf';
const DEB_KEYBOARD = '/etc/default/keyboard';
const DEB_CONSOLE = '/etc/default/console-setup';
const NAME = /^[A-Za-z0-9_.@-]{1,64}$/;
const MUSL_DEFAULT = 'C.UTF-8';
/** Hosts where nothing reads /etc/locale.conf (Alpine): a profile script applies it to login shells. */
const LOCALE_PROFILE = '/etc/profile.d/00-servix-locale.sh';

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
const langName = (code: string) => {
  try {
    return languageNames.of(code.split(/[_.@]/)[0]!) ?? code;
  } catch {
    return code;
  }
};

/** "en_US.utf8" and "en_US.UTF-8" are the same locale. */
export const normLocale = (l: string) => l.replace(/\.utf-?8/i, '.UTF-8');

async function debianStyle(): Promise<boolean> {
  return !!(await hostStat(DEBIAN_LOCALE)) || !!(await hostStat('/etc/debian_version'));
}

async function localePath() {
  return (await debianStyle()) ? DEBIAN_LOCALE : LOCALE_CONF;
}

async function generatedLocales(): Promise<string[]> {
  const r = await hostCmd(['locale', '-a']);
  const list = [...new Set(r.out.split('\n').map((s) => s.trim()).filter(Boolean).map(normLocale))];
  // musl (Alpine) has no locale database or `locale` tool: C and C.UTF-8 are built in.
  return list.length ? list : ['C', MUSL_DEFAULT];
}

/** Locales glibc can build (SUPPORTED lists "en_US.UTF-8 UTF-8"). */
async function supportedLocales(): Promise<string[]> {
  const t = (await hostRead('/usr/share/i18n/SUPPORTED')) ?? '';
  return t.split('\n').map((l) => l.trim().split(/\s+/)[0] ?? '').filter((l) => l && !l.startsWith('#')).map(normLocale);
}

const hasXkb = async () => !!((await hostStat('/usr/share/X11/xkb/rules/base.lst')) ?? (await hostStat('/usr/share/X11/xkb/rules/evdev.lst')));

/** XKB layouts ("us English (US)") from the keyboard database, else console keymap names. */
async function keyboards(): Promise<LocaleOption[]> {
  const base = (await hostRead('/usr/share/X11/xkb/rules/base.lst')) ?? (await hostRead('/usr/share/X11/xkb/rules/evdev.lst'));
  if (base) {
    const sect = /^! layout\n([\s\S]*?)(?:\n!|(?![\s\S]))/m.exec(base)?.[1] ?? '';
    const out = sect.split('\n').map((l) => /^\s+(\S+)\s+(.+)$/.exec(l)).filter((m): m is RegExpExecArray => !!m).map((m) => ({ value: m[1]!, label: m[2]!.trim() }));
    if (out.length) return out;
  }
  const r = await hostCmd(['find', '/usr/share/kbd/keymaps', '/usr/lib/kbd/keymaps', '/usr/share/keymaps', '(', '-name', '*.map.gz', '-o', '-name', '*.bmap.gz', '-o', '-name', '*.map', ')']);
  const names = r.out.split('\n').filter(Boolean).map((f) => f.replace(/.*\//, '').replace(/\.b?map(\.gz)?$/, ''));
  return [...new Set(names)].sort().map((v) => ({ value: v, label: v }));
}

async function fonts(): Promise<LocaleOption[]> {
  const r = await hostCmd(['sh', '-c', 'ls -1 /usr/share/consolefonts /usr/lib/kbd/consolefonts /usr/share/kbd/consolefonts 2>/dev/null | grep -E "\\.(psfu?|psf)(\\.gz)?$" | sort -u']);
  return r.out
    .split('\n')
    .filter(Boolean)
    .map((f) => ({ value: f.replace(/\.(psfu?|psf)(\.gz)?$/, ''), label: f.replace(/\.(psfu?|psf)(\.gz)?$/, '') }));
}

async function currentKeyboard(): Promise<string | null> {
  const deb = await hostRead(DEB_KEYBOARD);
  if (deb) return shellVars(deb).XKBLAYOUT || null;
  const r = await hostCmd(['localectl', 'status']);
  const x = /X11 Layout:\s*(\S+)/.exec(r.out)?.[1];
  if (x && x !== 'n/a' && x !== '(unset)' && (await hasXkb())) return x;
  return shellVars((await hostRead(VCONSOLE)) ?? '').KEYMAP || null;
}

async function currentFont(): Promise<string | null> {
  const deb = shellVars((await hostRead(DEB_CONSOLE)) ?? '');
  if (deb.FONT) return deb.FONT.replace(/\.(psfu?|psf)(\.gz)?$/, '');
  if (deb.FONTFACE && deb.FONTSIZE) {
    // console-setup names files by height ("8x16" → Fixed16), wide fonts as HEIGHTxWIDTH; CODESET "guess" follows the locale.
    const [a, b] = deb.FONTSIZE.split('x');
    const size = b == null ? a! : a === '8' ? b : b === '8' ? a : Number(a) < Number(b) ? `${b}x${a}` : `${a}x${b}`;
    const tail = `-${deb.FONTFACE}${size}`;
    if (deb.CODESET && deb.CODESET !== 'guess') return `${deb.CODESET}${tail}`;
    const have = (await fonts()).map((f) => f.value).filter((f) => f.endsWith(tail));
    return have.find((f) => f.startsWith('Lat15-')) ?? have.find((f) => f.startsWith('Uni2-')) ?? have[0] ?? null;
  }
  return shellVars((await hostRead(VCONSOLE)) ?? '').FONT || null;
}

export async function localeSettings(): Promise<LocaleSettings> {
  const path = await localePath();
  const vars = shellVars((await hostRead(path)) ?? '');
  const [generated, supported, kb, fl, keyboard, font] = await Promise.all([generatedLocales(), supportedLocales(), keyboards(), fonts(), currentKeyboard(), currentFont()]);
  // Alpine's own profile script defaults to C.UTF-8 when nothing is saved.
  const lang = normLocale(vars.LANG ?? ((await hostStat('/etc/alpine-release')) ? MUSL_DEFAULT : 'C'));
  const locales: LocaleOption[] = [...generated.map((l) => ({ value: l, label: l })), ...supported.filter((l) => !generated.includes(l)).map((l) => ({ value: l, label: l, generate: true }))];
  const langCodes = [...new Set([...generated, ...supported].map((l) => l.split(/[.@]/)[0]!).filter((c) => /^[a-z]{2,3}_[A-Z]{2}$/.test(c)))].sort();
  return {
    lang,
    language: vars.LANGUAGE ?? '',
    lcAll: vars.LC_ALL ?? '',
    keyboard,
    font,
    utf8: /\.UTF-8/i.test(lang),
    locales,
    languages: langCodes.map((c) => ({ value: c, label: `${langName(c)} (${c})` })),
    keyboards: kb,
    fonts: fl,
    configPath: path,
  };
}

/** Build a locale that is not compiled yet (locale-gen on Debian/Ubuntu, a langpack on Fedora, else localedef). */
async function ensureLocale(locale: string) {
  if (locale === 'C' || locale === 'POSIX' || (await generatedLocales()).includes(locale)) return;
  const name = locale.split('.')[0];
  // "de_DE" alone is the legacy charset SUPPORTED gives it (ISO-8859-1), not UTF-8.
  const listed = ((await hostRead('/usr/share/i18n/SUPPORTED')) ?? '').split('\n').map((l) => l.trim().split(/\s+/)).find((l) => normLocale(l[0] ?? '') === locale)?.[1];
  const charset = locale.split('.')[1]?.replace(/@.*/, '') ?? listed ?? 'UTF-8';
  const lang = name!.split('_')[0]!;
  const gen = await hostStat('/etc/locale.gen');
  if (gen && (await hostWhich('locale-gen'))) {
    const esc = locale.replace(/[.]/g, '\\.');
    await hostCmd(['sh', '-c', `grep -Eq "^[[:space:]]*${esc}[[:space:]]" /etc/locale.gen || { grep -Eq "^#[[:space:]]*${esc}[[:space:]]" /etc/locale.gen && sed -i -E "s/^#[[:space:]]*(${esc}[[:space:]])/\\1/" /etc/locale.gen || echo "${locale} ${charset}" >> /etc/locale.gen; }`]);
    await hostCmd(['locale-gen'], 10 * 60_000);
  } else if (await hostWhich('locale-gen')) await hostCmd(['locale-gen', locale], 10 * 60_000);
  else if (await hostWhich('dnf')) await hostCmd(['dnf', '-y', '-q', 'install', `glibc-langpack-${lang}`], 10 * 60_000);
  if (!(await generatedLocales()).includes(locale)) await hostCmd(['localedef', '-i', name!, '-f', charset, locale], 5 * 60_000);
  if (!(await generatedLocales()).includes(locale)) throw new AgentError(422, 'LOCALE_UNAVAILABLE', `${locale} could not be generated on this server`);
}

function checkName(v: unknown, what: string): string {
  if (typeof v !== 'string' || !NAME.test(v)) throw bad('INVALID_INPUT', `Invalid ${what}`);
  return v;
}

/** LANG / LANGUAGE / LC_ALL. Applies to new logins (and services after a restart). */
export async function setLocaleVars(body: Record<string, unknown>): Promise<{ ok: true }> {
  const path = await localePath();
  const cur = shellVars((await hostRead(path)) ?? '');
  const next = { LANG: cur.LANG ?? 'C.UTF-8', LANGUAGE: cur.LANGUAGE ?? '', LC_ALL: cur.LC_ALL ?? '' };
  if (body.lang != null) next.LANG = normLocale(checkName(body.lang, 'locale'));
  if (body.language != null) next.LANGUAGE = body.language === '' ? '' : checkName(body.language, 'language');
  if (body.lcAll != null) next.LC_ALL = body.lcAll === '' ? '' : normLocale(checkName(body.lcAll, 'locale'));
  await ensureLocale(next.LANG);
  if (next.LC_ALL) await ensureLocale(next.LC_ALL);
  const args = Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`);
  const viaSystemd = (await hostHasSystemd()) && (await hostCmd(['localectl', 'set-locale', ...args], 30_000)).code === 0;
  if (!viaSystemd) {
    let text = (await hostRead(path)) ?? '';
    for (const [k, v] of Object.entries(next)) text = v ? setShellVar(text, k, v) : removeShellVar(text, k);
    await hostWrite(path, text);
    if (path === LOCALE_CONF && !(await hostHasSystemd())) await hostWrite(LOCALE_PROFILE, '# Servix (My Server › Settings › System): apply /etc/locale.conf to login shells.\nif [ -r /etc/locale.conf ]; then set -a; . /etc/locale.conf; set +a; fi\n');
  }
  return { ok: true };
}

/** UTF-8 on/off: the same language and territory in UTF-8 or its legacy charset. */
export async function setUtf8(on: unknown): Promise<{ ok: true }> {
  const s = await localeSettings();
  const base = s.lang.split('.')[0]!;
  const target = on === true ? `${base}.UTF-8` : s.locales.find((l) => l.value.split('.')[0] === base && !/UTF-8/.test(l.value))?.value;
  if (!target) throw bad('NO_VARIANT', `${base} has no non-UTF-8 variant on this server`);
  return setLocaleVars({ lang: target });
}

export async function setKeyboard(v: unknown): Promise<{ ok: true }> {
  const layout = checkName(v, 'keyboard layout');
  if (!(await keyboards()).some((k) => k.value === layout)) throw bad('INVALID_INPUT', 'Unknown keyboard layout');
  const xkb = await hasXkb();
  // Without the XKB database the list holds console keymaps, which localectl sets with set-keymap.
  if ((await hostHasSystemd()) && (await hostCmd(['localectl', xkb ? 'set-x11-keymap' : 'set-keymap', layout], 30_000)).code === 0) return { ok: true };
  if (await hostStat(DEB_KEYBOARD)) {
    await hostWrite(DEB_KEYBOARD, setShellVar((await hostRead(DEB_KEYBOARD)) ?? '', 'XKBLAYOUT', layout));
    await hostCmd(['sh', '-c', 'command -v setupcon >/dev/null && setupcon -k --force </dev/null >/dev/null 2>&1 || true'], 30_000);
  } else await hostWrite(VCONSOLE, setShellVar((await hostRead(VCONSOLE)) ?? '', 'KEYMAP', layout));
  return { ok: true };
}

/** Console font ("" = distro default). Used on the local screen from the next boot (and now, when setfont/setupcon exists). */
export async function setConsoleFont(v: unknown): Promise<{ ok: true }> {
  const font = v === '' ? '' : checkName(v, 'font');
  if (font && !(await fonts()).some((f) => f.value === font)) throw bad('INVALID_INPUT', 'Unknown console font');
  if (await hostStat(DEB_CONSOLE)) {
    const file = font ? ((await hostCmd(['sh', '-c', `ls /usr/share/consolefonts/${font}.* 2>/dev/null | head -1`])).out.trim().split('/').pop() ?? font) : '';
    const text = (await hostRead(DEB_CONSOLE)) ?? '';
    await hostWrite(DEB_CONSOLE, file ? setShellVar(text, 'FONT', file) : removeShellVar(text, 'FONT'));
    await hostCmd(['sh', '-c', 'command -v setupcon >/dev/null && setupcon --font-only --force </dev/null >/dev/null 2>&1 || true'], 30_000);
  } else {
    const text = (await hostRead(VCONSOLE)) ?? '';
    await hostWrite(VCONSOLE, font ? setShellVar(text, 'FONT', font) : removeShellVar(text, 'FONT'));
  }
  return { ok: true };
}
