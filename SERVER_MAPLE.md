# Server Maple Setup

## Overview

Maple is an Oracle Cloud VM that hosts all hub services. This document covers the server configuration and how hub integrates into the existing infrastructure.

## Server Specifications

| Spec | Value |
|------|-------|
| Provider | Oracle Cloud Infrastructure |
| Shape | Ampere A1 Flex |
| CPU | 4 OCPU (ARM64 / aarch64) |
| RAM | 24 GB |
| Storage | ~193 GB usable (boot volume) |
| OS | Ubuntu 24.04 Minimal |
| Public IP | (Assigned by Oracle) |

## Existing Infrastructure

The following services are already running on maple:

| Service | Location |
|---------|----------|
| Docker | Installed |
| Docker Compose | Installed |
| Nginx Proxy Manager | Running |
| Other compose projects | `/home/budd/compose/` |

## hub Integration

hub will be deployed within the existing compose infrastructure at `/home/budd/compose/`.

### Directory Layout

```
/home/budd/compose/
├── hub/                       # hub project
│   ├── docker-compose.yml
│   ├── .env
│   ├── frontend/               # Static HTML/JS/CSS
│   ├── api/                    # Node.js API (Dockerfile)
│   ├── nginx/
│   │   └── frontend.conf
│   ├── init.sql
│   └── scripts/
│       ├── backup-db.sh
│       ├── backup-uploads.sh
│       └── health-check.sh
├── nginx-proxy-manager/        # Existing NPM
└── ...                          # Other projects
```

### Storage Directories

```bash
sudo mkdir -p /storage/hub/uploads
sudo mkdir -p /storage/hub/timeline
sudo mkdir -p /storage/hub/avatars
sudo mkdir -p /storage/hub/temp
sudo chown -R 1000:1000 /storage/hub
sudo chmod -R 755 /storage/hub
```

### Backup Directory

```bash
sudo mkdir -p /backups/hub/db
sudo mkdir -p /backups/hub/uploads
```

## DNS Configuration

| Type | Name | Value |
|------|------|-------|
| A | `hub` | `<maple-public-ip>` |
| A | `api.hub` | `<maple-public-ip>` |

## Nginx Proxy Manager Configuration

### Frontend Proxy Host

```
Domain: hub.budd.my.id
Scheme: http
Forward Hostname: 127.0.0.1
Forward Port: 8080
Cache Assets: Yes
SSL: Request SSL (Let's Encrypt)
```

### API Proxy Host

```
Domain: api.hub.budd.my.id
Scheme: http
Forward Hostname: 127.0.0.1
Forward Port: 3001
Cache Assets: No
SSL: Request SSL (Let's Encrypt)
```

## Deployment

```bash
cd /home/budd/compose
git clone https://github.com/budife/hub.git
cd hub
cp .env.example .env
nano .env
docker compose up -d
```

## Resource Limits

```yaml
services:
  postgres:
    deploy:
      resources:
        limits:
          memory: 1G
  api:
    deploy:
      resources:
        limits:
          memory: 512M
  frontend:
    deploy:
      resources:
        limits:
          memory: 128M
```

## Backup Cron Jobs

```bash
mkdir -p /home/budd/compose/hub/scripts
cat > /home/budd/compose/hub/scripts/backup-db.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/backups/hub/db"
DATE=$(date +%Y%m%d_%H%M%S)
docker exec hub-postgres pg_dump -U hub_user hub > "$BACKUP_DIR/hub_$DATE.sql"
find "$BACKUP_DIR" -name "hub_*.sql" -mtime +7 -delete
EOF
cat > /home/budd/compose/hub/scripts/backup-uploads.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/backups/hub/uploads"
DATE=$(date +%Y%m%d)
tar -czf "$BACKUP_DIR/uploads_$DATE.tar.gz" /storage/hub/uploads/
find "$BACKUP_DIR" -name "uploads_*.tar.gz" -mtime +30 -delete
EOF
chmod +x /home/budd/compose/hub/scripts/*.sh
(crontab -l 2>/dev/null; echo "0 2 * * * /home/budd/compose/hub/scripts/backup-db.sh") | crontab -
(crontab -l 2>/dev/null; echo "0 3 * * * /home/budd/compose/hub/scripts/backup-uploads.sh") | crontab -
```

## Firewall

| Port | Protocol | Source | Purpose |
|------|----------|--------|---------|
| 22 | TCP | Your IP | SSH |
| 80 | TCP | Any | HTTP |
| 443 | TCP | Any | HTTPS |

Also configure Oracle Cloud Security Lists.

## Health Check

```bash
#!/bin/bash
# /home/budd/compose/hub/scripts/health-check.sh
if curl -f -s https://api.hub.budd.my.id/api/health > /dev/null; then echo "API: OK"; else echo "API: DOWN"; fi
if curl -f -s https://hub.budd.my.id > /dev/null; then echo "Frontend: OK"; else echo "Frontend: DOWN"; fi
if docker exec hub-postgres pg_isready -U hub_user > /dev/null; then echo "PostgreSQL: OK"; else echo "PostgreSQL: DOWN"; fi
DISK_USAGE=$(df -h /storage/hub | tail -1 | awk '{print $5}' | sed 's/%//')
if [ "$DISK_USAGE" -gt 80 ]; then echo "WARNING: Disk usage at ${DISK_USAGE}%"; fi