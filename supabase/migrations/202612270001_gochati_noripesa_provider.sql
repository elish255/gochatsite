begin;

alter table public.gochati_payment_provider_settings
  drop constraint if exists gochati_payment_provider_settings_active_provider_check;

alter table public.gochati_payment_provider_settings
  add constraint gochati_payment_provider_settings_active_provider_check
  check (active_provider in ('splashpay', 'dalipay', 'noripesa'));

alter table public.gochati_payments
  drop constraint if exists gochati_payments_provider_check;

alter table public.gochati_payments
  add constraint gochati_payments_provider_check
  check (provider in ('splashpay', 'dalipay', 'noripesa'));

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'gochati_payment_provider_settings'
      and policyname = 'gochati_payment_provider_admin_read'
  ) then
    create policy gochati_payment_provider_admin_read
      on public.gochati_payment_provider_settings
      for select to authenticated
      using (exists (
        select 1 from public.gochati_admins a where a.user_id = auth.uid()
      ));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'gochati_payment_provider_settings'
      and policyname = 'gochati_payment_provider_admin_update'
  ) then
    create policy gochati_payment_provider_admin_update
      on public.gochati_payment_provider_settings
      for update to authenticated
      using (exists (
        select 1 from public.gochati_admins a where a.user_id = auth.uid()
      ))
      with check (exists (
        select 1 from public.gochati_admins a where a.user_id = auth.uid()
      ));
  end if;
end $$;

commit;
