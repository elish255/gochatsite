import { useEffect, useState } from "react";
import { platform } from "@/integrations/supabase/platform";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

type PaymentProvider = "splashpay" | "dalipay" | "noripesa" | "settlopay";

const PROVIDERS: PaymentProvider[] = ["splashpay", "dalipay", "noripesa", "settlopay"];

const PROVIDER_LABELS: Record<PaymentProvider, string> = {
  splashpay: "SplashPay",
  dalipay: "Dalipay",
  noripesa: "Noripesa",
  settlopay: "SettloPay",
};

export function AdminPaymentProvider() {
  const [provider, setProvider] = useState<PaymentProvider | null>(null);
  const [pending, setPending] = useState<PaymentProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    void platform
      .from("gochati_payment_provider_settings")
      .select("active_provider")
      .single()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error || !data)
          setMessage("Imeshindwa kupakia provider ya malipo. Jaribu kupakia ukurasa upya.");
        else setProvider(data.active_provider as PaymentProvider);
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function save() {
    if (!pending || busy) return;
    setBusy(true);
    setMessage("");
    const { data, error } = await platform
      .from("gochati_payment_provider_settings")
      .update({ active_provider: pending })
      .select("active_provider")
      .single();
    setBusy(false);
    setPending(null);
    if (error || !data) {
      setMessage(
        "Imeshindwa kuhifadhi. Provider haijabadilishwa; pakia ukurasa upya kuthibitisha.",
      );
      return;
    }
    const saved = data.active_provider as PaymentProvider;
    setProvider(saved);
    setMessage(`Malipo mapya sasa yatapitia ${PROVIDER_LABELS[saved]}.`);
  }

  return (
    <section className="card-soft mt-4 space-y-3 p-4" aria-label="Provider ya malipo">
      <h2 className="text-xl font-bold">Provider ya malipo</h2>
      <p>
        Hali ya sasa: <strong>{provider ? PROVIDER_LABELS[provider] : "Haijathibitishwa"}</strong>
      </p>
      <p className="text-sm text-muted-foreground">
        Malipo mapya yatapitia provider utakayochagua. Malipo yaliyoanza awali yataendelea
        kuthibitishwa kwa provider yake ya awali.
      </p>
      <div className="flex flex-wrap gap-2">
        {PROVIDERS.map((option) => {
          const isActive = provider === option;
          return (
            <Button
              key={option}
              variant={isActive ? "default" : "outline"}
              aria-pressed={isActive}
              disabled={provider === null || busy || isActive}
              onClick={() => setPending(option)}
            >
              {isActive
                ? `${PROVIDER_LABELS[option]} (inatumika)`
                : `Tumia ${PROVIDER_LABELS[option]}`}
            </Button>
          );
        })}
      </div>
      {message && <p role="status">{message}</p>}
      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending ? `Badilisha provider kuwa ${PROVIDER_LABELS[pending]}?` : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending === "settlopay"
                ? "SettloPay haina sandbox. Malipo yote yatatumwa kwa mtandao halisi na yanaweza kutoza fedha halisi. Thibitisha kuwa akaunti na ufunguo wa SettloPay viko tayari kabla ya kuendelea."
                : pending
                  ? `Malipo mapya yote yatatumwa kupitia ${PROVIDER_LABELS[pending]}. Malipo yaliyoanza awali hayabadilishwi.`
                  : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Ghairi</AlertDialogCancel>
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? "Inahifadhi..." : "Thibitisha"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
