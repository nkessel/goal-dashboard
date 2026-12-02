-- A habit with sub-habits can be done after any one of them (owner, Nov 28, Chester Care: "checking any one of those checks off the habit").
-- Each tick still pays its own XP; with this on, the first tick completes the habit and unticking the last one undoes it.
alter table rites add column if not exists steps_any boolean not null default false;
