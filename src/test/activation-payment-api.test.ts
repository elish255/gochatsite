// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  enabled: vi.fn(),
  insert: vi.fn(),
  paymentInsert: vi.fn(),
  priceAmount: 16000,
  provider: "splashpay",
  status: "inactive",
}));
vi.mock("../../src/lib/server/activation-policy.js", () => ({
  activationFeeEnabled: mocks.enabled,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    rpc: async () => ({ data: [{ blocked: false, attempts: 1 }], error: null }),
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({
          data:
            table === "gochati_users"
              ? {
                  account_status: mocks.status,
                  activation_paid: mocks.status === "active",
                  balance: 400000,
                  is_premium: true,
                  is_vip: false,
                  vip_tax_paid: false,
                  payments_enabled: true,
                  full_name: "Test User",
                  username: "testuser",
                }
              : table === "gochati_payment_prices"
                ? { amount: mocks.priceAmount }
                : table === "gochati_payment_provider_settings"
                  ? { active_provider: mocks.provider }
                  : table === "gochati_payments"
                    ? {
                        id: "payment-1",
                        user_id: "user-1",
                        amount: 49500,
                        status: "processing",
                        order_id: "INV-test",
                        provider_reference: "NORI-REF-1",
                        purpose: "vip",
                        currency: "TZS",
                        provider: "noripesa",
                      }
                    : null,
          error: null,
        }),
        insert: (values: unknown) => {
          if (table === "gochati_payments") mocks.paymentInsert(values);
          return query;
        },
        update: () => query,
        single: async () => ({
          data: { id: "payment-1", order_id: "INV-test", purpose: "vip", user_id: "user-1" },
          error: null,
        }),
      };
      return query;
    },
  }),
}));
import handler from "../../api/gochati-payment";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.provider = "splashpay";
  mocks.status = "inactive";
  mocks.priceAmount = 16000;
  mocks.enabled.mockResolvedValue(false);
  for (const key of [
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SPLASHPAY_API_KEY",
    "SPLASHPAY_API_SECRET",
    "DALIPAY_PUBLIC_KEY",
    "DALIPAY_SECRET_KEY",
    "NORIPESA_API_KEY",
  ])
    vi.stubEnv(key, "test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
async function invoke() {
  let status = 200;
  const res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    json: vi.fn(),
  };
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer test" },
      body: { action: "create", purpose: "activation", amount: 16000, phone: "255712345678" },
    },
    res,
  );
  return status;
}
it("rejects the old hardcoded activation fee when admin sets a different amount", async () => {
  mocks.priceAmount = 22000;
  expect(await invoke()).toBe(400);
  expect(mocks.insert).not.toHaveBeenCalled();
});
it("rejects activation payment creation while disabled", async () => {
  expect(await invoke()).toBe(409);
  expect(mocks.insert).not.toHaveBeenCalled();
});
it.each(["banned", "deactivated"])(
  "does not allow activation payments to reopen a %s account",
  async (status) => {
    mocks.status = status;
    expect(await invoke()).toBe(403);
    expect(mocks.insert).not.toHaveBeenCalled();
  },
);

it("uses the current global VIP price for the payment push", async () => {
  mocks.status = "active";
  mocks.priceAmount = 49500;
  mocks.enabled.mockResolvedValue(true);
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true,
    status: 200,
    json: async () => ({
      status: "success",
      data: { status: "pending", provider_reference: "provider-test" },
    }),
  }));
  vi.stubGlobal("fetch", fetchMock);

  let status = 200;
  const res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    json: vi.fn(),
  };
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer test" },
      body: {
        action: "create",
        purpose: "vip",
        amount: 49500,
        phone: "255712345678",
      },
    },
    res,
  );

  expect(status).toBe(200);
  expect(mocks.paymentInsert).toHaveBeenCalledWith(
    expect.objectContaining({ amount: 49500, purpose: "vip" }),
  );
  const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(request.body))).toEqual(
    expect.objectContaining({ amount: 49500, currency: "TZS" }),
  );
});

it("routes new payment pushes through Noripesa when selected by admin", async () => {
  mocks.status = "active";
  mocks.provider = "noripesa";
  mocks.priceAmount = 49500;
  mocks.enabled.mockResolvedValue(true);
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true,
    status: 202,
    json: async () => ({
      status: "success",
      data: { reference: "NORI-REF-1", status: "pending" },
    }),
  }));
  vi.stubGlobal("fetch", fetchMock);

  let status = 200;
  const res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    json: vi.fn(),
  };
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer test" },
      body: { action: "create", purpose: "vip", amount: 49500, phone: "255712345678" },
    },
    res,
  );

  expect(status).toBe(200);
  expect(mocks.paymentInsert).toHaveBeenCalledWith(
    expect.objectContaining({ amount: 49500, purpose: "vip", provider: "noripesa" }),
  );
  expect(fetchMock).toHaveBeenCalledWith(
    "https://noripesa.com/api/v1/collect",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer test",
        "Idempotency-Key": expect.any(String),
      }),
      body: expect.stringContaining('"merchant_reference"'),
    }),
  );
});

it("checks Noripesa status and activates only a matching confirmed payment", async () => {
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true,
    status: 200,
    json: async () => ({
      status: "success",
      data: {
        reference: "NORI-REF-1",
        merchant_reference: "INV-test",
        status: "success",
        amount: 49500,
        currency: "TZS",
      },
    }),
  }));
  vi.stubGlobal("fetch", fetchMock);

  let status = 200;
  const res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    json: vi.fn(),
  };
  await handler(
    {
      method: "POST",
      headers: { authorization: "Bearer test" },
      body: { action: "status", reference: "INV-test" },
    },
    res,
  );

  expect(status).toBe(200);
  expect(res.json).toHaveBeenCalledWith({ payment_status: "success", reference: "INV-test" });
  expect(fetchMock).toHaveBeenCalledWith(
    "https://noripesa.com/api/v1/status",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ reference: "NORI-REF-1" }),
    }),
  );
});
