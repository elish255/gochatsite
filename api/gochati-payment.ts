import { activationFeeEnabled } from "../src/lib/server/activation-policy.js";
import { hasActivationAccess } from "../src/lib/activation-policy.js";

import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import webpush from "web-push";

const BASE_URL = "https://api.splashpay.co.tz/api/v1";
const DALIPAY_BASE_URL = "https://app.dalipay.co.tz/api/v1/collections";

// Keyed by the two digits after the 255 country code.
const DALIPAY_PROVIDER_BY_PREFIX: Record<string, string> = {
  "74": "Mpesa",
  "75": "Mpesa",
  "76": "Mpesa",
  "71": "Tigo",
  "65": "Tigo",
  "67": "Tigo",
  "68": "Airtel",
  "69": "Airtel",
  "78": "Airtel",
  "61": "Halopesa",
  "62": "Halopesa",
};

const dalipayNetworkFor = (phone: string) =>
  DALIPAY_PROVIDER_BY_PREFIX[phone.slice(3, 5)] || null;

async function activePaymentProvider(admin: any): Promise<"splashpay" | "dalipay" | "noripesa" | "settlopay"> {
  const { data, error } = await admin
    .from("gochati_payment_provider_settings")
    .select("active_provider")
    .eq("id", true)
    .maybeSingle();
  if (error) throw error;
  if (
    data?.active_provider === "dalipay" ||
    data?.active_provider === "noripesa" ||
    data?.active_provider === "settlopay"
  ) {
    return data.active_provider;
  }
  return "splashpay";
}

const send = (
  res: any,
  status: number,
  body: Record<string, unknown>
) => res.status(status).json(body);

const normalizeStatus = (value: unknown) =>
  String(value || "pending").toLowerCase();

const normalizeSettloStatus = (value: unknown) => {
  switch (String(value || "").toUpperCase()) {
    case "SUCCEEDED":
      return "success";
    case "FAILED":
    case "EXPIRED":
    case "CANCELLED":
    case "BLOCKED":
    case "CHARGEBACK_LOST":
      return "failed";
    default:
      return "processing";
  }
};

const isSettloPaymentId = (value: unknown): value is string =>
  typeof value === "string" && /^pi_[A-Za-z0-9]+$/.test(value);

const matchesSettloPayment = (
  result: any,
  payment: any,
  expectedId: string,
  expectedReference: string,
) =>
  result?.id === expectedId &&
  result?.merchant_reference === expectedReference &&
  Number(result?.amount?.value) === Number(payment.amount) &&
  String(result?.amount?.currency || "").toUpperCase() === "TZS" &&
  result?.method === "mobile_money";

async function sendAdminPush(admin: any, title: string, body: string) {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  const subject = process.env["VAPID_SUBJECT"];
  if (!publicKey || !privateKey || !subject) return;
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    const { data: subscriptions, error } = await admin
      .from("gochati_push_subscriptions")
      .select("id,subscription");
    if (error || !subscriptions?.length) return;
    const payload = JSON.stringify({ title, body, url: "/admin", icon: "/icon-192.png" });
    await Promise.all(subscriptions.map(async (item: any) => {
      try {
        await webpush.sendNotification(item.subscription, payload);
      } catch (error: any) {
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await admin.from("gochati_push_subscriptions").delete().eq("id", item.id);
        }
      }
    }));
  } catch (error) {
    console.error("Could not send admin payment push", error);
  }
}

const PAYMENT_AMOUNTS: Record<string, number> = {
  premium: 32000,
  vip: 35500,
  tax: 50000,
};

