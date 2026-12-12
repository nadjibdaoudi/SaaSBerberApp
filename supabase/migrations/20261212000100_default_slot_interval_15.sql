-- Quarter-hour booking grid.
--
-- Shops now default to a 15-minute booking spacing so short services (for
-- example 15 minutes) can start at 09:00 and end at 09:15. The public API
-- still steps by the service duration when it is longer than the spacing, so
-- a 45-minute service keeps exactly 45 minutes (09:00, 09:45, 10:30…).

alter table public.shops
  alter column slot_interval set default 15;

update public.shops
   set slot_interval = 15
 where slot_interval is null
    or slot_interval = 30;
