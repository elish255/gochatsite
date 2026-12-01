import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/payment";

const mocks = vi.hoisted(() => ({
  profile: {
    account_status: "active",
    balance: 800000,
    is_premium: false,
    is_vip: false,
    vip_tax_paid: false,
    activation_paid: true,
    payments_enabled: true,
    vip_amount_override: null as number | null,
  },
  price: { amount: 35500 },
  priceChange: null as ((payload: { new: { amount: number } }) => void) | null,
  navigate: vi.fn(),
}));

type MockQuery = {
  select: (...args: unknown[]) => MockQuery;
  eq: (...args: unknown[]) => MockQuery;
  maybeSingle: () => Promise<{
    data: typeof mocks.profile | typeof mocks.price;
    error: null;
  }>;
};

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => {
      const channel = {
        on: (_event: unknown, _filter: unknown, callback: unknown) => {
          mocks.priceChange = callback as typeof mocks.priceChange;
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: vi.fn(),
  },
}));

vi.mock("@/integrations/supabase/platform", () => ({
  platform: {
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
    },
    from: (table: string) => {
      const query: MockQuery = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({
          data: table === "gochati_payment_prices" ? { ...mocks.price } : { ...mocks.profile },
          error: null,
        }),
      };
      return query;
    },
  },
}));

const Page = Route.options.component as ComponentType;
const reminderText = "Hakikisha Namba uliyoweka Ina Salio la kutosha kabla ya kugusa LIPA Sasa";

beforeEach(() => {
  Object.assign(mocks.profile, {
    account_status: "active",
    balance: 800000,
    is_premium: false,
    is_vip: false,
    vip_tax_paid: false,
    activation_paid: true,
    payments_enabled: true,
    vip_amount_override: null,
  });
  mocks.price = { amount: 35500 };
  mocks.priceChange = null;
  mocks.navigate.mockReset();
});

afterEach(cleanup);

describe("payment balance reminder", () => {
  it.each([
    { type: "premium", is_premium: false, is_vip: false },
    { type: "vip", is_premium: true, is_vip: false },
    { type: "tax", is_premium: true, is_vip: true },
  ] as const)("shows the red balance reminder on the $type payment page", async (profile) => {
    Object.assign(mocks.profile, profile);
    window.history.pushState({}, "", `/payment?type=${profile.type}`);

    render(<Page />);

    const reminder = await screen.findByText(reminderText);
    expect(reminder).toHaveClass("text-destructive");
    expect(screen.getByRole("button", { name: /LIPA/ })).toBeInTheDocument();
  });

  it("updates the VIP amount on an already-open payment page", async () => {
    Object.assign(mocks.profile, { is_premium: true });
    window.history.pushState({}, "", "/payment?type=vip");

    render(<Page />);

    expect(
      await screen.findByRole("button", { name: "LIPA SASA — TZS 35,500" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(mocks.priceChange).toBeTypeOf("function"));

    act(() => {
      mocks.priceChange?.({ new: { amount: 49500 } });
    });

    expect(
      await screen.findByRole("button", { name: "LIPA SASA — TZS 49,500" }),
    ).toBeInTheDocument();
  });
});
