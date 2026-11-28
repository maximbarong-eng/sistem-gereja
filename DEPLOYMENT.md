# Panduan Deployment, Keamanan & Monitoring

## 1. Supabase (sumber kebenaran data)

1. Jalankan seluruh migrasi di `supabase/migrations/` berurutan sampai
   `0025_cleanup_public_warta_test.sql` lewat **SQL Editor**. Semua migrasi idempoten.
2. Pastikan RLS aktif pada tabel: `churches`, `church_users`, `members`, `families`,
   `schedules`, `letter_requests`, `offerings`, `assets`, `warta`, `announcements`,
   `chat_threads`, `chat_participants`, `chat_messages`, `notifications`, `saved_drafts`,
   `audit_logs`, `platform_admins`, dan `platform_audit_logs`.
   `letter_sequences` dan `rate_limit_counters` **tidak boleh** diakses langsung oleh
   `anon`/`authenticated`; aksesnya hanya lewat RPC.
3. Verifikasi Storage:
   - `church-assets` **publik**, maks. 5 MB, PNG/JPG/WebP — logo & QRIS.
   - `church-private-assets` **privat** — stempel dan aset gereja sensitif.
   - `church-documents` **privat**, maks. 10 MB, PNG/JPG/WebP/PDF — bukti transfer,
     tanda tangan, lampiran chat.
   Path privat wajib berformat `<church_id>/<user_id>/...`. Policy hanya mengizinkan
   anggota gereja mengupload folder miliknya sendiri; staf dapat membaca file gereja.
4. Verifikasi Realtime: tabel `chat_messages`, `chat_participants`, `chat_threads`,
   `notifications`, dan `announcements` harus terdaftar di publikasi `supabase_realtime`.
5. Verifikasi ACL RPC:
   - `next_letter_number`, `log_audit`, `approve_letter`, RPC chat/notifikasi: `authenticated`.
   - `get_public_church_page`, `verify_letter_token`: `anon` + `authenticated`.
   - `check_login_rate_limit`, `record_login_failure`, `reset_login_rate_limit`:
     `anon` + `authenticated`.
   - RPC super admin hanya bisa dipanggil oleh akun di `platform_admins`.
   - Sejak `0020`, akun di `platform_admins` juga lolos helper `has_church_role`,
     `is_church_member`, `is_church_owner_like`, `is_church_admin_like`, dan
     `is_church_staff` untuk gereja mana pun, serta memiliki policy RLS
     `super_admin_full_access` pada tabel data aplikasi.
6. Jangan pernah menaruh `service_role` key di variabel `NEXT_PUBLIC_*`.

### Auth redirect

Di **Authentication → URL Configuration** (sudah diterapkan untuk deployment ini):

- **Site URL**: `https://sistem-gereja-9x37ouvoc-maximbarong-2868.vercel.app`
- **Redirect URLs**:
  - `http://localhost:3000/auth/callback` (tetap dipertahankan untuk pengembangan lokal)
  - `https://sistem-gereja-9x37ouvoc-maximbarong-2868.vercel.app/**`
  - Tambahkan `https://<domain-preview>.vercel.app/**` jika memakai preview deployment.

Template email:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/">
  Konfirmasi email
