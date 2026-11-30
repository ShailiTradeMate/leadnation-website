# LeadNation — Changelog

## 2026-09-30 — Mobile dropdown repair + complete location reference
- Shared touch/search/keyboard picker replaced 58 native selects across 22 pages; added country selectors to remaining country text fields. Responsive signup/header fixes, mobile Explore/Learn groups, pointer-aware navigation, no mobile floating-button obstruction, bounded decoration.
- 250 countries/territories, 4,963 subdivisions, 148,038 city records; on-demand per-country loading, dependent resets, missing-locality custom entry. Offline ODbL dataset, no new external API keys. Country APIs aligned to 250 and Expo ISO/full-name/legacy aliases match.
- Agent iteration67 followed by 15/15 API retest, real onboarding country/state/city/role checks (no mutation), mobile touch and desktop keyboard/focus checks, admin-modal layering, zero overflow in final mobile/desktop checks. Safari binary unavailable: physical-device acceptance still required.
- Full current details: `PRD.md`; previous 721-line PRD retained in `PRD_HISTORY_PRE_MOBILE_2026-09-30.md` to preserve historical evidence without continuing to grow the requirements file.
- No auth credentials, prices, user profiles, or verification statuses changed. Latest Business Services pricing and Academy/Brain/marketing backlog remain unchanged.


## 2026-08-07 (later) — Payment emails (user + admin) + Admin CMS Payments table
Reported: user paid ₹499 (India Razorpay) but received no email. Root cause: checkout never passed the buyer email → email send was skipped. Verified iteration_42 (8/8 backend PASS + CMS renders); emails confirmed dispatching via Resend (sent:True).
- Unified `_finalize_paid()` in monetize.py for BOTH gateways (Razorpay IN + Stripe INTL): atomic-idempotent, activates subscription, enriches the TX, and sends TWO emails.
- Order creation now resolves the user's profile server-side (email, name, mobile, country, uid, customerId) and stores on the TX — so receipts always have the buyer's details even if the client didn't pass them. Razorpay payment.fetch also supplies method (UPI/card/netbanking), email, contact.
- emailer.py: rich `subscription_success` (user) email — detail table (plan, amount, period, active-until, payment mode, transaction id, invoice, user id, customer id, email), benefits list, LeadNation logo + app name + parent company 'Vametra AI Technologies Pvt. Ltd.'. New `admin_payment_alert` email to ADMIN_EMAIL with full user + payment details + transaction id.
- Admin CMS: new **Payments** tab (`PaymentsManager.jsx`) — summary cards (paid count, revenue INR, revenue USD), search, status filters, and a table of every transaction with transaction id, customer, user/customer id, mobile, country, gateway·mode, plan, amount, status, invoice. Endpoint `GET /api/payments/admin/transactions`.
- REDEPLOY required to activate on production. NOTE: the ₹499 payment already made on production was finalized by the OLD code (no email); only payments AFTER redeploy will send emails + log to the new CMS table.


## 2026-08-07 — FIX: India checkout routed to Stripe instead of Razorpay (production)
Reported: on leadnation.app, India Pricing (₹499) opened a Stripe cs_test checkout instead of Razorpay.
- Diagnosis (via live prod curl): production HAD the Razorpay keys (razorpayEnabled=true, /payments/razorpay/order → 200) but the stored pricing_config gateways.razorpay.enabled was stale/false in the production Mongo, so gateway_for() fell back to Stripe.
- Fix (`pricing.py gateway_for`): key-presence is now the source of truth — IN region returns 'razorpay' whenever RAZORPAY_KEY_ID is set (unless admin force_disabled), INTL → stripe. Removes dependency on the stale DB flag.
- Verified iteration_41: preview IN→razorpay (₹499 Razorpay modal), INTL→stripe ($9). No live payment made.
- ACTION: production must REDEPLOY to pick up this routing fix (keys already present on prod, no re-add needed).
- Note: production STRIPE_API_KEY is a TEST/sandbox key (cs_test) — INTL live payments won't capture until swapped to a live Stripe key. India/Razorpay unaffected.


## 2026-08-06 (later) — Razorpay LIVE keys activated + verified
- Added LIVE `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`/`RAZORPAY_WEBHOOK_SECRET` to backend/.env (env-only, never logged). Restarted. gateway_for(IN) now returns 'razorpay', razorpayEnabled=true.
- Verified (iteration_40, 13/13 backend PASS, no real payment made): live order creation with correct paise (download 2500 / monthly 49900 / annual 399900 INR), TX persisted, /verify rejects bad signature (400), /webhook rejects bad signature (400), Stripe INTL regression OK, professional services (GST/IEC) confirmed enquiry-only (excluded from Razorpay).
- Bug fixed (found by testing agent): Pricing.jsx local handler was named `startCheckout`, shadowing the imported helper → recursion; renamed local to `handleCheckout`. Razorpay modal now opens with live checkout (₹499, UPI/Cards/Netbanking). CommandCenter/AccountPage unaffected.
- Webhook URL registered in dashboard = https://leadnation.app/api/webhook/razorpay (production). NOTE: keys/code are in PREVIEW; production (leadnation.app) gets them only after REDEPLOY. Handler-path verification works on preview immediately; webhook backup only reaches production post-redeploy.


## 2026-08-06 — Razorpay Standard Checkout (build-ready, dormant pending keys)
Verified via curl: gateway resolves to Stripe while no key (razorpayEnabled=false); /payments/razorpay/order & /verify return 503 until configured; Stripe checkout regression OK ($9 monthly returns url). Happy-path NOT yet tested (awaiting Razorpay TEST keys).
- Used integration_expert verified playbook. Backend (`monetize.py`): `POST /payments/razorpay/order` (server-side price from pricing engine, amount in paise, creates Razorpay Order + TX row _id=order_id, gateway="razorpay"), `POST /payments/razorpay/verify` (server-side `verify_payment_signature` using DB order_id + `payment.fetch` captured check → idempotent entitlement), `POST /webhook/razorpay` (`verify_webhook_signature`, order.paid/payment.captured, idempotent). `_apply_paid_razorpay()` mirrors Stripe paid branch (activate 30/365-day sub + receipt email). `_sync_status` short-circuits for gateway=="razorpay" so downloads reuse existing flow.
- Frontend: new `lib/checkout.js` `startCheckout()` auto-routes IN→Razorpay (when keys present) else Stripe; Razorpay success funnels back to the SAME `/account?session_id=<order_id>` URL so all post-payment logic (sub activation, PDF download record) stays unified. Wired into Pricing.jsx, CommandCenter.jsx, AccountPage.jsx.
- Scope guard: Razorpay used ONLY for subscription/report/download/event checkout. **Professional services (GST/IEC registration in services.py) are enquiry/lead-based with NO online checkout — they will NOT use these keys** (separate keys later, per user).
- Pricing config `gateways.razorpay.enabled=true` (default + live doc) — still gated by env `RAZORPAY_KEY_ID` so live users stay on Stripe until keys added.
- Env vars needed: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Razorpay SDK added to requirements.txt.
- Deploy note: built in PREVIEW; needs redeploy to reach production (leadnation.app).



