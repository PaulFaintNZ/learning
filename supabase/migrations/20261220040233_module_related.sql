-- Modules an author points learners to after they finish one. A suggestion only:
-- nothing is assigned or locked. Learners see the ones that are published (the
-- modules policy already hides the rest from them).
create table public.module_related (
    module_id uuid not null references public.modules (id) on delete cascade,
    related_id uuid not null references public.modules (id) on delete cascade,
    position integer not null default 0,
    primary key (module_id, related_id),
    constraint module_related_not_self check (module_id <> related_id)
);
create index module_related_related_idx on public.module_related (related_id);

alter table public.module_related enable row level security;

create policy module_related_select on public.module_related for select to authenticated
    using (public.is_active_user());
create policy module_related_write_author on public.module_related for all to authenticated
    using (public.is_author()) with check (public.is_author());
