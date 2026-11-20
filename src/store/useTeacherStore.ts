import { create } from 'zustand';
import { teacherApi } from '@/services/teacherApi';
import type {
  TeacherDashboardData,
  StudyGroup,
  GroupStudent,
  Assignment,
  Submission,
  GroupAnalytics,
} from '@/services/teacherApi';

interface TeacherState {
  dashboardData: TeacherDashboardData | null;
  groups: StudyGroup[];
  currentGroup: StudyGroup | null;
  students: GroupStudent[];
  tasks: Assignment[];
  currentTask: Assignment | null;
  submissions: Submission[];
  analytics: GroupAnalytics | null;

  isLoading: boolean;
  isSaving: boolean;
  error: string | null;

  // Actions
  loadDashboard: () => Promise<void>;
  loadGroups: () => Promise<void>;
  loadGroup: (id: number) => Promise<StudyGroup | null>;
  createGroup: (data: { name: string; description?: string }) => Promise<StudyGroup>;
  updateGroup: (id: number, data: Partial<StudyGroup>) => Promise<StudyGroup>;
  deleteGroup: (id: number) => Promise<void>;

  loadStudents: (groupId: number) => Promise<void>;
  removeStudent: (groupId: number, studentId: number) => Promise<void>;

  loadTasks: (groupId: number) => Promise<void>;
  loadTask: (groupId: number, taskId: number) => Promise<Assignment | null>;
  createTask: (groupId: number, data: {
    title: string;
    instructions?: string;
    deadline?: string | null;
    max_score?: number;
    status?: 'DRAFT' | 'PUBLISHED';
  }) => Promise<Assignment>;
  updateTask: (groupId: number, taskId: number, data: Partial<Assignment>) => Promise<Assignment>;
  deleteTask: (groupId: number, taskId: number) => Promise<void>;

  loadSubmissions: (groupId: number, taskId: number) => Promise<void>;
  gradeSubmission: (
    groupId: number,
    taskId: number,
    submissionId: number,
    data: { score: number; feedback?: string }
  ) => Promise<Submission>;

  loadAnalytics: (groupId: number) => Promise<void>;
  clearError: () => void;
}

