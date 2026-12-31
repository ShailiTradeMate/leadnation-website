# Vametra AI / LeadNation — Product Requirements & Current State

Last updated: **2026-09-30**. Historical detailed requirements and implementation evidence formerly in this file are preserved verbatim in `PRD_HISTORY_PRE_MOBILE_2026-09-30.md`. See `CHANGELOG.md` for milestones and `ROADMAP.md` for the prioritized backlog.

## Original product and users
Vametra AI is a global trade-intelligence website for importers, exporters, suppliers, learners, and administrative staff. It provides AI trade advice, a project-based Trade Command Center, verified buyer discovery, customs/duty/landed-cost tools, country/product intelligence, trade news, upcoming expos, business services and a free Trade Academy. The public brand/domain is Vametra AI / vametra.com; internal LeadNation identifiers remain unchanged.

## Architecture and non-negotiable contracts
- React 19 / React Router frontend, FastAPI backend (`backend/server.py`), MongoDB local overlays/cache/settings/service data.
- Frontend APIs use `REACT_APP_BACKEND_URL`; backend routes are `/api/*`. Database uses existing `MONGO_URL` and `DB_NAME` without renaming either.
- DigitalOcean shared identity APIs own canonical user/company identity, Customer ID, GEID and authoritative profile readbacks. Firebase handles buyer sign-in. Website-local staff use separate JWT auth. No competing identity stores.
- Never treat local `members_bridge` snapshot as authoritative identity truth. Canonical verification statuses are `approved` / `rejected` (some legacy UI uses verified).
- Preserve subscription/contact gates, source privacy, legal acknowledgment, admin sign-off rules, pricing overrides and established design language.
- New dropdowns must use `components/ui/responsive-select.jsx`; geographic fields use `components/LocationSelect.jsx` and `data/geo.js`. Do not add short hardcoded country arrays or browser-native form selects to app pages.
- Use unique `data-testid` values for interactive/critical UI elements. Preserve API value contracts (ISO codes vs names; lowercase codes for news).

## Latest owner request — verbatim
“The website is currently not functioning well in mobile view. If the user is checking the website on mobile, in that case the user is not able to select any dropdown, nor are they able to see the options in the dropdown on any page/function/tab/onboarding process anywhere.

Also from now on, please add all the 195 countries/states/cities, etc in the in all the respective dropdowns.

make sure the mobile view should be the perfect for all the users.”

Owner approved proceeding with a site-wide mobile dropdown repair, comprehensive countries plus territories, dependent state/city choices and manual entry for missing localities. Unrelated Academy/Brain, marketing, and prior admin workflow engineering remain parked.

## Latest milestone — implemented and verified, awaiting owner acceptance
### Mobile dropdowns and geography (2026-09-30)
- Replaced all **58 native select call sites in 22 pages** with a shared Radix Dialog + cmdk picker: touch targets, searchable readable options, independent scrolling, keyboard navigation, Escape/cancel, focus return, high stacking above admin modals/cookies, and visual-viewport keyboard sizing. Existing handlers/value contracts preserved.
- Applied across signup roles/dial codes, verification role/doc/location, account, Expo, news, buyers, customs/tools, Command Center and admin/pricing/action forms. Country text inputs in Brain, account, directories/suppliers and CMS also use the common country selector.
- **250 countries/territories** (including all 195), **4,963 subdivisions**, **148,038 city records** from country-state-city 3.2.1 (ODbL). This is NOT a claim to list every settlement worldwide. State/city search permits explicit custom entries and retains manual entry if loading fails.
- Country list bundled locally; each country's states/cities loaded on demand from `/geo/{ISO}.json`. No third-party geo credentials/network API. Generator `frontend/scripts/generate-geography.cjs` reproduces frontend/backend catalogs and license files.
- Country change clears state/city; state change clears city. Explicit empty locality fields included in verification/admin profile save payloads so old localities are not silently retained. Existing profile values remain displayed; no saved user profiles changed during tests.
- `/api/countries`, `/api/duty/countries`, `/api/command-center/markets`, `/api/news/countries` each return 250 unique countries. Existing business-calculation coverage/rate data are NOT fabricated or expanded. Event queries match ISO/full-name/legacy aliases (e.g. AE/UAE/United Arab Emirates).
- Mobile header no longer overflows: fixed `.btn-*` overriding hidden utilities, accessible menu toggle, mobile account link, Explore/Learn tap groups, pointer-aware wide-screen navigation. Floating Brain/WhatsApp launchers hidden on small screens so they cannot obstruct form controls; Brain/contact access remains in navigation/site content.
- Fixed signup flex-width overflow, bounded decorative effects, and stabilized Expo country choices during asynchronous hydration.

### Test evidence
- `test_reports/iteration_67.json`: initial agent run, 14/15 API tests plus broad mobile touch/public/auth/admin selector regression; identified country endpoint mismatch, Expo first-open concern, tablet grouping and an onboarding test gap.
- **Final API rerun: 15/15 passed**, `test_reports/pytest/iter67_retest.xml`, `test_reports/iter67-retest.log`. Four country endpoints each independently checked for 250 unique codes. All three UAE aliases returned the same 5 events.
- Main-agent browser follow-up resolved onboarding test gap using the REAL existing account (no fixture): France → Île-de-France → Paris, country reset, role selection. Save payload check intercepted and **aborted** the PUT before the server; verified country/state/city keys, without writing user data.
- Mobile touch signup selection (Armenia/Zimbabwe) and role options, desktop keyboard Arrow/Enter, Escape and focus return, mobile Explore/Learn groups, and first-tap wide-screen touch navigation passed.
- Expo initial-open options checked repeatedly (251/252 entries including All/legacy labels), country selection/clear passed. No persistent empty list reproduced when waiting for visible options; country-choice memoization removes unnecessary hydration churn.
- **Zero horizontal overflow** in final 390×844 verification/Expo checks and 1920×800 Expo check. Screenshots: `onboarding-mobile-check.jpg`, `mobile-final.jpg`, `expo-desktop-final.jpg`, `dropdowns-mobile.jpg`.
- Production frontend build passed (pre-existing hook-dependency warnings / large-main-bundle warning remain). Latest payload-only changes also exercised in browser.
- Safari/WebKit browser binary is unavailable in this environment; actual iPhone/Safari and physical Android testing remain owner acceptance checks. Do not claim all physical devices were tested.
- No app APIs/integrations were mocked for this milestone. No auth credentials created/changed; no prices, user profiles or verification statuses mutated. Full verification submission, payments and email delivery were intentionally not exercised.

## Previous completed milestones
- Business Services pricing editor + Business Website service (India ₹35,000/year, international US$2,500/year, 11 scope items), iteration66: 9/9 backend + frontend verified; owner acceptance pending.
- Homepage visual redesign/motion/mobile work, free Trade Academy section replacing “See trade happen”; “Engineered for India” removed.
- Verified Buyers source categories + required legal/data-usage acknowledgment, frontend-only; buyer data/verification logic preserved.
- Product Info frontend retired; product intelligence consolidated into Brain. News country/topic/live freshness; Expo live/upcoming refresh and admin notification records.

## Integration status and limitations
- DigitalOcean + Firebase: existing authoritative identity/auth, untouched by this milestone.
- Resend: admin notification records evidenced; actual recipient inbox delivery remains unconfirmed.
- NewsData key was empty in previous checks; Google News RSS + GDELT provide live news; GDELT may fail gracefully.
- Government registry matching remains **MOCKED / not live-validated** from prior work; requires authorized registry access. This is unrelated to location data, which is real offline reference data.
- Never rerun destructive old tests57–62 against deleted fixtures. Credential/status source: `test_credentials.md` (private).

## Tools rewire — 8 Oct 2026 (iteration 70, 25/25 backend + all frontend flows passed)
- Every `/tools/*` page now embeds the REAL Customs & Compliance Engine components (shared `components/engines/CustomsEngineTools.jsx`): Duty (WITS+RoDTEP), Landed Cost = Command Center quote, Product Research = OEC Trade Statistics, Incentives = RoDTEP+Govt benefits, Buyer Discovery = real `/api/buyers/search`. No duplicated logic; each page has "Open in full Customs & Compliance Engine" (`/customs-compliance?tab=`).
- HSN Finder: all 5,606 HS codes + trade-name alias layer (`TRADE_ALIASES`) + DGFT RoDTEP + IGST slab + live WITS duty at destination. `/api/hsn/{code}` now works for any HS6 (curated knowledge merged for 5 flagship lines).
- Country dropdowns for duty/command-center lanes use `/api/duty/countries` (56 WITS countries, ISO-numeric) via `LaneCountrySelect` — the old alpha-2 list silently returned no data.
- "Vametra AI Brain · next steps" panel (`POST /api/tools/next-steps`) under every result: AI read of the user's numbers (Emergent key, falls back to deterministic text) + pre-filled links to the next tool/buyers/export guide/Brain + plan upsell. Fires `tool_next_step` / `upgrade_cta_click` analytics events.
- Removed mock endpoints: `/duty-calc`, `/landed-cost`, `/export-incentive`, `/product-research`, `/find-buyers` (legacy tests in `tests/test_leadnation_api.py` for these are obsolete).
- **Global, not India-centric (owner rule 8 Oct):** every tool must take exporting + importing country; India-specific schemes (RoDTEP, IGST) appear only when India is the origin/destination. HSN Finder updated accordingly.
- Rule going forward (owner): never build duplicates; every feature must be useful for marketing and route to signup/plan.

