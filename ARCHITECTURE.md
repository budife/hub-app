# Architecture

```
Browser -> NPM Proxy (SSL) -> Frontend (React) + API (Node.js) + PostgreSQL
```

## Components

| Component | Technology | Port |
|-----------|-----------|------|
| postgres | PostgreSQL | 5432 |
| api | Node.js + Express | 3001 |
| frontend | Next.js | 3000 |

## Storage

| Path | Description |
|------|-------------|
| storage/uploads/ | Uploaded files |
| storage/tmp/ | Temporary files |
