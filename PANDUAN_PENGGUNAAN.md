# Panduan Penggunaan Sistem Informasi Gereja Terintegrasi

Dokumen ini ditujukan untuk **pengurus, staf, dan jemaat** yang memakai aplikasi ini.
Tidak perlu paham pemrograman untuk mengikuti panduan ini.

---

## 1. Sekilas aplikasi ini

Aplikasi ini adalah **sistem administrasi gereja berbasis web** yang bisa dipakai oleh
**banyak gereja sekaligus** dalam satu instalasi. Setiap gereja disebut **tenant**.

Data antargereja **terpisah otomatis**. Saat Anda membuka aplikasi, Anda memilih satu
gereja aktif di bagian atas halaman. Semua data yang Anda lihat dan ubah hanya milik
gereja yang dipilih itu. Gereja lain tidak bisa melihatnya.

Aplikasi ini mengelola:

- Data jemaat, keluarga, dan ulang tahun
- Jadwal ibadah, kalender, dan warta mingguan
- Pengumuman dan notifikasi
- Administrasi surat + verifikasi QR
- Persembahan digital dengan bukti transfer
- Inventaris aset dan pemeliharaan
- Live chat dan laporan
- Pengguna/tim, pengaturan gereja, dan super admin
- Log aktivitas dan halaman publik gereja

---

## 2. Cara kerja singkat

```text
Anda membuka aplikasi di browser
        ↓
Aplikasi memeriksa status login
        ↓
Anda memilih gereja aktif
        ↓
Aplikasi menampilkan data sesuai gereja itu dan peran Anda
        ↓
Setiap perubahan disimpan otomatis sebagai draf, lalu ke database
        ↓
Sistem mencatat jejak aktivitas untuk owner/pendeta/pengurus
```

Komponen utamanya:

| Bagian | Fungsi sederhana |
| --- | --- |
| **Aplikasi web** | Tampilan yang Anda gunakan di browser, bisa dipasang sebagai PWA |
| **Supabase Auth** | Mengelola akun, login, kata sandi, dan pembatasan percobaan login |
| **Supabase Database** | Menyimpan seluruh data gereja dengan aturan akses per gereja |
| **Supabase Storage** | Menyimpan logo, QRIS, stempel, bukti transfer, tanda tangan, lampiran chat |
| **Supabase Realtime** | Mengirim pesan chat dan notifikasi tanpa perlu refresh |
| **Aturan akses (RLS)** | Memastikan data satu gereja tidak bisa dilihat gereja lain |

---

## 3. Mendaftarkan gereja baru

Lakukan ini **sekali** saat gereja pertama kali memakai aplikasi.

1. Buka halaman **`/daftar`** atau klik tombol **Daftar gereja** di kanan atas.
2. Isi **Akun administrator**:
   - Nama administrator
   - Email login
   - Kata sandi (minimal 6 karakter)
   - Konfirmasi kata sandi
3. Isi **Identitas gereja**:
   - Nama gereja (wajib)
   - Denominasi, nomor registrasi, tahun berdiri
   - Nama pendeta/pimpinan
   - Telepon dan email gereja
   - Jumlah jemaat
   - Alamat, kota, provinsi, kode pos
   - Format nomor surat
   - Visi dan misi
4. Isi **Kontak & langganan**:
   - Nama kontak, telepon kontak, paket langganan
5. Isi **Data pembayaran & identitas visual** bila tersedia:
   - Nama bank, nomor rekening, atas nama rekening
   - URL QRIS, URL logo, URL stempel
6. Klik **Daftarkan gereja**.

Setelah pendaftaran berhasil:

- Akun Anda menjadi **owner** gereja tersebut.
- Sistem membuat **kode gereja** otomatis dengan format `GRJ-###`.
- Sistem membuat **slug** otomatis dari nama gereja, misalnya
  `Gereja Contoh` menjadi `gereja-contoh`.
- Sistem membuat **kode undangan** yang bisa dibagikan kepada pengurus/jemaat.

> Jika aktivasi email diperlukan, buka email konfirmasi terlebih dahulu, lalu masuk
> ke aplikasi untuk menyelesaikan profil gereja.

