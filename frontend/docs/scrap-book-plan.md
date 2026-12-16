# Scrap Book Digital — Refactor Plan (COMPLETED)

**Status:** done. Route is live at `/scrap-book`. This file is kept only as a record.

## What shipped

```
frontend/src/routes/+layout.svelte            → nav link "Scrap Book Digital"
frontend/src/routes/scrap-book/+page.svelte   → book shell (cover, toc, pages, back cover), 461 lines
frontend/src/routes/mini-projects/+page.ts    → redirect to /feed (mini-project cards gone)
```

Steps A–G from the original plan are all complete.

## Plan vs. reality

| Planned | Actual |
|---|---|
| `scrap-book/+page.ts` private guard | Not needed — `/scrap-book` is in `staticTopLevel` and the layout gates auth for all non-public routes |
| `scrap-book/style.css` separate file | Styles live in the component `<style>` block instead |
| `/api/upload` for server-side persistence | Never built. Stamps live in `$state` only — reload loses everything |

## Known gap

No persistence. Photos are `URL.createObjectURL(file)` blobs. See `scrap-book-prd.md` §5 for the next steps.

## Notes to keep

- Do not re-introduce glass/gradient styling (past complaint: "raksosa tombol" / "desain boros").
- Svelte 5 runes: `$state`, `$derived`; `on:click`, `bind:this`.
- Country stamps (MYS/SGP/JPN/KHM/IDN/THA) stay **unruled**; uploaded photos get the `.stamp-ruled` overlay.
