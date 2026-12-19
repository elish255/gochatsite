const SPRINGTECH_ENDPOINT = "https://sms.springtech.co.tz/api/v1/vendor/message/send";

function normalizePhone(value: string): string | null {
  const trimmed = value.trim();
  if (/^\+[1-9]\d{7,14}$/.test(trimmed)) return trimmed;

  const digits = trimmed.replace(/\D/g, "");
  if (/^255[67]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^0[67]\d{8}$/.test(digits)) return `+255${digits.slice(1)}`;
  if (/^[67]\d{8}$/.test(digits)) return `+255${digits}`;
  return null;
}

async function getActivationFee(): Promise<number | null> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) return null;

  try {
    const url = new URL(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/gochati_payment_prices`);
    url.searchParams.set("purpose", "eq.activation");
    url.searchParams.set("select", "amount");
    url.searchParams.set("limit", "1");

    const response = await fetch(url, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Activation fee lookup failed: ${response.status}`);

    const rows = (await response.json()) as Array<{ amount?: unknown }>;
    const amount = Number(rows[0]?.amount);
    return Number.isSafeInteger(amount) && amount >= 100 && amount <= 10_000_000 ? amount : null;
  } catch (error) {
    console.error("Activation fee lookup failed", error);
    return null;
  }
}

export async function sendRegistrationSms(phoneValue: string, username: string): Promise<void> {
  const phone = normalizePhone(phoneValue);
  const apiKey = process.env.SPRINGTECH_API_KEY || "";
  const apiSecret = process.env.SPRINGTECH_API_SECRET || "";
  const senderId = process.env.SPRINGTECH_SENDER_ID || "";

  if (!phone) {
    console.error("Registration SMS skipped: invalid phone number.");
    return;
  }
  if (!apiKey || !apiSecret || !senderId) {
    console.error("Registration SMS skipped: SpringTech configuration is missing.");
    return;
  }

  const activationFee = await getActivationFee();
  const activationMessage =
    activationFee === null
      ? "Wezesha Account Yako sasa Uanze Kulipwa hadi 100,000 kwa siku."
      : `Wezesha Account Yako kwa TSh ${activationFee.toLocaleString("en-US")} sasa Uanze Kulipwa hadi 100,000 kwa siku.`;
  const message = `HONGERA ${username} Usajili wako wa GOCHATI umekamilika, ${activationMessage}`;

  try {
    const response = await fetch(SPRINGTECH_ENDPOINT, {
      method: "POST",
      headers: {
        api_key: apiKey,
        api_secret: apiSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ senderId, messageType: "text", message, contacts: phone }),
      signal: AbortSignal.timeout(8000),
    });
    const result = (await response.json().catch(() => null)) as { success?: boolean } | null;
    if (!response.ok || result?.success !== true) {
      console.error("SpringTech registration SMS rejected", response.status);
    }
  } catch (error) {
    console.error("SpringTech registration SMS request failed", error);
  }
}
