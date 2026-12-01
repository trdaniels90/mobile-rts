-- The service record's extras (2026-12-01, owner: win rate by mode, recent battles, favourites, medals, and a rating for
-- online 1 v 1). Paste into the Supabase SQL editor after profiles.sql, replays.sql and server.sql; safe to run again.
--
--   my_record()        the signed-in player's record as one jsonb: results by kind of battle, the last 20 battles (with the
--                      replay kept of each, if any), favourites, the numbers the medals are worked out from (profile.js
--                      MEDALS), and their 1 v 1 rating.
--   rate_1v1(token, p) the game server, after an online 1 v 1 it ran: both players' ratings move (Elo, from 1000, K 32).
--                      Only the server can call it (its token, server.sql); a battle counts once, and only when both
--                      players are signed in with a commander name.
--   rating_board()     the 1 v 1 ratings, best first (the leaderboard's Online 1 v 1 tab).

-- Replays know their battle (the online battle's id, as matches.stats.battle; a skirmish's match id), so a battle in the
-- record can offer its replay.
alter table public.replays add column if not exists battle text;
create index if not exists replays_battle on public.replays (battle);

create or replace function public.replay_add(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid := (p->>'id')::uuid; sz bigint;
begin
  select (metadata->>'size')::bigint into sz from storage.objects where bucket_id = 'replays' and name = rid::text || '.rhr';
  if not found then raise exception 'no such replay file'; end if;
  insert into public.replays (id, version, mode, map, duration_s, players, winner, size_bytes, device_id, user_id, battle)
  values (rid, left(p->>'version', 20), left(p->>'mode', 12), left(p->>'map', 40),
    least(greatest(coalesce((p->>'duration_s')::int, 0), 0), 86400),
    case when jsonb_typeof(p->'players') = 'array' and jsonb_array_length(p->'players') <= 8 then p->'players' else '[]'::jsonb end,
    case when p->>'winner' ~ '^[01]$' then (p->>'winner')::int else null end,
    sz, left(p->>'device_id', 64), auth.uid(), left(p->>'battle', 64))
  on conflict (id) do nothing;
  return rid;
end $$;
grant execute on function public.replay_add(jsonb) to anon, authenticated;

-- Ratings: one row per player who has played a rated battle. Read only through the functions here.
create table if not exists public.ratings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  rating     int not null default 1000,
  games      int not null default 0,
  wins       int not null default 0,
  losses     int not null default 0,
  best       int not null default 1000,
  updated_at timestamptz not null default now()
);
create table if not exists public.rated_battles (
  id     uuid primary key,              -- the server's battle id (server_battles.id)
  at     timestamptz not null default now(),
  winner uuid references auth.users (id) on delete set null,
  loser  uuid references auth.users (id) on delete set null,
  delta  int
);
alter table public.ratings enable row level security;
alter table public.rated_battles enable row level security;
revoke all on public.ratings, public.rated_battles from anon, authenticated;

-- p: { id (the battle), win: [ids], lose: [ids] } (each player's ids as the server has them: a signed-in account's and
-- the phone's; the account is the one with a profile).
create or replace function public.rate_1v1(p_token text, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w uuid; l uuid; rw int; rl int; d int;
begin
  if not public.server_token_ok(p_token) then raise exception 'bad token'; end if;
  select pr.id into w from public.profiles pr where pr.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p->'win') = 'array' then p->'win' else '[]' end)) limit 1;
  select pr.id into l from public.profiles pr where pr.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p->'lose') = 'array' then p->'lose' else '[]' end)) limit 1;
  if w is null or l is null or w = l then return null; end if;
  insert into public.rated_battles (id, winner, loser) values ((p->>'id')::uuid, w, l) on conflict (id) do nothing;
  if not found then return null; end if;
  insert into public.ratings (user_id) values (w), (l) on conflict (user_id) do nothing;
  select rating into rw from public.ratings where user_id = w;
  select rating into rl from public.ratings where user_id = l;
  d := greatest(1, round(32 * (1 - 1 / (1 + power(10, (rl - rw) / 400.0)))));
  update public.ratings set rating = rating + d, games = games + 1, wins = wins + 1, best = greatest(best, rating + d), updated_at = now() where user_id = w;
  update public.ratings set rating = rating - d, games = games + 1, losses = losses + 1, updated_at = now() where user_id = l;
  update public.rated_battles set delta = d where id = (p->>'id')::uuid;
  return jsonb_build_object('win', rw + d, 'lose', rl - d, 'delta', d);
end $$;
revoke all on function public.rate_1v1(text, jsonb) from public;
grant execute on function public.rate_1v1(text, jsonb) to anon, authenticated;

create or replace function public.rating_board(p_limit int default 20)
returns table (rank bigint, name text, rating int, games int, wins int, losses int)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by r.rating desc), p.name, r.rating, r.games, r.wins, r.losses
  from public.ratings r join public.profiles p on p.id = r.user_id
  where r.games > 0
  order by r.rating desc, r.games desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;
