import { useEffect, useRef, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';
import type { WorkspaceLesson } from './api';
import { mergeProgress, type ProgressSnapshot } from './progress';
import { parseQueuedProgress, progressQueuePrefix, retainProgressWriter } from './progressQueue';

export type SaveStatus = 'saved' | 'saving' | 'pending';

export default function useLessonProgress(lesson: WorkspaceLesson) {
  const userId = useAuthStore((state) => state.user!.id);
  const key = `${progressQueuePrefix(userId)}${lesson.contentId}:${lesson.lessonId}`;
  const path = `/learning/courses/${lesson.contentId}/lessons/${lesson.lessonId}/progress/`;
  const [initial] = useState<ProgressSnapshot>(() => {
    let queued: ProgressSnapshot | null = null;
    try {
      queued = parseQueuedProgress(localStorage.getItem(key));
    } catch {
      /* Browser storage can be unavailable. Server autosave still works. */
    }
    return queued
      ? mergeProgress(queued, lesson)
      : {
          revision: lesson.revision,
          positionSeconds: lesson.positionSeconds,
          durationSeconds: lesson.durationSeconds,
          completed: lesson.completed,
        };
  });
  const current = useRef(initial);
  const dirty = useRef(!lesson.preview);
  const version = useRef(0);
  const pending = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);
  const [status, setStatus] = useState<SaveStatus>(lesson.preview ? 'saved' : 'pending');
  const [completed, setCompleted] = useState(initial.completed);
  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify(current.current));
    } catch {
      /* Continue server saves when storage is full. */
    }
  };
  const report = (next: SaveStatus) => {
    if (mounted.current) setStatus(next);
  };
  const flush = () => {
    if (lesson.preview || !dirty.current || useAuthStore.getState().user?.id !== userId)
      return Promise.resolve();
    if (pending.current) return pending.current;
    const write = async () => {
      for (let attempt = 0; attempt < 3 && dirty.current; attempt++) {
        if (useAuthStore.getState().user?.id !== userId) break;
        const sentVersion = version.current;
        report('saving');
        try {
          const saved = await api<ProgressSnapshot>(path, {
            method: 'PUT',
            body: JSON.stringify(current.current),
            keepalive: true,
          });
          current.current = {
            ...current.current,
            revision: saved.revision,
            completed: current.current.completed || saved.completed,
          };
          if (mounted.current) setCompleted(current.current.completed);
          dirty.current = sentVersion !== version.current;
          if (dirty.current) persist();
          else {
            try {
              localStorage.removeItem(key);
            } catch {
              /* Nothing else to clear. */
            }
          }
          report(dirty.current ? 'pending' : 'saved');
        } catch (error) {
          const remote =
            error instanceof ApiError && error.status === 409
              ? (error.details as { progress?: ProgressSnapshot } | null)?.progress
              : null;
          if (remote) {
            current.current = mergeProgress(current.current, remote);
            persist();
            continue;
          }
          report('pending');
          break;
        }
      }
    };
    pending.current = write().finally(() => {
      pending.current = null;
      if (dirty.current) report('pending');
    });
    return pending.current;
  };
  const sample = (position: number, duration: number, done = false, immediate = false) => {
    if (lesson.preview || !Number.isFinite(position) || !Number.isFinite(duration)) return Promise.resolve();
    const knownDuration = lesson.durationSeconds || Math.max(0, Math.min(86400, Math.floor(duration)));
    const nextPosition = Math.min(Math.max(0, Math.floor(position)), knownDuration || 86400);
    if (
      !immediate &&
      dirty.current &&
      current.current.positionSeconds === nextPosition &&
      current.current.durationSeconds === knownDuration &&
      current.current.completed === (current.current.completed || done)
    )
      return Promise.resolve();
    current.current = {
      ...current.current,
      positionSeconds: nextPosition,
      durationSeconds: knownDuration,
      completed: current.current.completed || done,
    };
    dirty.current = true;
    version.current++;
    persist();
    report('pending');
    if (current.current.completed && mounted.current) setCompleted(true);
    return immediate ? flush() : Promise.resolve();
  };
  const latest = useRef({ flush, sample });
  useEffect(() => {
    latest.current = { flush, sample };
  });
  useEffect(() => {
    mounted.current = true;
    const release = retainProgressWriter(key);
    const wake = () => void latest.current.flush();
    const hidden = () => {
      if (document.visibilityState === 'hidden') wake();
    };
    const timer = setInterval(wake, 10_000);
    wake();
    window.addEventListener('online', wake);
    window.addEventListener('pagehide', wake);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener('online', wake);
      window.removeEventListener('pagehide', wake);
      document.removeEventListener('visibilitychange', hidden);
      void latest.current.flush().finally(release);
    };
  }, [key]);
  return {
    status,
    completed,
    initialPosition: initial.positionSeconds,
    sample,
    flush,
    snapshot: () => current.current,
  };
}
