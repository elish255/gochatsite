import { useEffect } from "react";
import useSWR from "swr";
import { supabase } from "@/integrations/supabase/client";
import { platform } from "@/integrations/supabase/platform";

const ACTIVATION_FEE_KEY = "gochati-activation-fee";

async function fetchActivationFee() {
  const { data, error } = await platform
    .from("gochati_payment_prices")
    .select("amount")
    .eq("purpose", "activation")
    .maybeSingle();

  if (error) throw error;

  const amount = Number(data?.amount);
  return Number.isInteger(amount) && amount > 0 ? amount : undefined;
}

export function useActivationFee(enabled = true) {
  const { data, mutate } = useSWR(enabled ? ACTIVATION_FEE_KEY : null, fetchActivationFee, {
    revalidateOnMount: true,
  });

  useEffect(() => {
    if (!enabled || typeof supabase.channel !== "function") return;

    const channel = supabase
      .channel("gochati-activation-payment-price")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "gochati_payment_prices",
          filter: "purpose=eq.activation",
        },
        (payload) => {
          const amount = Number(payload.new["amount"]);
          if (Number.isInteger(amount) && amount > 0) void mutate(amount, false);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, mutate]);

  return data;
}
