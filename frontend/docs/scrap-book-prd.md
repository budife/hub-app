# Scrap Book Digital — PRD

**Status:** draft (planning → refactor)
**Owner:** hub-app (budfe)
**Target:** hub.budd.my.id/scrap-book (private, gate /login)
**Date:** 2026-11-19

---

## 1. Ringkasan

Digital scrapbook pribadi di dalam Hub App. Bukan sekadar galeri; bentuknya seperti **buku** — ada cover, daftar isi, halaman bernomor, lampauan, dan back cover. Pengguna menambah stempil perangko & foto, lalu dibaca ulang seperti buku.

---

## 2. Tujuan & Pengguna

**Tujuan**
- Menyimpan koleksi stempel & foto secara private (hanya user login).
- Membaca ulang koleksi seperti buku fisik: cover → isi → back cover.

**Pengguna**
- Owner (budd) + user yang diundang (private). Tidak publik.

---

## 3. Scope

### In scope
- Nav tab `Scrap Book Digital` di hub-app (/scrap-book).
- Halaman cover (judul + stempel + penulis).
- Daftar isi (daftar halaman).
- Halaman-halaman isi, setiap halaman bisa berisi stempel + foto, nomor halaman.
- Lampauan (back cover).
- Upload foto (client-side → tampil langsung; sinkronasi ke server jadi fitur berikutnya).
- Private: akses /scrap-book harus login.

### Out of scope (non-goal)
- Sinkronasi ke server / storage (fitur berikutnya, butuh /api/upload yang belum ada).
- Page turning animasi berat / turn.js.
- Multi-user co-edit / realtime.
- Public sharing / embed.

---

## 4. User flow

1. Login (bukan yet) → klik **Scrap Book Digital** di nav.
2. Lihat **cover** (judul + stempel + penulis).
3. Klik **Daftar Isi** (atau tombol prev/next) → pindah halaman.
4. Setiap halaman: tampilkan stempel + foto yang sudah ditambahkan.
5. Klik **+ Halaman Baru** → halaman kosong baru muncul.
6. **Upload Foto** / drop foto → ditambahkan sebagai stempel ke halaman aktif.
7. Klik **+ Stempel** dari koleksi perangko → ditambahkan ke halaman aktif.
8. Selesai → back cover otomatis.

---

## 5. Fitur & UI

### 5.1 Cover
- Judul "Scrap Book Digital".
- Stempel acuan (sticker estetik, tidak glass/gradient).
- Label penulis (akan diisi dari profile user nanti).

### 5.2 Daftar isi
- Daftar nomor halaman + judul halaman (placeholder).
- Klik nomor → lompat ke halaman.

### 5.3 Halaman isi
- Setiap halaman: kertas dengan garis grid (paper edge), nomor halaman, stamp & foto yang diletakkan.
- Stamps: teks label tebal (MYS/SGP/JPN/KHM/IDN/THA) + lubang kecil.
- Foto terupload: tampil seperti briged/photo di atas kertas.

### 5.4 Lampauan (back cover)
- Kalimat penutup, tombol "Mulai scrapbook" / "Baca ulang".

### 5.5 Navigasi
- Tombol Sebelumnya / Berikutnya (jika lebih dari 1 halaman).
- Indikator halaman: `halaman 1 / 3`.

---

## 6. Design system (minimal)

- Tidak ada gradient, glass, hover-pop, shadow besar, atau emoji-dekoratif.
- Hanya: border tipis, background netral, teks tebal/ringan, border-radius kecil, spacing rapi.
- Warna: neutrals + accent utama `#c9184a` (rose).
- Kertas: background kertas dengan garis grid halus.

---

## 7. Struktur data (local)

```text
pages: [
  { id, stamps: [ { label, color, img? } ] }
]
```
Non-persisted (client-side). Pada Fase selanjutnya, tersinkron ke server (/api/upload + DB) untuk survive reload.

---

## 8. Komponen yang diperlukan

- cover + toc + pages + back-cover (1 route, 1 layout sederhana).
- card-button house (halaman baru, prev/next, upload).
- stamp component (label + hole) + stamp image variant.
- page-number + page-indicator.

---

## 9. Temporal roadmap

| Tahap | Isi | Output |
|---|---|---|
| 1 | PRD + plan | file `.md` + plan |
| 2 | Refactor route | `/scrap-book` jadi book shell (cover/toc/pages/backcover) |
| 3 | Upload | dropzone/file input → stamp di halaman |
| 4 | Deploy + verify | curl + browser, tag release |

---

## 10. Kriteria penerimaan

- Nav `Scrap Book Digital` ada, link `/scrap-book`, redirect ke /login kalau belum login.
- Tidak ada rangkai "raksosa tombol/ata" — layout clean, list rows.
- Halaman tampil seperti buku: cover + daftar isi + halaman bernomor + back cover.
- Upload foto muncul sebagai stempel di halaman.
- Isi tetap private (tidak publik).

---

## 11. Risiko

- Upload belum sinkron ke server → reload browser lupa. (verifikasi: perlu /api/upload.)
- Tidak ada page-turn animation (keren, tapi berat + kontradiksi minimal). Solusi: navigasi nomor halaman + indikator.

---

## 12. File yang diubah

- `frontend/src/routes/+layout.svelte` — tambah link `Scrap Book Digital`.
- `frontend/src/routes/scrap-book/+page.svelte` — refactor ke book shell.
- `frontend/src/routes/scrap-book/+page.ts` — private guard (sudah ada, dipelihara).
- `frontend/src/routes/scrap-book/style.css` — ganti gaya book.
- `frontend/static/mini-projects/scrap-book` — dihapus (bukan miniproyek).
- `frontend/src/routes/mini-projects/+page.svelte` — hapus kartu scrap-book.
