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

-- ---------- Player screenshots in the gallery (owner, 2026-12-02) ----------
-- A signed-in player with a commander name sends a screenshot (shrunk on the page to about 400 KB JPEG, at most 1 MB here)
-- with a caption, at most 5 a day. It waits for the owner: only approved shots are listed. The owner approves or rejects on
-- the gallery page (signed in as the owner, OWNER_UID in src/profile.js); the owner's own shots are approved at once.
create table if not exists public.gallery_shots (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete cascade,
  author     text not null check (char_length(author) between 1 and 20),
  caption    text not null default '' check (char_length(caption) <= 120),
  map        text check (char_length(map) <= 40),
  url        text not null check (char_length(url) <= 300),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists gallery_shots_status_idx on public.gallery_shots (status, created_at desc);
create index if not exists gallery_shots_user_idx on public.gallery_shots (user_id, created_at);
alter table public.gallery_shots enable row level security;
revoke all on public.gallery_shots from anon, authenticated;

create or replace function public.is_owner() returns boolean language sql stable set search_path = '' as $$
  select auth.uid() = '1e98a3b6-40a2-45f9-a682-e4a506220989'::uuid;
$$;

-- Approved shots for everyone; the signed-in player also sees their own that wait (mine = true); the owner sees all that wait.
create or replace function public.list_gallery_shots(p_limit integer default 60)
returns table (id bigint, author text, caption text, map text, url text, status text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.author, g.caption, g.map, g.url, g.status, g.created_at, g.user_id = auth.uid()
  from public.gallery_shots g
  where g.status = 'approved' or (g.status = 'pending' and (g.user_id = auth.uid() or public.is_owner()))
  order by (g.status = 'pending') desc, g.created_at desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200);
$$;

-- Returns 'ok', 'signed out', 'no name', 'too many', 'invalid' or 'bad screenshot'.
create or replace function public.submit_gallery_shot(p_url text, p_caption text, p_map text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  nm text;
  prefix text := 'https://yorrgemlhoxbxvyvzcwe.supabase.co/storage/v1/object/public/gallery/' || auth.uid()::text || '/';
begin
  if auth.uid() is null then return 'signed out'; end if;
  select name into nm from public.profiles where id = auth.uid();
  if nm is null then return 'no name'; end if;
  if not public.is_owner() and (select count(*) from public.gallery_shots where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then return 'too many'; end if;
  if char_length(btrim(coalesce(p_caption, ''))) > 120 or char_length(coalesce(p_map, '')) > 40 then return 'invalid'; end if;
  if p_url is null or left(p_url, char_length(prefix)) <> prefix or p_url ~ '\.\.' or char_length(p_url) > 300 then return 'bad screenshot'; end if;
  insert into public.gallery_shots (user_id, author, caption, map, url, status)
  values (auth.uid(), nm, btrim(coalesce(p_caption, '')), nullif(btrim(coalesce(p_map, '')), ''), p_url, case when public.is_owner() then 'approved' else 'pending' end);
  return 'ok';
end;
$$;

-- The owner approves or rejects; a player may take down their own. Returns true when something changed.
create or replace function public.review_gallery_shot(p_id bigint, p_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() or p_status not in ('approved', 'rejected', 'pending') then return false; end if;
  update public.gallery_shots set status = p_status where id = p_id;
  return found;
end;
$$;
create or replace function public.delete_my_gallery_shot(p_id bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  delete from public.gallery_shots where id = p_id and user_id = auth.uid();
  return found;
end;
$$;

revoke all on function public.is_owner() from public;
revoke all on function public.list_gallery_shots(integer) from public;
revoke all on function public.submit_gallery_shot(text, text, text) from public;
revoke all on function public.review_gallery_shot(bigint, text) from public;
revoke all on function public.delete_my_gallery_shot(bigint) from public;
grant execute on function public.is_owner() to anon, authenticated;
grant execute on function public.list_gallery_shots(integer) to anon, authenticated;
grant execute on function public.submit_gallery_shot(text, text, text) to authenticated;
grant execute on function public.review_gallery_shot(bigint, text) to authenticated;
grant execute on function public.delete_my_gallery_shot(bigint) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "gallery: own folder" on storage.objects;
create policy "gallery: own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Stats page (community/stats.html) ----------
-- Totals over every reported match (each phone reports its own side, so kills are counted once per side
-- that played): matches, commanders (devices), play time, kills, buildings destroyed, ore; and by map,
-- side, difficulty and mode. top_* list only public profiles (the opt-out is respected). Matches shorter
-- than 30 seconds are left out (a start then straight back to the menu).
create or replace function public.community_stats()
returns jsonb language sql stable security definer set search_path = '' as $$
  with m as (
    select x.mode, x.side, x.difficulty, x.result, x.duration_s, x.user_id, x.device_id, x.stats->>'map' as map,
           x.stats->'teams'->coalesce((x.stats->>'player')::int, 0)->'stats' as s
    from public.matches x where x.duration_s >= 30
  ), k as (
    select m.*, coalesce((s->>'killed')::numeric, 0) as kills, coalesce((s->>'bldKilled')::numeric, 0) as bld,
           coalesce((s->>'harvested')::numeric, 0) as ore, coalesce((s->>'lost')::numeric, 0) as lost
    from m
  ), pub as (
    select p.name, sum(k.kills)::bigint as kills, sum(k.duration_s)::bigint as play_s, count(*) as matches,
           count(*) filter (where k.result = 'win') as wins
    from k join public.profiles p on p.id = k.user_id where p.public group by p.name
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object('matches', count(*), 'commanders', count(distinct device_id), 'play_s', coalesce(sum(duration_s), 0),
        'kills', coalesce(sum(kills), 0), 'lost', coalesce(sum(lost), 0), 'buildings', coalesce(sum(bld), 0), 'ore', round(coalesce(sum(ore), 0)),
        'wins', count(*) filter (where result = 'win'), 'losses', count(*) filter (where result = 'loss'),
        'longest_s', coalesce(max(duration_s), 0), 'avg_s', coalesce(round(avg(duration_s)), 0)) from k),
    'maps', (select coalesce(jsonb_agg(r order by r.matches desc), '[]') from (select map, count(*) as matches, count(*) filter (where result = 'win') as wins,
        sum(duration_s) as play_s, sum(kills)::bigint as kills from k where map is not null group by map) r),
    'sides', (select coalesce(jsonb_agg(r order by r.matches desc), '[]') from (select side, count(*) as matches, count(*) filter (where result = 'win') as wins,
        count(*) filter (where result = 'loss') as losses from k group by side) r),
    'difficulties', (select coalesce(jsonb_agg(r order by case r.difficulty when 'easy' then 0 when 'normal' then 1 else 2 end), '[]') from (select difficulty, count(*) as matches,
        count(*) filter (where result = 'win') as wins, count(*) filter (where result = 'loss') as losses from k where mode = 'skirmish' and difficulty is not null group by difficulty) r),
    'modes', (select coalesce(jsonb_agg(r order by r.matches desc), '[]') from (select mode, count(*) as matches, sum(duration_s) as play_s from k group by mode) r),
    'top_kills', (select coalesce(jsonb_agg(r), '[]') from (select name, kills, matches from pub order by kills desc, name limit 10) r),
    'top_play', (select coalesce(jsonb_agg(r), '[]') from (select name, play_s, matches from pub order by play_s desc, name limit 10) r),
    'top_wins', (select coalesce(jsonb_agg(r), '[]') from (select name, wins, matches from pub order by wins desc, matches, name limit 10) r)
  );
$$;
revoke all on function public.community_stats() from public;
grant execute on function public.community_stats() to anon, authenticated;
