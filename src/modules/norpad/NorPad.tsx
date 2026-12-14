import { t } from '@/i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PanelLeft } from 'lucide-react';
import { useNorPadStore } from '@/store/useNorPadStore';
import NotesList  from './NotesList';
import Editor     from './Editor';
import EmptyState from './EmptyState';
import { useBackLayer } from '@/lib/useBackLayer';
import './norpad.css';
import './codeTheme.css';

// ─── Constants ───────────────────────────────────────────────────────────────


// ─── Component ───────────────────────────────────────────────────────────────

const NorPad: React.FC = () => {
  const { notes, activeNoteId, createNote, setActiveNote } = useNorPadStore();
  const root = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const [search] = useSearchParams();
  const linkedNoteId = notes.find(note => note.id === search.get('note'))?.id;
  const defaultSidebarOpen = !linkedNoteId || !mobile;
  const [sidebar, setSidebar] = useState({ context: linkedNoteId, open: defaultSidebarOpen });
  const sidebarOpen = sidebar.context === linkedNoteId ? sidebar.open : defaultSidebarOpen;
  const setSidebarOpen = useCallback((open: boolean) => setSidebar({ context: linkedNoteId, open }), [linkedNoteId]);

  useEffect(() => {
    if (!linkedNoteId) return;
    setActiveNote(linkedNoteId);
  }, [linkedNoteId, setActiveNote]);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  // If no note is selected, force the sidebar open so the user can navigate.
  // We never trap the user in an empty editor with no visible note list.
  const showSidebar = sidebarOpen || !activeNote;
  useEffect(() => {
    const observer = new ResizeObserver(entries => setMobile(entries[0].contentRect.width <= 760));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  useBackLayer(mobile && !!activeNote && !showSidebar, () => setSidebarOpen(true), 10);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const openNote = useCallback(() => {
    if (mobile) setSidebarOpen(false);
  }, [mobile, setSidebarOpen]);

  return (
    // NorPad manages its own full-bleed layout.
    // The parent (MainLayout content area) is overflow-hidden with no padding
    // so we can fill edge-to-edge.
    <div ref={root} data-library={showSidebar ? 'open' : 'closed'} className="norpad-root flex h-full overflow-hidden">

      {/* ── Notes List (inner sidebar) ── */}
      <div
        className="norpad-library-pane"
        aria-hidden={!showSidebar} inert={!showSidebar}
      >
        {/* Keep mounted to preserve scroll position; hidden via width */}
        <div>
          <NotesList onOpenNote={openNote} onClose={activeNote ? () => setSidebarOpen(false) : undefined} />
        </div>
      </div>

      {/* ── Editor / Empty State ── */}
      <div className="norpad-editor-pane">
        {activeNote ? (
          <Editor key={activeNote.id}
            note={activeNote}
            sidebarOpen={sidebarOpen}
            onToggleSidebar={toggleSidebar}
          />
        ) : (
          // No active note — show empty state with a minimal bottom bar
          // containing the sidebar toggle so the user can always reach their notes.
          <div className="flex flex-col h-full">
            <div className="flex-1 overflow-y-auto">
              <EmptyState
                type={notes.length === 0 ? 'empty' : 'select'}
                onCreateNote={() => createNote()}
              />
            </div>

            {/* Minimal footer — mirrors Editor's status bar */}
            <div className="flex-shrink-0 flex items-center px-4 py-1 border-t border-white/[0.06]">
              <button
                onClick={toggleSidebar}
                aria-label={showSidebar ? t("Hide notes list") : t("Show notes list")}
                title={showSidebar ? t("Hide notes list") : t("Show notes list")}
                className="norpad-tool"
              >
                <PanelLeft
                  size={15}
                  strokeWidth={1.8}
                  className={[
                    'transition-colors duration-150',
                    showSidebar ? 'text-accent-soft' : 'text-zinc-400 group-hover:text-zinc-400',
                  ].join(' ')}
                />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NorPad;


