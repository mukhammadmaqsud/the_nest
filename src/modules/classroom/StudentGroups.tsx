import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, LogIn, Loader2, UsersRound } from 'lucide-react';
import { t, formatDate } from '@/i18n';
import { studentApi, type StudentGroup } from '@/services/studentApi';

export default function StudentGroups() {
  const [groups, setGroups] = useState<StudentGroup[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    studentApi.getGroups(controller.signal)
      .then(setGroups)
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [reloadTick]);

  const handleJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed || joining) return;
    setJoining(true);
    setJoinError(null);
    setJoinSuccess(null);
    try {
      const result = await studentApi.joinGroup(trimmed);
      setJoinSuccess(result.group_name);
      setCode('');
      setLoadError(false);
      setReloadTick(tick => tick + 1);
    } catch (error: any) {
      setJoinError(error?.message || t('groups.joinFailed'));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">{t('groups.title')}</h1>
          <p className="mt-1 text-sm text-zinc-400">{t('groups.subtitle')}</p>
        </div>

        {/* Join card */}
        <form onSubmit={handleJoin} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
          <label htmlFor="invite-code" className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
            <LogIn size={15} className="text-[var(--accent-secondary)]" />
            {t('groups.joinTitle')}
          </label>
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input
              id="invite-code"
              value={code}
              onChange={event => setCode(event.target.value.toUpperCase())}
              placeholder={t('groups.codePlaceholder')}
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              className="min-h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm tracking-wider text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
            />
            <button
              type="submit"
              disabled={!code.trim() || joining}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90 disabled:opacity-50"
            >
              {joining ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
              {joining ? t('groups.joining') : t('groups.joinAction')}
            </button>
          </div>
          {joinError && (
            <p className="mt-3 flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{joinError}</p>
          )}
          {joinSuccess && (
            <p className="mt-3 text-xs text-emerald-400">{t('groups.joinSuccess', { name: joinSuccess })}</p>
          )}
        </form>

        {/* Groups list */}
        {groups === null && !loadError && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
            <Loader2 size={16} className="animate-spin" /> {t('groups.loading')}
          </div>
        )}
        {loadError && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/[0.06] py-10 text-center">
            <AlertCircle size={20} className="text-red-400" />
            <p className="text-sm text-zinc-300">{t('groups.loadError')}</p>
            <button
              onClick={() => { setGroups(null); setLoadError(false); setReloadTick(tick => tick + 1); }}
              className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
            >
              {t('groups.retry')}
            </button>
          </div>
        )}
        {groups !== null && groups.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 py-12 text-center">
            <UsersRound size={22} className="text-zinc-500" />
            <p className="text-sm font-medium text-zinc-300">{t('groups.emptyTitle')}</p>
            <p className="text-xs text-zinc-500">{t('groups.emptyHint')}</p>
          </div>
        )}
        {groups !== null && groups.length > 0 && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {groups.map(group => (
              <Link
                key={group.group_id}
                to={`/app/groups/${group.group_id}`}
                className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-[var(--accent-border)] hover:bg-white/[0.04]"
              >
                <div>
                  <h2 className="text-base font-semibold text-zinc-100 group-hover:text-[var(--accent-text)]">{group.name}</h2>
                  <p className="mt-0.5 text-xs text-zinc-500">{t('groups.teacherLabel')}: {group.teacher_name}</p>
                  {group.description && <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-400">{group.description}</p>}
                </div>
                <div className="mt-4 border-t border-white/[0.06] pt-3">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span>{t('groups.progressLine', { submitted: group.submitted_count, tasks: group.tasks_count })}</span>
                    {group.graded_count > 0 && <span className="text-[var(--accent-secondary)]">{t('groups.averageScore', { score: group.average_score })}</span>}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-600">
                    <span>{formatDate(group.joined_at, { day: 'numeric', month: 'short' })}</span>
                    <span className="inline-flex items-center gap-1 text-[var(--accent-secondary)]">{t('groups.open')} <ArrowRight size={12} /></span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
