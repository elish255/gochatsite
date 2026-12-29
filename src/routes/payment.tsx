import { hasActivationAccess } from "@/lib/activation-policy";

import { logoUrl } from "@/lib/gochati-media";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { platform } from "@/integrations/supabase/platform";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SupportButton } from "@/components/gochati/SupportButton";

const PAYMENT_TYPES: readonly string[] = [
  "activation",
  "premium",
  "vip",
  "tax",
];

export const Route = createFileRoute("/payment")({
  validateSearch: (search: Record<string, unknown>) => {
    const requested = search["type"];
    return {
      type:
        typeof requested === "string" && PAYMENT_TYPES.includes(requested)
          ? (requested as PaymentType)
          : null,
    };
  },
  component: PaymentPage,
});

type PaymentType = "activation" | "premium" | "vip" | "tax";

const DEFAULT_AMOUNTS: Partial<Record<PaymentType, number>> = {
  premium: 32000,
  vip: 35500,
  tax: 50000,
};

const tzs = (n: number | null) =>
  n === null ? "..." : `TZS ${n.toLocaleString("en-US")}`;

function getPaymentInfo(type: PaymentType, amount: number | null) {
  if (type === "activation") {
    return {
      title: "Activation Fee",
      description: " Karibu Gochati! Lipa Activation Fee mara moja ili akaunti yako iwe hai, uendelee kuchati bila kikomo na uanze kulipwa kwa kila mazungumzo.",
      amount,
      button: `LIPA SASA — ${tzs(amount)}`,
      success: "Malipo yamefanikiwa. Akaunti yako sasa iko hai, endelea kuchati na kulipwa.",
    };
  }
  if (type === "premium") {
    return {
      title: "Upgrade Premium Account",
      description: ` HONGERA Ili kutoa Pesa zako unatakiwa kubadilisha Account yako kua Premium Lipa Premium Fee ${tzs(amount)} Sasa.`,
      amount,
      button: `LIPA SASA — ${tzs(amount)}`,
      success: "Malipo yamefanikiwa. Akaunti yako imebadilishwa kuwa Premium.",
    };
  }
  if (type === "vip") {
    return {
      title: "Upgrade VIP Account",
      description: ` HONGERA Umefikia Hatua ya Mwisho Kupokea PESA zako, Lipa ${tzs(amount)} kubadilisha akaunti yako kuwa VIP.`,
      amount,
      button: `LIPA SASA — ${tzs(amount)}`,
      success: "Malipo yamefanikiwa. Akaunti yako imebadilishwa kuwa VIP.",
    };
  }
  return {
    title: "VIP Tax Payment",
    description: ` Malipo Yako Yameidhinishwa Na Yatatumwa Kwenye Namba yako Baada ya Kukamilisha Tax Fee. Lipa ${tzs(amount)} mara moja ili kuruhusiwa kupokea withdrawal.`,
    amount,
    button: `LIPA TAX — ${tzs(amount)}`,
    success: "Malipo ya tax yamefanikiwa. Sasa unaweza kuomba withdrawal.",
  };
}

function PaymentPage() {
  const { type: paymentType } = Route.useSearch();

  if (!paymentType) {
    return <AccountAccessRedirect />;
  }

  return <UpgradePaymentPage paymentType={paymentType} />;
}

