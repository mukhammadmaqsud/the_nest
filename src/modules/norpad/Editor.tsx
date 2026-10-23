import { t, formatNumber } from '@/i18n';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { ArrowLeft, PanelLeft, Check, NotebookPen } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { useNorPadStore, type Note } from '@/store/useNorPadStore';
import { wordCount, parseLegacyContent } from './utils';
import Toolbar from './Toolbar';
import { registerEditorFlush } from '@/lib/workspaceFlush';
import { observeTitleSize, resizeTitle } from './titleSize';
import { useAuthStore } from '@/store/useAuthStore';
import { usePaperAppearance } from './appearance';
import PaperControls from './PaperControls';
import NoteActions from './NoteActions';
import { notebookColor } from '@/lib/notebookColors';

interface EditorProps { note: Note; sidebarOpen: boolean; onToggleSidebar: () => void }

// The parent keys this component by note.id. Each document owns its editor and
// pending save, so switching documents flushes the old document before disposal.
export default function Editor({ note, sidebarOpen, onToggleSidebar }: EditorProps) {
  const updateNote = useNorPadStore(s => s.updateNote);
  const account = useAuthStore(state => state.user!.id);
  const [paper, setPaper] = usePaperAppearance(account);
  const notebook = useNorPadStore(s => s.notebooks.find(n => n.id === note.notebookId));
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
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, underline: false }), Highlight.configure({ multicolor: true }), Underline,
      Placeholder.configure({ placeholder: t("Let the first thought find its way here…") }),
      Table.configure({ resizable: true, cellMinWidth: 40 }), TableRow, TableHeader, TableCell, Typography],
    content: parseLegacyContent(note.content),
    shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: 'tiptap norpad-prose', spellcheck: 'true', 'aria-label': t("Note content") } },
    onCreate: ({ editor: ed }) => setWords(wordCount(ed.getText())),
    onUpdate: ({ editor: ed }) => {
      latest.current.content = JSON.stringify(ed.getJSON());
      setWords(wordCount(ed.getText()));
      scheduleSave();
    },
  });

  // Server polling can update an already-open document without remounting it.
  // WorkspaceSync flushes pending typing before applying a remote snapshot.
  useLayoutEffect(() => {
    if (!editor || saveTimer.current !== null) return;
    if (note.title !== latest.current.title) setTitle(note.title);
    if (note.content !== latest.current.content) {
      editor.commands.setContent(parseLegacyContent(note.content), { emitUpdate: false });
      setWords(wordCount(editor.getText()));
    }
    latest.current = { title: note.title, content: note.content };
  }, [editor, note.title, note.content]);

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
  useLayoutEffect(() => {
    const field = titleRef.current;
    if (!field) return;
    resizeTitle(field);
  }, [title]);
  useLayoutEffect(() => {
    const field = titleRef.current;
    if (field) return observeTitleSize(field);
  }, []);

  return <section className="norpad-editor relative isolate flex h-full min-w-0 flex-col" data-tone={paper.tone}>
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 theme-ambient transition-opacity duration-[1800ms] motion-reduce:transition-none ${typing ? 'opacity-35' : 'opacity-15'}`} />
    <header className="flex h-14 shrink-0 items-center gap-2 px-3 md:h-16 md:gap-3 sm:px-8">
      <button onClick={onToggleSidebar} aria-label={sidebarOpen ? t("Hide notes list") : t("Show notes list")} aria-expanded={sidebarOpen} title={t("Toggle library")} className="norpad-tool"><ArrowLeft size={19} className="norpad-back-arrow" /><PanelLeft size={18} className="norpad-panel-icon" /></button>
      <NotebookPen size={15} className="hidden shrink-0 text-accent-soft sm:block" style={notebook ? { color: notebookColor(notebook.id, notebook.color) } : undefined} aria-hidden="true" /><span className="max-w-[30%] truncate text-xs text-zinc-400">{notebook?.title ?? t("Unfiled")}</span><span className="shrink-0 text-zinc-700">/</span><span className="min-w-0 flex-1 truncate text-xs text-zinc-400">{title || t("Untitled")}</span>
      <PaperControls value={paper} onChange={setPaper} /><NoteActions note={note} />
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      <div className="sticky top-0 z-30 flex w-full justify-center px-3 pb-2 pt-1 md:px-4 md:pb-4 md:pt-2">
        <Toolbar editor={editor} />
      </div>
      <article data-pattern={paper.pattern} className="norpad-paper w-full max-w-4xl pb-16 pl-5 pr-5 pt-5 text-left md:pb-40 md:pl-12 md:pr-10 md:pt-10">
        <p className="mb-6 hidden text-[9px] font-medium uppercase tracking-[0.28em] text-accent-soft opacity-70 md:block">{t("A space for your thoughts")}</p>
        <textarea ref={titleRef} rows={1} value={title} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => {
          setTitle(e.target.value); latest.current.title = e.target.value; scheduleSave();
        }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.focus('start'); } }}
          placeholder={t("Untitled")} spellCheck aria-label={t("Note title")}
          className="norpad-title mb-5 block min-h-11 w-full resize-none overflow-hidden border-none bg-transparent py-1 text-left text-[28px] font-medium leading-[1.25] tracking-[-0.035em] text-zinc-100 caret-[var(--accent-hex)] outline-none placeholder:text-zinc-700 md:mb-8 md:py-2 md:text-[clamp(2.5rem,4.5vw,4rem)] md:leading-[1.15]" />
        <div className="mb-5 h-px w-12 bg-accent opacity-40 md:mb-10" aria-hidden="true" />
        <EditorContent editor={editor} className="text-left" />
      </article>
    </div>
    <footer className={`flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/[0.035] px-5 py-3 text-[10px] tracking-wide text-zinc-500 transition-opacity duration-700 motion-reduce:transition-none md:flex-nowrap md:px-6 ${typing ? 'opacity-25' : 'opacity-100'}`}>
      <span className="tabular-nums">{t('words', { count: formatNumber(words) })}<span className="hidden md:inline"><span className="mx-3 text-zinc-700">/</span>{t('readingTime', { count: Math.max(1, Math.ceil(words / 200)) })}</span></span>
      <span className="flex items-center gap-1.5" role="status">{!saving && <Check size={11} className="text-accent-soft" />}{saving ? t("Saving…") : t("Saved on this device")}</span>
    </footer>
  </section>;
}

