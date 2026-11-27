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
  join_mode: 'IMMEDIATE' | 'REQUEST';
  my_status: 'NONE' | 'ACTIVE' | 'PENDING' | 'REJECTED';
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

  getClasses: async (signal?: AbortSignal) => {
    return api<PublicClass[]>('/student/classes/', { signal });
  },

  requestJoin: async (groupId: number) => {
    return api<{ status: PublicClass['my_status']; group_id: number; group_name?: string }>(
      `/student/classes/${groupId}/request/`,
      { method: 'POST', body: '{}' },
    );
  },
};
