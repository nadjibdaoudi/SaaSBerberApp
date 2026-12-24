-- Shop logo uploads live in the public `shop-logos` bucket so the dashboard and
-- the public booking site can render them. The bucket is public-read only by
-- URL; writes stay owner-only through the storage.objects RLS policies below.
--
-- Object paths are `<owner_id>/<shop_id>/logo-<timestamp>-<random>.<ext>`.
-- Each policy checks both path segments, so an authenticated owner can only
-- create, list, overwrite, or delete objects under their own shop.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-logos',
  'shop-logos',
  true,
  2097152, -- 2 MB
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Takes the object path as an argument so the owner/shop checks cannot
-- accidentally resolve `name` against another table inside a subquery.
create or replace function public.shop_logo_object_is_owned(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public, storage
as $$
  select
    auth.uid() is not null
    and (storage.foldername(p_object_name))[1] = auth.uid()::text
    and exists (
      select 1
      from public.shops s
      where s.owner_id = auth.uid()
        and s.id::text = (storage.foldername(p_object_name))[2]
    );
$$;

revoke all on function public.shop_logo_object_is_owned(text) from public, anon;
grant execute on function public.shop_logo_object_is_owned(text) to authenticated;

drop policy if exists "Shop owners can read own logo files" on storage.objects;
create policy "Shop owners can read own logo files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'shop-logos'
  and public.shop_logo_object_is_owned(name)
);

drop policy if exists "Shop owners can upload own logo files" on storage.objects;
create policy "Shop owners can upload own logo files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'shop-logos'
  and public.shop_logo_object_is_owned(name)
);

drop policy if exists "Shop owners can update own logo files" on storage.objects;
create policy "Shop owners can update own logo files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'shop-logos'
  and public.shop_logo_object_is_owned(name)
)
with check (
  bucket_id = 'shop-logos'
  and public.shop_logo_object_is_owned(name)
);

drop policy if exists "Shop owners can delete own logo files" on storage.objects;
create policy "Shop owners can delete own logo files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'shop-logos'
  and public.shop_logo_object_is_owned(name)
);
