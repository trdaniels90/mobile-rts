-- Red Horizon player settings: the computer key bindings (src/keys.js, Options → Controls), kept in the account so a
-- player's keys follow them to another computer. Run after profiles.sql. Safe to run again.
--
-- NOT YET APPLIED (2026-12-03; revised 2026-12-04: server clock, future-dated rows): for the owner to review before it goes on the project (yorrgemlhoxbxvyvzcwe). Until it is
-- applied, keys.js finds no my_settings function, says the account could not be reached and keeps the keys on the computer.
--
-- One row per account, separate from profiles (a profile needs a commander name; keys can be saved before one is chosen).
-- What a signed-in player may do, only through the two functions below and only for their own account: read their keys,
-- and save them. Nobody can read anyone else's settings; nothing is readable signed out. Deleting the account deletes the
-- row (on delete cascade).
--
-- Newest edit wins, on the server's clock: keybinds_at is when the kept edit was made (ms since 1970). A computer stamps an
-- edit with its own clock corrected by the `now` these functions return, and set_keybinds never takes a stamp later than
-- its own now, so a computer whose clock runs fast cannot block later edits from the others. A row stamped in the future
-- (written before that rule) cannot be trusted: it counts as made when the server wrote it (updated_at), is set back to
-- that on the next save, and loses to any edit made since. set_keybinds keeps a save only if it is newer than the kept one and returns
-- what is kept either way (with saved: true or false), so a computer with older keys takes the account's.

create table if not exists public.player_settings (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  keybinds     jsonb not null default '{}'::jsonb,
  keybinds_at  bigint not null default 0,
  updated_at   timestamptz not null default now(),
  constraint keybinds_object check (jsonb_typeof(keybinds) = 'object'),
  constraint keybinds_size check (pg_column_size(keybinds) <= 4096)
);
alter table public.player_settings enable row level security;
revoke all on public.player_settings from anon, authenticated;

-- The signed-in player's keys: { binds, at, now } (binds null when nothing is kept yet); null when signed out.
-- at is never later than now (a future-dated row: when it was written). (Returned jsonb since 2026-12-04; dropped first because the return type changed.)
drop function if exists public.my_settings();
create function public.my_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  s public.player_settings;
begin
  if auth.uid() is null then return null; end if;
  select * into s from public.player_settings where user_id = auth.uid();
  return jsonb_build_object('binds', s.keybinds, 'now', now_ms, 'at', coalesce(case when s.keybinds_at > now_ms   -- (future-dated: when it was written)
    then floor(extract(epoch from s.updated_at) * 1000)::bigint else s.keybinds_at end, 0));
end;
$$;

-- Save the signed-in player's keys if this edit is newer than the kept one. p_binds: { action id: [key, alternate] },
-- only the actions changed from their defaults (at most 64 of them, keys up to 16 characters); p_at: when the edit was
-- made (server clock as the computer reckons it; a later one counts as now). Returns { binds, at, now, saved }: what the
-- account keeps after the call, and whether this save was kept (null when signed out or the save is malformed).
create or replace function public.set_keybinds(p_binds jsonb, p_at bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  at_ms bigint;
  did boolean;
  kept public.player_settings;
begin
  if auth.uid() is null then return null; end if;
  if p_binds is null or jsonb_typeof(p_binds) <> 'object' or p_at is null or p_at <= 0
     or pg_column_size(p_binds) > 4096
     or (select count(*) from jsonb_object_keys(p_binds)) > 64
     or exists (select 1 from jsonb_each(p_binds) e
                where jsonb_typeof(e.value) <> 'array' or jsonb_array_length(e.value) > 2
                   or exists (select 1 from jsonb_array_elements(e.value) k where jsonb_typeof(k) <> 'string' or char_length(k #>> '{}') > 16))
  then return null; end if;
  at_ms := least(p_at, now_ms);   -- (no edit stamped later than now)
  update public.player_settings set keybinds_at = least(floor(extract(epoch from updated_at) * 1000)::bigint, now_ms)
    where user_id = auth.uid() and keybinds_at > now_ms;   -- (a future-dated row: back to when it was written)
  insert into public.player_settings as s (user_id, keybinds, keybinds_at, updated_at)
  values (auth.uid(), p_binds, at_ms, now())
  on conflict (user_id) do update set keybinds = excluded.keybinds, keybinds_at = excluded.keybinds_at, updated_at = now()
    where s.keybinds_at < excluded.keybinds_at
  returning true into did;
  select * into kept from public.player_settings where user_id = auth.uid();
  return jsonb_build_object('binds', kept.keybinds, 'at', kept.keybinds_at, 'now', now_ms, 'saved', coalesce(did, false));
end;
$$;

revoke all on function public.my_settings() from public, anon;
revoke all on function public.set_keybinds(jsonb, bigint) from public, anon;
grant execute on function public.my_settings() to authenticated;
grant execute on function public.set_keybinds(jsonb, bigint) to authenticated;
