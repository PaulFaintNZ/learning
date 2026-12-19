-- How many times a person may attempt a module's quiz before a manager has to
-- step in. 0 means unlimited, which is how it starts. Counted from the person's
-- latest assignment of the module, so a manager can give someone a fresh set of
-- attempts by removing the assignment and assigning the module again.
insert into public.app_settings (key, value) values ('max_quiz_attempts', '0')
on conflict (key) do nothing;
