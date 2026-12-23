# Scrap Book Digital — Cutout Styles PRD

## Problem
Current cutout implementations have visual inconsistencies:
- **All cutouts** show caption text and white padding box
- **Perangko (stamp)** uses dashed border + text "IMG_5509" — not stamp-like
- **Sobekan (torn) & Zig-zag** clip-path applied to white wrapper box, leaving unwanted white margin around the photo
- **Polaroid** caption not editable in Edit mode

## Requirements

### 1. Caption/Text Rules
| Cutout | Caption Visible? | Editable in Edit Mode? |
|--------|------------------|------------------------|
| Polaroid | ✅ Yes (white border area) | ✅ Inline input in dock rail |
| Perangko (stamp) | ❌ Never | ❌ |
| Zig-zag | ❌ Never | ❌ |
| Sobekan (torn) | ❌ Never | ❌ |

### 2. Perangko (Stamp) — Real Perforation Effect
- Replace `border: 2px dashed` with **SVG mask / radial-gradient mask** creating circular perforation holes along all 4 edges
- Thin inner frame (1-2px) inside the perforations
- No white padding box — the image sits directly inside the frame
- No caption text ever

### 3. Sobekan (Torn) & Zig-zag — Direct on Image
- Move `clip-path` from `.cutout-*` wrapper to the `<img>` element (or a tight wrapper)
- Remove white background + padding from cutout classes
- Image fills the cutout shape edge-to-edge — no white margin
- No caption text ever

### 4. Polaroid — Editable Caption
- In Edit mode, when a Polaroid item is selected:
  - Show **caption input field** in the dock rail (below rotation/scale controls)
  - Input pre-filled with current caption
  - Save on `blur` or `Enter` → update `item.caption` → `saveState()` → `renderBook()`
  - Empty caption = hide caption text (but keep white border area)

## Acceptance Criteria
1. Cover closed → no cream line (already fixed)
2. Open book, enter Edit mode on page with all 4 cutouts:
   - Polaroid: white border + caption visible + editable input in dock
   - Stamp: thin frame + perforations, no white box, no text
   - Zig-zag: photo clipped to zigzag shape, no white margin, no text
   - Torn: photo clipped to torn shape, no white margin, no text
3. Exit Edit mode → captions persist in localStorage
4. Reload page → captions restored
5. Flip pages back/forth → no visual glitches
6. `npm run build` passes
7. Deploy to prod verified

## Technical Approach

### CSS Changes (`scrap-book.css`)
1. **`.cutout-polaroid`**: Keep white background + padding (for caption area). Keep `.scrap-caption` styling.
2. **`.cutout-stamp`**: 
   - Remove `background: #fff`, `padding: 6px`, `border: 2px dashed`
   - Add `position: relative` + `::before` with SVG mask for perforations
   - Inner frame via `::after` (1px inset border)
   - Image direct child, no wrapper padding
3. **`.cutout-zigzag`**, **`.cutout-torn`**:
   - Remove `background: #fff`, `padding: 6px`
   - Move `clip-path` to `.cutout-zigzag img`, `.cutout-torn img`
   - Or use wrapper `div` with `clip-path` and `img` filling it
4. **`.scrap-caption`**: Only rendered for polaroid (handled in Svelte)

### Svelte Changes (`+page.svelte`)
1. **`buildFace` function** (lines 362-375):
   - Conditional caption render: `if (item.kind === "photo" && item.cutout === "polaroid")` → add caption div
   - For stamp/zigzag/torn: no caption element
2. **`renderDock` function** (lines 796-815):
   - When `item && item.cutout === "polaroid"`, add caption input field in item-controls area
   - Input binds to `item.caption`, saves on blur/Enter
3. **Default data** (lines 78-80): Remove caption from stamp/zigzag/torn defaults (or keep empty)

### Implementation Order
1. CSS: Stamp perforation mask + inner frame
2. CSS: Move zigzag/torn clip-path to img, remove white box
3. Svelte: Conditional caption rendering
4. Svelte: Polaroid caption edit input in dock
5. Clean up default captions in createDefaultPages
6. Build + test + deploy