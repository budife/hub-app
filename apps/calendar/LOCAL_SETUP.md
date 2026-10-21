# Local Frontend Preview

The local setup is currently frontend-only. Node API, PostgreSQL, Mailpit, and Docker are not started by this setup.

To work with current live Buca data, export a dump from Maple and restore it into a separate local PostgreSQL database. Never point local code directly at production.

## Copy Live Data To Local

On Maple:

```bash
cd /home/budd/compose/apps/buca
docker compose exec -T postgres pg_dump -U buca_user -d buca --no-owner --no-privileges > buca_live_$(date +%Y%m%d_%H%M%S).sql
```

Transfer the generated SQL file to the local machine with Bitvise/SFTP. Do not commit the dump.

On the local machine:

```powershell
createdb -U postgres buca_local
psql -U postgres -d buca_local -f .\buca_live_YYYYMMDD_HHMMSS.sql
psql -U postgres -d buca_local -f .\data\seed-local-admin.sql
```

The local seed resets only the local admin to the test credentials below. Delete the dump after restore or keep it outside the repository because it contains private journal data and password hashes.

When a local PostgreSQL database is available, create the local admin with:

```powershell
psql -U buca_user -d buca -f data/seed-local-admin.sql
```

Local credentials:

```text
Username: budd
Password: 12345678
```

This seed is for local testing only. Do not run it against Maple production.

## Start

Run from the repository root:

```powershell
py -m http.server 8000
```

Open:

```text
http://localhost:8000
```

The frontend is configured to use `http://localhost:3001/api` for non-production hosts. Login, database-backed posts, uploads, and forgot-password require the API/database stack to be started separately.

## Stop

Press `Ctrl+C` in the terminal running the Python server.

## Production Safety

- This preview does not connect to Maple production.
- Do not add a production `.env` to the local preview.
- Do not run production Docker commands from this preview workflow.
