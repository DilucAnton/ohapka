begin;

create table public.ohapka_entries (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 128),
  text_body text not null default '' check (char_length(text_body) <= 16000),
  link text check (link is null or link ~ '^https?://'),
  space_id text not null default 'inbox',
  attachment_name text,
  attachment_path text,
  pinned boolean not null default false,
  captured_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (owner_id,id),
  check (attachment_path is null or split_part(attachment_path,'/',1)=owner_id::text)
);
create index ohapka_entries_changed on public.ohapka_entries (owner_id, changed_at, id);
create table public.ohapka_spaces (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 128),
  name text not null check (char_length(name) between 1 and 35),
  changed_at timestamptz not null default now(),
  primary key(owner_id,id)
);
create function public.ohapka_set_changed() returns trigger
language plpgsql set search_path = '' as $$begin new.changed_at=now(); return new; end$$;
create trigger ohapka_entries_set_changed before insert or update on public.ohapka_entries
  for each row execute function public.ohapka_set_changed();
create trigger ohapka_spaces_set_changed before insert or update on public.ohapka_spaces
  for each row execute function public.ohapka_set_changed();

alter table public.ohapka_entries enable row level security;
alter table public.ohapka_spaces enable row level security;
revoke all on public.ohapka_entries,public.ohapka_spaces from anon, authenticated;
grant select,insert,update on public.ohapka_entries,public.ohapka_spaces to authenticated;
create policy ohapka_own_entries on public.ohapka_entries for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create policy ohapka_own_spaces on public.ohapka_spaces for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

insert into storage.buckets(id,name,public,file_size_limit)
  values ('ohapka-attachments','ohapka-attachments',false,20971520);
create policy ohapka_own_attachments on storage.objects for all to authenticated
  using (bucket_id='ohapka-attachments' and (storage.foldername(name))[1]=(select auth.uid())::text)
  with check (bucket_id='ohapka-attachments' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Readiness only: no table lookup, writes or private information.
create function public.ohapka_health() returns boolean
  language sql stable security invoker set search_path = '' as $$select true$$;
revoke all on function public.ohapka_health() from public;
grant execute on function public.ohapka_health() to anon,authenticated;
commit;
