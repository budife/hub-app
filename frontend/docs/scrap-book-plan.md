# Scrap Book Digital — Refactor Plan

Target shape: **flat route** `/scrap-book` (bukan mini-project). Private. Book-like shell.

## 1. File akhir yang diharapkan

```
frontend/src/routes/+layout.svelte
   └── link: { href: '/scrap-book', label: 'Scrap Book Digital' }

frontend/src/routes/scrap-book/+page.svelte   (refactor seluruh isi)
frontend/src/routes/scrap-book/+page.ts       (private guard — pertahankan)
frontend/src/routes/scrap-book/style.css      (re-apply, gaya book)
frontend/static/mini-projects/scrap-book/     (hapus)
frontend/src/routes/mini-projects/+page.svelte (hapus kartu scrap-book)
```

## 2. Urutan kerja

| Langkah | Aksi | Selesai kalo |
|---|---|---|
| A | Tulis PRD (sudah: `docs/scrap-book-prd.md`) | file ada |
| B | Buat skeleton book: cover, toc, pages, back cover (Svelte 5 runes) | route render tanpa error, `npm run build` ok |
| C | Tambah book shell CSS (gaya buku, minimal, dark) | page terlihat rapi, tanpa gradien/glass |
| D | Tambah tombol +Halaman Baru, prev/next, page indicator | nav mengubah halaman |
| E | Tambah upload: dropzone/file input → stamp di halaman | file dipilih → tampil di halaman |
| F | Hapus miniproyek scrap-book + kartu index | folder statis + index card hilang |
| G | Build + deploy hub-web | curl `/` & `/scrap-book` terekam |

## 3. Checklist QA

- [ ] Nav label "Scrap Book Digital" muncul & live di hub.budd.my.id
- [ ] /scrap-book redirect ke /login kalau belum login
- [ ] Cover + Daftar Isi + halaman bernomor + back cover
- [ ] + Halaman Baru membuat halaman baru
- [ ] Upload foto → tampil di halaman sebagai stempel
- [ ] Koleksi stempel (MYS/SGP/JPN/KHM/IDN/THA) bisa ditambahkan
- [ ] Layout clean, tidak ada glass/gradient/ratings
- [ ] Build produksi sukses

## 4. Dependensi luar

- /api/upload (belum ada) → untuk upload yang disimpan ke server. Saat ini upload masih client-side (tampak di browser).

## 5. Bahaya / catatan

- Jangan tambah glass/gradient kembali (dari komplain sebelumnya "raksosa tombol"/"desain boros").
- Svelte 5 runes: `let x = $state()`, `$derived`, `on:click`, `bind:this`.
- `write_file` butuh dibaca dulu untuk file baru → baca dulu, baru tulis.
