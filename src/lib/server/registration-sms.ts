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

  const message = `HONGERA ${username} Usajili wako wa GOCHATI umekamilika, Wezesha Account Yako kwa 14500 sasa Uanze Kulipwa hadi 100,000 kwa siku.`;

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
