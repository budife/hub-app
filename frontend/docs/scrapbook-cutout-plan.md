# Scrap Book Digital — Cutout Styles Implementation Plan

## Phase 1: CSS — Stamp Perforation + Inner Frame

**File**: `scrap-book.css`

1. Replace `.cutout-stamp` (lines 510-515):
   - Remove white bg, padding, dashed border
   - Add `position: relative; display: inline-block;`
   - Add `::before` with SVG mask for perforations on all 4 sides
   - Add `::after` for thin inner frame (inset 1px border)

2. Perforation SVG mask approach:
   - Use `mask-image: url("data:image/svg+xml,...")` with circles along edges
   - Or `background` with `radial-gradient` repeating pattern + `mask`
   - Simpler: `clip-path: path(...)` with perforations — but SVG mask more flexible

## Phase 2: CSS — Zigzag & Torn Direct on Image

**File**: `scrap-book.css`

1. `.cutout-zigzag` (lines 517-522):
   - Remove `background: #fff`, `padding: 6px`
   - Keep `box-shadow` (on the item wrapper)
   - Move `clip-path` to `.cutout-zigzag img`

2. `.cutout-torn` (lines 524-529):
   - Remove `background: #fff`, `padding: 6px`
   - Keep `box-shadow`
   - Move `clip-path` to `.cutout-torn img`

3. `.scrap-item img` (line 531-538):
   - Add `width: 100%; height: 100%; object-fit: cover;` for cutouts without white box
   - Or handle per-cutout via specific selectors

## Phase 3: Svelte — Conditional Caption Rendering

**File**: `+page.svelte`, function `buildFace` (lines 362-375)

```javascript
// Current (line 374):
el.innerHTML = `<img src="${item.src}" alt="${item.caption || "Foto"}" /><div class="scrap-caption">${item.caption || ""}</div>`;

// New:
const isPolaroid = item.cutout === "polaroid";
const captionHtml = isPolaroid ? `<div class="scrap-caption">${item.caption || ""}</div>` : "";
el.innerHTML = `<img src="${item.src}" alt="${item.caption || "Foto"}" />${captionHtml}`;
```

## Phase 4: Svelte — Polaroid Caption Edit Input in Dock

**File**: `+page.svelte`, function `renderDock` (lines 796-815)

In the `item` block (after line 812), add:
```javascript
${item && item.cutout === "polaroid" ? `
<div class="divider"></div>
<div class="caption-edit">
  <input type="text" class="caption-input" placeholder="Caption (opsional)" value="${item.caption || ""}" data-action="caption" />
</div>
` : ""}
```

Add handler in `dock.querySelectorAll("[data-action]")` loop (line 835-866):
```javascript
} else if (action === "caption") {
  // handled via input event listener separately
}
```

Better: add `oninput`/`onblur` listener directly on the input after render.

## Phase 5: Clean Default Captions

**File**: `+page.svelte`, `createDefaultPages` (lines 72-95)

Remove `caption` from stamp, zigzag, torn items (or set to `""`).

## Phase 6: Build, Test, Deploy

```bash
cd /srv/projects/hub-app/frontend && npm run build
cd /srv/projects/hub-app && git add -A && git commit -m "feat(scrap-book): cutout styles — stamp perforation, zigzag/torn on image, polaroid editable caption" && git push origin master
docker compose -f docker-compose.prod.yml up -d --build web
```

## Verification Checklist

- [ ] Cover closed: no cream line
- [ ] Polaroid: white border + caption visible, editable in Edit mode
- [ ] Stamp: thin frame + perforations, no white box, no text
- [ ] Zig-zag: photo clipped, no white margin, no text
- [ ] Torn: photo clipped, no white margin, no text
- [ ] Edit mode: caption input appears only for Polaroid, saves to localStorage
- [ ] Reload: captions persist
- [ ] Flip pages: no glitches
- [ ] Build passes
- [ ] Prod deploy verified