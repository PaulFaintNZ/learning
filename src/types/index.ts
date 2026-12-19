import type { Database } from './database';

export * from './database';

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

export type AppRole = Database['public']['Enums']['app_role'];
export type ModuleStatus = Database['public']['Enums']['module_status'];
export type LessonKind = Database['public']['Enums']['lesson_kind'];
export type ChangeKind = Database['public']['Enums']['change_kind'];
export type Profile = Row<'profiles'>;
export type Branch = Row<'branches'>;
export type JobRole = Row<'job_roles'>;
export type Module = Row<'modules'>;
export type Lesson = Row<'lessons'>;
export type LessonPicture = Row<'lesson_pictures'>;
export type LessonProgress = Row<'lesson_progress'>;
export type Path = Row<'paths'>;
export type PathModule = Row<'path_modules'>;
export type Assignment = Row<'assignments'>;
export type Question = Row<'questions'>;
export type QuestionOption = Row<'question_options'>;
export type Competency = Row<'competencies'>;
export type CompetencyStatus = Database['public']['Enums']['competency_status'];
export type Signoff = Row<'signoffs'>;

/** A tab in a detail page's SideNav (same shape as VendPortal's MenuItem). */
export interface MenuItem {
    label: string;
    icon: string;
    hash: string;
    badge?: number | null;
    /** Bootstrap classes for the badge; defaults to the red alert style. */
    badgeClass?: string;
}

/** A page-level error (same shape as VendPortal's ErrorDetail). */
export interface ErrorDetail {
    title: string;
    detail: string;
    url?: string;
    transient?: boolean;
}
