import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardList, Clock3, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { t } from '@/i18n';
import { buttonClass, courseError, secondaryClass } from '@/modules/courses/courseStyles';
import { studentApi, type PublicClass } from '@/services/studentApi';

const statusBadge: Record<string, string> = {
  ACTIVE: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400',
  PENDING: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
  REJECTED: 'border-red-500/25 bg-red-500/10 text-red-400',
};

function StatusBadge({ status }: { status: string }) {
  if (status !== 'ACTIVE' && status !== 'PENDING' && status !== 'REJECTED') return null;
  return (
    <span className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-medium ${statusBadge[status]}`}>
      {status === 'ACTIVE' ? t('classes.joined') : status === 'PENDING' ? t('classes.pending') : t('classes.declined')}
    </span>
  );
}

export default function ClassesTab({ signedIn, query = '' }: { signedIn: boolean; query?: string }) {
  const [rows, setRows] = useState<PublicClass[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    studentApi.getClasses(controller.signal)
      .then(setRows)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [signedIn]);

  const apply = (id: number, status: PublicClass['my_status']) =>
    setRows((value) => (value ?? []).map((row) => (row.id === id ? { ...row, my_status: status } : row)));

  const join = async (row: PublicClass) => {
    if (busyId !== null) return;
    setBusyId(row.id);
    setError('');
    try {
      const result = await studentApi.requestJoin(row.id);
      apply(row.id, result.status === 'ACTIVE' ? 'ACTIVE' : 'PENDING');
    } catch (failure) {
      setError(courseError(failure));
    } finally {
      setBusyId(null);
    }
  };

  if (!signedIn) {
    return (
      <div className="mt-7 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
        <p className="text-sm text-zinc-400">{t('classes.signIn')}</p>
      </div>
    );
  }
  if (failed) {
    return (
      <div className="mt-7 rounded-2xl border border-red-500/20 bg-red-500/[0.06] px-6 py-10 text-center text-sm text-zinc-300">
        {t('classes.loadError')}
      </div>
    );
  }
  if (rows === null) {
    return (
      <div className="mt-7 flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Clock3 size={16} className="animate-pulse" /> {t('groups.loading')}
      </div>
    );
  }
  const open = openId === null ? null : rows.find((row) => row.id === openId) ?? null;
  const needle = query.trim().toLowerCase();
  const matched = needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  if (open) {
    return (
      <div className="mt-7">
        <button
          type="button"
          onClick={() => setOpenId(null)}
          className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-zinc-400"
        >
          <ArrowLeft size={17} />
          {t('classes.all')}
        </button>
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0">
            <h2 className="app-page-title break-words font-semibold tracking-tight">{open.name}</h2>
            <p className="mt-3 text-sm text-zinc-400">
              {open.teacher_name} · {t('classes.meta', { students: open.students_count, tasks: open.tasks_count })}
            </p>
            <p className="mt-5 whitespace-pre-wrap break-words text-base leading-8 text-zinc-300">
              {open.description || t('classes.noDescription')}
            </p>
          </div>
          <aside className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 lg:sticky lg:top-6">
            <h3 className="text-sm font-medium text-zinc-300">{t('classes.about')}</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              {t(open.join_mode === 'REQUEST' ? 'classes.approvalNote' : 'classes.openNote')}
            </p>
            {open.my_status === 'ACTIVE' ? (
              <Link to={`/app/groups/${open.id}`} className={`${buttonClass} mt-5 w-full`}>
                {t('classes.open')}
                <ArrowRight size={16} />
              </Link>
            ) : open.my_status === 'PENDING' ? (
              <p className="mt-5 flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
                <Clock3 size={16} /> {t('classes.pending')}
              </p>
            ) : (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void join(open)}
                className={`${buttonClass} mt-5 w-full`}
              >
                {busyId === open.id
                  ? t('classes.joining')
                  : t(open.join_mode === 'REQUEST' ? 'classes.request' : 'classes.join')}
                <ArrowRight size={16} />
              </button>
            )}
            {open.my_status === 'REJECTED' && (
              <p className="mt-3 text-sm text-zinc-400">{t('classes.rejected')}</p>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-300">
                {error}
              </p>
            )}
          </aside>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-7">
      {matched.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center text-sm text-zinc-400">
          {needle ? t('classes.noMatch') : t('classes.empty')}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {matched.map((row) => (
            <article key={row.id} className="flex flex-col rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 break-words text-sm font-medium">{row.name}</h3>
                <StatusBadge status={row.my_status} />
              </div>
              <p className="mt-2 text-xs text-zinc-500">{row.teacher_name}</p>
              <p className="mt-3 line-clamp-3 flex-1 text-sm leading-6 text-zinc-400">
                {row.description || t('classes.noDescription')}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={14} /> {row.students_count}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ClipboardList size={14} /> {row.tasks_count}
                </span>
                <span className={`rounded-lg border px-2 py-1 ${row.join_mode === 'REQUEST' ? 'border-white/10 text-zinc-400' : 'border-accent/30 text-accent-soft'}`}>
                  {t(row.join_mode === 'REQUEST' ? 'classes.modeRequest' : 'classes.modeImmediate')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpenId(row.id)}
                className={`${secondaryClass} mt-4 w-full`}
              >
                {t('classes.details')}
                <ArrowRight size={16} />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
