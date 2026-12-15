// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Shell-style KEY=value files (/etc/default/*, /etc/locale.conf, vconsole.conf,
 * /etc/environment, Unraid's ident.cfg): read and change single keys without
 * touching comments or the rest of the file.
 */

function unquote(v: string): string {
  const noComment = /^(["']).*\1/.test(v) ? v : v.replace(/\s+#.*$/, '');
  if (/^".*"$/.test(noComment)) return noComment.slice(1, -1).replace(/\\(["\\$`])/g, '$1');
  if (/^'.*'$/.test(noComment)) return noComment.slice(1, -1);
  return noComment;
}

const KEY_LINE = (key: string) => new RegExp(`^\\s*(?:export\\s+)?${key}=`);

export function shellVars(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (m) out[m[1]!] = unquote(m[2]!.trim());
  }
  return out;
}

const quote = (v: string) => `"${v.replace(/(["\\$`])/g, '\\$1')}"`;

/** Set KEY in place (first uncommented line), or append it. Plain numbers stay unquoted. */
export function setShellVar(text: string, key: string, value: string, opts: { quoteAlways?: boolean } = {}): string {
  const rendered = `${key}=${!opts.quoteAlways && /^\d+$/.test(value) ? value : quote(value)}`;
  const lines = text.split('\n');
  const i = lines.findIndex((l) => KEY_LINE(key).test(l));
  if (i >= 0) lines[i] = rendered;
  else {
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    lines.push(rendered, '');
  }
  return lines.join('\n');
}

export function removeShellVar(text: string, key: string): string {
  return text
    .split('\n')
    .filter((l) => !KEY_LINE(key).test(l))
    .join('\n');
}
