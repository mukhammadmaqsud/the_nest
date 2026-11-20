import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  BookOpen,
  Trophy,
  Plus,
  Copy,
  Check,
  Calendar,
  Clock,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  UserX,
} from 'lucide-react';
import { useTeacherStore } from '@/store/useTeacherStore';
import type { Assignment, GroupStudent } from '@/services/teacherApi';

type TabType = 'tasks' | 'students' | 'analytics';

export default function TeacherGroupDetail() {
  const { groupId: groupIdParam } = useParams<{ groupId: string }>();
  const groupId = parseInt(groupIdParam || '0', 10);

  const {
    currentGroup,
    tasks,
    students,
    analytics,
    isLoading,
    isSaving,
    error,
    loadGroup,
    loadTasks,
    loadStudents,
    loadAnalytics,
    createTask,
    deleteTask,
    removeStudent,
    clearError,
  } = useTeacherStore();

  const [activeTab, setActiveTab] = useState<TabType>('tasks');
  const [copiedCode, setCopiedCode] = useState(false);

  // Task creation modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskInstructions, setTaskInstructions] = useState('');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [taskMaxScore, setTaskMaxScore] = useState(100);
  const [taskFormError, setTaskFormError] = useState<string | null>(null);

  useEffect(() => {
    if (groupId) {
      void loadGroup(groupId);
      void loadTasks(groupId);
      void loadStudents(groupId);
      void loadAnalytics(groupId);
    }
  }, [groupId, loadGroup, loadTasks, loadStudents, loadAnalytics]);

  const handleCopyCode = async () => {
    if (currentGroup?.invite_code) {
      try {
        await navigator.clipboard.writeText(currentGroup.invite_code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } catch {
        setCopiedCode(false);
      }
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setTaskFormError('Vazifa sarlavhasini kiriting.');
      return;
    }
    setTaskFormError(null);
    try {
      await createTask(groupId, {
        title: taskTitle.trim(),
        instructions: taskInstructions.trim(),
        deadline: taskDeadline ? new Date(taskDeadline).toISOString() : null,
        max_score: taskMaxScore,
      });
      setTaskTitle('');
      setTaskInstructions('');
      setTaskDeadline('');
      setTaskMaxScore(100);
      setIsTaskModalOpen(false);
      void loadTasks(groupId);
    } catch (err: any) {
      setTaskFormError(err.message || 'Vazifa yaratishda xatolik yuz berdi.');
    }
  };

  const handleDeleteTask = async (task: Assignment) => {
    if (window.confirm(`"${task.title}" vazifasini arxivlamoqchimisiz?`)) {
      await deleteTask(groupId, task.id);
    }
  };

  const handleRemoveStudent = async (student: GroupStudent) => {
    if (
      window.confirm(
        `"${student.name}" o‘quvchisini guruhdan chiqarishni tasdiqlaysizmi?`
      )
    ) {
      await removeStudent(groupId, student.student_id);
      void loadAnalytics(groupId);
    }
  };

  if (!currentGroup && isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--theme-canvas)]">
        <div className="text-xs text-zinc-400">Guruh yuklanmoqda...</div>
      </div>
    );
  }

  if (!currentGroup) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[var(--theme-canvas)] p-6 text-center">
        <h2 className="text-base font-semibold text-zinc-200">Guruh topilmadi</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Ushbu guruh mavjud emas yoki sizda unga kirish huquqi yo‘q.
        </p>
        <Link
          to="/teacher/groups"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-white"
        >
          <ArrowLeft size={14} />
          Guruhlarga qaytish
        </Link>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Navigation & Header */}
        <div>
          <Link
            to="/teacher/groups"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            <ArrowLeft size={14} />
            Barcha guruhlarga qaytish
          </Link>

          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
                  {currentGroup.name}
                </h1>
                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-medium text-emerald-400">
                  Faol guruh
                </span>
              </div>
              {currentGroup.description && (
                <p className="mt-1.5 text-sm text-zinc-400">{currentGroup.description}</p>
              )}
            </div>

            {/* Invite Code Widget */}
            <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                  Taklif kodi
                </span>
                <span className="font-mono text-sm font-bold tracking-widest text-[var(--accent-text)]">
                  {currentGroup.invite_code}
                </span>
              </div>
              <button
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
              >
                {copiedCode ? (
                  <>
                    <Check size={13} className="text-emerald-400" />
                    <span className="text-emerald-400">Nusxalandi</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>Nusxalash</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Global Error Banner */}
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-400">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
            <button onClick={clearError} className="text-zinc-400 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1">
          <button
            onClick={() => setActiveTab('tasks')}
            className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
              activeTab === 'tasks'
                ? 'border-[var(--accent)] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BookOpen size={15} />
            Vazifalar ({tasks.length})
          </button>
          <button
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
              activeTab === 'students'
                ? 'border-[var(--accent)] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users size={15} />
            O‘quvchilar ({students.length})
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
              activeTab === 'analytics'
                ? 'border-[var(--accent)] text-zinc-100'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Trophy size={15} />
            Natijalar & Tahlil
          </button>
        </div>

        {/* TAB 1: TASKS */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">Guruh vazifalari</h2>
              <button
                onClick={() => {
                  setTaskFormError(null);
                  setIsTaskModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-md transition hover:opacity-90"
              >
                <Plus size={15} />
                Yangi vazifa qo‘shish
              </button>
            </div>

            {tasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
                <BookOpen size={24} className="mx-auto text-zinc-500" />
                <h3 className="mt-3 text-sm font-semibold text-zinc-300">
                  Hozircha vazifalar yo‘q
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Ushbu guruh o‘quvchilari uchun birinchi topshiriqni yarating.
                </p>
                <button
                  onClick={() => setIsTaskModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus size={14} />
                  Vazifa qo‘shish
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="text-base font-semibold text-zinc-100">{task.title}</h3>
                        <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                          Maks: {task.max_score} ball
                        </span>
                        {task.pending_submissions_count > 0 && (
                          <span className="rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                            {task.pending_submissions_count} ta yangi javob
                          </span>
                        )}
                      </div>

                      {task.instructions && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-zinc-400">
                          {task.instructions}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                        {task.deadline && (
                          <span className="flex items-center gap-1.5 text-amber-400/80">
                            <Clock size={13} />
                            Muddat:{' '}
                            {new Date(task.deadline).toLocaleDateString('uz-UZ', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 size={13} />
                          {task.submissions_count} ta topshirilgan
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Calendar size={13} />
                          Yaratilgan: {new Date(task.created_at).toLocaleDateString('uz-UZ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-white/[0.06] pt-3 sm:border-t-0 sm:pt-0">
                      <button
                        onClick={() => handleDeleteTask(task)}
                        title="Vazifani arxivlash"
                        className="rounded-xl p-2 text-zinc-500 transition hover:bg-white/5 hover:text-red-400"
                      >
                        <Trash2 size={16} />
                      </button>
                      <Link
                        to={`/teacher/groups/${groupId}/tasks/${task.id}/submissions`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white"
                      >
                        Javoblarni ko‘rish ({task.submissions_count})
                        <ExternalLink size={13} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: STUDENTS */}
        {activeTab === 'students' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-zinc-100">Guruh o‘quvchilari</h2>
              <span className="text-xs text-zinc-500">{students.length} nafar o‘quvchi</span>
            </div>

            {students.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
                <Users size={24} className="mx-auto text-zinc-500" />
                <h3 className="mt-3 text-sm font-semibold text-zinc-300">
                  Guruhda hali o‘quvchilar yo‘q
                </h3>
                <p className="mt-1 text-xs text-zinc-500">
                  O‘quvchilarga guruhning taklif kodini ulashing:
                </p>
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 font-mono text-sm font-bold text-[var(--accent-text)]">
                  {currentGroup.invite_code}
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] bg-white/[0.02] text-zinc-400">
                      <tr>
                        <th className="px-5 py-3.5 font-medium">O‘quvchi</th>
                        <th className="px-5 py-3.5 font-medium">Taxallus (Nickname)</th>
                        <th className="px-5 py-3.5 font-medium">Qo‘shilgan sana</th>
                        <th className="px-5 py-3.5 font-medium">Bajarilgan vazifalar</th>
                        <th className="px-5 py-3.5 font-medium">O‘rtacha ball</th>
                        <th className="px-5 py-3.5 text-right font-medium">Amallar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04] text-zinc-300">
                      {students.map((student) => (
                        <tr key={student.id} className="transition hover:bg-white/[0.02]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              {student.avatar ? (
                                <img
                                  src={student.avatar}
                                  alt={student.name}
                                  className="h-8 w-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-zinc-300">
                                  {student.name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-zinc-200">{student.name}</p>
                                <p className="text-[11px] text-zinc-500">{student.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-zinc-400">
                            @{student.nickname || 'anon'}
                          </td>
                          <td className="px-5 py-3.5 text-zinc-500">
                            {new Date(student.joined_at).toLocaleDateString('uz-UZ')}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-semibold text-zinc-200">
                              {student.completed_tasks} ta
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-semibold text-emerald-400">
                              {student.average_score ? student.average_score.toFixed(1) : '—'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              onClick={() => handleRemoveStudent(student)}
                              title="Guruhdan chiqarish"
                              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-red-400"
                            >
                              <UserX size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ANALYTICS / LEADERBOARD */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
                <span className="text-xs text-zinc-400">Guruh o‘quvchilari</span>
                <p className="mt-2 text-2xl font-bold text-zinc-100">
                  {analytics?.total_students ?? students.length} nafar
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
                <span className="text-xs text-zinc-400">Jami e’lon qilingan vazifalar</span>
                <p className="mt-2 text-2xl font-bold text-zinc-100">
                  {analytics?.total_tasks ?? tasks.length} ta
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
                <span className="text-xs text-zinc-400">Maksimal to‘plash mumkin bo‘lgan ball</span>
                <p className="mt-2 text-2xl font-bold text-[var(--accent-text)]">
                  {analytics?.max_possible_score ?? 0} ball
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5">
              <h3 className="text-sm font-semibold text-zinc-200">
                O‘zlashtirish reytingi (Leaderboard)
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                O‘quvchilarning umumiy to‘plagan ballari va vazifalarni bajarish foizi.
              </p>

              {!analytics?.leaderboard || analytics.leaderboard.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  Hozircha reyting ma’lumotlari shakllanmagan.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {analytics.leaderboard.map((item, idx) => (
                    <div
                      key={item.student_id}
                      className="flex flex-col gap-3 rounded-xl border border-white/[0.04] bg-white/[0.015] p-4 transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                            idx === 0
                              ? 'bg-amber-500/20 text-amber-300'
                              : idx === 1
                              ? 'bg-zinc-300/20 text-zinc-200'
                              : idx === 2
                              ? 'bg-amber-700/20 text-amber-500'
                              : 'bg-white/5 text-zinc-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-zinc-200">{item.name}</p>
                          <p className="text-[11px] text-zinc-500">
                            {item.tasks_completed} / {item.total_tasks} ta vazifa bajarildi
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        {/* Progress Bar */}
                        <div className="hidden w-32 sm:block">
                          <div className="flex justify-between text-[10px] text-zinc-500">
                            <span>O‘zlashtirish</span>
                            <span>{item.completion_percentage}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full rounded-full bg-white/10">
                            <div
                              className="h-1.5 rounded-full bg-[var(--accent)]"
                              style={{ width: `${Math.min(item.completion_percentage, 100)}%` }}
                            />
                          </div>
                        </div>

                        {/* Total Score */}
                        <div className="text-right">
                          <span className="text-sm font-bold text-zinc-100">
                            {item.total_score}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {' '}
                            / {item.max_possible_score} ball
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Create Task Modal */}
        {isTaskModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#121214] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-100">Yangi vazifa qo‘shish</h3>
                <button
                  onClick={() => setIsTaskModalOpen(false)}
                  className="rounded-lg p-1 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={18} />
                </button>
              </div>

              {taskFormError && (
                <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {taskFormError}
                </div>
              )}

              <form onSubmit={handleCreateTask} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Vazifa sarlavhasi <span className="text-[var(--accent)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Masalan: 3-dars: REST API yaratish"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    Topshiriq ko‘rsatmalari (Markdown qo‘llab-quvvatlaydi)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Vazifa talablari, havola yoki fayllar bo‘yicha ko‘rsatma..."
                    value={taskInstructions}
                    onChange={(e) => setTaskInstructions(e.target.value)}
                    className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Maksimal ball
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={taskMaxScore}
                      onChange={(e) => setTaskMaxScore(parseInt(e.target.value, 10) || 100)}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300">
                      Topshirish muddati (Deadline)
                    </label>
                    <input
                      type="datetime-local"
                      value={taskDeadline}
                      onChange={(e) => setTaskDeadline(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsTaskModalOpen(false)}
                    className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
                  >
                    Bekor qilish
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
                  >
                    {isSaving ? 'Saqlanmoqda...' : 'Vazifani e’lon qilish'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
