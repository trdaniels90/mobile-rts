-- Red Horizon player settings: the computer key bindings (src/keys.js, Options → Controls), kept in the account so a
-- player's keys follow them to another computer. Run after profiles.sql. Safe to run again.
--
-- NOT YET APPLIED (2026-12-03): for the owner to review before it goes on the project (yorrgemlhoxbxvyvzcwe). Until it is
-- applied, keys.js finds no my_settings function, says the account could not be reached and keeps the keys on the computer.
--
-- One row per account, separate from profiles (a profile needs a commander name; keys can be saved before one is chosen).
-- What a signed-in player may do, only through the two functions below and only for their own account: read their keys,
-- and save them. Nobody can read anyone else's settings; nothing is readable signed out. Deleting the account deletes the
-- row (on delete cascade).
--
-- Newest edit wins: keybinds_at is the time of the edit on the player's computer (ms since 1970). set_keybinds stores a
-- save only if it is newer than the one kept, and returns what is kept either way, so a computer with older keys takes
-- the account's.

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

-- The signed-in player's keys: [] when nothing is kept yet or signed out.
create or replace function public.my_settings()
returns table (keybinds jsonb, keybinds_at bigint)
language sql stable security definer set search_path = '' as $$
  select s.keybinds, s.keybinds_at from public.player_settings s where s.user_id = auth.uid();
$$;

-- Save the signed-in player's keys if this edit is newer than the kept one. p_binds: { action id: [key, alternate] },
-- only the actions changed from their defaults (at most 64 of them, keys up to 16 characters). Returns { binds, at }:
-- what the account keeps after the call (null when signed out or the save is malformed).
create or replace function public.set_keybinds(p_binds jsonb, p_at bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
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
  insert into public.player_settings as s (user_id, keybinds, keybinds_at, updated_at)
  values (auth.uid(), p_binds, p_at, now())
  on conflict (user_id) do update set keybinds = excluded.keybinds, keybinds_at = excluded.keybinds_at, updated_at = now()
    where s.keybinds_at < excluded.keybinds_at;
  select * into kept from public.player_settings where user_id = auth.uid();
  return jsonb_build_object('binds', kept.keybinds, 'at', kept.keybinds_at);
end;
$$;

revoke all on function public.my_settings() from public, anon;
revoke all on function public.set_keybinds(jsonb, bigint) from public, anon;
grant execute on function public.my_settings() to authenticated;
grant execute on function public.set_keybinds(jsonb, bigint) to authenticated;
