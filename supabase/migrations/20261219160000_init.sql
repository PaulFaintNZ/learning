-- Vending Direct Learning: initial schema.
--
-- Six groups of tables: people, content, quizzes, paths, progress, and
-- compliance/admin. One business (Vending Direct), so there is no tenant column.
-- RLS is on for every table from this first migration; there is no open stage.
--
-- Who can see whom is decided in one place, can_see_person(): yourself, your
-- reports (all the way down), your branch if you are a trainer, and everyone if
-- you are an executive or admin. Rows that prove competency (quiz attempts,
-- competencies) have no write policy: only server functions write them.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
-- Every active user is a learner. These are the extra things a person can do;
-- one person can hold several.
create type public.app_role as enum ('admin', 'executive', 'manager', 'trainer', 'author');
create type public.module_status as enum ('draft', 'published', 'retired');
create type public.lesson_kind as enum ('video', 'pictures', 'sop');
create type public.change_kind as enum ('minor', 'major');
create type public.competency_status as enum ('in_progress', 'quiz_passed', 'competent', 'expired');

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.branches (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

-- A job someone is employed to do (packer, driver, technician). Each has a path.
create table public.job_roles (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    description text not null default '',
    active boolean not null default true,
    created_at timestamptz not null default now()
);

-- One row per auth user.
create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    email text not null,
    full_name text not null default '',
    roles public.app_role[] not null default '{}',
    active boolean not null default true,
    branch_id uuid references public.branches (id) on delete set null,
    manager_id uuid references public.profiles (id) on delete set null,
    start_date date,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint profiles_not_own_manager check (manager_id is null or manager_id <> id)
);
create index profiles_manager_idx on public.profiles (manager_id);
create index profiles_branch_idx on public.profiles (branch_id);
create trigger profiles_updated before update on public.profiles
    for each row execute function public.set_updated_at();

create table public.profile_job_roles (
    profile_id uuid not null references public.profiles (id) on delete cascade,
    job_role_id uuid not null references public.job_roles (id) on delete cascade,
    primary key (profile_id, job_role_id)
);

-- Every new auth user gets a profile. The very first user becomes the admin,
-- so a fresh project can be bootstrapped without touching SQL; everyone after
-- that starts as a learner and is given roles by an admin.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, email, full_name, roles)
    values (
        new.id,
        lower(new.email),
        coalesce(new.raw_user_meta_data ->> 'full_name', ''),
        case when exists (select 1 from public.profiles) then '{}'::public.app_role[]
             else '{admin}'::public.app_role[] end
    );
    return new;
end;
$$;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- The caller's roles, or null when signed out or deactivated ('{}' for a plain
-- learner). Security definer so policies on profiles can call it without
-- recursing into themselves.
create function public.current_roles()
returns public.app_role[]
language sql
stable
security definer
set search_path = ''
as $$
    select roles from public.profiles where id = (select auth.uid()) and active;
$$;

create function public.is_active_user()
returns boolean
language sql
stable
set search_path = ''
as $$
    select public.current_roles() is not null;
$$;

create function public.has_role(wanted public.app_role)
returns boolean
language sql
stable
set search_path = ''
as $$
    select coalesce(wanted = any (public.current_roles()), false);
$$;

create function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
    select public.has_role('admin');
$$;

-- Authors and admins write training content.
create function public.is_author()
returns boolean
language sql
stable
set search_path = ''
as $$
    select public.has_role('author') or public.has_role('admin');
$$;