async function applySuccessfulPayment(
  admin: any,
  payment: any,
  providerReference?: string | null
) {
  const { error: paymentUpdateError } = await admin
    .from("gochati_payments")
    .update({
      status: "success",
      provider_reference: providerReference || null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", payment.id);

  if (paymentUpdateError) throw paymentUpdateError;

  const now = new Date().toISOString();
  const purpose = String(payment.purpose || "");

  let changes: Record<string, unknown>;

  if (purpose === "activation") {
    changes = {
      activation_paid: true,
      account_status: "active",
      updated_at: now,
    };
  } else if (purpose === "premium") {
    changes = {
      is_premium: true,
      updated_at: now,
    };
  } else if (purpose === "vip") {
    changes = {
      is_premium: true,
      is_vip: true,
      updated_at: now,
    };
  } else if (purpose === "tax") {
    changes = {
      vip_tax_paid: true,
      updated_at: now,
    };
  } else {
    throw new Error("Invalid payment purpose");
  }

  changes["payment_push_attempts"] = 0;

  const { error } = await admin
    .from("gochati_users")
    .update(changes)
    .eq("id", payment.user_id);

  if (error) throw error;
}

async function syncPaymentStatus(
  admin: any,
  payment: any,
  providerData: any
) {
  const result = providerData?.data || providerData;
  const status = normalizeStatus(result?.status);

  const providerReference =
    result?.provider_reference ||
    result?.transaction_reference ||
    result?.transaction_id ||
    result?.id ||
    null;

  if (status === "success") {
    await applySuccessfulPayment(
      admin,
      payment,
      providerReference
    );
  } else {
    const { error } = await admin
      .from("gochati_payments")
      .update({
        status,
        provider_reference: providerReference,
      })
      .eq("id", payment.id);

    if (error) throw error;
  }

  return status;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return send(res, 405, {
      message: "Method not allowed.",
    });
  }

  try {
    const supabaseUrl =
      process.env["SUPABASE_URL"] ||
      process.env["VITE_SUPABASE_URL"];

    const anonKey =
      process.env["SUPABASE_PUBLISHABLE_KEY"] ||
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
      process.env["SUPABASE_ANON_KEY"] ||
      process.env["VITE_SUPABASE_ANON_KEY"];

    const serviceKey =
      process.env["SUPABASE_SERVICE_ROLE_KEY"];

    const apiKey = process.env["SPLASHPAY_API_KEY"];
    const apiSecret = process.env["SPLASHPAY_API_SECRET"];
    const dalipayPublicKey = process.env["DALIPAY_PUBLIC_KEY"];
    const dalipaySecretKey = process.env["DALIPAY_SECRET_KEY"];
    const noripesaApiKey = process.env["NORIPESA_API_KEY"];
    const settloPaySecretKey = process.env["SETTLOPAY_SECRET_KEY"];

    if (!supabaseUrl || !anonKey || !serviceKey) {
      console.error("Missing server payment configuration");

      return send(res, 500, {
        message:
          "Huduma ya malipo haijawekwa sawa. Tafadhali wasiliana na huduma kwa wateja.",
      });
    }

    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";

    if (!token) {
      return send(res, 401, {
        message: "Tafadhali ingia kwenye akaunti yako.",
      });
    }

    // Validate the caller's JWT using the server-side privileged client.
    // This avoids false 401 responses caused by a mismatched browser/anon key.
    const admin = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const { data: userResult, error: authError } =
      await admin.auth.getUser(token);

    if (authError || !userResult.user) {
      console.error("Gochati payment token validation failed", authError?.message);
      return send(res, 401, {
        message: "Session imeisha au token si sahihi. Tafadhali toka kisha ingia tena.",
      });
    }

    const user = userResult.user;

    const { data: adminRecord, error: adminLookupError } = await admin
      .from("gochati_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (adminLookupError) throw adminLookupError;
    const isAdmin = !!adminRecord;

    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body)
        : req.body || {};

    // CREATE PAYMENT
    if (body.action === "create") {
      const phone = String(body.phone || "").replace(/\D/g, "");
      const purpose = String(body.purpose || "");
      const amount = Number(body.amount);

      if (!/^255[0-9]{9}$/.test(phone)) {
        return send(res, 400, {
          message: "Weka namba sahihi ya simu ya Tanzania.",
        });
      }

      if (!["activation", "premium", "vip", "tax"].includes(purpose)) {
        return send(res, 400, {
          message: "Kiasi cha malipo si sahihi.",
        });
      }

      const { data: profile, error: profileError } =
        await admin
          .from("gochati_users")
          .select(
            "full_name,username,balance,is_premium,is_vip,vip_tax_paid,vip_amount_override,activation_paid,account_status,payments_enabled"
          )
          .eq("id", user.id)
          .maybeSingle();

      if (profileError || !profile) {
        return send(res, 404, {
          message:
            "Taarifa za akaunti hazijapatikana.",
        });
      }

      if (profile.payments_enabled === false) {
        return send(res, 403, {
          code: "payments_disabled",
          message: "Malipo na activation zimezimwa kwa akaunti yako.",
        });
      }

      const { data: priceRow } = await admin
        .from("gochati_payment_prices")
        .select("amount")
        .eq("purpose", purpose)
        .maybeSingle();

      const userOverride =
        purpose === "vip" ? Number(profile.vip_amount_override) : 0;
      const configuredAmount = Number(priceRow?.amount);
      if (
        purpose === "activation" &&
        (!Number.isInteger(configuredAmount) || configuredAmount <= 0)
      ) {
        return send(res, 503, {
          message:
            "Ada ya activation haijawekwa. Tafadhali wasiliana na msimamizi.",
        });
      }
      const expectedAmount =
        userOverride > 0
          ? userOverride
          : Number.isInteger(configuredAmount) && configuredAmount > 0
            ? configuredAmount
            : PAYMENT_AMOUNTS[purpose];

      if (amount !== expectedAmount) {
        return send(res, 400, {
          message:
            "Kiasi cha malipo kimebadilika. Tafadhali fungua ukurasa upya.",
        });
      }

      const balance = Number(profile.balance || 0);

      if (["banned", "deactivated"].includes(profile.account_status)) {
        return send(res, 403, { message: "Akaunti yako imesimamishwa." });
      }
      const enabled = await activationFeeEnabled(admin);
      if (purpose === "activation" && !enabled) {
        return send(res, 409, { message: "Activation Fee imezimwa. Rudi kwenye akaunti yako." });
      }
      const activationComplete = hasActivationAccess({
        ...profile,
        activation_fee_enabled: enabled,
      });

      if (purpose === "activation" && profile.activation_paid === true) {
        return send(res, 409, {
          message: "Akaunti yako tayari imeshawashwa.",
        });
      }

      if (purpose !== "activation" && !activationComplete) {
        return send(res, 403, {
          message: "Lipia Activation Fee kwanza ili akaunti yako iwe hai.",
        });
      }

      if (purpose === "premium") {
        if (profile.is_premium || profile.is_vip) {
          return send(res, 409, {
            message: "Akaunti yako tayari ni Premium au VIP.",
          });
        }

        if (balance < 100000) {
          return send(res, 403, {
            message:
              "Unahitaji balance ya angalau TZS 100,000 kabla ya kujiunga na Premium.",
          });
        }
      }

      if (purpose === "vip") {
        if (profile.is_vip) {
          return send(res, 409, {
            message: "Akaunti yako tayari ni VIP.",
          });
        }

        if (!profile.is_premium) {
          return send(res, 403, {
            message:
              "Unahitaji kuwa Premium kwanza kabla ya kujiunga na VIP.",
          });
        }

        if (balance < 300000) {
          return send(res, 403, {
            message:
              "Unahitaji balance ya angalau TZS 300,000 kabla ya kujiunga na VIP.",
          });
        }
      }

      if (purpose === "tax") {
        if (!profile.is_vip) {
          return send(res, 403, {
            message: "Malipo haya yanapatikana kwa wanachama wa VIP pekee.",
          });
        }

        if (profile.vip_tax_paid) {
          return send(res, 409, {
            message: "Tayari umelipa tax. Huhitaji kulipa tena.",
          });
        }
      }

      const { data: attemptRows, error: attemptError } = await admin.rpc(
        "gochati_register_payment_attempt",
        { p_user: user.id }
      );
      if (attemptError) throw attemptError;
      const attempt = Array.isArray(attemptRows) ? attemptRows[0] : attemptRows;

      if (attempt?.blocked) {
        return send(res, 423, {
          code: "payment_blocked",
          message: "Account yako imezuiwa, Mtafute mtoa huduma kwa Msaada.",
        });
      }

      if (Number(attempt?.attempts) === 3) {
        return send(res, 429, {
          code: "payment_warning",
          message:
            "Umepush zaidi ya Mara Mbili bila Kulipia, Account Yako itasimamishwa Ikiwa utagusa Lipa sasa na Hutakamilisha Malipo",
        });
      }

      const provider = await activePaymentProvider(admin);
      if (
        (provider === "splashpay" && (!apiKey || !apiSecret)) ||
        (provider === "dalipay" && (!dalipayPublicKey || !dalipaySecretKey)) ||
        (provider === "noripesa" && !noripesaApiKey) ||
        (provider === "settlopay" && !settloPaySecretKey)
      ) {
        return send(res, 503, {
          message: `Huduma ya malipo ya ${provider} haijawekwa sawa. Wasiliana na msimamizi.`,
        });
      }

      if (provider === "dalipay" && !dalipayNetworkFor(phone)) {
        return send(res, 400, {
          message:
            "Mtandao wa namba hii haujaungwa na Dalipay. Tumia namba nyingine au wasiliana na huduma kwa wateja.",
        });
      }

      const reference = `${provider === "settlopay" ? "GOCHATI" : "INV"}-${randomUUID()}`;

      const { data: payment, error: insertError } =
        await admin
          .from("gochati_payments")
          .insert({
            user_id: user.id,
            order_id: reference,
            amount,
            currency: "TZS",
            phone,
            status: "pending",
            purpose,
            provider,
          })
          .select(
            "id,order_id,amount,purpose,user_id"
          )
          .single();

      if (insertError || !payment) {
        console.error(
          "Could not save payment",
          insertError
        );

        return send(res, 500, {
          message:
            "Imeshindikana kuhifadhi ombi la malipo.",
        });
      }

      // Notify admins whenever a user starts a payment request.
      const { error: eventError } = await admin
        .from("gochati_admin_events")
        .insert({
          kind: "payment",
          user_id: user.id,
          username: `${profile.username || profile.full_name || "User"} · ${purpose.toUpperCase()} · TZS ${amount.toLocaleString("en-US")} · ${phone}`,
        });
      if (eventError) {
        console.error("Could not create admin payment event", eventError);
      } else {
        await sendAdminPush(
          admin,
          "Gochati · Ombi jipya la malipo",
          `${profile.username || profile.full_name || "User"} ameanza kulipa TZS ${amount.toLocaleString("en-US")} kwa ${purpose.toUpperCase()} (${phone}).`
        );
      }

      if (provider === "settlopay") {
        let response: Response;
        try {
          response = await fetch("https://api.settlopay.co.tz/v1/payments", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${settloPaySecretKey}`,
              "Content-Type": "application/json",
              Accept: "application/json",
              "Settlo-Version": "2026-04-29",
              "Idempotency-Key": reference,
            },
            body: JSON.stringify({
              amount: { value: amount, currency: "TZS" },
              method: "mobile_money",
              method_data: { phone: `+${phone}` },
              fee_bearer: "MERCHANT",
              merchant_reference: reference,
              statement_descriptor: "GOCHATI",
              description: `Gochati ${purpose} payment`,
            }),
          });
        } catch (error) {
          console.error("SettloPay payment outcome could not be confirmed", error);
          await admin
            .from("gochati_payments")
            .update({ status: "processing" })
            .eq("id", payment.id);
          return send(res, 200, {
            reference,
            payment_status: "processing",
            message: "Hali ya ombi haijathibitishwa. Usitume ombi jingine; angalia hali ya malipo.",
          });
        }

        const responseData: any = await response.json().catch(() => ({}));
        const result = responseData?.data || responseData;
        const providerId = isSettloPaymentId(result?.id) ? result.id : null;

        if (!response.ok) {
          console.error("SettloPay initiation returned an error", response.status, responseData?.code);
          if (response.status === 409 || response.status >= 500) {
            await admin
              .from("gochati_payments")
              .update({ status: "processing", provider_reference: providerId })
              .eq("id", payment.id);
            return send(res, 200, {
              reference,
              payment_status: "processing",
              message: "Hali ya ombi haijathibitishwa. Usitume ombi jingine; angalia hali ya malipo.",
            });
          }

          await admin
            .from("gochati_payments")
            .update({ status: "failed" })
            .eq("id", payment.id);
          return send(res, 502, {
            message: responseData?.message || "Imeshindikana kutuma ombi la malipo kupitia SettloPay.",
          });
        }

        if (
          !providerId ||
          !matchesSettloPayment(result, payment, providerId, reference)
        ) {
          console.error("SettloPay response did not match the saved payment", response.status);
          await admin
            .from("gochati_payments")
            .update({ status: "processing", provider_reference: providerId })
            .eq("id", payment.id);
          return send(res, 200, {
            reference,
            payment_status: "processing",
            message: "Taarifa za malipo zinathibitishwa. Usilipe tena; angalia hali ya malipo baadaye.",
          });
        }

        const initialStatus = normalizeSettloStatus(result.state);
        if (initialStatus === "success") {
          await syncPaymentStatus(admin, payment, {
            status: initialStatus,
            provider_reference: providerId,
          });
        } else {
          await admin
            .from("gochati_payments")
            .update({ status: initialStatus, provider_reference: providerId })
            .eq("id", payment.id);
        }

        return send(res, 200, {
          reference,
          payment_ref: typeof result.ref === "string" ? result.ref : null,
          payment_status: initialStatus,
          message: responseData?.message || "Ombi la malipo limetumwa kupitia SettloPay.",
        });
      }

      if (provider === "noripesa") {
        let response: Response;
        try {
          response = await fetch("https://noripesa.com/api/v1/collect", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${noripesaApiKey}`,
              "Content-Type": "application/json",
              Accept: "application/json",
              "Idempotency-Key": reference,
            },
            body: JSON.stringify({
              amount,
              phone,
              customer_name: profile.full_name || profile.username || "Gochati user",
              customer_email: user.email || undefined,
              merchant_reference: reference,
              description: `Gochati ${purpose} payment`,
            }),
          });
        } catch (error) {
          console.error("Noripesa request outcome could not be confirmed", error);
          await admin
            .from("gochati_payments")
            .update({ status: "processing" })
            .eq("id", payment.id);
          return send(res, 200, {
            reference,
            payment_status: "processing",
            message: "Hali ya ombi haijathibitishwa. Usitume ombi jingine; angalia hali ya malipo.",
          });
        }

        const responseData: any = await response.json().catch(() => ({}));
        const result = responseData?.data || {};
        const providerReference = result.reference;
        const outcomeUnknown =
          response.status === 502 && responseData?.code === "PROVIDER_OUTCOME_UNKNOWN";

        if (outcomeUnknown) {
          console.error("Noripesa payment outcome is unknown", responseData);
          await admin
            .from("gochati_payments")
            .update({ status: "processing" })
            .eq("id", payment.id);
          return send(res, 200, {
            reference,
            payment_status: "processing",
            message: "Ombi limetumwa lakini hali ya malipo haijathibitishwa. Angalia hali kabla ya kujaribu tena.",
          });
        }

        if (!response.ok || responseData?.status !== "success" || !providerReference) {
          console.error("Noripesa initiation failed", response.status, responseData);
          await admin
            .from("gochati_payments")
            .update({ status: "failed" })
            .eq("id", payment.id);
          return send(res, 502, {
            message: responseData?.message || "Imeshindikana kutuma ombi la malipo kupitia Noripesa.",
          });
        }

        const initialStatus = normalizeStatus(result.status || "pending");
        await admin
          .from("gochati_payments")
          .update({ status: initialStatus, provider_reference: providerReference })
          .eq("id", payment.id);

        return send(res, 200, {
          reference,
          payment_status: initialStatus,
          message: responseData?.message || "Ombi la malipo limetumwa Noripesa.",
        });
      }

      if (provider === "dalipay") {
        const response = await fetch(DALIPAY_BASE_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "X-Public-Key": dalipayPublicKey!,
            "X-Secret-Key": dalipaySecretKey!,
          },
          body: JSON.stringify({
            account_number: phone,
            amount,
            currency: "TZS",
            provider: dalipayNetworkFor(phone),
            external_id: reference,
            customer_name: profile.full_name || profile.username,
          }),
        });

        const data: any = await response.json().catch(() => ({}));
        const providerReference = data?.uuid || data?.id || null;

        if (!response.ok || !providerReference) {
          console.error("Dalipay initiation failed", response.status, data);

          await admin
            .from("gochati_payments")
            .update({ status: "failed" })
            .eq("id", payment.id);

          return send(res, 502, {
            message:
              data?.message ||
              "Imeshindikana kutuma ombi la malipo. Hakikisha namba ni sahihi.",
          });
        }

        const initialStatus = normalizeStatus(data?.status || "processing");

        await admin
          .from("gochati_payments")
          .update({
            status: initialStatus,
            provider_reference: providerReference,
          })
          .eq("id", payment.id);

        return send(res, 200, {
          reference,
          payment_status: initialStatus,
          message: data?.message || "Ombi la malipo limetumwa.",
        });
      }

      const providerResponse = await fetch(
        `${BASE_URL}/payments/mobile-money`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "X-API-KEY": apiKey!,
            "X-API-SECRET": apiSecret!,
            "Idempotency-Key": reference,
          },
          body: JSON.stringify({
            amount,
            currency: "TZS",
            reference,
            phone,
            customer_name:
              profile.full_name || profile.username,
            customer_email:
              user.email ||
              `${profile.username}@gochati.local`,
            metadata: {
              user_id: user.id,
              purpose,
            },
          }),
        }
      );

      const providerData: any =
        await providerResponse.json().catch(() => ({}));

      const result =
        providerData?.data || providerData;

      if (
        !providerResponse.ok ||
        String(providerData?.status || "").toLowerCase() !==
          "success"
      ) {
        console.error(
          "SplashPay initiation failed",
          providerResponse.status,
          providerData
        );

        await admin
          .from("gochati_payments")
          .update({ status: "failed" })
          .eq("id", payment.id);

        return send(res, 502, {
          message:
            providerData?.message ||
            "Imeshindikana kutuma ombi la malipo. Hakikisha namba ni sahihi.",
        });
      }

      const initialStatus = normalizeStatus(result.status);

      await admin
        .from("gochati_payments")
        .update({
          status: initialStatus,
          provider_reference:
            result.provider_reference ||
            result.transaction_reference ||
            result.transaction_id ||
            result.id ||
            null,
        })
        .eq("id", payment.id);

      return send(res, 200, {
        reference,
        payment_status: initialStatus,
        message:
          providerData.message ||
          "Ombi la malipo limetumwa.",
      });
    }

    // CHECK PAYMENT STATUS
    if (body.action === "status") {
      const reference = String(
        body.reference || ""
      ).trim();

      if (!reference) {
        return send(res, 400, {
          message: "Namba ya malipo haipo.",
        });
      }

      const { data: payment, error: paymentError } =
        await admin
          .from("gochati_payments")
          .select(
            "id,user_id,amount,status,order_id,provider_reference,purpose,currency,phone,provider"
          )
          .eq("order_id", reference)
          .maybeSingle();

      if (!isAdmin && payment?.user_id !== user.id) {
        return send(res, 404, {
          message: "Ombi la malipo halijapatikana.",
        });
      }

      if (paymentError || !payment) {
        return send(res, 404, {
          message: "Ombi la malipo halijapatikana.",
        });
      }

      if (payment.status === "success") {
        return send(res, 200, {
          payment_status: "success",
          reference,
        });
      }

      if (
        (payment.provider === "splashpay" && (!apiKey || !apiSecret)) ||
        (payment.provider === "dalipay" && (!dalipayPublicKey || !dalipaySecretKey)) ||
        (payment.provider === "noripesa" && !noripesaApiKey) ||
        (payment.provider === "settlopay" && !settloPaySecretKey)
      ) {
        return send(res, 503, { message: "Huduma ya uthibitishaji wa malipo haijawekwa sawa." });
      }

      if (payment.provider === "settlopay") {
        const providerId = payment.provider_reference;
        const hasProviderId = isSettloPaymentId(providerId);
        if (!hasProviderId && !payment.phone) {
          return send(res, 503, {
            message: "Namba ya SettloPay ya kufuatilia malipo haijapatikana bado. Usitume ombi jingine.",
          });
        }

        let response: Response;
        try {
          response = hasProviderId
            ? await fetch(
                `https://api.settlopay.co.tz/v1/payments/${encodeURIComponent(providerId)}`,
                {
                  headers: {
                    Authorization: `Bearer ${settloPaySecretKey}`,
                    Accept: "application/json",
                    "Settlo-Version": "2026-04-29",
                  },
                },
              )
            : await fetch("https://api.settlopay.co.tz/v1/payments", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${settloPaySecretKey}`,
                  "Content-Type": "application/json",
                  Accept: "application/json",
                  "Settlo-Version": "2026-04-29",
                  "Idempotency-Key": reference,
                },
                body: JSON.stringify({
                  amount: { value: Number(payment.amount), currency: "TZS" },
                  method: "mobile_money",
                  method_data: {
                    phone: String(payment.phone).startsWith("+")
                      ? payment.phone
                      : `+${String(payment.phone).replace(/\D/g, "")}`,
                  },
                  fee_bearer: "MERCHANT",
                  merchant_reference: reference,
                  statement_descriptor: "GOCHATI",
                  description: `Gochati ${payment.purpose} payment`,
                }),
              });
        } catch (error) {
          console.error("SettloPay status lookup could not be completed", error);
          return send(res, 502, {
            message: "Hali ya malipo haijapatikana. Jaribu kuangalia tena baadaye.",
          });
        }

        const responseData: any = await response.json().catch(() => ({}));
        const result = responseData?.data || responseData;

        if (!response.ok) {
          console.error("SettloPay status lookup returned an error", response.status, responseData?.code);
          if (!hasProviderId && (response.status === 409 || response.status === 503)) {
            return send(res, 200, {
              payment_status: "processing",
              reference,
              message: "Ombi bado linachakatwa. Usilipe tena; angalia hali ya malipo baadaye.",
            });
          }
          return send(res, 502, {
            message: "Hali ya malipo haijapatikana. Jaribu kuangalia tena baadaye.",
          });
        }

        const resolvedProviderId = hasProviderId
          ? providerId
          : isSettloPaymentId(result?.id)
            ? result.id
            : null;
        if (
          !resolvedProviderId ||
          !matchesSettloPayment(result, payment, resolvedProviderId, reference)
        ) {
          console.error("SettloPay status did not match the saved payment", response.status);
          return send(res, 409, {
            message: "Taarifa za malipo hazijalingana na ombi hili. Wasiliana na msaada kabla ya kujaribu tena.",
          });
        }

        const paymentStatus = await syncPaymentStatus(admin, payment, {
          status: normalizeSettloStatus(result.state),
          provider_reference: resolvedProviderId,
        });
        return send(res, 200, {
          payment_status: paymentStatus,
          reference,
          payment_ref: typeof result.ref === "string" ? result.ref : null,
        });
      }

      if (payment.provider === "noripesa") {
        const noripesaReference = payment.provider_reference || reference;
        const response = await fetch("https://noripesa.com/api/v1/status", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${noripesaApiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ reference: noripesaReference }),
        });
        const statusData: any = await response.json().catch(() => ({}));
        const result = statusData?.data || statusData;

        if (!response.ok || statusData?.status !== "success") {
          console.error("Noripesa status check failed", response.status, statusData);
          return send(res, 502, {
            message: "Imeshindikana kuthibitisha malipo ya Noripesa kwa sasa.",
          });
        }

        const returnedMerchantReference = String(result.merchant_reference || "");
        if (
          Number(result.amount) !== Number(payment.amount) ||
          String(result.currency || "").toUpperCase() !== "TZS" ||
          (returnedMerchantReference && returnedMerchantReference !== reference)
        ) {
          return send(res, 409, {
            message: "Taarifa za malipo hazilingani. Wasiliana na huduma kwa wateja.",
          });
        }

        const status = await syncPaymentStatus(admin, payment, {
          status: result.status,
          provider_reference: result.reference || noripesaReference,
        });
        return send(res, 200, { payment_status: status, reference });
      }

      if (payment.provider === "dalipay") {
        if (!payment.provider_reference) {
          return send(res, 502, {
            message: "Imeshindikana kuthibitisha malipo kwa sasa.",
          });
        }

        const response = await fetch(
          `${DALIPAY_BASE_URL}/${encodeURIComponent(payment.provider_reference)}/status`,
          {
            method: "GET",
            headers: {
              Accept: "application/json",
              "X-Public-Key": dalipayPublicKey!,
              "X-Secret-Key": dalipaySecretKey!,
            },
          }
        );

        const data: any = await response.json().catch(() => ({}));

        if (!response.ok) {
          console.error("Dalipay status check failed", response.status, data);

          return send(res, 502, {
            message: "Imeshindikana kuthibitisha malipo kwa sasa.",
          });
        }

        if (
          data?.amount !== undefined &&
          Number(data.amount) !== Number(payment.amount)
        ) {
          return send(res, 409, {
            message:
              "Taarifa za malipo hazilingani. Wasiliana na huduma kwa wateja.",
          });
        }

        const status = await syncPaymentStatus(admin, payment, {
          status: data?.status,
          provider_reference: payment.provider_reference,
        });

        return send(res, 200, {
          payment_status: status,
          reference,
        });
      }

      const providerResponse = await fetch(
        `${BASE_URL}/payments/check-status`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "X-API-KEY": apiKey!,
            "X-API-SECRET": apiSecret!,
          },
          body: JSON.stringify({ reference }),
        }
      );

      const providerData: any =
        await providerResponse.json().catch(() => ({}));

      if (
        !providerResponse.ok ||
        String(providerData?.status || "").toLowerCase() !==
          "success"
      ) {
        console.error(
          "SplashPay status check failed",
          providerResponse.status,
          providerData
        );

        return send(res, 502, {
          message:
            "Imeshindikana kuthibitisha malipo kwa sasa.",
        });
      }

      const result = providerData?.data || {};

      const returnedReference = String(
        result.reference ||
        result.merchant_reference ||
        ""
      );

      if (
        Number(result.amount) !== Number(payment.amount) ||
        String(result.currency || "").toUpperCase() !==
          "TZS" ||
        (returnedReference &&
          returnedReference !== reference)
      ) {
        return send(res, 409, {
          message:
            "Taarifa za malipo hazilingani. Wasiliana na huduma kwa wateja.",
        });
      }

      const status = await syncPaymentStatus(
        admin,
        payment,
        result
      );

      return send(res, 200, {
        payment_status: status,
        reference,
      });
    }

    return send(res, 400, {
      message: "Ombi halijatambulika.",
    });
  } catch (error) {
    console.error("Gochati payment API error", error);

    return send(res, 500, {
      message:
        "Kuna hitilafu ya muda kwenye malipo. Tafadhali jaribu tena.",
    });
  }
}
