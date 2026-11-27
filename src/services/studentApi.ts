import { api } from '@/lib/api';

export interface StudentGroup {
  group_id: number;
  name: string;
  description: string;
  invite_code: string;
  teacher_name: string;
  joined_at: string;
  tasks_count: number;
  submitted_count: number;
  graded_count: number;
  average_score: number;
}

export interface StudentSubmission {
  id: number;
  assignment: number;
  content: string;
  file_url: string;
  status: 'PENDING' | 'GRADED' | 'REJECTED';
  score: number | null;
  feedback: string;
  submitted_at: string;
  graded_at: string | null;
}

export interface StudentTask {
  id: number;
  group: number;
  title: string;
  instructions: string;
  deadline: string | null;
  max_score: number;
  status: 'PUBLISHED';
  created_at: string;
  own_submission: StudentSubmission | null;
}

export interface JoinGroupResult {
  detail: string;
  group_id: number;
  group_name: string;
  teacher_name: string;
}

export interface PublicClass {
  id: number;
  name: string;
  description: string;
  teacher_name: string;
  students_count: number;
  tasks_count: number;
  lessons_count: number;
  join_mode: 'IMMEDIATE' | 'REQUEST';
  visibility: 'PUBLIC' | 'PRIVATE';
  my_status: 'NONE' | 'ACTIVE' | 'PENDING' | 'REJECTED';
}

export interface StudentClassDetail {
  group_id: number;
  name: string;
  description: string;
  invite_code: string;
  teacher_name: string;
  joined_at: string;
}

export interface ClassLesson {
  id: number;
  title: string;
  content: string;
  video_url: string;
  position: number;
  created_at: string;
}

export interface ClassHandout {
  id: number;
  title: string;
  description: string;
  file_url: string;
  position: number;
  created_at: string;
}

export interface ClassTodoItem {
  id: number;
  text: string;
  points: number;
  position: number;
  completed: boolean;
  completed_at: string | null;
}

export interface ClassTodoDay {
  id: number;
  day: string;
  title: string;
  items: ClassTodoItem[];
  points_total: number;
  points_earned: number;
  created_at: string;
}

export interface ClassChatMessage {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_avatar: string | null;
  sender_role: 'teacher' | 'student';
  body: string;
  created_at: string;
}

export const studentApi = {
  getGroups: async (signal?: AbortSignal) => {
    return api<StudentGroup[]>('/student/groups/', { signal });
  },

  getTasks: async (groupId: number, signal?: AbortSignal) => {
    return api<StudentTask[]>(`/student/groups/${groupId}/tasks/`, { signal });
  },

  joinGroup: async (inviteCode: string) => {
    return api<JoinGroupResult>('/student/groups/join/', {
      method: 'POST',
      body: JSON.stringify({ invite_code: inviteCode }),
    });
  },

  submitTask: async (groupId: number, taskId: number, data: { content?: string; file_url?: string }) => {
    return api<StudentSubmission>(`/student/groups/${groupId}/tasks/${taskId}/submit/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getClasses: async (signal?: AbortSignal, query = '') => {
    const suffix = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return api<PublicClass[]>(`/student/classes/${suffix}`, { signal });
  },

  getGroupDetail: async (groupId: number, signal?: AbortSignal) => {
    return api<StudentClassDetail>(`/student/groups/${groupId}/`, { signal });
  },

  getLessons: async (groupId: number, signal?: AbortSignal) => {
    return api<ClassLesson[]>(`/student/groups/${groupId}/lessons/`, { signal });
  },

  getHandouts: async (groupId: number, signal?: AbortSignal) => {
    return api<ClassHandout[]>(`/student/groups/${groupId}/handouts/`, { signal });
  },

  getTodoDays: async (groupId: number, signal?: AbortSignal) => {
    return api<ClassTodoDay[]>(`/student/groups/${groupId}/todo-days/`, { signal });
  },

  toggleTodoItem: async (groupId: number, itemId: number, completed: boolean) => {
    return api<{ item_id: number; completed: boolean; completed_at: string | null }>(
      `/student/groups/${groupId}/todo-items/${itemId}/toggle/`,
      { method: 'POST', body: JSON.stringify({ completed }) },
    );
  },

  getChat: async (groupId: number, after: number | null, signal?: AbortSignal) => {
    const suffix = after ? `?after=${after}` : '';
    return api<ClassChatMessage[]>(`/student/groups/${groupId}/chat/${suffix}`, { signal });
  },

  sendChat: async (groupId: number, body: string) => {
    return api<ClassChatMessage>(`/student/groups/${groupId}/chat/`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  requestJoin: async (groupId: number) => {
    return api<{ status: PublicClass['my_status']; group_id: number; group_name?: string }>(
      `/student/classes/${groupId}/request/`,
      { method: 'POST', body: '{}' },
    );
  },
};
