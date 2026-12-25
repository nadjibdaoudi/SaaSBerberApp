-- Per-shop style gallery shown in the Arwah "Styles" section.
-- Every look belongs to one shop and can optionally link to a service of the
-- same shop. Public reads go through /api/public/styles using the shop slug.
-- Writes are owner-only through RLS, and image uploads live in the public
-- `shop-gallery` bucket under `<owner_id>/<shop_id>/<look_id>/...`.

create table if not exists public.shop_style_looks (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null default public.current_shop_id() references public.shops (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null default 'Signature' check (category in ('Signature', 'Ritual', 'Grooming')),
  service_id uuid,
  summary text not null default '' check (char_length(summary) <= 600),
  image1_url text not null default '',
  image2_url text not null default '',
  image3_url text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shop_style_looks_service_shop_fkey
    foreign key (service_id, shop_id) references public.services (id, shop_id) on delete set null (service_id)
);

create index if not exists shop_style_looks_shop_position_idx
  on public.shop_style_looks (shop_id, position, created_at);

alter table public.shop_style_looks enable row level security;

drop policy if exists "Shop owners can manage style looks" on public.shop_style_looks;
create policy "Shop owners can manage style looks"
  on public.shop_style_looks for all to authenticated
  using (public.owns_shop(shop_id))
  with check (public.owns_shop(shop_id));

drop trigger if exists set_shop_style_looks_updated_at on public.shop_style_looks;
create trigger set_shop_style_looks_updated_at
  before update on public.shop_style_looks
  for each row execute function public.set_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-gallery',
  'shop-gallery',
  true,
  5242880, -- 5 MB
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.shop_gallery_object_is_owned(p_object_name text)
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

revoke all on function public.shop_gallery_object_is_owned(text) from public, anon;
grant execute on function public.shop_gallery_object_is_owned(text) to authenticated;

drop policy if exists "Shop owners can read own gallery files" on storage.objects;
create policy "Shop owners can read own gallery files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'shop-gallery'
  and public.shop_gallery_object_is_owned(name)
);

drop policy if exists "Shop owners can upload own gallery files" on storage.objects;
create policy "Shop owners can upload own gallery files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'shop-gallery'
  and public.shop_gallery_object_is_owned(name)
);

drop policy if exists "Shop owners can update own gallery files" on storage.objects;
create policy "Shop owners can update own gallery files"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'shop-gallery'
  and public.shop_gallery_object_is_owned(name)
)
with check (
  bucket_id = 'shop-gallery'
  and public.shop_gallery_object_is_owned(name)
);

drop policy if exists "Shop owners can delete own gallery files" on storage.objects;
create policy "Shop owners can delete own gallery files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'shop-gallery'
  and public.shop_gallery_object_is_owned(name)
);

-- Keep the existing gallery visible after moving it into per-shop records:
-- seed the starter looks once for shops that have no looks yet. Each shop gets
-- its own editable copy; future shops start with an empty gallery.
with base_url as (
  select 'https://arwahthafef.vercel.app/src/assets/images/'::text as url
),
default_looks as (
  select *
  from (values
    (1, 'Signature', 'Executive Skin Fade',
     'High-contrast zero skin fade blended smoothly into textured crown length, paired with razor-sharp perimeter detailing.',
     'barber_hero_portrait_1796809474100.jpg', 'barber_skin_fade_1796809474030.jpg', 'barber_tools_kit_1796809474684.jpg'),
    (2, 'Ritual', 'Hot Towel & Razor',
     'Slow-paced straight-razor shave ritual with triple-steamed eucalyptus towels, sandalwood lather, and chilled stone finish.',
     'barber_tools_kit_1796809474684.jpg', 'barber_hot_shave_1796809474964.jpg', 'barber_chair_interior_1796809475819.jpg'),
    (3, 'Grooming', 'Royal Beard Sculpt',
     'Architectural beard tapering, straight-razor cheek framing, and hydrating botanical balm for clean definition.',
     'barber_hot_shave_1796809474964.jpg', 'barber_beard_sculpt_1796809475079.jpg', 'barber_skin_fade_1796809474030.jpg'),
    (4, 'Signature', 'Modern Pompadour Taper',
     'Textured height up front balanced by a seamless mid-drop taper and defined temple corners for effortless presence.',
     'barber_pompadour_cut_1796810100502.jpg', 'barber_tools_kit_1796809474684.jpg', 'barber_slick_back_1796810101504.jpg'),
    (5, 'Signature', 'Precision Buzz & Edge-Up',
     'Ultra-clean clipper uniformity anchored by a crisp temple skin taper and geometry-checked razor forehead lineup.',
     'barber_buzz_lineup_1796810100618.jpg', 'barber_skin_fade_1796809474030.jpg', 'barber_beard_sculpt_1796809475079.jpg'),
    (6, 'Signature', 'French Textured Crop',
     'Hand-point-cut fringe texture paired with subtle weight removal and a soft low taper for natural everyday movement.',
     'barber_scissor_crop_1796810101344.jpg', 'barber_tools_kit_1796809474684.jpg', 'barber_chair_interior_1796809475819.jpg'),
    (7, 'Signature', 'Tailored Slick-Back',
     'Classic swept-back silhouette with graduated side tapering and neatly groomed stubble for an understated editorial finish.',
     'barber_slick_back_1796810101504.jpg', 'barber_pompadour_cut_1796810100502.jpg', 'barber_beard_sculpt_1796809475079.jpg'),
    (8, 'Ritual', 'Charcoal Steam Ritual',
     'Reclined eucalyptus steam therapy paired with a detoxifying black-charcoal mask, facial pressure massage, and cold compress.',
     'barber_scalp_ritual_1796810101912.jpg', 'barber_hot_shave_1796809474964.jpg', 'barber_chair_interior_1796809475819.jpg'),
    (9, 'Signature', 'Master Scissor Cut',
     'Balanced scissor-over-comb silhouette crafted around cowlicks and natural growth patterns, closed with a warm towel neck shave.',
     'barber_skin_fade_1796809474030.jpg', 'barber_scissor_crop_1796810101344.jpg', 'barber_tools_kit_1796809474684.jpg'),
    (10, 'Grooming', 'Obsidian Full Grooming',
     'Our flagship top-to-finish experience uniting a bespoke haircut, precision beard sculpt, aromatic steam towels, and scalp reset.',
     'barber_chair_interior_1796809475819.jpg', 'barber_scalp_ritual_1796810101912.jpg', 'barber_beard_sculpt_1796809475079.jpg')
  ) as d(position, category, name, summary, image1, image2, image3)
),
shops_without_looks as (
  select s.id
  from public.shops s
  where not exists (
    select 1 from public.shop_style_looks l where l.shop_id = s.id
  )
)
insert into public.shop_style_looks (
  shop_id,
  name,
  category,
  summary,
  image1_url,
  image2_url,
  image3_url,
  position
)
select
  s.id,
  d.name,
  d.category,
  d.summary,
  b.url || d.image1,
  b.url || d.image2,
  b.url || d.image3,
  d.position
from shops_without_looks s
cross join default_looks d
cross join base_url b
order by s.id, d.position;
