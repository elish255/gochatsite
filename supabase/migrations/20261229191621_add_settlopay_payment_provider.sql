begin;

alter table public.gochati_payment_provider_settings
  drop constraint if exists gochati_payment_provider_settings_active_provider_check;

alter table public.gochati_payment_provider_settings
  add constraint gochati_payment_provider_settings_active_provider_check
  check (active_provider in ('splashpay', 'dalipay', 'noripesa', 'settlopay'));

alter table public.gochati_payments
  drop constraint if exists gochati_payments_provider_check;

alter table public.gochati_payments
  add constraint gochati_payments_provider_check
  check (provider in ('splashpay', 'dalipay', 'noripesa', 'settlopay'));

commit;
