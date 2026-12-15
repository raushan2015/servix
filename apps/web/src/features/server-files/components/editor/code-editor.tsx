// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { yaml } from '@codemirror/lang-yaml';
import { Compartment, EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';
import type { Lang } from '../../files-format';

const LANGS: Record<Lang, () => ReturnType<typeof markdown> | []> = {
  markdown: () => markdown(),
  json: () => json(),
  javascript: () => javascript({ jsx: true }),
  typescript: () => javascript({ jsx: true, typescript: true }),
  yaml: () => yaml(),
  python: () => python(),
  html: () => html(),
  css: () => css(),
  plain: () => [],
};

const theme = (fontSize: number) =>
  EditorView.theme({
    '&': { height: '100%', fontSize: `${fontSize}px`, backgroundColor: '#020b18' },
    '.cm-gutters': { backgroundColor: '#020b18', borderRight: '1px solid #152a44', color: '#5d6e89' },
    '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: '1.55' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(47,132,252,0.08)' },
  });

/**
 * CodeMirror 6. The document is set on mount (remount with `key` per file);
 * language and font size change in place.
 */
export function CodeEditor({
  initial,
  lang,
  fontSize,
  readOnly,
  onChange,
  onCursor,
}: {
  initial: string;
  lang: Lang;
  fontSize: number;
  readOnly?: boolean;
  onChange: (text: string) => void;
  onCursor: (line: number, col: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langC = useRef(new Compartment());
  const themeC = useRef(new Compartment());
  const roC = useRef(new Compartment());
  const cb = useRef({ onChange, onCursor });
  cb.current = { onChange, onCursor };

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          basicSetup,
          oneDark,
          langC.current.of(LANGS[lang]()),
          themeC.current.of(theme(fontSize)),
          roC.current.of(EditorState.readOnly.of(!!readOnly)),
          EditorView.lineWrapping,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.onChange(u.state.doc.toString());
            if (u.selectionSet || u.docChanged) {
              const pos = u.state.selection.main.head;
              const line = u.state.doc.lineAt(pos);
              cb.current.onCursor(line.number, pos - line.from + 1);
            }
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // Mount once per file; the parent keys this component by path.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: langC.current.reconfigure(LANGS[lang]()) });
  }, [lang]);
  useEffect(() => {
    view.current?.dispatch({ effects: themeC.current.reconfigure(theme(fontSize)) });
  }, [fontSize]);
  useEffect(() => {
    view.current?.dispatch({ effects: roC.current.reconfigure(EditorState.readOnly.of(!!readOnly)) });
  }, [readOnly]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