## 2026-08-04 — VBIE Production Recurring Intelligence Service + new GREEN sources + phased CH bulk + auto-filters
Verified: test_reports/iteration_39.json (11/11 backend PASS + full frontend PASS) + manual curl hardening (422/400/409).
- **Root cause found & reported**: 0 new buyers added because (a) only the WEEKLY cycle fetched new buyers — the daily job just re-scored; and (b) APScheduler used an in-memory jobstore that reset on every backend restart, so the weekly job never actually fired (`vbie_cycles` had only manual runs).
- **NEW `vbie_scheduler.py`** — production DB-backed recurring engine (replaces in-memory APScheduler). Persistent job store in Mongo (`vbie_jobs`), survives restarts, automatic catch-up (persisted `next_due_at`), retry queue w/ exp backoff, failure alerts (admin notification + email), health heartbeat (`vbie_engine_health`), per-source incremental checkpoints (`vbie_checkpoints`), source-specific interval schedules, job history (`vbie_job_history`). 30s asyncio tick loop; single-runner locks; reclaims stuck locks on boot. No cycle silently skipped.
- Jobs: weekly_full (Sun 02:00), daily_brain reconcile (05:00: dedupe·LEI·brain·change-detect·alerts·audit·daily digest), monthly_bulk (1st 04:00), + per-source discovery jobs (eu_ted, uk_companies_house, cid_canada, no_brreg, cz_ares). Checkpointed discovery grows the DB daily (CH pages via start_index; Norway/Czech paginate; TED rolling window).
- **New GREEN sources ENABLED**: Norway Brønnøysund Enhetsregisteret (NLOD, no key) + Czechia ARES (MoF open data, no key — walks CZ-NACE 46 wholesale codes ≤1000/query). Scaffolded DORMANT pending keys: France SIRENE, Japan NTA, Australia ABN, Denmark CVR, Singapore ACRA, Finland PRH (added to source registry; run once key+legal approval supplied).
- **Companies House phased bulk** (`run_ch_bulk_phase`, targets 100K→500K→1M→5M) with QA snapshot (counts, dedupe, search latency, audit). Bulk connector now STREAMS to disk (pod-safe, no 500MB in RAM) and FILTERS by importer/wholesaler SIC 46xxx (quality: never labels the whole register as buyers). Endpoint hardened: target required (no default), 409 if a phase is running, detached task.
- **Auto-updating filters** confirmed: `/api/buyers/meta` uses live `db.distinct` → Market/Sectors/Corridors/Trust auto-include new data (Norway + Czechia now appear; corridors 30→31).
- **Admin monitoring dashboard** in BuyersManager.jsx: engine health badge, jobs table (Run now / Pause per job), source checkpoints, job history, CH phased-bulk controls. Endpoints under `/api/buyers/admin/engine/*` + `/bulk/*`.
- Integrity fix: removed 36,485 generic non-SIC-filtered UK records accidentally ingested during QA (mislabeled sector) — restored evidence-first accuracy. Post-fix: 13,368 buyers, audit 0 quarantined.
- Files: vbie_scheduler.py (new), vbie_engine.py (run_reconcile, run_incremental discovery, run_ch_bulk_phase), vbie_connectors.py (connector_norway, connector_ares_cz, DISCOVERY_ADAPTERS, discover_source, streaming SIC-filtered CH bulk), vbie_core.py (sources+approvals), vbie_admin.py (monitoring+bulk endpoints, audit vbie-bulk prefix), server.py (wire scheduler+indexes), BuyersManager.jsx (dashboard).



## 2026-07-14 (later) — Brand logo + Tagline lock + AI Search Optimization (AEO/LLM) — frontend + email
Verified: test_reports/iteration_28.json (all PASS after footer tagline fix).
- **Tagline LOCKED** to "Intelligence Beyond Borders" everywhere: `lib/brand.js`, footer (visible sub-brand line), Organization JSON-LD slogan (dynamic + static index.html), meta description, email header (emailer.py), llms.txt. Removed stray "Without Borders" from brand guidelines. Confirmed 0 occurrences of wrong tagline in DOM.
- **Real LeadNation logo** wired from user assets: generated clean transparent LN mark (`public/brand/ln-mark.png`) used in Nav + Footer (replaced old SVG globe); built favicons (16/32/ico), apple-touch-icon, PWA icons (192/512), `manifest.json`, and a branded 1200×630 `og-default.png` (LN icon + LEAD/NATION wordmark + tagline) via PIL. index.html head now links favicons/apple-touch/manifest. Logo assets built from user's transparent app-icon (correct "Beyond Borders").
- **AEO / Entity SEO**: enriched `organizationSchema` (@id, founder=Vaibhav Deshmane, foundingDate 2025, foundingLocation, knowsAbout[13], areaServed, PostalAddress, logo ImageObject, sameAs) in SEO.jsx + static index.html. Added reusable builders `articleSchema`, `productSchema`, `howToSchema`. Wired NewsArticle (TradeNewsDetail), BlogPosting (Blog), Event (EventDetail). Expanded `llms.txt` with entity summary/founder/mission/citation guidance.
- Deliverables: `AI_SEARCH_AEO_REPORT_2026-07-14.md` (AI Search Readiness, AEO 86/100, LLM 88/100, KG readiness, structured-data report, entity SEO, content strategy §7, audit §8).
- OPEN follow-ups: wire productSchema on /products/:slug + howToSchema on tool pages; owner: Crunchbase/Wikidata/LinkedIn About for KG authority; publish 20 flagship guides.


## 2026-07-14 — Production Polish Sprint (UX · SEO · Performance · Marketing) — frontend-only
No new features; no backend/auth/DB/Firebase changes. Verified: test_reports/iteration_27.json (13/13 PASS).
- **P0 Global scroll fix**: new `components/ScrollToTop.jsx` (useLayoutEffect + `history.scrollRestoration='manual'`) mounted in `App.js` router. Every navigation opens at top (navbar/footer/cards/Back-Forward, desktop+mobile); hash anchors (`/#download`) still scroll to section.
- **Performance**: `App.js` rewritten with `React.lazy` + `<Suspense>` for all ~40 routes (Home eager). Accessible route loader (`role=status` + sr-only).
- **SEO**: `SEO.jsx` rewritten with reusable JSON-LD builders (organization/website/softwareApplication/faq/breadcrumb/event); `schema` prop accepts arrays; added og/twitter image:alt, richer robots. Home now renders `<SEO>` (was imported-but-unused) with FAQ schema; Pricing gets Breadcrumb+FAQ; added SEO to Marketplace/Network. Deduped site-wide schema (kept static in index.html). Added `public/llms.txt` for AI-search discoverability. index.html Organization gets legalName+slogan+LinkedIn sameAs + SoftwareApplication block.
- **Marketing / social**: new `src/lib/brand.js` single-source config (TAGLINE="Intelligence Beyond Borders", SOCIALS[], SAME_AS). Instagram + LinkedIn wired in Footer, Contact, JSON-LD sameAs, OG/Twitter. Adding a future platform = one array entry. `data/contact.js` now sources socials from brand.js.
- **Auth UX** (earlier this session): login shows Google-only guidance on `auth/invalid-credential` (Firebase enumeration protection blocks pre-detection). App-team fix documented in `GOOGLE_ONLY_ACCOUNT_FIX.md`.
- Deliverables: `POLISH_SPRINT_REPORT_2026-07-14.md` (UX/SEO/Perf/Marketing/A11y/CWV/before-after/growth recs).
- Branding: logos/favicon/app-icon UNTOUCHED pending owner's final assets.


## 2026-07-06 — Expo & Events Engine + Real-time Trade News + Uploads/Payments/Email (v1.1)
Feature freeze temporarily lifted for user-requested build. All shared with mobile app (same backend/DB/Firebase).

### Expo & Global Events Engine
- New backend `event_listings.py` (router `/api/events`). Collections: `expo_listings`, `event_submissions`, `event_payments`.
- Admin-curated + user-submitted + admin-approved lifecycle: payment_pending → under_review → published → expired / rejected.
- Public: `/events/list` (filters: category/country/industry/audience/q), `/events/filters` (dropdowns), `/events/{id}`, `/events/mine`, `/events/pricing`.
- Paid listings: India ₹10,000/30d (Razorpay), International $105/30d (Stripe). Pricing in Pricing Engine (`eventPricing`), admin-editable — never hardcoded. Razorpay falls back to Stripe(INR) until keys added.
- Admin: approve/reject(reason)/feature/extend/delete/create + pricing editor. 6 real starter expos seeded.
- Frontend: rewrote `Expo.jsx` (filters + featured), new `EventSubmit.jsx` (form + uploads + Stripe/Razorpay), new `EventDetail.jsx`.

### Trade News Engine (real-time + personalized)
- New backend `news_engine.py` (router `/api/news`). Hybrid: NewsData.io adapter + LeadNation Brain + admin editorial.
- `/news/feed` personalizes by signed-in user's country + role (guests get global); badges live/ai/admin.
- `/news/{id}` returns Brain "what does this mean for my trade?" impact (personalized when authed).
- Admin news CRUD + feature. Frontend `TradeNews.jsx` + `TradeNewsDetail.jsx` rewritten.

### Infrastructure
- New `storage.py` — provider-abstracted object storage (Emergent now; S3/Firebase/Spaces later). `/api/storage/upload` + `/file/{id}`.
- New `emailer.py` — Resend, 8 branded lifecycle templates, non-blocking (no-ops if key unset). `llm_util.py` helper.
- Env added (all optional in preview): NEWSDATA_API_KEY, RESEND_API_KEY, SENDER_EMAIL, PUBLIC_SITE_URL, RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET, STORAGE_PROVIDER.

