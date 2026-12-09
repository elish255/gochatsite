-- Welcome notifications reference gochati_users, so only Gochati signups may write them.
-- Other websites sharing this Supabase project must not fail on this trigger.
CREATE OR REPLACE FUNCTION public.gochati_notify_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce(new.raw_user_meta_data->>'site', '') <> 'gochati' THEN
    RETURN new;
  END IF;

  INSERT INTO public.gochati_notifications (user_id, message)
  VALUES (
    new.id,
    'Karibu GoChati. Akaunti yako imefunguliwa na iko tayari kutumia huduma.'
  );
  RETURN new;
END;
$$;
