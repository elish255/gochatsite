import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/gochati-auth";

const registrationResponse = {
  data: { user: { id: "user-1" }, session: { access_token: "session" } },
};

function mockResponse() {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
    send: vi.fn(),
    setHeader: vi.fn(),
  };
  response.status.mockReturnValue(response);
  return response;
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

describe("deployed signup endpoint SMS", () => {
  it("sends the personalized SMS after the Supabase registration succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(registrationResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ amount: 19500 }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = mockResponse();

    await handler(
      {
        method: "POST",
        headers: {},
        body: {
          action: "register",
          username: "amina",
          metadata: { phone: "0712345678" },
        },
      },
      response,
    );

    expect(response.status).toHaveBeenCalledWith(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "/rest/v1/gochati_payment_prices?purpose=eq.activation&select=amount&limit=1",
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "https://sms.springtech.co.tz/api/v1/vendor/message/send",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toEqual({
      senderId: "GOCHATI",
      messageType: "text",
      message:
        "HONGERA amina Usajili wako wa GOCHATI umekamilika, Wezesha Account Yako kwa TSh 19,500 sasa Uanze Kulipwa hadi 100,000 kwa siku.",
      contacts: "+255712345678",
    });
  });

  it("does not send an SMS when Supabase rejects registration", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Already registered." }), { status: 409 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const response = mockResponse();

    await handler(
      {
        method: "POST",
        headers: {},
        body: {
          action: "register",
          username: "amina",
          metadata: { phone: "0712345678" },
        },
      },
      response,
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
