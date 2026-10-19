import { BookOpen, BookOpenText, UsersRound } from 'lucide-react';
import CourseResume from '@/modules/courses/CourseResume';
import { t } from '@/i18n';
export default function WorkspaceHome() {
  const collections = [
    { id: 'courses', title: t('My Courses'), icon: BookOpen, description: t('workspace.courses.description'), status: t('workspace.courses.status') },
    { id: 'classes', title: t('My Classes'), icon: UsersRound, description: t('workspace.classes.description'), status: t('workspace.future.status') },
    { id: 'books', title: t('My Books'), icon: BookOpenText, description: t('workspace.books.description'), status: t('workspace.future.status') },
  ];
  return <div className="h-full overflow-y-auto scrollbar-thin bg-[var(--theme-canvas)]">
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9 lg:px-10">
      <header className="border-b border-white/[0.07] pb-6 sm:pb-7">
        <h1 className="text-[28px] font-semibold tracking-tight text-zinc-100 sm:text-3xl">{t('Workspace')}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">{t('workspace.library.description')}</p>
      </header>

      <CourseResume />

      <section aria-labelledby="workspace-library" className="mt-7">
        <h2 id="workspace-library" className="mb-3 text-sm font-medium text-zinc-300">{t('Your learning library')}</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {collections.map(({ id, title, icon: Icon, description, status }) => <article key={id} id={`workspace-${id}`} aria-labelledby={`workspace-${id}-title`} className="flex min-w-0 flex-col rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
            <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-accent-soft"><Icon size={20} strokeWidth={1.6} /></span>
              <h3 id={`workspace-${id}-title`} className="text-base font-medium tracking-tight text-zinc-100">{title}</h3>
            </div>
            <p className="mt-3 flex-1 text-sm leading-6 text-zinc-400">{description}</p>
            <p className="mt-4 text-xs text-zinc-500">{status}</p>
          </article>)}
        </div>
      </section>

    </div>
  </div>;
}
