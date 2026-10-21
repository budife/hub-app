# Deployment Guide

## Overview

hub runs on two domains:
- **Frontend**: `https://hub.budd.my.id` — Static HTML/JS/CSS served by Nginx
- **API**: `https://api.hub.budd.my.id` — Node.js + Express REST API

Both run on the maple server (Oracle Cloud VM) via Docker Compose, behind Nginx Proxy Manager.

## Prerequisites

- A maple server with Docker and Docker Compose installed (see [SERVER_MAPLE.md](SERVER_MAPLE.md))
- Domain names pointing to maple's public IP
- Nginx Proxy Manager running on maple

## Environment Variables

Copy `.env.example` and configure for production:

```bash
cp .env.example .env
```

Required variables:

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_PASSWORD` | PostgreSQL password | (secure random) |
| `JWT_SECRET` | JWT signing secret | (secure random, 64+ chars) |
| `JWT_ACCESS_EXPIRY` | Access token TTL (seconds) | `900` |
| `JWT_REFRESH_EXPIRY` | Refresh token TTL (seconds) | `604800` |
| `STORAGE_ROOT` | Upload storage path | `/storage/hub` |
| `FRONTEND_URL` | Frontend origin for CORS | `https://hub.budd.my.id` |
| `NODE_ENV` | Environment | `production` |

## Deployment Steps

### 1. Clone Repository

```bash
cd /home/budd/compose
git clone https://github.com/budife/hub.git
cd hub
```

### 2. Configure Environment

```bash
cp .env.example .env
nano .env
# Set all production values
```

### 3. Create Storage Directories

```bash
sudo mkdir -p /storage/hub/uploads
sudo mkdir -p /storage/hub/timeline
sudo mkdir -p /storage/hub/avatars
sudo mkdir -p /storage/hub/temp
sudo chown -R 1000:1000 /storage/hub
sudo chmod -R 755 /storage/hub
```

### 4. Create init.sql

Create the database initialization script from [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

### 5. Start Services

```bash
docker compose up -d
```

### 6. Configure Nginx Proxy Manager

Create two proxy hosts in Nginx Proxy Manager web UI (port 81).

**Frontend:**
```
Domain: hub.budd.my.id
Scheme: http
Forward Hostname: 127.0.0.1
Forward Port: 8080
Cache Assets: Yes
Block Common Exploits: Yes
SSL: Request SSL (Let's Encrypt)
```

**API:**
```
Domain: api.hub.budd.my.id
Scheme: http
Forward Hostname: 127.0.0.1
Forward Port: 3001
Cache Assets: No
Block Common Exploits: Yes
SSL: Request SSL (Let's Encrypt)
```

### 7. Verify Deployment

```bash
# Check containers
docker compose ps

# Test API health
curl https://api.hub.budd.my.id/api/health

# Test frontend
curl https://hub.budd.my.id
```

### 8. Create Admin Account

The first user must be created directly in the database:

```bash
# Hash a password using bcrypt (or let the API seed script do it)
# Insert admin user into database
```

Subsequent users register via invitation codes.

## Docker Compose

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: hub-postgres
    restart: unless-stopped
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql
    environment:
      POSTGRES_DB: hub
      POSTGRES_USER: hub_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U hub_user -d hub"]
      interval: 10s
      timeout: 5s
      retries: 5
    deploy:
      resources:
        limits:
          memory: 1G

  api:
    build:
      context: ./api
      dockerfile: Dockerfile
    container_name: hub-api
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - storage_data:/storage/hub
    environment:
      NODE_ENV: production
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: hub
      DB_USER: hub_user
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      JWT_ACCESS_EXPIRY: ${JWT_ACCESS_EXPIRY}
      JWT_REFRESH_EXPIRY: ${JWT_REFRESH_EXPIRY}
      STORAGE_ROOT: /storage/hub
      FRONTEND_URL: ${FRONTEND_URL}
    ports:
      - "127.0.0.1:3001:3001"
    deploy:
      resources:
        limits:
          memory: 512M

  frontend:
    image: nginx:alpine
    container_name: hub-frontend
    restart: unless-stopped
    volumes:
      - ./frontend:/usr/share/nginx/html:ro
      - ./nginx/frontend.conf:/etc/nginx/conf.d/default.conf:ro
    ports:
      - "127.0.0.1:8080:80"
    deploy:
      resources:
        limits:
          memory: 128M

volumes:
  postgres_data:
  storage_data:
```

## Backup

### Database

```bash
# Manual backup
docker exec hub-postgres pg_dump -U hub_user hub > backup_$(date +%Y%m%d).sql

# Automated (via cron)
0 2 * * * /home/budd/compose/hub/scripts/backup-db.sh
```

### Uploads

```bash
# Manual backup
tar -czf uploads_$(date +%Y%m%d).tar.gz /storage/hub/uploads/

# Automated (via cron)
0 3 * * * /home/budd/compose/hub/scripts/backup-uploads.sh
```

## Rollback

1. Revert code changes: `git revert`
2. Restore database from backup
3. Restart services: `docker compose down && docker compose up -d`

## Monitoring

```bash
# Docker stats
docker stats --no-stream

# Container logs
docker logs hub-api --tail 50
docker logs hub-postgres --tail 50

# Disk usage
df -h /storage/hub

# Health check
curl https://api.hub.budd.my.id/api/health