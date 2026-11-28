# Sistem Informasi Gereja Terintegrasi

Aplikasi web **multi-tenant** untuk mengelola banyak gereja dalam satu platform. Data
diisolasi per gereja (`church_id`) dengan **Row Level Security** Supabase, dilengkapi
autentikasi, peran, autosave offline, ekspor/impor Excel, PDF, QR, PWA, live chat,
inventaris, warta, laporan, dan audit.

## Akses online

Aplikasi sudah deploy di Vercel:
**https://sistem-gereja-9x37ouvoc-maximbarong-2868.vercel.app**

- **Bisa dibuka siapa pun tanpa login:** `/g/d-arakletos-ngkuni-asek` — profil gereja,
  jadwal terbit, dan warta yang sudah diterbitkan.
- **Wajib login:** dashboard dan semua menu internal (`/members`, `/letters`, `/warta`,
  `/offerings`, dll.). Halaman publik sengaja tidak menampilkan data jemaat, surat, atau
  persembahan.
- Repository: https://github.com/maximbarong-eng/sistem-gereja

## Modul utama

| Rute | Fungsi |
| --- | --- |
| `/` | Dashboard statistik & grafik ringan sesuai peran |
| `/members` | Database jemaat lengkap, foto, keluarga, Excel/PDF, kartu anggota (alias `/jemaat`) |
| `/families` | Keluarga jemaat dan kepala keluarga |
| `/birthdays` | Ulang tahun & ucapan WhatsApp |
| `/letters` | Surat baptis/nikah/penyerahan anak/rekomendasi, PDF, QR, approval pendeta (alias `/surat`) |
| `/verifikasi` | Verifikasi QR surat oleh publik |
| `/warta` | Warta mingguan dengan draf/publish & PDF |
| `/announcements` | Pengumuman dengan audiens dan notifikasi |
| `/schedules` | Jadwal & kalender ibadah (alias `/jadwal`) |
| `/offerings` | Persembahan digital, bukti transfer, privasi nominal (alias `/persembahan`) |
| `/assets` | Inventaris aset & pemeliharaan |
| `/chat` | Live chat realtime |
| `/reports` | Laporan jemaat, surat, persembahan, aset |
| `/users` | Pengguna, tim, peran, kode undangan (alias `/tim`, `/pengguna`) |
| `/settings` | Profil gereja, aset visual, format surat, keamanan (alias `/profil-gereja`) |
| `/super-admin` | Konsol platform: tenant, admin, paket, audit |
| `/aktivitas` | Audit log gereja (owner/pendeta/pengurus) |
| `/bantuan` | Panduan penggunaan singkat |
| `/g/[slug]` | Halaman publik gereja |
| `/offline` | Halaman cadangan saat koneksi terputus |

## Peran

- **Super Admin** — akses penuh platform **dan data aplikasi lintas tenant**: bisa
  melihat, menambah, mengubah, dan menghapus data gereja mana pun tanpa harus menjadi
  anggota gereja tersebut. Hak ini berasal dari tabel `platform_admins`.
- **Owner / Pendeta-Gembala** — `owner` / `pendeta`, hak penuh setara owner.
- **Pengurus Gereja** — `admin`, mengelola seluruh data gereja (kecuali penetapan owner).
- **Jemaat** — `member`, hanya melihat informasi yang diizinkan dan memakai Live Chat.
- Peran pendukung tetap tersedia: `sekretariat`, `bendahara`, `pelayan`.

Kode undangan selalu menetapkan `member`. Peran lain ditetapkan owner/pendeta/pengurus
lewat menu **Pengguna & Tim**.

## Fitur utama

- Multi-tenant dengan RLS; semua query pengguna dibatasi oleh `church_id`.
- RBAC di UI dan database; RPC `security definer` dengan ACL yang dibatasi.
- Autosave draf: debounce, indikator Menyimpan/Tersimpan/Gagal/Offline, IndexedDB,
  sinkronisasi ke `saved_drafts`, dan penanganan konflik lokal/server.
