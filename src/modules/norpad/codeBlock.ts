import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { createLowlight } from 'lowlight';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import julia from 'highlight.js/lib/languages/julia';
import bash from 'highlight.js/lib/languages/bash';
import sql from 'highlight.js/lib/languages/sql';

// Load the supported grammars, not the complete highlight.js language bundle.
const languages = createLowlight({ css, javascript, typescript, xml, python, json, julia, bash, sql });
export const maxHighlightLength = 20_000;
const plain = (value: string) => ({ type: 'root' as const, children: [{ type: 'text' as const, value }] });
export const codeHighlighter = {
  listLanguages: languages.listLanguages,
  registered: languages.registered,
  highlight(language: string, value: string) {
    return value.length > maxHighlightLength ? plain(value) : languages.highlight(language, value);
  },
  highlightAuto(value: string) {
    if (value.length > maxHighlightLength) return plain(value);
    // An unfinished CSS selector often has zero auto-detection relevance.
    if (/^\s*[.#][\w-]+[^\n]*\{/.test(value)) return languages.highlight('css', value);
    return languages.highlightAuto(value);
  },
};

// Retain the codeBlock schema/commands and plain saved source used by older clients.
export const NorPadCodeBlock = CodeBlockLowlight.configure({
  lowlight: codeHighlighter,
  enableTabIndentation: true,
  tabSize: 4,
  HTMLAttributes: { spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', translate: 'no' },
});
