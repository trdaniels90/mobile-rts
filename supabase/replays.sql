-- Replays (2026-11-30): every battle is recorded; one the player keeps (Save replay in the debrief) is uploaded to the
-- public storage bucket `replays` as <id>.rhr (gzipped lines of JSON, src/replay.js) and listed in `replays`, which
-- anyone can read (the Replays page). Uploads go through the public key: the bucket only takes <uuid>.rhr files of up to
-- 50 MB (the free plan's most; was 25 MB until 2026-12-01, when a 31 MB 3 v 3 replay was refused), never replaces one, and replay_add only lists a file that is there.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('replays', 'replays', true, 52428800, array['application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = 52428800, allowed_mime_types = array['application/octet-stream'];

drop policy if exists replays_upload on storage.objects;
create policy replays_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'replays' and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.rhr$');

create table if not exists public.replays (
  id uuid primary key,
  created_at timestamptz not null default now(),
  version text,
  mode text,                 -- 'skirmish' or a battle (BATTLES in maps.js: '1v1', '2v2', 'coop', '3v3', 'coop3')
  map text,
  duration_s int,
  players jsonb,             -- [{ name, faction, ally, ai, diff }]
  winner int,                -- the winning alliance, or null
  size_bytes int,
  device_id text,
  user_id uuid,
  plays int not null default 0
);
alter table public.replays enable row level security;
drop policy if exists replays_read on public.replays;
create policy replays_read on public.replays for select to anon, authenticated using (true);
grant select on public.replays to anon, authenticated;
create index if not exists replays_created on public.replays (created_at desc);

-- List a replay whose file has been uploaded. p: { id, version, mode, map, duration_s, players, winner, device_id }.
create or replace function public.replay_add(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid := (p->>'id')::uuid; sz bigint;
begin
  select (metadata->>'size')::bigint into sz from storage.objects where bucket_id = 'replays' and name = rid::text || '.rhr';
  if not found then raise exception 'no such replay file'; end if;
  insert into public.replays (id, version, mode, map, duration_s, players, winner, size_bytes, device_id, user_id)
  values (rid, left(p->>'version', 20), left(p->>'mode', 12), left(p->>'map', 40),
    least(greatest(coalesce((p->>'duration_s')::int, 0), 0), 86400),
    case when jsonb_typeof(p->'players') = 'array' and jsonb_array_length(p->'players') <= 8 then p->'players' else '[]'::jsonb end,
    case when p->>'winner' ~ '^[01]$' then (p->>'winner')::int else null end,
    sz, left(p->>'device_id', 64), auth.uid())
  on conflict (id) do nothing;
  return rid;
end $$;
grant execute on function public.replay_add(jsonb) to anon, authenticated;

-- Counts a viewing (the Replays page shows it).
create or replace function public.replay_played(rid uuid) returns void
language sql security definer set search_path = public as $$ update public.replays set plays = plays + 1 where id = rid $$;
grant execute on function public.replay_played(uuid) to anon, authenticated;