---

## 4. Masuk, memilih gereja, dan tampilan umum

### 4.1 Login

1. Buka halaman **`/login`**.
2. Masukkan email dan kata sandi.
3. Klik **Masuk**.

Jika beberapa kali login gagal pada perangkat yang sama, aplikasi akan meminta Anda
menunggu beberapa saat. Ini pembatasan keamanan agar akun tidak mudah ditebak.

### 4.2 Memilih gereja aktif

Di bagian atas halaman ada dropdown **Gereja aktif**.

- Pilih gereja yang ingin Anda kelola.
- Semua halaman akan menampilkan data gereja yang dipilih.
- Di menu profil Anda terlihat peran Anda di gereja tersebut.

### 4.3 Bergabung dengan kode undangan

Jika akun Anda belum terdaftar di gereja yang dipilih:

1. Minta **kode undangan** dari owner/pendeta/pengurus gereja.
2. Buka **`/login`** saat sudah login, lalu masukkan kode undangan pada bagian
   **Gabung dengan kode undangan**, atau gunakan form **Gabung gereja ini** di sidebar.
3. Klik **Gabung**.

Kode undangan **selalu** menambahkan Anda sebagai **jemaat (`member`)**. Peran lain
hanya bisa ditetapkan oleh owner/pendeta/pengurus melalui menu **Pengguna & Tim**;
khusus peran owner hanya dapat ditetapkan oleh owner/pendeta.

### 4.4 Tampilan dan navigasi

- **Sidebar** berisi 15 menu utama dan dapat dibuka/tutup di layar kecil.
- **Kolom cari menu** di bagian atas membantu menemukan halaman dengan cepat.
- **Tombol bulan/matahari** mengganti tema terang/gelap; pilihan Anda tersimpan.
- **Lonceng notifikasi** menampilkan notifikasi terbaru; klik **Tandai dibaca** untuk menandai semuanya.
- **Toast** muncul di kanan bawah sebagai konfirmasi berhasil/gagal.

---

## 5. Peran dan hak akses

| Peran | Apa yang bisa dilakukan |
| --- | --- |
| **Super Admin** | Mengelola platform dan **seluruh data aplikasi lintas gereja**: tenant, admin platform, paket, audit, serta data jemaat/surat/jadwal/warta/persembahan/aset gereja mana pun. Tidak perlu menjadi anggota gereja yang dikelola. |
| **Owner / Pendeta-Gembala (`owner` / `pendeta`)** | Hak penuh setara owner: profil, tim, semua modul, ekspor, audit, dan persetujuan surat. Owner/pendeta terakhir tidak bisa diturunkan atau dihapus. |
| **Pengurus Gereja (`admin`)** | Akses penuh data gereja: profil, tim, semua modul, ekspor, audit. Tidak dapat menetapkan role owner. |
| **Sekretariat** | Mengelola jemaat/jadwal, mengajukan dan memproses surat. Tidak bisa menghapus data atau mengelola tim. |
| **Bendahara** | Mencatat dan memverifikasi persembahan serta melihat laporan keuangan. Tidak bisa mengelola tim atau profil gereja. |
| **Pelayan** | Menambah dan mengubah data jemaat, keluarga, dan jadwal. Tidak bisa menghapus dan menerbitkan surat. |
| **Jemaat (`member`)** | Hanya melihat informasi yang diizinkan dan memakai Live Chat. Tidak bisa mengajukan surat, mencatat persembahan, atau mengubah data gereja. |

Ringkasan aturan penting:

| Kegiatan | Yang boleh |
| --- | --- |
| Tambah/ubah jemaat, keluarga, jadwal | owner, pendeta, pengurus, sekretariat, pelayan |
| Hapus/arsipkan data | owner, pendeta, pengurus |
| Ajukan surat | staf gereja (bukan jemaat) |
| Setujui/terbitkan surat | owner, pendeta, pengurus, sekretariat |
| Catat & verifikasi persembahan | owner, pendeta, pengurus, bendahara |
| Lihat nominal persembahan orang lain | owner, pendeta, pengurus, bendahara, dan role laporan tertentu |
| Kelola tim & profil gereja | owner, pendeta, pengurus |
| Kelola platform & data lintas gereja | Super Admin |
| Lihat log aktivitas gereja | owner, pendeta, pengurus |
| Lihat portal publik | siapa saja, tanpa login |

