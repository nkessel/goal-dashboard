-- How fast the app answers on the owner's own phone (architecture plan step H, Arch 3A):
-- how long each screen takes to open and each tap takes to change the screen, in milliseconds.
-- Screen paths and timings only: never anything typed or a quest's words. The tap's name is in
-- ui_clicks at the same `at` (the click trail), so this table holds no labels. Server-only (RLS on, no policies).
create table if not exists speed_marks (
  id bigserial primary key,
  owner_id uuid not null references profiles(id) on delete cascade,
  at timestamptz not null,
  kind text not null,          -- load | screen | tap | vital
  name text,                   -- load: ttfb, fcp, ready, done; vital: LCP, INP, CLS, FCP, TTFB
  path text not null,
  ms integer,                  -- tap/screen: until the screen first changed; load/vital: the value
  done_ms integer,             -- tap/screen: until the screen stopped changing and the server had answered
  server_ms integer,           -- tap: until the server's answer to the tap's save arrived (none if it saved nothing)
  device text,
  build text                   -- the deployed commit, to compare before and after a change
);
create index if not exists speed_marks_owner_at on speed_marks (owner_id, at desc);
alter table speed_marks enable row level security;