### Removals (UI only; backend kept)
- Home: "Built for India" card removed ("Five engines" heading).
- Customs & Compliance: removed CHA Charges, Price Calculator, CHA Directory tabs.

### Docs
- Updated `TRADE_COMMAND_CENTER_APP_INTEGRATION_GUIDE.md` (ADDENDUM v1.1) + `APP_BUILD_PROMPT.md` with Events/News/Uploads/Payments/Email APIs.

### Testing — iteration_25.json
- Backend 17/17 pytest PASS; Frontend 7/7 public flows PASS. No issues. Admin UI not testable in preview (Firebase CORS) — admin backend endpoints PASS via X-Admin-Token.

## 2026-07-06 (later) — Resend email LIVE + deployment prep
- Reworked `emailer.py`: general service, all templates (user/events/reports/payments/admin), branded
  "LeadNation by Vametra AI Technologies Pvt Ltd" (serif wordmark, NO logo), Privacy/Terms/Contact footer,
  non-blocking + auto-retry on Resend 2/sec limit. Added `notify_admin` + `/events/admin/email-test`.
- Wired triggers: event admin-submission alert, 12h expiry sweep (expiring/expired), leads + service-request
  admin alerts, subscription_success/payment_failed + report_generated in monetize (best-effort via optional email).
- ENV live: RESEND_API_KEY (leadnation.app domain verified), SENDER_EMAIL, ADMIN_EMAIL=admin@leadnation.app.
  Test-delivered all templates to multiple inboxes — confirmed by user.
- Deployment prep: deployment_agent = PASS. Set prod `CORS_ORIGINS` (explicit domains, no wildcard).
  Task 7 SEO already correct (canonical/robots/sitemap/OG → leadnation.app). Payments stay TEST for launch
  (live Stripe/Razorpay keys post-deploy; code already env-ready, Razorpay auto-activates for IN).
  ADMIN_TOKEN/PASSWORD unchanged per user (rotate before public launch). Created LEADNATION_PRODUCTION_DEPLOYMENT_REPORT.md.
- Docs updated: PRODUCTION_READINESS.md (email LIVE), APP_BUILD_PROMPT.md + INTEGRATION_GUIDE (v1.1 APIs).

### Not yet done (owner action required) — Production deployment Tasks 1–8
- Emergent deploy, GoDaddy DNS for leadnation.app, Firebase authorized domains, prod CORS_ORIGINS, live Stripe/Razorpay/Resend/NewsData keys, SEO canonical/sitemap to leadnation.app, final deployment report.

## 2026-06 — Brand refresh: new Vametra AI logo + Orbitron wordmark
- New circular "VAMETRA AI" logo applied site-wide: /brand/vametra-mark.png (nav + footer LogoMark),
  /brand/vametra-logo.png, app_icon, splash_screen, favicon.ico/16/32, apple-touch-icon,
  icon-192, icon-512, og-default.png (all regenerated from the supplied artwork).
- Brand font: Orbitron added to the Google Fonts import; new `.font-brand`, `.brand-wordmark`,
  `.brand-wordmark-ai` utilities in index.css. Applied to Nav, Footer, Auth shell, BrainWidget,
  DownloadCTA phone mock, TradeIntelReport and CommandCenterReport (PDF header).
- Home hero: big "VAMETRA AI" wordmark + "Intelligence Beyond Borders" rule placed in the blank
  area above the eyebrow (user-highlighted spot); h1 trimmed to lg:text-[56px] for hierarchy.
- Nav de-crowded: brand block gets lg:pr-5 xl:pr-8, links use px-2.5/xl:px-3 + whitespace-nowrap
  so the wordmark no longer touches the Home tab. Verified desktop 1920 and mobile 390.

## 2026-10-01 — LeadNation marketing stack removed (fresh start for vametra.com)
- Cleared `REACT_APP_GA4_ID`, `REACT_APP_GTM_ID`, `REACT_APP_CLARITY_ID` in frontend/.env
  (were leadnation.app properties: G-H5809GHQXW, GTM-5JM23MH4, y2xx93q69j). Meta Pixel already empty.
- Verified after restart: accepting cookies loads NO googletagmanager/clarity/facebook scripts;
  window.gtag/dataLayer/clarity/fbq all absent. Home + Tools pages, nav, consent banner unaffected.
- Deleted legacy LeadNation brand artwork: brand/ln-icon.png, ln-mark.png, logo_mark.png,
  logo_horizontal_dark.png, logo_horizontal_light.png (all unreferenced in src).
- Deleted legacy marketing docs: memory/ANALYTICS.md, AI_SEARCH_AEO_REPORT_2026-07-14.md,
  LEADNATION_BRAND_GUIDELINES.md. MARKETING_SETUP_GUIDE.md section 0 rewritten.
- Outbound scraper UA rebranded: "Vametra-VBIE/1.0 (+https://vametra.com)" (backend/vbie_connectors.py).
- Untouched on purpose (functional, not marketing): consent storage key `ln_cookie_consent`,
  DB_NAME, ADMIN_TOKEN, AUTH_API_BASE / DO identity API, Firebase keys, backend test fixtures.

## 2026-10-02 — Vametra GTM + GA4 wired and verified
- Keys set in frontend/.env: REACT_APP_GTM_ID=GTM-KWNFXB47, REACT_APP_GA4_ID=G-S858BWLS7P.
- GTM container v2 (exported JSON reviewed): 2 tags (Google Tag → Initialization-All Pages;
  GA4 - Vametra Events (gaawe) eventName={{Event}}, measurementIdOverride=G-S858BWLS7P,
  eventSettingsVariable=GA4 Event Settings - Vametra) + 1 regex Custom Event trigger covering all
  13 app events + 8 Data Layer variables (location, plan, tool, country, hs_code, amount, currency, buyers).
- Verified on preview after consent accept: gtm.js?id=GTM-KWNFXB47 and gtag/js?id=G-S858BWLS7P load,
  window.gtag true, and clicking Download App pushed `download_app_click` into dataLayer.
- PENDING: same two env vars must be set in the deployed environment + redeploy; then Clarity,
  GSC + Bing verification tokens, IndexNow key.

