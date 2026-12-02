-- Saved skirmishes in the player's account (2026-12-02): the autosave and the three save slots (src/save.js) follow a
-- signed-in player to every device. The save itself (gzipped: a line of JSON { meta, cam }, then the frozen G) goes to
-- the private storage bucket `saves` as <user id>/<slot>.rhs; its summary is a row in `saves`, one per user and slot,
-- which the Saved games list reads. Only the owner can read or write either. A deleted or finished save leaves its row
-- with meta { gone: true, gid, at }, so another device holding an older copy of it drops that copy too.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saves', 'saves', false, 52428800, array['application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/octet-stream'];

drop policy if exists saves_own_read on storage.objects;
drop policy if exists saves_own_insert on storage.objects;
drop policy if exists saves_own_update on storage.objects;
drop policy if exists saves_own_delete on storage.objects;
create policy saves_own_read on storage.objects for select to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy saves_own_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'saves' and (storage.foldername(name))[1] = (select auth.uid())::text and name ~ '^[0-9a-f-]{36}/(auto|1|2|3)\.rhs$');
create policy saves_own_update on storage.objects for update to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'saves' and (storage.foldername(name))[1] = (select auth.uid())::text and name ~ '^[0-9a-f-]{36}/(auto|1|2|3)\.rhs$');
create policy saves_own_delete on storage.objects for delete to authenticated
  using (bucket_id = 'saves' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slot text not null check (slot in ('auto', '1', '2', '3')),
  meta jsonb not null check (octet_length(meta::text) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
alter table public.saves enable row level security;
drop policy if exists saves_own on public.saves;
create policy saves_own on public.saves for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.saves from anon;
grant select, insert, update, delete on public.saves to authenticated;
