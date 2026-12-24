-- Archive lists for import cards (owner, Nov 28, AR-1A..AR-5A): an archived
-- card (status 'skipped') can sit on one of three lists under Archive.
-- null = plain Archived; 'completed' = Already completed (done before the
-- app, no XP); 'missed' = Missed opportunity. Cleared whenever the status
-- changes again (bring back, import, snooze).
alter table import_cards add column if not exists archived_as text
  check (archived_as is null or archived_as in ('completed', 'missed'));
