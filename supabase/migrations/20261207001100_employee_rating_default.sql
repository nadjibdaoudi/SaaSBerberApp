-- New employees should not start with a fake 5-star rating.
alter table public.employees
  alter column rating set default 0;
