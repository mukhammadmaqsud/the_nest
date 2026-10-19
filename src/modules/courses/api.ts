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
}

export function learningDestination(item: RecentLearningItem): string {
  const query = new URLSearchParams({ [item.kind]: item.contentId, lesson: item.lessonId });
  return `/app/workspace?${query}#workspace-${item.kind === 'course' ? 'courses' : 'classes'}`;
}

export function useLearningResource<T>(path: string | null) {
  const userId = useAuthStore(state => state.user?.id);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: boolean }>({ data: null, loading: !!path, error: false });
  useEffect(() => {
    if (!path || !userId) return;
    let controller: AbortController | null = null;
    const load = async () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      setState({ data: null, loading: true, error: false });
      try {
        const data = await api<T>(path, { signal: request.signal });
        if (!request.signal.aborted) setState({ data, loading: false, error: false });
      } catch {
        if (!request.signal.aborted) setState({ data: null, loading: false, error: true });
      }
    };
    const visible = () => { if (document.visibilityState === 'visible') void load(); };
    void load();
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    return () => { controller?.abort(); window.removeEventListener('focus', visible); document.removeEventListener('visibilitychange', visible); };
  }, [path, userId, attempt]);
  return { ...state, retry: () => setAttempt(value => value + 1) };
}
