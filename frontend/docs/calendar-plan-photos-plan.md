# Implementation Plan: Calendar Plan Photo Upload + Edit/Delete

## Phase 1: Backend - Photo merge on PATCH /api/posts/:id

### 1.1 Modify `api/src/controllers/posts.controller.ts`
- In `update()` function:
  - Parse `keepPhotoIndices` from body: `const keepIndices = (body.keepPhotoIndices as string)?.split(',').map(Number).filter(n => !isNaN(n)) || [];`
  - Fetch existing post: `const existing = await postsRepo.findById(id);`
  - Filter existing photos: `const keptPhotos = existing.photos.filter((_, i) => keepIndices.includes(i));`
  - Process new `photoFiles` from `body.photos` (same logic as create)
  - Save new photos: `const newPaths = photoFiles.length > 0 ? await saveUploadedFiles(id, photoFiles) : [];`
  - Combine: `updateBody.photos = [...keptPhotos, ...newPaths];`
  - Pass to `updatePost`

### 1.2 Test: PATCH with keepIndices + new photos

## Phase 2: Frontend - Plan modal photo upload

### 2.1 State: extend `planForm`
```ts
photos: Array<{ kind: 'existing'; ref: string; index: number; keep: boolean } | { kind: 'new'; file: File; preview: string; blobUrl: string }>
```

### 2.2 `openPlanModal`: `photos: []`

### 2.3 `openEditPlan`: map `ev.photos` (refs) to existing photo objects with `keep: true`

### 2.4 UI: Foto section (after schedule)
- Hidden file input: `<input type="file" accept="image/*" multiple onchange={handlePlanPhotos} hidden />`
- Clickable upload area (label): shows preview count, "Foto" + "+N"
- Preview grid: for each photo, `<img src={ref || blobUrl} class="h-16 w-16 object-cover rounded-lg border" />` + X button
- X for existing: set `keep: false` (hide + exclude from keepIndices)
- X for new: revoke blob URL, remove from array

### 2.5 `handlePlanPhotos`: compress images (reuse FeedPostForm `compressImage`? or just use File directly — controller accepts File). For consistency, compress client-side (canvas toDataURL JPEG 0.82, max 1200px). Convert to File via `dataURLtoFile`.

### 2.6 `submitPlan`: build FormData
- Append `keepPhotoIndices`: existing photos with `keep: true` → their original indices (from `ev.photos` order) → comma string
- Append `photos`: new photo Files (from `kind: 'new'`)

## Phase 3: Frontend - Day modal & views

### 3.1 Day modal: photo thumbnails
- In `#each dayModalEvents as ev` where `ev.isPlan && ev.photos?.length`:
  - Render mini collage: `ev.photos.slice(0, 3)` as grid (1: single, 2: side-by-side, 3: L-shape)
  - Click → open lightbox with all photos, start at clicked index

### 3.2 Day modal: Edit & Hapus buttons
- Get current user from `user` store (or `data.user` from layout)
- In plan item footer: if `ev.isPlan && (ev.userId === currentUserId || currentUserRole === 'admin')`:
  - `Edit` button → `openEditPlan(ev, e)` (stops propagation)
  - `Hapus` button → `deletePlanConfirm(ev)` (confirm modal)

### 3.3 Week view: compact action
- In week grid event items (timed/all-day), add small action menu or icons on hover
- Simpler: click event → day modal (existing), but user wants direct Edit/Hapus. Add context menu (right-click) or long-press → Edit/Hapus.

### 3.4 Lightbox component
- State: `lightbox = $state<{ photos: string[]; index: number; open: boolean } | null>(null)`
- Render at end of page (portal-style or fixed overlay)
- Card: 95vw/88dvh, image centered, thumbnails strip at bottom
- Prev/Next/ESC/click outside to close

## Phase 4: Frontend - Plan modal footer Hapus

### 4.1 State: `planDeleteConfirm = $state<{ open: boolean; planId: string | null }>({ open: false, planId: null })`

### 4.2 In plan modal footer (when `editingPlanId`):
- Left side: `<button type="button" class="btn-danger" onclick={() => planDeleteConfirm = { open: true, planId: editingPlanId }}>Hapus</button>`

### 4.3 Confirm modal (rendered near plan modal):
- "Hapus rencana ini?" + "Tindakan ini tidak bisa dibatalkan."
- Buttons: Batal (secondary), Hapus (danger)
- On confirm: `await api(\`/api/posts/${planId}\`, { method: 'DELETE' })` → `loadEvents()` → close all modals

## Phase 5: Access control verification
- Backend: `updatePost` and `deletePost` already check `existing.userId === userId || role === 'admin'` — confirmed
- Frontend: only show buttons when `ev.userId === currentUserId || currentUserRole === 'admin'`

## Phase 6: State sync verification
- After successful edit/delete: `await loadEvents()` already called
- Verify: calendar grid stars, day modal, sidebar all update

## Phase 7: Deploy & E2E
- `npm run build` → `docker cp build` + restart web
- Test create plan with photos → verify in day modal
- Test edit plan: remove existing photo, add new → verify
- Test delete plan from day modal & from edit modal
- Test other user cannot see Edit/Hapus
- Test admin can edit/delete any plan

---

## Checkpoint Commits
1. After Phase 1: `feat(api): merge photos on plan update with keepPhotoIndices`
2. After Phase 2: `feat(calendar): photo upload in plan modal (create & edit)`
3. After Phase 3: `feat(calendar): day modal photos + lightbox + edit/hapus actions`
4. After Phase 4: `feat(calendar): delete plan from edit modal footer`
5. Final: `fix/cleanup`