## 2026-10-05 — Sitemap consolidation + Clarity live
- REACT_APP_CLARITY_ID=ysliy7aa8k wired and verified (clarity.ms/tag/ysliy7aa8k loads after consent).
- Diffed the two production sitemaps: static had 77 URLs, dynamic /api/sitemap.xml had 67, and they
  disagreed on 42 URLs. Static wrongly listed /directory, /directory/*, /suppliers (all redirect to /)
  and /search; dynamic was missing /services/*, /legal/*, /marketplace, /network.
- backend/seo.py: added /marketplace, /network and the 5 /legal/* pages to _static_routes, and the
  11 SERVICES_DB slugs to _dynamic_routes → /api/sitemap.xml now emits 85 real URLs.
- Regenerated frontend/public/sitemap.xml from that output so both are byte-identical (85 URLs,
  no redirecting or noindex URLs). Needs a redeploy to go live.
- GSC "Couldn't fetch" on https://vametra.com/sitemap.xml investigated: production returns HTTP 200,
  valid XML, correct content-type, for Googlebot UA / empty UA / gzip / HTTP1.1 (edge is Cloudflare).
  Treated as a GSC fetch-lag, not a site defect. /api/sitemap.xml already reads Success.

## 2026-10-06 — IndexNow auto-ping wired (Bing/Yandex) + honest lastmod for Google
- backend/seo.py: notify_content_change() fire-and-forget helper; _ping_and_log() stamps
  db.seo_lastmod and audits to db.seo_pings, then submits to api.indexnow.org; cms_paths()/CMS_URL_MAP
  map CMS collections to public URL prefixes + hub pages.
- Hooks: admin.py CMS create/update/delete (blog, countries, products, corridors, industries,
  hsn_codes); event_listings.py admin create / admin edit / approve (/expo/{id} + /expo);
  news_engine.refresh_news() (/trade-news + /intelligence).
- Sitemap now also lists published expo detail pages (155 URLs total, was 85) and uses the real
  recorded lastmod per URL instead of today-for-everything.
- Weekly sweep Mondays 01:10 UTC + boot warm-up (boot sweep self-skips if swept within 24h, so
  restarts don't spam IndexNow). Admin audit endpoint GET /api/seo/ping-log (403 without token).
- frontend/public/sitemap.xml is now a <sitemapindex> pointing at /api/sitemap.xml, so the root-level
  file can never go stale; robots.txt comments updated.
- Google: no ping exists (sitemap ping deprecated 2023, Indexing API is JobPosting/BroadcastEvent
  only) — handled via accurate per-URL lastmod + GSC instead.
- Testing: iteration_68 — tests/test_iter68_seo_autoping.py, 16/16 passed; live IndexNow responses
  ok (200/202). Re-ran after the boot-sweep throttle fix: 16/16 passed.

## 2026-10-06 — GEO phase 1: llms.txt refresh + AI-referral tracking + keyword strategy
- frontend/public/llms.txt rewritten: added an "Answers to common questions" block (the text AI
  engines quote), priority corridor list, services/academy/buyers/corridors URLs, a Last-updated
  line, citation instructions ("cite the as-of date") and the canonical /api/sitemap.xml.
- frontend/src/lib/analytics.js: AI answer-engine referral detection for 17 hosts (ChatGPT,
  Perplexity, Gemini, Copilot, Claude, Grok, Meta AI, DeepSeek, Mistral, You.com, Phind, Poe, Andi)
  + utm_source fallback. Sticky per session (sessionStorage vm_ai_referral), fires an `ai_referral`
  event once per session and stamps `ai_engine` on EVERY later event and page_view, so AI-sourced
  conversions are segmentable in GA4/GTM/Clarity. Fires only with analytics consent.
- Verified on preview: ?utm_source=chatgpt → stored 'chatgpt', dataLayer rows
  [ai_referral, download_app_click] both carrying ai_engine; detection stays sticky across SPA navs.
- New doc memory/SEO_KEYWORDS.md: 40 target keywords (tiered T1/T2/T3, one page each, with target
  URLs), the top-10 country/corridor priority list backed by FY2025-26 DGCIS trade values, and a
  10-prompt monthly GEO audit list.

## 2026-10-07 — SEO/GEO Part 1: data foundation for product x country pages
- NEW backend/seo_pages.py (router /api/seo): /catalogue (8 products, 56 countries, 5 regions),
  /page-data/{product}/{country} (duty + preferential + RoDTEP + world/country demand + buyers +
  expos + news + sources[] + disclaimer + dataScore + indexable), /matrix (scores every combination,
  24h cache, concurrency 8), POST /refresh-all (admin: WITS + RoDTEP + trade cache + HS directory +
  news + expo engines, per-source report).
- Data sufficiency gate: duty 40 + demand 30 + buyers 15 + expos 8 + news 7; indexable needs >=70
  AND a real tariff record AND real demand. Low-score pages render noindex and are never submitted
  to sitemap/IndexNow; they flip automatically when data lands.
- FIXED: trade_intel returned "No trade data found" for every HS code (stale in-memory HS directory,
  5,606 of 16,818 codes; OEC members endpoint 307s). Now falls back to Mongo, rebuilds, and uses
  follow_redirects.
- NEW trade_intel.importer_table()/importer_detail(): per-country import value, world rank and share
  (222 reporting countries, OEC/BACI 2024), cached 14 days — gives every page unique real data.
- FIXED: /seo/matrix exceeded the 60s gateway limit; now asyncio.gather with semaphore(8) + cache.
  Verified: agarbatti x middle-east = 9 combos in 8.5s, 8 indexable, Bahrain correctly excluded
  (score 37, no tariff record). basmati->germany score 100 (duty 0% WITS 2023, RoDTEP 1.0%,
  $462.7M imports rank 20/222 OEC 2024, 5,280 buyers, 4 expos, 4 news).
- Docs: memory/seo/EXECUTION_PLAN.md (6-part plan + status board + 7-item owner backlog).

## 2026-10-07 — SEO/GEO Part 2: full HS directory + product x country page template
HS CODES EVERYWHERE (owner request)
- trade_intel: hs_search() now queries Mongo (was a stale in-memory map), new GET /hs-directory
  (search by code prefix or description, chapter/section filter, paging) and GET /hs-chapters
  (96 chapters with counts + WCO section names). ensure_hs_directory() runs at startup: creates a
  unique index on hs6, rebuilds if the directory is partial.
- Deduped db.trade_hs_map 16,818 -> 5,606 unique codes = the complete WCO HS-2022 six-digit
  nomenclature. Every HS suggestion field on the site now searches all 5,606 codes.
- NEW components/HsCodePicker.jsx — shared searchable picker (debounced server search, keyboard
  nav, clear, mobile-friendly, data-testids). Wired into /tools/hsn-finder, /tools/duty-calculator
  and the /buyers HS filter. Customs & Compliance + Command Center suggestion inputs inherit the fix.

PART 2 — PRODUCT x COUNTRY TEMPLATE
- NEW pages/ExportProductCountry.jsx at route /export/:product/to/:country. Answer-first opener,
  trade snapshot, duty table with SOURCE/AS-OF line, demand (world + country + rank of 222), document
  checklist, buyer panel, landed-cost explainer, expos, news, 8-question FAQ, and a sticky action rail
  linking Brain / HS finder / duty / landed cost / buyers / Command Center / country / corridor.
- noindex is driven by the API's `indexable` flag; thin pages show an explicit notice.
- Buyer honesty: real counts in Europe; "coverage expanding + notify me" panel elsewhere. No invented counts.
- seo.py _product_country_routes(): only indexable=true rows enter the sitemap and the IndexNow sweep
  (sitemap now 182 URLs incl. 27 /export guides; agarbatti/bahrain correctly excluded).

SEO BUG FIXED SITE-WIDE
- public/index.html carried a static robots meta AND a canonical pointing at the homepage, so EVERY
  route emitted two robots tags and two canonicals (one wrong). Both removed — react-helmet is now
  authoritative. Verified: exactly one robots + one self-referencing canonical per page.

TESTING — iteration_69: backend 20/21 pytest (one transient 502 flake, endpoint verified by sibling
tests), frontend 100%, zero issues raised. tests/test_iter69_seo_hs_export.py.


## 2026-10-08 — Tools rewire (iteration 70)
- `/tools/*` embed real Customs & Compliance Engine components; mock backend removed; HSN Finder on full 5,606-code directory with RoDTEP/IGST/WITS duty; Buyer Discovery on real buyer records; `LaneCountrySelect` fixes wrong (alpha-2) lane codes in Customs Engine + Command Center; `BrainNextSteps` panel + `POST /api/tools/next-steps`; `/customs-compliance?tab=` deep links; export-guide tool rail pre-filled with lane params; `HsCodePicker` mobile overflow fix.
- Tests: `backend/tests/test_iter70_tools_rewire.py` 25/25; frontend flows all green (`test_reports/iteration_70.json`).

- 2026-10-08 (follow-up): HSN Finder made global — Exporting-from + Importing-to selectors; cards = destination MFN duty, preferential rate for the chosen origin, destination VAT/GST; India RoDTEP/GST shown only when origin/destination is India; HS code highlighted large; Brain steps carry `from=` origin. Verified US→Canada laptop (847130, 0% MFN, 5% GST).

## 2026-06 — Brain chat reliability fix
- `/brain?q=...` deep links no longer fire the question twice (React double-effect guard via presetDone ref + inFlight ref instead of loading state).
- Brain requests now use a 180s timeout (was global 30s axios timeout) in Brain page, BrainWidget and Command Center brain panel — this was the cause of "Something went wrong reaching the Brain".
- Errors now distinguish timeout vs 429 vs generic, and show a "Retry this question" button (data-testid brain-retry-N).
- Verified in browser: /brain deep link renders one question and a full sourced answer, no error.
- Open: Brain still defaults an unspecified market to India (tracked under "Global Tool Copy" backlog item).

## 2026-06 — Global tool copy, country benefits map, GEO answer layer
### Global tool copy (origin-aware)
- Duty Calculator, Landed Cost Calculator, Export Incentive Finder, HSN Finder and Tools hub copy rewritten: no India-only wording for non-Indian exporters. Incentive finder no longer fixes origin to India.
- `duty_engine.duty_and_benefits()` now returns `exportSupport` for ANY origin; RoDTEP `exportBenefit` stays India-only.
- `trade_tools.hsn_finder()` returns `exportSupport` + origin-aware `sources` (DGFT only listed when origin=India).
- `tools_brain.deterministic_steps()` origin-aware; `_export_page(hs, dest, origin)` only offers the India-export guides for India origin; added an "Export support in {country}" next step.
- Removed the expired Interest Equalisation scheme from /api/customs/benefits; that card relabelled "Indian Government Schemes (DGFT)".

### Country benefits map (NEW backend/export_incentives.py)
- Curated registry of 52 exporting countries, ~100 schemes: scheme name + administering authority + OFFICIAL url + what it gives + kind (remission/drawback/tax-refund/temporary-import/finance/insurance/grant). Official URLs web-verified Jun 2026.
- CTO decision: directory-level coverage with official links; NO percentage is ever shown unless the government publishes an official rate schedule (today only India RoDTEP, flagged `hasRateSchedule`). Uncovered countries return an honest "not yet verified" note instead of invented schemes.
- Routes: GET /api/incentives/countries, GET /api/incentives/{code}. UI: `frontend/src/components/CountryIncentiveMap.jsx` on the Export Incentive Finder.

### SEO/GEO answer layer (NEW backend/seo_answers.py)
- Platform constraint: Emergent CRA deploys serve the frontend from Cloudflare with SPA routing, so pre-rendered nested HTML files are NOT served. True prerender needs the platform "Enable Search Engine Crawling and Optimisation" toggle (user to switch on) or a Next.js/external deploy.
- Built instead: crawlable answer documents with the full page text — GET /api/answers/index, /api/answers/md/{path}, /api/answers/html/{path}, /api/answers/json/{path}. 8 tool/Brain pages + every indexable export guide (106 docs today).
- Each HTML doc carries exactly one canonical back to the human page, keeps source + as-of year on every figure, and is listed in /api/sitemap.xml and public/llms.txt.

### Verification
- Testing agent iteration 71: backend 19/19 pytest (`backend/tests/test_iter71_origin_geo.py`), frontend 100%, no mobile overflow. `schemes` count field renamed to `schemeCount` after review; re-verified in browser.

## 2026-06 — SEO/GEO Part 4: region hubs
- NEW `/regions` index + `/regions/europe`, `/regions/middle-east`, `/regions/asia-pacific` hubs (`frontend/src/pages/RegionsIndex.jsx`, `RegionHub.jsx`, routes in App.js).
- Backend `seo_pages.py`: REGION_HUBS (intro + 4 verified facts each), `_region_rows()` reading the 24h matrix cache, GET /api/seo/regions and GET /api/seo/region/{slug}. Per country: indexable guides, top import demand, applied duty range, buyer count or honest "coverage expanding", plus prefilled duty/landed-cost/buyers links and country-profile/corridor links only where those pages exist.
- Same indexability gate: a hub is only submitted for indexing with >=3 real-data guides and real demand (`indexNote` explains when not).
- GEO answer docs for hubs: /api/answers/md|html/regions/{slug}; added to /api/sitemap.xml (+ /regions static route) and public/llms.txt.
- Internal links (no orphans): Explore nav + footer -> /regions; export guide breadcrumb -> its region hub (epc-region-link).
- Added a daily 02:30 UTC + boot+5min matrix cache warm job (`seo._warm_matrix_cache`) so hubs never build on a user request (fixes the cold 502 the tester saw).
- Live data: Europe 20 markets / 38 guides / US$2.97B demand / 23,702 buyer records; Middle East 9 markets / 16 guides / US$4.03B demand / 0 buyers (coverage expanding); Asia Pacific 14 markets / 26 guides.
- Verified: testing agent iteration 72 — 14/14 new backend tests + 19/19 iter71 regression, frontend 100%, no mobile overflow. Local re-run after the warm-job fix: 33 passed.

## 2026-06 — SEO/GEO Part 5: publish batch 1 + internal link graph
### Published set
- 392 gate-approved guides live (8 product families x 49 markets avg) across 5 regions: Europe 152, Asia Pacific 104, Middle East 64, Americas 40, Africa 32.
- Added `americas` and `africa` REGION_HUBS (4 verified facts each) so every guide has a region parent — no region-orphan guides.
- Sitemap now ~975 URLs: /export, 8 product hubs, 392 guides, /regions + 5 hubs, 413 GEO answer docs.
- `POST /api/seo/publish-batch` (admin) submitted 562 URLs to IndexNow in 2 chunks, both HTTP 200.

### New pages
- `/export` — ExportGuidesIndex.jsx: all guides grouped by product, market search, region chips.
- `/export/:product` — ExportProductHub.jsx: per-product hub with stats (markets, demand, duty range, zero-duty markets, buyer records), all markets with duty/demand/rank, tool deep links, region + related-product links.

### Link graph (zero orphans)
- `backend/seo_pages.py`: MARKETING_PRODUCT_SLUG, `_approved_rows()`, `_related_links()`, GET /api/seo/guides, /api/seo/product-hub/{product}, /api/seo/guides-by-country/{country}; `page-data` now returns `related`.
- `frontend/src/components/LinkGraph.jsx`: RelatedGuides (same product other markets, same market other products, region hub, corridor, country profile, product overview) + CountryGuides.
- Guides: breadcrumb now points to /export/{product} (previously linked a NON-EXISTENT /products/{seo-slug} for 5 of 8 products — real broken-link bug, fixed).
- Country profiles, corridor pages and marketing product pages now list their published guides; nav + footer carry "Export Guides".
- GEO answer docs added for the 8 product hubs (413 docs total); llms.txt documents /export, product hubs and all 5 region hubs.

### Verification
- Testing agent iteration 73: 16/16 new backend tests, frontend 100%, zero-orphan reachability confirmed, no mobile overflow. Low-priority testids added afterwards (hub-duty/hub-landed/hub-buyers/hub-market-region/hub-market-corridor) and the stale iter72 3-region assertion updated. Local re-run: 49 passed.

## 2026-06 — Live HTTP audit of all 975 sitemap URLs + two SEO fixes
### Audit (prod, Googlebot UA, redirects not followed, 2026-10-09 22:27 UTC)
- 975/975 = HTTP 200. Zero 3xx, zero 404, zero 5xx, zero timeouts.
- 562 landing pages / 413 machine-readable answer docs.
- Answer docs: 413/413 exactly one canonical, zero canonical mismatches, h1 on all, median 280 words, min 127 — no thin docs. Median 430ms.
- Landing pages: every page type rendered for Googlebot EXCEPT export guides — only 67/392 rendered; 325 returned the ~202-word SPA shell (no h1, no canonical). Rendered pages avg 1.6s vs 11s for the shell ones = edge pre-render worker render timeout. API itself was fast (page-data 0.35-0.93s), so the cause was third-party analytics keeping the page off network-idle.
- Also found: /marketplace and /network emitted TWO canonical + TWO robots tags (page <SEO> plus AppFeatureNote <SEO>).

### Fixes applied
- NEW `frontend/src/lib/crawler.js`: `isSearchBot()` (strict bot/AI-crawler UA list) and `isCrawler()` (bots + headless renderers).
- `analytics.js applyConsent()` short-circuits for crawlers → GTM, GA4, Clarity, Meta Pixel are never injected into a crawler/pre-render render.
- `Layout.jsx` hides the floating Brain + WhatsApp widgets only for strict search bots (headless browsers keep the full UI so UI automation still works).
- `AppFeatureNote.jsx`: removed its `<SEO>`; the page-level SEO is authoritative.
- Verified by testing agent iteration 74 (frontend 100%): single canonical/robots on both pages with the correct page titles, analytics globals undefined under headless, widgets still render, cookie banner + content pages unaffected, no mobile overflow.
- PENDING: re-run the 392-guide audit after the next production deploy to confirm the rendered count rises from 67.

## 2026-10-10 — Export-guide pre-render root cause FOUND AND FIXED (page-data cache)
### Post-deploy re-audit (prod, Googlebot UA, 30-URL random sample)
- 26/30 guides rendered (87%) vs 21% (69/335) before the crawler-lean deploy — the crawler fix worked.
- Per-product probe exposed the remaining failures as product-specific, not random:
  basmati-rice 6/6, fresh-fruits 5/6, engineering-machinery 3/6, **pharmaceuticals 0/6**.

### Real root cause (ours, not the platform)
- `GET /api/seo/page-data/{product}/{country}` had NO response cache and ran its five
  sections sequentially. Timed on prod: pharmaceuticals/germany 13.8s, engineering-machinery/germany
  12.4s, basmati-rice/germany 0.35s. Section profile: `_duty_section` 14.58s cold / 0.92s warm —
  the whole cost is the WITS tariff lookup.
- `duty_cache` has a 7-day TTL AND the weekly refresh job CLEARS it, so after every weekly
  refresh each product x country duty lookup is cold again (~15s) until something warms it.
  Products users/matrix touched recently were fast; untouched ones (pharma) were always cold
  and always exceeded what the edge pre-render worker waits for -> bare SPA shell.

### Fixes
- `seo_pages.py` NEW `_build_page_data()`: the 5 sections + `_related_links` now run under
  one `asyncio.gather` instead of sequentially.
- `seo_pages.py` `product_country_page()`: 24h response cache in `db.seo_page_cache`
  (`PAGE_CACHE_TTL`), `?force=true` to rebuild, cached responses carry `cachedAt`.
- `seo_pages.py` NEW `warm_page_cache()` + admin route `POST /api/seo/warm-pages`
  (x-admin-token). Pre-builds all 448 product x country payloads, semaphore 3.
- `seo.py` NEW `_warm_page_cache()` scheduled 8 min after boot and daily 03:10 UTC, so a
  deploy or a weekly duty-cache clear self-heals without anyone touching it.
- `duty_engine.py` NEW `_WITS_GATE` (asyncio.Semaphore(4)) around `_wits_obs`. Without it the
  warmers fanned out hundreds of concurrent WITS calls and starved the event loop — that is
  exactly what made 27/29 of the first test run time out at 30s.
- `seo_pages.py` `matrix()` now coerces a non-int `min_score` to 0, fixing
  `'>= not supported between int and Query'` when called directly by the warmer
  (reported by the deployer agent; cosmetic for warming, not the shell cause).

### Verification
- Warm run: 448/448 built, 400 indexable (up from 392).
- page-data after warm: 0.229-0.242s across all 8 products incl. every URL that was a shell.
- API stays sub-second (0.39-0.58s) WHILE the background matrix force-rebuild runs — the
  WITS gate holds.
- `backend/tests/test_seo_page_cache.py`: **29 passed** (first run before the WITS gate: 27 failed
  on ReadTimeout).
- Preview `/export/pharmaceuticals/to/germany`: h1 + epc-related + epc-hub-crumb + real
  numbers (HS 300490, 0% MFN 2023, 0.7% RoDTEP, $25.75B imports rank #3).
- NOT yet live: needs a production deploy, then the boot warmer runs 8 min later. Re-audit after that.

### GSC state (owner screenshot, 10 Oct 2026)
- Both sitemaps Success, 975 discovered pages each. Discovery was never the problem; keep ONE
  canonical submission (`/api/sitemap.xml`) and do not resubmit as a remedy.

### Deployer agent verdict (run b5226749) — superseded
- Attributed the shell to the managed Cloudflare pre-render worker (cache/quota/route depth)
  because it has no Cloudflare visibility. The real cause was our own cold-cache latency.
  Lesson: profile the API per product before escalating to the platform.

## 2026-10-31 — Sitemap collapsed to 165 URLs in production (RCA + guard)

**Symptom (owner GSC screenshot, 31 Oct):** both sitemaps "Success" but only **165 discovered
pages**, down from **975 on 10 Oct**. Preview serves 975 at the same moment.

**RCA (verified by live curls, prod vs preview):**
- Missing in prod: 784 `/export/{product}/to/{country}`, 413 `/api/answers/html/*`, 5
  `/regions/{slug}`. Those pages still render 200 in prod — they are *excluded from the sitemap*
  by the indexability gate `score >= 70 AND duty AND demand`.
- `GET /api/seo/matrix` in prod: `indexable: 0`, every row `dataScore 70`, `countryImportsUSD: null`
  → the **demand pillar (30 pts) is missing**, so every row lands exactly 0 points short.
- `GET /api/trade-intel/stats?hs=330741` → prod `ok:false "No trade data found"`, preview `ok:true`.
  So the keyless **OEC World** fetch (`trade_intel._oec_stats`, api-v2.oec.world) fails **only from
  production**. Emergent support KB: deployed pods share an outbound egress IP pool; free keyless
  APIs get 429/blocked from it. Preview uses a different NAT IP, which is why it still works.
- Amplifier: the APScheduler warm job runs `matrix(force=True)` daily at 02:30 UTC and
  **overwrote the good `seo_matrix_cache` snapshot with all-indexable:false rows** during the
  outage → the sitemap shrank silently and stayed shrunk.

**Fix shipped (`backend/seo_pages.py::matrix`):** a rebuild that yields **0 indexable rows never
overwrites** a previous good snapshot; it logs and returns the old snapshot with `stale: True`.
Verified with `/tmp/guard_outage.py` (all five data pillars patched to None):
BEFORE 440 rows/392 indexable → rebuild returned `stale=True, indexable=392` → cache unchanged,
timestamp unchanged. Sitemap still 975 after the run.

**Still open (not fixable from the pod):**
- Prod egress to api-v2.oec.world. Deployer agent returned BLOCKED — deploy job
  `22864485-5793-4acd-98e6-32508017aff4` "does not resolve to a v3 deployment", so no prod logs,
  no in-pod egress test, no prod Mongo read. Support ticket to support@emergent.sh required.
- The guard cannot help prod *now*: its cache is already all-false, so prod needs **one successful
  rebuild** before it has a snapshot worth protecting.
- Durable route around the shared-IP problem: set **`COMTRADE_API_KEY`** (free, keyed, per-account
  quota — comtradedeveloper.un.org). `trade_intel.trade_stats` already prefers Comtrade when
  present and falls back to OEC, so the demand pillar stops depending on the shared egress IP.
  Note `importer_table()` (per-country import value/rank) is still OEC-only — a Comtrade key fixes
  the gate and the sitemap, not the per-country figure.

### Follow-up (same day) — UN Comtrade keyed fallback wired in
Owner created a free UN Comtrade subscription and saved `COMTRADE_API_KEY` (the exposed
screenshot key was regenerated first). `/api/trade-intel/status` now reports
`comtradeEnabled: true`.

Fixes in `backend/trade_intel.py` (the existing Comtrade path had never run, and was broken):
- `_comtrade_call` dropped `reporterCode="all"` — the API now rejects it with HTTP 400
  ("The field reporterCode is invalid"); omitting the param returns every reporter.
- Comtrade returns one row per mode-of-transport / customs procedure / 2nd partner (Germany alone
  = 468 rows). Now filtered to the aggregate row only (`motCode 0, partner2Code 0, customsCode C00`)
  and de-duplicated per reporter — without this the country total was ~8x inflated.
- `_m49_name()` maps Comtrade `reporterCode` (M49, same numbering as `duty_engine.COUNTRIES`) to
  the app's canonical names, so "United States" not "USA" and `importer_detail` matching works.
- New `_comtrade_importer_table()`; `importer_table()` falls back to it when OEC returns nothing,
  so per-country import value + world rank survive an outage too.
- `_comtrade_imports()` picks the newest year within 85% of the best reporter count (2025 is only
  ~124 reporters vs 145 for 2024 — picking the latest year understated the world total).
- `trade_stats` keeps **OEC as primary** and calls Comtrade **only when OEC fails**, so figures
  stay on one source (OEC also carries the trend + full importer table) and the free per-account
  quota is only spent during an outage.

Verified (`/app/memory/tests_comtrade_fallback.py`, OEC patched to fail): stats fall back to
`sourceKey: comtrade`, world $331.7M 2024/145 reporters, Germany $7.79M rank 16, demand pillar
returns both world and country values -> pages stay indexable. Testing agent iteration 82: 10/10
HTTP regressions pass, sitemap still 975 URLs, matrix indexable with no stale flag, OEC still
primary with trend intact. Known gap: UAE, Vietnam, Russia, Bangladesh and Sri Lanka don't report
to Comtrade, so their country figure is blank during an OEC outage (the sitemap gate only needs the
world total, so indexability is unaffected).

**Production still needs a deploy + one successful matrix warm** before GSC recovers.

### Post-deploy check (31 Oct, after owner redeployed)
- Prod `/api/trade-intel/status` → `comtradeEnabled: true` (key reached production).
- Prod `/api/trade-intel/stats?hs=330741&force=true` → still `ok:false`. The new code falls back to
  UN Comtrade (**different host**, `comtradeapi.un.org`, keyed) and that returns nothing too →
  production cannot reach *either* third-party host. So this is **not** provider-specific
  throttling of the keyless OEC endpoint; it looks like broader outbound egress blocking.
- Prod `/api/sitemap.xml` began returning **Cloudflare 520 / hanging >45s** while `/`, `/buyers`
  and other API routes stayed 200 — consistent with the boot warm job plus outbound calls hanging
  until timeout.

Shipped in response:
- `seo.sitemap_xml()` now runs every dynamic section **concurrently**, each under
  `asyncio.wait_for` (15s; lastmod 8s), and omits a section that is cold or failing instead of
  hanging. Verified with `/app/memory/tests_sitemap_timeout.py`: healthy = 975 locs; with two
  sections hanging it still returns a valid urlset (549 locs) in **15.0s** instead of never.
- New admin-only `GET /api/trade-intel/egress-check` (X-Admin-Token) probes OEC, UN Comtrade and a
  WITS control host from inside the pod and returns status/bytes/latency/error per host — the exact
  evidence the Emergent support ticket needs. Preview: all three 200 (0.55s / 1.43s / 0.66s).
  **Not live in production until the next deploy.**
- Testing agent iteration 83: 9/9 pass (sitemap 975 in 4.9s, no duplicates, egress-check 403
  without token and no key leakage, Comtrade fallback still PASS).

### Circuit breaker for the blocked data source (31 Oct, pre-publish)
Production can reach **UN Comtrade and WITS** but **not OEC** (`/api/trade-intel/stats` returned
`ok:true, sourceKey:"comtrade"` once the key landed). The remaining damage was latency: every page
build still tried OEC first and waited out the full httpx timeout before falling back, which is why
Googlebot measured 12.6s TTFB on `/export/agarbatti/to/bangladesh` and a 60s timeout on
`/api/answers/html/export/agarbatti` — the cause of "Discovered – currently not indexed" (887 pages).

- `trade_intel`: OEC client timeouts 20s/30s → **8s**, and a **circuit breaker** — one failure parks
  OEC for 10 minutes (`_oec_down()`, `OEC_COOLDOWN_MIN`), exposed as `oecSkippedUntil` on
  `/api/trade-intel/status`.
- `_comtrade_stats()` now derives from the cached `importer_table()` → **one** multi-MB Comtrade
  fetch per HS code instead of one per caller (exporters are empty in fallback mode, by design).
- `_comtrade_imports()` tries **year-2 first** and stops at 140 reporters — normally a single
  fetch, and sequential because the free tier answers concurrent full-table requests with HTTP 429.
  Completeness threshold raised 85% → **95%** so a partial newer year can't understate the figures.
- `/api/trade-intel/stats?force=true` now also refreshes `imptable:{hs}`, so Comtrade-sourced
  tables can be put back on OEC once egress is fixed (they otherwise sat for 14 days).

Measured with OEC simulated blocked: first call 13.7s (8s of it is the call that trips the breaker),
later cold HS codes 3.8–7.2s, repeat call **0.23s**, no 429s. Testing agent iterations 84 and 85 both
pass, including exactly one Comtrade fetch per cold HS code and the correct (complete) year.

### 31 Oct 2026 (late) — real root cause of the 157-URL production sitemap
Production egress is NOT the blocker any more: `/api/trade-intel/egress-check` and a forced
`stats?hs=330741` both reach OEC from the prod pod. The deployer RCA
(`/app/deployer-agent-docs/RCA_31100064-….MD`) + our own digging found four code problems:
1. `seo_pages.matrix()` rebuilt the 440-row matrix INLINE on a cold cache → hung past the ~100s
   edge timeout, so `seo_matrix_cache` was never written in prod and the sitemap sections
   (product-country / regions / answers) timed out every time → 157 URLs.
2. `duty_engine.start_scheduler()` ran `refresh_all()` **1 minute after every boot** and that did
   `duty_cache.delete_many({})` — every redeploy wiped the WITS tariff cache, so export guides and
   the matrix were cold again (this is also why Googlebot saw 12s+ pages).
3. `_warm_matrix_cache` ran on both production replicas (tier_0, 250m CPU) at once.
4. k8s probes hit `/health` → 404.
Fixes (preview-tested, iteration_86 22/22 real passes):
- `matrix()` is cache-only; cold/stale/partial cache → background `rebuild_matrix()` guarded by a
  Mongo lease lock (`db.seo_locks`, 6-min lease renewed every flush) + per-process set; rows are
  flushed every 40 completions and old rows are carried over so the published set never shrinks.
- `POST /api/seo/matrix/rebuild` (admin, `?wait=true` optional), `GET /api/seo/warm-status.matrix`.
- `POST /api/seo/cache-import` / `GET /api/seo/cache-export` (admin; whitelisted
  seo_matrix_cache / seo_page_cache / duty_cache / trade_cache) + `/app/memory/seed_prod_caches.py`
  to seed a cold production DB from preview right after publish.
- `duty_engine.refresh_if_due()` every 12h: only when 7 days elapsed, only prunes entries past TTL.
  Manual admin refresh still does the full wipe. WITS client timeout 20s → 12s.
- `/health` + `/api/health`; egress-check uses `core.ADMIN_TOKEN` (prod has no ADMIN_TOKEN env →
  default value; user should set a real ADMIN_TOKEN secret in production).
- Prod DB is `vametra-whatsapp-test_database` (platform-managed, persistent, different from preview
  Atlas `leadnation` by design) — caches there are cold until seeded/warmed.
Preview full rebuild measured: 440 rows / 392 indexable in 1632s with a partly cold duty cache.
NEXT: publish → run `python3 /app/memory/seed_prod_caches.py https://vametra.com <token>` →
verify prod sitemap ≈975 → testing agent against production → GSC "Validate fix".

### 1 Nov 2026 — support's four requested changes (iteration_87: 14/14 pass)
Support confirmed: no egress block; OEC had been returning **403** to prod (they adjusted outbound
routing — effective after next publish); Comtrade key landed in prod only at 19:21 UTC 31 Oct; both
Starter-tier replicas (250m CPU / 512MB) **OOM-restarted ~3 min after the last publish** and health
probes failed for minutes; a constant stream of repeated WITS 404/307 lookups ate the allowance.
- `trade_intel._oec_query`: status checked before `.json()`; non-200 raises with status + body
  head → callers trip the 10-min breaker and fall back to Comtrade.
- `duty_engine._wits_obs`: `follow_redirects=True` (307s were silently treated as "no data"),
  timeout 12s; negative results already cached 7 days; boot-time wipe removed (31 Oct).
- `server._startup` → `init_firebase()` only; everything else in `_deferred_startup()` task. Health
  answers 200 within 1s of boot.
- `/api/sitemap.xml` served from `db.seo_sitemap_cache` (headers `X-Sitemap-Urls`, `X-Sitemap-Built`),
  refreshed every 6h (+1 min after boot, after matrix rebuilds, `POST /api/sitemap/refresh` admin);
  a rebuild with <90% of the cached URL count is rejected so a timed-out section can never shrink it.
- `_warm_matrix_cache` → `rebuild_matrix(if_stale=True)` (no rebuild when cache <24h and complete);
  page warm guarded by the same cross-replica lock ("pagewarm").
Still to do after publish: seed prod caches (`seed_prod_caches.py`), run egress-check, send output
to support, upgrade tier from Starter (support: "do both"), set ADMIN_TOKEN secret in prod.

### 5 Nov 2026 — production verified healthy after publish + tier upgrade
vametra.com: /api/health 0.23s; sitemap.xml 975 URLs in 0.35s (cached doc); matrix 440/392 complete;
page cache 448/448; egress-check OEC 200 (0.33s) / Comtrade 200 / WITS 200; Googlebot-UA export,
region, answers and matrix pages all 200 in <0.5s. GSC sitemaps show 975 discovered pages again.
No cache seeding needed (seed_prod_caches.py kept for future cold DBs). Final reply sent to support.

### 5 Nov 2026 — Meta Pixel 1602236614404512 live (iteration_88: 10/10 frontend scenarios pass)
- `REACT_APP_META_PIXEL_ID` set in frontend/.env (public ID, ships with build like GA4/GTM IDs).
- Pixel loads only after Marketing consent (existing CookieConsent, unchanged). Headless/bot UAs never load analytics (crawler.js) — testers must spoof a desktop UA.
- analytics.js: `pixelPageView()` dedupes PageView per route (consent-time load + route effect); ViewContent on every page except `/`, `/legal/*`, `/admin/*`, `/auth`, `/account` (content_name=path, content_category=first segment); GA4 `send_page_view:false` (trackPageView sends page_view for every route incl. first → no GA4 double count); META_STANDARD = user_registered→CompleteRegistration, contact_form_submitted / service_request_submitted / whatsapp_click→Lead, subscription_started→Subscribe, payment_success→Purchase (removed user_login/trade_project_created→Lead, command_center_opened→ViewContent).
- whatsapp.js global wa.me click logger now also fires `whatsapp_click` (location=waLink key); WhatsAppButton's own tracker removed (no double Lead).
- Facebook page added to brand.js SOCIALS (→ Footer, Contact, About, schema sameAs) and backend seo_answers BRAND. Windsor.ai: monitoring playbook only (no code), per user.

### 5 Nov 2026 — Admin → Marketing tab (Windsor.ai)
- `WINDSOR_API_KEY` stored via secrets (backend). `backend/marketing.py`: `GET /api/admin/marketing/overview?range=last_7d|last_30d|last_90d[&refresh=true]` (require_admin) → facebook (campaign rows → spend/impr/clicks/leads/CTR/CPM/cost-per-lead + campaigns table), instagram (account daily reach/impr/profile views/site clicks, followers from a `*_profile` last_7d query — followers_count is only populated on recent rows, top posts), linkedin (account daily impressions/engagements/clicks, followers, top posts), plus first-party `site` conversions from db.events (page_view, leads split, registrations, purchases). Cached 1h in `marketing_cache`. httpx logger set to WARNING (Windsor puts api_key in the URL).
- Windsor connector ids: `facebook`, `instagram`, `linkedin_organic`; all fields verified 200. FB Ads returns no rows until a campaign runs.
- `frontend/src/pages/admin/MarketingDashboard.jsx` (recharts trends, stat cards, posts tables), wired as tab `marketing` in AdminDashboard. Verified desktop + 390px, no overflow; live values IG followers 2, LI impressions 7, site leads 9.

### 13 Nov 2026 — Meta Marketing API (read-only) wired for Vametra Ads
- Secrets (backend): META_ACCESS_TOKEN (short-lived user token from Graph Explorer), META_APP_ID, META_APP_SECRET. App "Vametra Ads" id 2556759634735756.
- `backend/meta_ads.py` (Graph v27.0, GET-only, admin-protected): `GET /api/admin/meta/status` (debug_token, /me, /me/adaccounts), `POST /api/admin/meta/exchange-token` (→ 60-day token stored in Mongo `secrets_store` doc `meta_long_lived_user_token`, response carries expiry only), `GET /api/admin/meta/account/{id}`, `/campaigns`, `/insights`. Token preference: stored long-lived (while valid) → env.
- Verified: user Vaibhav Deshmane; ad accounts act_1148529811065182 "Vametra AI Advertising" (ACTIVE, INR, Asia/Kolkata, business 1477744165415390) and personal act_357483971955075; 0 campaigns; amount_spent 0. Long-lived token exchanged in preview → expires 2027-01-12T20:44:44Z. NOTE: prod uses a different DB → run POST /exchange-token once on vametra.com after publish (short-lived env token must still be valid, or re-generate + re-save META_ACCESS_TOKEN).
- Rule in force: no campaign creation/edit/spend without explicit approval (module has no write endpoints).

### 13 Nov 2026 — Meta Ads panel in Admin → Marketing + token-expiry reminder cron
- `GET /api/admin/meta/panel?range=` (token info + daysLeft, primary business ad account w/ amount_spent/balance/spend_cap, campaigns, campaign-level insights); `GET /api/admin/meta/token-check`, `POST /api/admin/meta/token-check/run`.
- `meta_ads.check_token_expiry()`: emails ADMIN_EMAIL (template `meta_token_expiry` in emailer.py) at ≤7 / ≤3 / ≤1 days and on expiry; dedup per (expiresAt, stage) in `meta_token_checks`; `latest` doc shown in UI.
- Platform cron `.emergent/crons.yml` → `meta-token-check` daily 09:00 Asia/Kolkata → `POST /api/cron/meta-token-check` (`backend/cron_hooks.py`: Bearer WEBHOOK_CRON_SECRET constant-time check, idempotent on X-Webhook-Id via `cron_runs`, background task, 2xx ack ~0.4s). WEBHOOK_CRON_SECRET added to backend/.env (prod: set the same secret in the production secrets card — otherwise prod cron gets 401).
- Frontend `MetaAdsPanel.jsx` inside MarketingDashboard (expiry badge, Renew 60-day token, Run expiry check, account stats, campaigns table / "no campaigns" note). Verified desktop + 390px; simulated 5-days-left run sent a real reminder email and deduped on re-run.
- 13 Nov 21:36 UTC — production verified after publish: health 200; Meta status ok; 60-day token exchanged in PROD (expires 2027-01-12T20:44:44Z, usingLongLived true); panel reads Vametra AI Advertising; expiry check ran (60d left, no reminder due); cron endpoint 401 without bearer; Windsor overview ok (IG followers 2). WEBHOOK_CRON_SECRET same in live + preview (user confirmed).

### 30 Nov 2026 — "performance issue" alerts: CPU from background jobs (iteration_89 pass)
Deployer RCA (`/app/deployer-agent-docs/RCA_9b350577-….MD`): alerts = CPU-utilisation / pod-restart on tier_1 (500m CPU, 2Gi); no 5xx, no OOM, Mongo NOT implicated (small collections, no slow queries) → Firebase migration would not help. Top consumers: SEO matrix rebuild (50s burst), VBIE engine (CSL 54k names downloaded each boot, daily_brain reconcile), prerender/page-cache warmers, GDELT 429 bursts; all boot jobs firing at once after VPA pod churn.
Fixes: GDELT lock + 5.2s spacing + 10-min cooldown on 429 (also for queued callers); boot jobs staggered+jittered (sitemap 1m, sweep 3m, prerender 6m, expo 9m, news 12m, page warm 16m, matrix 20m, +0-90s); daily 02:30 matrix forces rebuild, boot only if stale; rebuild Semaphore 8→3; CSL list persisted in `vbie_sanctions_cache` (Mongo, 20h) → boot load 1.9s instead of 16s download. Recommend: keep tier_1 and watch alerts; tier_2 only if they persist; consider VPA off to stop pod churn.

### 30 Nov 2026 — pre-publish health sweep (iteration_90) + VBIE scheduler starvation fix
Sweep: emails deliver via Resend (lead notification delivered), SEO healthy (975 URLs, page cache 448/448, prerender 56/56), engines OK (trade-intel, news, expo, duty, Windsor, Meta), admin + sub-admin consoles render all tabs. Ingestion uses only approved sources (eu_ted, uk_companies_house, cid_canada, no_brreg, cz_ares + gleif/csl) — 32,481 buyers, all provenance in approved set.
BUG FOUND: VBIE recurring engine had been starved since 17 Oct in preview — `weekly_full` left `running:true` after a mid-run kill; tick() counted the failed lock as a run and MAX_CONCURRENT=1 → nothing else ever ran; jobs ran inline so the heartbeat stopped ("stalled").
FIX (vbie_scheduler.py): tick() takes the lock itself, skips un-lockable jobs without consuming the slot, runs jobs as background tasks (refs kept in `_tasks`), writes `running_heartbeat` each tick; `_reclaim_dead_locks()` frees locks with no heartbeat for 10 min (multi-pod safe), pushes the job +30 min and marks its history rows `aborted`; boot no longer blanket-resets locks; source jobs re-check `E.can_run()` so console revocations pause discovery; `ensure_jobs()` syncs cron of weekly/daily/monthly jobs from the admin schedule (daily_brain now 03:00 UTC as shown in console) and PUT /schedule calls it.
- iteration_91 (28/28 pass): heartbeat/ticks, history cleanup, schedule↔cron sync, revocation pause all verified. Follow-up fix: `vbie_engine.reload_scheduler()` no longer boots the legacy in-process APScheduler on PUT /schedule (it would have run cycles twice, unlocked) — now just re-reads the schedule; `ensure_jobs()` carries the cadence. Self-verified via PUT + log (no new "scheduler started" line).
