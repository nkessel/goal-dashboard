-- WH-4C: a lump-sum early bonus can need "at least N days early" or "done by a chosen date".
-- Both null = the old rule (any time before it's due). Adds columns only.
alter table public.tasks add column if not exists early_bonus_min_days integer;
alter table public.tasks add column if not exists early_bonus_by timestamptz;
