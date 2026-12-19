import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAuthRequest } from "../routes/api/gochati-auth";

const upstreamSuccess = {
  data: { user: { id: "user-1" }, session: { access_token: "session" } },
};

function request(body: Record<string, unknown>) {
  return new Request("https://gochati.online/api/gochati-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-anon-key");
  vi.stubEnv("SPRINGTECH_API_KEY", "test-api-key");
  vi.stubEnv("SPRINGTECH_API_SECRET", "test-api-secret");
  vi.stubEnv("SPRINGTECH_SENDER_ID", "GOCHATI");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("registration confirmation SMS", () => {
  it("sends the requested personalized SMS after a successful registration", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(upstreamSuccess), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ amount: 22000 }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await handleAuthRequest(
      request({
        action: "register",
        username: "amina",
        metadata: { phone: "0712345678" },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(upstreamSuccess);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/rest/v1/gochati_payment_prices?purpose=eq.activation&select=amount&limit=1",
    );
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({
      apikey: "test-anon-key",
      Authorization: "Bearer test-anon-key",
    });
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "https://sms.springtech.co.tz/api/v1/vendor/message/send",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toEqual({
      senderId: "GOCHATI",
      messageType: "text",
      message:
        "HONGERA amina Usajili wako wa GOCHATI umekamilika, Wezesha Account Yako kwa TSh 22,000 sasa Uanze Kulipwa hadi 100,000 kwa siku.",
      contacts: "+255712345678",
    });
  });

  it("does not send an SMS when registration fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Already registered." }), { status: 409 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await handleAuthRequest(
      request({ action: "register", username: "amina", metadata: { phone: "0712345678" } }),
    );

    expect(response.status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps registration successful when SpringTech rejects the SMS", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(upstreamSuccess), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ amount: 22000 }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 502 }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const response = await handleAuthRequest(
        request({
          action: "register",
          username: "amina",
          metadata: { phone: "0712345678" },
        }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(upstreamSuccess);
      expect(log).toHaveBeenCalledWith("SpringTech registration SMS rejected", 502);
    } finally {
      log.mockRestore();
    }
  });
});
