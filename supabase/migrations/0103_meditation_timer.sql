-- Meditation timer (owner, Nov 28: MT-1A, MX-1, MX-3A). A habit with a sit timer earns XP per minute, counted to the second.
-- Additive only. `timer_xp_per_minute` non-null = the timer is on for that habit (null = an ordinary habit).
-- The sits themselves are kept like the habits that count every tick: `profiles.life_wheel.habitSits` (no new table),
-- and the day's first sit completes the habit through `rite_completions`, so XP, coins and "How do you feel?" work as before.
alter table rites add column if not exists timer_xp_per_minute integer;
alter table rites add column if not exists bell_start boolean not null default false;
-- An ending bell: rings once when a sit reaches this many minutes (null = none).
alter table rites add column if not exists bell_end_minutes integer;
-- What a sit pays in coins: `timer_coins` coins per `timer_coins_per_xp` XP (both null = the default, 1 per 50).
alter table rites add column if not exists timer_coins integer;
alter table rites add column if not exists timer_coins_per_xp integer;
