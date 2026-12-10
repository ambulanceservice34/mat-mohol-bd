# Mat Mohol BD — AI Agent Handoff Guide (Muse AI / Coding & Ops Agents)

> **Purpose:** Give any AI agent (Muse AI, coding agent, or store-ops agent) complete, accurate context on the **Mat Mohol BD** full-stack e-commerce website so future edits, design upgrades, and automations work cleanly without breaking production.
>
> **Security Rule:** This file intentionally contains **NO passwords, NO Supabase keys, NO Steadfast secret keys, and NO Hostinger credentials.** Never commit secrets or `api/.env.php` to GitHub.

---

## 1. Live URLs & Infrastructure

| Layer | Location | Notes |
|---|---|---|
| **Primary Live Store (Hostinger)** | `https://matmoholbd.com` | Hostinger Unlimited Web Hosting (PHP 8.3, LiteSpeed, SSL, `public_html/`) |
| **Admin Panel (Hostinger)** | `https://matmoholbd.com/wp-admin` or `/admin` | WordPress/WooCommerce-style SPA (`admin.html` + `admin.js`). Public links are intentionally hidden from the customer storefront UI. |
| **Mirror / Preview (Vercel)** | `https://mat-mohol-bd.vercel.app` | Auto-deploys from GitHub `main` (uses Node.js `api/index.js`). |
| **GitHub Repository** | `https://github.com/ambulanceservice34/mat-mohol-bd` | Branch: `main` |
| **Database & Media Storage** | Supabase (`Mat Mohol BD`, Singapore `ap-southeast-1`) | Shared by BOTH Hostinger & Vercel! Public media bucket: `mm-media`. |

---

## 2. Project File Map

```text
mat-mohol-bd/
├── index.html          # Customer storefront (Tailwind CDN, GTM-NKQJDVGN, GSC meta tag, SPA views)
├── app.js              # Storefront SPA router (/category/:slug, /product/:slug, /shop), cart, checkout, social share, video gallery
├── data.js             # Static fallback catalog, productMedia defaults & videoShowcase
├── styles.css          # Storefront custom styling (marquee, drawers, modals, mobile responsive)
├── admin.html          # Admin Panel UI (Dashboard, Orders, Courier & Tracking, Invoices + PDF/Print, Products, Categories, Coupons, Customers, Media, Payment Gateways, Settings)
├── admin.js            # Admin Panel logic (3-image + 1-video PC uploader, category editor, courier auto-dispatch console, A4 isolated-iframe Print & html2pdf PDF generator)
├── api/
│   ├── index.php       # PRODUCTION Hostinger PHP 8.3 REST API backend (reads secrets from server-only api/.env.php)
│   ├── index.js        # Vercel Node.js serverless REST API backend (reads secrets from Vercel Env Vars)
│   └── .env.php        # SERVER-ONLY on Hostinger (NEVER commit to GitHub, NEVER delete/overwrite, blocked via .htaccess HTTP 403)
├── assets/
│   ├── products/       # Clean studio & catalog product images
│   ├── videos/         # 5 HD MP4 product demo videos
│   ├── payments/       # Official SVG payment logos (bKash, Nagad, Rocket, VISA, Mastercard, AMEX, COD)
│   └── logo-circle.png # Official circular Mat Mohol BD logo
├── .htaccess           # Hostinger routing (/api/* -> api/index.php, /admin -> admin.html, SPA routes, no-cache for HTML/JS/CSS, 403 block on .env.php)
└── .vercelignore       # Excludes api/index.php, .htaccess, *.db, *.zip from Vercel deploys
```

---

## 3. Critical Rules (Do NOT Break These)

