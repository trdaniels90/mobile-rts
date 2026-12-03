-- Chunked replays (2026-12-03; applied that day, when 2026.12.03.4 shipped the chunked recorder): new recordings are kept in one-minute chunks that each play on
-- their own (src/replay.js "Recording, in chunks"), stored as replays/c/<id>/<k>.rhr (k = 0, 1, ...), and listed in their
-- own table so released copies of the game (which read only `replays`) never see one they cannot play. A replay is listed
-- only once every chunk is there; a retried save sends only the chunks still missing (storage never replaces a file: a
-- second upload of one answers 409 Duplicate, which the game counts as sent). Paste after replays.sql; safe to run again.

drop policy if exists replays_upload on storage.objects;
create policy replays_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'replays' and (
    name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.rhr$'
    or name ~ '^c/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]{1,4}\.rhr$'));

create table if not exists public.replays_chunked (
  id uuid primary key,
  created_at timestamptz not null default now(),
  version text,
  mode text,
  map text,
  duration_s int,
  players jsonb,
  winner int,
  size_bytes bigint,
  chunks int not null,
  chunk_s int not null default 60,
  device_id text,
  user_id uuid,
  battle text,
  plays int not null default 0
);
alter table public.replays_chunked enable row level security;
drop policy if exists replays_chunked_read on public.replays_chunked;
create policy replays_chunked_read on public.replays_chunked for select to anon, authenticated using (true);
grant select on public.replays_chunked to anon, authenticated;
create index if not exists replays_chunked_created on public.replays_chunked (created_at desc);

-- List a chunked replay. p: { id, version, mode, map, duration_s, players, winner, device_id, chunks, chunk_s, battle }.
-- Refused unless chunks 0 .. chunks-1 are all stored; listing twice keeps the first row.
create or replace function public.replay_add_chunked(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid := (p->>'id')::uuid; n int := (p->>'chunks')::int; have int; sz bigint;
begin
  if n is null or n < 1 or n > 1440 then raise exception 'bad chunk count'; end if;
  select count(*), sum((metadata->>'size')::bigint) into have, sz from storage.objects
    where bucket_id = 'replays' and name like 'c/' || rid::text || '/%'
      and substring(name from '/([0-9]+)\.rhr$')::int < n;
  if have < n then raise exception 'missing chunks: % of %', have, n; end if;
  insert into public.replays_chunked (id, version, mode, map, duration_s, players, winner, size_bytes, chunks, chunk_s, device_id, user_id, battle)
  values (rid, left(p->>'version', 20), left(p->>'mode', 12), left(p->>'map', 40),
    least(greatest(coalesce((p->>'duration_s')::int, 0), 0), 86400),
    case when jsonb_typeof(p->'players') = 'array' and jsonb_array_length(p->'players') <= 8 then p->'players' else '[]'::jsonb end,
    case when p->>'winner' ~ '^[01]$' then (p->>'winner')::int else null end,
    sz, n, least(greatest(coalesce((p->>'chunk_s')::int, 60), 10), 600), left(p->>'device_id', 64), auth.uid(), left(p->>'battle', 64))
  on conflict (id) do nothing;
  return rid;
end $$;
grant execute on function public.replay_add_chunked(jsonb) to anon, authenticated;

create or replace function public.replay_played_chunked(rid uuid) returns void
language sql security definer set search_path = public as $$ update public.replays_chunked set plays = plays + 1 where id = rid $$;
grant execute on function public.replay_played_chunked(uuid) to anon, authenticated;
