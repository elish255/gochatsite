import { createFileRoute } from "@tanstack/react-router";

const SPRINGTECH_ENDPOINT = "https://sms.springtech.co.tz/api/v1/vendor/message/send";

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function normalizePhone(value: string): string | null {
  const trimmed = value.trim();
  if (/^\+[1-9]\d{7,14}$/.test(trimmed)) return trimmed;

  const digits = trimmed.replace(/\D/g, "");
  if (/^255[67]\d{8}$/.test(digits)) return `+${digits}`;
  if (/^0[67]\d{8}$/.test(digits)) return `+255${digits.slice(1)}`;
  if (/^[67]\d{8}$/.test(digits)) return `+255${digits}`;
  return null;
}

async function sendRegistrationSms(phoneValue: string, username: string) {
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

  const message = `HONGERA ${username} Usajili wako wa GOCHATI umekamilika, Wezesha Account Yako sasa Uanze Kunufaika na Hii Fursa.`;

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

/**
 * Supabase Edge Function proxy. This route intentionally contains no Netlify
 * imports; authentication logic and privileged database access live in the
 * deployed Supabase Edge Function.
 */
export async function handleAuthRequest(request: Request): Promise<Response> {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return Response.json(
      { message: "Huduma ya usajili haijawekwa sawa. Tafadhali jaribu tena baadaye." },
      { status: 503 },
    );
  }

  try {
    const requestBody = await request.text();
    let signupInput: Record<string, unknown> = {};
    try {
      signupInput = asRecord(JSON.parse(requestBody));
    } catch {
      // The Supabase function will return its normal request validation error.
    }

    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/gochati-auth`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: anonKey,
        Authorization: request.headers.get("Authorization") || `Bearer ${anonKey}`,
      },
      body: requestBody,
    });
    const body = await response.text();

    if (response.ok && signupInput.action === "register") {
      let signupResult: Record<string, unknown> = {};
      try {
        signupResult = asRecord(JSON.parse(body));
      } catch {
        // A malformed response must not trigger a registration SMS.
      }
      const signupData = asRecord(signupResult.data);
      const signupMetadata = asRecord(signupInput.metadata);
      if (
        signupData.user &&
        typeof signupInput.username === "string" &&
        typeof signupMetadata.phone === "string"
      ) {
        await sendRegistrationSms(signupMetadata.phone, signupInput.username);
      }
    }

    return new Response(body, {
      status: response.status,
      headers: { "Content-Type": response.headers.get("Content-Type") || "application/json" },
    });
  } catch (error) {
    console.error("Supabase auth function request failed", error);
    return Response.json(
      { message: "Huduma ya usajili haipatikani kwa sasa. Jaribu tena." },
      { status: 502 },
    );
  }
}

export const Route = createFileRoute("/api/gochati-auth")({
  server: {
    handlers: {
      POST: async ({ request }) => handleAuthRequest(request),
    },
  },
});
