import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronUp,
  FileText,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { formatDate, t } from '@/i18n';
import {
  classContentApi,
  type ChatMessage,
  type TeacherHandout,
  type TeacherLesson,
  type TeacherTodoDay,
} from '@/services/teacherApi';

const panel = 'rounded-2xl border border-white/[0.08] bg-white/[0.025]';
const field = 'min-h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]';
const primaryButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-xs font-semibold text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90 disabled:opacity-50';
const ghostButton = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-50';

function todayKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isHttps(value: string) {
  return value.trim().startsWith('https://');
}

// Server-side clashes carry a machine code; everything else keeps the mapped message.
function contentError(failure: any): string {
  if (failure?.details?.code === 'todo_day_exists') return t('teacher.todoDayExists');
  return failure?.message || t('teacher.lessonSaveFailed');
}

function LessonsPanel({ groupId }: { groupId: number }) {
  const [lessons, setLessons] = useState<TeacherLesson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    classContentApi.getLessons(groupId, controller.signal)
      .then(setLessons)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setVideoUrl('');
    setPublishNow(true);
    setError('');
  };

  const startEdit = (lesson: TeacherLesson) => {
    setEditingId(lesson.id);
    setTitle(lesson.title);
    setContent(lesson.content);
    setVideoUrl(lesson.video_url);
    setPublishNow(lesson.status === 'PUBLISHED');
    setError('');
    setFormOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!title.trim() || (!content.trim() && !videoUrl.trim())) {
      setError(t('teacher.lessonRequired'));
      return;
    }
    if (videoUrl.trim() && !isHttps(videoUrl)) {
      setError(t('teacher.httpsOnly'));
      return;
    }
    setSaving(true);
    setError('');
    const payload = {
      title: title.trim(),
      content: content.trim(),
      video_url: videoUrl.trim(),
      status: (publishNow ? 'PUBLISHED' : 'DRAFT') as 'PUBLISHED' | 'DRAFT',
    };
    try {
      if (editingId) await classContentApi.updateLesson(groupId, editingId, payload);
      else await classContentApi.createLesson(groupId, payload);
      setFormOpen(false);
      resetForm();
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (lesson: TeacherLesson) => {
    setError('');
    try {
      await classContentApi.updateLesson(groupId, lesson.id, {
        status: lesson.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED',
      });
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    }
  };

  const remove = async (lesson: TeacherLesson) => {
    if (!window.confirm(t('teacher.lessonDeleteConfirm', { name: lesson.title }))) return;
    setError('');
    try {
      await classContentApi.deleteLesson(groupId, lesson.id);
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-100">{t('teacher.classLessonsTitle')}</h2>
        <button
          type="button"
          onClick={() => { resetForm(); setFormOpen((value) => !value); }}
          className={ghostButton}
        >
          {formOpen ? <ChevronUp size={14} /> : <Plus size={14} />}
          {formOpen ? t('groups.collapse') : t('teacher.newLesson')}
        </button>
      </div>

      {error && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{error}</p>}

      {formOpen && (
        <form onSubmit={save} className={`${panel} space-y-3 p-4 sm:p-5`}>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('teacher.lessonTitle')} maxLength={200} className={field} />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder={t('teacher.lessonContent')} rows={4} className={`${field} resize-y py-3`} />
          <input value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder={t('teacher.lessonVideoUrl')} type="url" inputMode="url" className={field} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex min-h-11 items-center gap-2 text-xs text-zinc-300">
              <input type="checkbox" checked={publishNow} onChange={(event) => setPublishNow(event.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              {t('teacher.lessonPublishNow')}
            </label>
            <button type="submit" disabled={saving} className={primaryButton}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {editingId ? t('teacher.lessonUpdate') : t('teacher.lessonCreate')}
            </button>
          </div>
        </form>
      )}

      {failed && <p className="text-sm text-red-400">{t('class.lessonsLoadError')}</p>}
      {lessons === null && !failed && (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500"><Loader2 size={16} className="animate-spin" />{t('groups.loading')}</p>
      )}
      {lessons !== null && lessons.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-zinc-400">{t('class.lessonsEmpty')}</p>
      )}
      {lessons?.map((lesson, index) => (
        <article key={lesson.id} className={`${panel} p-4 sm:p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xs font-semibold text-zinc-400">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold text-zinc-100">{lesson.title}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className={`rounded-md border px-1.5 py-0.5 font-medium ${lesson.status === 'PUBLISHED' ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/25 bg-amber-500/10 text-amber-400'}`}>
                    {lesson.status === 'PUBLISHED' ? t('teacher.lessonPublished') : t('teacher.lessonDraft')}
                  </span>
                  {lesson.video_url && <span className="inline-flex items-center gap-1 text-zinc-500"><BookOpen size={11} />{t('class.lessonVideo')}</span>}
                  <span className="text-zinc-600">{formatDate(lesson.created_at, { day: 'numeric', month: 'short' })}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => void toggleStatus(lesson)} className={ghostButton}>
                {lesson.status === 'PUBLISHED' ? t('teacher.unpublish') : t('teacher.publish')}
              </button>
              <button type="button" onClick={() => startEdit(lesson)} aria-label={t('teacher.edit')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition hover:bg-white/10">
                <Pencil size={14} />
              </button>
              <button type="button" onClick={() => void remove(lesson)} aria-label={t('chat.delete')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 transition hover:bg-red-500/10">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
          {lesson.content && <p className="mt-3 whitespace-pre-line text-xs leading-6 text-zinc-400">{lesson.content}</p>}
          {lesson.video_url && <p className="mt-2 truncate text-[11px] text-zinc-600">{lesson.video_url}</p>}
        </article>
      ))}

      <HandoutsPanel groupId={groupId} />
    </div>
  );
}

function HandoutsPanel({ groupId }: { groupId: number }) {
  const [handouts, setHandouts] = useState<TeacherHandout[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    classContentApi.getHandouts(groupId, controller.signal)
      .then(setHandouts)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!title.trim() || !fileUrl.trim()) {
      setError(t('teacher.handoutRequired'));
      return;
    }
    if (!isHttps(fileUrl)) {
      setError(t('teacher.httpsOnly'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await classContentApi.createHandout(groupId, {
        title: title.trim(),
        description: description.trim(),
        file_url: fileUrl.trim(),
      });
      setTitle('');
      setDescription('');
      setFileUrl('');
      setFormOpen(false);
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (handout: TeacherHandout) => {
    if (!window.confirm(t('teacher.handoutDeleteConfirm', { name: handout.title }))) return;
    try {
      await classContentApi.deleteHandout(groupId, handout.id);
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    }
  };

  return (
    <div className="mt-8 space-y-3 border-t border-white/[0.07] pt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-100">{t('class.segmentHandouts')}</h2>
        <button type="button" onClick={() => setFormOpen((value) => !value)} className={ghostButton}>
          {formOpen ? <ChevronUp size={14} /> : <Plus size={14} />}
          {formOpen ? t('groups.collapse') : t('teacher.newHandout')}
        </button>
      </div>
      {error && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{error}</p>}
      {formOpen && (
        <form onSubmit={create} className={`${panel} space-y-3 p-4 sm:p-5`}>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('teacher.handoutTitle')} maxLength={200} className={field} />
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t('teacher.handoutDescription')} rows={2} className={`${field} resize-y py-3`} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input value={fileUrl} onChange={(event) => setFileUrl(event.target.value)} placeholder={t('teacher.handoutFileUrl')} type="url" inputMode="url" className={`${field} sm:flex-1`} />
            <button type="submit" disabled={saving} className={primaryButton}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {t('teacher.handoutCreate')}
            </button>
          </div>
        </form>
      )}
      {failed && <p className="text-sm text-red-400">{t('class.handoutsLoadError')}</p>}
      {handouts === null && !failed && (
        <p className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-500"><Loader2 size={16} className="animate-spin" />{t('groups.loading')}</p>
      )}
      {handouts !== null && handouts.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-sm text-zinc-400">{t('class.handoutsEmpty')}</p>
      )}
      {handouts?.map((handout) => (
        <div key={handout.id} className={`${panel} flex items-center gap-3 p-3.5`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300"><FileText size={15} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-zinc-100">{handout.title}</p>
            {handout.description && <p className="truncate text-[11px] text-zinc-500">{handout.description}</p>}
          </div>
          <a href={handout.file_url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-[var(--accent-secondary)] hover:underline">{t('class.openHandout')}</a>
          <button type="button" onClick={() => void remove(handout)} aria-label={t('chat.delete')} className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/20 bg-red-500/5 text-red-400 transition hover:bg-red-500/10">
            <Trash2 size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

type TodoFormItem = { id?: number; text: string; points: number };

function TodosPanel({ groupId }: { groupId: number }) {
  const [days, setDays] = useState<TeacherTodoDay[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [dayValue, setDayValue] = useState(todayKey);
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<TodoFormItem[]>([{ text: '', points: 1 }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    classContentApi.getTodoDays(groupId, controller.signal)
      .then(setDays)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [groupId, tick]);

  const resetForm = () => {
    setEditingId(null);
    setDayValue(todayKey());
    setTitle('');
    setItems([{ text: '', points: 1 }]);
    setError('');
  };

  const startEdit = (day: TeacherTodoDay) => {
    setEditingId(day.id);
    setDayValue(day.day);
    setTitle(day.title);
    setItems(day.items.map((item) => ({ id: item.id, text: item.text, points: item.points })));
    setError('');
    setFormOpen(true);
  };

  const setItem = (index: number, patch: Partial<TodoFormItem>) => {
    setItems((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const cleaned = items.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text);
    if (!cleaned.length) {
      setError(t('teacher.todoItemsRequired'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await classContentApi.updateTodoDay(groupId, editingId, { day: dayValue, title: title.trim(), items: cleaned });
      } else {
        await classContentApi.createTodoDay(groupId, { day: dayValue, title: title.trim(), items: cleaned });
      }
      setFormOpen(false);
      resetForm();
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (day: TeacherTodoDay) => {
    if (!window.confirm(t('teacher.todoDeleteConfirm'))) return;
    try {
      await classContentApi.deleteTodoDay(groupId, day.id);
      setTick((value) => value + 1);
    } catch (failure: any) {
      setError(contentError(failure));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-100">{t('class.segmentTodos')}</h2>
        <button type="button" onClick={() => { resetForm(); setFormOpen((value) => !value); }} className={ghostButton}>
          {formOpen ? <ChevronUp size={14} /> : <Plus size={14} />}
          {formOpen ? t('groups.collapse') : t('teacher.newTodoDay')}
        </button>
      </div>
      {error && <p className="flex items-center gap-2 text-xs text-red-400"><AlertCircle size={14} />{error}</p>}
      {formOpen && (
        <form onSubmit={save} className={`${panel} space-y-3 p-4 sm:p-5`}>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <input value={dayValue} onChange={(event) => setDayValue(event.target.value)} type="date" required className={field} aria-label={t('teacher.todoDayDate')} />
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('teacher.todoDayTitle')} maxLength={200} className={field} />
          </div>
          <div className="space-y-2">
            {items.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  value={item.text}
                  onChange={(event) => setItem(index, { text: event.target.value })}
                  placeholder={t('teacher.todoItemText')}
                  maxLength={300}
                  className={field}
                />
                <input
                  value={item.points}
                  onChange={(event) => setItem(index, { points: Math.max(1, Math.min(100, Number(event.target.value) || 1)) })}
                  type="number"
                  min={1}
                  max={100}
                  aria-label={t('teacher.todoItemPoints')}
                  className="min-h-11 w-20 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-center text-sm text-zinc-100 outline-none focus:border-[var(--accent-border)]"
                />
                <button
                  type="button"
                  onClick={() => setItems((current) => current.length > 1 ? current.filter((_, itemIndex) => itemIndex !== index) : current)}
                  aria-label={t('chat.delete')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={() => setItems((current) => [...current, { text: '', points: 1 }])} className={ghostButton}>
              <Plus size={14} /> {t('teacher.todoAddItem')}
            </button>
            <button type="submit" disabled={saving} className={primaryButton}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {editingId ? t('teacher.todoUpdate') : t('teacher.todoCreate')}
            </button>
          </div>
        </form>
      )}
      {failed && <p className="text-sm text-red-400">{t('class.todoLoadError')}</p>}
      {days === null && !failed && (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500"><Loader2 size={16} className="animate-spin" />{t('groups.loading')}</p>
      )}
      {days !== null && days.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-zinc-400">{t('class.todoEmpty')}</p>
      )}
      {days?.map((day) => (
        <section key={day.id} className={panel}>
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3 sm:px-5">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">{day.title || formatDate(day.day, { day: 'numeric', month: 'long' })}</h3>
              <p className="mt-0.5 text-[11px] text-zinc-500">{formatDate(day.day, { day: 'numeric', month: 'short', weekday: 'short' })} · {t('teacher.todoPointsTotal', { points: day.points_total })}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => startEdit(day)} aria-label={t('teacher.edit')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition hover:bg-white/10">
                <Pencil size={14} />
              </button>
              <button type="button" onClick={() => void remove(day)} aria-label={t('chat.delete')} className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 transition hover:bg-red-500/10">
                <Trash2 size={14} />
              </button>
            </div>
          </header>
          <ul className="divide-y divide-white/[0.05]">
            {day.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
                <CheckCircle2 size={15} className={item.completed_count > 0 ? 'text-emerald-400' : 'text-zinc-600'} />
                <span className="min-w-0 flex-1 text-zinc-200">{item.text}</span>
                <span className="shrink-0 text-[11px] text-zinc-500">{t('teacher.todoCompletedCount', { count: item.completed_count })}</span>
                <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-400">{item.points}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ChatPanel({ groupId }: { groupId: number }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const lastId = useRef(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      classContentApi.getChat(groupId, lastId.current || null)
        .then((rows) => {
          if (cancelled) return;
          setFailed(false);
          if (!rows.length) return;
          lastId.current = rows[rows.length - 1].id;
          setMessages((current) => [...(current ?? []), ...rows]);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    };
    load();
    const timer = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [groupId, tick]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const message = await classContentApi.sendChat(groupId, text);
      lastId.current = Math.max(lastId.current, message.id);
      setMessages((current) => [...(current ?? []), message]);
      setBody('');
    } catch (failure: any) {
      setSendError(failure?.message || t('class.chatSendFailed'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`${panel} flex h-[calc(100dvh-22rem)] min-h-[22rem] flex-col overflow-hidden`}>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
        {failed && messages === null && (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-zinc-400">
            <AlertCircle size={18} className="text-red-400" />
            {t('class.chatLoadError')}
            <button type="button" onClick={() => { setFailed(false); setTick((value) => value + 1); }} className={`${ghostButton} mt-2`}>{t('groups.retry')}</button>
          </div>
        )}
        {messages === null && !failed && (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-500"><Loader2 size={16} className="animate-spin" />{t('groups.loading')}</p>
        )}
        {messages !== null && messages.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <MessageSquare size={20} className="text-zinc-500" />
            <p className="text-sm text-zinc-400">{t('class.chatEmpty')}</p>
          </div>
        )}
        {messages?.map((message) => {
          const mine = message.sender_role === 'teacher';
          return (
            <div key={message.id} className={`flex gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-semibold ${mine ? 'bg-[var(--accent-muted)] text-[var(--accent-secondary)]' : 'bg-white/10 text-zinc-300'}`}>
                {message.sender_avatar
                  ? <img src={message.sender_avatar} alt="" className="h-full w-full object-cover" />
                  : message.sender_name.slice(0, 1).toUpperCase()}
              </span>
              <div className={`flex max-w-[80%] flex-col ${mine ? 'items-end text-right' : ''}`}>
                <span className="mb-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                  {message.sender_name}
                  <span>·</span>
                  <span>{formatDate(message.created_at, { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <p className={`whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-sm leading-6 ${
                  mine ? 'rounded-tr-md bg-[var(--accent)] text-white' : 'rounded-tl-md border border-white/[0.08] bg-white/[0.05] text-zinc-200'
                }`}>{message.body}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      {sendError && <p className="flex items-center gap-2 px-5 pb-2 text-xs text-red-400"><AlertCircle size={13} />{sendError}</p>}
      <form onSubmit={send} className="flex items-center gap-2 border-t border-white/[0.07] p-3 sm:p-4">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={t('class.chatPlaceholder')}
          maxLength={2000}
          className="min-h-11 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-[var(--accent-border)] focus:bg-white/[0.06]"
        />
        <button type="submit" disabled={!body.trim() || sending} aria-label={t('class.chatSend')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90 disabled:opacity-50">
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </form>
    </section>
  );
}

export default function TeacherClassContent({ groupId, tab }: { groupId: number; tab: 'lessons' | 'todos' | 'chat' }) {
  if (tab === 'lessons') return <LessonsPanel groupId={groupId} />;
  if (tab === 'todos') return <TodosPanel groupId={groupId} />;
  return <ChatPanel groupId={groupId} />;
}
