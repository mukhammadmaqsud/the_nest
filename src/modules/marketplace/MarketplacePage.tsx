import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Search } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { t } from '@/i18n';
import { api } from '@/lib/api';
import { clearLearningReturn } from '@/lib/learningReturn';
import { useAuthStore } from '@/store/useAuthStore';
import {
  courseDestination,
  useLearningResource,
  type CourseDetail,
  type CoursePage,
} from '@/modules/courses/api';
import { CourseCard, Pagination, ResourceStatus } from '@/modules/courses/CourseUI';
import { buttonClass, courseError, fieldClass, secondaryClass } from '@/modules/courses/courseStyles';
import ClassesTab from './ClassesTab';

export default function MarketplacePage() {
  const { courseId } = useParams();
  const inApp = useLocation().pathname.startsWith('/app');
  const base = inApp ? '/app/marketplace' : '/marketplace';
  const tab = new URLSearchParams(useLocation().search).get('tab') === 'classes' ? 'classes' : 'courses';
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [appliedFor, setAppliedFor] = useState<string | null>(null);
  useEffect(() => {
    if (user && courseId) clearLearningReturn();
  }, [user, courseId]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  const catalog = useLearningResource<CoursePage>(
    courseId || tab === 'classes' ? null : `/catalog/courses/?page=${page}&q=${encodeURIComponent(search)}`,
  );
  const detail = useLearningResource<CourseDetail>(courseId ? `/catalog/courses/${courseId}/` : null);
  const setTab = (next: 'courses' | 'classes') =>
    navigate({ search: next === 'classes' ? '?tab=classes' : '' }, { replace: true });
  const enroll = async () => {
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`${base}/${courseId}`)}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api<{ enrolled: boolean }>(`/catalog/courses/${courseId}/enroll/`, { method: 'POST', body: '{}' });
      if (result.enrolled) navigate(courseDestination(courseId!));
      else setAppliedFor(courseId ?? null);
    } catch (error) {
      setError(courseError(error));
    } finally {
      setBusy(false);
    }
  };
  const joinCode = async () => {
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(base)}`);
      return;
    }
    setCodeBusy(true);
    setError('');
    try {
      const result = await api<{ courseId: string }>('/catalog/courses/join-code/', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim() }),
      });
      navigate(courseDestination(result.courseId));
    } catch (failure) {
      setError(courseError(failure));
    } finally {
      setCodeBusy(false);
    }
  };
  return (
    <div
      className={`h-full w-full overflow-y-auto bg-[var(--theme-canvas)] ${inApp ? '' : 'brand-pomegranate'}`}
    >
      {!inApp && (
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold">
            <Logo showText={false} iconClassName="h-8 w-8" />
            AnorDesk
          </Link>
          <Link
            className={secondaryClass}
              to={user ? (user.role === 'TEACHER' ? '/teacher' : '/app/workspace') : '/auth'}
          >
            {user ? t('Workspace') : t('Sign in')}
          </Link>
        </header>
      )}
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-8 sm:py-8 lg:px-10">
        {courseId ? (
          <>
            <Link to={base} className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-zinc-400">
              <ArrowLeft size={17} />
              {t('Marketplace')}
            </Link>
            <ResourceStatus {...detail} />
            {detail.data && (
              <div className="grid items-start gap-8 lg:grid-cols-[1fr_320px]">
                <div className="min-w-0">
                  <p className="text-xs text-accent-soft">{t('course.freeBeta')}</p>
                  <h1 className="app-page-title mt-3 break-words font-semibold tracking-tight">
                    {detail.data.title}
                  </h1>
                  <p className="mt-3 text-sm text-zinc-400">
                    {detail.data.teacher.name} · {t('course.lessonCount', { count: detail.data.lessonCount })}
                  </p>
                  <p className="course-description mt-5 whitespace-pre-wrap break-words text-base leading-8 text-zinc-300">
                    {detail.data.description || detail.data.summary}
                  </p>
                  <h2 className="mb-4 mt-9 text-lg font-medium">{t('course.curriculum')}</h2>
                  <div className="space-y-3">
                    {detail.data.sections.map((section) => (
                      <section key={section.id} className="rounded-2xl border border-white/[0.08] p-5">
                        <h3 className="break-words text-sm font-medium">{section.title}</h3>
                        <ol className="mt-3 space-y-3">
                          {section.lessons.map((lesson) => (
                            <li key={lesson.id} className="flex items-center gap-3 text-sm text-zinc-400">
                              <BookOpen size={15} className="shrink-0" />
                              <span className="break-words">{lesson.title}</span>
                            </li>
                          ))}
                        </ol>
                      </section>
                    ))}
                  </div>
                </div>
                <aside className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 lg:sticky lg:top-6">
                  {detail.data.coverUrl && (
                    <img
                      src={detail.data.coverUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="mb-5 aspect-video w-full rounded-xl object-cover"
                    />
                  )}
                  <h2 className="text-xl font-medium">{t('course.free')}</h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-400">{t('course.betaNote')}</p>
                  {user?.role === 'TEACHER' ? (
                    <p className="mt-5 text-sm text-zinc-400">{t('course.studentOnly')}</p>
                  ) : appliedFor === detail.data.id ? (
                    <p className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
                      {t('course.requestSent')}
                    </p>
                  ) : detail.data.enrolled ? (
                    <Link to={courseDestination(detail.data.id)} className={`${buttonClass} mt-5 w-full`}>
                      {t('course.start')}
                      <ArrowRight size={16} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void enroll()}
                      className={`${buttonClass} mt-5 w-full`}
                    >
                      {busy
                        ? t('course.enrolling')
                        : t(detail.data.joinMode === 'REQUEST' ? 'course.requestJoin' : 'course.enroll')}
                      <ArrowRight size={16} />
                    </button>
                  )}
                  {error && (
                    <p role="alert" className="mt-3 text-sm text-red-300">
                      {error}
                    </p>
                  )}
                </aside>
              </div>
            )}
          </>
        ) : (
          <>
            <header className="flex flex-col justify-between gap-5 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 text-xs text-accent-soft">{t('course.freeBeta')}</p>
                <h1 className="app-page-title font-semibold tracking-tight">{t('Marketplace')}</h1>
                <p className="mt-2 text-sm text-zinc-400">{t('course.catalogIntro')}</p>
              </div>
              <label className="relative block w-full sm:max-w-xs">
                <span className="sr-only">{t('course.search')}</span>
                <Search size={17} className="pointer-events-none absolute left-3 top-3.5 text-zinc-500" />
                <input
                  type="search"
                  value={query}
                  maxLength={100}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('course.search')}
                  className={`${fieldClass} pl-10`}
                />
              </label>
            </header>
            <div className="mt-6 inline-flex rounded-2xl border border-white/10 bg-white/[0.03] p-1">
              <button
                type="button"
                onClick={() => setTab('courses')}
                aria-pressed={tab === 'courses'}
                className={`min-h-10 rounded-xl px-4 text-sm font-medium transition-colors ${tab === 'courses' ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                {t('marketplace.tabCourses')}
              </button>
              <button
                type="button"
                onClick={() => setTab('classes')}
                aria-pressed={tab === 'classes'}
                className={`min-h-10 rounded-xl px-4 text-sm font-medium transition-colors ${tab === 'classes' ? 'bg-accent-muted text-accent-soft' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                {t('marketplace.tabClasses')}
              </button>
            </div>
            {tab === 'classes' ? (
              <ClassesTab signedIn={!!user} />
            ) : (
              <>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void joinCode();
                  }}
                  className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4"
                >
                  <label htmlFor="join-course-code" className="text-sm text-zinc-400">
                    {t('marketplace.joinCodeHint')}
                  </label>
                  <input
                    id="join-course-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    maxLength={16}
                    placeholder={t('marketplace.joinCodePlaceholder')}
                    className={`${fieldClass} min-h-11 w-full sm:w-44`}
                  />
                  <button type="submit" disabled={codeBusy || code.trim().length < 4} className={secondaryClass}>
                    {codeBusy ? t('course.enrolling') : t('marketplace.joinCodeAction')}
                  </button>
                  {error && (
                    <p role="alert" className="w-full text-sm text-red-300">
                      {error}
                    </p>
                  )}
                </form>
                <div className="mt-7">
                  <ResourceStatus {...catalog} />
              {catalog.data && (
                <>
                  {catalog.data.items.length ? (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {catalog.data.items.map((course) => (
                        <CourseCard key={course.id} course={course}>
                          <Link to={`${base}/${course.id}`} className={`${secondaryClass} w-full`}>
                            {t('course.details')}
                            <ArrowRight size={16} />
                          </Link>
                        </CourseCard>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center text-sm text-zinc-400">
                      <p>{t(search.trim() ? 'course.noCatalog' : 'course.emptyCatalog')}</p>
                      {search.trim() && <button type="button" className={`${secondaryClass} mt-5`} onClick={() => { setQuery(''); setSearch(''); setPage(1); }}>{t('chat.clearSearch')}</button>}
                    </div>
                  )}
                  <Pagination page={page} nextPage={catalog.data.nextPage} onPage={setPage} />
                </>
              )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