grant execute on function public.rating_board(int) to anon, authenticated;

-- kind: 'skirmish' (against the computer), 'coop' (online with the computer), or the online battle '1v1', '2v2', '3v3'
-- (from the number of sides). Losses count 'loss'; 'quit' (surrendered or left) is counted as left.
create or replace function public.my_record()
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.id, m.mode, m.side, m.difficulty, m.opponent, m.started_at, m.result, m.duration_s, m.stats,
      coalesce((m.stats->>'player')::int, 0) as pl,
      case when m.mode = 'skirmish' then 'skirmish' when m.mode = 'pve' then 'coop'
        else case coalesce(jsonb_array_length(case when jsonb_typeof(m.stats->'teams') = 'array' then m.stats->'teams' end), 2)
          when 6 then '3v3' when 4 then '2v2' else '1v1' end end as kind
    from public.matches m
    where auth.uid() is not null and m.user_id = auth.uid() and m.result is not null
  ), e as (
    select mine.*, mine.stats->'teams'->mine.pl->'stats' as st from mine
  ), modes as (
    select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'diff', diff, 'wins', w, 'losses', l, 'left', q) order by kind, diff), '[]'::jsonb) as j
    from (select kind, case when kind in ('skirmish', 'coop') then difficulty end as diff,
            count(*) filter (where result = 'win') as w, count(*) filter (where result = 'loss') as l, count(*) filter (where result = 'quit') as q
          from e group by 1, 2) x
  ), recent as (
    select coalesce(jsonb_agg(r order by at desc), '[]'::jsonb) as j from (
      select e.started_at as at, jsonb_build_object('at', e.started_at, 'kind', e.kind, 'diff', e.difficulty, 'map', e.stats->>'map',
        'side', e.side, 'opponent', e.opponent, 'result', e.result, 'duration_s', e.duration_s,
        'kills', round((e.st->>'killed')::numeric),
        'replay', (select rp.id from public.replays rp where rp.battle = coalesce(e.stats->>'battle', e.id::text) order by rp.created_at limit 1)) as r
      from e order by e.started_at desc limit 20) y
  ), units as (
    select u->>'type' as t, count(*) as n, max(e.stats->'names'->>(u->>'type')) as nm
    from e, jsonb_array_elements(
      (case when jsonb_typeof(e.stats->'log'->'fallen') = 'array' then e.stats->'log'->'fallen' else '[]'::jsonb end) ||
      (case when jsonb_typeof(e.stats->'log'->'alive') = 'array' then e.stats->'log'->'alive' else '[]'::jsonb end)) u
    where u->>'type' is not null
    group by 1 order by 2 desc limit 1
  ), fav as (
    select jsonb_build_object(
      'side', (select jsonb_build_object('v', side, 'n', count(*)) from e group by side order by count(*) desc limit 1),
      'map', (select jsonb_build_object('v', stats->>'map', 'n', count(*)) from e where stats->>'map' is not null group by stats->>'map' order by count(*) desc limit 1),
      'unit', (select jsonb_build_object('v', t, 'name', nm, 'n', n) from units)) as j
  ), runs as (
    select count(*) as n from (
      select result, sum(case when result <> 'win' then 1 else 0 end) over (order by started_at) as g from e) a
    where result = 'win' group by g
  ), facts as (
    select jsonb_build_object(
      'battles', count(*),
      'wins', count(*) filter (where result = 'win'),
      'hard_wins', count(*) filter (where result = 'win' and kind = 'skirmish' and difficulty = 'hard'),
      'online_wins', count(*) filter (where result = 'win' and kind in ('1v1', '2v2', '3v3')),
      'coop_wins', count(*) filter (where result = 'win' and kind = 'coop'),
      'allies_wins', count(*) filter (where result = 'win' and side = 'allies'),
      'soviets_wins', count(*) filter (where result = 'win' and side = 'soviets'),
      'kills', coalesce(round(sum((st->>'killed')::numeric)), 0),
      'fastest_win', min(duration_s) filter (where result = 'win' and duration_s > 0),
      'best_ore', round(max((st->>'harvested')::numeric)),
      'clean_wins', count(*) filter (where result = 'win' and (st->>'bldLost')::numeric = 0),
      'maps_won', count(distinct stats->>'map') filter (where result = 'win'),
      'best_streak', coalesce((select max(n) from runs), 0)) as j
    from e
  ), rating as (
    select jsonb_build_object('rating', r.rating, 'games', r.games, 'wins', r.wins, 'losses', r.losses, 'best', r.best,
      'rank', (select count(*) + 1 from public.ratings o where o.games > 0 and o.rating > r.rating)) as j
    from public.ratings r where r.user_id = auth.uid() and r.games > 0
  )
  select case when auth.uid() is null then null else jsonb_build_object('modes', (select j from modes), 'recent', (select j from recent),
    'fav', (select j from fav), 'facts', (select j from facts), 'rating', (select j from rating)) end;
$$;
grant execute on function public.my_record() to authenticated;
