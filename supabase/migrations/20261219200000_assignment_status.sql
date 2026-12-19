-- One row per assignment with where the person stands, for the Team and Overview
-- screens. It is a security-invoker view: row-level security on assignments,
-- competencies, lessons and lesson_progress applies to whoever reads it, so each
-- reader sees exactly the people can_see_person lets them see. There is no second
-- copy of that rule here.
--
-- state, in order of precedence:
--   competent         signed off (or quiz passed, where no sign-off is needed) and in date
--   awaiting_signoff  quiz passed, waiting for someone to sign them off
--   expired           was competent, but a refresher is overdue
--   overdue           not finished and past its due date
--   in_progress       some lessons done
--   not_started       nothing done yet
create view public.assignment_status
with (security_invoker = true)
as
with progress as (
    select
        a.id as assignment_id,
        count(l.id) as lessons_total,
        count(lp.lesson_id) filter (where lp.completed_at is not null) as lessons_done
    from public.assignments a
    left join public.lessons l on l.module_id = a.module_id
    left join public.lesson_progress lp on lp.lesson_id = l.id and lp.profile_id = a.profile_id
    group by a.id
)
select
    a.id,
    a.profile_id,
    a.module_id,
    a.assigned_at,
    a.due_date,
    m.title as module_title,
    m.required_before_unsupervised,
    m.requires_signoff,
    c.status as competency_status,
    c.achieved_at,
    c.expires_at,
    coalesce(p.lessons_total, 0) as lessons_total,
    coalesce(p.lessons_done, 0) as lessons_done,
    case
        when c.status = 'competent' and (c.expires_at is null or c.expires_at >= (now() at time zone 'Pacific/Auckland')::date) then 'competent'
        when c.status = 'quiz_passed' then 'awaiting_signoff'
        when c.status in ('competent', 'expired') then 'expired'
        when a.due_date is not null and a.due_date < (now() at time zone 'Pacific/Auckland')::date then 'overdue'
        when coalesce(p.lessons_done, 0) > 0 then 'in_progress'
        else 'not_started'
    end as state
from public.assignments a
join public.modules m on m.id = a.module_id
left join public.competencies c on c.profile_id = a.profile_id and c.module_id = a.module_id
left join progress p on p.assignment_id = a.id;

revoke all on public.assignment_status from anon;
grant select on public.assignment_status to authenticated;
