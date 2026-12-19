import { ResponsiveSelect } from '@/components/ui/responsive-select';
import { CountrySelect } from '@/components/LocationSelect';
import React, { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { adminApi, isAdminLoggedIn, getAdminToken } from "@/lib/admin";
import { useAuth } from "@/lib/AuthContext";
import { API } from "@/lib/api";
import SEO from "@/components/SEO";
import {
  Database, UserList, Users, Briefcase, ChartBar, SignOut, FloppyDisk, TrashSimple, Plus, X, FileCsv, Eye, Brain, SlidersHorizontal, CurrencyCircleDollar, CalendarCheck, Newspaper, Check, Star, Clock, ShieldCheck, SealCheck, Bell, Megaphone, WhatsappLogo,
} from "@phosphor-icons/react";
import { useSettings } from "@/lib/SettingsContext";
import { authApi } from "@/lib/authApi";
import PricingManager from "@/pages/admin/PricingManager";
import BuyersManager from "@/pages/admin/BuyersManager";
import PaymentsManager from "@/pages/admin/PaymentsManager";
import VerificationReview from "@/pages/admin/VerificationReview";
import UsersManager from "@/pages/admin/UsersManager";
import ServiceRequestsManager from "@/pages/admin/ServiceRequestsManager";
import SubAdminsManager from "@/pages/admin/SubAdminsManager";
import WhatsAppTemplatesManager from "@/pages/admin/WhatsAppTemplatesManager";
import TradeDocsManager from "@/pages/admin/TradeDocsManager";
import MarketingDashboard from "@/pages/admin/MarketingDashboard";
import AcademyManager from "@/pages/admin/AcademyManager";
import "@/admin-workflows.css";
import { staffLogin, staffLogout, getStaffInfo, isStaff, staffApi } from "@/lib/staffAuth";

const COLLECTIONS = ["countries", "products", "corridors", "hsn_codes", "industries", "blog"];

export function AdminLogin() {
  const [ident, setIdent] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("main"); // 'main' | 'sub'
  const navigate = useNavigate();
  const { login, loginWithCustomerId, isAuthed, isAdmin, refreshAccount, logout } = useAuth();

  useEffect(() => {
    if (isAuthed && isAdmin && !loading) { staffLogout(); navigate("/admin-cms"); }
  }, [isAuthed, isAdmin, navigate, loading]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      if (mode === "sub") {
        await logout();
        await staffLogin(ident.trim(), password);
        navigate("/admin-cms");
        return;
      }
      const id = ident.trim();
      if (/^\d{1,6}$/.test(id)) await loginWithCustomerId(id.padStart(5, "0"), password);
      else await login(id, password);
      const acc = await refreshAccount();
      if (acc?.user?.role !== "admin") { setErr("This account is not an admin."); await logout(); return; }
      staffLogout();
      navigate("/admin-cms");
    } catch (err2) {
      if (mode === "sub") setErr(err2?.response?.data?.detail || "Invalid sub-admin credentials.");
      else setErr("Invalid credentials. Check your Admin ID/email and password.");
    }
    finally { setLoading(false); }
  };

  return (
    <section className="min-h-[80vh] grid place-items-center px-6">
      <SEO title="Admin sign in" description="Vametra AI staff sign in." path="/admin-login" noindex />
      <form onSubmit={onSubmit} data-testid="admin-login-form" className="glass-strong rounded-3xl p-8 w-full max-w-md">
        <div className="text-xs font-mono-display tracking-[0.3em] uppercase text-cyan-300">Admin Control Center</div>
        <h1 className="font-display font-extrabold text-3xl mt-2">Sign in to Vametra AI</h1>

        <div className="mt-5 grid grid-cols-2 gap-1 p-1 glass rounded-xl">
          <button type="button" data-testid="admin-login-tab-main" onClick={() => { setMode("main"); setErr(""); }}
            className={`py-2 rounded-lg text-sm ${mode === "main" ? "tab-active text-white" : "text-slate-400"}`}>Main Admin</button>
          <button type="button" data-testid="admin-login-tab-sub" onClick={() => { setMode("sub"); setErr(""); }}
            className={`py-2 rounded-lg text-sm ${mode === "sub" ? "tab-active text-white" : "text-slate-400"}`}>Sub-Admin</button>
        </div>

        <p className="text-slate-400 text-sm mt-3">
          {mode === "main" ? "Use your Admin ID or email + password." : "Sub-admin staff login — email + password."}
        </p>
        <input
          data-testid="admin-login-username"
          autoFocus type="text" autoComplete="username"
          value={ident} onChange={(e) => setIdent(e.target.value)}
          placeholder={mode === "main" ? "Admin ID (e.g. 00001) or email" : "Sub-admin email"}
          className="mt-3 w-full glass rounded-xl px-4 py-3 outline-none"
        />
        <input
          data-testid="admin-login-password"
          type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="mt-3 w-full glass rounded-xl px-4 py-3 outline-none"
        />
        {err && <div data-testid="admin-login-error" className="text-rose-300 text-sm mt-2">{err}</div>}
        <button data-testid="admin-login-submit" disabled={loading} className="btn-primary w-full justify-center mt-4 disabled:opacity-50">{loading ? "Signing in…" : "Sign in"}</button>
      </form>
    </section>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { loading, isAuthed, isAdmin, logout: doLogout } = useAuth();
  const staff = getStaffInfo();
  const isSubAdmin = !isAdmin && isStaff();
  const isMainAdmin = isAuthed && isAdmin;
  const [tab, setTab] = useState(isSubAdmin ? "users" : "dashboard");
  const [stats, setStats] = useState([]);
  const [srBadge, setSrBadge] = useState(null);

  useEffect(() => {
    if (loading) return;
    if (!isMainAdmin && !isSubAdmin) { navigate("/admin-login"); return; }
    if (isMainAdmin) adminApi.get("/admin/collections").then((r) => setStats(r.data)).catch(() => {});
    staffApi.get("/staff/service-requests/summary").then((r) => setSrBadge((p) => ({ ...(p || {}), ...r.data }))).catch(() => {});
  }, [loading, isMainAdmin, isSubAdmin, navigate, tab]);

  const logout = async () => {
    staffLogout();
    if (isMainAdmin) { await doLogout(); }
    navigate("/admin-login");
  };

  const MAIN_TABS = [
    { k: "dashboard", l: "Dashboard", I: ChartBar },
    { k: "cms", l: "Content", I: Database },
    { k: "leads", l: "Leads", I: UserList },
    { k: "users", l: "Users", I: Users },
    { k: "service-requests", l: "Service Requests", I: Briefcase },
    { k: "listings", l: "Event Listings", I: CalendarCheck },
    { k: "trade-news", l: "Trade News", I: Newspaper },
    { k: "events", l: "Web Analytics", I: Eye },
    { k: "marketing", l: "Marketing", I: Megaphone },
    { k: "control-center", l: "Control Center", I: SlidersHorizontal },
    { k: "pricing", l: "Pricing", I: CurrencyCircleDollar },
    { k: "payments", l: "Payments", I: CurrencyCircleDollar },
    { k: "buyers", l: "Verified Buyers", I: ShieldCheck },
    { k: "verifications", l: "Verifications", I: SealCheck },
    { k: "whatsapp", l: "WhatsApp", I: WhatsappLogo },
    { k: "trade-docs", l: "Client Documents", I: Briefcase },
    { k: "academy", l: "Academy", I: Briefcase },
  ];
  const SUB_TABS = [{ k: "users", l: "Users", I: Users }, { k: "service-requests", l: "Service Requests", I: Briefcase }];
  const badgeFor = (k) => {
    if (!srBadge) return null;
    if (k === "users") {
      const u = srBadge.usersPending || 0;
      return u > 0 ? <span data-testid="admin-tab-users-badge" title={isSubAdmin ? `${u} review request${u === 1 ? "" : "s"} allocated to you` : `${u} pending review${u === 1 ? "" : "s"}`} className="ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/40">{u}</span> : null;
    }
    if (k !== "service-requests") return null;
    const n = isSubAdmin ? srBadge.new : srBadge.unassigned;
    const r = srBadge.unreadReplies || 0;
    return (
      <>
        {n > 0 && <span data-testid="admin-tab-sr-badge" className="ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/40">{n}</span>}
        {r > 0 && (
          <span data-testid="admin-tab-sr-reply-badge" title={`${r} unread customer repl${r === 1 ? "y" : "ies"}`} className="ml-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/50">
            <span className="relative flex h-1.5 w-1.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" /></span>{r}
          </span>
        )}
      </>
    );
  };
  const tabs = isSubAdmin ? SUB_TABS : MAIN_TABS;

  return (
    <section className="max-w-7xl mx-auto px-6 sm:px-10 pt-16 pb-24">
      <SEO title="Admin Control Center" description="Vametra AI administration." path="/admin-cms" noindex />
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs font-mono-display tracking-[0.3em] uppercase text-cyan-300">
            {isSubAdmin ? `Sub-Admin Console · ${staff?.name || staff?.email || ""}` : "Admin Console"}
          </div>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl mt-2">Vametra AI CMS</h1>
        </div>
        <button data-testid="admin-logout" onClick={logout} className="btn-ghost !py-2 text-xs"><SignOut size={14} weight="bold" /> Logout</button>
      </div>

      <div className="mt-8 glass-strong rounded-2xl p-2 flex flex-wrap gap-1">
        {tabs.map((t) => (
          <button key={t.k} data-testid={`admin-tab-${t.k}`} onClick={() => setTab(t.k)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm whitespace-nowrap ${tab === t.k ? "tab-active text-white" : "text-slate-300 hover:bg-white/5"}`}>
            <t.I size={14} weight="duotone" />{t.l}{badgeFor(t.k)}
          </button>
        ))}
        {isMainAdmin && (
          <button data-testid="admin-tab-brain" onClick={() => navigate("/admin/brain")}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm whitespace-nowrap text-violet-200 hover:bg-violet-500/10 border border-violet-400/20">
            <Brain size={14} weight="duotone" />Brain
          </button>
        )}
      </div>

      <div className="mt-6">
        {tab === "users" && <UsersManager />}
        {isMainAdmin && tab === "dashboard" && <><Stats stats={stats} /><SubAdminsManager /></>}
        {isMainAdmin && tab === "cms" && <CmsManager />}
        {isMainAdmin && tab === "leads" && <Leads />}
        {isMainAdmin && tab === "service-requests" && <ServiceRequestsManager onSummary={setSrBadge} />}
        {isSubAdmin && tab === "service-requests" && <ServiceRequestsManager mode="staff" onSummary={setSrBadge} />}
        {isMainAdmin && tab === "listings" && <EventListingsManager />}
        {isMainAdmin && tab === "trade-news" && <TradeNewsManager />}
        {isMainAdmin && tab === "events" && <Events />}
        {isMainAdmin && tab === "marketing" && <MarketingDashboard />}
        {isMainAdmin && tab === "control-center" && <ControlCenter />}
        {isMainAdmin && tab === "pricing" && <PricingManager />}
        {isMainAdmin && tab === "payments" && <PaymentsManager />}
        {isMainAdmin && tab === "buyers" && <BuyersManager />}
        {isMainAdmin && tab === "verifications" && <VerificationReview />}
        {isMainAdmin && tab === "whatsapp" && <WhatsAppTemplatesManager />}
        {isMainAdmin && tab === "trade-docs" && <TradeDocsManager />}
        {isMainAdmin && tab === "academy" && <AcademyManager />}
      </div>
    </section>
  );
}

function Stats({ stats }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map((s) => (
        <div key={s.name} data-testid={`admin-stat-${s.name}`} className="glass rounded-3xl p-6">
          <div className="text-[10px] uppercase tracking-[0.25em] text-slate-400 font-mono-display">{s.name.replace(/_/g, " ")}</div>
          <div className="mt-2 text-4xl font-display font-extrabold gradient-text">{s.count}</div>
        </div>
      ))}
    </div>
  );
}

function CmsManager() {
  const [coll, setColl] = useState(COLLECTIONS[0]);
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null); // {id?, json}
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const reload = async () => {
    setLoading(true);
    try {
      const { data } = await adminApi.get(`/admin/collection/${coll}`);
      setItems(data);
    } finally { setLoading(false); }
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [coll]);

  const startCreate = () => setEditing({ json: JSON.stringify({ slug: "", name: "", published: true }, null, 2) });
  const startEdit = (it) => setEditing({ id: it.id, json: JSON.stringify(it, null, 2) });

  const save = async () => {
    setErr("");
    let payload;
    try { payload = JSON.parse(editing.json); }
    catch (e) { setErr("Invalid JSON"); return; }
    try {
      if (editing.id) await adminApi.put(`/admin/collection/${coll}/${editing.id}`, payload);
      else await adminApi.post(`/admin/collection/${coll}`, payload);
      setEditing(null); await reload();
    } catch (e) {
      setErr(e?.response?.data?.detail || "Save failed");
    }
  };
  const del = async (id) => {
    if (!window.confirm("Delete this item?")) return;
    await adminApi.delete(`/admin/collection/${coll}/${id}`); await reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 flex-wrap">
        {COLLECTIONS.map((c) => (
          <button key={c} data-testid={`admin-coll-${c}`} onClick={() => setColl(c)}
            className={`px-3 py-1.5 rounded-full text-xs font-mono-display tracking-widest uppercase ${coll === c ? "tab-active text-white" : "bg-white/5 text-slate-300"}`}>
            {c.replace(/_/g, " ")}
          </button>
        ))}
        <button data-testid="admin-new-item" onClick={startCreate} className="btn-primary !py-2 !px-4 text-xs ml-auto"><Plus size={14} weight="bold" /> New item</button>
      </div>

      {loading ? <div className="text-slate-400">Loading…</div> : (
        <div className="glass-strong rounded-3xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
              <tr><th className="text-left px-4 py-3">Slug / Key</th><th className="text-left px-4 py-3">Title</th><th className="text-left px-4 py-3">Published</th><th className="text-right px-4 py-3">Actions</th></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-t border-white/5">
                  <td className="px-4 py-3 font-mono-display text-xs">{it.slug || it.code}</td>
                  <td className="px-4 py-3">{it.name || it.title}</td>
                  <td className="px-4 py-3 text-xs">{it.published === false ? <span className="text-amber-300">Draft</span> : <span className="text-emerald-300">Live</span>}</td>
                  <td className="px-4 py-3 text-right">
                    <button data-testid={`admin-edit-${it.id}`} onClick={() => startEdit(it)} className="text-cyan-300 hover:underline text-xs mr-3">Edit</button>
                    <button data-testid={`admin-delete-${it.id}`} onClick={() => del(it.id)} className="text-rose-300 hover:underline text-xs">Delete</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No items yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur grid place-items-center p-6">
          <div className="glass-strong rounded-3xl p-6 w-full max-w-2xl">
            <div className="flex items-center justify-between">
              <div className="font-display font-bold text-xl">{editing.id ? "Edit item" : "New item"}</div>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
            </div>
            <p className="text-xs text-slate-400 mt-1">Edit raw JSON — slug, name and any fields are fully customisable.</p>
            <textarea
              data-testid="admin-editor"
              value={editing.json}
              onChange={(e) => setEditing({ ...editing, json: e.target.value })}
              spellCheck={false}
              rows={18}
              className="w-full glass rounded-xl px-4 py-3 outline-none font-mono-display text-xs mt-3"
            />
            {err && <div className="text-rose-300 text-sm mt-2">{err}</div>}
            <div className="mt-3 flex gap-3 justify-end">
              <button onClick={() => setEditing(null)} className="btn-ghost !py-2 text-xs">Cancel</button>
              <button data-testid="admin-save" onClick={save} className="btn-primary !py-2 text-xs"><FloppyDisk size={14} weight="bold" /> Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RegisteredUsers() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Identity users live on the DigitalOcean identity backend (shared users record).
    // Website admin is a client to it via authApi; admin gate is enforced server-side.
    authApi.get("/admin_v2/users")
      .then((r) => setItems(Array.isArray(r.data) ? r.data : (r.data?.users || r.data?.items || [])))
      .catch(() => setErr("Could not load registered users. Ensure your admin account has access on the identity backend (/admin_v2/users)."))
      .finally(() => setLoading(false));
  }, []);
  const val = (u, ...keys) => { for (const k of keys) { if (u?.[k]) return u[k]; } return ""; };
  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return items;
    return items.filter((u) => Object.values(u).some((v) => typeof v === "string" && v.toLowerCase().includes(ql)));
  }, [items, q]);

  return (
    <div className="space-y-3" data-testid="admin-users-panel">
      <div className="flex items-center gap-3 flex-wrap">
        <input data-testid="admin-users-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email, mobile, Customer ID…" className="glass rounded-xl px-4 py-3 outline-none w-96 max-w-full" />
        <span className="text-xs text-slate-400 ml-auto" data-testid="admin-users-count">{filtered.length} user{filtered.length === 1 ? "" : "s"}</span>
      </div>
      {err && <div data-testid="admin-users-error" className="glass rounded-xl p-4 text-sm text-rose-300">{err}</div>}
      <div className="glass-strong rounded-3xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
            <tr>
              <th className="text-left px-4 py-3">Customer ID</th><th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Email</th><th className="text-left px-4 py-3">Mobile</th>
              <th className="text-left px-4 py-3">Role</th><th className="text-left px-4 py-3">Country</th>
              <th className="text-left px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u, i) => (
              <tr key={val(u, "customer_id", "uid", "id") || i} data-testid="admin-user-row" className="border-t border-white/5">
                <td className="px-4 py-3 font-mono-display text-cyan-300">{val(u, "customer_id") || "—"}</td>
                <td className="px-4 py-3">{val(u, "full_name", "name", "displayName") || "—"}</td>
                <td className="px-4 py-3 text-xs">{val(u, "email") || "—"}</td>
                <td className="px-4 py-3 text-xs">{val(u, "mobile", "mobile_number", "phone") || "—"}</td>
                <td className="px-4 py-3 text-xs capitalize">{val(u, "role") || "user"}</td>
                <td className="px-4 py-3 text-xs">{val(u, "country") || "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-400">{val(u, "verification_status", "status") || (u?.disabled ? "disabled" : "active")}</td>
              </tr>
            ))}
            {!loading && filtered.length === 0 && !err && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No registered users found.</td></tr>}
            {loading && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Loading users…</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">Read-only view of the shared users record (owned by the identity backend). Customer ID + profile + contact details are visible to website & app admins alike.</p>
    </div>
  );
}

function Leads() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  useEffect(() => { adminApi.get("/admin/leads").then((r) => setItems(r.data)); }, []);
  const filtered = useMemo(() => {
    const ql = q.toLowerCase();
    if (!ql) return items;
    return items.filter((i) => Object.values(i).some((v) => typeof v === "string" && v.toLowerCase().includes(ql)));
  }, [items, q]);
  const downloadCsv = async () => {
    const token = await getAdminToken();
    window.open(`${API}/admin/leads.csv?token=${encodeURIComponent(token)}`, "_blank");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <input data-testid="admin-leads-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads…" className="glass rounded-xl px-4 py-3 outline-none w-72" />
        <button data-testid="admin-leads-csv" onClick={downloadCsv} className="btn-primary !py-2 text-xs ml-auto"><FileCsv size={14} weight="bold" /> Export CSV</button>
      </div>
      <div className="glass-strong rounded-3xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
            <tr>
              <th className="text-left px-4 py-3">Date</th><th className="text-left px-4 py-3">Source</th><th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Email</th><th className="text-left px-4 py-3">Phone</th><th className="text-left px-4 py-3">Country</th>
              <th className="text-left px-4 py-3">Message</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((it) => (
              <tr key={it.id} className="border-t border-white/5">
                <td className="px-4 py-3 text-xs text-slate-400">{(it.createdAt || "").slice(0, 16).replace("T", " ")}</td>
                <td className="px-4 py-3 text-xs text-cyan-300 font-mono-display">{it.source || "-"}</td>
                <td className="px-4 py-3">{it.name || "-"}</td>
                <td className="px-4 py-3 text-xs">{it.email || "-"}</td>
                <td className="px-4 py-3 text-xs">{it.phone || "-"}</td>
                <td className="px-4 py-3 text-xs">{it.country || "-"}</td>
                <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">{it.message || "-"}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No leads yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Events() {
  const [items, setItems] = useState([]);
  useEffect(() => { adminApi.get("/admin/events").then((r) => setItems(r.data)); }, []);
  return (
    <div className="glass-strong rounded-3xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
          <tr><th className="text-left px-4 py-3">When</th><th className="text-left px-4 py-3">Event</th><th className="text-left px-4 py-3">Path</th><th className="text-left px-4 py-3">Meta</th></tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} className="border-t border-white/5">
              <td className="px-4 py-3 text-xs text-slate-400">{(it.createdAt || "").slice(0, 19).replace("T", " ")}</td>
              <td className="px-4 py-3 text-xs text-cyan-300">{it.name}</td>
              <td className="px-4 py-3 text-xs">{it.path}</td>
              <td className="px-4 py-3 text-[10px] text-slate-500 max-w-md truncate">{JSON.stringify(it.meta || {})}</td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">No events tracked yet — interact with the website to generate events.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}


const FEATURE_LABELS = {
  tools: "Tools Hub", services: "Business Services", brain: "Vametra AI Brain",
  customs: "Customs & Compliance", intelligence: "Intelligence", expo: "Expos & Events",
  academy: "Academy", blog: "Blog", trade_news: "Trade News",
};

function ControlCenter() {
  const { refresh } = useSettings();
  const { account, resetPassword } = useAuth();
  const adminEmail = account?.user?.email || "";
  const [form, setForm] = useState(null);
  const [services, setServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [dutyMeta, setDutyMeta] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    adminApi.get("/settings").then((r) => setForm({
      accentColor: r.data.accentColor || "#00C2FF",
      maintenance: !!r.data.maintenance,
      maintenanceMessage: r.data.maintenanceMessage || "",
      features: r.data.features || {},
      serviceRates: r.data.serviceRates || {},
    }));
    adminApi.get("/services").then((r) => setServices(r.data)).catch(() => {});
    adminApi.get("/duty/meta").then((r) => setDutyMeta(r.data)).catch(() => {});
  }, []);

  const refreshData = async () => {
    setRefreshing(true);
    try { const { data } = await adminApi.post("/duty/refresh"); setDutyMeta(data); }
    catch (_) {}
    finally { setRefreshing(false); }
  };

  if (!form) return <div className="text-slate-400">Loading…</div>;

  const setF = (patch) => setForm((p) => ({ ...p, ...patch }));
  const toggleFeature = (k) => setF({ features: { ...form.features, [k]: !(form.features[k] !== false) } });
  const setRate = (slug, val) => setF({ serviceRates: { ...form.serviceRates, [slug]: val } });

  const save = async () => {
    setSaving(true); setMsg("");
    try {
      const rates = Object.fromEntries(Object.entries(form.serviceRates).filter(([, v]) => v && v.trim()));
      await adminApi.put("/admin/settings", {
        accentColor: form.accentColor,
        maintenance: form.maintenance,
        maintenanceMessage: form.maintenanceMessage,
        features: form.features,
        serviceRates: rates,
      });
      await refresh();
      setMsg("Saved — changes are live across the site.");
    } catch (e) {
      setMsg(e?.response?.data?.detail || "Save failed");
    } finally { setSaving(false); }
  };

  const changePassword = async () => {
    setPwdMsg("");
    try { await resetPassword(adminEmail); setPwdMsg("Password reset email sent via Firebase."); }
    catch (e) { setPwdMsg("Could not send reset email."); }
  };

  const PRESETS = ["#00C2FF", "#7C3AED", "#10B981", "#F59E0B", "#EF4444", "#EC4899"];

  return (
    <div className="space-y-6" data-testid="control-center">
      <div className="glass-strong rounded-3xl p-6 space-y-4">
        <div className="font-display font-bold text-xl flex items-center gap-2"><SlidersHorizontal size={18} weight="duotone" className="text-cyan-300" /> Site Branding</div>
        <div>
          <div className="text-[11px] font-mono-display tracking-widest uppercase text-slate-400 mb-2">Accent colour (live)</div>
          <div className="flex items-center gap-3 flex-wrap">
            <input data-testid="cc-accent-color" type="color" value={form.accentColor} onChange={(e) => setF({ accentColor: e.target.value })} className="w-12 h-12 rounded-xl bg-transparent border border-white/10 cursor-pointer" />
            <input data-testid="cc-accent-hex" value={form.accentColor} onChange={(e) => setF({ accentColor: e.target.value })} className="glass rounded-xl px-3 py-2 w-32 font-mono-display text-sm" />
            {PRESETS.map((c) => (
              <button key={c} data-testid={`cc-preset-${c}`} onClick={() => setF({ accentColor: c })} className="w-8 h-8 rounded-full border border-white/20" style={{ background: c }} aria-label={c} />
            ))}
          </div>
        </div>
      </div>

      <div className="glass-strong rounded-3xl p-6 space-y-4">
        <div className="font-display font-bold text-xl">Maintenance Mode</div>
        <label className="flex items-center gap-3 cursor-pointer">
          <input data-testid="cc-maintenance-toggle" type="checkbox" checked={form.maintenance} onChange={(e) => setF({ maintenance: e.target.checked })} className="w-5 h-5 accent-cyan-400" />
          <span className="text-sm text-slate-300">Take the public site offline (admin stays accessible)</span>
        </label>
        <input data-testid="cc-maintenance-message" value={form.maintenanceMessage} onChange={(e) => setF({ maintenanceMessage: e.target.value })} placeholder="Maintenance message" className="w-full glass rounded-xl px-4 py-3 outline-none text-sm" />
      </div>

      <div className="glass-strong rounded-3xl p-6">
        <div className="font-display font-bold text-xl mb-4">Feature Toggles</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.keys(FEATURE_LABELS).map((k) => {
            const on = form.features[k] !== false;
            return (
              <button key={k} data-testid={`cc-feature-${k}`} onClick={() => toggleFeature(k)}
                className={`flex items-center justify-between glass rounded-xl px-4 py-3 text-sm transition-all ${on ? "border-cyan-400/40" : "opacity-60"}`}>
                <span>{FEATURE_LABELS[k]}</span>
                <span className={`text-[10px] font-mono-display uppercase px-2 py-0.5 rounded-full ${on ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`}>{on ? "On" : "Off"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="glass-strong rounded-3xl p-6">
        <div className="font-display font-bold text-xl mb-1">Service Rate Overrides</div>
        <p className="text-xs text-slate-400 mb-4">Override the "from" price shown on service pages. Leave blank to use the default.</p>
        <div className="space-y-2">
          {services.map((s) => (
            <div key={s.slug} className="flex items-center gap-3 flex-wrap">
              <div className="flex-1 min-w-[180px]">
                <div className="text-sm font-medium">{s.name}</div>
                <div className="text-[11px] text-slate-500 font-mono-display">{s.slug} · default {s.priceFrom}</div>
              </div>
              <input data-testid={`cc-rate-${s.slug}`} value={form.serviceRates[s.slug] || ""} onChange={(e) => setRate(s.slug, e.target.value)} placeholder={s.priceFrom} className="glass rounded-xl px-3 py-2 w-48 text-sm" />
            </div>
          ))}
          {services.length === 0 && <div className="text-slate-500 text-sm">No services found.</div>}
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <button data-testid="cc-save" onClick={save} disabled={saving} className="btn-primary disabled:opacity-50"><FloppyDisk size={16} weight="bold" /> {saving ? "Saving…" : "Save changes"}</button>
        {msg && <span data-testid="cc-save-msg" className="text-sm text-emerald-300">{msg}</span>}
      </div>

      <div className="glass-strong rounded-3xl p-6 space-y-3" data-testid="cc-data-refresh">
        <div className="font-display font-bold text-xl">Trade & Duty Data</div>
        <p className="text-xs text-slate-400">Global tariffs (WITS), trade stats (OEC/Comtrade) and RoDTEP refresh automatically every 7 days. You can force a refresh now.</p>
        <div className="flex items-center gap-3 flex-wrap">
          <button data-testid="cc-refresh-data" onClick={refreshData} disabled={refreshing} className="btn-ghost !py-2.5 text-sm disabled:opacity-50">{refreshing ? "Refreshing…" : "Refresh data now"}</button>
          {dutyMeta && <span className="text-sm text-slate-400">Last refreshed: <span className="text-cyan-300">{String(dutyMeta.lastRefresh).slice(0, 16).replace("T", " ")} UTC</span></span>}
        </div>
      </div>

      <div className="glass-strong rounded-3xl p-6 space-y-3">
        <div className="font-display font-bold text-xl">Admin Password</div>
        <p className="text-xs text-slate-400">Passwords are managed by Firebase (shared with the mobile app). Send a secure reset link to {adminEmail || "your admin email"}.</p>
        <div className="flex items-center gap-3 flex-wrap">
          <button data-testid="cc-change-password" onClick={changePassword} className="btn-ghost !py-2.5 text-sm">Send password reset email</button>
          {pwdMsg && <span className="text-sm text-cyan-300">{pwdMsg}</span>}
        </div>
      </div>
    </div>
  );
}


const STATUS_COLORS = {
  published: "text-emerald-300", approved: "text-emerald-300", under_review: "text-amber-300",
  payment_pending: "text-slate-400", rejected: "text-rose-300", expired: "text-slate-500", draft: "text-slate-400",
};
const EVENT_STATUSES = ["", "pending", "payment_pending", "under_review", "published", "rejected", "expired"];

function EventListingsManager() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("");
  const [pricing, setPricing] = useState(null);
  const [pmsg, setPmsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [inbox, setInbox] = useState({ notifications: [], unread: 0, counts: {} });

  const loadInbox = () => adminApi.get("/events/admin/notifications")
    .then((r) => setInbox(r.data)).catch(() => {});
  useEffect(() => { loadInbox(); }, []);
  const markRead = async () => { await adminApi.post("/events/admin/notifications/read").catch(() => {}); loadInbox(); };

  const reload = async () => {
    setLoading(true);
    try { const { data } = await adminApi.get("/events/admin/all", { params: status ? { status } : {} }); setItems(data.items || []); }
    finally { setLoading(false); }
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [status]);
  useEffect(() => { adminApi.get("/events/admin/pricing").then((r) => setPricing(r.data)).catch(() => {}); }, []);

  const savePricing = async () => {
    setPmsg("");
    try {
      await adminApi.put("/events/admin/pricing", {
        inAmount: Number(pricing.IN.amount), intlAmount: Number(pricing.INTL.amount),
        durationDays: Number(pricing.durationDays), discountPct: Number(pricing.discountPct || 0),
      });
      setPmsg("Saved — event pricing is live.");
    } catch (e) { setPmsg("Save failed"); }
  };

  const act = async (id, action, extra) => {
    try {
      if (action === "approve") await adminApi.post(`/events/admin/${id}/approve`);
      else if (action === "reject") await adminApi.post(`/events/admin/${id}/reject`, { reason: extra || "" });
      else if (action === "feature") await adminApi.post(`/events/admin/${id}/feature`);
      else if (action === "extend") await adminApi.post(`/events/admin/${id}/extend`, { days: extra || 30 });
      else if (action === "delete") await adminApi.delete(`/events/admin/${id}`);
      reload();
    } catch (e) { alert(e?.response?.data?.detail || "Action failed"); }
  };

  return (
    <div className="space-y-5" data-testid="admin-event-listings">
      {/* Event engine inbox — new submissions + AI-discovered candidates */}
      <div className="glass-strong rounded-3xl p-6" data-testid="event-inbox">
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-display font-bold text-lg flex items-center gap-2">
            <Bell size={18} weight="duotone" className="text-cyan-300" /> Event approvals inbox
            {inbox.unread > 0 && <span data-testid="event-inbox-unread" className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200">{inbox.unread} new</span>}
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] ml-auto">
            <button onClick={() => setStatus("payment_pending")} className="glass rounded-full px-3 py-1.5 text-amber-200">Awaiting payment: {inbox.counts?.payment_pending ?? 0}</button>
            <button onClick={() => setStatus("under_review")} className="glass rounded-full px-3 py-1.5 text-cyan-200">Under review: {inbox.counts?.under_review ?? 0}</button>
            <button onClick={() => setStatus("pending")} data-testid="event-inbox-ai" className="glass rounded-full px-3 py-1.5 text-violet-200">AI-discovered: {inbox.counts?.ai_discovered ?? 0}</button>
            <button onClick={markRead} className="btn-ghost !py-1.5 text-[11px]">Mark read</button>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          {(inbox.notifications || []).slice(0, 5).map((n, i) => (
            <div key={i} data-testid={`event-inbox-item-${i}`} className="glass rounded-xl px-3 py-2 text-xs text-slate-300">
              <span className="text-cyan-300 font-medium">{n.title}</span> — {n.message}
              <span className="text-slate-500 ml-2">{(n.created_at || "").slice(0, 16).replace("T", " ")}</span>
            </div>
          ))}
          {(inbox.notifications || []).length === 0 && <div className="text-xs text-slate-500">No new event submissions.</div>}
        </div>
      </div>

      {pricing && (
        <div className="glass-strong rounded-3xl p-6">
          <div className="font-display font-bold text-lg flex items-center gap-2 mb-4"><CurrencyCircleDollar size={18} weight="duotone" className="text-cyan-300" /> Event Listing Pricing</div>
          <div className="grid sm:grid-cols-4 gap-3">
            <label className="block"><span className="text-[11px] font-mono-display uppercase tracking-widest text-slate-400">India (₹)</span>
              <input data-testid="event-price-in" type="number" className="glass rounded-xl px-3 py-2 w-full text-sm mt-1" value={pricing.IN.amount} onChange={(e) => setPricing({ ...pricing, IN: { ...pricing.IN, amount: e.target.value } })} /></label>
            <label className="block"><span className="text-[11px] font-mono-display uppercase tracking-widest text-slate-400">International ($)</span>
              <input data-testid="event-price-intl" type="number" className="glass rounded-xl px-3 py-2 w-full text-sm mt-1" value={pricing.INTL.amount} onChange={(e) => setPricing({ ...pricing, INTL: { ...pricing.INTL, amount: e.target.value } })} /></label>
            <label className="block"><span className="text-[11px] font-mono-display uppercase tracking-widest text-slate-400">Duration (days)</span>
              <input data-testid="event-price-days" type="number" className="glass rounded-xl px-3 py-2 w-full text-sm mt-1" value={pricing.durationDays} onChange={(e) => setPricing({ ...pricing, durationDays: e.target.value })} /></label>
            <label className="block"><span className="text-[11px] font-mono-display uppercase tracking-widest text-slate-400">Discount (%)</span>
              <input type="number" className="glass rounded-xl px-3 py-2 w-full text-sm mt-1" value={pricing.discountPct || 0} onChange={(e) => setPricing({ ...pricing, discountPct: e.target.value })} /></label>
          </div>
          <div className="flex items-center gap-3 mt-4">
            <button data-testid="event-price-save" onClick={savePricing} className="btn-primary !py-2 text-xs"><FloppyDisk size={14} weight="bold" /> Save pricing</button>
            {pmsg && <span className="text-sm text-emerald-300">{pmsg}</span>}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        {EVENT_STATUSES.map((s) => (
          <button key={s || "all"} data-testid={`event-status-${s || "all"}`} onClick={() => setStatus(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-mono-display uppercase tracking-widest ${status === s ? "tab-active text-white" : "bg-white/5 text-slate-300"}`}>
            {s ? s.replace(/_/g, " ") : "all"}
          </button>
        ))}
      </div>

      {loading ? <div className="text-slate-400">Loading…</div> : (
        <div className="glass-strong rounded-3xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
              <tr><th className="text-left px-4 py-3">Event</th><th className="text-left px-4 py-3">Country</th><th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Paid</th><th className="text-right px-4 py-3">Actions</th></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} data-testid={`event-row-${it.id}`} className="border-t border-white/5">
                  <td className="px-4 py-3"><div className="font-medium flex items-center gap-1">{it.featured && <Star size={12} weight="fill" className="text-amber-300" />}{it.name}</div><div className="text-[10px] text-slate-500">{it.category} · {it.contactEmail || "—"}</div></td>
                  <td className="px-4 py-3 text-xs">{it.country}</td>
                  <td className={`px-4 py-3 text-xs font-mono-display ${STATUS_COLORS[it.status] || "text-slate-300"}`}>{(it.status || "").replace(/_/g, " ")}</td>
                  <td className="px-4 py-3 text-xs">{it.paid ? "✓" : "—"}</td>
                  <td className="px-4 py-3 text-right text-xs space-x-2 whitespace-nowrap">
                    {(it.status === "under_review" || it.status === "payment_pending") && <button data-testid={`event-approve-${it.id}`} onClick={() => act(it.id, "approve")} className="text-emerald-300 hover:underline">Approve</button>}
                    {it.status !== "rejected" && <button data-testid={`event-reject-${it.id}`} onClick={() => { const r = window.prompt("Rejection reason?"); if (r !== null) act(it.id, "reject", r); }} className="text-rose-300 hover:underline">Reject</button>}
                    <button onClick={() => act(it.id, "feature")} className="text-amber-300 hover:underline">{it.featured ? "Unfeature" : "Feature"}</button>
                    <button onClick={() => { const d = window.prompt("Extend by how many days?", "30"); if (d) act(it.id, "extend", Number(d)); }} className="text-cyan-300 hover:underline">Extend</button>
                    <button onClick={() => window.confirm("Delete this event?") && act(it.id, "delete")} className="text-slate-400 hover:text-rose-300">Delete</button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No event listings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const EMPTY_NEWS = { title: "", excerpt: "", body: "", category: "Business", country: "Global", source: "Vametra AI", image: "", url: "", featured: false, active: true };

function TradeNewsManager() {
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [err, setErr] = useState("");

  const reload = () => adminApi.get("/news/admin/all").then((r) => setItems(r.data.items || []));
  useEffect(() => { reload(); }, []);

  const save = async () => {
    setErr("");
    try {
      if (editing.id) await adminApi.put(`/news/admin/${editing.id}`, editing);
      else await adminApi.post("/news/admin", editing);
      setEditing(null); reload();
    } catch (e) { setErr(e?.response?.data?.detail || "Save failed"); }
  };
  const del = async (id) => { if (window.confirm("Delete this news item?")) { await adminApi.delete(`/news/admin/${id}`); reload(); } };

  return (
    <div className="space-y-5" data-testid="admin-trade-news">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400 max-w-xl">Editorial news appears on the Trade News feed (web + app) alongside live and AI-curated items. Feature important stories to pin them to the top.</p>
        <button data-testid="news-new" onClick={() => setEditing({ ...EMPTY_NEWS })} className="btn-primary !py-2 !px-4 text-xs"><Plus size={14} weight="bold" /> New article</button>
      </div>
      <div className="glass-strong rounded-3xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-[10px] font-mono-display tracking-widest uppercase text-slate-400">
            <tr><th className="text-left px-4 py-3">Title</th><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Country</th><th className="text-left px-4 py-3">Featured</th><th className="text-right px-4 py-3">Actions</th></tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className="border-t border-white/5">
                <td className="px-4 py-3 max-w-md truncate">{it.title}</td>
                <td className="px-4 py-3 text-xs">{it.category}</td>
                <td className="px-4 py-3 text-xs">{it.country}</td>
                <td className="px-4 py-3 text-xs">{it.featured ? <Star size={13} weight="fill" className="text-amber-300" /> : "—"}</td>
                <td className="px-4 py-3 text-right text-xs">
                  <button data-testid={`news-edit-${it.id}`} onClick={() => setEditing(it)} className="text-cyan-300 hover:underline mr-3">Edit</button>
                  <button onClick={() => del(it.id)} className="text-rose-300 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No editorial news yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur grid place-items-center p-6">
          <div className="glass-strong rounded-3xl p-6 w-full max-w-2xl max-h-[85vh] overflow-auto">
            <div className="flex items-center justify-between mb-3">
              <div className="font-display font-bold text-xl">{editing.id ? "Edit article" : "New article"}</div>
              <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <input data-testid="news-field-title" className="w-full glass rounded-xl px-4 py-2.5 text-sm" placeholder="Title" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              <textarea className="w-full glass rounded-xl px-4 py-2.5 text-sm" rows={2} placeholder="Excerpt / summary" value={editing.excerpt} onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })} />
              <textarea className="w-full glass rounded-xl px-4 py-2.5 text-sm" rows={4} placeholder="Body (optional)" value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
              <div className="grid sm:grid-cols-2 gap-3">
                <input className="glass rounded-xl px-4 py-2.5 text-sm" placeholder="Category" value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
                <CountrySelect data-testid="news-field-country" className="glass rounded-xl px-4 py-2.5 text-sm" placeholder="Global" value={editing.country} onChange={(e) => setEditing({ ...editing, country: e.target.value })} />
                <input className="glass rounded-xl px-4 py-2.5 text-sm" placeholder="Source" value={editing.source} onChange={(e) => setEditing({ ...editing, source: e.target.value })} />
                <input className="glass rounded-xl px-4 py-2.5 text-sm" placeholder="Image URL" value={editing.image} onChange={(e) => setEditing({ ...editing, image: e.target.value })} />
                <input className="glass rounded-xl px-4 py-2.5 text-sm sm:col-span-2" placeholder="Source URL (optional)" value={editing.url} onChange={(e) => setEditing({ ...editing, url: e.target.value })} />
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={editing.featured} onChange={(e) => setEditing({ ...editing, featured: e.target.checked })} className="w-4 h-4 accent-cyan-400" /> Featured</label>
                <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={editing.active !== false} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} className="w-4 h-4 accent-cyan-400" /> Active</label>
              </div>
              {err && <div className="text-rose-300 text-sm">{err}</div>}
              <div className="flex gap-3 justify-end">
                <button onClick={() => setEditing(null)} className="btn-ghost !py-2 text-xs">Cancel</button>
                <button data-testid="news-save" onClick={save} className="btn-primary !py-2 text-xs"><FloppyDisk size={14} weight="bold" /> Save</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
