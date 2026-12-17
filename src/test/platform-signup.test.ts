import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  getSession: vi.fn(),
  getUser: vi.fn(),
  setSession: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signOut: mocks.signOut,
      getSession: mocks.getSession,
      getUser: mocks.getUser,
      setSession: mocks.setSession,
    },
  },
}));

import { platform } from "@/integrations/supabase/platform";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
});

describe("signup without an immediate session", () => {
  it("treats a successful registration as complete when email confirmation is pending", async () => {
    const user = {
      id: "new-user",
      email: "amina@example.com",
      user_metadata: { username: "amina" },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ data: { user, session: null } }, { status: 200 })),
    );

    const result = await platform.auth.signUp({
      email: user.email,
      password: "example-password",
      agreeTerms: true,
      options: { data: { username: user.user_metadata.username } },
    });

    expect(result.error).toBeNull();
    expect(result.data.user).toEqual(user);
    expect(result.data.session).toBeNull();
    expect(mocks.getUser).not.toHaveBeenCalled();
  });
});
