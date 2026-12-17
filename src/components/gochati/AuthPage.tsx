import { hasActivationAccess } from "@/lib/activation-policy";
import { logoUrl } from "@/lib/gochati-media";
import { PasswordHelp } from "./AuthCallbacks";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { platform } from "@/integrations/supabase/platform";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { RegistrationSuccessDialog } from "./RegistrationSuccessDialog";

type Mode = "register" | "login" | "forgot" | "reset";
const countries = [
  "Tanzania",
  "Kenya",
  "Uganda",
  "Rwanda",
  "Burundi",
  "South Sudan",
  "Democratic Republic of the Congo",
  "Somalia",
];

export function AuthPage({ mode }: { mode: Mode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [signupComplete, setSignupComplete] = useState(false);
  const [signupHasSession, setSignupHasSession] = useState(false);
  const navigate = useNavigate();
  const register = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const password = String(form.get("password") ?? "");
    try {
      if (register) {
        if (!form.get("agree_terms"))
          throw new Error("Lazima ukubali Terms of Service kabla ya kujisajili.");
        if (password.length < 6) throw new Error("Password iwe na angalau herufi/namba 6.");
        if (password !== String(form.get("repeat_password") ?? ""))
          throw new Error("Password na Repeat Password hazifanani.");
        const username = value("username").toLowerCase();
        if (!/^[a-z0-9_]{3,30}$/.test(username))
          throw new Error("Username iwe na herufi, namba au _ (herufi 3–30).");
        const email = value("email").toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw new Error("Weka email halali, mfano jina@gmail.com.");
        const referralUsername =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("ref")?.trim().toLowerCase() || ""
            : "";
        const { data, error: signUpError } = await platform.auth.signUp({
          email: value("email").toLowerCase(),
          password,
          agreeTerms: !!form.get("agree_terms"),
          options: {
            data: {
              full_name: value("full_name"),
              username,
              phone: value("phone"),
              country: value("country"),
              referral_username: referralUsername || null,
            },
          },
        });
        if (signUpError) throw signUpError;
        setSignupHasSession(Boolean(data.session));
        setSignupComplete(true);
      } else if (mode === "login") {
        await supabase.auth.signOut({ scope: "local" });
        const { error: loginError } = await platform.auth.signInWithUsername({
          username: value("username").toLowerCase(),
          password,
        });
        if (loginError) throw loginError;
        const {
          data: { session },
          error: sessionError,
        } = await platform.auth.getSession();
        if (sessionError) {
          throw new Error("Imeshindikana kuthibitisha session yako. Tafadhali jaribu tena.");
        }
        const user = session?.user;
        if (!user) {
          throw new Error("Login haikukamilika. Tafadhali jaribu tena.");
        }

        const { data: account, error: accountError } = await platform
          .from("gochati_users")
          .select("account_status,activation_paid")
          .eq("id", user.id)
          .maybeSingle();
        if (accountError) {
          throw new Error("Imeshindikana kuthibitisha akaunti yako. Jaribu tena.");
        }
        if (!account) {
          throw new Error("Akaunti haijapatikana. Wasiliana na huduma kwa wateja.");
        }

        if (hasActivationAccess(account)) {
          await navigate({ to: "/", replace: true });
        } else {
          await navigate({ to: "/payment", search: { type: "activation" }, replace: true });
        }
      } else if (mode === "forgot") {
        throw new Error(
          "Wasiliana na huduma kwa wateja ili kusaidiwa kurejesha password ya akaunti ya username.",
        );
      } else {
        throw new Error("Fungua kiungo halali cha kurejesha password kwanza.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Imeshindikana. Jaribu tena.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page auth-register">
      <section className="auth-content">
        <img
          src={logoUrl}
          alt="Gochati"
          width={88}
          height={88}
          className="mx-auto mb-4 rounded-2xl object-contain"
        />
        <h1>
          {register
            ? "Fungua Akaunti"
            : mode === "login"
              ? "Ingia kwenye Akaunti"
              : "Rejesha Password"}
        </h1>
        <p className="auth-subtitle">
          {register
            ? "Jisajili sasa kuweza kuendelea kuchat na kulipwa."
            : "Tumia username na password ulizotumia wakati wa usajili."}
        </p>
        <form method="post" onSubmit={submit}>
          {register && (
            <>
              <label className="auth-field">
                <span>Full name</span>
                <div className="auth-input">
                  <input
                    name="full_name"
                    placeholder="Majina yako kamili"
                    autoComplete="name"
                    required
                  />
                </div>
              </label>
              <label className="auth-field">
                <span>Email</span>
                <div className="auth-input">
                  <input
                    name="email"
                    type="email"
                    placeholder="jina@gmail.com"
                    autoComplete="email"
                    required
                  />
                </div>
              </label>
              <label className="auth-field">
                <span>Username</span>
                <div className="auth-input">
                  <input
                    name="username"
                    placeholder="Chagua username"
                    autoComplete="username"
                    minLength={3}
                    maxLength={30}
                    required
                  />
                </div>
              </label>
              <label className="auth-field">
                <span>Phone number</span>
                <div className="auth-input">
                  <input
                    name="phone"
                    placeholder="0712345678"
                    type="tel"
                    autoComplete="tel"
                    pattern="[+]?[0-9 ]{9,16}"
                    required
                  />
                </div>
              </label>
              <label className="auth-field">
                <span>Choose Country</span>
                <div className="auth-input">
                  <select name="country" defaultValue="" required>
                    <option value="" disabled>
                      Chagua nchi
                    </option>
                    {countries.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </>
          )}
          {!register && (
            <label className="auth-field">
              <span>Username</span>
              <div className="auth-input">
                <input
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Username yako"
                  required
                />
              </div>
            </label>
          )}
          {mode !== "forgot" && (
            <>
              <label className="auth-field">
                <span>Password</span>
                <div className="auth-input">
                  <input
                    name="password"
                    type="password"
                    autoComplete={register ? "new-password" : "current-password"}
                    minLength={6}
                    placeholder="Password (angalau herufi 6)"
                    required
                  />
                </div>
              </label>
              {register && (
                <label className="auth-field">
                  <span>Repeat password</span>
                  <div className="auth-input">
                    <input
                      name="repeat_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={6}
                      placeholder="Rudia password"
                      required
                    />
                  </div>
                </label>
              )}
            </>
          )}
          {register && (
            <label className="mt-3 mb-4 flex items-start gap-2 text-sm leading-5">
              <input
                name="agree_terms"
                type="checkbox"
                required
                className="mt-1 size-4 accent-primary"
              />
              <span>
                Nimekubali{" "}
                <Link to="/terms" className="font-semibold underline underline-offset-2">
                  Terms of Service za Gochati
                </Link>{" "}
                na nimeelewa masharti ya matumizi ya huduma.
              </span>
            </label>
          )}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="auth-message" role="status">
              {message}
            </p>
          )}
          <Button variant="reference" type="submit" disabled={busy} className="auth-submit">
            {busy ? "Subiri..." : register ? "JISAJILI" : "INGIA"}
          </Button>
        </form>
        {!register && <PasswordHelp />}
        <p className="auth-footer">
          {register ? (
            <>
              Una akaunti tayari?{" "}
              <Button asChild variant="reference">
                <Link to="/login">Ingia hapa</Link>
              </Button>
            </>
          ) : (
            <>
              Huna akaunti?{" "}
              <Button asChild variant="reference">
                <Link to="/register">Jisajili hapa</Link>
              </Button>
            </>
          )}
        </p>
      </section>
      <RegistrationSuccessDialog
        open={signupComplete}
        onContinue={() => {
          setSignupComplete(false);
          if (signupHasSession) {
            void navigate({ to: "/payment", search: { type: "activation" }, replace: true });
          } else {
            void navigate({ to: "/login", replace: true });
          }
        }}
      />
    </main>
  );
}
