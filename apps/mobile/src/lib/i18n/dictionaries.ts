// Author: RAUSHAN KUMAR CHAUDHARY
import ar from '../../../../web/src/locales/ar.json';
import en from '../../../../web/src/locales/en.json';
import hi from '../../../../web/src/locales/hi.json';
import ja from '../../../../web/src/locales/ja.json';
import ko from '../../../../web/src/locales/ko.json';
import my from '../../../../web/src/locales/my.json';
import ne from '../../../../web/src/locales/ne.json';
import ru from '../../../../web/src/locales/ru.json';
import si from '../../../../web/src/locales/si.json';
import vi from '../../../../web/src/locales/vi.json';
import zh from '../../../../web/src/locales/zh.json';

export type Dictionary = Record<string, string> | null;

const DICTIONARIES: Record<string, Record<string, string>> = {
  en,
  ar,
  zh,
  hi,
  ja,
  ko,
  my,
  ne,
  ru,
  si,
  vi,
};

export function getDictionary(code: string): Dictionary {
  if (code === 'en') return null;
  return DICTIONARIES[code] ?? null;
}