---

## 6. Penjelasan setiap halaman

### 6.1 Beranda `/`

Menampilkan statistik dari data nyata: jumlah jemaat, keluarga, surat, persembahan
terverifikasi, grafik ringan 6 bulan terakhir, pengumuman terbaru, jadwal terdekat,
dan ulang tahun bulan ini. Jemaat tidak melihat nominal persembahan atau log audit.

---

### 6.2 Data Jemaat `/members` (alias `/jemaat`)

**Fungsi:** mengelola data anggota jemaat.

Data yang bisa dicatat antara lain nama lengkap, nomor induk, jenis kelamin,
tempat/tanggal lahir, status pernikahan, pekerjaan, telepon, email, alamat, rayon,
sektor, kelompok sel, tanggal bergabung, status baptisan, status keanggotaan,
nama pasangan/orang tua, kelompok pelayanan, catatan, dan foto.

**Yang bisa dilakukan:**

- Cari berdasarkan nama dan filter berdasarkan status/rayon.
- Tambah atau edit jemaat; draf tersimpan otomatis saat Anda mengetik.
- Unggah foto jemaat ke penyimpanan privat gereja.
- Lihat riwayat perubahan data (khusus staf yang berhak).
- Arsipkan/hapus data dengan konfirmasi (hapus bersifat *soft delete*, data tidak hilang permanen).
- Impor dari Excel dengan template, ekspor ke Excel, ekspor PDF, dan unduh kartu anggota.

---

### 6.3 Keluarga `/families`

**Fungsi:** mengelola data kartu keluarga dan kepala keluarga jemaat.

Yang bisa dicatat: nama keluarga, nomor kartu keluarga, kepala keluarga (dipilih dari
data jemaat), rayon, alamat, telepon, dan catatan. Daftar anggota keluarga dihitung
dari data jemaat yang terhubung ke keluarga tersebut. Tersedia ekspor Excel/PDF dan
pengarsipan dengan konfirmasi.

---

### 6.4 Ulang Tahun `/birthdays`

**Fungsi:** melihat jemaat yang berulang tahun pada bulan ini/minggu ini.

- Filter berdasarkan periode dan rayon.
- Tombol **Ucapan WhatsApp** membuka WhatsApp dengan pesan ucapan yang sudah terisi
  (hanya muncul jika nomor telepon tersedia). Pengiriman otomatis belum dikonfigurasi,
  jadi Anda tetap menekan kirim di WhatsApp.
- Tombol **Salin ucapan** menyalin teks ke papan klip.
- Ekspor daftar ke Excel.

---

### 6.5 Administrasi Surat `/letters` (alias `/surat`)

**Fungsi:** mengelola pengajuan dan penerbitan surat gereja.

Jenis surat yang tersedia: baptis, nikah, penyerahan anak, rekomendasi, dan beberapa
jenis lain (sidi, keanggotaan, domisili, pindah anggota, kunjungan, lainnya).

**Alur surat:**

1. Staf gereja (owner/pendeta/pengurus/sekretariat/bendahara/pelayan) mengajukan
   surat melalui form **Ajukan surat**. Jemaat tidak mengajukan surat; cukup
   menyampaikan kebutuhan kepada staf gereja. Detail berbeda mengikuti jenis surat
   (misalnya baptis meminta nama orang tua; nikah meminta nama pasangan).
2. Status awal adalah **Draf** atau **Diajukan**.
3. Sekretariat/pengurus memproses pengajuan.
4. Owner/pendeta/pengurus/sekretariat menyetujui surat dengan mengisi **nama
   penandatangan** dan, bila tersedia, mengunggah **tanda tangan digital**.
5. Sistem membuat **nomor surat otomatis** dan **kode QR verifikasi**.
6. Klik **Cetak/Unduh PDF** untuk mendapat surat resmi lengkap dengan QR.

**Nomor surat otomatis**

