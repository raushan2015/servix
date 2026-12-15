// Author: RAUSHAN KUMAR CHAUDHARY
import * as React from 'react';
import { LanguageContext, active, type Dictionary } from './context';

/**
 * Translations: the English text is the key.
 *
 *   t('Save')                                  → the text in the chosen language
 *   t('{count} containers', { count })         → with values
 *   tk('Running')                              → only marks a text where it is DEFINED outside a component
 *                                                (a list, a table of labels); show it with t(x)
 *
 * `./lang-sync.sh` finds every t('…') / tk('…') in the source and has the missing ones translated into
 * src/locales/*.json. A text that is not a literal — t(variable) — is invisible to it: mark its source with tk().
 *
 * t() is an ordinary function, not a hook: it works in a component, in a helper it calls, in a click
 * handler and in a Server Component.
 */

// Server Components have no context; there the dictionary of the request is kept with React's cache().
const serverComponents = typeof (React as { createContext?: unknown }).createContext !== 'function';
const request = serverComponents ? React.cache((): { dictionary: Dictionary } => ({ dictionary: null })) : null;

/** app/layout.tsx says which dictionary the Server Components of this request use. */
export function setRequestDictionary(dictionary: Dictionary) {
  if (request) request().dictionary = dictionary;
}

function dictionary(): Dictionary {
  if (request) return request().dictionary;
  try {
    // In a render (also on the server): the language of this page.
    return React.use(LanguageContext);
  } catch {
    // Outside a render there is no context to read; in the browser the page's language is the only one.
    return active.dictionary;
  }
}

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

export function t(key: string, values?: Record<string, string | number | null | undefined>): string {
  const text = typeof key === 'string' ? key : String(key ?? '');
  const trimmed = text.trim();
  const found = dictionary()?.[trimmed];
  // Spaces the caller put around the text stay around the translation.
  const said = found ? text.replace(trimmed, () => found) : text;
  return values ? said.replace(PLACEHOLDER, (whole, name: string) => (name in values ? String(values[name] ?? '') : whole)) : said;
}

/** Marks a text for lang-sync where it is defined; it is translated where it is shown, with t(x). */
export const tk = (text: string): string => text;

export { LANGUAGES, chooseLanguage, chosenLanguage, hasChosenLanguage, isLanguage } from './languages';
