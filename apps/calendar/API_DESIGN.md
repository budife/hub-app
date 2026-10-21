# API Design

## Overview

RESTful API for buca. Five independent entities with optional linking. Timeline is a read-only aggregator.

## Base URL

```
Production: https://api.buca.budd.my.id
Development: http://localhost:3001
```

## Authentication

`Authorization: Bearer <accessToken>` — all endpoints except `/api/auth/*`

## Authorization

| Role | Permissions |
|------|-------------|
| `admin` | Full access |
| `member` | Create/edit, request delete |

## Endpoints

### Authentication

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| POST | `/api/auth/register` | No | — | Register with invitation code |
| POST | `/api/auth/login` | No | — | Login |
| POST | `/api/auth/refresh` | No | — | Refresh token |
| POST | `/api/auth/logout` | Yes | all | Logout |
| POST | `/api/auth/change-password` | Yes | all | Change password |

### Invitation Codes (Admin Only)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| POST | `/api/auth/invitations` | Yes | admin | Create code (plain text returned once) |
| GET | `/api/auth/invitations` | Yes | admin | List codes (no plain text) |
| DELETE | `/api/auth/invitations/:id` | Yes | admin | Revoke |

### User Management (Admin Only)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/users` | Yes | admin | List users |
| GET | `/api/users/:id` | Yes | admin | Get user |
| PATCH | `/api/users/:id/role` | Yes | admin | Change role |
| PATCH | `/api/users/:id/deactivate` | Yes | admin | Deactivate |

### Moments (Calendar)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/moments` | Yes | all | List moments |
| GET | `/api/moments/:id` | Yes | all | Get moment with location_place_id and linked places |
| POST | `/api/moments` | Yes | all | Create moment (optional location_place_id) |
| PUT | `/api/moments/:id` | Yes | all | Update moment |
| DELETE | `/api/moments/:id` | Yes | admin | Direct soft delete |
| PATCH | `/api/moments/:id/pin` | Yes | all | Toggle pin |

**POST/PUT /api/moments** now accepts:
```json
{
  "date_key": "2026-06-12",
  "title": "Coffee Date",
  "content": "...",
  "location_place_id": "uuid-or-null",
  "rating": 5,
  "image_ids": []
}
```

`location_place_id` is optional (default null). User can search and select an existing place from the Map.

### Moment Places

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/moments/:id/places` | Yes | all | List linked places (moment_places) |
| POST | `/api/moments/:id/places` | Yes | all | Manually link a place |
| DELETE | `/api/moments/:id/places/:placeId` | Yes | all | Unlink |
| POST | `/api/moments/:id/auto-link-places` | Yes | all | Auto-detect @PlaceName with opt-in visit creation |

### Delete Requests (Generic)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| POST | `/api/delete-requests` | Yes | member | Create for any entity |
| GET | `/api/delete-requests` | Yes | admin | List all |
| GET | `/api/delete-requests/pending` | Yes | admin | List pending |
| POST | `/api/delete-requests/:id/approve` | Yes | admin | Approve |
| POST | `/api/delete-requests/:id/reject` | Yes | admin | Reject |

### Timeline (Read-Only Aggregator)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/timeline` | Yes | all | Merged timeline (grouped by default) |

**Query Parameters:** `start_date`, `end_date`, `types` (comma-separated: moment,event,visit,wishlist), `grouped` (boolean, default true), `page`, `limit`

### Timeline Events

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/timeline/events` | Yes | all | List standalone events |
| POST | `/api/timeline/events` | Yes | all | Create |
| PUT | `/api/timeline/events/:id` | Yes | all | Update |
| DELETE | `/api/timeline/events/:id` | Yes | all | Delete |

### Places (Map)

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/places` | Yes | all | List (query: category, status, search) |
| GET | `/api/places/:id` | Yes | all | Get detail with visits (compact), moments, wishlist items |
| POST | `/api/places` | Yes | all | Create |
| PUT | `/api/places/:id` | Yes | all | Update (including status) |
| PATCH | `/api/places/:id/status` | Yes | all | Quick status change |
| DELETE | `/api/places/:id` | Yes | all | Delete |
| POST | `/api/places/check-duplicate` | Yes | all | Check duplicates |

