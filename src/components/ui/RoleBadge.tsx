import { GraduationCap } from 'lucide-react';
import { t } from '@/i18n';

export default function RoleBadge({ role }: { role: 'TEACHER' | 'STUDENT' | null }) {
  if (!role) return null;
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium leading-4 ${role === 'TEACHER' ? 'bg-amber-300/[0.09] text-amber-200' : 'bg-white/[0.04] text-zinc-400'}`}>{role === 'TEACHER' && <GraduationCap size={12} aria-hidden="true" />}{t(role === 'TEACHER' ? 'Teacher' : 'Student')}</span>;
}
