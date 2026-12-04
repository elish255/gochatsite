import useSWR from "swr";
import { platform } from "@/integrations/supabase/platform";

export const DEFAULT_ACTIVATION_FEE = 16000;

const ACTIVATION_FEE_KEY = "gochati-activation-fee";

async function fetchActivationFee() {
  const { data, error } = await platform
    .from("gochati_payment_prices")
    .select("amount")
    .eq("purpose", "activation")
    .maybeSingle();

  if (error) throw error;

  const amount = Number(data?.amount);
  return amount > 0 ? amount : DEFAULT_ACTIVATION_FEE;
}

export function useActivationFee() {
  const { data } = useSWR(ACTIVATION_FEE_KEY, fetchActivationFee, {
    fallbackData: DEFAULT_ACTIVATION_FEE,
  });

  return data ?? DEFAULT_ACTIVATION_FEE;
}
