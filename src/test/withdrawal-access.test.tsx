import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/withdrawal";

const mocks = vi.hoisted(() => {
  const vipProfile = {
    account_status: "active",
    activation_paid: true,
    is_premium: true,
    is_vip: true,
    vip_tax_paid: true,
    balance: 800000,
    phone: "0712345678",
  };
  return {
    vipProfile,
    profile: { ...vipProfile } as Record<string, unknown>,
    history: [] as Array<{
      id: string;
      amount: number;
      fee?: number;
      net_amount?: number;
      phone?: string;
      status: string;
      created_at: string;
    }>,
    rpc: vi.fn(),
    navigate: vi.fn(),
  };
});

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useNavigate: () => mocks.navigate,
}));
vi.mock("@/integrations/supabase/platform", () => ({
  platform: {
    auth: {
      getUser: async () => ({ data: { user: { id: "current-user" } } }),
      getSession: async () => ({ data: { session: { user: { id: "current-user" } } } }),
    },
    rpc: (name: string, args: unknown) => mocks.rpc(name, args),
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: mocks.profile }),
          order: async () => ({ data: mocks.history }),
        }),
      }),
    }),
  },
}));

async function renderWithdrawal(profile: Record<string, unknown> = {}) {
  Object.assign(mocks.profile, profile);
  const Page = Route.options.component as () => React.JSX.Element;
  render(<Page />);
  await screen.findByText("TZS 800,000");
}

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.profile = { ...mocks.vipProfile };
  mocks.history = [];
});

describe("Withdrawal account access", () => {
  it.each([
    { account_status: "inactive", activation_paid: true },
    { account_status: "deactivated", activation_paid: false },
  ])("blocks withdrawal requests for $account_status with an account notice", async (profile) => {
    await renderWithdrawal(profile);
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Akaunti yako haijawezeshwa.");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("requires a mobile network before submitting a withdrawal", async () => {
    await renderWithdrawal();
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    expect(screen.getByRole("status")).toHaveTextContent("Chagua mtandao wa namba ya simu.");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("shows insufficient balance in red", async () => {
    await renderWithdrawal();
    fireEvent.change(screen.getByLabelText("Kiasi (TZS)"), { target: { value: "800001" } });
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    expect(screen.getByRole("status")).toHaveTextContent("Salio halitoshi kufanya Withdrawal.");
    expect(screen.getByRole("status")).toHaveClass("text-destructive");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each(["0", "800001", "25000.5"])("blocks invalid withdrawal amount %s", async (amount) => {
    await renderWithdrawal();
    fireEvent.change(screen.getByLabelText("Kiasi (TZS)"), { target: { value: amount } });
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it.each([
    {
      tier: "premium",
      profile: { is_premium: false, is_vip: false },
      title: "Hongera! Umefikia kiwango cha withdrawal",
      action: /Lipa Premium/,
    },
    {
      tier: "vip",
      profile: { is_premium: true, is_vip: false },
      title: "Hongera! Umefikia kiwango cha VIP",
      action: /Lipa VIP/,
    },
  ])(
    "offers $tier upgrade before withdrawal when the account is not VIP",
    async ({ profile, title, action }) => {
      await renderWithdrawal(profile);
      fireEvent.change(screen.getByLabelText("Kiasi (TZS)"), { target: { value: "500000" } });
      fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
      expect(await screen.findByRole("dialog")).toHaveTextContent(title);
      expect(screen.getByRole("button", { name: action })).toBeInTheDocument();
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );

  it("shows Paid history in green without an activation dialog", async () => {
    mocks.history = [
      { id: "withdrawal", amount: 25000, status: "paid", created_at: "2026-10-16T12:00:00Z" },
    ];
    await renderWithdrawal();
    expect(await screen.findByText("Paid")).toHaveClass("text-success");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends the selected network with a valid withdrawal request", async () => {
    mocks.rpc.mockResolvedValue({ data: "withdrawal-id", error: null });
    await renderWithdrawal({ activation_paid: false });
    fireEvent.change(screen.getByLabelText("Mtandao wa simu"), { target: { value: "vodacom" } });
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    await waitFor(() =>
      expect(mocks.rpc).toHaveBeenCalledWith("gochati_request_withdrawal", {
        p_amount: 100000,
        p_phone: "0712345678",
        p_network: "vodacom",
      }),
    );
  });

  it("keeps the button clickable while tax is unpaid and opens the tax prompt without requesting", async () => {
    await renderWithdrawal({ vip_tax_paid: false });
    const withdrawalButton = screen.getByRole("button", { name: "Withdrawal" });
    expect(withdrawalButton).toBeEnabled();
    fireEvent.click(withdrawalButton);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Malipo ya Tax ya VIP");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("keeps the withdrawal button clickable and shows the cooldown countdown", async () => {
    mocks.history = [
      {
        id: "recent-withdrawal",
        amount: 100000,
        status: "pending",
        created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      },
    ];
    await renderWithdrawal();
    const withdrawalButton = screen.getByRole("button", { name: "Withdrawal" });
    expect(withdrawalButton).toBeEnabled();
    expect(screen.getByRole("timer")).toBeInTheDocument();
    fireEvent.click(withdrawalButton);
    expect(await screen.findByRole("status")).toHaveTextContent("Bado huwezi kufanya withdrawal");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("keeps a VIP request pending and refreshes history and the open receipt when admin marks paid", async () => {
    mocks.rpc.mockImplementation(async () => {
      mocks.history = [
        {
          id: "vip-withdrawal",
          amount: 500000,
          fee: 100000,
          net_amount: 400000,
          phone: "0712345678",
          status: "pending",
          created_at: "2026-10-26T12:00:00Z",
        },
      ];
      return { data: "vip-withdrawal", error: null };
    });
    await renderWithdrawal();
    fireEvent.change(screen.getByLabelText("Kiasi (TZS)"), { target: { value: "500000" } });
    fireEvent.change(screen.getByLabelText("Mtandao wa simu"), { target: { value: "vodacom" } });
    fireEvent.click(screen.getByRole("button", { name: "Withdrawal" }));
    expect(await screen.findByText("Pending", { selector: "article p" })).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("Pending");
    mocks.history = mocks.history.map((item) => ({ ...item, status: "paid" }));
    fireEvent(window, new Event("focus"));
    expect(await screen.findByText("Paid", { selector: "article p" })).toHaveClass("text-success");
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent("Paid"));
  });
});
