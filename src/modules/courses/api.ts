import { api } from '@/lib/api';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';

export interface RecentLearningItem {
  kind: 'course' | 'class';
  contentId: string;
  title: string;
  lessonId: string;
  lessonTitle: string;
  lastAccessedAt: string;
  positionSeconds: number;
  durationSeconds: number;
}

export interface WorkspaceLesson extends Omit<RecentLearningItem, 'lastAccessedAt'> {
  videoUrl: string;
  description: string;
  preview: boolean;
  revision: number;
  completed: boolean;
}

export function learningDestination(item: RecentLearningItem): string {
  if (item.kind === 'course') return courseDestination(item.contentId, item.lessonId);
  const query = new URLSearchParams({ [item.kind]: item.contentId, lesson: item.lessonId });
  return `/app/workspace?${query}#workspace-classes`;
}

export function useLearningResource<T>(path: string | null, refreshOnFocus = true) {
  const userId = useAuthStore((state) => state.user?.id);
  const identity = `${userId ?? 'public'}:${path}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ identity: string; data: T | null; loading: boolean; error: boolean; errorMessage?: string }>({
    identity,
    data: null,
    loading: !!path,
    error: false,
  });
  useEffect(() => {
    if (!path) return;
    let controller: AbortController | null = null;
    const load = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      setState((previous) =>
        previous.identity === identity && previous.data
          ? { ...previous, loading: false, error: false }
          : { identity, data: null, loading: true, error: false },
      );
      try {
        const data = await api<T>(path, { signal: request.signal });
        if (!request.signal.aborted) setState({ identity, data, loading: false, error: false });
      } catch (failure) {
        if (!request.signal.aborted)
          setState((previous) => ({
            identity,
            data: previous.identity === identity ? previous.data : null,
            loading: false,
            error: true,
            errorMessage: failure instanceof Error && 'retryAfter' in failure && failure.retryAfter ? failure.message : undefined,
          }));
      }
    };
    const visible = () => {
      if (refreshOnFocus && document.visibilityState === 'visible') void load();
    };
    const reconnect = () => void load();
    void load();
    window.addEventListener('focus', visible);
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', visible);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', visible);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [path, identity, refreshOnFocus, attempt]);
  const current = state.identity === identity ? state : { data: null, loading: !!path, error: false };
  return { ...current, retry: () => setAttempt((value) => value + 1) };
}

export interface CourseSummary {
  id: string;
  title: string;
  summary: string;
  coverUrl: string;
  teacher: { id: string; name: string; nickname: string };
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  visibility?: 'PUBLIC' | 'PRIVATE';
  joinMode?: 'IMMEDIATE' | 'REQUEST';
  free: boolean;
  enrolled: boolean;
  lessonCount: number;
  completedLessons: number;
}
export interface LessonSummary {
  id: string;
  title: string;
  position: number;
  durationSeconds: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  completed: boolean;
  videoUrl?: string;
  description?: string;
}
export interface CourseSection {
  id: string;
  title: string;
  position: number;
  lessons: LessonSummary[];
}
export interface CourseDetail extends CourseSummary {
  description: string;
  sections: CourseSection[];
  resumeLessonId?: string;
}
export interface CoursePage {
  items: CourseSummary[];
  nextPage: number | null;
}

export const courseDestination = (courseId: string, lessonId?: string, teacher = false) =>
  `${teacher ? '/teacher/courses' : '/app/workspace/courses'}/${courseId}/learn${lessonId ? `/${lessonId}` : ''}`;
