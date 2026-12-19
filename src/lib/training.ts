import { supabase } from '@/lib/supabase';

/** Where one person stands on one assigned module; worked out by the assignment_status view. */
export type TrainingState = 'competent' | 'awaiting_signoff' | 'expired' | 'overdue' | 'in_progress' | 'not_started';

export const STATE_INFO: Record<TrainingState, { label: string; badge: string; icon: string }> = {
    competent: { label: 'Competent', badge: 'bg-success-subtle', icon: 'bi-patch-check-fill text-success' },
    awaiting_signoff: { label: 'Awaiting sign-off', badge: 'bg-warning-subtle', icon: 'bi-hourglass-split text-primary' },
    expired: { label: 'Refresher due', badge: 'bg-danger-subtle', icon: 'bi-arrow-repeat text-danger' },
    overdue: { label: 'Overdue', badge: 'bg-danger-subtle', icon: 'bi-exclamation-circle-fill text-danger' },
    in_progress: { label: 'In progress', badge: 'bg-warning-subtle', icon: 'bi-circle-half text-warning' },
    not_started: { label: 'Not started', badge: 'bg-secondary-subtle', icon: 'bi-circle text-secondary' },
};

export interface StatusRow {
    id: string;
    profile_id: string;
    module_id: string;
    module_title: string;
    due_date: string | null;
    lessons_total: number;
    lessons_done: number;
    required: boolean;
    state: TrainingState;
    achieved_at: string | null;
    expires_at: string | null;
}

export interface PersonRow {
    id: string;
    name: string;
    email: string;
    branch: string;
    manager: string;
    jobRoles: string;
    assigned: number;
    competent: number;
    awaiting: number;
    expired: number;
    overdue: number;
    inProgress: number;
    notStarted: number;
    /** true when every required module is signed off, false when one is not, null when none are required of them */
    cleared: boolean | null;
}

export interface TeamData {
    people: PersonRow[];
    rows: StatusRow[];
    modules: { id: string; title: string }[];
}

const PAGE = 1000;

/** Reads every row of a query, a page at a time: the API returns at most 1000 rows per request. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
    const all: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await page(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        all.push(...(data ?? []));
        if ((data ?? []).length < PAGE) return all;
    }
}

/** The people the caller may see and where each stands. What is visible is decided by the database, not here. */
export async function loadTeam(): Promise<TeamData> {
    const [profiles, branches, jobRoles, personRoles, status] = await Promise.all([
        fetchAll((from, to) => supabase.from('profiles').select('id, full_name, email, branch_id, manager_id, active').order('id').range(from, to)),
        fetchAll((from, to) => supabase.from('branches').select('id, name').order('id').range(from, to)),
        fetchAll((from, to) => supabase.from('job_roles').select('id, name').order('id').range(from, to)),
        fetchAll((from, to) => supabase.from('profile_job_roles').select('profile_id, job_role_id').order('profile_id').range(from, to)),
        fetchAll((from, to) => supabase.from('assignment_status').select('*').order('id').range(from, to)),
    ]);

    const rows: StatusRow[] = status.map((s) => ({
        id: s.id ?? '',
        profile_id: s.profile_id ?? '',
        module_id: s.module_id ?? '',
        module_title: s.module_title ?? '',
        due_date: s.due_date,
        lessons_total: Number(s.lessons_total ?? 0),
        lessons_done: Number(s.lessons_done ?? 0),
        required: !!s.required_before_unsupervised,
        state: (s.state ?? 'not_started') as TrainingState,
        achieved_at: s.achieved_at,
        expires_at: s.expires_at,
    }));

    const branchName = new Map(branches.map((b) => [b.id, b.name]));
    const roleName = new Map(jobRoles.map((r) => [r.id, r.name]));
    const personName = new Map(profiles.map((p) => [p.id, p.full_name || p.email]));

    const people: PersonRow[] = profiles
        .filter((p) => p.active)
        .map((p) => {
            const mine = rows.filter((r) => r.profile_id === p.id);
            const count = (state: TrainingState) => mine.filter((r) => r.state === state).length;
            const required = mine.filter((r) => r.required);
            return {
                id: p.id,
                name: p.full_name || p.email,
                email: p.email,
                branch: (p.branch_id && branchName.get(p.branch_id)) || '',
                manager: (p.manager_id && personName.get(p.manager_id)) || '',
                jobRoles: personRoles
                    .filter((r) => r.profile_id === p.id)
                    .map((r) => roleName.get(r.job_role_id) ?? '')
                    .filter(Boolean)
                    .join(', '),
                assigned: mine.length,
                competent: count('competent'),
                awaiting: count('awaiting_signoff'),
                expired: count('expired'),
                overdue: count('overdue'),
                inProgress: count('in_progress'),
                notStarted: count('not_started'),
                cleared: required.length ? required.every((r) => r.state === 'competent') : null,
            };
        });

    const modules = [...new Map(rows.map((r) => [r.module_id, r.module_title])).entries()]
        .map(([id, title]) => ({ id, title }))
        .sort((a, b) => a.title.localeCompare(b.title));

    return { people, rows, modules };
}