Format diatur di **Pengaturan**, misalnya:

```text
{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}
```

Contoh hasil: `001/BAPTIS/GRJ-XXX/XI/2026`.

| Token | Arti |
| --- | --- |
| `{SEQ}` | Nomor urut surat |
| `{TYPE}` | Jenis surat |
| `{CODE}` | Kode gereja |
| `{ROMAN_MONTH}` | Bulan Romawi |
| `{MONTH}` | Bulan angka |
| `{YEAR}` | Tahun |
| `{SHORT_YEAR}` | Tahun dua digit |

Nomor dibuat **atomik** di database, sehingga dua pengurus yang menekan tombol
bersamaan tidak akan mendapat nomor yang sama.

**Verifikasi QR `/verifikasi?token=...`**

Halaman ini bisa dibuka **siapa saja tanpa login**. Tamu yang menerima surat bisa
memindai QR untuk memastikan surat tersebut benar-benar diterbitkan gereja Anda.
Yang ditampilkan hanyalah informasi terbatas: nama gereja, nomor surat, jenis surat,
nama pemohon, tanggal terbit, status, dan nama penandatangan.

**Stempel dan tanda tangan**

Stempel serta tanda tangan disimpan di **bucket privat**. Saat surat dicetak,
aplikasi membuat **tautan bertanda tangan yang berlaku 1 jam**. File tersebut tidak
bisa diakses langsung dari luar.

---

### 6.6 Warta `/warta`

**Fungsi:** menyusun warta mingguan/bulanan gereja.

Yang bisa diisi: judul edisi, tanggal terbit, informasi ibadah, persembahan, jadwal,
kegiatan, poin doa, pengumuman, dan gambar. Draf tersimpan otomatis. Warta bisa
diterbitkan (`published`) atau disimpan sebagai draf, dicetak ke PDF, diekspor ke Excel,
dan diarsipkan dengan konfirmasi.

---

### 6.7 Pengumuman `/announcements`

**Fungsi:** menyebarkan informasi singkat kepada pengurus/jemaat.

Yang bisa diatur: judul, isi, audiens (peran yang dituju), tanggal berakhir, status
terbit, dan **sematkan di atas** (`pin`). Saat diterbitkan, sistem dapat mengirim
notifikasi kepada peran yang dituju. Daftar pengumuman dapat difilter dan diarsipkan.

---

### 6.8 Jadwal & Kalender `/schedules` (alias `/jadwal`)

**Fungsi:** mengelola jadwal ibadah dan kegiatan gereja.

Data yang dicatat antara lain judul, kategori (ibadah Minggu, doa, pemuda/remaja,
 Sekolah Minggu, Perjamuan Kudus, baptisan, pernikahan, KKR, komisi, warta, dll.),
tanggal, jam mulai/selesai, lokasi, pimpinan/pembicara, catatan, dan status publikasi.

Tersedia **tampilan kalender bulanan** dan daftar jadwal, filter kategori/bulan,
ekspor Excel/PDF, serta pengarsipan dengan konfirmasi. Jadwal yang dipublikasikan
juga tampil di halaman publik gereja.

---

### 6.9 Persembahan `/offerings` (alias `/persembahan`)

**Fungsi:** mencatat persembahan digital dan bukti transfer.

**Yang bisa dilakukan:**

- Catat persembahan: tanggal, kategori, metode bayar, nominal, nama pemberi (atau anonim), catatan.
- Unggah **bukti transfer** ke penyimpanan privat; bukti dibuka lewat tautan sementara.
- Lihat ringkasan: total terverifikasi, total menunggu, jumlah transaksi.
- Verifikasi atau tolak persembahan oleh owner/pendeta/pengurus/bendahara.
- Filter tanggal/kategori/status dan ekspor Excel/PDF.

**Privasi nominal:** jemaat hanya melihat persembahan miliknya dan ringkasan agregat.
Nominal persembahan pihak lain tidak ditampilkan kepada yang tidak berhak.

Jika rekening/QRIS belum diisi, aplikasi akan mengingatkan agar **Pengaturan** dilengkapi
terlebih dahulu. Konfirmasi pembayaran saat ini dilakukan manual oleh bendahara;
integrasi payment gateway belum dikonfigurasi.

