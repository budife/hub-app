# Deployment Guide

## Production

Build + start (no registry — images are built locally, `docker compose pull` will fail):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build api web
```

Restart without rebuilding:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

## Health Check

```bash
curl -sf https://hub.budd.my.id/api/health
```

## Database migration

Schema changes go through Drizzle:

```bash
cd api && npx drizzle-kit generate    # writes api/drizzle/NNNN_name.sql
```

Apply manually — there is no migration runner wired into the container:

```bash
docker exec -i hub-postgres psql -U hub_user -d hub < api/drizzle/NNNN_name.sql
```

## Notes

- `.env.production` must define `DB_PASSWORD`, `JWT_SECRET`, `DEFAULT_ADMIN_PASSWORD`. `GOOGLE_*` is optional — leave it empty and the Google button stays hidden.
- `DEFAULT_ADMIN_PASSWORD` is only read by `npm run seed:admin`; it does not reset an existing user's password.
- Frontend must be built with `npm run build` before `up -d --build web`; `docker cp` of a build directory gets overwritten on the next image rebuild.
- Nginx Proxy Manager proxies `/api/` and `/uploads/` to `hub-api:3001`, everything else to `hub-web:3000`.
