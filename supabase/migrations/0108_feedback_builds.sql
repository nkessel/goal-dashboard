-- Live builds from the feedback box (owner, Dec 18 and his Dec 23 picks, Live 1 to 9).
-- A note sent with "Build it now" gets a build row here. The Claude Code run that builds it reports
-- each step back (live_build_report), the feedback box reads the row every couple of seconds, and the
-- owner's answers (Show mockups / Build it, OK it, Stop) are written to it for the run to read
-- (live_build_read). Only the app's server (service role) and the two token-checked functions touch it.

create table if not exists public.feedback_builds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  note_id uuid references public.journal_entries(id) on delete set null,
  -- queued: waiting for the run to start · running · asking: a question for the owner (ask) ·
  -- done · failed · stopped
  status text not null default 'queued' check (status in ('queued', 'running', 'asking', 'done', 'failed', 'stopped')),
  -- Plain steps shown in the box, and how far it has got (0 = the first is under way; = length when all are done).
  steps text[] not null default array['Read your note', 'Found the screen', 'Making the change', 'Checking it on a phone', 'Going live'],
  step int not null default 0,
  -- The latest plain-words explanation, shown under the steps (Live 3D).
  explain text,
  -- A question for the owner: { kind: 'look' | 'match' | 'mockups', text, options?: [{ code, label, note?, image? }],
  --   match?: { title, state: 'built' | 'mockup' | 'live', where?, images?: [{ url, label }], review_url? } }
  ask jsonb,
  -- The owner's answer: { choice: 'mockups' | 'build' | 'ok' | 'not-same' | 'pick' | 'note', code?, note?, at }
  answer jsonb,
  -- What changed, in words, once it's done; and whether it changes how a screen looks.
  result text,
  kind text check (kind in ('fix', 'design')),
  commit_sha text,
  session_url text,
  -- Undoing a build is a build of its own.
  undo_of uuid references public.feedback_builds(id) on delete set null,
  stop_requested boolean not null default false,
  report_token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists feedback_builds_owner_idx on public.feedback_builds (owner_id, created_at desc);
create index if not exists feedback_builds_note_idx on public.feedback_builds (note_id);

-- Each step and explanation as it happened, oldest first.
create table if not exists public.feedback_build_events (
  id bigint generated always as identity primary key,
  build_id uuid not null references public.feedback_builds(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('step', 'say', 'ask', 'answer', 'status')),
  text text not null
);
create index if not exists feedback_build_events_build_idx on public.feedback_build_events (build_id, id);

alter table public.feedback_builds enable row level security;
alter table public.feedback_build_events enable row level security;
-- No policies: the app reads and writes with the service role; the run uses the two functions below.

-- The run reports progress. Only these fields can change, and only with the build's own token.
create or replace function public.live_build_report(p_build uuid, p_token text, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.feedback_builds;
  st text := p_patch->>'status';
begin
  select * into b from public.feedback_builds where id = p_build and report_token = p_token;
  if not found then
    raise exception 'unknown build or token';
  end if;
  if st is not null and st not in ('running', 'asking', 'done', 'failed', 'stopped') then
    raise exception 'bad status %', st;
  end if;
  update public.feedback_builds set
    status = coalesce(st, status),
    steps = case when p_patch ? 'steps' then array(select jsonb_array_elements_text(p_patch->'steps')) else steps end,
    step = coalesce((p_patch->>'step')::int, step),
    explain = case when p_patch ? 'explain' then left(p_patch->>'explain', 600) else explain end,
    ask = case when p_patch ? 'ask' then nullif(p_patch->'ask', 'null'::jsonb) else ask end,
    -- A new question clears the last answer.
    answer = case when p_patch ? 'ask' and p_patch->'ask' <> 'null'::jsonb then null else answer end,
    result = case when p_patch ? 'result' then left(p_patch->>'result', 600) else result end,
    kind = coalesce(p_patch->>'kind', kind),
    commit_sha = coalesce(p_patch->>'commit_sha', commit_sha),
    session_url = coalesce(p_patch->>'session_url', session_url),
    started_at = coalesce(started_at, case when st = 'running' then now() end),
    finished_at = case when st in ('done', 'failed', 'stopped') then now() else finished_at end,
    updated_at = now()
  where id = p_build;
  if p_patch ? 'explain' then
    insert into public.feedback_build_events (build_id, kind, text) values (p_build, 'say', left(p_patch->>'explain', 600));
  end if;
  if p_patch ? 'step' then
    insert into public.feedback_build_events (build_id, kind, text) values (p_build, 'step', p_patch->>'step');
  end if;
  if st is not null then
    insert into public.feedback_build_events (build_id, kind, text) values (p_build, 'status', st);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The run reads the owner's answer and whether he pressed Stop.
create or replace function public.live_build_read(p_build uuid, p_token text)
returns jsonb
language sql
security definer
set search_path = ''
stable
as $$
  select jsonb_build_object('status', status, 'answer', answer, 'stop', stop_requested, 'note_id', note_id, 'undo_of', undo_of)
  from public.feedback_builds where id = p_build and report_token = p_token;
$$;

revoke all on function public.live_build_report(uuid, text, jsonb) from public;
revoke all on function public.live_build_read(uuid, text) from public;
grant execute on function public.live_build_report(uuid, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.live_build_read(uuid, text) to anon, authenticated, service_role;
