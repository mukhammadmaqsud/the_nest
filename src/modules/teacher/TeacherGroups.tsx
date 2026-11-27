import React, { useEffect, useState } from 'react';
import { formatDate, t } from '@/i18n';
import { Link } from 'react-router-dom';
import {
  Users,
  Plus,
  Copy,
  Check,
  Archive,
  ArrowRight,
  Search,
  BookOpen,
  Calendar,
  X,
  AlertCircle,
} from 'lucide-react';
import { useTeacherStore } from '@/store/useTeacherStore';
import type { StudyGroup } from '@/services/teacherApi';

export default function TeacherGroups() {
  const { groups, isLoading, isSaving, error, loadGroups, createGroup, deleteGroup, clearError } =
    useTeacherStore();

  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      // Fallback
      setCopiedCode(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError(t('teacher.groupNameRequired'));
      return;
    }
    setFormError(null);
    try {
      await createGroup({ name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || t('teacher.groupCreateError'));
    }
  };

  const handleDeleteGroup = async (group: StudyGroup) => {
    if (
      window.confirm(t('teacher.archiveGroupConfirm', { name: group.name }))
    ) {
      await deleteGroup(group.id);
    }
  };

  const filteredGroups = groups.filter(
    (g) =>
      g.name.toLowerCase().includes(search.toLowerCase()) ||
      g.invite_code.toLowerCase().includes(search.toLowerCase()) ||
      g.description?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="h-full overflow-y-auto bg-[var(--theme-canvas)] px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
              {t('teacher.groupsTitle')}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {t('teacher.groupsSubtitle')}
            </p>
          </div>
          <button
            onClick={() => {
              clearError();
              setFormError(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[var(--accent-glow)] transition hover:opacity-90"
          >
            <Plus size={16} />
            {t('teacher.openNewGroup')}
          </button>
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

        {/* Search filter */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              placeholder={t('teacher.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-2.5 pl-10 pr-4 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none transition focus:border-[var(--accent-border)]"
            />
          </div>
          <span className="text-xs text-zinc-500">
            {t('teacher.totalGroups', { count: filteredGroups.length })}
          </span>
        </div>

        {/* Group Cards */}
        {isLoading && groups.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]"
              />
            ))}
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-zinc-400">
              <Users size={22} />
            </div>
            <h3 className="mt-4 text-base font-semibold text-zinc-200">{t('teacher.groupNotFound')}</h3>
            <p className="mt-1 text-xs text-zinc-500">
              {search
                ? t('teacher.searchEmpty')
                : t('teacher.groupsEmpty')}
            </p>
            {!search && (
              <button
                onClick={() => setIsModalOpen(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus size={15} />
                {t('teacher.openGroup')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGroups.map((group) => (
              <div
                key={group.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 transition hover:border-white/15"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-zinc-100">{group.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        group.status === 'ACTIVE'
                          ? 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                          : 'border border-zinc-700 bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {group.status === 'ACTIVE' ? t('teacher.statusActive') : t('teacher.statusArchived')}
                    </span>
                  </div>

                  {group.description && (
                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-400">
                      {group.description}
                    </p>
                  )}

                  {/* Invite code pill */}
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                        {t('teacher.inviteCode')}
                      </span>
                      <span className="font-mono text-sm font-semibold tracking-wider text-[var(--accent-text)]">
                        {group.invite_code}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopyCode(group.invite_code)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/10"
                    >
                      {copiedCode === group.invite_code ? (
                        <>
                          <Check size={12} className="text-emerald-400" />
                          <span className="text-emerald-400">{t('teacher.copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>{t('teacher.copy')}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Metrics */}
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-zinc-400">
                    <div className="flex items-center gap-1.5">
                      <Users size={14} className="text-zinc-500" />
                      <span>{t('teacher.studentCount', { count: group.students_count })}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BookOpen size={14} className="text-zinc-500" />
                      <span>{t('teacher.taskCount', { count: group.tasks_count })}</span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="mt-6 flex items-center justify-between border-t border-white/[0.06] pt-3">
                  <span className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Calendar size={12} />
                    {formatDate(group.created_at)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleDeleteGroup(group)}
                      title={t('teacher.archiveGroupTitle')}
                      className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-red-400"
                    >
                      <Archive size={15} />
                    </button>
                    <Link
                      to={`/teacher/groups/${group.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white"
                    >
                      {t('teacher.manage')}
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Group Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121214] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-100">{t('teacher.openNewGroup')}</h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg p-1 text-zinc-500 hover:text-zinc-300"
                >
                  <X size={18} />
                </button>
              </div>

              {formError && (
                <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-400">
                  {formError}
                </div>
              )}

              <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-300">
                    {t('teacher.groupName')} <span className="text-[var(--accent)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('teacher.groupNamePlaceholder')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300">{t('teacher.descriptionOptional')}</label>
                  <textarea
                    rows={3}
                    placeholder={t('teacher.descriptionPlaceholder')}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition focus:border-[var(--accent-border)]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/10"
                  >
                    {t('teacher.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
                  >
                    {isSaving ? t('teacher.creating') : t('teacher.createGroupButton')}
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
