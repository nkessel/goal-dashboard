-- Feedback triage for the planner loop (Dev loop 2): where each in-app note stands.
-- null = not yet triaged; fix | design | talk | review | check | done | duplicate | obsolete.
-- Separate from review_status, whose check constraint the app uses.
alter table public.journal_entries add column if not exists plan_status text;
create index if not exists journal_entries_feedback_plan_status_idx
  on public.journal_entries (plan_status)
  where kind = 'feedback' and auto_shipped_at is null;