## SEO pre-render reliability — 10 Oct 2026 (29/29 pytest)
- Export guides were served as a bare SPA shell to Googlebot because `/api/seo/page-data` had no
  cache and a cold WITS duty lookup took ~15s, longer than the edge pre-render worker waits.
- Now: 24h `db.seo_page_cache`, concurrent section fetch, `POST /api/seo/warm-pages`, a boot+daily
  warm job, and a global WITS concurrency gate so warmers cannot starve the event loop.
- All 448 product x country payloads pre-built (400 indexable); page-data responses ~0.23s.
- **Needs a production deploy** — the boot warmer then runs 8 min later. Re-audit afterwards.
- Full detail in `CHANGELOG.md` (2026-10-10) and `PRERENDER_ESCALATION.md`.

## GSC rich-result + head hygiene — 10 Oct 2026 (preview verified, needs deploy)
- GSC confirmed `/export/indian-spices/to/chile` is indexed and fully rendered (prerender fix worked).
- GSC "Product snippets: 1 invalid item" → `about` was `@type: Product` without offers; now `Thing`
  (ExportProductCountry, Products.jsx, SEO.productSchema).
- Crawled HTML had two `<title>`/description/og sets: React 19 hoists Helmet tags and does not dedupe
  the static ones in `public/index.html` → static title/description/og/twitter removed; every public
  page renders `<SEO>`; admin pages got `<SEO noindex>`.
- BreadcrumbList pointed at `/products/indian-spices` (not a real page) → now `/export` → `/export/{product}`.
- New `/api/answers/index.html` (HTML directory of 413 answer docs) for AI browsing tools that refuse JSON.

## Production verification — 10 Oct 2026 late (`memory/audit_2026-10-10/REPORT.md`)
- Googlebot full audit: 392 guides → 381 rendered / 11 shell / 0 errors; 15 hubs OK. Shells = cold page-data
  holes that the edge then cached (`x-rendered-by: crawler-cache`, max-age 3600). 413 answer docs all clean.
- Fixes (preview only, NOT deployed): stale-while-revalidate page cache + 6-hourly retrying warm;
  rail links only to existing `/countries/*` (5) and `/corridors/*` (4) — 44/49 countries were soft-404s.
- Open owner decision: SoftwareApplication `aggregateRating 4.8/126` provenance.

## Brand consistency + AI readability + cache warming — 15 Oct 2026 (preview verified, NOT deployed)
- Brand facts everywhere: founded 2026, HQ "Savedi, Ahilyanagar, Maharashtra 414003, India" (short form,
  also Legal.jsx + llms.txt), founder Vaibhav Deshmane, LinkedIn display `linkedin.com/company/vametra.com`.
- "195+ countries" removed from all 22 places (12 files) → "contact-verified buyers across 32 countries" /
  "56 tariff-reporting countries". Camera/imaging FAQ + paragraph removed from /about.
- llms.txt: fixed false "Platforms: Web, iOS, Android" → web only; added /about + its answer doc.
- New `/api/answers/{md,html,json}/about` entity document (index now 414; sitemap unchanged at 974).
- Cache warming: page-data warm now oldest-first, 4 concurrent, 250 ms stagger, run log in `seo_warm_runs`;
  NEW prerender warm of 34 key static pages (Googlebot UA → vametra.com) every 45 min (:05/:50) + 2 min
  after boot; admin `GET /api/seo/warm-status`, `POST /api/seo/warm-prerender`. First run: 34/34 OK,
  7 were cold (6–12 s) and are now cached — this was the "cache miss" ChatGPT hit on /about.
- Backlog: Google Business Profile (revisit when eligible); Home "32K HS Codes" / "1.2M Data points" stats unverified.

## Part 6 — answer-first rewrites — 16 Oct 2026 (preview verified, iteration_75, NOT deployed)
- 71 pages: keyword-led titles ≤60 + H1 with keyword (`data/seoTitles.js`, `seo/PART6_PAGE_PLAN.md`), `AnswerFirst`
  block (direct answer + dated data table from new `GET /api/seo/facts` + 5 links) on 28 templates, FAQPage/Breadcrumb.
