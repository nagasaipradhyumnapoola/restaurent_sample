# Table Assiisst — Classic Foods (Dharga Road, Pallavaram)

**Table Assiisst** is a digital restaurant dining, table ordering, assistance, and billing platform built for dine-in hospitality. Its first configured restaurant implementation is **Classic Foods**, No. 91, Dharga Road, Near Nilgiris Super Market, Zamin Pallavaram, Chennai — 600043.

> **Demonstration & Price Provenance Notice:** Items marked **Swiggy indexed** reflect publicly indexed delivery-platform prices retrieved for Classic Foods (`rest844683`), while items marked **Indicative** (`priceSource: "demo"`) use reasonable demonstration estimates. Estimated prices are never represented as restaurant-confirmed dine-in prices.

---

## Core Capabilities

- **Table-Specific QR Entry & Session Isolation:** 15 demonstration tables with unique high-entropy QR URLs (`/r/classic-foods/t/<token>`), printable/downloadable QR table cards, and separate `dining_sessions` so prior guests' orders or bills are never exposed to subsequent diners.
- **No-OTP Customer Entry & Assisted Guest Mode:** Indian `+91` mobile number validation treated strictly as an unverified contact reference, with `HttpOnly` HMAC-signed browser session cookies (`ta_customer_session`) and an assisted guest option without a phone number.
- **Classic Foods Pure-Veg Menu (19 Categories, 92 Items):** Sticky search, category jumping, availability & price-provenance filters, 1-tap add/steppers, and accessible bottom sheets for portion variants (`Gobi 65` & `Paneer 65` in `250 ml` / `500 ml`) and preparation notes.
- **Shared Synchronised Table Cart:** Real-time Server-Sent Events (SSE) synchronization across multiple phones at the same table, backed by transactional SQLite writes and idempotency keys.
- **Staff-Approved Ordering Rounds:** Full order lifecycle (`Awaiting approval` -> `Accepted` -> `Preparing` -> `Ready to serve` -> `Served`, plus `Rejected` with reason and `Cancelled`).
- **One-to-Two-Tap Table Assistance ("How can we help?"):** Configurable 25-item assistance catalogue (drinking water, napkins, tissues, condiments, cleaning, call waiter/manager, custom requests) with live status (`Requested` -> `Acknowledged` -> `In progress` -> `Completed` / `Cancelled`) and automatic escalation.
- **Manager-Authorised Cancellation Workflow:** Partial or full item cancellation requests with 6 structured reasons, manager-only approval/rejection, transactional bill updates, and audit logs.
- **Running Table Bill & Offline Counter Settlement:** Server-side integer paise calculations, price snapshots locked on acceptance, configurable GST (inclusive or exclusive), pending vs. confirmed visual separation, printed/final bill requests, and pay-at-counter settlement (no online payment gateways or UPI links).
- **Protected Staff Control Panel (`/staff`):** Server-enforced RBAC across **Manager**, **Billing Counter**, **Kitchen**, and **Waiter** roles, plus **Table QR Generator**.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, TypeScript)
- **UI & Styling:** Tailwind CSS v4, Radix UI Dialog primitives, Lucide Icons, `Fraunces` + `Manrope` typography
- **Database & Realtime:** `@libsql/client` — runs zero-config on local SQLite (`.data/table-assisst.db`) during development, falls back safely to `/tmp` on ephemeral Vercel previews, and connects natively to **Turso** (`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`) for persistent multi-device Vercel production. Includes SSE streams (`/api/stream/session`, `/api/stream/staff`) plus visibility-aware sync polling. Equivalent PostgreSQL/Supabase migration is in `supabase/migrations/0001_initial.sql`.
- **QR Generation:** `qrcode` (SVG + downloadable PNG cards)
- **Testing:** Vitest (unit & DB integration) + Playwright (multi-device E2E & responsive viewports)

---

## Quick Start

### 1. Prerequisites
- **Node.js 24+** (`node:sqlite` is built into Node 24)
- **npm 10+**

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Configuration (Optional)
Create a `.env.local` file if you want to customize runtime secrets or database location:

