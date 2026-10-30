import { t, formatNumber } from '@/i18n';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { ArrowLeft, PanelLeft, Check, NotebookPen } from 'lucide-react';
import { useEditor, EditorContent } from '@tiptap/react';
import type { EditorView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import { useNorPadStore, type Note } from '@/store/useNorPadStore';
import { wordCount, parseLegacyContent } from './utils';
import Toolbar from './Toolbar';
import { TextColor, Details, DetailsSummary, DetailsContent } from './extensions';
import { NorPadCodeBlock } from './codeBlock';
import { registerEditorFlush } from '@/lib/workspaceFlush';
import { observeTitleSize, resizeTitle } from './titleSize';
import { useAuthStore } from '@/store/useAuthStore';
import { usePaperAppearance } from './appearance';
import PaperControls from './PaperControls';
import NoteActions from './NoteActions';
import { notebookColor } from '@/lib/notebookColors';
import { useNavigate } from 'react-router-dom';
import RuddyIcon from '@/components/ui/RuddyIcon';

interface EditorProps { note: Note; sidebarOpen: boolean; onToggleSidebar: () => void }

// The parent keys this component by note.id. Each document owns its editor and
// pending save, so switching documents flushes the old document before disposal.
export default function Editor({ note, sidebarOpen, onToggleSidebar }: EditorProps) {
  const navigate = useNavigate();
  const updateNote = useNorPadStore(s => s.updateNote);
  const account = useAuthStore(state => state.user!.id);
  const [paper, setPaper] = usePaperAppearance(account);
  const notebook = useNorPadStore(s => s.notebooks.find(n => n.id === note.notebookId));
  const [title, setTitle] = useState(note.title);
  const [words, setWords] = useState(0);
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const initiallyUntitled = useRef(!note.title);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ title: note.title, content: note.content });

  const revealRect = useCallback((rect: { top: number; bottom: number }) => {
    const scroller = scrollRef.current;
    if (!scroller) return false;
    const bounds = scroller.getBoundingClientRect();
    const dock = scroller.querySelector('.norpad-toolbar-dock')?.getBoundingClientRect().height ?? 0;
    const top = bounds.top + dock + 12, bottom = bounds.bottom - 16;
    if (rect.bottom > bottom) scroller.scrollTop += rect.bottom - bottom;
    else if (rect.top < top) scroller.scrollTop -= top - rect.top;
    return true;
  }, []);
  const revealSelection = useCallback((view: EditorView) => {
    const rect = view.coordsAtPos(view.state.selection.head);
    const node = view.domAtPos(view.state.selection.head).node;
    const horizontal = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>('pre, .tableWrapper');
    if (horizontal && horizontal.scrollWidth > horizontal.clientWidth) {
      const bounds = horizontal.getBoundingClientRect();
      if (rect.right > bounds.right - 12) horizontal.scrollLeft += rect.right - bounds.right + 12;
      else if (rect.left < bounds.left + 12) horizontal.scrollLeft -= bounds.left + 12 - rect.left;
    }
    return revealRect(rect);
  }, [revealRect]);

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
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, underline: false, codeBlock: false }), NorPadCodeBlock, Highlight.configure({ multicolor: true }), Underline, TextColor, Details, DetailsSummary, DetailsContent,
      Placeholder.configure({ placeholder: t("Let the first thought find its way here…") }),
      Table.configure({ resizable: true, cellMinWidth: 40 }), TableRow, TableHeader, TableCell, Typography],
    content: parseLegacyContent(note.content),
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'tiptap norpad-prose', spellcheck: 'true', 'aria-label': t("Note content") },
      // Scroll the document inside NorPad, not the app shell behind the keyboard.
      handleScrollToSelection: revealSelection,
    },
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
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!editor || !scroller) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        if (editor.isFocused) revealSelection(editor.view);
        else if (document.activeElement === titleRef.current) revealRect(titleRef.current!.getBoundingClientRect());
      });
    });
    observer.observe(scroller);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [editor, revealRect, revealSelection]);

  return <section className="norpad-editor relative isolate flex h-full min-w-0 flex-col" data-tone={paper.tone}>
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 theme-ambient transition-opacity duration-[1800ms] motion-reduce:transition-none ${typing ? 'opacity-35' : 'opacity-15'}`} />
    <header className="norpad-editor-header">
      <button onClick={onToggleSidebar} aria-label={sidebarOpen ? t("Hide notes list") : t("Show notes list")} aria-expanded={sidebarOpen} title={t("Toggle library")} className="norpad-tool"><ArrowLeft size={19} className="norpad-back-arrow" /><PanelLeft size={18} className="norpad-panel-icon" /></button>
      <NotebookPen size={15} className="hidden shrink-0 text-accent-soft sm:block" style={notebook ? { color: notebookColor(notebook.id, notebook.color) } : undefined} aria-hidden="true" /><span className="max-w-[30%] truncate text-xs text-zinc-400">{notebook?.title ?? t("Unfiled")}</span><span className="shrink-0 text-zinc-700">/</span><span className="min-w-0 flex-1 truncate text-xs text-zinc-400">{title || t("Untitled")}</span>
      <button type="button" className="norpad-tool norpad-ai-action" aria-label={t('ruby.helpWithNote')} title={t('ruby.helpWithNote')} onClick={() => { flush(); navigate(`/app/ruddy?note=${encodeURIComponent(note.id)}`); }}><RuddyIcon size={18} /><span>RuddyAI</span></button>
      <PaperControls value={paper} onChange={setPaper} /><NoteActions note={note} />
    </header>
    <div ref={scrollRef} className="norpad-editor-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin">
      <div className="norpad-toolbar-dock sticky top-0 z-30">
        <Toolbar editor={editor} />
      </div>
      <article data-pattern={paper.pattern} className="norpad-paper">
        <textarea ref={titleRef} rows={1} value={title} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => {
          setTitle(e.target.value); latest.current.title = e.target.value; scheduleSave();
        }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.focus('start'); } }}
          placeholder={t("Untitled")} spellCheck aria-label={t("Note title")}
          className="norpad-title" />
        <div className="norpad-title-divider" aria-hidden="true" />
        <EditorContent editor={editor} className="text-left" />
      </article>
    </div>
    <footer className={`flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-white/[0.035] px-5 py-3 text-[10px] tracking-wide text-zinc-500 transition-opacity duration-700 motion-reduce:transition-none md:flex-nowrap md:px-6 ${typing ? 'opacity-25' : 'opacity-100'}`}>
      <span className="tabular-nums">{t('words', { count: formatNumber(words) })}<span className="hidden md:inline"><span className="mx-3 text-zinc-700">/</span>{t('readingTime', { count: Math.max(1, Math.ceil(words / 200)) })}</span></span>
      <span className="flex items-center gap-1.5" role="status">{!saving && <Check size={11} className="text-accent-soft" />}{saving ? t("Saving…") : t("Saved on this device")}</span>
    </footer>
  </section>;
}