</a>
```

Untuk reset kata sandi, pakai `type=recovery`.

### Super Admin

Pada instalasi ini, satu-satunya Super Admin aktif adalah `kojohendra@gmail.com`,
dengan akses penuh data aplikasi lintas gereja. Super Admin tambahan
`maximbarong@gmail.com` sudah dinonaktifkan lewat migrasi `0021`. Untuk menambah super
admin lain, gunakan menu **Super Admin → Tambah super admin**, atau jalankan SQL berikut
di SQL Editor setelah akun yang dimaksud terdaftar:

```sql
insert into public.platform_admins (user_id, is_active, created_by)
select id, true, id from auth.users where lower(email) = lower('admin@domain-anda.com')
on conflict (user_id) do update set is_active = true;
```

Ganti email dengan akun Anda. Jangan menyimpan kredensial ini di repository.

Super admin tidak perlu bergabung sebagai anggota suatu gereja. Setelah login, pilih
gereja yang ingin dikelola lewat pilihan **Gereja aktif** di header; seluruh menu dan
data tenant akan terbuka dengan hak setara owner. Perubahan penting dicatat di
`platform_audit_logs`. Akses tetap tidak mencakup tabel internal `auth.*`, `storage.*`,
dan `rate_limit_counters`.

### Kondisi tenant saat ini

Gereja lama sudah dihapus permanen lewat `0022_clear_all_churches.sql`. Saat ini ada
satu tenant aktif, `GPdI Parakletos Engkuni Pasek` (kode `GRJ-001`, slug
`d-arakletos-ngkuni-asek`), dengan pemilik `cctvh519@gmail.com` sebagai owner.
Halaman `/daftar` tetap siap untuk pendaftaran tenant baru dengan akun lain.
Penghapusan gereja lama dicatat sebagai `platform.churches.cleared` di
`platform_audit_logs`.

Halaman `/daftar` kini membedakan dua kondisi:

- **Belum masuk:** akun baru dibuat lewat `signUp`. Jika `Confirm email` aktif, Supabase
  mengirim email konfirmasi hanya untuk alamat yang benar-benar baru. Jika email sudah
  terdaftar, aplikasi menampilkan pesan **“Email ini sudah terdaftar. Masuk dengan email
  tersebut...”** dan tidak mengklaim bahwa email konfirmasi telah dikirim.
- **Sudah masuk:** kolom email dikunci ke akun aktif, kolom kata sandi disembunyikan, dan
  profil gereja langsung disimpan lewat `register_church`. Tidak ada email konfirmasi
  karena akun sudah terverifikasi. Untuk memakai email lain, keluar lewat tombol yang
  tersedia di halaman tersebut.

URL redirect `http://localhost:3000/auth/callback` tetap dipertahankan untuk lokal.
Domain produksi sudah ditambahkan seperti pada bagian **Auth redirect** di atas.

## 2. Vercel

0. Repository sudah dibuat dan di-push: `https://github.com/maximbarong-eng/sistem-gereja`
   (public, branch `main`, commit awal `692094a`). File `.gitignore` memastikan
   `.env.local` tidak ikut ter-upload. Jangan pernah mem-commit kunci Supabase atau kata sandi.
1. Import project; framework terdeteksi sebagai Next.js 16.

### Deployment aktif

- **URL produksi**: https://sistem-gereja-9x37ouvoc-maximbarong-2868.vercel.app
- **Repository**: https://github.com/maximbarong-eng/sistem-gereja
- **Commit**: `692094a` — `Initial commit: sistem gereja multi-tenant`
- **Environment variables di Vercel**: `NEXT_PUBLIC_SUPABASE_URL` dan
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Production + Preview). `service_role` **tidak** dipakai.
- **Status verifikasi**: `/g/d-arakletos-ngkuni-asek` terbuka publik tanpa login;
  `/members` dialihkan ke `/login?next=%2Fmembers`.
2. Environment variables:

   | Nama | Nilai |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/public key Supabase |

3. Gunakan project Supabase berbeda untuk produksi dan development.
4. Deploy. `src/proxy.ts` menjaga rute internal. Rute publik: `/login`, `/daftar`,
   `/auth/callback`, `/g/<slug>`, `/verifikasi`, `/offline`, dan `/sw.js`.
5. PWA aktif di produksi (`public/sw.js` + `src/app/manifest.ts`). Service worker
   hanya menyimpan aset statik dan halaman offline; tidak menyimpan respons data Supabase.

### Jika hosting Anda cPanel / shared hosting

cPanel pada umumnya hanya menjalankan PHP dan tidak menyediakan proses Node.js yang
berjalan terus. Aplikasi ini memakai SSR, middleware `src/proxy.ts`, dan Supabase Auth,
sehingga **tidak bisa** hanya di-upload lewat File Manager.

Opsi yang disarankan:

1. Deploy frontend ke Vercel/Render/Railway (ada paket gratis), lalu gunakan cPanel
   hanya untuk mengelola DNS: arahkan `www` dengan CNAME ke domain deployment, atau
   arahkan nameserver domain ke provider deployment. HTTPS diaktifkan di provider.
2. Supabase tetap dikonfigurasi seperti Bagian 1, dengan **Site URL** dan **Redirect
   URLs** memakai domain akhir yang dipilih.