### Place Visits

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/places/:id/visits` | Yes | all | List visits (compact: date, rating, title, item count, photo count) |
| POST | `/api/places/:id/visits` | Yes | all | Create visit |
| PUT | `/api/places/:id/visits/:visitId` | Yes | all | Update |
| DELETE | `/api/places/:id/visits/:visitId` | Yes | all | Delete |
| GET | `/api/places/:id/visits/:visitId` | Yes | all | Get full visit detail (story, photos, items) |

### Place Visit Items

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/places/:id/visits/:visitId/items` | Yes | all | List items |
| POST | `/api/places/:id/visits/:visitId/items` | Yes | all | Add item (category: food/drink/dessert/snack/activity/other) |
| PUT | `/api/places/:id/visits/:visitId/items/:itemId` | Yes | all | Update |
| DELETE | `/api/places/:id/visits/:visitId/items/:itemId` | Yes | all | Delete |

### Place Visit Photos

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| POST | `/api/places/:id/visits/:visitId/photos` | Yes | all | Add photo |
| DELETE | `/api/places/:id/visits/:visitId/photos/:photoId` | Yes | all | Delete |

### Wishlist Items

| Method | Path | Auth | Roles | Description |
|--------|------|------|-------|-------------|
| GET | `/api/wishlist` | Yes | all | List (query: category, status, linked_place_id) |
| GET | `/api/wishlist/:id` | Yes | all | Get detail |
| POST | `/api/wishlist` | Yes | all | Create (category: food/drink/dessert/snack/activity/other) |
| PUT | `/api/wishlist/:id` | Yes | all | Update |
| DELETE | `/api/wishlist/:id` | Yes | all | Delete |
| PATCH | `/api/wishlist/:id/status` | Yes | all | Update status |

### Moment Images, Trash, History, Special Days, Upload, Holidays, Health

(Unchanged from previous design.)

## Detailed Endpoint Specifications

### GET /api/places/:id — Compact Visit History

The place detail page returns visits in compact form. Full details require fetching individual visits.

**Response (200):**
```json
{
  "data": {
    "id": "uuid",
    "name": "Sushi Hiro PIK",
    "status": "favorite",
    "category": "restaurant",
    "latitude": -6.1038,
    "longitude": 106.7655,
    "visitCount": 3,
    "stats": {
      "totalVisits": 3,
      "averageRating": 4.7,
      "lastVisit": "2026-06-12"
    },
    "visits": [
      {
        "id": "uuid",
        "visitDate": "2026-06-12",
        "rating": 5,
        "title": "Celebrated anniversary",
        "itemCount": 2,
        "photoCount": 4,
        "linkedMoment": {
          "id": "uuid",
          "title": "Anniversary Dinner",
          "dateKey": "2026-06-12"
        }
      },
      {
        "id": "uuid",
        "visitDate": "2026-05-20",
        "rating": 4,
        "title": "Quick lunch",
        "itemCount": 1,
        "photoCount": 0,
        "linkedMoment": null
      }
    ],
    "linkedMoments": [
      { "id": "uuid", "title": "Anniversary Dinner", "dateKey": "2026-06-12" }
    ],
    "wishlistItems": [
      { "id": "uuid", "title": "Salmon Mentai Roll", "status": "tried" }
    ]
  }
}
```

**Compact visit fields:** `id`, `visitDate`, `rating`, `title` (first 80 chars of story), `itemCount`, `photoCount`, `linkedMoment`

**Full visit detail** at `GET /api/places/:id/visits/:visitId` includes: story, notes, mood, all items with ratings, all photos with captions.

## Error Codes

| Code | HTTP Status |
|------|-------------|
| `VALIDATION_ERROR` | 400 |
| `UNAUTHORIZED` | 401 |
| `FORBIDDEN` | 403 |
| `NOT_FOUND` | 404 |
| `CONFLICT` | 409 |
| `RATE_LIMITED` | 429 |
| `INTERNAL_ERROR` | 500 |

## Rate Limiting

- 100 req/min authenticated, 20 req/min auth, 10 uploads/min