function AccountAccessRedirect() {
  const nav = useNavigate();

  useEffect(() => {
    let active = true;

    void platform.auth.getSession().then(({ data: { session } }) => {
      if (active) {
        void nav({
          to: session?.user ? "/" : "/register",
          replace: true,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [nav]);

  return (
    <main className="auth-page">
      <p role="status">Inaelekeza kwenye akaunti...</p>
    </main>
  );
}

function UpgradePaymentPage({
  paymentType,
}: {
  paymentType: PaymentType;
}) {
  const [amount, setAmount] = useState<number | null>(null);
  const info = getPaymentInfo(paymentType, amount);

  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [paid, setPaid] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [reference, setReference] = useState("");
  const [providerReference, setProviderReference] = useState("");
  const [pushAlert, setPushAlert] = useState<"warning" | "blocked" | null>(null);
  const [pushBlocked, setPushBlocked] = useState(false);

  const nav = useNavigate();

  useEffect(() => {
    let active = true;
    let priceChannel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const {
        data: { session },
      } = await platform.auth.getSession();
      const user = session?.user ?? null;

      if (!user) {
        if (active) {
          await nav({ to: "/login", replace: true });
        }
        return;
      }

      const { data, error } = await platform
        .from("gochati_users")
        .select(
          "account_status,activation_paid,balance,is_premium,is_vip,vip_tax_paid,vip_amount_override,payment_blocked,payments_enabled"
        )
        .eq("id", user.id)
        .maybeSingle();

      const { data: priceRow } = await platform
        .from("gochati_payment_prices")
        .select("amount")
        .eq("purpose", paymentType)
        .maybeSingle();

      if (!active) return;

      const override =
        paymentType === "vip" ? Number(data?.vip_amount_override) : 0;
      const globalPrice = Number(priceRow?.amount);
      if (override > 0) setAmount(override);
      else if (globalPrice > 0) setAmount(globalPrice);
      else if (paymentType !== "activation") setAmount(DEFAULT_AMOUNTS[paymentType] ?? null);

      if ((paymentType === "vip" && !(override > 0)) || paymentType === "activation") {
        priceChannel = supabase
          .channel(`gochati-${paymentType}-payment-price`)
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "gochati_payment_prices",
              filter: `purpose=eq.${paymentType}`,
            },
            (payload) => {
              const nextAmount = Number(payload.new["amount"]);
              if (
                active &&
                Number.isInteger(nextAmount) &&
                nextAmount >= 100 &&
                nextAmount <= 10_000_000
              ) {
                setAmount(nextAmount);
              }
            },
          )
          .subscribe();
      }

      if (error || !data) {
        setBlocked(true);
        setNotice(
          error?.message || "Taarifa za akaunti hazijapatikana."
        );
        return;
      }

      if (data.payments_enabled === false) {
        setBlocked(true);
        setNotice("Malipo na activation zimezimwa kwa akaunti yako. Wasiliana na huduma kwa wateja.");
        return;
      }

      if (
        data.account_status === "deactivated" ||
        data.account_status === "banned"
      ) {
        setBlocked(true);
        setNotice(
          "Akaunti yako imesimamishwa. Wasiliana na huduma kwa wateja."
        );
        return;
      }

      if (data.payment_blocked) {
        setPushBlocked(true);
        setPushAlert("blocked");
      }

      const balance = Number(data.balance || 0);

      const activationComplete = hasActivationAccess(data);

      if (paymentType === "activation") {
        if (data.activation_fee_enabled === false) {
          await nav({ to: "/", replace: true });
          return;
        }
        if (activationComplete) {
          setPaid(true);
          setNotice("Akaunti yako tayari iko hai.");
        }
        return;
      }

      if (!activationComplete) {
        window.location.replace("/payment?type=activation");
        return;
      }

      if (paymentType === "premium") {
        if (data.is_premium || data.is_vip) {
          setPaid(true);
          setNotice("Akaunti yako tayari ni Premium au VIP.");
          return;
        }

        if (balance < 100000) {
          setBlocked(true);
          setNotice(
            "Unahitaji balance ya angalau TZS 100,000 kabla ya kujiunga na Premium."
          );
        }
      }

      if (paymentType === "vip") {
        if (data.is_vip) {
          setPaid(true);
          setNotice("Akaunti yako tayari ni VIP.");
          return;
        }

        if (!data.is_premium) {
          setBlocked(true);
          setNotice(
            "Unahitaji kuwa Premium kwanza kabla ya kujiunga na VIP."
          );
          return;
        }

        if (balance < 300000) {
          setBlocked(true);
          setNotice(
            "Unahitaji balance ya angalau TZS 300,000 kabla ya kujiunga na VIP."
          );
        }
      }

      if (paymentType === "tax") {
        if (!data.is_vip) {
          setBlocked(true);
          setNotice(
            "Malipo ya tax yanapatikana kwa wanachama wa VIP pekee."
          );
          return;
        }

        if (data.vip_tax_paid) {
          setPaid(true);
          setNotice(
            "Tayari umelipa tax. Huhitaji kulipa tena."
          );
        }
      }
    })();

    return () => {
      active = false;
      if (priceChannel) void supabase.removeChannel(priceChannel);
    };
  }, [nav, paymentType]);

  async function getAuthorizationHeaders() {
    const {
      data: { session },
      error,
    } = await platform.auth.getSession();

    if (error || !session?.access_token) {
      throw new Error(
        "Session imeisha. Ingia tena kwenye akaunti yako."
      );
    }

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    };
  }

  async function checkPaymentStatus(paymentReference: string) {
    const headers = await getAuthorizationHeaders();

    const response = await fetch("/api/gochati-payment", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "status",
        reference: paymentReference,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data?.message ||
          "Imeshindikana kuangalia hali ya malipo."
      );
    }

    return String(data?.payment_status || "pending").toLowerCase();
  }

  function showSuccess() {
    setPaid(true);
    setNotice(info.success);

    window.setTimeout(() => {
      window.location.href = "/";
    }, 1200);
  }

  async function checkExistingPayment() {
    if (!reference) return;

    setBusy(true);
    setNotice("Tunakagua hali ya malipo...");

    try {
      const status = await checkPaymentStatus(reference);

      if (status === "success") {
        showSuccess();
      } else if (
        [
          "cancelled",
          "user_cancelled",
          "rejected",
          "failed",
          "expired",
        ].includes(status)
      ) {
        setNotice(
          "Malipo hayajakamilika. Unaweza kuanzisha ombi jipya."
        );
      } else {
        setNotice(
          "Bado tunasubiri uthibitisho wa malipo. Tafadhali subiri kidogo kisha angalia tena."
        );
      }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuangalia malipo."
      );
    } finally {
      setBusy(false);
    }
  }

  async function startPayment() {
    if (info.amount === null) return;

    if (pushBlocked) {
      setPushAlert("blocked");
      return;
    }

    setBusy(true);
    setNotice("");
    setProviderReference("");

    try {
      const normalized = phone
        .replace(/\D/g, "")
        .replace(/^0/, "255");

      if (!/^255[0-9]{9}$/.test(normalized)) {
        throw new Error(
          "Weka namba sahihi ya simu ya Tanzania."
        );
      }

      const headers = await getAuthorizationHeaders();

      const response = await fetch("/api/gochati-payment", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "create",
          phone: normalized,
          amount: info.amount,
          purpose: paymentType,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (data?.code === "payment_blocked") {
        setPushBlocked(true);
        setPushAlert("blocked");
        return;
      }

      if (data?.code === "payment_warning") {
        setPushAlert("warning");
        return;
      }

      if (!response.ok) {
        throw new Error(
          data?.message ||
            "Ombi la malipo halijaanza. Jaribu tena."
        );
      }

      if (!data?.reference) {
        throw new Error(
          data?.message ||
            "Namba ya malipo haijapatikana."
        );
      }

      setReference(data.reference);
      if (typeof data.payment_ref === "string") {
        setProviderReference(data.payment_ref);
      }

      setNotice(
        "Ombi limetumwa kwenye simu yako. Thibitisha malipo kwenye simu; tunakagua hali ya malipo..."
      );

      for (let i = 0; i < 24; i++) {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 5000)
        );

        try {
          const status = await checkPaymentStatus(
            data.reference
          );

          if (status === "success") {
            showSuccess();
            return;
          }

          if (
            [
              "cancelled",
              "user_cancelled",
              "rejected",
              "failed",
              "expired",
            ].includes(status)
          ) {
            setNotice(
              "Malipo hayajakamilika. Unaweza kuanzisha ombi jipya."
            );
            return;
          }
        } catch {
          // Endelea kusubiri uthibitisho.
        }
      }

      setNotice(
        "Bado tunasubiri uthibitisho. Usilipe tena; tumia kitufe cha Angalia hali ya malipo baada ya muda."
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuanzisha malipo."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-content">
        <img
          src={logoUrl}
          alt="Gochati"
          width={64}
          height={64}
          className="mx-auto mb-4 rounded-2xl"
        />

        <h1>{info.title}</h1>

        {(paymentType === "activation" ||
          paymentType === "premium" ||
          paymentType === "vip") && (
          <p
            className="my-3 text-center text-4xl font-extrabold tracking-tight text-primary"
            aria-label={`Kiasi cha ${paymentType}: ${tzs(info.amount)}`}
          >
            {tzs(info.amount)}
          </p>
        )}

        <p className="auth-subtitle">
          {info.description}
        </p>

        {blocked ? (
          <p className="auth-error" role="alert">
            {notice}
          </p>
        ) : paid ? (
          <>
            <p className="auth-message" role="status">
              {notice}
            </p>

            <Button
              className="auth-submit"
              onClick={() =>
                nav({ to: "/", replace: true })
              }
            >
              Endelea
            </Button>
          </>
        ) : (
          <>
            {paymentType !== "activation" && (
              <p className="mb-4 text-sm font-semibold leading-relaxed text-destructive" role="note">
                Hakikisha Namba uliyoweka Ina Salio la kutosha kabla ya kugusa LIPA Sasa
              </p>
            )}

            <label className="auth-field">
              <span>Namba ya simu ya malipo</span>

              <div className="auth-input">
                <input
                  value={phone}
                  onChange={(event) =>
                    setPhone(event.target.value)
                  }
                  type="tel"
                  placeholder="0712345678"
                  required
                  disabled={busy}
                />
              </div>
            </label>

            <Button
              className="auth-submit"
              disabled={busy || info.amount === null}
              onClick={startPayment}
            >
              {busy ? "Inatuma ombi..." : info.button}
            </Button>

            {reference && (
              <Button
                variant="outline"
                className="auth-submit"
                disabled={busy}
                onClick={checkExistingPayment}
              >
                Angalia hali ya malipo
              </Button>
            )}

            <p className="auth-message" role="status">
              {notice}
            </p>
            {providerReference && (
              <p className="auth-message" role="note">
                Reference ya SettloPay: <strong>{providerReference}</strong> · GOCHATI
              </p>
            )}
          </>
        )}
      </section>

      <Dialog
        open={pushAlert !== null}
        onOpenChange={(open) => {
          if (!open) setPushAlert(null);
        }}
      >
        <DialogContent
          role="alertdialog"
          className="max-w-sm rounded-3xl text-center"
        >
          <DialogTitle className="text-center text-2xl font-extrabold text-destructive">
            {pushAlert === "blocked" ? "AKAUNTI IMEZUIWA" : "ONYO"}
          </DialogTitle>
          <DialogDescription className="text-base font-semibold leading-relaxed text-destructive">
            {pushAlert === "blocked"
              ? "Account yako imezuiwa, Mtafute mtoa huduma kwa Msaada."
              : "Umepush zaidi ya Mara Mbili bila Kulipia, Account Yako itasimamishwa Ikiwa utagusa Lipa sasa na Hutakamilisha Malipo"}
          </DialogDescription>
          {pushAlert === "blocked" ? (
            <div className="flex justify-center">
              <SupportButton />
            </div>
          ) : (
            <Button onClick={() => setPushAlert(null)}>Nimeelewa</Button>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
