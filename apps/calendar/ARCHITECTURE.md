# Architecture

## Overview

buca is a private couple journal application. Five independent core entities with optional linking. Calendar is not the single source of truth.

## Core Architecture

### Five Core Entities

| Entity | Page | Independent? | Optional Links |
|--------|------|-------------|----------------|
| **Moments** | Calendar | ✅ Yes | `location_place_id` (primary), `moment_places` (multi) |
| **Places** | Map | ✅ Yes | Moments, Visits, Wishlist Items, Timeline Events |
| **Visits** | Map detail, Timeline | ✅ Yes | Moments (`linked_moment_id`), Wishlist Items |
| **Timeline Events** | Timeline | ✅ Yes | Moments, Places |
| **Wishlist Items** | Wishlist | ✅ Yes | Places, Visits |

### Entity Relationships

```
moments
  ├── location_place_id ────→ places (optional primary location)
  ├── moment_places ────→ places (many-to-many, optional multi-location)
  └── place_visits.linked_moment_id ←── visits (optional)

places
  ├── moments.location_place_id ←── moments (optional primary)
  ├── moment_places ←── moments (many-to-many)
  ├── place_visits (visit history)
  ├── wishlist_items.linked_place_id ←── wishlist items (optional)
  └── timeline_events.linked_place_id ←── timeline events (optional)

visits
  ├── place (required)
  ├── linked_moment_id → moments (optional)
  ├── place_visit_items → wishlist_items (optional)
  └── place_visit_photos

timeline_events
  ├── linked_moment_id → moments (optional)
  └── linked_place_id → places (optional)

wishlist_items
  ├── linked_place_id → places (optional)
  └── linked_visit_id → visits (optional)
```

### Navigation

```
Calendar  →  Map  →  Timeline  →  Wishlist
```

## Key Design Decisions

### 1. Moment Primary Location (`location_place_id`)

Moments have an optional primary location field referencing `places`. This supports the common case of "one place per journal entry." For multi-place travel posts, `moment_places` provides additional many-to-many links. Both can coexist.

### 2. Five Independent Entities

Each entity has its own CRUD lifecycle. No entity depends on another for existence. All foreign keys are nullable.

### 3. Separate Food/Drink/Activity Categories

Wishlist and visit item categories are distinct: `food`, `drink`, `dessert`, `snack`, `activity`, `other`. Food and drink are not combined.

### 4. Place Statuses as Wishlist

`places.status` tracks the lifecycle: `wishlist → planned → visited → favorite → skipped`. No separate `wishlist_places` table.

### 5. Map Place Detail — Compact Visit History

Visit history on the place detail page is compact by default. Full details are available on hover/click/expand. Compact fields: date, rating, short title, item count, photo count.

### 6. Timeline as Read-Only Grouped Aggregator

Timeline merges moments, events, visits, and wishlist items chronologically. Grouped mode nests children under parent moments. No data is created through the timeline.

### 7. Generic delete_requests

Uses `entity_type` + `entity_id` for extensibility across all entity types.

### 8. Calendar ↔ Map Integration

- **Simple:** `moments.location_place_id` for one place per moment
- **Multi:** `moment_places` join table for travel posts
- **Auto-link:** `@PlaceName` syntax with opt-in visit creation

### 9. Invite-Only Registration, Hashed Invitation Codes, JWT Auth

Unchanged from previous design.

## Technology Stack

**Frontend:** Vanilla HTML/CSS/JS, Leaflet.js, OpenStreetMap, Font Awesome
**Backend:** Node.js + Express, PostgreSQL 16, bcrypt, jsonwebtoken, multer
**Infrastructure:** Docker, Docker Compose, Nginx, Nginx Proxy Manager, Let's Encrypt

## File Structure

```
buca/
├── index.html               # Calendar
├── pages/
│   ├── map.html             # Map + Places
│   ├── timeline.html        # Timeline
│   └── wishlist.html        # Wishlist
├── assets/
│   ├── css/                 # Stylesheets
│   └── js/                  # JavaScript
├── api/                     # Node.js API
├── data/
├── frontend/
├── nginx/
├── docker-compose.yml
├── README.md
├── ARCHITECTURE.md
├── API_DESIGN.md
├── DATABASE_SCHEMA.md
├── AUTH_DESIGN.md
├── STORAGE_DESIGN.md
├── MAP_TIMELINE_DESIGN.md
├── DEPLOYMENT.md
├── SERVER_MAPLE.md
├── MIGRATION_FROM_SUPABASE.md
└── .env.example