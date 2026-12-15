# Hub App

Application dashboard monitoring status repository Git dan domain di Maple VPS.

## Fitur

- **Dashboard** — overview of all services
- **API** — REST API
- **Frontend** — web interface

## Tech Stack

- Node.js + Express (API)
- SvelteKit (Frontend)
- PostgreSQL (Database)

## Structure

```text
api/                         # Backend API (Express + Drizzle)
frontend/                    # SvelteKit Hub App
  src/routes/                # Pages: feed, calendar, map, timeline, review, scrap-book, collection, profile...
  static/                    # Served assets (css, robots.txt)
data/seed-local-admin.sql    # Local admin seed (dev only)
docker-compose.dev.yml       # Dev: postgres + api + web
docker-compose.prod.yml      # Prod: postgres + api + web
```

## Deploy

```bash
docker compose -f docker-compose.prod.yml up -d --build web api
```

Panggil deploy sendiri: `docker compose -f docker-compose.prod.yml up -d --build web api`, lalu cek `https://hub.budd.my.id/api/health`.

Build frontend hanya via `npm run build` + `up -d --build web` — `docker cp build` + restart akan tertimpa saat image di-rebuild.
