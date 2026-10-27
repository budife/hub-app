# Hub App

A private couple journal application. Document your journey together through daily moments, a map of meaningful places, a timeline of memories, and a shared wishlist.

## Features

- **Calendar** — Daily journal posts with images, ratings, reviews, and optional location
- **Map** — Memory places system with visit tracking, statuses (wishlist, planned, visited, favorite, skipped), and compact visit history
- **Timeline** — Merged chronological view of moments, events, visits, and wishlist items
- **Wishlist** — Places to visit + Food, drink, dessert, snack, and activity bucket list
- **Special Days** — Track birthdays, anniversaries, and custom dates
- **Offline Mode** — LocalStorage caching for basic offline access
- **Dark Mode** — Theme toggle
- **Role-Based Access** — Admin and member roles with invite-only registration

## Navigation

```
Calendar  →  Map  →  Timeline  →  Wishlist
```

## Architecture

Five independent core entities with optional linking. Calendar is not the single source of truth.

| Entity | Page | Can Exist Alone? |
|--------|------|-----------------|
| Moments | Calendar | ✅ Yes |
| Places | Map | ✅ Yes |
| Visits | Map detail, Timeline | ✅ Yes |
| Timeline Events | Timeline | ✅ Yes |
| Wishlist Items | Wishlist | ✅ Yes |

## Documentation

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System architecture overview |
| [API_DESIGN.md](API_DESIGN.md) | REST API specification |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Database schema design |
| [AUTH_DESIGN.md](AUTH_DESIGN.md) | Authentication and authorization |
| [STORAGE_DESIGN.md](STORAGE_DESIGN.md) | File storage design |
| [MAP_TIMELINE_DESIGN.md](MAP_TIMELINE_DESIGN.md) | Map, timeline & wishlist design |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Deployment guide |
| [SERVER_MAPLE.md](SERVER_MAPLE.md) | Maple server setup |
| [MIGRATION_FROM_SUPABASE.md](MIGRATION_FROM_SUPABASE.md) | Supabase migration plan |

## License

Private — All rights reserved.