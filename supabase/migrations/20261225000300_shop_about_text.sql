-- Per-shop "About us" text shown in the Arwah booking website.
-- Empty string (the default) means Arwah uses its built-in bilingual text.
alter table public.shops
  add column if not exists about_text text not null default '';

alter table public.shops
  drop constraint if exists shops_about_text_length_check;

alter table public.shops
  add constraint shops_about_text_length_check
  check (char_length(about_text) <= 1000);