---

### 6.10 Inventaris `/assets`

**Fungsi:** mengelola aset dan barang milik gereja.

Yang bisa dicatat: kode aset (unik per gereja), nama, kategori, jumlah, kondisi
(baik/rusak/perbaikan/hilang), lokasi, penanggung jawab, tanggal dan harga pembelian,
foto, serta catatan. Setiap aset memiliki **riwayat pemeliharaan** berisi tanggal,
deskripsi, biaya, dan pelaksana. Tersedia ekspor Excel/PDF dan pengarsipan.

---

### 6.11 Live Chat `/chat`

**Fungsi:** berkomunikasi secara realtime dengan pengurus/jemaat lain.

- Buat percakapan pribadi, grup, atau layanan — tersedia untuk semua anggota gereja.
- Pilih peserta dari daftar anggota gereja; grup dan layanan otomatis
  mengikutsertakan owner/pendeta/pengurus aktif.
- Kirim pesan dan lampiran; pesan langsung muncul di peserta lain tanpa refresh.
- Pesan otomatis ditandai sudah dibaca saat percakapan dibuka.
- Lampiran disimpan privat dan dibuka lewat tautan sementara.

---

### 6.12 Laporan `/reports`

**Fungsi:** menyajikan ringkasan lintas modul dengan filter periode.

Laporan yang tersedia: jemaat (status/rayon), surat (jenis/status/bulan), persembahan
(kategori/bulan), aset (kondisi/nilai), warta, dan pengumuman. Grafik batang ringan
membantu membaca tren. Tersedia ekspor Excel dan PDF.

Nominal persembahan hanya ditampilkan kepada peran yang berhak.

---

### 6.13 Pengguna & Tim `/users` (alias `/tim`, `/pengguna`)

**Fungsi:** mengelola akun dan peran di gereja.

**Yang bisa dilakukan owner/pendeta/pengurus:**

- Melihat dan menyalin **kode undangan** gereja.
- Menambah anggota tim dengan email akun yang sudah terdaftar.
- Mengubah peran, termasuk **pendeta**.
- Menonaktifkan/mengaktifkan akses.
- Menghapus anggota dari tim gereja (dengan konfirmasi).
- Ekspor daftar tim ke Excel.

**Aturan keamanan tim:**

- Kode undangan **selalu** menghasilkan peran `member`.
- Owner terakhir tidak bisa diturunkan, dinonaktifkan, atau dihapus.
- Anda tidak bisa menonaktifkan akun sendiri.

---

### 6.14 Pengaturan `/settings` (alias `/profil-gereja`)

**Fungsi:** mengelola identitas dan preferensi gereja.

Yang diatur di sini:

- Nama, denominasi, nomor registrasi, tahun berdiri
- Pendeta/pimpinan, telepon, email, alamat, kota, provinsi, kode pos
- Visi dan misi, kontak, dan paket langganan
- Rekening bank dan QRIS
- Format nomor surat
- Logo, stempel, dan gambar QRIS
- Kode undangan gereja
- Tema terang/gelap dan informasi keamanan akun

**Siapa yang bisa mengubah:** hanya **owner** dan **admin** untuk data gereja.

| Aset | Lokasi | Keterangan |
| --- | --- | --- |
| Logo | Bucket publik | Dipakai pada kop surat dan portal publik |
| Stempel | Bucket privat | Hanya muncul sebagai signed URL saat cetak surat |
| QRIS | Bucket publik | Dipakai pada halaman persembahan |

Ukuran maksimal setiap gambar adalah **5 MB** dengan format PNG, JPG, atau WebP.
Pengaturan WhatsApp, payment gateway, dan backup eksternal memerlukan konfigurasi
terpisah; halaman ini hanya menampilkan keterangannya, bukan tombol yang belum berfungsi.

---

### 6.15 Super Admin `/super-admin`

Menu ini hanya muncul untuk akun **Super Admin**. Jika Anda bukan super admin, halaman
menampilkan pesan akses ditolak.

Yang bisa dilakukan:

