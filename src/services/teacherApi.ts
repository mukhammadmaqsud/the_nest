import { api } from '@/lib/api';

export interface TeacherKpis {
  total_students: number;
  active_groups: number;
  pending_submissions: number;
  avg_completion_rate: number;
}

export interface RecentActivityItem {
  id: string;
  type: 'submission' | 'join';
  title: string;
  subtitle: string;
  status: string;
  timestamp: string;
}

export interface TeacherDashboardData {
  kpis: TeacherKpis;
  recent_activity: RecentActivityItem[];
}

export interface StudyGroup {
  id: number;
  name: string;
  description: string;
  invite_code: string;
  status: 'ACTIVE' | 'ARCHIVED';
  created_at: string;
  updated_at: string;
  students_count: number;
  tasks_count: number;
  teacher_name: string;
}

export interface GroupStudent {
  id: number;
  student_id: number;
  name: string;
  nickname: string;
  email: string;
  avatar: string | null;
  status: 'ACTIVE' | 'REMOVED';
  joined_at: string;
  completed_tasks: number;
  average_score: number;
}

export interface Assignment {
  id: number;
  group: number;
  group_name: string;
  title: string;
  instructions: string;
  deadline: string | null;
  max_score: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  created_at: string;
  updated_at: string;
  submissions_count: number;
  pending_submissions_count: number;
}

export interface Submission {
  id: number;
  assignment: number;
  assignment_title: string;
  max_score: number;
  student_id: number;
  student_name: string;
  student_nickname: string;
  student_avatar: string | null;
  content: string;
  file_url: string;
  status: 'PENDING' | 'GRADED' | 'REJECTED';
  score: number | null;
  feedback: string;
  submitted_at: string;
  graded_at: string | null;
}

export interface LeaderboardEntry {
  student_id: number;
  name: string;
  nickname: string;
  avatar: string | null;
  tasks_completed: number;
  total_tasks: number;
  total_score: number;
  max_possible_score: number;
  completion_percentage: number;
  joined_at: string;
}

export interface GroupAnalytics {
  group_id: number;
  group_name: string;
  total_students: number;
  total_tasks: number;
  max_possible_score: number;
  leaderboard: LeaderboardEntry[];
}

export interface CourseApplicationItem {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note: string;
  createdAt: string;
  course: { id: string; title: string };
  applicant: { id: string; name: string; nickname: string };
}

export interface GroupRequestItem {
  id: number;
  student_id: number;
  name: string;
  nickname: string;
  email: string;
  avatar: string | null;
  status: string;
  joined_at: string;
  group_id: number;
  group_name: string;
}

export const teacherApi = {
  getDashboard: async (signal?: AbortSignal) => {
    return api<TeacherDashboardData>('/teacher/dashboard/', { signal });
  },

  getGroups: async (signal?: AbortSignal) => {
    return api<StudyGroup[]>('/teacher/groups/', { signal });
  },

  getGroup: async (id: number, signal?: AbortSignal) => {
    return api<StudyGroup>(`/teacher/groups/${id}/`, { signal });
  },

  createGroup: async (data: { name: string; description?: string }) => {
    return api<StudyGroup>('/teacher/groups/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateGroup: async (id: number, data: Partial<StudyGroup>) => {
    return api<StudyGroup>(`/teacher/groups/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  deleteGroup: async (id: number) => {
    return api<{ detail: string }>(`/teacher/groups/${id}/`, {
      method: 'DELETE',
    });
  },

  getGroupStudents: async (groupId: number, signal?: AbortSignal) => {
    return api<GroupStudent[]>(`/teacher/groups/${groupId}/students/`, { signal });
  },

  removeStudent: async (groupId: number, studentId: number) => {
    return api<{ detail: string }>(`/teacher/groups/${groupId}/students/${studentId}/`, {
      method: 'DELETE',
    });
  },

  getTasks: async (groupId: number, signal?: AbortSignal) => {
    return api<Assignment[]>(`/teacher/groups/${groupId}/tasks/`, { signal });
  },

  getTask: async (groupId: number, taskId: number, signal?: AbortSignal) => {
    return api<Assignment>(`/teacher/groups/${groupId}/tasks/${taskId}/`, { signal });
  },

  createTask: async (groupId: number, data: {
    title: string;
    instructions?: string;
    deadline?: string | null;
    max_score?: number;
    status?: 'DRAFT' | 'PUBLISHED';
  }) => {
    return api<Assignment>(`/teacher/groups/${groupId}/tasks/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateTask: async (groupId: number, taskId: number, data: Partial<Assignment>) => {
    return api<Assignment>(`/teacher/groups/${groupId}/tasks/${taskId}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  deleteTask: async (groupId: number, taskId: number) => {
    return api<{ detail: string }>(`/teacher/groups/${groupId}/tasks/${taskId}/`, {
      method: 'DELETE',
    });
  },

  getSubmissions: async (groupId: number, taskId: number, signal?: AbortSignal) => {
    return api<Submission[]>(`/teacher/groups/${groupId}/tasks/${taskId}/submissions/`, { signal });
  },

  gradeSubmission: async (
    groupId: number,
    taskId: number,
    submissionId: number,
    data: { score: number; feedback?: string }
  ) => {
    return api<Submission>(
      `/teacher/groups/${groupId}/tasks/${taskId}/submissions/${submissionId}/grade/`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    );
  },

  getGroupAnalytics: async (groupId: number, signal?: AbortSignal) => {
    return api<GroupAnalytics>(`/teacher/groups/${groupId}/analytics/`, { signal });
  },

  getCourseApplications: async (applicationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING', signal?: AbortSignal) => {
    return api<{ items: CourseApplicationItem[] }>(`/teacher/courses/applications/?status=${applicationStatus}`, { signal });
  },

  decideCourseApplication: async (applicationId: string, decision: 'APPROVED' | 'REJECTED') => {
    return api<{ application: CourseApplicationItem }>(`/teacher/courses/applications/${applicationId}/decide/`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  },

  getGroupRequests: async (signal?: AbortSignal) => {
    return api<GroupRequestItem[]>('/teacher/groups/requests/', { signal });
  },

  decideGroupRequest: async (membershipId: number, decision: 'APPROVE' | 'REJECT') => {
    return api<{ id: number; group_id: number; status: string }>(`/teacher/groups/requests/${membershipId}/decide/`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  },
};