export const useTeacherStore = create<TeacherState>((set) => ({
  dashboardData: null,
  groups: [],
  currentGroup: null,
  students: [],
  tasks: [],
  currentTask: null,
  submissions: [],
  analytics: null,

  isLoading: false,
  isSaving: false,
  error: null,

  clearError: () => set({ error: null }),

  loadDashboard: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await teacherApi.getDashboard();
      set({ dashboardData: data, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Boshqaruv paneli yuklanmadi', isLoading: false });
    }
  },

  loadGroups: async () => {
    set({ isLoading: true, error: null });
    try {
      const groups = await teacherApi.getGroups();
      set({ groups, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Guruhlar yuklanmadi', isLoading: false });
    }
  },

  loadGroup: async (id: number) => {
    set({ isLoading: true, error: null });
    try {
      const group = await teacherApi.getGroup(id);
      set({ currentGroup: group, isLoading: false });
      return group;
    } catch (err: any) {
      set({ error: err.message || 'Guruh topilmadi', isLoading: false });
      return null;
    }
  },

  createGroup: async (data) => {
    set({ isSaving: true, error: null });
    try {
      const newGroup = await teacherApi.createGroup(data);
      set((state) => ({
        groups: [newGroup, ...state.groups],
        isSaving: false,
      }));
      return newGroup;
    } catch (err: any) {
      set({ error: err.message || 'Guruh yaratilmadi', isSaving: false });
      throw err;
    }
  },

  updateGroup: async (id, data) => {
    set({ isSaving: true, error: null });
    try {
      const updated = await teacherApi.updateGroup(id, data);
      set((state) => ({
        groups: state.groups.map((g) => (g.id === id ? updated : g)),
        currentGroup: state.currentGroup?.id === id ? updated : state.currentGroup,
        isSaving: false,
      }));
      return updated;
    } catch (err: any) {
      set({ error: err.message || 'Guruh yangilanmadi', isSaving: false });
      throw err;
    }
  },

  deleteGroup: async (id) => {
    set({ isSaving: true, error: null });
    try {
      await teacherApi.deleteGroup(id);
      set((state) => ({
        groups: state.groups.filter((g) => g.id !== id),
        currentGroup: state.currentGroup?.id === id ? null : state.currentGroup,
        isSaving: false,
      }));
    } catch (err: any) {
      set({ error: err.message || 'Guruh o‘chirilmadi', isSaving: false });
      throw err;
    }
  },

  loadStudents: async (groupId) => {
    set({ isLoading: true, error: null });
    try {
      const students = await teacherApi.getGroupStudents(groupId);
      set({ students, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'O‘quvchilar ro‘yxati yuklanmadi', isLoading: false });
    }
  },

  removeStudent: async (groupId, studentId) => {
    set({ isSaving: true, error: null });
    try {
      await teacherApi.removeStudent(groupId, studentId);
      set((state) => ({
        students: state.students.filter((s) => s.student_id !== studentId),
        isSaving: false,
      }));
    } catch (err: any) {
      set({ error: err.message || 'O‘quvchi o‘chirilmadi', isSaving: false });
      throw err;
    }
  },

  loadTasks: async (groupId) => {
    set({ isLoading: true, error: null });
    try {
      const tasks = await teacherApi.getTasks(groupId);
      set({ tasks, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Vazifalar yuklanmadi', isLoading: false });
    }
  },

  loadTask: async (groupId, taskId) => {
    set({ isLoading: true, error: null });
    try {
      const task = await teacherApi.getTask(groupId, taskId);
      set({ currentTask: task, isLoading: false });
      return task;
    } catch (err: any) {
      set({ error: err.message || 'Vazifa topilmadi', isLoading: false });
      return null;
    }
  },

  createTask: async (groupId, data) => {
    set({ isSaving: true, error: null });
    try {
      const newTask = await teacherApi.createTask(groupId, data);
      set((state) => ({
        tasks: [newTask, ...state.tasks],
        isSaving: false,
      }));
      return newTask;
    } catch (err: any) {
      set({ error: err.message || 'Vazifa yaratilmadi', isSaving: false });
      throw err;
    }
  },

  updateTask: async (groupId, taskId, data) => {
    set({ isSaving: true, error: null });
    try {
      const updated = await teacherApi.updateTask(groupId, taskId, data);
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
        currentTask: state.currentTask?.id === taskId ? updated : state.currentTask,
        isSaving: false,
      }));
      return updated;
    } catch (err: any) {
      set({ error: err.message || 'Vazifa yangilanmadi', isSaving: false });
      throw err;
    }
  },

  deleteTask: async (groupId, taskId) => {
    set({ isSaving: true, error: null });
    try {
      await teacherApi.deleteTask(groupId, taskId);
      set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== taskId),
        currentTask: state.currentTask?.id === taskId ? null : state.currentTask,
        isSaving: false,
      }));
    } catch (err: any) {
      set({ error: err.message || 'Vazifa o‘chirilmadi', isSaving: false });
      throw err;
    }
  },

  loadSubmissions: async (groupId, taskId) => {
    set({ isLoading: true, error: null });
    try {
      const submissions = await teacherApi.getSubmissions(groupId, taskId);
      set({ submissions, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Topshiriqlar yuklanmadi', isLoading: false });
    }
  },

  gradeSubmission: async (groupId, taskId, submissionId, data) => {
    set({ isSaving: true, error: null });
    try {
      const updated = await teacherApi.gradeSubmission(groupId, taskId, submissionId, data);
      set((state) => ({
        submissions: state.submissions.map((s) => (s.id === submissionId ? updated : s)),
        isSaving: false,
      }));
      return updated;
    } catch (err: any) {
      set({ error: err.message || 'Baholash saqlanmadi', isSaving: false });
      throw err;
    }
  },

  loadAnalytics: async (groupId) => {
    set({ isLoading: true, error: null });
    try {
      const analytics = await teacherApi.getGroupAnalytics(groupId);
      set({ analytics, isLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Tahlil ma’lumotlari yuklanmadi', isLoading: false });
    }
  },
}));
