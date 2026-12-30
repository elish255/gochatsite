import { AdminActivationFee } from "@/components/gochati/AdminActivationFee";
import { AdminPaymentProvider } from "@/components/gochati/AdminPaymentProvider";
import { AdminCareNotifications, AdminCustomerCare, AdminPhoneBans } from "@/components/gochati/AdminCustomerCare";
import { logoUrl } from "@/lib/gochati-media";
import { PasswordHelp } from "@/components/gochati/AuthCallbacks";
import { AdminOverview } from "@/components/gochati/AdminOverview";
import { AdminDataPanels } from "@/components/gochati/AdminDataPanels";
import { AdminSupportDialog } from "@/components/gochati/AdminSupportDialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { AdminSms } from "@/components/gochati/AdminSms";
import { AdminPaymentPrices } from "@/components/gochati/AdminPaymentPrices";
import { AdminHomeMedia } from "@/components/gochati/AdminHomeMedia";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { platform } from "@/integrations/supabase/platform";
import { getWithdrawalNetworkLabel } from "@/lib/withdrawal-network";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  RefreshCw,
  UserCheck,
  UserX,
  BadgeCheck,
  Crown,
  CirclePlus,
  Ban,
  Trash2,
  Menu,
  Users,
  Search,
  LayoutDashboard,
  CreditCard,
  Bell,
  MessageSquare,
  Wallet,
  Images,
  LogOut,
  ArrowUpRight,
  Eye,
  BarChart3,
  Radio,
  UserRound,
  Megaphone,
  Smartphone,
} from "lucide-react";
export const Route = createFileRoute("/admin")({ component: AdminPage });
type Audience = "all" | "premium" | "normal" | "active" | "inactive" | "active_normal";
function AdminPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [detailOpenId, setDetailOpenId] = useState<string | null>(null);
  const [detailDrafts, setDetailDrafts] = useState<
    Record<string, { full_name: string; username: string; phone: string; country: string }>
  >({});
  const [detailBusy, setDetailBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [smsRecipient, setSmsRecipient] = useState<{
    id: string;
    name: string;
    phone: string;
  } | null>(null);
  const [supportTarget, setSupportTarget] = useState<any>(null);
  const [supportData, setSupportData] = useState<any>(null);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState("");
  const [withdrawalBusy, setWithdrawalBusy] = useState("");
  const [section, setSection] = useState("dashboard");
  const [userView, setUserView] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [searchRows, setSearchRows] = useState<any[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentBusy, setPaymentBusy] = useState("");
  const [rows, setRows] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  const [broadcast, setBroadcast] = useState("");
  const [audience, setAudience] = useState<Audience>("all");
  const [notifyUser, setNotifyUser] = useState<{ id: string; name: string } | null>(null);
  const [userMessage, setUserMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [balanceAdjustments, setBalanceAdjustments] = useState<Record<string, string>>({});
  const [balanceBusy, setBalanceBusy] = useState<string>("");
  const [vipDrafts, setVipDrafts] = useState<Record<string, string>>({});
  const [vipBusy, setVipBusy] = useState("");
  async function saveVipOverride(id: string, clear = false) {
    const raw = vipDrafts[id];
    const amount = clear ? null : Number(raw);
    if (!clear && (!Number.isInteger(amount) || (amount as number) < 100 || (amount as number) > 10_000_000)) {
      setNotice("Weka kiasi sahihi cha VIP (TZS 100 hadi 10,000,000).");
      return;
    }
    setVipBusy(id);
    const { data, error } = await platform
      .from("gochati_users")
      .update({ vip_amount_override: amount })
      .eq("id", id)
      .select("id,vip_amount_override")
      .maybeSingle();
    setVipBusy("");
    if (error || !data) {
      setNotice("Imeshindwa kubadilisha kiasi cha VIP: " + (error?.message || "hakuna ruhusa"));
      return;
    }
    const update = (list: any[]) =>
      list.map((r) => (r.id === id ? { ...r, vip_amount_override: data.vip_amount_override } : r));
    setRows(update);
    setSearchRows((prev) => (prev ? update(prev) : prev));
    setVipDrafts((prev) => ({ ...prev, [id]: "" }));
    setNotice(
      data.vip_amount_override
        ? `Kiasi cha VIP kwa mtumiaji huyu sasa ni TZS ${Number(data.vip_amount_override).toLocaleString("en-US")}.`
        : "Mtumiaji huyu sasa analipa bei ya kawaida ya VIP.",
    );
  }
  async function openSupportView(target: any) {
    setSupportTarget(target);
    setSupportData(null);
    setSupportError("");
    setSupportOpen(true);
    setSupportBusy(true);

    try {
      const { data: sessionData, error: sessionError } = await platform.auth.getSession();
      const session = sessionData?.session;

      if (sessionError || !session?.access_token) {
        throw new Error("Session ya Admin imeisha. Ingia tena.");
      }

      const response = await fetch("/api/gochati-admin-support", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ targetUserId: target.id }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.message || "Imeshindwa kufungua dashboard ya mtumiaji.");
      }

      setSupportData(result);
    } catch (error: any) {
      setSupportError(error?.message || "Imeshindwa kufungua dashboard ya mtumiaji.");
    } finally {
      setSupportBusy(false);
    }
  }

  async function load() {
    let authTimeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const { data: { user: current } } = await Promise.race([
        platform.auth.getUser(),
        new Promise<Awaited<ReturnType<typeof platform.auth.getUser>>>(
          (_, reject) => {
            authTimeout = setTimeout(
              () => reject(new Error("Uthibitishaji umechukua muda mrefu. Jaribu kuingia tena.")),
              10000,
            );
          },
        ),
      ]);
      setUser(current);
      if (!current) {
        setAuthorized(false);
        return;
      }
      const { data: admin, error: adminError } = await platform
        .from("gochati_admins")
        .select("user_id")
        .eq("user_id", current.id)
        .maybeSingle();
      if (adminError || !admin) {
        console.error("GOCHATI ADMIN CHECK:", {
          userId: current.id,
          email: current.email,
          adminError,
          admin,
        });
        setNotice(
          adminError
            ? "Admin check error: " + adminError.message
            : "User ID haijapatikana kwenye gochati_admins: " + current.id,
        );
        setAuthorized(false);
        return;
      }
      setAuthorized(true);
      const [u, w] = await Promise.all([
        platform
          .from("gochati_users")
          .select(
            "id,full_name,username,phone,country,account_status,activation_paid,is_premium,is_vip,vip_tax_paid,vip_amount_override,payment_blocked,payment_push_attempts,referral_count,balance,created_at,withdrawals_enabled,calls_enabled,chat_enabled,referrals_enabled,payments_enabled",
          )
          .order("created_at", { ascending: false })
          .limit(1000),
        platform
          .from("gochati_withdrawals")
          .select("id,user_id,username,amount,status,created_at,phone,network")
          .order("created_at", { ascending: false })
          .limit(1000),
      ]);
      const paymentsResult = await platform
        .from("gochati_payments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      setPayments(paymentsResult.data || []);
      if (u.error || w.error || paymentsResult.error)
        setNotice(
          u.error?.message ||
            w.error?.message ||
            paymentsResult.error?.message ||
            "Imeshindwa kupakia data.",
        );
      setRows(u.data || []);
      setWithdrawals(w.data || []);
    } catch (error) {
      setUser(null);
      setAuthorized(false);
      setNotice(
        error instanceof Error
          ? error.message
          : "Imeshindwa kuthibitisha akaunti ya admin.",
      );
    } finally {
      if (authTimeout) clearTimeout(authTimeout);
      setReady(true);
    }
  }
  const [careUserId, setCareUserId] = useState<string | undefined>();
  useEffect(() => {
    void load();
    if (new URLSearchParams(window.location.search).has("customer-care")) setSection("customer-care");
  }, []);
  useEffect(() => {
    setSelectedIds([]);
  }, [search, filter, authorized]);
  async function deleteSelected() {
    if (deleting || !selectedIds.length) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const { data, error } = await platform.rpc("gochati_admin_delete_users", {
        user_ids: selectedIds,
      });
      if (error) {
        setDeleteError(error.message);
        return;
      }
      const result = data as { deleted: string[]; failed: string[] };
      const deleted = new Set<string>(result.deleted);
      setRows((previous) => previous.filter((row) => !deleted.has(row.id)));
      setSearchRows((previous) => previous?.filter((row) => !deleted.has(row.id)) ?? null);
      setSelectedIds(result.failed);
      setDeleteOpen(false);
      setNotice(
        `Akaunti zilizofutwa: ${result.deleted.length}.` +
          (result.failed.length
            ? ` Zilizoshindikana: ${result.failed.length}. Zimebaki na tiki; jaribu tena.`
            : ""),
      );
      if (notifyUser && deleted.has(notifyUser.id)) setNotifyUser(null);
      if (smsRecipient && deleted.has(smsRecipient.id)) setSmsRecipient(null);
      await load();
    } finally {
      setDeleting(false);
    }
  }
  async function login(e: FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setNotice("");
    const { error } = email.includes("@")
      ? await platform.auth.signInWithPassword({ email: email.trim(), password })
      : await platform.auth.signInWithUsername({ username: email.trim(), password });
    setLoggingIn(false);
    if (error) {
      setNotice("Username/email au password si sahihi.");
      return;
    }
    await load();
  }
  async function updateUser(id: string, patch: Record<string, unknown>) {
    // VIP is also a premium tier; keep both flags consistent.
    const changes = patch["is_vip"] === true ? { ...patch, is_premium: true } : patch;
    const { data, error } = await platform
      .from("gochati_users")
      .update(changes)
      .eq("id", id)
      .select("id,is_premium,is_vip,vip_tax_paid,account_status")
      .maybeSingle();
    if (error) {
      setNotice("Imeshindwa kuhifadhi mabadiliko: " + error.message);
      return;
    }
    if (!data) {
      setNotice("Hakuna akaunti iliyobadilishwa. Hakiki ruhusa za Admin na user ID.");
      return;
    }
    setNotice(
      `Imehifadhiwa: Premium ${data.is_premium ? "NDIYO" : "HAPANA"}, VIP ${data.is_vip ? "NDIYO" : "HAPANA"}, Tax Paid ${data.vip_tax_paid ? "NDIYO" : "HAPANA"}. Dashboard ya mtumiaji itasasishwa akifungua upya.`,
    );
    await load();
  }
  function toggleDetailEditor(u: (typeof rows)[number]) {
    if (detailOpenId === u.id) {
      setDetailOpenId(null);
      return;
    }
    setDetailDrafts((prev) => ({
      ...prev,
      [u.id]: {
        full_name: u.full_name ?? "",
        username: u.username ?? "",
        phone: u.phone ?? "",
        country: u.country ?? "",
      },
    }));
    setDetailOpenId(u.id);
  }
  async function saveUserDetails(id: string) {
    const draft = detailDrafts[id];
    if (!draft) return;
    const patch = {
      full_name: draft.full_name.trim(),
      username: draft.username.trim().toLowerCase(),
      phone: draft.phone.trim(),
      country: draft.country.trim(),
    };
    if (!patch.full_name || !patch.username) {
      setNotice("Jina kamili na username haviwezi kuwa tupu.");
      return;
    }
    setDetailBusy(id);
    await updateUser(id, patch);
    setDetailBusy(null);
    setDetailOpenId(null);
  }
  async function toggleUserFeature(
    userId: string,
    feature: "withdrawals_enabled" | "calls_enabled" | "chat_enabled" | "referrals_enabled" | "payments_enabled",
    enabled: boolean,
  ) {
    const labels = {
      withdrawals_enabled: "Withdrawal",
      calls_enabled: "Sauti/video",
      chat_enabled: "Chat na ujumbe",
      referrals_enabled: "Referral/mapato",
      payments_enabled: "Malipo/activation",
    } as const;
    const { data: sessionData, error: sessionError } = await platform.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (sessionError || !token) {
      setNotice("Session ya Admin imeisha. Ingia tena.");
      return;
    }

    const response = await fetch("/api/gochati-admin-support", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "feature_update",
        targetUserId: userId,
        feature,
        enabled: !enabled,
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      setNotice(`Imeshindwa kubadilisha ${labels[feature]}: ${result?.message || "hitilafu ya seva"}`);
      return;
    }
    setRows((current) => current.map((row) => row.id === userId ? { ...row, [feature]: !enabled } : row));
    setSearchRows((current) => current?.map((row) => row.id === userId ? { ...row, [feature]: !enabled } : row) ?? null);
    setNotice(`${labels[feature]} ${!enabled ? "imewashwa" : "imezimwa"} kwa akaunti hii.`);
  }

  async function adjustBalance(id: string, current: number, mode: "add" | "subtract") {
    const amount = Number(balanceAdjustments[id] || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice("Weka kiasi sahihi cha kuongeza au kupunguza balance.");
      return;
    }
    if (mode === "subtract" && amount > current) {
      setNotice("Kiasi cha kupunguza hakiwezi kuzidi balance ya mtumiaji.");
      return;
    }
    setBalanceBusy(id);
    setNotice("");
    const { data: savedBalance, error } = await platform.rpc("gochati_admin_adjust_balance", {
      user_id: id,
      delta: mode === "add" ? amount : -amount,
    });
    setBalanceBusy("");
    if (error) {
      setNotice("Imeshindwa kubadilisha balance: " + error.message);
      return;
    }
    setNotice(`Balance imesasishwa: TZS ${Number(savedBalance).toLocaleString()}.`);
    setBalanceAdjustments((prev) => ({ ...prev, [id]: "" }));
    await load();
  }
  async function notify() {
    if (!broadcast.trim()) {
      setNotice("Andika ujumbe kwanza.");
      return;
    }
    setSending(true);
    const { data, error } = await platform.rpc("gochati_broadcast", {
      audience,
      message: broadcast.trim(),
    });
    setSending(false);
    setNotice(error?.message || `Notification imetumwa kwa watumiaji ${data}.`);
    if (!error) setBroadcast("");
  }

  async function notifySelected() {
    if (!notifyUser || !userMessage.trim()) {
      setNotice("Andika ujumbe wa kumtumia mtumiaji.");
      return;
    }
    setSending(true);
    const { error } = await platform
      .from("gochati_notifications")
      .insert({ user_id: notifyUser.id, message: userMessage.trim() });
    setSending(false);
    if (error) {
      setNotice("Imeshindwa kutuma notification: " + error.message);
      return;
    }
    setNotice("Notification imetumwa kwa " + notifyUser.name + ".");
    setNotifyUser(null);
    setUserMessage("");
  }
  async function markPaid(id: string) {
    if (withdrawalBusy) return;
    setWithdrawalBusy(id);
    const { data, error } = await platform
      .from("gochati_withdrawals")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", id);
    setWithdrawalBusy("");
    setNotice(
      error?.message ||
        (!data?.length
          ? "Withdrawal hii tayari imeshughulikiwa."
          : data[0].sms_status === "queued"
            ? "Withdrawal imewekwa Paid. SMS imekubaliwa kutumwa."
            : "Withdrawal imewekwa Paid lakini SMS imeshindikana. Tumia Tuma SMS kwa mtumiaji huyu baada ya kukagua huduma."),
    );
    await load();
  }
  const activeRows = useMemo(
    () => rows.filter((u) => u.account_status === "active"),
    [rows],
  );
  const inactiveRows = useMemo(
    () => rows.filter((u) => u.account_status !== "active"),
    [rows],
  );
  useEffect(() => {
    if (!authorized || !search.trim()) {
      setSearchRows(null);
      setSearching(false);
      setSearchError("");
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const { data, error } = await platform
        .from("gochati_users")
        .select("*")
        .search(search.trim())
        .order("created_at", { ascending: false })
        .limit(1000);
      if (!cancelled) {
        setSearchRows(data || []);
        setSearchError(error?.message || "");
        setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, authorized, rows]);
  const visibleRows = (searchRows ?? rows).filter(
    (u) =>
      (userView === "all" ||
        userView === "balance" ||
        userView === "delete" ||
        (userView === "premium" && !u.is_premium) ||
        (userView === "vip" && !u.is_vip) ||
        (userView === "tax" && !u.vip_tax_paid) ||
        (userView === "banned" && u.account_status === "banned")) &&
      (filter === "all" ||
        (filter === "active"
          ? u.account_status === "active"
          : u.account_status !== "active")),
  );
  if (!ready)
    return (
      <main className="auth-page" aria-busy="true">
        <section className="auth-content">
          <h1>Gochati Admin</h1>
          <p className="auth-subtitle" role="status">
            Inakagua akaunti na ruhusa...
          </p>
          <div className="h-12 animate-pulse rounded-xl bg-muted" />
          <div className="mt-4 h-12 animate-pulse rounded-xl bg-muted" />
        </section>
      </main>
    );
  if (!user || !authorized)
    return (
      <main className="auth-page">
        <section className="auth-content">
          <img
            src={logoUrl}
            alt="Gochati.online"
            width={88}
            height={88}
            className="mx-auto mb-4 rounded-2xl object-contain"
          />
          <h1>Gochati Admin Login</h1>
          <p className="auth-subtitle">Ingia kwa email na password ya admin iliyoidhinishwa.</p>
          {notice && (
            <p role="status" className="auth-error">
              {notice}
            </p>
          )}
          <form onSubmit={login}>
            <label className="auth-field">
              <span>Email ya admin</span>
              <div className="auth-input">
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                  placeholder="admin@example.com"
                />
              </div>
            </label>
            <label className="auth-field">
              <span>Password</span>
              <div className="auth-input">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
            </label>
            <Button className="auth-submit" type="submit" disabled={loggingIn}>
              {loggingIn ? "Inaingia..." : "INGIA ADMIN"}
            </Button>
          </form>
          <PasswordHelp />
        </section>
      </main>
    );
  function navigate(id: string, nextFilter: "all" | "active" | "inactive" = "all", view = "all") {
    setSection(id);
    setFilter(nextFilter);
    setUserView(view);
  setSelectedIds([]);
  setSmsRecipient(null);
  setSupportOpen(false);
  setSupportTarget(null);
  setSupportData(null);
  setSupportError("");
  setMenuOpen(false);
  }
  const navigation = (
    <>
      <a href="/" className="admin-brand">
        <img src={logoUrl} alt="Gochati.online" width={46} height={46} />
        <span>
          Gochati<small>Admin Control</small>
        </span>
      </a>
      <p className="admin-nav-label">MWANZO</p>
      <nav aria-label="Sehemu za admin">
        <Button
          variant="ghost"
          className="admin-nav-button"
          aria-current={section === "dashboard" ? "page" : undefined}
          onClick={() => navigate("dashboard")}
        >
          <LayoutDashboard size={21} />
          Dashboard
        </Button>
        <p className="admin-nav-label">WATUMIAJI</p>
        {[
          {
            label: "Total Referral",
            icon: Users,
            count: rows.length,
            filter: "all" as const,
            view: "all",
          },
          {
            label: "Active Referral",
            icon: UserCheck,
            count: activeRows.length,
            filter: "active" as const,
            view: "all",
          },
          {
            label: "Inactive Referral",
            icon: UserX,
            count: inactiveRows.length,
            filter: "inactive" as const,
            view: "all",
          },
          {
            label: "Approve Premium",
            icon: BadgeCheck,
            count: rows.filter((u) => !u.is_premium).length,
            filter: "all" as const,
            view: "premium",
          },
          {
            label: "Approve V.I.P",
            icon: Crown,
            count: rows.filter((u) => !u.is_vip).length,
            filter: "all" as const,
            view: "vip",
          },
          {
            label: "Tax Verification",
            icon: BadgeCheck,
            count: rows.filter((u) => !u.vip_tax_paid).length,
            filter: "all" as const,
            view: "tax",
          },
          {
            label: "Add / Reduce Amount",
            icon: CirclePlus,
            count: undefined,
            filter: "all" as const,
            view: "balance",
          },
          {
            label: "Banned Accounts",
            icon: Ban,
            count: rows.filter((u) => u.account_status === "banned").length,
            filter: "all" as const,
            view: "banned",
          },
          {
            label: "Delete Account",
            icon: Trash2,
            count: undefined,
            filter: "all" as const,
            view: "delete",
          },
        ].map(({ label, icon: Icon, count, filter: nextFilter, view }) => (
          <Button
            key={label}
            variant="ghost"
            className="admin-nav-button"
            aria-current={
              section === "users" && filter === nextFilter && userView === view ? "page" : undefined
            }
            onClick={() => navigate("users", nextFilter, view)}
          >
            <Icon size={21} />
            <span>{label}</span>
            {count !== undefined && <span className="admin-nav-count">{count}</span>}
          </Button>
        ))}
        <p className="admin-nav-label">HUDUMA</p>
        {[
          { id: "customer-care", label: "Customer care", icon: MessageSquare },
          { id: "phone-bans", label: "Namba zilizozuiwa", icon: Ban },
          { id: "payments", label: "Malipo", icon: CreditCard },
          { id: "payment-numbers", label: "Lipa Namba", icon: Smartphone },
          { id: "home-media", label: "Media ya nyumbani", icon: Images },
          { id: "stats", label: "Analytics", icon: BarChart3 },
          { id: "sessions", label: "Online sessions", icon: Radio },
          { id: "guests", label: "Wageni", icon: UserRound },
          { id: "announcements", label: "Matangazo / Push", icon: Megaphone },
          { id: "messages", label: "Notifications", icon: Bell },
          { id: "sms", label: "SMS", icon: MessageSquare },
          { id: "withdrawals", label: "Withdrawal", icon: Wallet },
        ].map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            variant="ghost"
            className="admin-nav-button"
            aria-current={section === id ? "page" : undefined}
            onClick={() => navigate(id)}
          >
            <Icon size={21} />
            {label}
          </Button>
        ))}
      </nav>
      <div className="admin-sidebar-footer">
        <a href="/" className="flex items-center gap-2 text-sm">
          <ArrowUpRight size={16} /> Fungua tovuti
        </a>
        <Button
          variant="ghost"
          className="admin-nav-button mt-3"
          onClick={async () => {
            await platform.auth.signOut();
            setUser(null);
            setAuthorized(false);
            setRows([]);
          }}
        >
          <LogOut size={21} /> Logout
        </Button>
      </div>
    </>
  );
  return (
    <main className="admin-workspace">
      <aside className="admin-sidebar admin-desktop-sidebar">{navigation}</aside>
      <div className="admin-content">
        <div className="admin-topbar">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="admin-menu-trigger"
                aria-label="Menyu ya admin"
              >
                <Menu size={25} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="admin-drawer">
              <SheetTitle className="sr-only">Menyu ya admin</SheetTitle>
              <SheetDescription className="sr-only">
                Chagua sehemu ya kusimamia Gochati.
              </SheetDescription>
              <div className="admin-sidebar">{navigation}</div>
            </SheetContent>
          </Sheet>
          <div className="admin-search">
            <Search size={20} />
            <input
              type="search"
              aria-label="Tafuta watumiaji"
              placeholder="Tafuta mtumiaji..."
              maxLength={100}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSection("users");
                setUserView("all");
                setFilter("all");
              }}
            />
            {search && (
              <Button variant="ghost" size="sm" onClick={() => setSearch("")}>
                Futa
              </Button>
            )}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="admin-refresh"
            aria-label="Pakia upya takwimu"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await load();
              } finally {
                setRefreshing(false);
              }
            }}
          >
            <RefreshCw size={20} className={refreshing ? "animate-spin" : ""} />
          </Button>
        </div>
        <section className="admin-main">
          <header className="admin-heading">
            <div>
              <p className="admin-eyebrow">
                <LayoutDashboard size={14} /> DASHBOARD
              </p>
              <h1>
                {section === "dashboard"
                  ? "Dashboard"
                  : section === "users"
                    ? "Watumiaji"
                    : section === "payments"
                      ? "Malipo ya huduma"
                        : section === "messages" || section === "sms" || section === "customer-care" || section === "phone-bans"
                          ? "Mawasiliano"
                          : section === "stats"
                            ? "Analytics"
                            : section === "sessions"
                              ? "Online sessions"
                              : section === "guests"
                                ? "Wageni wa tovuti"
                                : section === "announcements"
                                  ? "Matangazo na push"
                                  : section === "payment-numbers"
                                    ? "Lipa Namba"
                                    : section === "home-media"
                                      ? "Media ya nyumbani"
                                      : "Maombi ya withdrawal"}
              </h1>
              <p className="text-sm text-muted-foreground mt-2">
                {section === "dashboard"
                  ? "Muhtasari wa mapato, watumiaji na maombi yanayosubiri."
                  : "Dhibiti akaunti, huduma na mawasiliano ya Gochati.online."}
              </p>
            </div>
            <span className="admin-session">
              <span /> Admin
            </span>
          </header>
          <p className="admin-disclosure">Balance na withdrawal hazitumi pesa halisi.</p>
          {notice && (
            <p role="status" className="auth-message">
              {notice}
            </p>
          )}
          {ready && (
            <>
              <AdminCareNotifications onOpen={(userId) => { setCareUserId(userId); navigate("customer-care"); }} />
              {section === "customer-care" && <AdminCustomerCare {...(careUserId ? { userId: careUserId } : {})} />}
              {section === "phone-bans" && <AdminPhoneBans />}
              {section === "dashboard" && (
                <>
                  <AdminActivationFee />
                  <AdminPaymentProvider />
                  <AdminPaymentPrices vipOnly />
                </>
              )}
              {section === "dashboard" && (
                <AdminOverview
                  users={rows}
                  payments={payments}
                  onUsers={(nextFilter) => navigate("users", nextFilter)}
                />
              )}
              {(section === "stats" || section === "sessions" || section === "guests" || section === "announcements" || section === "payment-numbers") && user?.id && (
                <AdminDataPanels section={section} adminId={user.id} users={rows} payments={payments} />
              )}
              {section === "home-media" && <AdminHomeMedia />}
              {section === "sms" && (
                <>
                  {smsRecipient && (
                    <Button variant="outline" onClick={() => setSmsRecipient(null)}>
                      Rudi kwenye SMS za makundi
                    </Button>
                  )}
                  <AdminSms key={smsRecipient?.id || "groups"} recipient={smsRecipient} />
                </>
              )}
              {section === "payments" && (
                <>
                  <AdminActivationFee />
                  <AdminPaymentProvider />
                  <AdminPaymentPrices />
                </>
              )}
              {section === "payments" && (
                <section className="card-soft mt-4 p-4">
                  <h2 className="text-xl font-bold">Malipo ya SplashPay</h2>
                  <p className="text-sm">
                    Ada za Premium na VIP. Uthibitisho unatoka SplashPay.
                  </p>
                  {payments.length === 0 ? (
                    <p>Hakuna malipo bado.</p>
                  ) : (
                    payments.map((payment) => (
                      <article key={payment.id} className="mt-3 border-t border-border pt-3">
                        <strong>
                          {payment.purpose} · TZS {Number(payment.amount).toLocaleString()}
                        </strong>
                        <p>
                          {rows.find((row) => row.id === payment.user_id)?.email || payment.user_id}
                        </p>
                        <p className="break-all">{payment.order_id}</p>
                        <p>
                          {payment.phone} · {payment.status} ·{" "}
                          {new Date(payment.created_at).toLocaleString()}
                        </p>
                        <Button
                          variant="outline"
                          disabled={paymentBusy === payment.id || payment.status === "success"}
                          onClick={async () => {
                            setPaymentBusy(payment.id);
                            try {
                              const { data: sessionData, error: sessionError } =
                                await platform.auth.getSession();
                              if (sessionError || !sessionData.session?.access_token) {
                                throw new Error("Session ya Admin imeisha. Ingia tena.");
                              }
                              const response = await fetch("/api/gochati-payment", {
                                method: "POST",
                                headers: {
                                  "Content-Type": "application/json",
                                  Authorization: `Bearer ${sessionData.session.access_token}`,
                                },
                                body: JSON.stringify({
                                  action: "status",
                                  reference: payment.order_id,
                                }),
                              });
                              const data = await response.json();
                              if (!response.ok) throw new Error(data.message);
                              setNotice("Hali ya malipo: " + data.payment_status);
                              await load();
                            } catch (e) {
                              setNotice(
                                e instanceof Error
                                  ? e.message
                                  : "Imeshindikana kuthibitisha malipo.",
                              );
                            } finally {
                              setPaymentBusy("");
                            }
                          }}
                        >
                          Thibitisha kupitia SplashPay
                        </Button>
                      </article>
                    ))
                  )}
                </section>
              )}
              {section === "users" && (
                <div className="admin-metrics grid gap-3 sm:grid-cols-3">
                  <button className="card-soft p-4 text-left" onClick={() => setFilter("all")}>
                    <p className="text-sm">Watumiaji wote</p>
                    <strong className="text-2xl">{rows.length}</strong>
                  </button>
                  <button className="card-soft p-4 text-left" onClick={() => setFilter("active")}>
                    <p className="text-sm">Active users</p>
                    <strong className="text-2xl text-emerald-600">{activeRows.length}</strong>
                  </button>
                  <button className="card-soft p-4 text-left" onClick={() => setFilter("inactive")}>
                    <p className="text-sm">Inactive users</p>
                    <strong className="text-2xl text-amber-600">{inactiveRows.length}</strong>
                  </button>
                </div>
              )}
              {section === "messages" && (
                <div className="card-soft mt-4 p-4">
                  <h2 className="font-bold">Tuma notification</h2>
                  <textarea
                    className="mt-2 w-full rounded-xl border p-3 bg-background text-foreground"
                    value={broadcast}
                    onChange={(e) => setBroadcast(e.target.value)}
                    placeholder="Andika ujumbe..."
                  />
                  <label className="mt-3 block text-sm font-semibold">Wapokeaji</label>
                  <select
                    className="mt-1 w-full rounded-xl border p-3 bg-background text-foreground"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as Audience)}
                  >
                    <option value="all">Watumiaji wote</option>
                    <option value="premium">Premium users tu</option>
                    <option value="normal">Normal users tu</option>
                    <option value="active">Active users tu</option>
                    <option value="active_normal">Active watumiaji wa kawaida tu</option>
                    <option value="inactive">Akaunti zisizo active</option>
                  </select>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button disabled={sending} onClick={() => void notify()}>
                      {sending ? "Inatuma..." : "Tuma notification"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        await platform.auth.signOut();
                        setUser(null);
                        setAuthorized(false);
                        setRows([]);
                      }}
                    >
                      Toka
                    </Button>
                  </div>
                </div>
              )}
              {notifyUser && (
                <div
                  className="card-soft mt-4 p-4"
                  role="dialog"
                  aria-label="Tuma notification kwa mtumiaji"
                >
                  <h2 className="font-bold">Tuma notification kwa {notifyUser.name}</h2>
                  <textarea
                    className="mt-2 w-full rounded-xl border p-3 bg-background text-foreground"
                    value={userMessage}
                    onChange={(e) => setUserMessage(e.target.value)}
                    placeholder="Andika ujumbe wa kumtumia mtumiaji..."
                  />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      disabled={sending || !userMessage.trim()}
                      onClick={() => void notifySelected()}
                    >
                      {sending ? "Inatuma..." : "Tuma ujumbe"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setNotifyUser(null);
                        setUserMessage("");
                      }}
                    >
                      Ghairi
                    </Button>
                  </div>
                </div>
              )}
              {section === "users" && (
                <>
                  {searching && (
                    <p role="status" className="text-sm text-muted-foreground">
                      Inatafuta watumiaji...
                    </p>
                  )}
                  {searchError && (
                    <p role="alert" className="auth-error">
                      {searchError}
                    </p>
                  )}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-bold">Watumiaji ({visibleRows.length})</h2>
                    <div className="flex gap-2">
                      <Button
                        variant={filter === "all" ? "default" : "outline"}
                        onClick={() => setFilter("all")}
                      >
                        Wote
                      </Button>
                      <Button
                        variant={filter === "active" ? "default" : "outline"}
                        onClick={() => setFilter("active")}
                      >
                        Active
                      </Button>
                      <Button
                        variant={filter === "inactive" ? "default" : "outline"}
                        onClick={() => setFilter("inactive")}
                      >
                        Inactive
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
                    <p className="text-sm">
                      Weka tiki kwenye akaunti unazotaka kufuta (hadi 100). Zilizochaguliwa:{" "}
                      {selectedIds.length}
                    </p>
                    <Button
                      variant="destructive"
                      disabled={!selectedIds.length || searching || deleting}
                      onClick={() => {
                        setDeleteError("");
                        setDeleteOpen(true);
                      }}
                    >
                      Delete account ({selectedIds.length})
                    </Button>
                    {selectedIds.length > 0 && (
                      <Button
                        variant="outline"
                        disabled={deleting}
                        onClick={() => setSelectedIds([])}
                      >
                        Ondoa tiki zote
                      </Button>
                    )}
                  </div>
                  <AlertDialog
                    open={deleteOpen}
                    onOpenChange={(open) => {
                      if (!deleting) setDeleteOpen(open);
                    }}
                  >
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Futa akaunti {selectedIds.length}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Akaunti zilizochaguliwa pamoja na historia ya chat, arifa, malipo na
                          withdrawal zitafutwa. Hatua hii haiwezi kutenguliwa.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <ul className="max-h-48 overflow-auto text-sm">
                        {selectedIds.map((id) => (
                          <li key={id}>
                            @{(searchRows ?? rows).find((row) => row.id === id)?.username || id}
                          </li>
                        ))}
                      </ul>
                      {deleteError && (
                        <p role="alert" className="text-destructive">
                          {deleteError}
                        </p>
                      )}
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Ghairi</AlertDialogCancel>
                        <Button
                          variant="destructive"
                          disabled={deleting}
                          onClick={() => void deleteSelected()}
                        >
                          {deleting ? "Inafuta..." : "Ndiyo, futa akaunti"}
                        </Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  {userView === "banned" && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
                      <p className="text-sm">
                        Akaunti zilizobanwa: {rows.filter((r) => r.account_status === "banned").length}
                      </p>
                      <Button
                        variant="outline"
                        disabled={deleting || searching}
                        onClick={() =>
                          setSelectedIds(
                            rows
                              .filter((r) => r.account_status === "banned" && r.id !== user.id)
                              .slice(0, 100)
                              .map((r) => r.id),
                          )
                        }
                      >
                        Chagua akaunti zote zilizobanwa
                      </Button>
                    </div>
                  )}
                  <div className="mt-3 grid gap-3">
                    {!searching && !searchError && visibleRows.length === 0 && (
                      <div className="admin-empty">
                        <Users size={32} />
                        <h3>Hakuna mtumiaji aliyepatikana</h3>
                        <p>Badilisha jina, username, namba au kichujio.</p>
                      </div>
                    )}
                    {!searching &&
                      !searchError &&
                      visibleRows.map((u) => (
                        <article className="card-soft admin-user-card p-5" key={u.id}>
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 accent-destructive"
                                  aria-label={`Chagua akaunti ya ${u.username}`}
                                  checked={selectedIds.includes(u.id)}
                                  disabled={
                                    deleting ||
                                    u.id === user.id ||
                                    (!selectedIds.includes(u.id) && selectedIds.length >= 100)
                                  }
                                  onChange={(event) =>
                                    setSelectedIds((previous) =>
                                      event.target.checked
                                        ? [...previous, u.id]
                                        : previous.filter((id) => id !== u.id),
                                    )
                                  }
                                />
                                Chagua akaunti
                              </label>
                              <strong>{u.full_name}</strong> (@{u.username})
                              <p>
                                {u.phone} · {u.country}
                              </p>
                              <p>Usajili: {new Date(u.created_at).toLocaleString()}</p>
                              <p>
                                Hali: {u.account_status} ·{" "}
                                {u.is_premium ? "PREMIUM" : "Normal"} ·{" "}
                                {u.is_vip ? "VIP" : "Non-VIP"} ·{" "}
                                Tax Paid: {u.vip_tax_paid ? "NDIYO" : "HAPANA"} ·
                                Walioalikwa:{" "}
                                {u.referral_count || 0} · Balance: TZS{" "}
                                {Number(u.balance || 0).toLocaleString()}
                              </p>
                              <section className="mt-3 rounded-lg border p-3" aria-label={`Vizuizi vya huduma kwa ${u.username}`}>
                                <h3 className="mb-2 text-sm font-semibold">Huduma za mtumiaji</h3>
                                <div className="flex flex-wrap gap-2">
                                  {([
                                    ["withdrawals_enabled", "Withdrawal"],
                                    ["calls_enabled", "Sauti/video"],
                                    ["chat_enabled", "Chat na ujumbe"],
                                    ["referrals_enabled", "Referral/mapato"],
                                    ["payments_enabled", "Malipo/activation"],
                                  ] as const).map(([feature, label]) => {
                                    const enabled = u[feature] !== false;
                                    return (
                                      <Button
                                        key={feature}
                                        size="sm"
                                        variant={enabled ? "outline" : "destructive"}
                                        aria-pressed={enabled}
                                        aria-label={`${enabled ? "Zima" : "Washa"} ${label} kwa ${u.username}`}
                                        onClick={() => void toggleUserFeature(u.id, feature, enabled)}
                                      >
                                        {label}: {enabled ? "Imewashwa" : "Imezimwa"}
                                      </Button>
                                    );
                                  })}
                                </div>
                              </section>
                              {u.payment_blocked ? (
                                <p className="font-bold text-destructive">
                                  Malipo yamezuiwa (amepush mara {u.payment_push_attempts || 0} bila kulipa)
                                </p>
                              ) : u.payment_push_attempts > 0 ? (
                                <p className="text-sm text-muted-foreground">
                                  Push bila kulipa: {u.payment_push_attempts}
                                </p>
                              ) : null}
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                  aria-label={`Kiasi cha kubadilisha balance ya ${u.username}`}
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={balanceAdjustments[u.id] || ""}
                                  onChange={(e) =>
                                    setBalanceAdjustments((prev) => ({
                                      ...prev,
                                      [u.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Kiasi (TZS)"
                                  className="w-36 rounded-lg border p-2 bg-background text-foreground"
                                />
                                <Button
                                  disabled={balanceBusy === u.id}
                                  onClick={() =>
                                    void adjustBalance(u.id, Number(u.balance || 0), "add")
                                  }
                                >
                                  + Ongeza balance
                                </Button>
                                <Button
                                  variant="outline"
                                  disabled={balanceBusy === u.id}
                                  onClick={() =>
                                    void adjustBalance(u.id, Number(u.balance || 0), "subtract")
                                  }
                                >
                                  − Punguza balance
                                </Button>
                              </div>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <span className="text-sm">
                                  Kiasi cha VIP:{" "}
                                  <strong>
                                    {u.vip_amount_override
                                      ? `TZS ${Number(u.vip_amount_override).toLocaleString("en-US")} (maalum)`
                                      : "Bei ya kawaida"}
                                  </strong>
                                </span>
                                <input
                                  aria-label={`Kiasi maalum cha VIP kwa ${u.username}`}
                                  type="number"
                                  min="100"
                                  step="1"
                                  inputMode="numeric"
                                  value={vipDrafts[u.id] || ""}
                                  onChange={(e) =>
                                    setVipDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                                  }
                                  placeholder="Kiasi cha VIP (TZS)"
                                  className="w-40 rounded-lg border p-2 bg-background text-foreground"
                                />
                                <Button
                                  disabled={vipBusy === u.id}
                                  onClick={() => void saveVipOverride(u.id)}
                                >
                                  Weka kiasi cha VIP
                                </Button>
                                {u.vip_amount_override ? (
                                  <Button
                                    variant="outline"
                                    disabled={vipBusy === u.id}
                                    onClick={() => void saveVipOverride(u.id, true)}
                                  >
                                    Rudisha bei ya kawaida
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                            <div className="mt-3">
                              <Button
                                variant="outline"
                                aria-expanded={detailOpenId === u.id}
                                onClick={() => toggleDetailEditor(u)}
                              >
                                {detailOpenId === u.id ? "Funga taarifa" : "Hariri taarifa"}
                              </Button>
                              {detailOpenId === u.id && detailDrafts[u.id] && (
                                <form
                                  className="mt-3 grid gap-3 sm:grid-cols-2"
                                  onSubmit={(event) => {
                                    event.preventDefault();
                                    void saveUserDetails(u.id);
                                  }}
                                >
                                  {(
                                    [
                                      ["full_name", "Jina kamili"],
                                      ["username", "Username"],
                                      ["phone", "Namba ya simu"],
                                      ["country", "Nchi"],
                                    ] as const
                                  ).map(([field, label]) => (
                                    <label key={field} className="grid gap-1 text-sm font-semibold">
                                      {label}
                                      <input
                                        className="rounded-lg border p-2 bg-background text-foreground"
                                        value={detailDrafts[u.id]?.[field] ?? ""}
                                        onChange={(event) =>
                                          setDetailDrafts((prev) => ({
                                            ...prev,
                                            [u.id]: { ...prev[u.id], [field]: event.target.value },
                                          }))
                                        }
                                      />
                                    </label>
                                  ))}
                                  <div className="flex gap-2 sm:col-span-2">
                                    <Button type="submit" disabled={detailBusy === u.id}>
                                      {detailBusy === u.id ? "Inahifadhi..." : "Hifadhi taarifa"}
                                    </Button>
                                  </div>
                                </form>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                onClick={() =>
                                  void updateUser(u.id, {
                                    activation_paid: true,
                                    account_status: "active",
                                    ...(String(u.country || "").trim().toLowerCase() === "tz"
                                      ? { country: "Tanzania" }
                                      : {}),
                                  })
                                }
                              >
                                Washa akaunti (manual)
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() =>
                                  void updateUser(u.id, { account_status: "deactivated" })
                                }
                              >
                                Deactivate
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => void updateUser(u.id, { account_status: "banned" })}
                              >
                                Ban
                              </Button>
                              {u.account_status === "banned" && (
                                <Button
                                  variant="outline"
                                  onClick={() =>
                                    void updateUser(u.id, {
                                      account_status: "active",
                                    })
                                  }
                                >
                                  Unban
                                </Button>
                              )}
                              {(u.payment_blocked || u.payment_push_attempts > 0) && (
                                <Button
                                  variant={u.payment_blocked ? "destructive" : "outline"}
                                  onClick={() =>
                                    void updateUser(u.id, {
                                      payment_blocked: false,
                                      payment_blocked_at: null,
                                      payment_push_attempts: 0,
                                    })
                                  }
                                >
                                  {u.payment_blocked ? "Ondoa zuio la malipo" : "Futa hesabu ya push"}
                                </Button>
                              )}
                              <Button
                                variant={u.is_premium ? "default" : "outline"}
                                onClick={() => void updateUser(u.id, { is_premium: !u.is_premium })}
                              >
                                {u.is_premium ? "Remove Premium" : "Make Premium"}
                              </Button>
                              <Button
                                variant={u.is_vip ? "default" : "outline"}
                                onClick={() => void updateUser(u.id, { is_vip: !u.is_vip })}
                              >
                                {u.is_vip ? "Remove VIP" : "Make VIP"}
                              </Button>
                              <Button
                                variant={u.vip_tax_paid ? "default" : "outline"}
                                aria-label={`${u.vip_tax_paid ? "Remove" : "Set"} Tax Paid for ${u.username}`}
                                onClick={() =>
                                  void updateUser(u.id, {
                                    vip_tax_paid: !u.vip_tax_paid,
                                  })
                                }
                              >
                                {u.vip_tax_paid ? "Remove Tax Paid" : "Set Tax Paid"}
                              </Button>
  <Button
  variant="outline"
  disabled={supportBusy}
  onClick={() => void openSupportView(u)}
  >
  <Eye data-icon="inline-start" />
  {supportBusy && supportTarget?.id === u.id ? "Inafungua..." : "Angalia dashboard"}
  </Button>
  <Button
  variant="outline"
  onClick={() => {
  setSmsRecipient({
                                    id: u.id,
                                    name: u.username || u.full_name || "mtumiaji",
                                    phone: u.phone,
                                  });
                                  setSection("sms");
                                  setNotice("");
                                }}
                              >
                                <MessageSquare size={16} /> Tuma SMS
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setNotifyUser({
                                    id: u.id,
                                    name: u.full_name || u.username || "mtumiaji",
                                  });
                                  setUserMessage("");
                                  setNotice("");
                                }}
                              >
                                Notify user
                              </Button>
                            </div>
                          </div>
                        </article>
                      ))}
  </div>
  <AdminSupportDialog
    open={supportOpen}
    onOpenChange={(open) => {
      setSupportOpen(open);
      if (!open) {
        setSupportTarget(null);
        setSupportData(null);
        setSupportError("");
      }
    }}
    user={supportTarget}
    data={supportData}
    loading={supportBusy}
    error={supportError}
  />
  </>
  )}
  {section === "withdrawals" && (
                <>
                  <h2 className="mt-8 text-xl font-bold">Withdrawal</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Weka Paid baada ya kuthibitisha malipo mwenyewe. Hatua hii hutuma SMS ya
                    uthibitisho; haitumi pesa.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
                    <p className="text-sm">
                      Weka tiki kwenye akaunti unazotaka kufuta (hadi 100). Zilizochaguliwa:{" "}
                      {selectedIds.length}
                    </p>
                    <Button
                      variant="destructive"
                      disabled={!selectedIds.length || searching || deleting}
                      onClick={() => {
                        setDeleteError("");
                        setDeleteOpen(true);
                      }}
                    >
                      Delete account ({selectedIds.length})
                    </Button>
                    {selectedIds.length > 0 && (
                      <Button
                        variant="outline"
                        disabled={deleting}
                        onClick={() => setSelectedIds([])}
                      >
                        Ondoa tiki zote
                      </Button>
                    )}
                  </div>
                  <AlertDialog
                    open={deleteOpen}
                    onOpenChange={(open) => {
                      if (!deleting) setDeleteOpen(open);
                    }}
                  >
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Futa akaunti {selectedIds.length}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Akaunti zilizochaguliwa pamoja na historia ya chat, arifa, malipo na
                          withdrawal zitafutwa. Hatua hii haiwezi kutenguliwa.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <ul className="max-h-48 overflow-auto text-sm">
                        {selectedIds.map((id) => (
                          <li key={id}>
                            @{(searchRows ?? rows).find((row) => row.id === id)?.username || id}
                          </li>
                        ))}
                      </ul>
                      {deleteError && (
                        <p role="alert" className="text-destructive">
                          {deleteError}
                        </p>
                      )}
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Ghairi</AlertDialogCancel>
                        <Button
                          variant="destructive"
                          disabled={deleting}
                          onClick={() => void deleteSelected()}
                        >
                          {deleting ? "Inafuta..." : "Ndiyo, futa akaunti"}
                        </Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <div className="mt-3 grid gap-3">
                    {withdrawals.length === 0 && (
                      <p className="admin-empty">Hakuna ombi la withdrawal bado.</p>
                    )}
                    {withdrawals.map((w) => (
                      <article className="card-soft p-4" key={w.id}>
                        <p>
                          Username: {w.username ? `@${w.username}` : w.full_name || "Haipatikani"} · TZS{" "}
                          {Number(w.amount).toLocaleString()} · {w.phone} ·{" "}
                          {getWithdrawalNetworkLabel(w.network)}
                        </p>
                        <p>
                          Makato: TZS {Number(w.fee || 0).toLocaleString()} · Baada ya makato: TZS{" "}
                          {Number(w.net_amount ?? w.amount).toLocaleString()}
                        </p>
                        <p>
                          Status:{" "}
                          <strong
                            className={w.status === "paid" ? "text-success" : "text-amber-600"}
                          >
                            {w.status === "paid"
                              ? "Paid"
                              : w.status === "pending"
                                ? "Pending"
                                : "Rejected"}
                          </strong>{" "}
                          · {new Date(w.created_at).toLocaleString()}
                        </p>
                        {w.status === "pending" && (
                          <Button
                            className="mt-2"
                            disabled={Boolean(withdrawalBusy)}
                            onClick={() => void markPaid(w.id)}
                          >
                            {withdrawalBusy === w.id ? "Inahifadhi na kutuma SMS..." : "Weka Paid"}
                          </Button>
                        )}
                      </article>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
