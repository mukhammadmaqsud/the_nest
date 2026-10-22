import { t } from '@/i18n';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PanelLeft } from 'lucide-react';
import { useNorPadStore } from '@/store/useNorPadStore';
import NotesList  from './NotesList';
import Editor     from './Editor';
import EmptyState from './EmptyState';
import { useBackLayer } from '@/lib/useBackLayer';

// ─── Constants ───────────────────────────────────────────────────────────────


// ─── Component ───────────────────────────────────────────────────────────────

const NorPad: React.FC = () => {
  const { notes, activeNoteId, createNote, setActiveNote } = useNorPadStore();
  const [search] = useSearchParams();
  const linkedNoteId = notes.find(note => note.id === search.get('note'))?.id;
  const defaultSidebarOpen = !linkedNoteId || !window.matchMedia('(max-width: 767px)').matches;
  const [sidebar, setSidebar] = useState({ context: linkedNoteId, open: defaultSidebarOpen });
  const sidebarOpen = sidebar.context === linkedNoteId ? sidebar.open : defaultSidebarOpen;
  const setSidebarOpen = (open: boolean) => setSidebar({ context: linkedNoteId, open });

  useEffect(() => {
    if (!linkedNoteId) return;
    setActiveNote(linkedNoteId);
  }, [linkedNoteId, setActiveNote]);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  // If no note is selected, force the sidebar open so the user can navigate.
  // We never trap the user in an empty editor with no visible note list.
  const showSidebar = sidebarOpen || !activeNote;
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const viewport = window.matchMedia('(max-width: 767px)');
    const changed = () => setMobile(viewport.matches);
    viewport.addEventListener('change', changed);
    return () => viewport.removeEventListener('change', changed);
  }, []);
  useBackLayer(mobile && !!activeNote && !showSidebar, () => setSidebarOpen(true), 10);

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);
  const openNote = () => {
    if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
  };

  return (
    // NorPad manages its own full-bleed layout.
    // The parent (MainLayout content area) is overflow-hidden with no padding
    // so we can fill edge-to-edge.
    <div className="flex h-full overflow-hidden">

      {/* ── Notes List (inner sidebar) ── */}
      <div
        className={`h-full flex-shrink-0 overflow-hidden md:transition-[width] md:duration-200 md:ease-out motion-reduce:transition-none ${showSidebar ? 'w-full md:w-[272px]' : 'w-0'}`}
        aria-hidden={!showSidebar} inert={!showSidebar}
      >
        {/* Keep mounted to preserve scroll position; hidden via width */}
        <div className="h-full w-full md:w-[272px]">
          <NotesList onOpenNote={openNote} onClose={activeNote ? () => setSidebarOpen(false) : undefined} />
        </div>
      </div>

      {/* ── Editor / Empty State ── */}
      <div className={`flex-1 min-w-0 overflow-hidden ${showSidebar ? 'hidden md:block' : 'block'}`}>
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
            <div className="flex-shrink-0 flex items-center px-6 py-2.5 border-t border-white/[0.06] bg-[#0a0a0a]">
              <button
                onClick={toggleSidebar}
                title={showSidebar ? t("Hide notes list") : t("Show notes list")}
                className="group transition-colors duration-150"
              >
                <PanelLeft
                  size={15}
                  strokeWidth={1.8}
                  className={[
                    'transition-colors duration-150',
                    showSidebar ? 'text-accent' : 'text-zinc-600 group-hover:text-zinc-400',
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