-- True when the caller is above this person in the manager chain. The depth
-- limit stops a loop in the data from running away.
create function public.manages(person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    with recursive chain as (
        select p.manager_id, 1 as depth from public.profiles p where p.id = person
        union all
        select p.manager_id, c.depth + 1
        from chain c join public.profiles p on p.id = c.manager_id
        where c.manager_id is not null and c.depth < 10
    )
    select exists (select 1 from chain where manager_id = (select auth.uid()));
$$;

-- Whose details and training record the caller may read.
create function public.can_see_person(person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.is_active_user() and (
        person = (select auth.uid())
        or public.has_role('admin')
        or public.has_role('executive')
        or public.manages(person)
        or (
            public.has_role('trainer')
            and exists (
                select 1
                from public.profiles them
                join public.profiles me on me.id = (select auth.uid())
                where them.id = person and them.branch_id is not null and them.branch_id = me.branch_id
            )
        )
    );
$$;

-- Who may assign training to this person and record their licences.
create function public.can_manage_person(person uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
    select public.has_role('admin') or public.manages(person);
$$;

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------
-- A module is one job skill: its lessons, a quiz, and whether it needs an
-- observed sign-off. `version` is the published version; it goes up when a
-- change is published.
create table public.modules (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    summary text not null default '',
    status public.module_status not null default 'draft',
    version integer not null default 0,
    owner_id uuid references public.profiles (id) on delete set null,
    requires_signoff boolean not null default false,
    required_before_unsupervised boolean not null default false,
    refresh_months integer,
    pass_mark integer not null default 80,
    quiz_question_count integer,
    review_date date,
    published_at timestamptz,
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint modules_pass_mark_range check (pass_mark between 0 and 100),
    constraint modules_refresh_positive check (refresh_months is null or refresh_months > 0)
);
create trigger modules_updated before update on public.modules
    for each row execute function public.set_updated_at();

-- What was published and when. A major change asks staff to re-acknowledge.
create table public.module_versions (
    id uuid primary key default gen_random_uuid(),
    module_id uuid not null references public.modules (id) on delete cascade,
    version integer not null,
    change_kind public.change_kind not null default 'minor',
    notes text not null default '',
    published_by uuid references public.profiles (id) on delete set null,
    published_at timestamptz not null default now(),
    unique (module_id, version)
);

-- One piece of content in a module. A video is either hosted by Mux (uploaded
-- here) or a link to a video hosted elsewhere, such as an unlisted YouTube video.
create table public.lessons (
    id uuid primary key default gen_random_uuid(),
    module_id uuid not null references public.modules (id) on delete cascade,
    position integer not null default 0,
    kind public.lesson_kind not null,
    title text not null,
    body_html text not null default '',
    video_source text,
    video_url text,
    video_status text,
    mux_upload_id text,
    mux_asset_id text,
    mux_playback_id text,
    duration_seconds integer,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint lessons_video_source check (video_source is null or video_source in ('mux', 'link'))
);
create index lessons_module_idx on public.lessons (module_id, position);
create trigger lessons_updated before update on public.lessons
    for each row execute function public.set_updated_at();

-- The photos of a step-by-step picture lesson, in order. Files are in the
-- `content` storage bucket.
create table public.lesson_pictures (
    id uuid primary key default gen_random_uuid(),
    lesson_id uuid not null references public.lessons (id) on delete cascade,
    position integer not null default 0,
    storage_path text not null,
    caption text not null default '',
    created_at timestamptz not null default now()
);
create index lesson_pictures_lesson_idx on public.lesson_pictures (lesson_id, position);

-- ---------------------------------------------------------------------------
-- Quizzes
-- ---------------------------------------------------------------------------
-- A module's question bank. Learners never read these tables: a server
-- function hands out the questions without the answers and marks the attempt.
create table public.questions (
    id uuid primary key default gen_random_uuid(),
    module_id uuid not null references public.modules (id) on delete cascade,
    prompt text not null,
    explanation text not null default '',
    position integer not null default 0,
    active boolean not null default true,
    created_at timestamptz not null default now()
);
create index questions_module_idx on public.questions (module_id);

create table public.question_options (
    id uuid primary key default gen_random_uuid(),
    question_id uuid not null references public.questions (id) on delete cascade,
    label text not null,
    is_correct boolean not null default false,
    position integer not null default 0
);
create index question_options_question_idx on public.question_options (question_id);

-- ---------------------------------------------------------------------------
-- Paths
-- ---------------------------------------------------------------------------
-- The ordered modules for a job role. A later module is locked until the ones
-- before it are passed.
create table public.paths (
    id uuid primary key default gen_random_uuid(),
    job_role_id uuid not null unique references public.job_roles (id) on delete cascade,
    name text not null,
    active boolean not null default true,
    created_at timestamptz not null default now()
);

create table public.path_modules (
    path_id uuid not null references public.paths (id) on delete cascade,
    module_id uuid not null references public.modules (id) on delete cascade,
    position integer not null default 0,
    due_days integer,
    primary key (path_id, module_id)
);

-- A module given to a person, by their path or by a manager.
create table public.assignments (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles (id) on delete cascade,
    module_id uuid not null references public.modules (id) on delete cascade,
    path_id uuid references public.paths (id) on delete set null,
    assigned_by uuid references public.profiles (id) on delete set null,
    assigned_at timestamptz not null default now(),
    due_date date,
    unique (profile_id, module_id)
);
create index assignments_module_idx on public.assignments (module_id);

-- ---------------------------------------------------------------------------
-- Progress
-- ---------------------------------------------------------------------------
create table public.lesson_progress (
    profile_id uuid not null references public.profiles (id) on delete cascade,
    lesson_id uuid not null references public.lessons (id) on delete cascade,
    started_at timestamptz not null default now(),
    completed_at timestamptz,
    position_seconds integer not null default 0,
    module_version integer,
    primary key (profile_id, lesson_id)
);

create table public.quiz_attempts (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles (id) on delete cascade,
    module_id uuid not null references public.modules (id) on delete cascade,
    module_version integer not null,
    score integer not null,
    passed boolean not null,
    answers jsonb not null default '[]',
    created_at timestamptz not null default now()
);
create index quiz_attempts_person_idx on public.quiz_attempts (profile_id, module_id);

-- A trainer or manager watched the person do the job.
create table public.signoffs (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles (id) on delete cascade,
    module_id uuid not null references public.modules (id) on delete cascade,
    module_version integer not null,
    signed_by uuid references public.profiles (id) on delete set null,
    signed_at timestamptz not null default now(),
    notes text not null default '',
    evidence_paths text[] not null default '{}'
);
create index signoffs_person_idx on public.signoffs (profile_id, module_id);

-- Where each person stands on each module. This is what the manager and CEO
-- views read, and what "cleared to work unsupervised" is worked out from.
create table public.competencies (
    profile_id uuid not null references public.profiles (id) on delete cascade,
    module_id uuid not null references public.modules (id) on delete cascade,
    status public.competency_status not null default 'in_progress',
    module_version integer,
    achieved_at timestamptz,
    expires_at date,
    updated_at timestamptz not null default now(),
    primary key (profile_id, module_id)
);
create trigger competencies_updated before update on public.competencies
    for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Compliance and admin
-- ---------------------------------------------------------------------------
-- Licences and outside certificates: driver licence class, forklift, first aid.
create table public.licences (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid not null references public.profiles (id) on delete cascade,
    kind text not null,
    reference text not null default '',
    issued_on date,
    expires_on date,
    file_path text,
    notes text not null default '',
    created_at timestamptz not null default now()
);
create index licences_person_idx on public.licences (profile_id);

create table public.reminder_log (
    id uuid primary key default gen_random_uuid(),
    profile_id uuid references public.profiles (id) on delete cascade,
    kind text not null,
    subject text not null default '',
    sent_at timestamptz not null default now()
);

create table public.audit_log (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid references public.profiles (id) on delete set null,
    action text not null,
    entity text not null,
    entity_id text,
    detail jsonb not null default '{}',
    at timestamptz not null default now()
);

create table public.app_settings (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now()
);
create trigger app_settings_updated before update on public.app_settings
    for each row execute function public.set_updated_at();

insert into public.app_settings (key, value) values
    ('idle_sign_out_minutes', '10'),
    ('default_pass_mark', '80'),
    ('fails_before_manager_told', '2');

-- The job roles Vending Direct starts with. Admins add, rename and retire them.
insert into public.job_roles (name) values
    ('Packer'), ('Warehouse storeperson'), ('Technician'), ('Driver'),
    ('Accounts'), ('Route planner'), ('Inventory controller');

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.job_roles enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_job_roles enable row level security;
alter table public.modules enable row level security;
alter table public.module_versions enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_pictures enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.paths enable row level security;
alter table public.path_modules enable row level security;
alter table public.assignments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.signoffs enable row level security;
alter table public.competencies enable row level security;
alter table public.licences enable row level security;
alter table public.reminder_log enable row level security;
alter table public.audit_log enable row level security;
alter table public.app_settings enable row level security;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- People ---------------------------------------------------------------------
create policy branches_select on public.branches for select to authenticated
    using (public.is_active_user());
create policy branches_write_admin on public.branches for all to authenticated
    using (public.is_admin()) with check (public.is_admin());

create policy job_roles_select on public.job_roles for select to authenticated
    using (public.is_active_user());
create policy job_roles_write_admin on public.job_roles for all to authenticated
    using (public.is_admin()) with check (public.is_admin());

-- A profile is created by the trigger and changed only by an admin, so nobody
-- can give themselves a role.
create policy profiles_select on public.profiles for select to authenticated
    using (public.can_see_person(id));
create policy profiles_update_admin on public.profiles for update to authenticated
    using (public.is_admin()) with check (public.is_admin());

create policy profile_job_roles_select on public.profile_job_roles for select to authenticated
    using (public.can_see_person(profile_id));
create policy profile_job_roles_write_admin on public.profile_job_roles for all to authenticated
    using (public.is_admin()) with check (public.is_admin());

-- Content --------------------------------------------------------------------
-- Everyone reads published modules; authors and admins also see drafts and
-- retired ones.
create policy modules_select on public.modules for select to authenticated
    using (public.is_active_user() and (status = 'published' or public.is_author()));
create policy modules_write_author on public.modules for all to authenticated
    using (public.is_author()) with check (public.is_author());

create policy module_versions_select on public.module_versions for select to authenticated
    using (public.is_active_user());
create policy module_versions_write_author on public.module_versions for all to authenticated
    using (public.is_author()) with check (public.is_author());

create policy lessons_select on public.lessons for select to authenticated
    using (exists (select 1 from public.modules m where m.id = module_id));
create policy lessons_write_author on public.lessons for all to authenticated
    using (public.is_author()) with check (public.is_author());

create policy lesson_pictures_select on public.lesson_pictures for select to authenticated
    using (exists (select 1 from public.lessons l where l.id = lesson_id));
create policy lesson_pictures_write_author on public.lesson_pictures for all to authenticated
    using (public.is_author()) with check (public.is_author());

-- Quizzes: the answers are in these tables, so only authors read them.
create policy questions_author on public.questions for all to authenticated
    using (public.is_author()) with check (public.is_author());
create policy question_options_author on public.question_options for all to authenticated
    using (public.is_author()) with check (public.is_author());

-- Paths ----------------------------------------------------------------------
create policy paths_select on public.paths for select to authenticated
    using (public.is_active_user());
create policy paths_write_author on public.paths for all to authenticated
    using (public.is_author()) with check (public.is_author());

create policy path_modules_select on public.path_modules for select to authenticated
    using (public.is_active_user());
create policy path_modules_write_author on public.path_modules for all to authenticated
    using (public.is_author()) with check (public.is_author());

create policy assignments_select on public.assignments for select to authenticated
    using (public.can_see_person(profile_id));
create policy assignments_write_manager on public.assignments for all to authenticated
    using (public.can_manage_person(profile_id)) with check (public.can_manage_person(profile_id));

-- Progress -------------------------------------------------------------------
-- A learner records their own way through the lessons. Passing a quiz and
-- becoming competent are written by server functions only.
create policy lesson_progress_select on public.lesson_progress for select to authenticated
    using (public.can_see_person(profile_id));
create policy lesson_progress_insert_own on public.lesson_progress for insert to authenticated
    with check (public.is_active_user() and profile_id = (select auth.uid()));
create policy lesson_progress_update_own on public.lesson_progress for update to authenticated
    using (profile_id = (select auth.uid())) with check (public.is_active_user() and profile_id = (select auth.uid()));

create policy quiz_attempts_select on public.quiz_attempts for select to authenticated
    using (public.can_see_person(profile_id));

create policy signoffs_select on public.signoffs for select to authenticated
    using (public.can_see_person(profile_id));

create policy competencies_select on public.competencies for select to authenticated
    using (public.can_see_person(profile_id));

-- Compliance and admin -------------------------------------------------------
create policy licences_select on public.licences for select to authenticated
    using (public.can_see_person(profile_id));
create policy licences_write_manager on public.licences for all to authenticated
    using (public.can_manage_person(profile_id)) with check (public.can_manage_person(profile_id));

create policy reminder_log_select_admin on public.reminder_log for select to authenticated
    using (public.is_admin());

create policy audit_log_select on public.audit_log for select to authenticated
    using (public.has_role('admin') or public.has_role('executive'));

create policy app_settings_select on public.app_settings for select to authenticated
    using (public.is_active_user());
create policy app_settings_write_admin on public.app_settings for all to authenticated
    using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
-- content: lesson pictures and SOP images. Any signed-in member of staff reads
-- them (through signed links); authors write them.
-- evidence: sign-off photos and licence copies. No policies, so only the
-- service key reads or writes; people see them through signed links from a
-- server function that has checked who is asking.
insert into storage.buckets (id, name, public)
values ('content', 'content', false), ('evidence', 'evidence', false)
on conflict (id) do nothing;

create policy content_read on storage.objects for select to authenticated
    using (bucket_id = 'content' and public.is_active_user());
create policy content_insert_author on storage.objects for insert to authenticated
    with check (bucket_id = 'content' and public.is_author());
create policy content_update_author on storage.objects for update to authenticated
    using (bucket_id = 'content' and public.is_author()) with check (bucket_id = 'content' and public.is_author());
create policy content_delete_author on storage.objects for delete to authenticated
    using (bucket_id = 'content' and public.is_author());
