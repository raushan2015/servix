// Author: RAUSHAN KUMAR CHAUDHARY
import type { Terminal } from '@xterm/xterm';

/** What a key that types nothing sends to a terminal, by its place on the keyboard. */
const PLAIN: Record<string, string> = {
  Backspace: '\x7f',
  Enter: '\r',
  NumpadEnter: '\r',
  Tab: '\t',
  Escape: '\x1b',
  Delete: '\x1b[3~',
  ArrowUp: '\x1b[A',
  ArrowDown: '\x1b[B',
  ArrowRight: '\x1b[C',
  ArrowLeft: '\x1b[D',
  Home: '\x1b[H',
  End: '\x1b[F',
};

/**
 * With an input method switched on (Japanese, Chinese, Korean keyboards, also
 * in their Latin mode, and some input tools), a browser reports every key as
 * "being composed" (key code 229). xterm.js then takes the letters from what
 * was typed and drops every key that types nothing: Delete erased nothing, the
 * arrows and Ctrl shortcuts did nothing (seen on a Mac, 2026-10-07). Such keys
 * are sent here by their place on the keyboard, as long as no composition is
 * really under way.
 *
 * And when the key press itself never arrives (a browser extension that takes
 * key presses for itself; seen in Chrome while Safari was fine), the browser
 * still says what the key was about to do to the text: erase. That is sent
 * too, unless the key press was seen a moment before.
 */
export function passImeKeys(term: Terminal) {
  let erasedAt = 0;
  term.attachCustomKeyEventHandler((e) => {
    if (e.type !== 'keydown') return true;
    if (e.code === 'Backspace' || e.keyCode === 8) erasedAt = Date.now();
    if (e.keyCode !== 229 || e.isComposing || e.metaKey) return true;
    const letter = /^Key([A-Z])$/.exec(e.code)?.[1];
    const data = e.ctrlKey && !e.altKey ? (letter ? String.fromCharCode(letter.charCodeAt(0) - 64) : e.code === 'Backspace' ? '\b' : undefined) : e.altKey ? undefined : PLAIN[e.code];
    if (data === undefined) return true;
    e.preventDefault();
    term.input(data, true);
    return false;
  });
  term.textarea?.addEventListener('beforeinput', (e) => {
    if (e.isComposing || Date.now() - erasedAt < 150) return;
    const data = e.inputType === 'deleteContentBackward' ? '\x7f' : e.inputType === 'deleteWordBackward' ? '\x17' : e.inputType === 'deleteContentForward' ? '\x1b[3~' : undefined;
    if (data === undefined) return;
    e.preventDefault();
    term.input(data, true);
  });
}