```env
# Optional HMAC signing secret for customer & staff cookies
SESSION_SECRET=replace-with-a-long-random-secret

# Optional custom path for the SQLite database (defaults to .data/table-assisst.db)
DATABASE_PATH=.data/table-assisst.db

# Set to 1 if testing production build over plain http://localhost
ALLOW_HTTP_COOKIES=1
```

### 4. Seed & Run Development Server
The database schema and Classic Foods seed data initialize automatically on first start, or you can run the seed script explicitly:

```bash
npm run db:seed
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Demonstration Accounts & URLs

- **Pilot Overview:** `/`
- **Sample Open Tables:**
  - Table 1: `/r/classic-foods/t/cf-t01-8k4m9p2x`
  - Table 2: `/r/classic-foods/t/cf-t02-3v7n5q9r`
  - Table 3: `/r/classic-foods/t/cf-t03-6w2h8c4z`
- **Sample Closed Table (tests closed-table handling):**
  - Table 6: `/r/classic-foods/t/cf-t06-7p3r9x5k`
- **Staff Control Panel:** `/staff`
- **Table QR Generator & Printable Cards:** `/staff?tab=qr`

| Role | Username | Password | Key Permissions |
|---|---|---|---|
| **Manager** | `manager` | `classic-manager-demo` | Open/close sessions, approve/reject orders, approve/reject cancellations, QR codes, menu & settings |
| **Billing Counter** | `billing` | `classic-billing-demo` | View orders, request cancellations, finalise bills, record counter payments, close settled sessions |
| **Kitchen** | `kitchen` | `classic-kitchen-demo` | View accepted orders, mark preparing & ready to serve |
| **Waiter** | `waiter` | `classic-waiter-demo` | Acknowledge/complete assistance requests, mark ready dishes served, assisted ordering |

---

## Menu Provenance

- **Primary Listing:** `https://www.swiggy.com/city/chennai/classic-foods-dharga-road-pallavaram-rest844683`
- **Verified Swiggy-indexed prices (`priceSource: "swiggy_indexed"`):** French Fries (₹135), Veg Momos 5 pcs (₹165), Peri Peri Veg Momos (₹195), Bun Butter Jam (₹105), and all 10 Fried Rice dishes (₹255–₹360).
- **Indicative demonstration prices (`priceSource: "demo"`):** Remaining categories and items (including `Watermelon Juice`, confirmed in indexed Swiggy results for `rest844683`) whose live delivery prices were behind Swiggy's automated challenge.
- **Note on Zomato branch separation:** `classic-foods-2-pallavaram` resolves to `6/13, Sabapathy Street, Pallavaram` (a separate outlet), so its items were deliberately excluded to keep the Dharga Road menu accurate.

---

## Deploying to Vercel

1. **Import the GitHub repo** (`nagasaipradhyumnapoola/restaurent_sample`) in Vercel.
2. **Environment Variables (Recommended for persistent multi-device sync):**
   - `SESSION_SECRET`: Generate a long random string (e.g. `openssl rand -hex 32`).
   - `TURSO_DATABASE_URL`: Your Turso libSQL URL (`libsql://...`), so all customer phones and staff devices share one persistent database across serverless functions.
   - `TURSO_AUTH_TOKEN`: Your Turso auth token.
   - *(Note: Do **not** set `ALLOW_HTTP_COOKIES=1` on Vercel; Vercel serves HTTPS so `Secure` cookies are enabled automatically.)*
3. **Deploy:** Vercel detects Next.js 15 and Node.js `24.x` (`engines.node`) automatically and initializes/seeds the Classic Foods schema on first request.

---

## Testing

### Unit & Database Integration Tests (Vitest)
```bash
npm test
```

### Production Build
```bash
npm run build
```

### End-to-End Multi-Device & Viewport Tests (Playwright)
Install Chromium once if not already present, then run the full E2E suite:
```bash
npx playwright install chromium
npm run test:e2e
```
