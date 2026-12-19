-- Automatic assignment: a person is given the modules on the path of each of
-- their job roles. Nothing here creates a table, so no new row-level security;
-- the functions are security definer because the people who cause an
-- assignment (an author adding a module to a path, an admin giving someone a
-- job role) are not the people allowed to write assignments.

-- Gives people the published modules on the active paths of their job roles.
-- Narrow it with a person, a path or a module, or leave all three null for
-- everyone. Existing assignments are never changed, and nothing is removed:
-- taking someone off a path leaves what they were already given, so their
-- history is kept. A manager can remove an assignment by hand.
-- The due date counts from the person's start date (today if they have none).
create function public.assign_path_modules(
    p_profile uuid default null,
    p_path uuid default null,
    p_module uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    added integer;
begin
    with wanted as (
        select
            pr.id as profile_id,
            pm.module_id,
            pa.id as path_id,
            case when pm.due_days is null then null
                 else coalesce(pr.start_date, current_date) + pm.due_days end as due_date
        from public.profiles pr
        join public.profile_job_roles pjr on pjr.profile_id = pr.id
        join public.paths pa on pa.job_role_id = pjr.job_role_id and pa.active
        join public.path_modules pm on pm.path_id = pa.id
        join public.modules m on m.id = pm.module_id and m.status = 'published'
        where pr.active
          and (p_profile is null or pr.id = p_profile)
          and (p_path is null or pa.id = p_path)
          and (p_module is null or pm.module_id = p_module)
    ),
    inserted as (
        insert into public.assignments (profile_id, module_id, path_id, due_date)
        select profile_id, module_id, path_id, due_date from wanted
        on conflict (profile_id, module_id) do nothing
        returning 1
    )
    select count(*) into added from inserted;
    return added;
end;
$$;

-- Only the triggers below and sync_assignments() call it.
revoke execute on function public.assign_path_modules(uuid, uuid, uuid) from public, anon, authenticated;

-- "Assign everything that is due": for authors and admins, for after a bulk
-- change or to be sure nobody has been missed. Returns how many were added.
create function public.sync_assignments()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.is_author() then
        raise exception 'Only authors and administrators can do this.';
    end if;
    return public.assign_path_modules();
end;
$$;

revoke execute on function public.sync_assignments() from public, anon;
grant execute on function public.sync_assignments() to authenticated;

-- A person is given a job role.
create function public.assign_on_job_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.assign_path_modules(new.profile_id);
    return new;
end;
$$;

create trigger profile_job_roles_assign after insert on public.profile_job_roles
    for each row execute function public.assign_on_job_role();

-- A module is added to a path, or a path is switched on or moved to another job role.
create function public.assign_on_path_module()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform public.assign_path_modules(null, new.path_id);
    return new;
end;
$$;

create trigger path_modules_assign after insert on public.path_modules
    for each row execute function public.assign_on_path_module();

create function public.assign_on_path()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.active then
        perform public.assign_path_modules(null, new.id);
    end if;
    return new;
end;
$$;

create trigger paths_assign after insert or update of active, job_role_id on public.paths
    for each row execute function public.assign_on_path();

-- A module on a path is published after the path was set up.
create function public.assign_on_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.status = 'published' and old.status is distinct from 'published' then
        perform public.assign_path_modules(null, null, new.id);
    end if;
    return new;
end;
$$;

create trigger modules_assign after update of status on public.modules
    for each row execute function public.assign_on_publish();

-- Staff must score 100% on a quiz for now; authors and admins can change it later.
alter table public.modules alter column pass_mark set default 100;
update public.app_settings set value = '100' where key = 'default_pass_mark';