- Melihat statistik platform (jumlah gereja, pengguna, dan data agregat).
- Mengaktifkan/menonaktifkan tenant gereja.
- Menambah atau menonaktifkan Super Admin lain berdasarkan email.
- Melihat paket langganan.
- Melihat log audit platform.
- Mengelola data tenant mana pun: pilih gereja aktif di header, lalu buka menu
  Data Jemaat, Administrasi Surat, Jadwal, Warta, Pengumuman, Persembahan, Aset,
  Pengguna & Tim, dan Pengaturan Gereja seperti owner gereja tersebut.
- Perubahan data penting oleh super admin tercatat di log audit platform.

---

### 6.16 Log Aktivitas `/aktivitas`

**Fungsi:** melihat jejak perubahan data, hanya untuk **owner/pendeta/pengurus**.

Yang tercatat antara lain penambahan/perubahan jemaat, pengajuan dan penerbitan surat,
persembahan, perubahan tim, perubahan profil, warta, dan pengumuman. Informasi yang
ditampilkan: waktu, aktivitas, jenis data, pelaku, dan keterangan. Detail perubahan
bisa dibuka dalam dialog, dan daftar dapat diekspor ke Excel.

---

### 6.17 Bantuan `/bantuan`

Berisi ringkasan singkat fungsi tiap modul, penjelasan peran, autosave, dan keamanan,
serta tautan internal ke halaman terkait.

---

### 6.18 Halaman Publik Gereja `/g/<slug>`

**Fungsi:** memberi informasi gereja kepada masyarakat umum **tanpa perlu login**.

Contoh: `/g/gereja-contoh-pusat`.

Yang ditampilkan: nama gereja, denominasi, kode gereja, pimpinan, tahun berdiri,
alamat, telepon, email, visi dan misi, serta jadwal yang sudah **dipublikasikan**.

Yang **tidak** ditampilkan: data jemaat, surat, persembahan, stempel, dan log aktivitas.

Slug bisa dilihat/dicari melalui form **Lihat halaman publik gereja** di halaman `/daftar`.

---

## 7. Autosave, offline, dan PWA

Aplikasi menyimpan draf secara otomatis saat Anda mengetik pada formulir jemaat, surat,
warta, pengumuman, dan persembahan.

Indikator di bagian atas formulir menunjukkan keadaan draf:

| Indikator | Arti |
| --- | --- |
| **Belum ada perubahan** | Formulir masih kosong/baru dibuka |
| **Menyimpan...** | Draf sedang dikirim ke server |
| **Tersimpan pukul ...** | Draf berhasil tersimpan |
| **Gagal menyimpan** | Koneksi/server bermasalah; draf tetap disimpan di perangkat |
| **Tersimpan offline** | Perangkat sedang offline; draf akan disinkronkan saat online |
| **Ada draf bertabrakan** | Draf perangkat dan server berbeda; pilih versi yang dipakai |

Penulisan menunggu sekitar 1 detik setelah Anda berhenti mengetik (*debounce*), jadi
tidak perlu menekan tombol simpan terus-menerus. Saat jaringan kembali, draf offline
tersinkron otomatis. Tombol **Simpan** tetap dipakai untuk menyimpan data akhir ke
tabel resmi (misalnya setelah data jemaat lengkap).

Aplikasi bisa **dipasang sebagai PWA** dari browser (menu *Install App* / *Add to Home
Screen*). Saat offline, halaman cadangan `/offline` muncul, tetapi draf yang Anda ketik
tetap aman.

---

## 8. Excel dan PDF

- **Excel/XLSX** dipakai untuk impor jemaat (unduh template lebih dulu), ekspor jemaat,
  keluarga, surat, warta, persembahan, aset, laporan, dan audit.
- **PDF** dipakai untuk surat resmi, kartu anggota, daftar jemaat, dan laporan.
- **Kartu anggota** berisi identitas jemaat dan kode gereja; bisa dicetak langsung.

File diunduh ke komputer Anda. Tetap simpan dan bagikan sesuai kebijakan privasi gereja.

---

## 9. Alur kerja harian yang disarankan

### Untuk pengurus baru

