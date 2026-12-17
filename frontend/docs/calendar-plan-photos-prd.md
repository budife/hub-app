# PRD: Calendar Plan Photo Upload + Edit/Delete in Calendar View

## Problem
- Plans (rencana) in Calendar lack photo attachment support
- Edit/Hapus actions only available in Planning Mode → users forced to switch modes
- Day modal (Calendar View) shows plan details but no actions

## Goals
1. **Photo upload in plan modal** (create & edit): multi-upload, preview thumbnails, remove before save
2. **Photo display in day modal / Day / Week views**: thumbnails, click → lightbox
3. **Edit & Hapus buttons in Calendar View day modal & Day/Week views** for user's own plans
4. **Hapus button in Edit Rencana modal footer** with confirmation
4. **State sync**: after edit/delete, calendar updates without refresh
5. **Access control**: only owner or admin can edit/delete; backend validates ownership

## Acceptance Criteria
- [ ] Plan modal: Foto section below Jadwal Kegiatan, drag-drop/click to upload, preview grid, X to remove
- [ ] Create plan with photos → saved, visible in day modal
- [ ] Edit plan: existing photos shown as thumbnails with X, can add more, save preserves kept photos
- [ ] Day modal (Calendar View): each plan shows photo thumbnails (mini collage), click → lightbox
- [ ] Day/Week view event items: photo indicator, click opens day modal (or lightbox directly?)
- [ ] Day modal plan items: Edit & Hapus buttons (owner/admin only)
- [ ] Week view plan items: Edit & Hapus (or context menu)
- [ ] Edit Rencana modal footer: red Hapus button (left), confirmation modal → DELETE
- [ ] After edit/delete: calendar grid, day modal, sidebar stars all update immediately
- [ ] Backend: PUT/DELETE /api/posts/:id enforce ownership (userId match or admin)

## Out of Scope
- Photo reordering (keep upload order)
- Photo captions
- Bulk delete multiple plans

## Tech Notes
- Reuse existing photo upload flow: FormData `photos` field (File) → controller `saveUploadedFiles` → disk paths
- `momentPhotosRef` rewrites stored paths to `/api/posts/:id/photos/:index` cached URLs
- Plan create already uses `api('/api/posts')` multipart; add `photos` field
- Plan edit needs merge: `keepPhotoIndices` + new `photos` Files
- Lightbox: simple inline component in calendar page (prev/next, close, keyboard)
- Delete confirmation: custom modal (not `confirm()`)

---

# Implementation Plan

## Phase 1: Backend - Photo merge on update
1. Modify `posts.controller.ts` `update()`:
   - Parse `keepPhotoIndices` from body (comma-separated string)
   - Fetch existing post, filter `photos` by keepIndices
   - Process new `photos` field (Files/data URLs) → save via `saveUploadedFiles`
   - Combine: `combinedPhotos = [...keptExisting, ...newPhotoPaths]`
   - Pass to `updatePost`

## Phase 2: Frontend - Plan modal photo upload
1. Add `photos` state to `planForm` (array of `{ kind: 'existing', ref, index, keep }` | `{ kind: 'new', file, preview, blobUrl }`)
2. `openPlanModal`: reset `photos: []`
3. `openEditPlan`: populate from `ev.photos` (refs) as `kind: 'existing'` with `keep: true`
4. UI section "Foto" below schedule: file input (hidden), clickable upload area, preview grid, X per thumbnail (sets `keep: false` or removes `new`)
5. `submitPlan`: build FormData with `keepPhotoIndices` + `photos` (new Files)

## Phase 3: Frontend - Day modal & views
1. Day modal: add photo thumbnails for plan items (render `ev.photos.slice(0,3)` as mini grid), click → open lightbox
2. Day modal: add Edit & Hapus buttons for plan items where `ev.isPlan && (ev.userId === currentUserId || currentUserRole === 'admin')`
3. Week view: add photo indicator + Edit/Hapus (compact)
4. Lightbox component in calendar page: state `{ photos: string[], index: number }`, render full image + thumbnails strip, keyboard nav

## Phase 4: Frontend - Edit Rencana footer Hapus
1. Add `planDeleteConfirm` state + modal
2. In plan modal footer (when editing): red `Hapus` button (left) → opens confirm modal
3. Confirm → `DELETE /api/posts/:id` via `api()` → `loadEvents()` → close modals

## Phase 5: Testing & Deploy
1. Build, deploy, E2E test create/edit/delete with photos
2. Verify access control (other user cannot edit/delete)
3. Verify state sync across views