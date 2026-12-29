// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  enabled: vi.fn(),
  insert: vi.fn(),
  paymentInsert: vi.fn(),
  priceAmount: 16000,
  provider: "splashpay",
  paymentProvider: "noripesa",
  paymentReference: "NORI-REF-1",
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
                        provider_reference: mocks.paymentReference,
                        purpose: "vip",
                        currency: "TZS",
                        phone: "255712345678",
                        provider: mocks.paymentProvider,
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
          data: {
            id: "payment-1",
            order_id: "INV-test",
            purpose: "vip",
            user_id: "user-1",
            amount: 49500,
          },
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
  mocks.paymentProvider = "noripesa";
  mocks.paymentReference = "NORI-REF-1";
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
    "SETTLOPAY_SECRET_KEY",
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

it("routes SettloPay pushes through the live API and returns its generated reference", async () => {
  mocks.status = "active";
  mocks.provider = "settlopay";
  mocks.priceAmount = 49500;
  mocks.enabled.mockResolvedValue(true);
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const request = JSON.parse(String(options.body));
    return {
      ok: true,
      status: 201,
      json: async () => ({
        id: "pi_settlo123",
        ref: "PAYXYENP80MPB8X",
        state: "PENDING_AUTH",
        method: "mobile_money",
        amount: request.amount,
        merchant_reference: request.merchant_reference,
        message: "Payment request sent",
      }),
    };
  });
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
    expect.objectContaining({ amount: 49500, purpose: "vip", provider: "settlopay" }),
  );
  expect(fetchMock).toHaveBeenCalledWith(
    "https://api.settlopay.co.tz/v1/payments",
    expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({
        Authorization: "Bearer test",
        "Settlo-Version": "2026-04-29",
        "Idempotency-Key": expect.any(String),
      }),
    }),
  );
  const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(JSON.parse(String(request.body))).toEqual(
    expect.objectContaining({
      amount: { value: 49500, currency: "TZS" },
      method: "mobile_money",
      method_data: { phone: "+255712345678" },
      merchant_reference: expect.stringMatching(/^GOCHATI-[0-9a-f-]{36}$/),
      statement_descriptor: "GOCHATI",
      description: "Gochati vip payment",
    }),
  );
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ payment_ref: "PAYXYENP80MPB8X", payment_status: "processing" }),
  );
});

it("checks SettloPay status and only activates a matching confirmed payment", async () => {
  mocks.paymentProvider = "settlopay";
  mocks.paymentReference = "pi_settlo123";
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true,
    status: 200,
    json: async () => ({
      id: "pi_settlo123",
      ref: "PAYXYENP80MPB8X",
      state: "SUCCEEDED",
      method: "mobile_money",
      amount: { value: 49500, currency: "TZS" },
      merchant_reference: "INV-test",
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
  expect(res.json).toHaveBeenCalledWith({
    payment_status: "success",
    reference: "INV-test",
    payment_ref: "PAYXYENP80MPB8X",
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "https://api.settlopay.co.tz/v1/payments/pi_settlo123",
    expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: "Bearer test",
        "Settlo-Version": "2026-04-29",
      }),
    }),
  );
});

it("retries an uncertain SettloPay create with the same idempotency key", async () => {
  mocks.paymentProvider = "settlopay";
  mocks.paymentReference = "";
  const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
    const request = JSON.parse(String(options.body));
    return {
      ok: true,
      status: 201,
      json: async () => ({
        id: "pi_retry123",
        ref: "PAYXYENP80MPB8X",
        state: "PENDING_AUTH",
        method: "mobile_money",
        amount: request.amount,
        merchant_reference: request.merchant_reference,
      }),
    };
  });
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
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ payment_status: "processing", payment_ref: "PAYXYENP80MPB8X" }),
  );
  const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(request.headers).toEqual(expect.objectContaining({ "Idempotency-Key": "INV-test" }));
  expect(JSON.parse(String(request.body))).toEqual(
    expect.objectContaining({ statement_descriptor: "GOCHATI" }),
  );
});

it("rejects a SettloPay success response for a different merchant reference", async () => {
  mocks.paymentProvider = "settlopay";
  mocks.paymentReference = "pi_settlo123";
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true,
    status: 200,
    json: async () => ({
      id: "pi_settlo123",
      state: "SUCCEEDED",
      method: "mobile_money",
      amount: { value: 49500, currency: "TZS" },
      merchant_reference: "INV-another-payment",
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

  expect(status).toBe(409);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining("hazijalingana") }),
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
