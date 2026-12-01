begin;

create table if not exists public.gochati_payment_prices (
  purpose text primary key check (purpose in ('activation', 'premium', 'vip', 'tax')),
  amount integer not null check (amount between 100 and 10000000),
  updated_at timestamptz not null default now()
);

alter table public.gochati_payment_prices enable row level security;
revoke all on public.gochati_payment_prices from anon, authenticated;
grant select on public.gochati_payment_prices to anon, authenticated;
grant select, insert, update, delete on public.gochati_payment_prices to service_role;

drop policy if exists "Public can read GoChat payment prices" on public.gochati_payment_prices;
create policy "Public can read GoChat payment prices"
  on public.gochati_payment_prices
  for select to anon, authenticated
  using (true);

insert into public.gochati_payment_prices (purpose, amount)
values
  ('activation', 16000),
  ('premium', 32000),
  ('vip', 35500),
  ('tax', 50000)
on conflict (purpose) do nothing;

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'gochati_payment_prices'
  ) then
    execute 'alter publication supabase_realtime add table public.gochati_payment_prices';
  end if;
end;
$$;

commit;