1. **Backend Parity:** Hostinger runs **`api/index.php`** (PHP 8.3) while Vercel runs **`api/index.js`** (Node.js). Whenever you add or change an API endpoint, update **BOTH** files identically.
2. **Never Touch `api/.env.php` on Hostinger:** It holds live Supabase credentials on the Hostinger server and is protected with `HTTP 403` by `.htaccess`. Never overwrite, move, or commit it.
3. **Cache-Busting on Hostinger:** When editing `app.js` or `admin.js`, always bump the `?v=YYYYMMDDx` query string in `index.html` (`<script src="/app.js?v=...">`) and `admin.html` (`<script src="admin.js?v=...">`). `.htaccess` also sends `Cache-Control: no-cache, no-store, must-revalidate` for `.html/.js/.css`.
4. **Windows ZIP Warning for Hostinger:** Never create ZIP archives for Hostinger using PowerShell `.NET ZipFile` (it writes Windows `\` backslashes that break Linux paths). Always upload individual files or build ZIPs with POSIX `/` paths.
5. **Storefront Design Constraints Requested by Owner:**
   - Keep **Admin Panel** links hidden from the public storefront UI (accessible only directly via `/admin` or `/wp-admin`).
   - Do **NOT** re-add `Get 20% Off` tabs/modals, `✓ Free Dhaka Delivery` product badges, or `Spend ৳5,000+ Free Dhaka Delivery · Code: MOHOL20` banners.
   - Keep **Live Courier & Order Tracking** inside the Admin Panel (`/wp-admin` → `Courier & Tracking`).
   - Keep **Orders** (`MM-0001`, `MM-0002`...) and **Invoices** (`INV-0001`, `INV-0002`... / Manual `INV-M-0001`, `INV-M-0002`...) strictly sequential 4-digit serials.
   - Keep **Invoice Print** using the isolated hidden `<iframe>` (`buildStandalonePrintDoc` in `admin.js`) so Admin Dashboard UI never leaks into printed invoices.

---

## 4. Database Schema (Supabase PostgreSQL)

### Core Tables
- `mm_users` — Admin login accounts (case-insensitive username lookup, salted SHA-256 password hash)
- `mm_sessions` — Bearer auth tokens with expiry
- `mm_categories` — Store categories (`id`, `name`, `slug`, `subtitle`, `image_url`, `sort_order`). Updating a category name cascades to `mm_products.category`.
- `mm_products` — Store catalog (`id`, `name`, `short_name`, `category`, `sizes_json`, `min_price`, `max_price`, `image_url`, `room_image_url`, `stock`, `status`, etc.)
- `mm_orders` — Customer orders (`id`, `order_ref` sequential `MM-0001+`, `customer_name`, `phone`, `address`, `district`, `items_json`, `subtotal`, `discount`, `delivery_fee`, `total`, `payment_method`, `payment_status`, `order_status`, `transaction_id`, `notes`)
- `mm_payment_gateways` — Payment configs (`cod`, `bkash`, `nagad`, `sslcommerz`, `stripe`)
- `mm_coupons` — Promo codes
- `mm_settings` — Key-value store for site settings AND structured JSON extensions (no `ALTER TABLE` migrations needed):
  - `product_media_overrides` — JSON map `{ [productId]: { gallery: [{label, src}...], videoUrl } }` (up to 3 images + 1 video per product)
  - `order_courier_tracking` — JSON map `{ [orderRef]: { courierProvider, courierName, consignmentId, trackingCode, trackingUrl, courierStatus, dispatchState, autoDispatched, courierNote, dispatchError, lastSyncedAt } }`
  - `courier_integrations_config` — JSON config for auto-dispatch (`autoSendEnabled`, `autoTrigger`: `on_checkout` | `on_confirm`, `defaultProvider`, and provider API keys for `steadfast`, `pathao`, `redx`, `webhook`)
  - `manual_invoices_list` — JSON `{ items: [...] }` storing manual invoices (`INV-M-0001+`)
  - `order_seq_counter` / `manual_invoice_seq_counter` — Persistent sequential counters
  - `cat_migration_v2_done` — `'1'` (prevents cold-start seed from overwriting admin category edits)

---

## 5. REST API Reference (For Admin Ops & AI Automation)

Base URL: `https://matmoholbd.com` (or `https://mat-mohol-bd.vercel.app`)

### Authentication
- `POST /api/admin/login` — Body: `{ "username": "...", "password": "..." }` → returns `{ "token": "..." }`.
- Pass header `Authorization: Bearer <token>` on all `/api/admin/*` endpoints.

### Public Storefront Endpoints
- `GET /api/storefront` — Full live catalog (`settings`, `categories`, `products` with `gallery` & `videoUrl`, enabled `paymentGateways`, active `coupons`)
- `POST /api/orders` — Create order (assigns next sequential `MM-XXXX` & automatically dispatches to configured courier if `autoSendEnabled` + `autoTrigger === 'on_checkout'`)
- `POST /api/coupons/validate` — Validate promo code
- `POST /api/payments/confirm` — Confirm sandbox/manual payment
- `GET /api/orders/track?q=<ref|phone|trackingCode>` — Customer order/courier lookup

### Admin Endpoints (Bearer Auth Required)
- **Dashboard:** `GET /api/admin/dashboard`
- **Products:** `GET /api/admin/products`, `POST /api/admin/products`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id`
- **Direct PC Media & Video Uploads:**
  - `POST /api/admin/media/upload` — Base64 image upload to Supabase `mm-media` bucket
  - `POST /api/admin/media/sign-upload` — Returns signed Supabase PUT URL (`{ signedUrl, publicUrl }`) for large HD MP4/WebM videos (bypasses serverless body limits)
  - `GET /api/admin/media`, `DELETE /api/admin/media/:filename`
- **Categories:** `GET /api/admin/categories`, `POST /api/admin/categories`, `PUT /api/admin/categories/:id` (cascades rename to products), `DELETE /api/admin/categories/:id`
- **Orders:** `GET /api/admin/orders`, `PUT /api/admin/orders/:ref`, `DELETE /api/admin/orders/:ref`
- **Courier Auto-Booking & Live Tracking:**
  - `GET /api/admin/couriers` — Config + dispatch queue + stats
  - `PUT /api/admin/couriers/config` — Save auto-dispatch rules & Steadfast/Pathao/RedX/Webhook API credentials
  - `POST /api/admin/couriers/test` — Live API check (Steadfast `/get_balance` + `/create_order` readiness probe)
  - `POST /api/admin/couriers/dispatch` — `{ orderRef, providerId? }` book/retry parcel with courier API
  - `POST /api/admin/couriers/sync` — `{ orderRef }` fetch live delivery status from courier API
  - `GET /api/admin/couriers/track?q=...` — Admin live tracking search
- **Invoices (Auto + Manual):**
  - `GET /api/admin/invoices` — Merged Auto Order invoices (`INV-0001+`) + Manual invoices (`INV-M-0001+`) + `nextManualInvoiceNo` + stats
  - `POST /api/admin/invoices` — Create manual invoice
  - `PUT /api/admin/invoices/:id` — Update manual invoice
  - `DELETE /api/admin/invoices/:id` — Delete manual invoice
- **Payments / Coupons / Customers / Settings:**
  - `GET /api/admin/payments`, `PUT /api/admin/payments/:id`, `POST /api/admin/payments/test`
  - `GET /api/admin/coupons`, `POST /api/admin/coupons`, `DELETE /api/admin/coupons/:code`
  - `GET /api/admin/customers`
  - `GET /api/admin/settings`, `PUT /api/admin/settings`

---

## 6. Active Marketing & Logistics Integrations

- **Google Search Console:** Meta verification tag live in `index.html` (`cmXXYCWS2-wyH27tiDDvzKuEesis2SKMTCNvqbnbwj0`).
- **Google Tag Manager:** `GTM-NKQJDVGN` live in `index.html` `<head>` (with `gtm.start` + `gtag('config', 'GTM-NKQJDVGN')`) and `<noscript>` iframe right after `<body>`.
- **Steadfast Courier (Packzy API v1):** Live API credentials saved in Supabase (`https://portal.packzy.com/api/v1`, `mode: live`, `autoSendEnabled: true`). Balance endpoint works (`HTTP 200`); `create_order` unlocks automatically as soon as Steadfast approves the merchant's Ownership/KYC verification.

---

## 7. Quick Copy-Paste Prompt for Muse AI

Paste this when starting a new session with **Muse AI** (or any AI agent):

> You are working on the **Mat Mohol BD** e-commerce website (`https://matmoholbd.com`, GitHub repo: `https://github.com/ambulanceservice34/mat-mohol-bd`, branch `main`).
> First, read `AGENT_HANDOFF.md` in the repository root and strictly follow all rules there:
> 1. Keep `api/index.php` (Hostinger) and `api/index.js` (Vercel) in parity for any backend change.
> 2. Never touch or expose `api/.env.php` or any secrets.
> 3. Always bump the `?v=` script query string in `index.html` / `admin.html` after editing JS files so Hostinger cache updates immediately.
> 4. Preserve sequential Order/Invoice numbering (`MM-0001+`, `INV-0001+`, `INV-M-0001+`), the isolated-iframe A4 Invoice Print/PDF system, and hidden Admin Panel routing (`/wp-admin`).
>
> Now here is my next task: [DESCRIBE YOUR TASK HERE]