- Soft-404 hardening on 8 detail templates via `loadEntity()`; genuine not-found now `noindex`; loading state = final title.
- Nav bell only when logged in. CTARow "Download app" removed. Home stats → 5,606 HS codes / 56 tariff countries.
- Prerender warm now 56 key pages. Acceptance report: `memory/seo/PART6_ACCEPTANCE.md` (15/16 pass, #16 after deploy).

## Priorities / next actions
- **P0:** Deploy, then Googlebot-render audit of the 71 Part-6 URLs + `/about` as GPTBot; `/api/answers/md/about`.
- **P0:** Deploy, then: GSC "Validate fix" on Product snippets, re-run `audit_2026-10-10/guides_audit.py`
  once the edge shell cache has expired (or ask platform to purge the 14 URLs), re-inspect 3 guides.
- **P0:** Deploy, then re-audit the export guides with Googlebot UA and report rendered/shell counts.
- **P0 (marketing Part 6):** answer-first rewrites of the older pages + the 16-item acceptance report.
- **P0:** Owner mobile-device acceptance (iPhone/Safari and Android); latest admin-pricing acceptance still pending. Any newly reported mobile defect takes priority.
- **P0 (SEO plan):** Part 3 server-side pre-rendering for SEO routes → Part 4 region hubs/country pages → Part 5 product×country batch. See `memory/seo/EXECUTION_PLAN.md`.
- **P1:** Fresh vametra.com marketing/SEO/GEO plan (do not recycle leadnation.app plan); Academy ↔ Brain coordination remains backlog-only; Expo email inbox validation.
- **P2:** International Expo pricing; localized location names and reproducible geographic-data refresh; optional remembered recent countries.
- Frozen until expressly requested: broad admin/buyer approval regression, hard-delete consistency, CMS volume/timeouts, live registry integration, subscription/payment changes.
## 2026-06 Nav fix
- Fixed clipped "Explore Vametra AI" CTA in desktop nav (Nav.jsx): tightened logo/link padding and action gaps; CTA shows short "Explore" label between lg and xl widths, full "Explore Vametra AI" at 2xl+, so the nav row now fits inside the max-w-7xl container at every desktop width.

## 2026-06 Smart HS resolution (any product name)
- New backend/hs_resolver.py: HS6 resolution tiers — directory phrase match -> LLM classifier -> Gemini web-grounded lookup -> residual "n.e.c." heading in the same HS heading; every candidate validated against the HS directory, results cached in Mongo (hs_resolver_cache, 180d hits / 3d misses).
- Wired everywhere: /api/trade-intel/hs-search (typeahead fallback), /api/hsn-finder (+resolution banner), brain/explore (hsResolution + classification note), brain/engines, costing_engine, compile_engine.
- Local/misspelled names now work: brinjal & bringle -> 070930, okra & bhindi -> 070999, basmati rice -> 100630; nonsense input stays unresolved (no fabricated code). Duty/demand still only from WITS/OEC.
- Also added BrainThinking loading animation on /brain/explore. Verified by testing agent iteration_77 (backend 7/8 - one cold-start timing bound, frontend 100%).

## 2026-06 Alias memory for HS resolution
- New Mongo collection hs_aliases: every resolved product name (the query, the canonical name and each alias the classifier returned) is stored, so repeats like bhindi/bhindis/ladies finger answer from memory (~0.7s) with no AI call.
- Plural/possessive-insensitive normalisation; derived names only fill gaps (never overwrite a proven mapping); seeded at boot from the published product catalogue (39 names).
- Classifier accuracy guards added: raw-form default (no frozen/dried/prepared line unless the user said so), prepared-chapter guard (16-21), residual "miscellaneous/n.e.c." heading fallback. Verified: okra/bhindi 070999, brinjal 070930, tinda 070993, pomegranate 081090, frozen okra 071080, mango pulp 200899.

## 2026-06 Service request email (single combined mail)
- POST /api/service-request now sends ONE email: To admin@vametra.com, CC the requester, reply-to the requester, subject "Vametra Service Request · {Service}".
- Body carries the full request (service, request ID, submitted time, notes), contact details (name, email, phone, company, country) and the Vametra profile block (customer ID, registered mobile, plan, email-verified, KYC, member since) when the email matches an account; CTA is WhatsApp so it suits both recipients.
- emailer.send() gained cc/reply_to support and a shared _rows() detail renderer; Services.jsx success note now tells the user a copy was emailed to them.
- Verified: live Resend send returned an id; endpoint returns ok for both catalogue and non-catalogue service slugs.

## 2026-06 Service request email v2
- Removed every CTA button from the service-request email (no "Open admin"); deleted the legacy admin_service_request template so only the combined mail can fire.
- Requester email now appears in the Contact block, in the closing line and in CC; profile block widened to read db.users -> do_users_cache -> profiles (account name/email, customer ID, mobile, role, plan, email verified, verification status, company on file, location, products, member since) with empty rows dropped.
- NOTE: production still serves the pre-change build — a republish is required for the new email to go out live.


## 2026-06 Service request email v3 (identity fix)
- ROOT CAUSE of mismatched "Vametra profile" block: it was looked up by the email TYPED in the form, not the logged-in account; plus `profiles` collection holds stale data (pending/importer) vs `do_users_cache` (approved/exporter).
- Fix: POST /api/service-request now takes `optional_user` (Firebase bearer token, already sent by lib/api.js) and resolves the account from `do_users_cache` by uid. Request doc stores userUid / accountEmail / customerId (ready for sub-admin/CA allocation).
- Email is admin-only (no CC), reply-to = typed email, no buttons. Blocks: Request, Submitted details (typed form), Vametra account (Logged-in as / Customer ID / KYC status / Plan — only reliable fields; guests show "Submitted as guest"). Removed mobile/role/email-verified/member-since/profiles data.
- Verified: logged in as vaibhav@leadnation.app while typing krivajexim@gmail.com → stored accountEmail vaibhav@leadnation.app, customerId 00009; guest path 200.
- NEXT (user-stated): allocate landed service requests in admin portal to Sub-admins and CAs.

## 2026-06 Services catalogue accuracy + Udyam
- Company Registration: documents now grouped per entity via new `documentGroups` field (Shop Act / LLP / Pvt Ltd–OPC); Services.jsx renders groups (data-testid service-document-groups) with fallback to flat `documents`. Process steps clarified (RUN/SPICe+ not needed for Shop Act).
- Tightened documents for RCMC, GST, IEC (constitution proof, NOC, DSC notes, ANF-2A(I) bank cert).
- NEW service `udyam-registration` — Udyam (MSME) Registration, priceFrom INR 999 (editable via admin service rates), SEO entry in seoTitles.js, auto-included in sitemap/search.
- Services.jsx success message no longer claims a copy was emailed to the user (admin-only mail).


## 2026-06 Services page cleanup
- Removed "Process flow" card + "Process steps" answer-row from every service detail page (backend `process` arrays kept but unused).
- FAQs: removed every government-fee question/answer (IEC ₹500, Udyam free). Each govt-documentation service now has one positive "What does the Vametra AI fee include?" FAQ framed as a single all-inclusive fee (government + professional charges covered).

## 2026-06 Entity picker + documents note
- company-registration has `entityOptions`; Services.jsx shows a required <select data-testid=service-entity> only when present. ServiceRequest model has optional `entity`; stored on the request, shown as "Entity type" in the admin email and under Service in Admin > Service Requests.
- Documents card shows reassurance note (data-testid service-documents-note): "Missing a document? No problem..." on every service page.

## BACKLOG (user-requested, 2026-06) — REMIND USER after marketing part + service-request part are done
- DONE 2026-06: Allocate button + CA/Associate categories.

## 2026-06 Service-request allocation — PHASE 1 DONE (plan: SERVICE_REQUEST_ALLOCATION_PLAN.md)
- backend/service_desk.py (new router; admin.py endpoints moved): STATUSES incl. Partial/Full payment received; PUT /admin/service-requests/{id} {status, assignedCaId, assignedCa, assignedCaEmail, internalNote, clearCa} with history[] + notes[] + updatedBy; completed/cancelled block CA allocation (400); assigning CA while new ⇒ assigned. GET /admin/service-requests/ca-options ⇒ active sub_admins.
- frontend/src/pages/admin/ServiceRequestsManager.jsx (replaces inline ServiceRequests): filters (search/status/CA/service, Unassigned quick filter, no statuses hidden), CA dropdown (sub-admins + External CA… free text), editable CA email, Email CA button (disabled when closed / no email — wiring in Phase 2).
- NEXT: Phase 2 email-ca endpoint + preview modal (To editable, locked CC customer+admin, extra CC).

## 2026-06 Allocation PHASE 2 DONE
- POST /admin/service-requests/{id}/email-ca {to, extraCc[], note, dryRun}: dryRun returns {subject, html, to, cc, lockedCc}; real send via Resend template service_allocation (subject "Vametra Service Request · <Service> · Allocated to Vametra CA"), CC forced = customer + admin@vametra.com (+extra), reply-to customer; logs emailActivity[], caNotifiedAt, history; closed requests 400; send failure 400 (never 502 — proxy swallows it).
- services.py stores profileRows + serviceLabel on each request so later emails reuse identical data (service_desk.request_email_ctx).
- EmailCaModal.jsx: To editable, locked CC chips, extra CC, note, live iframe preview, Send ▸. Button in ServiceRequestsManager.
- Fixed: no sonner <Toaster/> was mounted app-wide — added in App.js (toasts now show everywhere).
- Tested: iteration_78.json 15/15 backend, frontend all pass; 1 real send OK.
- NEXT: Phase 4 (sub-admin Service Requests tab) then Phase 3 (drawer), status-change customer emails.

## 2026-06 Allocation PHASE 3 DONE
- frontend/src/pages/admin/ServiceRequestDrawer.jsx (shared, props: item, meta, onSave, onEmailCa, caReadOnly, canEmailCa, extraActions — ready for sub-admin reuse in Phase 4). Sections: Status & allocation (status select, CA, Email CA, CA notified), Request, Customer (copy email), Vametra account (profileRows), Internal notes (add → PUT internalNote), Email activity, History timeline. Mobile-safe.
- ServiceRequestsManager: row click opens drawer (control cells stopPropagation). Verified desktop + 390px.
- NEXT: Phase 4 sub-admin Service Requests tab (reuse drawer with caReadOnly + Email customer action), then status-change customer emails.

## 2026-06 Conversation (email chat) in drawer DONE
- service_desk.send_customer_message(item, message, extra_cc, sender_name, sender_email, sender_role, dry_run) — SHARED for admin + Phase 4 sub-admins. To=customer, CC forced admin@vametra.com + assigned CA email (+extra), Reply-To=sender. Template emailer BUILDERS["service_message"] (same subject "… · Allocated to Vametra CA" so inboxes thread; message block HTML-escaped + full request body). emailActivity entry kind=message with text/byName/role; history + lastMessageAt.
- POST /admin/service-requests/{id}/email-customer {message, extraCc, dryRun}.
- Drawer "Conversation with customer": chat bubbles (customer request first, then allocation + message emails), composer + extra CC + Send email. Inbound customer replies are NOT captured (go to Reply-To inbox) — backlog: Resend inbound webhook to pull replies into thread.
- Verified dryRun/400/real send + UI.

## 2026-06 Allocation PHASE 4 DONE + Allocate button (iteration_79: 15/15 backend, frontend all pass)
- Allocate: POST /admin/service-requests/{id}/allocate {assignedCaId | assignedCa+assignedCaEmail, note, sendEmail, extraCc} — assign + optional allocation email in one step; resets openedBy. AllocateModal.jsx; "Allocate"/"Re-allocate" button in row + drawer.
- Staff endpoints (require_staff; sub-admin scope assignedCaId==sid, 403 otherwise): GET /staff/service-requests {items(isNew), statuses, me}, GET /staff/service-requests/summary {open,new,unassigned}, POST /staff/service-requests/{id}/open, PUT /staff/service-requests/{id} {status, internalNote} (completed final for sub-admin), POST /staff/service-requests/{id}/email-customer (sender = CA name, role CA, Reply-To CA, CC admin + CA).
- PERMISSIONS extended (service_requests.*). ServiceRequestsManager mode="staff": no CA filter/controls, "You" column, NEW badge, Open · Email customer; drawer caReadOnly, statusLocked. SUB_TABS += Service Requests; tab badge (sub-admin: new count, main: unassigned count).
- NOTE: Python scripts writing to /app files are blocked by harness — use search_replace/create_file.
- Remaining from plan: status-change customer email (Partial/Full payment/Completed) with Notify toggle; inbound reply capture (backlog). BACKLOG reminder: CA/Associate categorisation.

## 2026-06 Sub-admin management moved to Dashboard + CA/Associate categories (BACKLOG ITEM DONE)
- backend/subadmin.py: CreateSub.category (CA|Associate, required valid), SubPatch.category; list returns category + service_requests_open. ca-options returns category (sorted CA, Associate, Uncategorised).
- frontend SubAdminsManager.jsx rendered on Dashboard tab (create with CA/Associate toggle, list with category badge, Set category select, active toggle). AllocatePanel (Users tab) no longer creates sub-admins (hint text). AllocateModal options prefixed "CA · name · email"; row CA dropdown shows "(CA)/(Associate)". PatniCA=CA, Sakshi=Associate set in DB.

## 2026-06 Inbound replies via IMAP (chat-like thread) — code DONE, awaiting mailbox creds
- backend/mail_inbox.py: polls admin@vametra.com over IMAP (imap.gmail.com, env GMAIL_IMAP_USER + GMAIL_APP_PASSWORD) every 120s via asyncio task started in server.py startup (platform cron cannot run <15min in prod). First run baselines last_uid (old mail ignored). Matches reply → request by "Ref: SR-<id>" footer (added to every service-request email) else subject "Vametra Service Request" + participants/service label. Strips quoted text, dedupes by Message-ID, ignores our own SENDER_EMAIL. Appends emailActivity kind=inbound {role customer|CA|admin|other, text, forwardedTo}; sets lastReplyAt/lastReplyRole; unreadFor += ["admin", assignedCaId]. Customer reply w/o CA/admin on thread ⇒ forwarded via template service_reply_forward.
- Endpoints: POST /admin/service-requests/{id}/seen, GET /admin/service-requests/inbox/status, POST /staff/service-requests/inbox/poll (manual "Check for replies"); staff /open also clears unreadFor; lists return hasUnreadReply; summary.unreadReplies.
- UI: pulsing "Customer replied" badge on row + green pulsing tab badge; inbound bubbles (customer left/green, CA/admin violet) in Conversation; "Check for replies" button. Verified with synthetic ingest (tests/manual_inbox_ingest.py) + UI.
- PROD NOTE: live ADMIN_EMAIL secret was admin@leadnation.app (seen in CC) — user to set admin@vametra.com via secrets card.
- 2026-06: GMAIL_IMAP_USER/GMAIL_APP_PASSWORD saved; IMAP login verified (status configured, no error, baseline uid set). Awaiting first real customer reply to confirm end-to-end.

## 2026-06 Sub-admin Users badge · chat attachments · new WhatsApp number
- summary.usersPending (sub-admin: verification_submissions needs_review assigned_to=sid; main: all needs_review) → amber badge on Users tab (AdminDashboard badgeFor); summary refetched on tab change.
- Attachments: POST /staff/service-requests/{id}/email-customer-files (multipart message, extraCc, files[]; ≤8MB total; ext whitelist) → stored base64 in db.service_files, emailed via Resend attachments, emailActivity.attachments[]; GET /staff/service-requests/{id}/files/{fid} authenticated download. Composer paperclip (sr-message-attach / sr-message-file-input), chips, file buttons in thread (sr-file-{id}). emailer.send(attachments=[{filename, content bytes}]).
- mail_inbox: skip own outbound copies (From == parsed SENDER_EMAIL and no In-Reply-To/References) — previously our CC copies were ingested as "admin replied". Cleaned the bad entry.
- WhatsApp/phone updated everywhere to +91 8275869112 (wa.me/918275869112): contact.js, brand.js, index.html JSON-LD, Services/Suppliers/Contact pages, ToolShell, CustomsEngineTools, TradeIntelReport.

## 2026-06 Nav verification badge
- Nav header now fetches /api/verify/state for authed users: shows 'Verified' pill (data-testid=nav-verified) when verification_status==verified, otherwise 'Get Verified' link (nav-get-verified). Mobile menu label matches. Verified live in preview for both states.

## 2026-10-31 WhatsApp message templates (admin-editable)
- backend/wa_templates.py: 7 templates (general, service_request, service_enquiry, contact, supplier_connect, cha_connect, tool_help) written in the CUSTOMER's voice with {{name}} {{customer_id}} {{phone}} {{email}} {{service}} {{request_id}} {{company}} {{product}} {{tool}} {{cha}} {{port}} {{page}}. Public GET /api/whatsapp/templates; admin GET/PUT /api/admin/whatsapp-templates[/{key}] + POST .../reset (overrides stored in db.wa_templates, defaults in code).
- frontend/src/lib/whatsapp.js: useWhatsApp() -> waLink(key, vars). Identity auto-filled from AuthContext (name, customer_id, email, mobile). renderWaMessage drops detail lines we cannot fill, but keeps ______ blanks for name/mobile so signed-out visitors fill them (user choice).
- Wired: WhatsAppButton (floating), Footer, Contact card, Services enquiry + success card (service name + request ID + form name/phone/email), Suppliers, CHA directory, ToolShell CTARow (explicit `tool` prop).
- Admin UI: new "WhatsApp" tab in /admin-cms -> WhatsAppTemplatesManager.jsx (edit, save, reset-to-default, placeholder chips).
- Tested: backend 7/7 pytest (tests/test_wa_templates_iter80.py), admin save/reset reflected on the public links, signed-in prefill (Name/ID 00001/email), signed-out blanks, service success link carries request ID. Note: /suppliers redirects to / and the CHA directory tool is not mounted, so those two entry points are coded but not reachable on the live site today.

## 2026-10-31 WhatsApp click logging + CA → customer WhatsApp hand-off
- Click logging: `useWaClickLogging()` (lib/whatsapp.js, mounted in Layout for public pages) captures every tap on a `wa.me` link and POSTs `/api/whatsapp/clicks` (public, optional Firebase user → real customer_id/email/mobile from do_users_cache). Stored in `db.wa_clicks` {key,label,page,message,requestId,service,name,phone,phoneKey(last 10 digits),email,customerId,signedIn}. Matching requests get `lastWhatsAppAt` (by requestId / customerId / email / accountEmail / phone digits).
- Drawer: `GET /api/staff/service-requests/{id}/whatsapp-clicks` (require_staff, CA scoped to allocated requests) → "WhatsApp activity by customer" section (sr-drawer-whatsapp, sr-wa-click-i). Row badge `sr-wa-badge-<id>`. Admin WhatsApp tab → "Recent WhatsApp clicks" panel (`GET /api/admin/whatsapp-clicks`).
- Hand-off: attachments uploaded via email-customer-files now get a 64-hex `shareToken`; `GET /api/files/shared/{token}` serves the file without login for 30 days (410 after). Drawer Conversation: checkbox `sr-wa-toggle` ("Also open WhatsApp…", default on when customer phone normalises to ≥11 digits; 10-digit → +91), send button becomes "Send email + WhatsApp"; every outbound message has `sr-wa-send-i` → opens wa.me/<customer> with template `ca_message` (admin-editable, CA voice: name, ca_name, service, request_id, message, documents block with share links, email) and `POST .../whatsapp-shared {activityIndex}` marks `whatsappSharedAt` (+history). Sending is a wa.me hand-off (CA taps Send in WhatsApp) — true server-side auto-delivery needs the WhatsApp Business (Meta Cloud) API — NOT integrated.
- Tested: iteration_80 (backend 9/10 — only failure was an X-Admin-Token-on-/staff expectation, by design; frontend all flows OK). Fixed afterwards: false "Pop-up blocked" toast (window.open with noopener returns null) and phone-digit matching for lastWhatsAppAt.

## 2026-10-31 Sub-admin (CA/Associate) full edit + delete (main admin)
- `PATCH /api/admin/subadmins/{sid}` now accepts name, email (unique, lower-cased, username re-derived), password (bcrypt, ≥6), category, active; name/email changes propagate to allocated verification submissions (`assigned_to_name`) and service requests (`assignedCa`, `assignedCaEmail`).
- `DELETE /api/admin/subadmins/{sid}` (main admin only) deletes the account and releases their service requests (assignedCaId/assignedCa/assignedCaEmail → null + history line) and verification allocations for re-allocation; returns released counts.
- UI: pencil button per row (`subadmin-edit-<id>`) opens `SubAdminEditModal.jsx` (name, login email, new password, CA/Associate, Active/Inactive, Save; "Delete account" → inline confirm `subadmin-delete-yes`). Verified via curl + screenshot; preview-DB leftover QA sub-admins removed.

> 31 Oct 2026 — see CHANGELOG.md for the sitemap 165-vs-975 RCA, the UN Comtrade keyed fallback, the sitemap section timeouts and the new /api/trade-intel/egress-check diagnostic. Egress later proved fine; the real cause (inline cold matrix rebuild + duty cache wiped on every boot) was fixed 31 Oct late — see CHANGELOG. Verified in production 5 Nov 2026 (975 URLs, all sources 200, pages <0.5s). Remaining: GSC indexing to recover over the coming crawls; set ADMIN_TOKEN secret in prod.


## Status 30 Nov 2026
All engines verified pre-publish (iteration_90/91). VBIE recurring scheduler rewritten for lock-safety (heartbeat reclaim, background jobs, legal revocation honoured, schedule sync). Performance-alert mitigations (GDELT throttle, staggered boot jobs, CSL cache) ready to publish. See CHANGELOG.md.

## 2026-12-02 New-customer onboarding emails (iteration_92)
- ROOT CAUSE of "no email when a customer onboards": account creation happens on the shared DO identity backend (`/onboarding/register`), so the website never had a hook — the `account_created` template existed but nothing ever called it, and there was no admin alert at all.
- NEW `backend/onboarding.py`: `POST /api/onboarding/welcome` (Firebase auth, idempotent per uid via `db.onboarding_emails`, atomic claim + rollback if nothing sent, DO profile fetched off the event loop) sends the welcome mail to the customer **with ADMIN_EMAIL in CC** plus a new `new_signup` admin alert (full signup details: customer ID, name, email, mobile, category, country, city/state, company + company email/phone, products, sign-up method, verification status, signed-up time). `POST /api/onboarding/admin/resend-welcome` {uid|customer_id} is the admin backfill for customers who signed up before the hook.
- `frontend/src/lib/AuthContext.jsx`: ref-guarded `notifyOnboarding()` fires after `register()` and once per session after account refresh (covers accounts created before the hook, on their next login).
- Verified: iteration_92 backend 7/7 runnable, live Resend ids returned, repeat call `already_sent:true`, 401 unauthenticated, 404 unknown customer. Testing agent found `vaibhav@leadnation.app` no longer exists in Firebase (EMAIL_NOT_FOUND).
- **Needs publish** to take effect in production; after publishing, run the admin backfill for customer 00023.

## 2026-12-02 First production customer (read-only check)
- Customer **00023** · Shikhar Rastogi · info@sanrachnaeco.com · +91 8187901901 · Fox Brains, Kanpur, Uttar Pradesh, India · exporter · products: jute bags, coconut handicraft, terracotta bottle, ceramicware · created 2026-12-02 03:38 UTC · trial subscription until 2026-12-16 · email not yet verified.
- Verified-Buyer application: **NOT APPLIED** (`status: not_applied`, no documents, no GEID). WhatsApp: one click at 03:49 UTC from `/command-center` (floating chat button, signed in as 00023).

## 2026-12-02 Verified-Buyer "Nudge" action (iteration_93)
- New **Nudge to get verified** button on the user record action bar in Admin/CA → Users (`pages/admin/user/ActionBar.jsx`, shown only when the customer has NOT applied; permission `users.contact`, so sub-admins can use it for their allocated users).
- `NudgeModal.jsx`: live WhatsApp text preview + email HTML preview, optional personal line, and three actions — **Send email + WhatsApp**, **Email only**, **WhatsApp only** (wa.me hand-off opens pre-filled; admin taps send). Shows nudge history.
- Backend `admin_ops.py`: `GET /api/admin/users/{uid}/nudge[?note=]` (preview + history) and `POST /api/admin/users/{uid}/nudge {channel: email|whatsapp|both, note}` → sends the `verify_nudge` email (customer To, **admin@vametra.com in CC**, reply-to admin), logs `db.verification_nudges` + an admin contact note + audit entry. Guards: 400 if already applied (status other than not_applied/rejected), 400 for missing email / unusable mobile (WhatsApp link checked before the email is sent).
- Templates: `emailer.BUILDERS["verify_nudge"]` (benefits, documents needed, links to `/verify` and `/account`) and admin-editable WhatsApp template `wa_templates.DEFAULTS["verify_nudge"]` + new server-side `wa_templates.render()`; new placeholders `verify_link`, `account_link`. Editable from Admin CMS → WhatsApp tab.
- Verified: iteration_93 backend 14/14 + frontend 100% (main admin and sub-admin scope, 401/403/400 guards, template PUT/reset). Nothing was ever sent to the real customer 00023 — previews only.

## 2026-12-02 Buyer-base audit + growth log panel (iterations 94–95)
- Owner asked whether buyers are being lost and whether 3 months of logs exist. **Answer: nothing is being lost.**
  - PRODUCTION (vametra.com, DB `vametra-whatsapp-test_database`): 23,347 active buyers on 2 Dec, rising every single day — 21,261 (25 Nov) → 23,347 (2 Dec); +235 in 24h, +2,090 this week, +11,530 this month. Dedupe hard-deletes 0–1/day. Job history back to 31 Oct.
  - PREVIEW (DB `leadnation`): 34,276 buyers — this is the "30K+" figure the owner remembered. The two databases are completely separate; production started cold at first deploy and is building its own base.
  - Over 365 days of preview cycles the only net dips were −1, −2 and −3 records, each matching a duplicate merge (originals archived in `vbie_archive`, 84 so far).
- **Logs retained with no TTL**: `vbie_cycles` (53 docs, oldest 2026-08-03), `vbie_job_history` (450 runs), `vbie_archive` (merged duplicates). Nothing is purged.
- NEW `GET /api/buyers/admin/engine/growth?days=90` (clamped 1–365): per-cycle buyer count trend with net change, merged/hard-deleted counts, cycles with a net loss, and log-retention stats. Surfaced as the **"Buyer base · last 90 days"** panel (mini bar chart, red bar on any net loss) in Admin → Verified Buyers → Operations & reports.
- Verified: iteration_94 (8/8 backend, frontend 100%) + iteration_95 re-verification after fixes (clamped `days`, newest-cycle sort fix, tooltip sign fix).

## 2026-12-02 Email verification no longer forced
- Owner's instruction: do not force email verification for now. Removed the automatic Firebase verification email on sign-up (`AuthContext.signup`) and the "Verify your email to unlock everything" warning on the legacy account panel (now "Not verified · optional"). Confirmed there is **no email-verification gate** anywhere in the backend, the live account page, `/verify` (Verified Buyer application) or the tools. `resendVerification()` is still available for the day the rule is switched on.

## 2026-12-02 — Command Center clarity pass
- Home + /command-center start screen rewritten in plain language ("Know your export price and profit before you quote a buyer"); name kept, subtitle "Your export price & profit calculator"; 3 benefit cards; 3-step strip with animated arrows (`components/CommandGuide.jsx`).
- Workspace `NextStepGuide`: 4 steps (costs → price/profit & markets → buyers → download quote), animated arrows, glowing "Next" badge on sidebar, progress saved per deal in localStorage (`cc_guide_done_<id>`); step 4 completes only after an actual PDF export.
- PDF report now includes profit/loss and a verified-buyers table for the destination country (when buyers exist there).
- Start screen shows a visible error if a deal cannot be created.
- Testing: /app/.emergent/testing/reports/iteration_1/run-report.json (67 review findings; 4 guide-related fixed).
- OPEN (P0 security): legacy `X-Admin-Token` equals the source default and authorises admin APIs incl. bulk buyer delete — rotate/remove. Also: JWT_SECRET fallback, seeded sub-admin passwords, unauthenticated verification file links.
- OPEN (costing accuracy): buyer landed cost uses pre-margin CIF; missing tariff treated as 0% duty; "Margin %" is applied as markup.

## 2026-12 Home Command Center section simplified
- Heading: "Generate client quotation, proforma invoice and know your FOB & CIF values." Removed paragraph + 3 benefit cards; HowItWorks 3 step cards enlarged with entrance/hover/pulse animations (also on /command-center).

## 2026-12-02 Client documents: Quotation, Proforma Invoice, Commercial Invoice (iteration_2 report)
- Command Center → Reports now opens with "Client documents": 3 cards, details form (company saved once in `db.exporter_profiles`; per-deal `docDetails` on the project), logo upload, watermarked PNG preview popup, Word + PDF download, ready-to-send buyer message (copy / WhatsApp / email).
- Backend `trade_docs.py` (+ `trade_docs_render.py`, fonts in `backend/assets/fonts`): `GET/PUT /api/trade-docs/company`, `GET /api/trade-docs/{pid}`, `PUT .../details`, `GET .../preview`, `POST .../unlock`, `GET .../download?type=&format=pdf|docx`.
- Rules: download needs sign-in. Quotation: first one free per customer, then the pay-per-download price (₹25 / $1), one payment unlocks Word+PDF for that deal (`db.doc_grants`). Proforma + commercial: active paid plan in `db.subscriptions` only (trial does not count). Old costing/compliance PDF kept as "Costing & compliance report".
- Format updates vs owner's 2021 templates: IEC, GSTIN, AD code, LUT/IGST export declaration (Rule 46), Incoterms® 2020 + named place, HS code, weights, bank details, invoice no. ≤16 chars, optional IRN text and RoDTEP line. Not a legal sign-off; UI tells users to have a CHA/CA check.
- Fixed after review: guest session IDs can no longer read/edit a signed-in owner's company or deal via these routes; FOB/freight/insurance breakdown and price options now consistent (also with a manual unit price); quotation requires the Incoterm named port; paid-quotation unlock keeps a retry marker on /account.
- OPEN (from review, not fixed): document price follows the selected Incoterm while the Costing screen "selling price" is always CIF-based; DAP/DPU/DDP priced as CIF (no destination costs); default payment/delivery/sample terms are prefilled; saved description/HS/port do not follow later deal edits; duplicate deal copies document numbers; IGST mode shows no tax amount; no e-invoice QR; logo missing on Word invoices; pay buttons lack double-click guard; monthly plan is a one-time 30-day payment; region for ₹/$ inferred from deal. Earlier OPEN items (legacy X-Admin-Token etc.) unchanged.
- Home heading: "Generate client-facing quotation and proforma invoice, and know your FOB & CIF values."

## 2026-12-02 Command Center layout trim (owner visual edit)
- Removed the left module sidebar and the workflow stage stepper. Sections are reached through the step guide and the Menu button (Ctrl K), which now lists every section; centre column widened to 9/12.

## 2026-12-02 Delete project · document cards moved · admin "Client Documents" tab
- Command Center top bar: red "Delete project" with inline confirm (uses existing DELETE /api/projects/{id}); returns to the start screen.
- Client documents: the 3 document cards now sit below "Details that go on your documents".
- Admin CMS → new main-admin tab "Client Documents" (`pages/admin/TradeDocsManager.jsx`, `GET /api/trade-docs/admin/records?q=`, require_admin): exporter companies + deals/buyers saved in the document form, search, CSV export. Bank account numbers are masked to last 4. Reads live data, so a project the user deletes disappears from the Deals view (company profile stays). API verified by curl; tab not browser-tested (login unavailable in preview).

## 2026-12-02 Command Center trim 2 (owner visual edit)
- Removed the right-hand Vametra AI Brain panel (workspace is now full width), the "Next action" box in Project Summary and the alert/task buttons on the Overview (card now shows only the best-market line when a quote exists). Brain is still reachable from Menu → Brain.

## 2026-12-02 Field help icons (owner visual edit)
- `Lbl` in CommandCenter.jsx takes an `info` prop; "i" tooltips added to Title, Buyer, Supplier, Payment method, Notes, the 4 assumptions, and Quantity, Margin %, Your currency, Global currency in Costing.

## 2026-12-02 Command Center flow buttons + product-matched buyers
- Project Summary card now renders at the bottom of every Command Center section (`ProjectSummary` in CommandCenter.jsx).
- Guide top CTA replaced by in-section buttons: "Next: Compare markets" under CIF value (Costing); under the market table "See verified buyers", "I already have a buyer" (opens Documents with Buyer group open, marks buyers step done), "Next: Create documents"; "Next: Create documents" under the buyers list.
- Buyers in the Command Center are filtered by the project's HS chapter → buyer sector map (`sectors_for_hs` in vbie.py; `/api/buyers/search?product_hs=&prefer_country=`), destination-country buyers first. Chapters with no matching sector (e.g. 71 jewellery, 93, 97) show an empty state. Public /buyers page unchanged.
- Not browser-tested: "I already have a buyer" click path. Preview-only until redeployed.

## 2026-12-03 — Trade documents update
- Missing-detail links in the preview verified (all docs); costing link goes to Costing; preview modal now portaled to body (was opening off-screen).
- SWIFT, AD code, LUT ARN are optional with a "Keep blank / Remove this field" dropdown (company keys `swiftMode`, `adCodeMode`, `lutArnMode`); new optional AWB / BL number (`awbNo`, `awbNoMode`, commercial invoice only). Blank prints a fill-in line, remove drops the label.
- `/api/trade-docs/{pid}` returns `warnings` per doc; proforma/commercial download shows a Yes/No customs warning (No → jumps to the field). Other compulsory fields still block download.
- (i) help on every document field (`components/TradeDocField.jsx`, HELP map).
- 4th document: Packing List (`type=packing`, plan-gated like invoices; new fields packingListNo, sealNo, dimensions, volumeCbm).
- Not verified: real paid download of the new packing list / Yes path with a live subscriber (no subscriber test account). Production needs a redeploy.

## 2026-12-03 — Command Center header/costing tweaks
- Menu button always highlighted (glow). "Your currency" renamed "Currency you are dealing in" with new (i).
- Global currency field removed from Command Center; FOB/CIF/Landed sub-lines now show the exporter's home currency (only when different). Backend `globalCurrency` param untouched (still used by the separate Landed Cost tool).
- Guide step chips (all 4) are clickable to jump back to any step.

## 2026-12-03 — Multiple product lines + buyer select
- `docDetails.items` (max 25): extra product lines {description, hs, qty, unit, unitPrice, packages, marks, netWeight, grossWeight}; rendered on all 4 docs, totals summed (`_pricing.mainTotal/total`, `_totals`, `_sum_text`). Missing entries use scope `items`, key `{index}-{field}`. UI: `components/TradeDocItems.jsx` in Product group.
- Command Center buyers step: card opens `BuyerSelectModal` (uses POST /api/buyers/{geid}/contact). Subscriber → details + Select/Close; 402 → "See plans" (/pricing). Select writes buyer fields + `buyerGeid` to docDetails and project.buyer; one buyer per project (replace).
- Not verified with a real subscriber login (contact response was simulated in the browser test).

## 2026-12-03 — Buyer paging + more auto-fill
- Command Center buyers list: prev/next arrows (12 per page, `page` param of /api/buyers/search).
- Documents auto-fill: packages / net weight / volume from project quantity+unit; company name, email, phone, city, state, website, signatory from the signed-in account profile (`profiles`, `do_users_cache`) when the company profile is blank. Port of loading and invoice number are deliberately not guessed.

## 2026-12-03 — Port of loading picker
- Project field `loadingPort` (costing Trade Lane picker, ports of exporter country) → default for documents `portLoading`.
- Buyer count note: Command Center list uses the same PUBLIC_Q as /buyers (active, not merged/deleted, has_contact). Preview DB count = 32,817 on 2026-12-03 (all source_verified, 32,790 with both email+phone). No filter change made.

## 2026-12-03 — Stricter public buyer rule
- `PUBLIC_Q` (buyer_membership.py) now requires both `contact.email` and `contact.phone`; applies to search, meta, SEO counts, Command Center. Buyer profile endpoint 404s for buyers missing either. No records deleted. Preview count 32,817 → 32,790.

## 2026-12-04 — Admin Payments & subscription modal "Not Found"
- Cause: in backend/admin_ops.py the `@router.get("/users/{uid}/payments")` decorator had been joined onto the preceding comment line (commit 40d4404, 2026-12-02), so the route was never registered → 404. Fixed by restoring the newline. Verified GET 200 as main admin in preview; grant POST and sub-admin path not exercised.

## 2026-12-04 — Sub-admin check (sakshi@vametra.com, preview, shared Atlas DB)
- Login OK; payments view 200 after the route fix; grant → approval request (awaiting main-admin sign-off), revoke 403 by design.
- By design sub-admins see/search ONLY users allocated to them (`users.view_assigned`, `_resolve` 403 otherwise). Sakshi has 1 allocated user (test account Vaibhav Deshmane). Owner expects "search any customer" — not changed, awaiting decision.
- Left one pending test approval request 37b0174c… (subscription, Vaibhav Deshmane) — to be declined by main admin.

## 2026-12-04 — Sub-admins can search/open any customer
- Removed allocation scope from `/admin/users` list (subadmin.py) and `_resolve` (admin_ops.py). Role permissions unchanged: grants/edits/reviews still go to main-admin approval; revoke and delete remain main-admin only. Service-request scope untouched.

## 2026-12-14 — Units + single currency on Landed Cost Calculator
- Shared `frontend/src/lib/units.js` (UNITS, unitLabel) used by Command Center and the landed-cost tool (CustomsEngineTools.jsx). "Carton / Box" split into `carton` and new `box` (backend UNIT_LABEL BOX, packages default "boxes").
- Landed-cost tool: unit is now the same dropdown; global currency field and its sub-lines removed; label "Currency you are dealing in".

## 2026-12-14 — Fill My Container (new tool) + Export Readiness removed
- Export Readiness Score removed everywhere user-facing (page deleted, /tools/export-readiness redirects to /tools, links/SEO/sitemap/llms.txt swapped). Backend readiness API left in place, unused.
- New tool `/tools/fill-my-container` and Command Center module/step `container` (optional step 4 of 5, between buyers and documents).
  - `lib/containerFill.js`: container specs (20/40 std, 40HC, reefers, open top, flat rack, 20ft tank), pack types, `fill()` (upright wall-by-wall loading, space + payload limits, up to 5 products, tank by litres), `buildLoad()`.
  - `components/container/ContainerScene.jsx` (raw three.js, lazy-loaded: ship, sea, container, instanced cargo drop-in animation, tank liquid level), `components/container/FillMyContainer.jsx` (UI).
  - Container locked once a 2nd product exists; blank quantity = fill to max; autosave (localStorage on tool page, `project.containerLoad` in Command Center).
  - Tool CTA → /command-center, plan attached to the open/new project (PENDING_KEY). Documents default packages / dimensions / gross weight / volume and extra product lines from `containerLoad` (trade_docs._details).
- Not tested: mobile layout, the motion itself (only end frames screenshotted), real paid packing-list download with the plan.

## 2026-12-14 — Fill My Container: tighter packing, container tip, mobile, accuracy checks
- `planner()` in lib/containerFill.js: upright packages may be turned 90°; floor layout by guillotine cuts (depth by size) + pinwheel 5-block; `shortest()` gives minimal length for partial quantities; 5 cm door gap (`DOOR_GAP`). Rows now carry `blocks` (scene renders from them).
- `containerTip()`: smaller same-family container that still takes the whole typed order / bigger one when something is left out / "needs a second container". No freight rates exist in the app — "usually costs less" is by size only.
- Mobile: scene first, form, then stats; scene drag disabled on touch (page scroll), wheel zoom off.
- Checks (run by copying the lib to .mjs): /app/tests/container_fill_check.mjs (3000 random loads: no overlap / in bounds / payload; published pallet figures) and container_fill_exact_check.mjs (independent exact solver, 96/96 identical on small cases; larger cases timed out in the exact solver).

## 2026-12-14 — Freight quotes + project auto-fill in Fill My Container
- Optional freight quote inputs per container size (state.rates); `freightTip()` compares total cost for a typed order (multi-container via `containersNeeded`) or cost per package when filling to max. Falls back to size tip when no quotes.
- Command Center step: "Taken from your project" strip (product, HS, route, quantity, Incoterm, ports); first product prefilled via `stateFromProject()` (name, pack type + quantity when the project unit is carton/box/bag/pallet, 40ft when unit is fcl40); project currency shown on quotes. Tools page stays manual.

## 2026-12-19 — Buyer profile: Save in account
- "Request introduction" and "Watch for changes" buttons removed from BuyerProfile.jsx; single "Save in account" button (GET/POST/DELETE /api/buyers/{geid}/save → `saved_buyers`, shown in Account → Saved Buyers with a link to the profile). 401 for guests, 402 without an active plan (admins bypass) → inline "See plans". Old watch/claim endpoints and ClaimModal left in code, unused.
- Source Reliability tile permanently highlighted (amber border + `reliability-glow` pulse).
- Verified by API as main admin (save/list/unsave) and guest (401). 402 path for a signed-in non-subscriber and the button clicks in the browser not exercised (no non-subscriber test login).

## 2026-12-19 — Fill My Container: mobile 3D view fixed
- On touch devices the 3D scene was frozen (OrbitControls disabled to keep page scroll), so users could never turn the container.
- Now: the scene auto-rotates slowly when idle, a "Tap to turn it in 3D" pill enables one-finger rotate + pinch zoom (page scroll suspended), "Done" returns to scroll mode.
- Added tap-only camera presets (Angle / Side / Top / End) for desktop and mobile; mobile scene height 250px -> 320px.
- Files: `frontend/src/components/container/ContainerScene.jsx`, `frontend/src/components/container/FillMyContainer.jsx`.
- Verified at 390x780 with coarse-pointer emulation: pill shows, drag rotates, presets work, tank liquid renders.

## 2026-12-19 — Fill My Container: product name / HS code auto-suggest
- New `components/container/ProductNameInput.jsx`: typing a product name or HS digits calls `/api/trade-intel/hs-search` and lists matching HS codes with names; picking one fills the name and stores `hs` on that product (chip `fmc-hs`, removable). Typing again clears the HS code.
- Shared component, so it is live in both `/tools/fill-my-container` and the Command Center container step.
- `buildLoad` now saves `hs` per product in `containerLoad.products`; `stateFromProject` seeds product 1 with the project HS code; if the project has no HS code, the one picked for product 1 is saved to the project (`hs`).
- Tested: standalone tool at 390px (name search, code search, pick, saved state). Command Center step not browser-tested.

## 2026-12-19 — HS code on documents + Fill My Container always starts a new project
- `trade_docs._details`: extra document rows built from `containerLoad.products` now carry each product's `hs`; the main row uses the project HS, falling back to product 1's HS from the plan; already-saved rows with a blank HS are filled by matching product name. Quotation, proforma/invoice and packing list tables already print `hs8` / `it["hs"]`.
- `ProjectIn` accepts `containerLoad` so a plan can be saved at project creation.
- Command Center: arriving from `/tools/fill-my-container` (PENDING_KEY) no longer attaches the plan to the open project. It always shows the new-deal screen (`cc-plan-banner`) with product + HS prefilled from product 1; the plan is saved on the new project when it is created. Opening a saved deal instead discards the pending hand-off.
- Tested: API (details return HS per row), browser flow tool -> new deal -> workspace, and repeat with a project already open. Downloaded PDF content not inspected.

## 2026-12-19 — Fill My Container -> new deal carries the full plan
- `projectFromPlan(state)` in `lib/containerFill.js` builds the new-project fields from a tool plan: `containerLoad`, `containerType` (container label), `shipmentMode` Sea FCL, `quantity` + `unit` from product 1 (carton/box/bag/pallet map directly, tank -> ltr, drum/crate -> unit), `assumptions.containerCost` from the typed freight quote for the chosen container, and `costs.freight` per unit (quote / quantity) when the plan has a single product.
- New-deal banner (`cc-plan-banner`, `cc-plan-carry`) lists each product's HS, packages, size, weight and what is carried over.
- Tested in browser: created project returned quantity 200, unit carton, containerType, freight 7.5, containerCost 1500. Multi-product, tank and drum/crate plans not browser-tested.

## 2026-12-20 — Academy rebuilt as one Import Export course
- `/academy` tabs: Course Details (public: benefits, syllabus, 19 FAQs, Course schema), Learn Import Export (subscribers/admins: "Part N - title", video, Mark as done after 3 min of playback, 10 Brain note lines, Ask Vametra Brain), Exam (opens when all parts done; all active questions, pass 70%, retakes, Brain feedback, certificate card).
- Backend `academy.py` (+ `academy_data.py` seed of 36 parts / 30 questions, `academy_cert.py` landscape PDF). Collections: academy_lessons, academy_questions, academy_progress, academy_certificates, academy_videos, academy_meta. Old 9 courses, `/academy/:slug` and engines ACADEMY removed.
- Videos: admin uploads in 4 MB chunks to object storage (max 600 MB) or pastes a YouTube link; uploaded files stream via signed `/api/academy/video/{id}` with Range support and /tmp chunk cache.
- Certificate `VAM-IE-<year>-<seq>` emailed as PDF to the registered email (shown read-only) or downloaded.
- Admin portal -> Academy tab: edit parts/notes/videos, exam questions, stats. Storage reminder email to admin once users >= 500 (checked every 6 h).
- Tested: testing agent iteration 3 + curl. Fixed after review: pass mark no longer rounds up, blank-option answer remap, Mark-as-done error keeps the player, storage reminder now scheduled.
- Open: parts without a video can be completed by reading for 3 min; guest session id equal to a user's UID can read that user's projects/saved buyers (projects.py, monetize.py); other review findings in `.emergent/testing/reports/iteration_3/run-report.json`.

## 2026-12-20 — Data access lock + video required
- `projects._owner` (shared by projects, saved buyers, trade docs, simulation, events, decision engine): a guest `X-Trade-Session` must be a browser-generated UUID / `g-<timestamp>` id, otherwise 401. A user's UID can no longer be passed as a guest session. Verified by curl (401 vs 200).
- Academy: a part without a video stays locked (state, lesson open and complete endpoints); parts list shows "video coming soon". Exam therefore opens only once every active part has a video and is done. After passing, all parts stay open.
- Production memory at 86%: deployer debug run requested (RCA pending). Preview backend idles at ~140 MB.

## 2026-12-20 — Production memory (86% of 1 Gi) work
- Deployer RCA: no OOM/restarts, flat; 2 Gi hard limit. Preview measurement: imports 130 MB, +130 MB after first LLM call (litellm, already lazy), ~275 MB steady; the remaining gap to ~880 MB in prod could not be reproduced in preview.
- Added `memwatch.py`: glibc tuning at boot (2 arenas, trim/mmap thresholds), gc + malloc_trim every 5 min, admin-only `GET /api/admin/memory` (RSS, cgroup breakdown, heavy modules, video cache size) and `POST /api/admin/memory/trim`.
- Academy video chunk cache in /tmp capped at 300 MB (oldest evicted).
- No data, routes or SEO output changed. Needs redeploy; then read `/api/admin/memory` on production to confirm or locate the rest.

## 2026-12-20 — Mobile view audit
- Scanned 44 public routes, signed-in pages and all 21 admin tabs at 360px (preview) plus 4 pages on vametra.com: viewport meta correct, no horizontal overflow anywhere except the admin Dashboard sub-admin row (fixed: row now wraps). "Opens in desktop mode" not reproducible; likely the phone browser's Desktop site setting. Waiting for user's screenshot/device details.

## 2026-12-21 — Samsung Internet dark mode dimming brand text
- Screenshot from Samsung Internet (dark mode on) showed the "VAMETRA AI" wordmark, gradient headline text and primary button darkened by the browser's forced dark mode. Added `<meta name="color-scheme" content="dark">` and `:root { color-scheme: dark; }` so browsers treat the site as already dark. Not verifiable in the test browser; needs redeploy and a check on the user's phone.

## 2026-12-29 — Verified Buyer selfie wrongly auto-rejected (customer 00031)
- Prod RCA (deployer): vision call failed with "Budget has been exceeded" on the Universal Key; `analyze_selfie` fallback had is_human_face False and `_decide` rejected before checking `available`. Selfie was a normal 466 KB JPEG.
- Fix: AI unavailable -> needs_review; no-face -> needs_review unless ai_generated_likelihood >= 0.85; any face with fake score > 0.35 -> needs_review (never auto-rejected); image normalised (EXIF, HEIC/PNG/WebP -> JPEG, 1600px) + one retry; softer prompt; result types sanitised; `or 1` bug in analyze-selfie fixed.
- Admin Verifications -> Rejected tab: "Approve anyway" for auto-rejected items; real server error shown.
- Tested: testing agent iteration 4 + script. Open: Universal Key balance must be topped up; 00031 needs manual approval after redeploy; other review findings in `.emergent/testing/reports/iteration_4/run-report.json` (UUID-shaped UIDs in guest check, /projects/templates unauthenticated, duplicate-face hash, academy leftovers).

## 2026-12-30 — Verified Buyer checks made fully manual
- No AI/Universal Key in the verification flow: `/verify/analyze-selfie` and `/verify/analyze-document` only confirm the upload; `/verify/submit` always stores `needs_review` (similar-selfie hash kept as a note for the admin, never a rejection). Admin approves/rejects in Verifications. `verify_ai.py` and `_decide` left in place unused for later re-enable.
- VerifyBuyer page no longer calls analysis; copy says the team reviews. Tested by curl (analyze endpoints instant, no AI); submit not run (writes to external identity service).

## 2026-12-30 — Verify categories: Farmer, Student/Learner, renamed roles, category upgrade
- `lib/tradeRoles.js`: importer, exporter, cha (CHA/Custom Brokers), distributor (Distributor/Wholesaler), manufacturer, trader (Trader/Export Merchant), farmer, student (Student/Learner). Old stored values (both, wholesaler, buyer) still accepted by `validate_profile_patch`.
- Student approval (`admin_ops._finalise`): marks shared verification "verified" but skips `approve_membership`, so no Verified Buyers listing / GEID.
- `POST /api/verify/upgrade-category`: verified student + Academy exam passed -> role changed, submission back to needs_review for admin approval (then listed normally). Account page card `account-category-upgrade`.
- Tested: dropdown in browser, endpoint guards by curl. Not tested: student approval and upgrade end to end (need a real student account; approval writes to the external identity service, which may or may not accept the new role values).

## 2026-12-30 — Member category tags + filter in Verified Buyers
- Entity field `member_categories` (importer, exporter, cha, distributor, manufacturer, trader, farmer) added on admin approval in `sync_approved_member`; cleared when the last member is removed; startup backfill from verified submissions. Old roles mapped (both -> importer+exporter, wholesaler -> distributor); students never listed.
- `/api/buyers/meta` returns `categories` (only those with at least one approved listing); `/api/buyers/search?category=`; cards return `categories` labels. Frontend: "Member category" filter (hidden until a category exists) and green tags on BuyerCard.
- Tested with a temporary tag on one preview record (restored). Real approval path not run (writes to external identity service).

## 2026-12-31 — Academy: Enroll now + batch start date
- `academy_meta` doc `_id: batch` {startsAt UTC ISO}. `/api/academy/course` returns `batch {startsAt, open}`; `/api/academy/me` returns `frozen`. Before the start time every learner endpoint returns 423 for non-admins and all parts show locked; no date = open.
- Admin: `PUT /api/academy/admin/batch {ist: "YYYY-MM-DDTHH:MM"}` (IST, empty clears); admin payload `batch {ist, enrolled}`; enrolled = active unexpired subscriptions. UI `pages/admin/AcademyBatchDates.jsx` (testids admin-academy-dates, -batch-date, -batch-save, -batch-clear, admin-academy-enrolled).
- `components/academy/EnrollBox.jsx` replaces "See plans": "Enroll now · Starts <date IST>" -> startCheckout(kind monthly) directly (guest -> /login). Price read from /pricing/config monthly (IN 499, INTL 9). Testids academy-enroll-box, academy-enroll-btn, academy-enroll-text, academy-frozen.
- Tested: curl set/clear/invalid/401, non-admin 423 by script, guest + admin browser. Not tested: real payment, a subscribed non-admin in the browser.

## 2026-12-31 — Academy: batch start email
- `academy._batch_mail_loop` (every 60s, started in seed): within 24h after `startsAt`, emails each active unexpired subscriber (`academy_batch_open` template, CTA `/academy?tab=learn`, cc ADMIN_EMAIL). Claimed per user in `academy_batch_mails` (`_id: startsAt|uid`) so restarts never resend; a new start date sends again.
- Academy.jsx reads `?tab=`. Tested by script with emailer.send stubbed (future 0, just opened 1 then 0, 2 days old 0); no real email sent.

## 2026-12-31 — Onboarding: Google -> /verify, mandatory fields, farmer crops, Avail Vametra Service
- Auth.jsx: after Google sign-in (login or signup) `afterGoogle()` reads /verify/state; no submission and not verified/admin -> /verify. Signup role list = TRADE_ROLES; mobile required for email signup. AccountPage edit role list = TRADE_ROLES labels (keeps an old saved value as an option).
- VerifyBuyer.jsx: step 0 now blocks on required fields (was label-only). Business roles: name, mobile, country, state, products, company name/email/phone/address. Farmer/Student: name, mobile, country, state only; company fields optional. Farmer: `components/verify/CropFields.jsx` (name + rate per kg per line, required; testids verify-crops, verify-crop-name-i, verify-crop-rate-i, verify-crop-add). Fixed: role was reset to "" by refresh() after step 0 so submissions carried no category. "National ID Card" option labelled "(Aadhar Card / PAN Card)". Result screen: `components/verify/AvailService.jsx` (India: Monthly/Annual -> startCheckout directly; other countries -> /pricing).
- verify.py: `_required(role)`, role-aware `_completion`, submit validates role (8 values), required profile fields, `_clean_crops`; submission stores `crops`, `company_address`. Admin VerificationReview shows crops.
- Tested in browser with /api/verify/* mocked (no writes to identity service): validation, farmer crops, doc label, payload, India plans, overseas -> /pricing. Not tested: Google popup redirect, real submit, real payment, DO accepting new signup role values.

## 2026-12-31 — Google sign-in landing fix + verify page title
- Reported on production: Google user 00038 landed on /account. Not reproduced (Google popup cannot be automated). Two likely causes fixed in Auth.jsx: (1) `afterGoogle()` sent anyone with an existing submission to /account, even with an incomplete profile; now /account only when verified/admin or submission + no missing fields (city ignored). (2) Login/Signup `<Navigate to="/account">` could fire once local loading reset while the lazy /verify chunk loaded; now guarded by a `leaving` ref.
- VerifyBuyer.jsx heading: "Become a Verified User" (testid verify-title). Account page card text unchanged.
- Tested: password login -> /account, title. Google flow untested.
