import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Globe, Compass, Newspaper, CalendarBlank, Phone, List, X,
  GraduationCap, Calculator, ChartLine, MapPin, CaretDown, Brain,
  Package, ArrowsLeftRight, BookOpen, ShoppingBag, UsersThree,
  Briefcase, AddressBook, MagnifyingGlass, UserCircle, Tag, ShieldCheck, SealCheck, BellRinging,
} from "@phosphor-icons/react";
import { trackEvent } from "@/lib/analytics";
import { useSettings } from "@/lib/SettingsContext";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";

function NotifBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const load = () => api.get("/notifications").then((r) => setData(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  const toggle = async () => {
    const next = !open; setOpen(next);
    if (next && data.unread) { try { await api.post("/notifications/read"); } catch (_) {} setData((d) => ({ ...d, unread: 0 })); }
  };
  return (
    <div className="relative">
      <button data-testid="nav-notif-bell" aria-label="Notifications" onClick={toggle}
        className="relative grid place-items-center w-9 h-9 rounded-full hover:bg-white/5 text-slate-300 hover:text-white">
        <BellRinging size={16} weight="bold" />
        {data.unread > 0 && <span data-testid="nav-notif-badge" className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-[9px] font-bold text-black grid place-items-center">{data.unread}</span>}
      </button>
      {open && (
        <div className="fixed top-[68px] inset-x-4 sm:absolute sm:top-full sm:left-auto sm:right-0 pt-2 sm:w-[320px] z-50" onMouseLeave={() => setOpen(false)}>
          <div data-testid="nav-notif-panel" className="glass-strong rounded-2xl p-2 border border-white/10 shadow-2xl max-h-96 overflow-auto">
            {(data.notifications || []).length === 0 && <div className="p-4 text-xs text-slate-400">No notifications yet.</div>}
            {(data.notifications || []).map((n, i) => (
              <Link key={i} data-testid={`nav-notification-${i}`} to="/buyers" onClick={() => setOpen(false)} className="block px-3 py-2.5 rounded-xl hover:bg-white/5">
                <div className="text-sm font-semibold flex items-center gap-2"><ShieldCheck size={13} weight="fill" className="text-cyan-300" />{n.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{(n.body || "").slice(0, 120)}</div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const ROUTE_FEATURE = {
  "/tools": "tools", "/services": "services", "/brain": "brain",
  "/customs-compliance": "customs", "/intelligence": "intelligence", "/expo": "expo",
  "/academy": "academy", "/blog": "blog", "/trade-news": "trade_news",
};

const PRIMARY = [
  { to: "/", label: "Home", icon: Globe },
  { to: "/buyers", label: "Verified Buyers", icon: ShieldCheck },
  { to: "/tools", label: "Tools", icon: Calculator },
  { to: "/services", label: "Services", icon: Briefcase },
  { to: "/brain", label: "Vametra AI Brain", icon: Brain },
  { to: "/pricing", label: "Pricing", icon: Tag },
];

const EXPLORE = [
  { to: "/products", label: "Products", icon: Package, desc: "Product trade profiles" },
  { to: "/corridors", label: "Corridors", icon: ArrowsLeftRight, desc: "India → World trade lanes" },
  { to: "/countries", label: "Countries", icon: MapPin, desc: "Country trade profiles" },
  { to: "/regions", label: "Regions", icon: Globe, desc: "Europe · Middle East · Asia Pacific hubs" },
  { to: "/export", label: "Export Guides", icon: Compass, desc: "Every product × market guide we publish" },
  { to: "/industries", label: "Industries", icon: ShoppingBag, desc: "Sector deep-dives" },
  { to: "/expo", label: "Expos & Events", icon: CalendarBlank, desc: "Worldwide trade fairs" },
  { to: "/customs-compliance", label: "Customs", icon: Compass, desc: "Duty & document engine" },
  { to: "/intelligence", label: "Intelligence", icon: ChartLine, desc: "Commodities · FX · trends" },
];

const LEARN = [
  { to: "/academy", label: "Academy", icon: GraduationCap, desc: "Import export course + certificate" },
  { to: "/blog", label: "Blog", icon: BookOpen, desc: "Guides & playbooks" },
  { to: "/trade-news", label: "Trade News", icon: Newspaper, desc: "Live global trade feed" },
];

const MENUS = [
  { label: "Explore", items: EXPLORE },
  { label: "Learn", items: LEARN },
];

export default function Nav({ active = "/" }) {
  const [open, setOpen] = React.useState(false);
  const [openMenu, setOpenMenu] = React.useState(null);
  useEffect(() => { setOpen(false); setOpenMenu(null); }, [active]);
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { isAuthed } = useAuth();
  const [vstatus, setVstatus] = React.useState(null);
  useEffect(() => {
    if (!isAuthed) { setVstatus(null); return; }
    api.get("/verify/state").then((r) => setVstatus(r.data?.verification_status || "unverified")).catch(() => {});
  }, [isAuthed, active]);
  const isVerified = vstatus === "verified";

  const allowed = (to) => {
    const f = ROUTE_FEATURE[to];
    return !f || settings.features?.[f] !== false;
  };
  const primary = PRIMARY.filter((l) => allowed(l.to));
  const menus = MENUS
    .map((m) => ({ ...m, items: m.items.filter((t) => allowed(t.to)) }))
    .filter((m) => m.items.length > 0);
  const mobileLinks = [
    { to: isAuthed ? '/account' : '/login', label: isAuthed ? 'My account' : 'Sign in', icon: UserCircle },
    ...(isAuthed ? [{ to: '/verify', label: isVerified ? 'Verified' : 'Get Verified', icon: ShieldCheck }] : []),
    ...primary, { to: "/contact", label: "Contact", icon: Phone },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-50">
      <div className="glass-strong">
        <div className="max-w-7xl mx-auto px-3 sm:px-8 h-[68px] flex items-center justify-between gap-2">
          <Link to="/" className="flex items-center gap-2.5 group shrink-0 lg:pr-2 xl:pr-3" data-testid="nav-logo-link">
            <LogoMark />
            <div className="leading-none">
              <div data-testid="nav-brand-wordmark" className="font-brand brand-wordmark text-[13px] sm:text-[15px] leading-none">
                Vametra <span className="brand-wordmark-ai">AI</span>
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-0.5">
            {primary.map((l) => {
              const Icon = l.icon;
              const isActive = active === l.to || (l.to === "/tools" && active.startsWith("/tools"));
              return (
                <Link key={l.to} to={l.to}
                  data-testid={`nav-link-${l.label.toLowerCase().replace(/\s+/g, "-")}`}
                  className={`flex items-center gap-1.5 px-2 xl:px-2.5 py-2 rounded-full text-[12.5px] xl:text-[13px] font-medium whitespace-nowrap transition-all ${
                    isActive ? "tab-active text-white" : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}>
                  <Icon size={14} weight="duotone" />{l.label}
                </Link>
              );
            })}

            {menus.map((m) => (
              <div key={m.label} className="relative"
                onPointerEnter={e => { if (e.pointerType === 'mouse') setOpenMenu(m.label); }}
                onPointerLeave={e => { if (e.pointerType === 'mouse') setOpenMenu(null); }}>
                <button
                  data-testid={`nav-menu-${m.label.toLowerCase()}`}
                  onClick={() => setOpenMenu(openMenu === m.label ? null : m.label)}
                  aria-expanded={openMenu === m.label}
                  onKeyDown={e => { if (e.key === 'Escape') setOpenMenu(null); }}
                  className="flex items-center gap-1.5 px-2 xl:px-2.5 py-2 rounded-full text-[12.5px] xl:text-[13px] font-medium whitespace-nowrap text-slate-300 hover:text-white hover:bg-white/5">
                  {m.label}
                  <CaretDown size={11} className={`transition-transform ${openMenu === m.label ? "rotate-180" : ""}`} />
                </button>
                {openMenu === m.label && (
                  <div className="absolute top-full right-0 pt-2 w-[340px]">
                    <div className="glass-strong rounded-2xl p-2 border border-white/10 shadow-2xl">
                      {m.items.map((t) => {
                        const Icon = t.icon;
                        return (
                          <Link key={t.to} to={t.to}
                            data-testid={`nav-menu-item-${t.label.toLowerCase().replace(/\s+/g, "-")}`}
                            className="flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5">
                            <div className="w-9 h-9 rounded-lg grid place-items-center bg-gradient-to-br from-cyan-500/20 to-violet-500/20 border border-white/10 shrink-0">
                              <Icon size={16} weight="duotone" className="text-cyan-300" />
                            </div>
                            <div>
                              <div className="text-sm font-semibold">{t.label}</div>
                              <div className="text-[11px] text-slate-400">{t.desc}</div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}

            <Link to="/contact"
              data-testid="nav-link-contact"
              className={`flex items-center gap-1.5 px-2 xl:px-2.5 py-2 rounded-full text-[12.5px] xl:text-[13px] font-medium whitespace-nowrap transition-all ${
                active === "/contact" ? "tab-active text-white" : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}>
              <Phone size={14} weight="duotone" />Contact
            </Link>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {isAuthed && <NotifBell />}
            <Link to="/search" data-testid="nav-search" aria-label="Search" className="hidden sm:grid place-items-center w-9 h-9 rounded-full hover:bg-white/5 text-slate-300 hover:text-white">
              <MagnifyingGlass size={16} weight="bold" />
            </Link>
            {isAuthed && (isVerified ? (
              <Link to="/verify" data-testid="nav-verified"
                className="!hidden md:!inline-flex items-center gap-1.5 btn-ghost !py-2 !px-4 text-[12px] !border-emerald-400/40 !text-emerald-200 !bg-emerald-500/10 hover:!bg-emerald-500/15"><SealCheck size={15} weight="fill" /> Verified</Link>
            ) : (
              <Link to="/verify" data-testid="nav-get-verified"
                className="!hidden md:!inline-flex items-center gap-1.5 btn-ghost !py-2 !px-4 text-[12px] !border-emerald-400/30 !text-emerald-200 hover:!bg-emerald-500/10"><ShieldCheck size={15} weight="fill" /> Get Verified</Link>
            ))}
            <button data-testid="nav-cta-account" aria-label={isAuthed ? "My account" : "Sign in"} onClick={() => { navigate(isAuthed ? "/account" : "/login"); }}
              className="!hidden sm:!inline-flex btn-ghost !py-2 !px-4 text-[12px] gap-1.5"><UserCircle size={15} weight="duotone" />{isAuthed ? "Account" : "Sign in"}</button>
            <button data-testid="nav-cta-explore" onClick={() => { trackEvent("explore_platform_click", { location: "nav" }); navigate("/tools"); }}
              className="btn-primary !hidden sm:!inline-flex !py-2 !px-3 text-[12px] whitespace-nowrap shrink-0">
              <span className="2xl:hidden">Explore</span>
              <span className="hidden 2xl:inline">Explore Vametra AI</span>
            </button>
            <button data-testid="nav-mobile-toggle" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className="lg:hidden text-white p-3" onClick={() => setOpen(!open)}>
              {open ? <X size={22} /> : <List size={22} />}
            </button>
          </div>
        </div>

        {open && (
          <div data-testid="nav-mobile-menu" className="lg:hidden border-t border-white/5 max-h-[calc(100dvh-68px)] overflow-y-auto overscroll-contain">
            <div className="px-5 py-4 grid gap-1">
              {mobileLinks.map((l) => {
                const Icon = l.icon;
                return (
                  <Link key={l.to + l.label} to={l.to} onClick={() => setOpen(false)}
                    data-testid={`nav-mobile-${l.label.toLowerCase().replace(/\s+/g, '-')}`}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-200 hover:bg-white/5">
                    <Icon size={16} weight="duotone" />{l.label}
                  </Link>
                );
              })}
              {menus.map(m => <div key={m.label} className="border-t border-white/10 mt-2 pt-2">
                <button type="button" data-testid={`nav-mobile-group-${m.label.toLowerCase()}`}
                  aria-expanded={openMenu === m.label} aria-controls={`nav-mobile-${m.label.toLowerCase()}-links`}
                  onClick={() => setOpenMenu(openMenu === m.label ? null : m.label)}
                  className="w-full min-h-12 px-3 flex items-center justify-between text-slate-200 rounded-xl hover:bg-white/5">
                  {m.label}<CaretDown size={16} className={openMenu === m.label ? 'rotate-180' : ''} />
                </button>
                {openMenu === m.label && <div id={`nav-mobile-${m.label.toLowerCase()}-links`} data-testid={`nav-mobile-group-${m.label.toLowerCase()}-links`}>
                  {m.items.map(t => <Link key={t.to} to={t.to} onClick={() => setOpen(false)}
                    data-testid={`nav-mobile-${t.label.toLowerCase().replace(/\s+/g, '-')}`}
                    className="flex items-center gap-3 pl-6 pr-3 py-3 rounded-xl text-slate-200 hover:bg-white/5">
                    <t.icon size={16} weight="duotone" />{t.label}
                  </Link>)}
                </div>}
              </div>)}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

export function LogoMark({ size = 36 }) {
  return (
    <img
      src="/brand/vametra-mark.png?v=2"
      alt="Vametra AI logo — Intelligence Beyond Borders"
      height={size}
      style={{ height: size, width: "auto" }}
      className="relative shrink-0 select-none drop-shadow-[0_0_10px_rgba(0,194,255,0.35)]"
      draggable="false"
    />
  );
}
