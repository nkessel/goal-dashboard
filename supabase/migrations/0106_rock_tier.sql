-- Rocks, pebbles and sand (owner, Dec 6): how important a thing is, and so
-- the order it gets scheduled in. Rocks first, pebbles second, sand around
-- everything else. Null = not sorted yet (scheduled with the pebbles).
alter table public.import_cards add column if not exists tier text
  check (tier in ('rock', 'pebble', 'sand'));
alter table public.tasks add column if not exists tier text
  check (tier in ('rock', 'pebble', 'sand'));
