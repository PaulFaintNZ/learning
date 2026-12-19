import type { AppRole, LessonKind, ModuleStatus } from '@/types';

/** The extra things a person can do. Everyone is a learner; these are on top. */
export const ROLE_OPTIONS: { value: AppRole; label: string; hint: string }[] = [
    { value: 'trainer', label: 'Trainer', hint: 'Signs off people in their branch' },
    { value: 'manager', label: 'Manager', hint: 'Sees and assigns training for their team' },
    { value: 'author', label: 'Content author', hint: 'Writes modules, SOPs and quizzes' },
    { value: 'executive', label: 'Executive', hint: 'Sees the whole business, read-only' },
    { value: 'admin', label: 'Administrator', hint: 'Invites staff and controls settings' },
];

export const roleLabel = (role: AppRole): string => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;

export const LESSON_KINDS: { value: LessonKind; label: string; icon: string }[] = [
    { value: 'video', label: 'Video', icon: 'bi-play-btn' },
    { value: 'pictures', label: 'Step-by-step pictures', icon: 'bi-images' },
    { value: 'sop', label: 'SOP', icon: 'bi-file-earmark-text' },
];

export const lessonKind = (kind: LessonKind) => LESSON_KINDS.find((k) => k.value === kind)!;

export const STATUS_BADGE: Record<ModuleStatus, string> = {
    draft: 'bg-warning-subtle',
    published: 'bg-success-subtle',
    retired: 'bg-danger-subtle',
};
