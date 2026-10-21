# Recent Changes

Format: `Tanggal | Versi | Apa yang diganti`.

Tambahkan perubahan terbaru di baris paling atas. Setiap commit wajib menambahkan atau memperbarui satu baris pada tabel ini dalam commit yang sama.

| Tanggal | Versi | Apa yang diganti |
|---|---|---|
| 2026-09-14 | v0.0.42 | Memperbaiki `updateListFab` dengan mengembalikan initializer Recent Changes, load changelog, refresh, dan Load More yang aman. |
| 2026-09-14 | v0.0.41 | Menyamakan day-card Today dan login modal dengan theme premium Calendar: accent stabil, glass surface, focus state, spacing, dan shadow yang konsisten. |
| 2026-09-14 | v0.0.40 | Membuat day-card Today premium dengan accent stabil tanpa glow/bounce, serta menyamakan login modal dengan theme modal utama. |
| 2026-09-14 | v0.0.39 | Mempertahankan style lama Calendar dan menyesuaikan surface Map/Timeline agar mengikuti glass, border, shadow, radius, dan spacing Calendar. |
| 2026-09-14 | v0.0.38 | Menyamakan theme token dan UI/UX Calendar, Map, Timeline, panel, card, event, radius, border, shadow, typography, dan surface agar konsisten. |
| 2026-09-14 | v0.0.37 | Memperbaiki formatter tanggal moment lama agar fallback ke `date_key` dan tidak lagi menampilkan `NaN undefined NaN`. |
| 2026-09-14 | v0.0.36 | Mendesain ulang editor toolbar menjadi compact premium dengan grouping visual, control pill, swatch warna, action icons, dan toggle visibility yang lebih rapi. |
| 2026-09-14 | v0.0.35 | Membuat Settings modal lebih premium dan compact dengan spacing, icon, tombol, dan layout mobile yang lebih rapi. |
| 2026-09-14 | v0.0.34 | Memperhalus modal-content menjadi premium dengan glass surface, border halus, spacing rapi, shadow terkontrol, dark mode, dan animasi masuk yang tenang. |
| 2026-09-14 | v0.0.33 | Membuat modal-content premium dengan glass surface, border halus, shadow terkontrol, spacing bersih, dark mode, dan animasi masuk yang restrained. |
| 2026-09-14 | v0.0.32 | Memperbaiki visibility Public/Locked dengan toggle gembok, menjaga visibility saat update moment, menyesuaikan RLS dengan kolom legacy `deleted_at`, memperbaiki sinkronisasi session sebelum Special Day, memperhalus hover Settings, dan membuat focus ring/border/glow premium serta aksesibel. |
| 2026-09-14 | v0.0.31 | Menyamakan focus ring, focus border, focus outline, dan focus glow menjadi state premium yang tipis, lembut, dan tetap aksesibel. |
| 2026-09-14 | v0.0.30 | Mengubah selector visibility menjadi satu tombol toggle gembok terbuka untuk Public dan gembok tertutup untuk Locked/login required, dengan event click langsung dan cache terbaru. |
| 2026-09-14 | v0.0.29 | Menetapkan visibility moment default Public dengan opsi Locked/login required, mempertahankan lock saat edit/pin, dan memperjelas selector serta policy akses public/member. |
| 2026-09-14 | v0.0.28 | Memperhalus hover Settings dengan highlight border, inset glow, dan shadow lembut tanpa efek naik atau scale berlebihan. |
| 2026-09-14 | v0.0.27 | Menormalkan animasi hover agar standar dan subtle, menghilangkan efek scale/shadow berlebihan pada kalender, special date, anniversary, dan tombol. |
| 2026-09-14 | v0.0.26 | Rincian lengkap sesi: memindahkan login/session/logout/register/forgot-password/reset-password/change-password ke Supabase Auth; menambahkan mapping `public.profiles` untuk `budd` dan `ecaaa`; menambahkan approval user `pending/approved/rejected`; menghapus kebutuhan invite code; menambahkan panel Manage Users khusus admin; menambahkan approve/reject, ubah role admin/member, dan disable/enable tanpa menghapus user atau moments; memindahkan moments CRUD ke Supabase; menambahkan trigger profile otomatis; menyiapkan SQL RLS dan Storage; menambahkan ID kompatibel untuk moments legacy; memperbaiki cache-busting frontend; menambahkan upload signature validation, rate limit login/upload, safe upload filename, dan persistent upload volume; menambahkan forgot-password token/migration SMTP; menyamakan layout Calendar/Map/Timeline; standardisasi Font Awesome; menambahkan Recent Changes dengan pagination Load More per 10; menambahkan local preview, seed admin lokal, SQL migration, dan dokumentasi AGENTS/MEMORY/README. |
| 2026-09-14 | v0.0.25 | Migrasi bertahap ke Supabase Auth/Database/Storage, approval user admin dengan role dan disable/enable, perbaikan layout, security hardening, upload, forgot password, dan dokumentasi deployment. |
| 2026-06-27 | v0.0.24 | Menambahkan selector visibility public/member pada post. |
| 2026-06-27 | v0.0.23 | Memindahkan alur moments utama ke Posts API. |
| 2026-06-27 | v0.0.22 | Mengimplementasikan Posts API dengan visibility public/member. |
| 2026-06-26 | v0.0.21 | Menghubungkan UI ganti password ke backend API. |
| 2026-06-25 | v0.0.20 | Menambahkan endpoint ganti password. |
| 2026-06-24 | v0.0.19 | Menghapus placeholder register yang tersisa. |
| 2026-06-24 | v0.0.18 | Menambahkan UI invite management dan registration. |
| 2026-06-24 | v0.0.17 | Menambahkan alur registrasi menggunakan invite code. |
| 2026-06-24 | v0.0.16 | Memindahkan autentikasi frontend ke backend JWT. |
| 2026-06-23 | v0.0.15 | Mengimplementasikan auth phase 1. |
| 2026-06-23 | v0.0.14 | Menambahkan container Nginx untuk frontend. |
| 2026-06-23 | v0.0.13 | Memperbaiki networking Compose production. |
| 2026-06-23 | v0.0.12 | Menambahkan database init dan setup Compose lokal. |
| 2026-06-23 | v0.0.11 | Menambahkan scaffold backend buca dan dokumentasi proyek. |
| 2026-06-23 | v0.0.10 | Menambahkan scaffold backend dan merapikan struktur proyek. |
| 2026-06-23 | v0.0.09 | Commit awal proyek buca. |
| 2026-04-03 | v0.0.08 | Pembaruan proyek. |
| 2026-04-02 | v0.0.07 | Pembaruan proyek. |
| 2026-04-02 | v0.0.06 | Pembaruan proyek. |
| 2026-03-31 | v0.0.05 | Inisialisasi proyek. |
| 2026-03-31 | v0.0.04 | Inisialisasi proyek. |
| 2026-03-28 | v0.0.03 | Pembaruan proyek. |
| 2026-03-27 | v0.0.02 | Pembaruan proyek. |
| 2026-03-26 | v0.0.01 | Commit awal. |
