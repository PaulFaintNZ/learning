-- pgTAP policy tests. Not run by any script: they need a local database, and the
-- project only uses the hosted Supabase project.
begin;
select plan(51);

-- RLS is on everywhere.
select ok(relrowsecurity, format('RLS enabled on %s', relname))
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in ('branches', 'job_roles', 'profiles', 'profile_job_roles', 'modules', 'module_versions', 'lessons',
                  'lesson_pictures', 'questions', 'question_options', 'paths', 'path_modules', 'assignments',
                  'lesson_progress', 'quiz_attempts', 'signoffs', 'competencies', 'licences', 'reminder_log',
                  'audit_log', 'app_settings')
order by relname;

-- Five people: the first becomes admin; then a manager, their report, someone unrelated, and an author.
insert into auth.users (id, email) values
    ('00000000-0000-0000-0000-000000000001', 'admin@example.com'),
    ('00000000-0000-0000-0000-000000000002', 'manager@example.com'),
    ('00000000-0000-0000-0000-000000000003', 'learner@example.com'),
    ('00000000-0000-0000-0000-000000000004', 'other@example.com'),
    ('00000000-0000-0000-0000-000000000005', 'author@example.com');

select is((select roles::text from public.profiles where id = '00000000-0000-0000-0000-000000000001'), '{admin}', 'first user is the admin');
select is((select roles::text from public.profiles where id = '00000000-0000-0000-0000-000000000002'), '{}', 'later users start as plain learners');

update public.profiles set roles = '{manager}' where id = '00000000-0000-0000-0000-000000000002';
update public.profiles set roles = '{author}' where id = '00000000-0000-0000-0000-000000000005';
update public.profiles set manager_id = '00000000-0000-0000-0000-000000000002' where id = '00000000-0000-0000-0000-000000000003';

insert into public.modules (id, title, status) values
    ('10000000-0000-0000-0000-0000000000a1', 'Published', 'published'),
    ('10000000-0000-0000-0000-0000000000a2', 'Draft', 'draft');
insert into public.lessons (id, module_id, kind, title) values
    ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 'sop', 'Published lesson'),
    ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-0000000000a2', 'sop', 'Draft lesson');
insert into public.questions (module_id, prompt) values ('10000000-0000-0000-0000-0000000000a1', 'A question?');
insert into public.competencies (profile_id, module_id) values
    ('00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-0000000000a1'),
    ('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000a1');

set local role authenticated;

-- A learner: themselves, published content, their own record, and nothing that proves competency.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 1, 'learner sees only their own profile');
select is((select count(*)::int from public.modules where id::text like '10000000%a_'), 1, 'learner sees published modules only');
select is((select count(*)::int from public.lessons where id::text like '20000000%a_'), 1, 'learner sees lessons of published modules only');
select is((select count(*)::int from public.questions), 0, 'learner cannot read the question bank');
select is((select count(*)::int from public.competencies), 1, 'learner sees their own competency only');
select lives_ok(
    $$ insert into public.lesson_progress (profile_id, lesson_id, completed_at) values ('00000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-0000000000a1', now()) $$,
    'learner records their own progress');
select throws_ok(
    $$ insert into public.lesson_progress (profile_id, lesson_id) values ('00000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-0000000000a1') $$,
    '42501', null, 'learner cannot record progress for someone else');
select throws_ok($$ insert into public.modules (title) values ('nope') $$, '42501', null, 'learner cannot create a module');
update public.profiles set roles = '{admin}' where id = '00000000-0000-0000-0000-000000000003';
select is((select roles::text from public.profiles where id = '00000000-0000-0000-0000-000000000003'), '{}', 'learner cannot give themselves a role');
update public.competencies set status = 'competent' where profile_id = '00000000-0000-0000-0000-000000000003';
select is((select status::text from public.competencies where profile_id = '00000000-0000-0000-0000-000000000003'), 'in_progress', 'learner cannot mark themselves competent');
select throws_ok($$ insert into public.app_settings (key, value) values ('x', '1') $$, '42501', null, 'learner cannot write settings');

-- A manager: their own team, and no one else.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 2, 'manager sees themselves and their report');
select is((select count(*)::int from public.competencies), 1, 'manager sees their report''s competency only');
select lives_ok(
    $$ insert into public.assignments (profile_id, module_id) values ('00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-0000000000a1') $$,
    'manager assigns a module to their report');
select throws_ok(
    $$ insert into public.assignments (profile_id, module_id) values ('00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-0000000000a1') $$,
    '42501', null, 'manager cannot assign to someone outside their team');

-- An author: drafts and the question bank.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}';
select is((select count(*)::int from public.modules where id::text like '10000000%a_'), 2, 'author sees drafts');
select is((select count(*)::int from public.questions), 1, 'author reads the question bank');
select lives_ok($$ insert into public.modules (title) values ('By an author') $$, 'author creates a module');

insert into public.modules (id, title, status) values
    ('10000000-0000-0000-0000-0000000000a3', 'Retired', 'retired'),
    ('10000000-0000-0000-0000-0000000000a4', 'Draft with history', 'draft'),
    ('10000000-0000-0000-0000-0000000000a5', 'Draft with media', 'draft'),
    ('10000000-0000-0000-0000-0000000000a6', 'Delete this draft', 'draft');
insert into public.module_versions (module_id, version) values ('10000000-0000-0000-0000-0000000000a4', 1);
insert into public.lessons (id, module_id, kind, title, mux_asset_id) values
    ('20000000-0000-0000-0000-0000000000a5', '10000000-0000-0000-0000-0000000000a5', 'video', 'Video', 'asset');
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a1';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a1'), 1, 'author cannot delete a published module');
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a3';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a3'), 1, 'author cannot delete a retired module');
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a4';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a4'), 1, 'author cannot delete a draft with publication history');
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a5';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a5'), 1, 'drafts with external media must use the deletion function');
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a6';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a6'), 0, 'author can delete a draft without external media');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
delete from public.modules where id = '10000000-0000-0000-0000-0000000000a2';
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a2'), 0, 'learner cannot see or delete a draft');

-- The admin sees everyone; a deactivated account sees nothing.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.profiles), 5, 'admin sees everyone');
select is((select count(*)::int from public.modules where id = '10000000-0000-0000-0000-0000000000a2'), 1, 'draft remains after a learner attempts to delete it');
update public.profiles set active = false where id = '00000000-0000-0000-0000-000000000004';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.modules), 0, 'a deactivated account sees no modules');
select is((select count(*)::int from public.profiles), 0, 'a deactivated account sees no people');

select * from finish();
rollback;
