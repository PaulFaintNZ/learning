-- Who may sign off a module. Each module says whether its sign-off is done by a
-- manager, a trainer, or either. Administrators can always sign off. A manager
-- signs off the people they manage. A trainer signs off anyone, in any branch
-- (the training is often done over Teams), except other trainers. Nobody signs
-- themselves off.
alter table public.modules
    add column signoff_by text not null default 'manager'
    constraint modules_signoff_by check (signoff_by in ('manager', 'trainer', 'either'));

-- The one place this rule lives. The signoff function asks it as the caller.
create function public.can_sign_off(person uuid, module uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select public.is_active_user()
        and person is distinct from (select auth.uid())
        and exists (
            select 1
            from public.modules m
            where m.id = module
              and m.requires_signoff
              and (
                  public.has_role('admin')
                  or (m.signoff_by in ('manager', 'either') and public.manages(person))
                  or (
                      m.signoff_by in ('trainer', 'either')
                      and public.has_role('trainer')
                      and not exists (select 1 from public.profiles p where p.id = person and 'trainer' = any (p.roles))
                  )
              )
        );
$$;

revoke execute on function public.can_sign_off(uuid, uuid) from public, anon;
grant execute on function public.can_sign_off(uuid, uuid) to authenticated;

-- Who is waiting for the caller to sign them off. A trainer is not limited to their
-- own branch, so this cannot be a plain query under can_see_person; it returns only
-- people the caller may sign off.
create function public.signoffs_waiting()
returns table (profile_id uuid, person_name text, module_id uuid, module_title text, passed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select c.profile_id, coalesce(nullif(p.full_name, ''), p.email), c.module_id, m.title, c.updated_at
    from public.competencies c
    join public.profiles p on p.id = c.profile_id
    join public.modules m on m.id = c.module_id
    where c.status = 'quiz_passed'
      and p.active
      and public.can_sign_off(c.profile_id, c.module_id);
$$;

revoke execute on function public.signoffs_waiting() from public, anon;
grant execute on function public.signoffs_waiting() to authenticated;

-- Recent sign-offs the caller made, or can see under can_see_person.
create function public.signoffs_recent(max_rows integer default 200)
returns table (id uuid, signed_at timestamptz, person_name text, module_title text, signed_by_name text, notes text)
language sql
stable
security definer
set search_path = ''
as $$
    select s.id, s.signed_at, coalesce(nullif(p.full_name, ''), p.email), m.title, coalesce(nullif(b.full_name, ''), b.email), s.notes
    from public.signoffs s
    join public.profiles p on p.id = s.profile_id
    join public.modules m on m.id = s.module_id
    left join public.profiles b on b.id = s.signed_by
    where public.is_active_user()
      and (s.signed_by = (select auth.uid()) or public.can_see_person(s.profile_id))
    order by s.signed_at desc
    limit least(coalesce(max_rows, 200), 500);
$$;

revoke execute on function public.signoffs_recent(integer) from public, anon;
grant execute on function public.signoffs_recent(integer) to authenticated;
