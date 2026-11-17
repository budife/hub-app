# Deployment Guide

## Production

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## Health Check

```bash
curl -sf https://hub.budd.my.id/api/health
```
