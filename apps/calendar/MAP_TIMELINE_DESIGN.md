# Map, Timeline & Wishlist Design

## Overview

This document covers three interconnected features: Map, Timeline, and Wishlist.

## Core Principle

Five independent core entities with optional linking. Calendar is not the single source of truth.

## Navigation

```
Calendar  →  Map  →  Timeline  →  Wishlist
```

---

## Part 1: Map — Memory Places System

### Place Statuses

| Status | Description | Map Icon |
|--------|-------------|----------|
| `wishlist` | Want to visit | Star marker |
| `planned` | Planning a visit | Pin marker |
| `visited` | Have been there | Solid marker |
| `favorite` | Favorite place | Heart marker |
| `skipped` | Decided not to go | Dimmed marker |

### Place Detail Page — Compact Visit History

The visit history on the place detail page is **compact by default** for performance and readability.

**Compact display (default):**
```
┌──────────────────────────────────────────┐
│  Sushi Hiro PIK                          │
│  ⭐ Favorite · 🍽️ Restaurant            │
│  3 visits · ⭐ 4.7 avg                   │
│                                          │
│  ── Visit History ──                    │
│  12 Jun 2026  ★★★★★  "Celebrated ann..." │  ← compact row
│  Items: 2 · Photos: 4                    │  ← counts only
│  ↳ Anniversary Dinner (moment)           │
│                                          │
│  20 May 2026  ★★★★☆  "Quick lunch"      │
│  Items: 1 · Photos: 0                    │
│                                          │
│  ▼ Show details                           │  ← click to expand
│                                          │
│  ── Linked Moments ──                   │
│  ── Wishlist Items ──                   │
└──────────────────────────────────────────┘
```

**Compact visit fields (visible by default):**
- Visit date
- Rating (star icons)
- Short title/excerpt (first 80 chars of story)
- Item count (how many food/drink/activity items recorded)
- Photo count
- Linked moment title (if any)

**Full visit detail (on hover/click/expand):**
- Full story text
- All items with ratings and notes
- All photos with captions
- Mood
- Notes

Users can expand individual visits via: hover (tooltip preview), click (inline expand), or a "Show details" button that opens a modal/detail drawer.

---

## Part 2: Timeline — Aggregated Chronological View

### Timeline Density

Grouped mode (default): visits and wishlist items with `linked_moment_id` nest under their parent moment. Independent entries are standalone.

---

## Part 3: Wishlist

### Places Wishlist

Uses `places` with `status IN ('wishlist', 'planned')`.

### Food, Drink, Activity, Dessert, Snack, Other Wishlist

Uses `wishlist_items` table. Categories are distinct:

| Category | Examples |
|----------|----------|
| `food` | Salmon Mentai Roll, Nasi Goreng |
| `drink` | Cold Brew, Matcha Latte |
| `dessert` | Matcha Parfait, Ice Cream |
| `snack` | Potato Chips, Edamame |
| `activity` | Ferris Wheel, Bowling |
| `other` | Anything else |

### Wishlist Item Form

```
Category dropdown includes:
  - Food
  - Drink
  - Dessert
  - Snack
  - Activity
  - Other
```

---

## Part 4: Moment Location Field

A moment has an optional `location_place_id` for its primary location.

**Behavior:**
- Default is empty/null. No location required.
- User can search and select an existing place from the Map.
- This is the **primary/simple location** for a moment.
- `moment_places` still exists for multi-place travel posts.
- Both can coexist: `location_place_id` = main place; `moment_places` = all places

**UX:**
- Moment form shows a "Location" field with autocomplete search.
- Suggests existing places from the Map.
- Selecting a location shows the place name and a link to the Map.
- User can clear the selection to remove the location.

**Example:**
```
Moment: "Coffee Date"
  Date: 2026-06-12
  Location: [Kopi Kenangan Blok M]  ← location_place_id
  Content: "Had cold brew @Kopi Kenangan..."
  ↳ Also referenced via @PlaceName → moment_places created
```

---

## Part 5: Automatic Visit Creation

Recommended: **Opt-In Checkbox** with configurable behavior (see previous evaluation).

---

## Part 6: Integration Summary

| Integration | Mechanism |
|-------------|-----------|
| Calendar ↔ Map (simple) | `moments.location_place_id` |
| Calendar ↔ Map (multi) | `moment_places` join table |
| Timeline | Read-only grouped aggregator |
| Visit → Wishlist | `place_visit_items.wishlist_item_id` |