1. Pastikan pengaturan gereja lengkap: identitas, kontak, rekening, QRIS, logo, stempel.
2. Atur format nomor surat sesuai kebiasaan gereja.
3. Tambahkan pengurus lain lewat **Pengguna & Tim**, termasuk pendeta.
4. Bagikan kode undangan kepada jemaat/pengurus yang perlu mengakses aplikasi.
5. Input data jemaat dan keluarga.
6. Buat jadwal ibadah dan warta, lalu publikasikan yang boleh dilihat publik.

### Untuk sekretariat

1. Terima pengajuan surat dari jemaat.
2. Periksa kelengkapan data pemohon.
3. Proses, lalu minta persetujuan pendeta/admin.
4. Cetak surat dengan nomor, QR, dan tanda tangan yang sah.

### Untuk pendeta

1. Tinjau surat yang menunggu persetujuan.
2. Isi nama penandatangan dan unggah tanda tangan digital bila tersedia.
3. Setujui surat; sistem akan menerbitkan nomor dan QR otomatis.

### Untuk bendahara

1. Catat persembahan yang masuk dan unggah bukti transfer.
2. Cocokkan dengan rekening/QRIS gereja.
3. Tandai persembahan sudah **Terverifikasi**.
4. Ekspor rekap Excel/PDF saat dibutuhkan.

### Untuk owner/pendeta/pengurus

1. Pantau **Log Aktivitas** secara berkala.
2. Periksa peran tim, terutama setelah ada pergantian pengurus.
3. Pantau laporan dan pastikan aset/inventaris tetap terbaru.
4. Gunakan ekspor Excel sebagai cadangan operasional.

### Untuk jemaat

1. Masuk dengan akun yang diberikan pengurus.
2. Lihat data yang diizinkan sesuai peran Anda.
3. Ajukan surat melalui menu **Administrasi Surat**.
4. Pantau status pengajuan surat Anda dan balas chat dari anggota gereja lain.

---

## 10. Istilah yang sering muncul

| Istilah | Arti sederhana |
| --- | --- |
| **Tenant** | Satu gereja/pelanggan dalam aplikasi |
| **Gereja aktif** | Gereja yang sedang Anda lihat di dropdown header |
| **Role/peran** | Hak akses akun Anda, misalnya admin atau member |
| **Kode gereja** | Kode otomatis dengan format `GRJ-###` |
| **Slug** | Alamat publik gereja, seperti `gereja-contoh-pusat` |
| **Kode undangan** | Kode untuk bergabung sebagai member |
| **RLS** | Aturan database yang memisahkan data antargereja |
| **Signed URL** | Tautan sementara untuk melihat file privat |
| **Soft delete** | Mengarsipkan data, bukan menghapusnya permanen |
| **Autosave/draf** | Penyimpanan otomatis saat Anda mengetik |
| **XLSX** | Format Excel modern yang bisa dibuka di Excel/Google Sheets |

---

## 11. Keamanan dan privasi

- Data setiap gereja **terpisah** dan hanya bisa dilihat oleh anggota gereja itu.
- Kata sandi dikelola oleh sistem autentikasi; jangan bagikan akun login.
- Kode undangan boleh dibagikan, tetapi tetap jaga kerahasiaannya.
- Login dibatasi jumlah percobaan gagal per perangkat untuk mencegah serangan tebakan.
- Stempel, tanda tangan, bukti transfer, foto jemaat, dan lampiran chat disimpan privat
  dan hanya dibuka lewat tautan sementara oleh yang berhak.
- Halaman publik sengaja dibatasi hanya pada identitas dan jadwal.
- Nominal persembahan orang lain tidak ditampilkan kepada jemaat biasa.
- Setiap perubahan penting dicatat di **Log Aktivitas** untuk owner/pendeta/pengurus.

---

## 12. Masalah umum dan solusinya

