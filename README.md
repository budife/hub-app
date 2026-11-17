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
api/                 # Backend API (Express + Drizzle)
frontend/            # SvelteKit Hub App
apps/
  Happy-Valentine-2026/  # Static "Our Story" app
mini-projects/       # Mini projects (list + static)
storage/             # Storage
nginx/               # Nginx config
deployment/          # Deployment config
docs/                # Documentation
data/                # SQL data
```

## Deploy

```bash
docker compose up -d
```