- Excel: impor/ekspor jemaat dan template; PDF: surat, laporan, kartu anggota.
- Nomor surat atomik via `next_letter_number` dan QR verifikasi via `verify_letter_token`.
- Bukti transfer, stempel, tanda tangan, dan lampiran chat berada di bucket privat
  dengan signed URL; tidak ada file sensitif di bucket publik.
- Live chat dan notifikasi memakai Supabase Realtime.
- Tema terang/gelap, sidebar responsif, skeleton, empty state, toast, dialog konfirmasi.
- PWA: manifest, service worker, halaman offline, dan draf tetap tersimpan saat offline.
- Header keamanan: `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- Pembatasan percobaan login per perangkat+email lewat RPC `0015`.

## Panduan

- [PANDUAN_PENGGUNAAN.md](./PANDUAN_PENGGUNAAN.md) — panduan pengurus & jemaat.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — deployment, migrasi, backup, verifikasi.

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local
# isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

Buka http://localhost:3000. Pastikan migrasi database sudah dijalankan lebih dulu.

## Database

Jalankan file di `supabase/migrations/` berurutan (`0001` sampai `0025`) lewat
Supabase SQL Editor. Migrasi ditulis idempoten sehingga aman dijalankan ulang.

Migrasi penting:

- `0011_atomic_letter_number.sql` — urutan nomor surat atomik.
- `0012_audit_log.sql` — `audit_logs` + RPC `log_audit`.
- `0013_private_stamp_and_public_page.sql` — bucket privat stempel & halaman publik.
- `0014_platform_roles_and_modules.sql` — peran platform/pendeta, modul lanjutan,
  RPC chat/notifikasi/persetujuan surat, bucket `church-documents`, realtime.
- `0015_login_rate_limit.sql` — pembatasan percobaan login tambahan.
- `0016_fix_offering_donor_fk.sql` — FK `offerings.donor_user_id` ke `auth.users`
  agar pencatatan persembahan tidak gagal dengan error `23503`.
- `0017_role_model_pendeta_owner.sql` — Pendeta/Gembala setara owner,
  Pengurus Gereja = admin, Jemaat read-only (hanya info & chat), policy Live Chat
  diperketat agar pesan hanya masuk ke thread yang diikuti.
- `0018_chat_all_users.sql` — daftar peserta chat untuk semua anggota gereja,
  semua peran boleh membuat percakapan pribadi/grup/layanan, Realtime dipastikan aktif.
- `0019_fix_chat_message_sender_fk.sql` — FK `chat_messages.sender_id` ke `auth.users`
  agar semua akun gereja bisa mengirim pesan tanpa error `23503`.
- `0020_superadmin_full_data_access.sql` — Super Admin lolos semua helper peran gereja,
  mendapat policy RLS penuh pada data tenant, dapat mengubah pengaturan platform, dan
  setiap perubahan data penting dicatat ke `platform_audit_logs`. Tidak membuka tabel
  internal `auth.*`, `storage.*`, atau `rate_limit_counters`.
- `0021_deactivate_secondary_superadmin.sql` — menonaktifkan Super Admin tambahan
  `maximbarong@gmail.com`; satu-satunya Super Admin aktif adalah `kojohendra@gmail.com`.
- `0022_clear_all_churches.sql` — menghapus permanen seluruh gereja beserta data
  turunannya untuk memberi ruang pendaftaran tenant baru. Tidak menghapus akun Auth
  maupun Super Admin.
- `0023_cleanup_test_warta.sql` — membersihkan warta uji hasil reproduksi fitur
  simpan/publikasi beserta jejak auditnya. Tidak menyentuh warta gereja lainnya.
- `0024_public_warta.sql` — menambahkan warta berstatus published ke RPC
  `get_public_church_page` sehingga tampil di halaman publik `/g/[slug]`; draf dan
  metadata internal tetap tersembunyi.
- `0025_cleanup_public_warta_test.sql` — membersihkan warta uji hasil verifikasi
  portal publik beserta jejak auditnya.

> Endpoint sementara `/api/sql/[file]` sudah dihapus. SQL dijalankan lewat Supabase SQL Editor.

## Deploy

Lihat [DEPLOYMENT.md](./DEPLOYMENT.md) untuk Vercel, redirect Supabase Auth, storage,
realtime, dan backup/PITR.
