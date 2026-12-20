-- Drafts can be deleted; published and retired modules keep their training history.
-- The module-delete function also removes external lesson media before deleting the row.
drop policy modules_write_author on public.modules;

create policy modules_insert_author on public.modules for insert to authenticated
    with check (public.is_author());

create policy modules_update_author on public.modules for update to authenticated
    using (public.is_author()) with check (public.is_author());

create policy modules_delete_author on public.modules for delete to authenticated
    using (
        public.is_author() and status = 'draft' and version = 0 and published_at is null
        and not exists (select 1 from public.module_versions v where v.module_id = modules.id)
        and not exists (
            select 1 from public.lessons l where l.module_id = modules.id
            and (l.mux_asset_id is not null or l.mux_upload_id is not null or exists (
                select 1 from public.lesson_pictures p where p.lesson_id = l.id
            ))
        )
    );
