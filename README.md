# Hub App

Personal social hub — feed, calendar, timeline, review, journey map, scrap book, collection, profile.

## Fitur

- **Feed** — post foto/teks, reaksi, balasan, mention
- **Calendar / Review / Timeline** — jadwal dan arsip kegiatan
- **Journey** — peta tempat yang dikunjungi
- **Scrap Book Digital** — koleksi stamp per negara
- **Collection** — daftar tautan eksternal
- **Profil publik** — `/<username>`, status relationship, warna cover
- **Admin** — persetujuan akun baru, kelola user, reset password

## Tech Stack

- SvelteKit 5 (runes) + adapter-node — frontend
- Hono + Drizzle ORM — API
- PostgreSQL 16
- Nginx Proxy Manager — TLS + reverse proxy

## Structure

```text
api/                       # Backend API (Hono + Drizzle)
  src/routes/              # auth, posts, feed, admin, oauth, notifications, users, colors
  src/db/schema/           # Drizzle table definitions
  drizzle/                 # Generated SQL migrations
frontend/                  # SvelteKit app
  src/routes/              # feed, calendar, timeline, review, map, scrap-book, collection, settings, admin
  static/assets/           # Served CSS
docs/                      # Design notes
docker-compose.dev.yml     # Dev: postgres + api + web
docker-compose.prod.yml    # Prod: postgres + api + web
```

## Konfigurasi

Semua env dibaca dari `.env.production` (prod) atau `.env.dev` (dev). Wajib diisi:

| Variable | Keterangan |
|---|---|
| `DB_PASSWORD` | password PostgreSQL |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `DEFAULT_ADMIN_PASSWORD` | password admin awal (dipakai `npm run seed:admin`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` | opsional — tombol Google disembunyikan kalau kosong |

## Seed admin

```bash
cd api && npm run seed:admin      # UPSERT user "budd" role admin dari DEFAULT_ADMIN_PASSWORD
```

## Deploy

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build api web
curl -s -o /dev/null -w '%{http_code}\n' https://hub.budd.my.id/api/health
```

Build frontend hanya via `npm run build` + `up -d --build web` — `docker cp build` + restart akan tertimpa saat image di-rebuild.
