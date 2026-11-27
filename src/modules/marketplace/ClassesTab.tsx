import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ClipboardList, Clock3, GraduationCap, KeyRound, Lock, Users } from 'lucide-react';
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
  const [load, setLoad] = useState<{ key: string; failed: boolean } | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const loadKey = `${query}|${tick}`;

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    studentApi.getClasses(controller.signal, query)
      .then((data) => {
        if (controller.signal.aborted) return;
        setRows(data);
        setLoad({ key: loadKey, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ key: loadKey, failed: true });
      });
    return () => controller.abort();
  }, [signedIn, query, loadKey]);

  const current = load?.key === loadKey ? load : null;

  const apply = (id: number, status: PublicClass['my_status']) =>
    setRows((value) => (value ?? []).map((row) => (row.id === id ? { ...row, my_status: status } : row)));

  const join = async (row: PublicClass) => {
    if (busyId !== null) return;
    setBusyId(row.id);
    setError('');
    try {
      if (row.visibility === 'PRIVATE') {
        // The typed code is the key; the card only surfaced because the code matched exactly.
        const result = await studentApi.joinGroup(query.trim().toUpperCase());
        apply(result.group_id, 'ACTIVE');
      } else {
        const result = await studentApi.requestJoin(row.id);
        apply(row.id, result.status === 'ACTIVE' ? 'ACTIVE' : 'PENDING');
      }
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
  if (current?.failed) {
    return (
      <div className="mt-7 rounded-2xl border border-red-500/20 bg-red-500/[0.06] px-6 py-10 text-center text-sm text-zinc-300">
        <p>{t('classes.loadError')}</p>
        <button type="button" className={`${secondaryClass} mt-4`} onClick={() => setTick((value) => value + 1)}>
          {t('Retry')}
        </button>
      </div>
    );
  }
  if (!current || rows === null) {
    return (
      <div className="mt-7 flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Clock3 size={16} className="animate-pulse" /> {t('groups.loading')}
      </div>
    );
  }
  const open = openId === null ? null : rows.find((row) => row.id === openId) ?? null;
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
              <p className="mt-3 text-xs leading-5 text-zinc-500">{t('classes.rejected')}</p>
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
  if (!rows.length) {
    return (
      <div className="mt-7 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
        <GraduationCap size={24} className="mx-auto text-zinc-500" />
        <p className="mt-3 text-sm text-zinc-400">{t(query.trim() ? 'classes.noMatch' : 'classes.empty')}</p>
      </div>
    );
  }

  return (
    <div className="mt-7 space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      {rows.map((row) => (
        <article
          key={row.id}
          className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 transition hover:border-emerald-500/25 hover:bg-white/[0.04] sm:flex-row sm:items-center sm:p-5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
            <GraduationCap size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="break-words text-base font-semibold text-zinc-100">{row.name}</h2>
              <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                {t('marketplace.tabClasses')}
              </span>
              {row.visibility === 'PRIVATE' && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                  <Lock size={10} /> {t('classes.privateBadge')}
                </span>
              )}
              <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                {t(row.join_mode === 'REQUEST' ? 'classes.modeRequest' : 'classes.modeImmediate')}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">{t('groups.teacherLabel')}: {row.teacher_name}</p>
            {row.description && <p className="mt-1.5 line-clamp-1 text-xs leading-5 text-zinc-400">{row.description}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1"><Users size={12} />{t('classes.studentsChip', { count: row.students_count })}</span>
              <span className="inline-flex items-center gap-1"><BookOpen size={12} />{t('classes.lessonsChip', { count: row.lessons_count })}</span>
              <span className="inline-flex items-center gap-1"><ClipboardList size={12} />{t('classes.tasksChip', { count: row.tasks_count })}</span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-stretch">
            <StatusBadge status={row.my_status} />
            {row.my_status === 'ACTIVE' ? (
              <Link to={`/app/groups/${row.id}`} className={secondaryClass}>
                {t('classes.open')}
                <ArrowRight size={15} />
              </Link>
            ) : row.my_status === 'PENDING' ? (
              <span className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 text-xs font-medium text-amber-400">
                <Clock3 size={13} /> {t('classes.pending')}
              </span>
            ) : row.visibility === 'PRIVATE' ? (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void join(row)}
                className={secondaryClass}
              >
                <KeyRound size={15} />
                {busyId === row.id ? t('classes.joining') : t('marketplace.joinCodeAction')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpenId(row.id)}
                className={secondaryClass}
              >
                {t('classes.details')}
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
