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
api/                      # Backend API (Express + Drizzle)
frontend/                 # SvelteKit Hub App
apps/
  Happy-Valentine-2026/   # Static app, served by separate valentine-static container (not part of hub build)
# Mini Projects tab hanya berisi link eksternal ke app statis di atas.
assets/                   # CSS for main frontend
storage/                  # Storage
data/                     # SQL data
nginx.conf                # Standalone Nginx config (root)
docker-compose.dev.yml    # Dev: postgres + api + web
docker-compose.prod.yml   # Prod: postgres + api + web
```

## Deploy

```bash
docker compose up -d
```
