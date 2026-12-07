-- =============================================================================
-- 0006_fix_shop_slug.sql
-- Lowercase before stripping characters, otherwise uppercase letters are
-- treated as separators ("Smoke Test Shop" -> "moke-est-hop").
-- =============================================================================

create or replace function public.generate_unique_shop_slug(p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  base_slug text;
  candidate text;
  counter int := 1;
begin
  base_slug := regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g');
  base_slug := trim(both '-' from base_slug);
  if base_slug = '' then
    base_slug := 'barber-shop';
  end if;

  candidate := base_slug;
  while exists (select 1 from public.shops where lower(slug) = candidate) loop
    counter := counter + 1;
    candidate := base_slug || '-' || counter;
  end loop;

  return candidate;
end;
$$;

create or replace function public.set_shop_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.generate_unique_shop_slug(new.name);
  else
    new.slug := trim(both '-' from regexp_replace(lower(btrim(new.slug)), '[^a-z0-9]+', '-', 'g'));
    if new.slug = '' then
      new.slug := public.generate_unique_shop_slug(new.name);
    end if;
  end if;
  return new;
end;
$$;

grant execute on function public.generate_unique_shop_slug(text) to authenticated;
