# Scrap Book Digital — PRD

**Status:** implemented (in-memory, no persistence)
**Owner:** hub-app
**Route:** `/scrap-book` (flat route, gated by login)
**Date:** 2026-11-19 (original), 2026-12-16 (sync)

---

## 1. Ringkasan

Digital scrapbook pribadi di dalam Hub App. Bukan sekadar galeri; bentuknya seperti **buku** — ada cover, daftar isi, halaman bernomor, lampauan, dan back cover. Pengguna menambah stempil & foto, lalu dibaca ulang seperti buku.

**Implementasi aktual:** halaman & stempel tersimpan **hanya di memori ($state)**. Reload browser = hilang semua isi. Tidak ada localStorage/IndexedDB/Supabase sync.

---

## 2. Fitur Terimplementasi

| Fitur | Status |
|---|---|
| Navigasi buku (cover → halaman → back cover) | ✅ |
| Halaman dinamis (tambah/hapus, next/prev) | ✅ |
| Stempel negara otomatis (MYS, SGP, JPN, KHM, IDN, THA) | ✅ (unruled) |
| Upload foto → stempel (createObjectURL, in-memory) | ✅ |
| Overlay `.stamp-ruled` di foto | ✅ |
| Persistensi (localStorage / IndexedDB / Supabase) | ❌ **Belum** |

---

## 3. Data Model (memori)

```ts
type Stamp = { label: string; color: string; img: string | null };
type Page = { id: string; stamps: Stamp[] };
let pages = $state<Page[]>([{ id: 'page-1', stamps: [] }]);
```

`img` = `URL.createObjectURL(file)` — **tidak bertahan reload**.

---

## 4. Gap vs. Desain Awal

| Awal (draft) | Aktual |
|---|---|
| localStorage + auto-sync Supabase | ❌ Hanya memori |
| Scan folder Google Drive (YYYY/MMYY/Requestor - Campaign) | ❌ Tidak ada |
| Auth username + kode | ✅ Login gate via layout |
| public.html read-only | ❌ Tidak ada |
| Bulk actions | ❌ Tidak ada |

---

## 5. Next Steps (kalau mau dilanjutkan)

1. Tambah `localStorage` / `IndexedDB` persistence layer
2. Auto-sync ke Supabase (bucket stamps + metadata)
3. Backend endpoint untuk save/load scrap book per user
4. Export/Import JSON (backup manual)
5. Fix URL.createObjectURL → simpan base64 atau upload ke Supabase Storage