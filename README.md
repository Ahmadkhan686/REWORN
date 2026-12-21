# REWORN. — Curated Thrift & Vintage Storefront

Next.js (App Router) + MongoDB thrift shop with a 3D runway carousel, solo-piece
stage, mix & match Fit Builder, guest seller uploads, admin studio, and shopper
accounts with live order status.

## Quick start (downloaded copy)

```bash
npm install
cp .env.example .env        # then adjust values (see below)
node scripts/setup-mongo.mjs # local MongoDB (Linux/macOS) — or use Atlas, see below
npm run dev                  # http://localhost:3000
```

Production: `npm run build && npm start`.

### Images are self-restoring

All seed photography (24 product cut-outs, 6 model looks, editorial photo) is
embedded as base64 in `src/lib/seed-assets-*.ts`. On first request the app
writes any missing files into `public/images/` automatically — you do not need
to copy any image folder. Uploaded photos are stored in MongoDB itself.

### Database

- **Local (default):** `node scripts/setup-mongo.mjs` downloads the official
  `mongod` into `.mongodb/bin` and starts it on `127.0.0.1:27017` with data in
  `.mongodb/data`. The app also auto-starts that binary on demand and
  self-heals if it stops.
- **Hosted:** set `MONGODB_URI` in `.env` to your MongoDB Atlas connection
  string and `MONGODB_DB` to a database name. No local binary needed.

The first request seeds demo users, the sample catalog, and the styled looks.

### Demo credentials (from `.env`)

| Role    | Email             | Password    |
|---------|-------------------|-------------|
| Admin   | admin@reworn.shop | Admin@1234  |
| Shopper | user@reworn.shop  | User@1234   |

`/login` shows tap-to-autofill cards for both. `/admin` = admin studio
(orders, products, looks, drop list, customers). `/account` = shopper
dashboard (orders + status timeline, synced bag, saved finds, profile).

### Environment variables (`.env`)

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI`, `MONGODB_DB` | MongoDB connection + database name |
| `AUTH_SECRET` | HMAC secret for signed session cookies — change in production |
| `SESSION_COOKIE_NAME`, `SESSION_TTL_DAYS` | Session cookie settings |
| `ADMIN_EMAIL/PASSWORD/NAME`, `CUSTOMER_EMAIL/PASSWORD/NAME` | Seeded demo accounts |
| `SITE_URL` | Canonical URL for social previews |
| `STORE_NAME`, `STORE_TAGLINE` | Branding shown across the site |
| `SHOP_CONTACT_EMAIL`, `SHOP_INSTAGRAM` | Default seller contact |
| `BUNDLE_DISCOUNT_RATE`, `BUNDLE_MIN_ITEMS` | Mix & match discount (any N+ pieces) |
| `AUTOPLAY_MS` | Runway carousel autoplay interval |
| `MAX_IMAGE_MB` | Upload size limit per photo |
| `CURRENCY` | Price formatting currency |

### Notes

- Orders are claim-based (no card payments); admins move them through
  pending → confirmed → shipped → delivered / cancelled.
- Guest uploads are managed via a private token stored in that browser;
  signed-in shoppers get server-synced bags, saved finds, and order history.
- On read-only hosts, pre-create `public/images` at build time (the restore
  step runs during the first request and is a no-op if files already exist).
