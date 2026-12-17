import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "@/components/gochati/AuthPage";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  signup: vi.fn(),
  navigate: vi.fn(),
  recover: vi.fn(),
  getSession: vi.fn(),
  accountLookup: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/integrations/supabase/platform", () => ({
  platform: {
    auth: {
      signInWithUsername: mocks.login,
      signUp: mocks.signup,
      getSession: mocks.getSession,
      getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.accountLookup,
        }),
      }),
    }),
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: mocks.recover,
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  },
}));
beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({
    data: { session: { user: { id: "user-1" } } },
    error: null,
  });
  mocks.accountLookup.mockResolvedValue({
    data: { account_status: "active", activation_paid: true },
    error: null,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Account screens", () => {
  it("logs in with a username rather than an email", async () => {
    mocks.login.mockResolvedValue({ error: null });
    render(<AuthPage mode="login" />);
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Amina" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "INGIA" }));
    await waitFor(() =>
      expect(mocks.login).toHaveBeenCalledWith({ username: "amina", password: "example-password" }),
    );
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/", replace: true }));
  });
  it("does not redirect when the login response has no persisted session", async () => {
    mocks.login.mockResolvedValue({ error: null });
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    render(<AuthPage mode="login" />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Amina" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "INGIA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Login haikukamilika");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("does not send users to payment when account verification fails", async () => {
    mocks.login.mockResolvedValue({ error: null });
    mocks.accountLookup.mockResolvedValue({ data: null, error: new Error("database unavailable") });
    render(<AuthPage mode="login" />);
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Amina" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "INGIA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("kuthibitisha akaunti");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("takes a newly saved account to activation payment", async () => {
    mocks.signup.mockResolvedValue({
      data: { session: { user: { id: "new-user" } } },
      error: null,
    });
    render(<AuthPage mode="register" />);
    for (const [label, value] of Object.entries({
      "Full name": "Amina Said",
      Email: "amina@example.test",
      Username: "amina",
      "Phone number": "0712345678",
      "Choose Country": "Tanzania",
      Password: "example-password",
      "Repeat password": "example-password",
    })) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "JISAJILI" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("HONGERA USAJILI WAKO UMEKAMILIKA")).toBeInTheDocument();
    expect(screen.getByText("ANZA KUCHATI NA ULIPWE SASA")).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "ENDELEA" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/payment",
        search: { type: "activation" },
        replace: true,
      }),
    );
    expect(mocks.signup).toHaveBeenCalledWith(expect.objectContaining({ agreeTerms: true }));
  });
  it("lets accounts awaiting email confirmation continue to sign in", async () => {
    mocks.signup.mockResolvedValue({ data: { session: null }, error: null });
    render(<AuthPage mode="register" />);
    for (const [label, value] of Object.entries({
      "Full name": "Amina Said",
      Email: "amina@example.test",
      Username: "amina",
      "Phone number": "0712345678",
      "Choose Country": "Tanzania",
      Password: "example-password",
      "Repeat password": "example-password",
    })) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "JISAJILI" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ENDELEA" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login", replace: true }),
    );
  });

  it("sends username-account password recovery by phone", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<AuthPage mode="login" />);
    fireEvent.click(screen.getByRole("button", { name: /Forgot password/ }));
    fireEvent.change(screen.getByLabelText("Namba ya simu"), {
      target: { value: "0712345678" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tuma password mpya kwa SMS" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/gochati-sms",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ action: "reset_password", phone: "0712345678" }),
        }),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("utapokea SMS");
  });
});
