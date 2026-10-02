import { t } from '@/i18n';
import React from 'react';
import { Feather, Plus, MousePointerClick } from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface EmptyStateProps {
  /**
   * "empty"  — zero notes exist. Show a big CTA to create the first one.
   * "select" — notes exist but none is active. Nudge user to pick one.
   */
  type: 'empty' | 'select';
  onCreateNote: () => void;
}

// ─── Component ───────────────────────────────────────────────────────────────

const EmptyState: React.FC<EmptyStateProps> = ({ type, onCreateNote }) => {
  const isVoid = type === 'empty';

  return (
    <div className="flex flex-col items-center justify-center h-full gap-6 p-8 select-none motion-safe:animate-in bg-[radial-gradient(ellipse_at_center,var(--accent-muted),transparent_65%)]">
      {/* Icon orb */}
      <div className="relative">
        {/* Ambient glow */}
        <div
          className="absolute inset-0 rounded-2xl blur-xl opacity-40 scale-125 pointer-events-none"
          style={{ background: 'var(--accent-hex)' }}
          aria-hidden
        />
        <div className="relative w-16 h-16 rounded-2xl bg-accent-muted border border-accent flex items-center justify-center glow-accent-sm">
          {isVoid ? (
            <Feather size={26} className="text-accent" strokeWidth={1.5} />
          ) : (
            <MousePointerClick size={26} className="text-accent" strokeWidth={1.5} />
          )}
        </div>
      </div>

      {/* Copy */}
      <div className="text-center space-y-2 max-w-[280px]">
        <h3 className="text-lg font-semibold text-zinc-200 tracking-tight">
          {isVoid ? t("Every idea begins here.") : t("Nothing open")}
        </h3>
        <p className="text-sm text-zinc-500 leading-relaxed">
          {isVoid
            ? t("Create your first note and start capturing thoughts, ideas, and knowledge — distraction‑free.")
            : t("Select a note from the list, or create a new one to start writing.")}
        </p>
      </div>

      {/* CTA — only shown when truly empty */}
      {isVoid && (
        <button
          onClick={onCreateNote}
          className={[
            'flex items-center gap-2 px-5 py-2.5 rounded-xl',
            'bg-accent-muted border border-accent text-accent-soft text-sm font-medium',
            'glow-accent-sm hover:opacity-90 active:scale-95',
            'transition-all duration-150',
          ].join(' ')}
        >
          <Plus size={15} strokeWidth={2.5} />
          {t("Create first note")}
        </button>
      )}
    </div>
  );
};

export default EmptyState;

