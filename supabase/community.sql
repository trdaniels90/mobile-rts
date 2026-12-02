-- Red Horizon community site (community/): public player profiles and the tester bug board.
-- Applied to the project on 2026-12-02. Run after schema.sql and profiles.sql, in the Supabase SQL editor. Safe to run again.
--
-- Public profiles (owner, 2026-12-02: on by default, since the game asks for no personal information): every profile is
-- public (profiles.public, default true, existing profiles included) unless the player opts out from their own page on the
-- community site. This replaces profiles.sql's "nobody can read anyone else's profile" for the fields below. Shared: commander name, join date and the same totals as my_profile().
-- Never the email, the device id or single matches.
--
-- Bug board: any signed-in player with a commander name can post a report (at most 10 a day) with up to 4 screenshots,
-- uploaded to the public storage bucket bug-screenshots under their own user id. Everyone can read the board. Only the
-- owner changes status or replies (dashboard or SQL: update public.bug_reports set status = 'fixed', reply = '...').

-- ---------- Public profiles ----------
alter table public.profiles add column if not exists public boolean not null default true;
alter table public.profiles alter column public set default true;

create or replace function public.set_profile_public(p_public boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.profiles set public = coalesce(p_public, false) where id = auth.uid();
  return found;
end;
$$;

-- The totals of one profile's linked matches (the same sums as my_profile in profiles.sql: change both together).
create or replace function public.profile_totals(p_user uuid)
returns table (matches bigint, wins bigint, losses bigint, play_s bigint, kills bigint, best_ore bigint)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.result, m.duration_s, m.stats, coalesce((m.stats->>'player')::int, 0) as pl
    from public.matches m where m.user_id = p_user
  )
  select count(*), count(*) filter (where result = 'win'), count(*) filter (where result = 'loss'),
    coalesce(sum(duration_s), 0)::bigint,
    coalesce(sum(coalesce((stats->'teams'->pl->'stats'->>'killed')::numeric, 0)), 0)::bigint,
    max(round((stats->'teams'->pl->'stats'->>'harvested')::numeric))::bigint
  from mine;
$$;
revoke all on function public.profile_totals(uuid) from public, anon, authenticated;

create or replace function public.public_profile(p_name text)
returns table (name text, joined timestamptz, matches bigint, wins bigint, losses bigint, play_s bigint, kills bigint, best_ore bigint)
language sql stable security definer set search_path = '' as $$
  select p.name, p.created_at, t.matches, t.wins, t.losses, t.play_s, t.kills, t.best_ore
  from public.profiles p cross join lateral public.profile_totals(p.id) t
  where p.public and lower(p.name) = lower(btrim(coalesce(p_name, '')));
$$;

create or replace function public.list_public_profiles(p_limit integer default 60)
returns table (name text, joined timestamptz, matches bigint, wins bigint)
language sql stable security definer set search_path = '' as $$
  select p.name, p.created_at, t.matches, t.wins
  from public.profiles p cross join lateral public.profile_totals(p.id) t
  where p.public
  order by t.wins desc, t.matches desc, p.name
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
$$;

revoke all on function public.set_profile_public(boolean) from public;
revoke all on function public.public_profile(text) from public;
revoke all on function public.list_public_profiles(integer) from public;
grant execute on function public.set_profile_public(boolean) to authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;
grant execute on function public.list_public_profiles(integer) to anon, authenticated;

-- ---------- Bug board ----------
create table if not exists public.bug_reports (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete set null,
  author     text not null check (char_length(author) between 1 and 20),   -- commander name when sent
  title      text not null check (char_length(title) between 3 and 120),
  body       text not null check (char_length(body) between 1 and 4000),
  platform   text not null check (char_length(platform) <= 40),
  version    text check (char_length(version) <= 32),
  shots      text[] not null default '{}' check (cardinality(shots) <= 4),
  status     text not null default 'open' check (status in ('open', 'confirmed', 'fixed', 'wontfix')),
  reply      text check (char_length(reply) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists bug_reports_created_idx on public.bug_reports (created_at desc);
create index if not exists bug_reports_user_idx on public.bug_reports (user_id, created_at);
alter table public.bug_reports enable row level security;
revoke all on public.bug_reports from anon, authenticated;   -- only through the functions below

create or replace function public.list_bug_reports(p_status text default null, p_limit integer default 100)
returns table (id bigint, author text, title text, body text, platform text, version text, shots text[], status text, reply text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, b.author, b.title, b.body, b.platform, b.version, b.shots, b.status, b.reply, b.created_at
  from public.bug_reports b
  where p_status is null or b.status = p_status
  order by b.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

-- Returns 'ok', 'signed out', 'no name', 'too many', 'invalid' or 'bad screenshot'.
create or replace function public.submit_bug_report(p_title text, p_body text, p_platform text, p_version text, p_shots text[] default '{}')
returns text language plpgsql security definer set search_path = '' as $$
declare
  nm text;
  prefix text := 'https://yorrgemlhoxbxvyvzcwe.supabase.co/storage/v1/object/public/bug-screenshots/' || auth.uid()::text || '/';
  s text;
begin
  if auth.uid() is null then return 'signed out'; end if;
  select name into nm from public.profiles where id = auth.uid();
  if nm is null then return 'no name'; end if;
  if (select count(*) from public.bug_reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then return 'too many'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 120 or char_length(btrim(coalesce(p_body, ''))) not between 1 and 4000
     or cardinality(coalesce(p_shots, '{}')) > 4 then return 'invalid'; end if;
  foreach s in array coalesce(p_shots, '{}') loop
    if left(s, char_length(prefix)) <> prefix or s ~ '\.\.' then return 'bad screenshot'; end if;
  end loop;
  insert into public.bug_reports (user_id, author, title, body, platform, version, shots)
  values (auth.uid(), nm, btrim(p_title), btrim(p_body), left(coalesce(p_platform, ''), 40), left(p_version, 32), coalesce(p_shots, '{}'));
  return 'ok';
end;
$$;

revoke all on function public.list_bug_reports(text, integer) from public;
revoke all on function public.submit_bug_report(text, text, text, text, text[]) from public;
grant execute on function public.list_bug_reports(text, integer) to anon, authenticated;
grant execute on function public.submit_bug_report(text, text, text, text, text[]) to authenticated;

-- Screenshots: a public bucket (anyone can view a report's pictures), images only, 1 MB each (the bug board shrinks them
-- to about 400 KB JPEG before upload; owner, 2026-12-02, to keep storage on the Free plan small). A signed-in player may only
-- upload into the folder named after their own user id, and may not overwrite or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bug-screenshots', 'bug-screenshots', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bug screenshots: own folder" on storage.objects;
create policy "bug screenshots: own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'bug-screenshots' and (storage.foldername(name))[1] = auth.uid()::text);
