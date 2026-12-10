# BikeSparePart admin portal

Web portal for running the KBS MotoParts catalogue, prices, stock, coupons, promotions, orders and customers. It manages the same database the mobile app and website read from, through the NestJS API in `../backend`.

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · TanStack Query · React Hook Form + Zod · Vitest.

## How it fits together

```
browser ──► admin portal (Next.js)
              /api/auth/*      sign-in, refresh, sign-out, session (sets httpOnly cookies)
              /api/backend/*   same-origin proxy ──► {API_BASE_URL}/admin/*
```

- The browser never receives tokens. Access and refresh tokens live in `httpOnly`, `SameSite=Strict` cookies. The refresh cookie is sent only to `/api/auth`.
- Requests that change data must be same-origin and carry the `x-bsp-admin: 1` header, which blocks cross-site request forgery.
- **The API enforces every permission.** The portal hides menu items and buttons a role cannot use, but only as a convenience; it is not the security boundary.
- Admin accounts are separate from customer accounts. See "Admin API and portal" in `../backend/README.md`.

## Modules

| Area | Pages |
| --- | --- |
| Dashboard | Sales, orders, stock alerts, sales chart (per permission) |
| Catalogue | Products (list, create, edit, duplicate, images, status, CSV export, CSV/XLSX import), brands, bike models (with import), categories and assemblies (tree), fitment (bulk map, edit, bulk delete) |
| Commerce | Pricing (edit with reason, bulk preview and apply, schedules, history), inventory (stock, movements, bulk adjust, thresholds), orders (allowed status transitions, cancel with reason), customers (details, enable/disable) |
| Marketing | Coupons (create, edit, duplicate, activate, archive, redemptions), offers & promotions (scope, channel, banner, schedule) |
| Reports | Sales, products and coupons for a date range, with CSV export |
| Administration | Admin users, roles & permissions (read-only matrix), audit logs, settings (profile, change password, storage status) |

Banners are managed on promotions (banner image and display order).

### Bulk import flow

Download template → upload CSV/XLSX (max 5 MB, 2,000 rows) → the API validates every row → preview with invalid rows highlighted and an error-report CSV → fix the file and upload again, or tick "skip invalid rows" explicitly → confirm → created, updated and skipped counts. Invalid rows are never skipped silently.

## Run locally

Start the API first (see `../backend/README.md`), apply its migrations and create an admin with `npm run admin:create`. Then:

```bash
cp .env.example .env.local     # API_BASE_URL, default http://localhost:3000/api/v1
npm install
npm run dev -- --port 3001     # the API uses port 3000
```

Open http://localhost:3001 and sign in with the admin account.

## Checks

```bash
npm run typecheck   # next typegen + tsc
npm run lint
npm test            # vitest (spreadsheet, formatting, validation and form helpers)
npm run build
```

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `API_BASE_URL` | In production | NestJS API base including `/api/v1`, no trailing slash. It is read at request time, so the build does not need it. |

No secrets belong in this app. The Supabase service key, JWT secrets and database URL stay on the API server.

## Deploy

Any Node host that runs `next start` works (Vercel, Render web service, a container).

1. Build with `npm ci && npm run build`. Start with `npm start` (honours `PORT`).
2. Set `API_BASE_URL` to the API's public URL, for example `https://<api-host>/api/v1`.
3. Serve over HTTPS. In production the cookies are `Secure`.
4. The portal calls the API from its server, so the API's `CORS_ORIGINS` does not need the portal's origin.
5. Sign-in throttling on the API is per client IP. All portal sign-ins reach the API from the portal server's IP, so they share one limit (admin accounts also lock for 15 minutes after 5 failed attempts).
