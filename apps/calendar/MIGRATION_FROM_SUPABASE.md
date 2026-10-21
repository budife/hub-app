# Migration Plan: Supabase → Self-Hosted on Maple

## Overview

This document outlines the complete plan to migrate buca from Supabase (BaaS) to self-hosted services running on the Oracle Cloud VM (maple).

## Target Architecture

```
User
  │
  ▼
buca.budd.my.id (Frontend - Static HTML/JS/CSS)
  │
  ▼
api.buca.budd.my.id (Backend - Node.js + Express)
  │
  ├── PostgreSQL (Database)
  └── Local Disk Storage (/storage/buca/uploads)
```

**All services run on maple via Docker Compose.**

## Current Supabase Dependencies (To Be Removed)

### 1. Database (PostgreSQL via Supabase)

**Tables:** `moments`, `users`, `history_log`, `trash`, `special_days`

**Supabase usage in code (script.js):**
- `supabaseClient.from('moments').select(...)` — Load posts
- `supabaseClient.from('moments').upsert(...)` — Save/create posts
- `supabaseClient.from('users').select(...)` — Login authentication
- `supabaseClient.from('history_log').insert(...)` — Log activities
- `supabaseClient.from('trash').insert(...)` — Soft delete posts
- `supabaseClient.from('trash').select(...)` — View trash
- `supabaseClient.from('trash').delete(...)` — Permanently delete
- `supabaseClient.from('trash').upsert(...)` — Restore from trash
- `supabaseClient.from('special_days').select(...)` — Get special days
- `supabaseClient.from('special_days').insert(...)` — Create special day
- `supabaseClient.from('special_days').delete(...)` — Delete special day

### 2. Authentication (Custom via Supabase users table)

- Login: `supabaseClient.from('users').select("*").eq("username", username).eq("password", password)`
- Session: localStorage (`currentUser` JSON)
- **Plain-text passwords** — No hashing
- **No session expiry** — Tokens never expire
- **No roles** — All users treated equally
- **No registration** — Users created manually in DB

### 3. File Storage (Supabase Storage)

**Bucket:** `moments`

**Supabase usage in code (script.js):**
- `supabaseClient.storage.from('moments').upload(name, file)` — Upload images
- `supabaseClient.storage.from('moments').getPublicUrl(name)` — Get image URL
- `supabaseClient.storage.from('moments').remove(files)` — Delete images

### 4. Realtime (Not Used)

Supabase Realtime is not currently used.

