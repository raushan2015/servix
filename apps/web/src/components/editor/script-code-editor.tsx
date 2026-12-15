// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { StreamLanguage } from '@codemirror/language';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { Compartment, EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap } from '@codemirror/view';
import type { AutomationLanguage } from '@servix/types';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';

const SHELL_LANG = StreamLanguage.define(shell as unknown as Parameters<typeof StreamLanguage.define>[0]);

function langExtension(language: AutomationLanguage) {
  switch (language) {
    case 'sh':
    case 'bash':
      return SHELL_LANG;
    case 'python3':
      return python();
    case 'node':
      return javascript();
  }
}

const editorTheme = (fontSize: number) =>
  EditorView.theme({
    '&': { height: '100%', fontSize: `${fontSize}px`, backgroundColor: '#020b18' },
    '.cm-gutters': { backgroundColor: '#041122', borderRight: '1px solid #152a44', color: '#5d6e89' },
    '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', lineHeight: '1.6' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(47, 132, 252, 0.09)' },
    '&.cm-focused': { outline: 'none' },
  });

/**
 * Shared CodeMirror 6 script editor with POSIX sh/Bash, Python 3, and Node.js highlighting,
 * Ctrl/Cmd+S save shortcut, line numbers, bracket matching, and cursor reporting.
 */
export function ScriptCodeEditor({
  initial,
  language,
  fontSize = 13,
  readOnly = false,
  onChange,
  onCursor,
  onSaveShortcut,
}: {
  initial: string;
  language: AutomationLanguage;
  fontSize?: number;
  readOnly?: boolean;
  onChange: (text: string) => void;
  onCursor?: (line: number, col: number) => void;
  onSaveShortcut?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langC = useRef(new Compartment());
  const themeC = useRef(new Compartment());
  const roC = useRef(new Compartment());
  const callbacks = useRef({ onChange, onCursor, onSaveShortcut });
  callbacks.current = { onChange, onCursor, onSaveShortcut };

  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          basicSetup,
          oneDark,
          langC.current.of(langExtension(language)),
          themeC.current.of(editorTheme(fontSize)),
          roC.current.of(EditorState.readOnly.of(readOnly)),
          EditorView.lineWrapping,
          keymap.of([
            {
              key: 'Mod-s',
              run: () => {
                callbacks.current.onSaveShortcut?.();
                return true;
              },
            },
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              callbacks.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const pos = update.state.selection.main.head;
              const line = update.state.doc.lineAt(pos);
              callbacks.current.onCursor?.(line.number, pos - line.from + 1);
            }
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => view.destroy();
    // Remounted by caller key when switching automation or loading a template/revision.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: langC.current.reconfigure(langExtension(language)) });
  }, [language]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: themeC.current.reconfigure(editorTheme(fontSize)) });
  }, [fontSize]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: roC.current.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly]);

  return <div ref={hostRef} className="h-full min-h-[16rem] w-full overflow-hidden" />;
}
