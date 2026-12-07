create table if not exists public.gochati_payment_provider_settings (
  id boolean primary key default true check (id),
  active_provider text not null default 'splashpay' check (active_provider in ('splashpay', 'dalipay')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.gochati_payment_provider_settings (id, active_provider)
values (true, 'splashpay')
on conflict (id) do nothing;

alter table public.gochati_payment_provider_settings enable row level security;

alter table public.gochati_payments
  add column if not exists provider text not null default 'splashpay'
  check (provider in ('splashpay', 'dalipay'));
