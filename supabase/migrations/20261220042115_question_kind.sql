-- A question is either "choice" (pick the right option or options) or "order" (pick
-- the steps that belong and put them in the right order). For an order question the
-- correct options are the steps, and their `position` is their place in the correct
-- sequence; options that are not correct are decoys. Marking is all or nothing.
alter table public.questions
    add column kind text not null default 'choice',
    add constraint questions_kind check (kind in ('choice', 'order'));