Jika cPanel Anda benar-benar memiliki menu **Setup Node.js App** / **Node.js Selector**
(biasanya CloudLinux), aplikasi ini masih mungkin dijalankan dengan Node.js 20+ dan perintah
`npm install && npm run build && npm start` pada port yang ditentukan panel. Opsi ini
lebih rumit dan perlu dukungan provider untuk proses long-running.

### Akses untuk semua orang

- Bisa dibuka tanpa login: `/g/<slug>` (profil gereja, jadwal terbit, dan warta yang
  sudah diterbitkan), `/login`, `/daftar`, `/verifikasi`, `/offline`, `/sw.js`, dan
  `manifest.webmanifest`.
- Halaman internal (`/`, `/members`, `/letters`, `/warta`, `/offerings`, dan lain-lain)
  sengaja dijaga `src/proxy.ts` dan RLS. Membukanya untuk umum akan membocorkan data
  jemaat, surat, dan persembahan antar tenant.
- Artinya: siapa pun yang mengetahui URL domain dapat melihat halaman publik gereja;
  untuk mengelola data tetap diperlukan akun dan peran yang sesuai.

## 3. Verifikasi setelah deploy

- [x] `/login` terbuka tanpa login; `/members` dialihkan ke `/login?next=%2Fmembers` (terverifikasi di URL produksi).
- [ ] Login berhasil; dashboard menampilkan data gereja aktif sesuai peran.
- [ ] Semua menu sidebar terbuka sesuai peran; menu Super Admin hanya untuk super admin.
- [ ] Super admin dapat memindah gereja aktif ke tenant lain dan membuka/mengubah
      data tenant tersebut tanpa menjadi anggota gereja; perubahan muncul di audit platform.
- [ ] Mode terang/gelap berfungsi dan tersimpan setelah refresh.
- [ ] Autosave menampilkan status Menyimpan/Tersimpan; draf kembali setelah refresh.
- [ ] Saat offline, draf tersimpan di IndexedDB dan sinkron saat online.
- [ ] Tambah/edit jemaat, keluarga, aset, warta, pengumuman, dan jadwal berfungsi.
- [ ] Impor/ekspor Excel dan PDF menghasilkan file yang Valid.
- [ ] Surat dapat disetujui pendeta, QR terbuka di `/verifikasi?token=...`.
- [ ] Bukti transfer/stempel/tanda tangan tidak bisa diakses tanpa izin.
- [ ] Live chat menerima pesan realtime di dua tab yang berbeda.
- [ ] Notifikasi muncul dan bisa ditandai dibaca.
- [x] `/g/d-arakletos-ngkuni-asek` publik menampilkan identitas, jadwal terbit, dan warta
      published; draf tidak tampil; slug salah menampilkan 404.
- [ ] Pembatasan login: setelah beberapa kali gagal, tombol login menampilkan pesan tunggu.
- [ ] `manifest.webmanifest` dan `/sw.js` dapat diakses tanpa login.

## 4. Backup & pemulihan

- Aktifkan **Point-in-Time Recovery (PITR)** pada paket Supabase produksi.
- Ekspor skema + data penting sebelum migrasi besar, meski migrasi idempoten.
- Ekspor Excel dari `/members`, `/offerings`, `/reports`, dan `/assets` sebagai
  cadangan operasional oleh peran yang diizinkan.
- Lakukan uji restore ke project staging secara berkala.
- Simpan catatan waktu deploy, rotasi key, dan perubahan RLS.

Integrasi WhatsApp API, payment gateway, dan penjadwalan backup eksternal memerlukan
kredensial yang belum tersedia. Variabel placeholder ada di `.env.example`; jangan
mengaktifkan fitur yang belum dikonfigurasi.

## 5. Monitoring & insiden

- Pantau **Logs → Postgres/API/Auth** di Supabase untuk error RLS/RPC.
- Pantau **Runtime Logs** di Vercel untuk error `proxy` dan route handler auth.
- Cek `audit_logs` serta `platform_audit_logs` secara berkala.
- Jika ada perubahan skema, buat migrasi baru bernomor setelah `0025`, jalankan di
  Supabase lebih dulu, lalu deploy frontend.
- Untuk memutar kunci anon/URL Supabase, perbarui environment Vercel dan restart deploy.