| Masalah | Penyebab umum | Solusi |
| --- | --- | --- |
| Data gereja kosong/tidak muncul | Gereja aktif belum dipilih | Pilih gereja di dropdown **Gereja aktif** |
| Tombol tambah/edit tidak ada | Peran Anda hanya `member` | Minta pengurus menaikkan peran lewat **Pengguna & Tim** |
| Pesan “Anda belum terdaftar di gereja ini” | Akun belum bergabung | Masukkan kode undangan di `/login` atau klik **Gabung gereja ini** |
| `/super-admin` tidak bisa dibuka | Bukan Super Admin | Hubungi administrator platform |
| `/aktivitas` tidak bisa dibuka | Bukan owner/pendeta/pengurus | Hubungi owner/pendeta/pengurus gereja |
| Stempel tidak muncul saat cetak | Stempel belum diunggah atau bukan pengurus berhak | Unggah ulang di **Pengaturan** oleh owner/pendeta/pengurus |
| Nomor surat tidak muncul | Surat belum disetujui/diterbitkan | Minta pendeta/pengurus menyetujui surat terlebih dahulu |
| QR surat tidak valid | Token salah/surat belum terbit | Periksa kembali QR dan status surat di `/letters` |
| Tidak bisa mengubah peran owner/pendeta terakhir | Aturan perlindungan owner | Tetapkan owner/pendeta lain terlebih dahulu |
| Draf tidak kembali setelah refresh | Perangkat offline/indexedDB penuh | Periksa indikator draf; sinkron saat online, laporkan ke pengurus bila tetap gagal |
| Bukti transfer tidak bisa dibuka | File privat/tautan kedaluwarsa | Minta pemilik membuka ulang dari halaman persembahan |
| Lupa kata sandi | — | Gunakan tautan lupa kata sandi di halaman `/login` |
| Halaman publik 404 | Slug salah atau gereja tidak aktif | Periksa slug di form **Lihat halaman publik gereja** |

---

## 13. Pertanyaan yang sering diajukan

**1. Apakah satu akun bisa mengelola beberapa gereja?**
Ya. Jika akun Anda terdaftar di beberapa gereja, gunakan dropdown **Gereja aktif**
untuk berpindah. Data tidak tercampur.

**2. Apakah jemaat bisa melihat data jemaat lain?**
Anggota gereja bisa melihat data sesuai aturan peran. Peran `member` bersifat hanya
baca dan tidak bisa mengubah data gereja.

**3. Apakah kode undangan bisa memberi peran admin?**
Tidak. Kode undangan selalu memberi peran `member`. Peran lain ditetapkan manual
oleh owner/pendeta/pengurus di menu **Pengguna & Tim**.

**4. Apakah nomor surat bisa sama?**
Tidak. Nomor surat dibuat oleh database dengan mekanisme penguncian, sehingga aman
walau beberapa admin mengerjakan surat bersamaan.

**5. Apakah halaman publik menampilkan data jemaat?**
Tidak. Halaman publik hanya menampilkan identitas gereja dan jadwal yang dipublikasikan.

**6. Apakah stempel bisa dilihat sembarangan?**
Tidak. Stempel disimpan privat dan hanya dibuka sebagai tautan sementara saat
mencetak surat oleh pihak yang berhak.

**7. Apakah ekspor Excel aman?**
Ya. File diunduh langsung ke komputer Anda. Tetap simpan dan bagikan sesuai kebijakan
privasi gereja.

**8. Apakah pesan ucapan ulang tahun dikirim otomatis?**
Belum. Aplikasi menyiapkan pesan dan membuka WhatsApp; Anda yang menekan kirim.

**9. Apakah pembayaran persembahan diverifikasi otomatis?**
Belum. Bendahara memeriksa bukti transfer dan menandai statusnya manual.

---

## 14. Ringkasan singkat

```text
Daftar gereja → Login → Pilih gereja aktif
      → Lengkapi pengaturan → Tambah tim & pendeta → Bagikan kode undangan
      → Input jemaat & keluarga → Buat jadwal, warta, pengumuman
      → Kelola surat & persembahan → Inventaris & chat
      → Lihat laporan → Pantau log aktivitas → Publikasikan halaman gereja
```

Jika ada hal yang belum jelas, hubungi **owner/pendeta/pengurus** gereja Anda, karena
mereka yang mengelola akun, peran, dan pengaturan aplikasi di tingkat gereja.
