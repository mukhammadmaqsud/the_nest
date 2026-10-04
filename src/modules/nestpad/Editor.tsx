import { t, formatNumber } from '@/i18n';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PanelLeft, Check, Feather } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { useNestPadStore, type Note } from '@/store/useNestPadStore';
import { wordCount, parseLegacyContent } from './utils';
import Toolbar from './Toolbar';
import { registerEditorFlush } from '@/lib/workspaceFlush';

interface EditorProps { note: Note; sidebarOpen: boolean; onToggleSidebar: () => void }

// The parent keys this component by note.id. Each document owns its editor and
// pending save, so switching documents flushes the old document before disposal.
export default function Editor({ note, sidebarOpen, onToggleSidebar }: EditorProps) {
  const updateNote = useNestPadStore(s => s.updateNote);
  const notebook = useNestPadStore(s => s.notebooks.find(n => n.id === note.notebookId)?.title ?? t("Unfiled"));
  const [title, setTitle] = useState(note.title);
  const [words, setWords] = useState(0);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const initiallyUntitled = useRef(!note.title);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ title: note.title, content: note.content });

  const flush = useCallback(() => {
    if (saveTimer.current === null) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = null;
    updateNote(note.id, latest.current);
  }, [note.id, updateNote]);

  const scheduleSave = useCallback(() => {
    setTyping(true);
    setSaving(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (quietTimer.current) clearTimeout(quietTimer.current);
    saveTimer.current = setTimeout(() => { flush(); setSaving(false); }, 400);
    quietTimer.current = setTimeout(() => setTyping(false), 1200);
  }, [flush]);

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, underline: false }), Highlight, Underline,
      Placeholder.configure({ placeholder: t("Let the first thought find its way here…") }),
      Table.configure({ resizable: true, cellMinWidth: 40 }), TableRow, TableHeader, TableCell, Typography],
    content: parseLegacyContent(note.content),
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: 'tiptap nestpad-prose', spellcheck: 'true', 'aria-label': t("Note content") } },
    onCreate: ({ editor: ed }) => setWords(wordCount(ed.getText())),
    onUpdate: ({ editor: ed }) => {
      latest.current.content = JSON.stringify(ed.getJSON());
      setWords(wordCount(ed.getText()));
      scheduleSave();
    },
  });

  useEffect(() => {
    const unregisterFlush = registerEditorFlush(flush);
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      flush();
      unregisterFlush();
      if (quietTimer.current) clearTimeout(quietTimer.current);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [flush]);
  useEffect(() => {
    if (!initiallyUntitled.current) return;
    const frame = requestAnimationFrame(() => titleRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [note.id]);
  useEffect(() => {
    const field = titleRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [title]);

  return <section className="relative isolate flex h-full min-w-0 flex-col bg-[#0b0b0e]">
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_15%,var(--accent-muted),transparent_65%)] transition-opacity duration-[1800ms] motion-reduce:transition-none ${typing ? 'opacity-35' : 'opacity-15'}`} />
    <header className="flex h-16 shrink-0 items-center gap-3 px-5 sm:px-8">
      <button onClick={onToggleSidebar} aria-label={sidebarOpen ? t("Hide notes list") : t("Show notes list")} aria-expanded={sidebarOpen} title={t("Toggle library")} className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-accent-muted hover:text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><PanelLeft size={17} strokeWidth={1.5} /></button>
      <span className="truncate text-xs text-zinc-500">{notebook}</span><span className="text-zinc-700">/</span><span className="min-w-0 truncate text-xs text-zinc-400">{title || t("Untitled")}</span>
      <Feather size={15} strokeWidth={1.5} className="ml-auto shrink-0 text-accent-soft opacity-60" />
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      <div className="sticky top-0 z-30 flex w-full justify-center px-4 pb-4 pt-2">
        <Toolbar editor={editor} />
      </div>
      <article className="w-full max-w-4xl pb-24 pl-5 pr-5 pt-8 text-left motion-safe:animate-in md:pb-40 md:pl-16 md:pr-12 sm:pt-16">
        <p className="mb-6 text-[9px] font-medium uppercase tracking-[0.28em] text-accent-soft opacity-70">{t("A space for your thoughts")}</p>
        <textarea ref={titleRef} rows={1} value={title} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => {
          setTitle(e.target.value); latest.current.title = e.target.value; scheduleSave();
        }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.focus('start'); } }}
          placeholder={t("Untitled")} spellCheck aria-label={t("Note title")}
          className="nestpad-title mb-8 block w-full resize-none overflow-hidden border-none bg-transparent py-2 text-left text-[clamp(2.5rem,4.5vw,4rem)] font-medium leading-[1.15] tracking-[-0.045em] text-zinc-100 caret-[var(--accent-hex)] outline-none placeholder:text-zinc-700" />
        <div className="mb-10 h-px w-12 bg-accent opacity-40" aria-hidden="true" />
        <EditorContent editor={editor} className="text-left" />
      </article>
    </div>
    <footer className={`flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/[0.035] px-5 py-3 text-[10px] tracking-wide text-zinc-500 transition-opacity duration-700 motion-reduce:transition-none md:flex-nowrap md:px-6 ${typing ? 'opacity-25' : 'opacity-100'}`}>
      <span className="tabular-nums">{t('words', { count: formatNumber(words) })}<span className="mx-3 text-zinc-700">/</span>{t('readingTime', { count: Math.max(1, Math.ceil(words / 200)) })}</span>
      <span className="flex items-center gap-1.5" role="status">{!saving && <Check size={11} className="text-accent-soft" />}{saving ? t("Saving…") : t("Saved on this device")}</span>
    </footer>
  </section>;
}

