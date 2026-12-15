// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Just enough XML for libvirt definitions as `dumpxml` prints them (attribute quotes made double):
 * the elements directly inside a piece of XML, each with its attributes and the text it spans.
 */
export interface XmlEl {
  name: string;
  attrs: Record<string, string>;
  /** What is between the opening and the closing tag (empty for <x/>). */
  inner: string;
  /** The whole element, as it was written. */
  raw: string;
}

const OPEN = /<([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/y;

/** The elements directly inside `xml` (comments, text and processing instructions are skipped). Pure (tested). */
export function elements(xml: string): XmlEl[] {
  const out: XmlEl[] = [];
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) break;
    if (xml.startsWith('<!--', lt)) {
      i = xml.indexOf('-->', lt) + 3 || xml.length;
      continue;
    }
    if (xml[lt + 1] === '?' || xml[lt + 1] === '!' || xml[lt + 1] === '/') {
      i = xml.indexOf('>', lt) + 1 || xml.length;
      continue;
    }
    OPEN.lastIndex = lt;
    const m = OPEN.exec(xml);
    if (!m) {
      i = lt + 1;
      continue;
    }
    const [open, name, attrText, selfClosing] = m as unknown as [string, string, string, string];
    const attrs = Object.fromEntries([...attrText.matchAll(/([\w:.-]+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!]));
    if (selfClosing) {
      out.push({ name, attrs, inner: '', raw: open });
      i = lt + open.length;
      continue;
    }
    // The closing tag that matches: the same name may be opened again inside.
    const tag = new RegExp(`<(/?)${name.replace(/[.]/g, '\\.')}(?=[\\s/>])[^>]*?(/?)>`, 'g');
    tag.lastIndex = lt + open.length;
    let depth = 1;
    let end = xml.length;
    let close = xml.length;
    for (let t = tag.exec(xml); t; t = tag.exec(xml)) {
      if (t[1]) depth--;
      else if (!t[2]) depth++;
      if (depth === 0) {
        close = t.index;
        end = t.index + t[0].length;
        break;
      }
    }
    out.push({ name, attrs, inner: xml.slice(lt + open.length, close), raw: xml.slice(lt, end) });
    i = end;
  }
  return out;
}

/** The first element of that name directly inside `xml`. */
export const child = (xml: string, name: string): XmlEl | undefined => elements(xml).find((e) => e.name === name);

/** The text of an element (entities left as they are). */
export const text = (el: XmlEl | undefined): string | null => (el ? el.inner.trim() : null);