### 5. CDN Dependency

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
```

## Migration Phases

### Phase 0: Preparation

- [ ] Audit all Supabase usage in code (complete — see above)
- [ ] Export all data from Supabase (database + storage files)
- [ ] Set up maple server (see SERVER_MAPLE.md)
- [ ] Install Docker and Docker Compose on maple
- [ ] Configure DNS: `buca.budd.my.id` → maple IP, `api.buca.budd.my.id` → maple IP
- [ ] Set up Nginx Proxy Manager

### Phase 1: Infrastructure Setup

- [ ] Create Docker Compose configuration (see below)
- [ ] Set up PostgreSQL container
- [ ] Set up Node.js API container
- [ ] Set up Nginx for frontend
- [ ] Configure Nginx Proxy Manager for both domains
- [ ] Create storage directory: `/storage/buca/uploads`
- [ ] Obtain SSL certificates via Let's Encrypt

### Phase 2: Data Migration

- [ ] Export all Supabase tables to CSV/JSON
- [ ] Download all files from Supabase Storage bucket `moments`
- [ ] Import data into local PostgreSQL
- [ ] Upload files to `/storage/buca/uploads/`
- [ ] Update image URLs in database (replace Supabase URLs with local URLs)
- [ ] Hash existing passwords with bcrypt (users will need to reset)
- [ ] Migrate `trash` table data back into `moments` with `deleted_at` set
- [ ] Set existing users' role to `admin` (backward compatibility)

### Phase 3: API Layer Development

Build Node.js + Express REST API with these modules:

| Module | Endpoints | Description |
|--------|-----------|-------------|
| Auth | `/api/auth/*` | Login, register, refresh, logout, change password |
| Invitations | `/api/auth/invitations/*` | Invitation code management (admin only) |
| Users | `/api/users/*` | User management (admin only) |
| Moments | `/api/moments/*` | CRUD for calendar posts |
| Moment Places | `/api/moments/:id/places/*` | Calendar ↔ Map linking |
| Delete Requests | `/api/delete-requests/*` | Member delete approval workflow |
| Trash | `/api/trash/*` | Soft delete management (admin only) |
| History | `/api/history/*` | Activity logging |
| Special Days | `/api/special-days/*` | Custom date management |
| Places | `/api/places/*` | Memory places (map) |
| Place Visits | `/api/places/:id/visits/*` | Visit management |
| Place Visit Items | `/api/places/:id/visits/:visitId/items/*` | Food/drink tracking per visit |
| Wishlist | `/api/wishlist/*` | Food & drink wishlist |
| Timeline | `/api/timeline/*` | Merged timeline |
| Upload | `/api/upload` | File upload/download |
| Holidays | `/api/holidays` | Holiday data |

### Phase 4: Frontend Code Changes

#### 4a. Create API Client Module

Create `assets/js/api-client.js` that wraps all API calls with JWT auth.

#### 4b. Replace Supabase Calls

| Current (Supabase) | Target (API Client) |
|--------------------|--------------------|
| `supabaseClient.from('moments').select(...)` | `api.get('/moments?...')` |
| `supabaseClient.from('moments').upsert(...)` | `api.post('/moments', ...)` or `api.put('/moments/:id', ...)` |
| `supabaseClient.from('users').select(...)` | `api.post('/auth/login', ...)` |
| `supabaseClient.storage.from('moments').upload(...)` | `api.upload('/upload', formData)` |
| `supabaseClient.storage.from('moments').getPublicUrl(...)` | Use returned URL from upload |
| `supabaseClient.storage.from('moments').remove(...)` | `api.delete('/upload', ...)` |
| `supabaseClient.from('trash').insert(...)` | `api.post('/moments/:id/request-delete', ...)` (member) or `api.delete('/moments/:id')` (admin) |
| `supabaseClient.from('trash').select(...)` | `api.get('/trash')` |
| `supabaseClient.from('trash').delete(...)` | `api.delete('/trash/:id')` |
| `supabaseClient.from('trash').upsert(...)` | `api.post('/trash/:id/restore')` |

#### 4c. Update Authentication

Replace current auth with JWT-based system:
- bcrypt password hashing
- JWT access tokens (15 min expiry)
- Refresh tokens (7 day expiry, rotatable)
- Role-based access control (admin/member)
- Invite-only registration (hashed invitation codes)
- Delete approval workflow for members

#### 4d. Update config.js

Replace Supabase config with API base URL.

#### 4e. Update Timeline

Replace iframe `postMessage` communication with direct API calls.

#### 4f. Update Map

Migrate from localStorage pins to server-side places system with status support (wishlist, planned, visited, favorite, skipped).

### Phase 5: Testing

- [ ] Test all CRUD operations for moments
- [ ] Test calendar ↔ map integration (@place references, auto-link)
- [ ] Test login/logout/refresh flow
- [ ] Test registration with invitation code
- [ ] Test role-based permissions (admin vs member)
- [ ] Test delete approval workflow (member requests, admin approves/rejects)
- [ ] Test image upload and display
- [ ] Test offline mode fallback (localStorage)
- [ ] Test trash and restore (admin only)
- [ ] Test history logging
- [ ] Test special days
- [ ] Test places CRUD with all status values
- [ ] Test place visits with linked moments
- [ ] Test place visit items
- [ ] Test wishlist items (food & drink)
- [ ] Test merged timeline
- [ ] Test on mobile devices
- [ ] Test dark mode
- [ ] Test error handling

### Phase 6: Cutover

1. Deploy API layer to maple
2. Deploy updated frontend to maple
3. Update DNS records
4. Verify SSL certificates
5. Monitor for errors
6. Keep Supabase running in parallel for rollback

### Phase 7: Decommission Supabase

- [ ] Verify all data migrated successfully
- [ ] Take final backup of Supabase data
- [ ] Delete Supabase project
- [ ] Remove Supabase CDN script from index.html
- [ ] Remove `supabaseClient` initialization from script.js
- [ ] Remove `config.js` Supabase configuration
- [ ] Remove Supabase-related code from all files

## Docker Compose Configuration

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: buca-postgres
    restart: unless-stopped
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/init.sql
    environment:
      POSTGRES_DB: buca
      POSTGRES_USER: buca_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U buca_user -d buca"]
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
    container_name: buca-api
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - storage_data:/storage/buca
    environment:
      NODE_ENV: production
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: buca
      DB_USER: buca_user
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      JWT_ACCESS_EXPIRY: 900
      JWT_REFRESH_EXPIRY: 604800
      STORAGE_ROOT: /storage/buca
      FRONTEND_URL: https://buca.budd.my.id
    ports:
      - "127.0.0.1:3001:3001"
    deploy:
      resources:
        limits:
          memory: 512M

  frontend:
    image: nginx:alpine
    container_name: buca-frontend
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

## Rollback Plan

If migration fails:
1. Revert DNS to point to current hosting
2. Revert code changes (git revert)
3. Supabase data remains intact (read-only during migration)
4. Restore from database backup if needed

## Risk Assessment

| Risk | Impact | Probability | Mitigation |
|------|--------|-------------|------------|
| Data loss during migration | High | Low | Multiple backups, parallel run |
| API layer bugs | Medium | Medium | Thorough testing, gradual rollout |
| Security issues with new auth | High | Low | bcrypt + JWT, follow best practices |
| Performance on maple | Medium | Low | Resource limits, optimized queries |
| Downtime during cutover | Low | Medium | Independent frontend/API deployment |
| Image URL breakage | Medium | Medium | URL mapping, redirect old Supabase URLs |
| Role/permission bugs | Medium | Low | Test all role combinations |