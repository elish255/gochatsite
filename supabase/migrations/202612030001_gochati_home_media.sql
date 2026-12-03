begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gochati-home-media',
  'gochati-home-media',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.gochati_home_media (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('image', 'video')),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.gochati_home_media enable row level security;
revoke all on public.gochati_home_media from anon, authenticated;
grant select on public.gochati_home_media to anon, authenticated;
grant select, insert, update, delete on public.gochati_home_media to service_role;

drop policy if exists "Public can read GoChat home media" on public.gochati_home_media;
create policy "Public can read GoChat home media"
  on public.gochati_home_media
  for select to anon, authenticated
  using (true);

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'gochati_home_media'
  ) then
    execute 'alter publication supabase_realtime add table public.gochati_home_media';
  end if;
end;
$$;

commit;
