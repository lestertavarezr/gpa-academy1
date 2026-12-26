-- 3D models (GLB): anyone can download them, only admins can change them.
insert into storage.buckets (id, name, public) values ('models', 'models', true)
on conflict (id) do nothing;

create policy models_read on storage.objects for select
  using (bucket_id = 'models');
create policy models_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'models' and private.is_admin());
create policy models_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'models' and private.is_admin())
  with check (bucket_id = 'models' and private.is_admin());
create policy models_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'models' and private.is_admin());
