import { t } from '@/i18n';
import { BookOpenCheck, Plus, Sparkles, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';

const TeacherDashboard = () => {
  const user = useAuthStore((state) => state.user);
  return (
    <div className="h-full overflow-y-auto bg-[#0a0a0a] px-6 py-10 sm:px-10 lg:px-14">
      <div className="max-w-6xl">
        <p className="text-xs font-medium uppercase tracking-[0.22em] text-accent-soft">{t("Teacher workspace")}</p>
        <h1 className="mt-3 text-4xl font-medium tracking-tight text-white">{t('teacherGreeting', { name: user?.name ?? t('Teacher') })}</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-500">{t("Shape courses, guide students, and see where your attention matters most.")}</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[{ label: t("Active students"), icon: Users }, { label: t("Published courses"), icon: BookOpenCheck }, { label: t("Needs attention"), icon: Sparkles }].map(({ label, icon: Icon }) => (
            <article key={label} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-6 transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-muted)]">
              <div className="flex items-center justify-between"><Icon size={18} className="text-accent-soft" /><span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent-glow)]" /></div>
              <p className="mt-8 text-3xl font-medium text-zinc-200">—</p><p className="mt-1 text-xs text-zinc-500">{label}</p>
            </article>
          ))}
        </div>
        <Link to="/teacher/courses" className="mt-6 inline-flex items-center gap-2 rounded-xl border border-accent bg-accent-muted px-4 py-3 text-sm font-medium text-accent-soft transition hover:brightness-125"><Plus size={16} /> {t("Create your first course")}</Link>
      </div>
    </div>
  );
};

export default TeacherDashboard;
