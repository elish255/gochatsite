begin;

drop policy if exists gochati_payment_provider_admin_read
  on public.gochati_payment_provider_settings;
drop policy if exists gochati_payment_provider_admin_update
  on public.gochati_payment_provider_settings;

create policy gochati_payment_provider_admin_read
  on public.gochati_payment_provider_settings
  for select to authenticated
  using (public.gochati_is_admin());

create policy gochati_payment_provider_admin_update
  on public.gochati_payment_provider_settings
  for update to authenticated
  using (public.gochati_is_admin())
  with check (public.gochati_is_admin());

commit;
