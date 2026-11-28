'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Cake,
  CalendarDays,
  ClipboardList,
  FileText,
  HandCoins,
  Home,
  Keyboard,
  LifeBuoy,
  LockKeyhole,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  Users,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import { CHURCH_ROLES, roleLabel } from '@/lib/permissions';
import { useChurch } from '@/context/ChurchContext';
import { Card, EmptyState, Field, PageHeader } from '@/components/ui';

type HelpModule = {
  title: string;
  description: string;
  href: string;
  address: string;
  keywords: string;
  icon: LucideIcon;
};

const roleDescriptions: Record<string, string> = {
  owner: 'Akses penuh gereja: profil, tim, seluruh modul, audit, dan ekspor. Owner/pendeta terakhir tidak bisa diturunkan, dinonaktifkan, atau dihapus.',
  pendeta: 'Pendeta/Gembala memiliki hak setara owner: mengelola tim, profil, surat, keuangan, audit, dan seluruh modul gereja.',
  admin: 'Pengurus Gereja: hampir sama dengan owner, termasuk mengelola tim, profil, surat, dan melihat log aktivitas.',
  sekretariat: 'Mengelola jemaat dan jadwal, serta mengajukan sampai menerbitkan surat. Tidak bisa menghapus data atau mengelola tim.',
  bendahara: 'Mencatat dan memverifikasi persembahan serta melihat rekap. Tidak bisa mengelola tim atau profil gereja.',
  pelayan: 'Menambah dan mengubah data jemaat serta jadwal. Tidak bisa menghapus data atau menerbitkan surat.',
  member: 'Jemaat hanya melihat informasi yang diizinkan dan memakai Live Chat. Tidak bisa mengubah data, mengajukan surat, atau mencatat persembahan.',
};

const shortcuts = [
  { keys: 'Enter', description: 'Kirim pesan pada halaman Live Chat.' },
  { keys: 'Shift + Enter', description: 'Pindah ke baris baru saat menulis pesan.' },
  { keys: 'Esc', description: 'Menutup modal atau dialog konfirmasi yang sedang terbuka.' },
  { keys: 'Tab', description: 'Berpindah ke kolom atau tombol berikutnya dalam form.' },
];

const addresses = [
  { path: '/login', description: 'Masuk dan menukar kode undangan.' },
  { path: '/daftar', description: 'Mendaftarkan gereja baru.' },
  { path: '/members', description: 'Data jemaat. Juga tersedia sebagai /jemaat.' },
  { path: '/letters', description: 'Administrasi surat. Juga tersedia sebagai /surat.' },
  { path: '/schedules', description: 'Jadwal ibadah. Juga tersedia sebagai /jadwal.' },
  { path: '/users', description: 'Pengguna dan tim. Juga tersedia sebagai /tim dan /pengguna.' },
  { path: '/settings', description: 'Pengaturan gereja. Juga tersedia sebagai /profil-gereja.' },
  { path: '/aktivitas', description: 'Log aktivitas internal untuk owner/pendeta/pengurus.' },
  { path: '/super-admin', description: 'Konsol platform untuk super admin.' },
];

const commonIssues = [
  'Data gereja kosong: pilih gereja aktif di dropdown bagian atas halaman.',
  'Tombol tambah/edit tidak muncul: minta pengurus menaikkan peran Anda lewat Pengguna & Tim.',
  'Belum terdaftar di gereja: masukkan kode undangan pada /login atau gunakan tombol Gabung gereja ini.',
  'Stempel tidak muncul saat cetak: unggah ulang oleh owner/pendeta/pengurus melalui Pengaturan.',
  'Nomor surat belum ada: ubah status surat menjadi Disetujui atau Terbit terlebih dahulu.',
  'Owner terakhir tidak bisa diubah: tetapkan owner lain sebelum menurunkan atau menghapusnya.',
  'Lupa kata sandi: gunakan tautan lupa kata sandi pada halaman /login.',
];

export default function BantuanPage() {
  const { activeChurch } = useChurch();
  const [query, setQuery] = useState('');

  const modules = useMemo<HelpModule[]>(() => [
    {
      title: 'Beranda',
      description: 'Ringkasan jemaat, jadwal, surat, dan persembahan gereja aktif.',
      href: '/',
      address: '/',
      keywords: 'dashboard ringkasan statistik',
      icon: Home,
    },
    {
      title: 'Data Jemaat',
      description: 'Nama, kontak, alamat, status baptisan, dan keanggotaan jemaat.',
      href: '/members',
      address: '/members',
      keywords: 'anggota jemaat anggota csv',
      icon: Users,
    },
    {
      title: 'Keluarga',
      description: 'Kepala keluarga dan anggota keluarga yang tercatat.',
      href: '/families',
      address: '/families',
      keywords: 'keluarga kepala keluarga',
      icon: Users,
    },
    {
      title: 'Administrasi Surat',
      description: 'Pengajuan, proses, persetujuan, nomor otomatis, dan cetak surat.',
      href: '/letters',
      address: '/letters',
      keywords: 'surat baptis nikah sidi rekomendasi domisili qr',
      icon: FileText,
    },
    {
      title: 'Jadwal & Kalender',
      description: 'Ibadah, kegiatan, dan penentuan jadwal yang dipublikasikan.',
      href: '/schedules',
      address: '/schedules',
      keywords: 'jadwal kalender ibadah',
      icon: CalendarDays,
    },
    {
      title: 'Warta',
      description: 'Warta gereja beserta informasi ibadah, persembahan, dan doa.',
      href: '/warta',
      address: '/warta',
      keywords: 'warta buletin mingguan',
      icon: BookOpen,
    },
    {
      title: 'Pengumuman',
      description: 'Informasi internal untuk seluruh anggota atau peran tertentu.',
      href: '/announcements',
      address: '/announcements',
      keywords: 'pengumuman info',
      icon: Bell,
    },
    {
      title: 'Ulang Tahun',
      description: 'Daftar ulang tahun jemaat dan pesan yang bisa disalin.',
      href: '/birthdays',
      address: '/birthdays',
      keywords: 'ulang tahun ucapan whatsapp',
      icon: Cake,
    },
    {
      title: 'Persembahan',
      description: 'Pencatatan, verifikasi, rekap, dan ekspor persembahan.',
      href: '/offerings',
      address: '/offerings',
      keywords: 'persembahan perpuluhan donasi transfer qris',
      icon: HandCoins,
    },
    {
      title: 'Inventaris',
      description: 'Aset gereja, kondisi, lokasi, dan pemeliharaan.',
      href: '/assets',
      address: '/assets',
      keywords: 'aset inventaris pemeliharaan',
      icon: Package,
    },
    {
      title: 'Live Chat',
      description: 'Percakapan realtime, grup/layanan, lampiran, dan penandaan dibaca.',
      href: '/chat',
      address: '/chat',
      keywords: 'chat pesan realtime lampiran',
      icon: MessageCircle,
    },
    {
      title: 'Laporan',
      description: 'Grafik dan rekap lintas modul sesuai peran Anda.',
      href: '/reports',
      address: '/reports',
      keywords: 'laporan grafik ekspor',
      icon: BarChart3,
    },
    {
      title: 'Pengguna & Tim',
      description: 'Kode undangan, peran, akses anggota, dan ekspor daftar tim.',
      href: '/users',
      address: '/users',
      keywords: 'tim pengguna peran akses invite',
      icon: UserCog,
    },
    {
      title: 'Pengaturan',
      description: 'Profil gereja, logo, stempel, QRIS, format surat, tema, dan keamanan akun.',
      href: '/settings',
      address: '/settings',
      keywords: 'pengaturan profil gereja tema logo qris stempel',
      icon: Building2,
    },
    {
      title: 'Log Aktivitas',
      description: 'Jejak perubahan data untuk owner/pendeta/pengurus gereja.',
      href: '/aktivitas',
      address: '/aktivitas',
      keywords: 'audit log aktivitas',
      icon: ClipboardList,
    },
    {
      title: 'Halaman Publik Gereja',
      description: activeChurch
        ? `Identitas dan jadwal terbit ${activeChurch.name} tanpa perlu login.`
        : 'Identitas dan jadwal terbit gereja tanpa perlu login.',
      href: activeChurch ? `/g/${activeChurch.slug}` : '/daftar',
      address: '/g/<slug>',
      keywords: 'publik website gereja slug',
      icon: Building2,
    },
    {
      title: 'Konsol Super Admin',
      description: 'Pantau tenant, admin platform, paket langganan, dan jejak platform.',
      href: '/super-admin',
      address: '/super-admin',
      keywords: 'platform tenant langganan superadmin',
      icon: ShieldCheck,
    },
  ], [activeChurch]);

  const filteredModules = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return modules;
    return modules.filter((module) =>
      `${module.title} ${module.description} ${module.address} ${module.keywords}`
        .toLowerCase()
        .includes(term),
    );
  }, [modules, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Bantuan"
        description="Ringkasan panduan penggunaan sistem: alur kerja, modul, peran, autosave, keamanan, dan alamat yang sering dipakai."
      />

      <Card title="Mulai dari sini" description="Alur singkat untuk gereja yang baru memakai aplikasi.">
        <ol className="grid gap-3 text-sm text-muted sm:grid-cols-2 lg:grid-cols-4">
          <li className="rounded-xl border border-line bg-surface p-3">
            <span className="font-bold text-navy">1. Daftar gereja</span>
            <p className="mt-1 text-xs">Buka /daftar lalu isi akun administrator dan identitas gereja.</p>
          </li>
          <li className="rounded-xl border border-line bg-surface p-3">
            <span className="font-bold text-navy">2. Masuk & pilih gereja</span>
            <p className="mt-1 text-xs">Gunakan /login, lalu pilih gereja aktif di dropdown header.</p>
          </li>
          <li className="rounded-xl border border-line bg-surface p-3">
            <span className="font-bold text-navy">3. Lengkapi pengaturan</span>
            <p className="mt-1 text-xs">Isi profil, rekening, QRIS, logo, stempel, dan format nomor surat.</p>
          </li>
          <li className="rounded-xl border border-line bg-surface p-3">
            <span className="font-bold text-navy">4. Tambah tim & data</span>
            <p className="mt-1 text-xs">Bagikan kode undangan, lalu isi jemaat, jadwal, surat, dan persembahan.</p>
          </li>
        </ol>
      </Card>

      <Card
        title="Cari modul"
        description="Pilih modul untuk membuka halaman yang bersangkutan."
      >
        <Field label="Kata kunci" hint="Cari berdasarkan nama modul, alamat, atau fungsinya.">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="app-input pl-9"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Misalnya: surat, qris, chat, peran"
              aria-label="Cari modul bantuan"
            />
          </div>
        </Field>

        {filteredModules.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={LifeBuoy}
              title="Modul tidak ditemukan"
              description="Coba kata kunci lain, misalnya nama halaman atau alamatnya."
              action={
                <button type="button" className="app-btn app-btn-primary" onClick={() => setQuery('')}>
                  Hapus pencarian
                </button>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredModules.map((module) => {
              const Icon = module.icon;
              return (
                <Link
                  key={module.title}
                  href={module.href}
                  className="app-card app-enter group flex flex-col gap-2 p-4 transition-colors hover:border-navy/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-xl bg-surface-muted p-2 text-navy">
                      <Icon className="h-4 w-4" />
                    </span>
                    <code className="text-[10px] text-muted">{module.address}</code>
                  </div>
                  <h3 className="text-sm font-bold group-hover:text-navy">{module.title}</h3>
                  <p className="text-xs text-muted">{module.description}</p>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      <Card
        title="Peran dan hak akses"
        description="Peran di tingkat gereja. Aturan yang sama dijalankan kembali oleh database melalui RLS."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-3 font-semibold">Peran</th>
                <th className="px-3 py-3 font-semibold">Apa yang bisa dilakukan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {CHURCH_ROLES.map((role) => (
                <tr key={role} className="align-top hover:bg-surface-muted/60">
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-navy">{roleLabel(role)}</td>
                  <td className="px-3 py-3 text-xs text-muted">
                    {roleDescriptions[role] ?? 'Ikuti aturan yang ditetapkan owner/pendeta/pengurus gereja.'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[11px] text-muted">
          Kode undangan selalu menambahkan akun sebagai Jemaat. Peran lain hanya bisa ditetapkan
          owner/pendeta/pengurus melalui halaman <Link href="/users" className="font-semibold text-navy underline">Pengguna &amp; Tim</Link>.
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Autosave dan draf" description="Perubahan yang belum disimpan tidak langsung hilang.">
          <ul className="space-y-3 text-sm text-muted">
            <li>
              <strong className="text-navy">Draf otomatis.</strong> Form tertentu menyimpan draf ke server
              setelah jeda singkat. Indikator menunjukkan menyimpan, tersimpan, gagal, atau offline.
            </li>
            <li>
              <strong className="text-navy">Ketika offline.</strong> Draf disimpan di perangkat dan status
              berubah menjadi Tersimpan offline. Draf disinkronkan saat jaringan kembali.
            </li>
            <li>
              <strong className="text-navy">Konflik draf.</strong> Jika draf server dan lokal berbeda, pilih
              Pakai draf server atau Pakai draf lokal sebelum melanjutkan.
            </li>
            <li>
              <strong className="text-navy">Simpan akhir.</strong> Autosave bukan pengganti tombol simpan
              eksplisit. Misalnya perubahan profil gereja baru masuk ke data resmi setelah menekan Simpan profil
              di halaman <Link href="/settings" className="font-semibold text-navy underline">Pengaturan</Link>.
            </li>
          </ul>
        </Card>

        <Card title="Keamanan dan privasi" description="Aturan yang dijalankan aplikasi dan database.">
          <ul className="space-y-3 text-sm text-muted">
            <li>
              <LockKeyhole className="mr-1 inline h-3.5 w-3.5 text-navy" />
              Data antargereja dipisahkan oleh RLS. Hanya anggota gereja aktif yang dapat melihat data tenant.
            </li>
            <li>
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-navy" />
              Hak akses mengikuti peran. Owner/pendeta/pengurus mengelola tim, profil, dan log aktivitas; jemaat hanya melihat informasi dan chat.
            </li>
            <li>
              <FileText className="mr-1 inline h-3.5 w-3.5 text-navy" />
              Stempel gereja dan lampiran chat berada di bucket privat. Tautan bertanda tangan berlaku sementara.
            </li>
            <li>
              <UserCog className="mr-1 inline h-3.5 w-3.5 text-navy" />
              Jangan bagikan akun login. Kode undangan boleh dibagikan, tetapi tetap jaga kerahasiaannya.
            </li>
            <li>
              <ClipboardList className="mr-1 inline h-3.5 w-3.5 text-navy" />
              Perubahan penting dicatat di log aktivitas untuk ditinjau owner/pendeta/pengurus.
            </li>
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Pintasan keyboard" description="Tombol yang benar-benar digunakan di aplikasi.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-3 font-semibold">Tombol</th>
                  <th className="px-3 py-3 font-semibold">Fungsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shortcuts.map((shortcut) => (
                  <tr key={shortcut.keys} className="hover:bg-surface-muted/60">
                    <td className="px-3 py-3">
                      <kbd className="rounded-lg border border-line bg-surface-muted px-2 py-1 text-[11px] font-semibold text-navy">
                        {shortcut.keys}
                      </kbd>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{shortcut.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
            <Keyboard className="h-3.5 w-3.5" />
            Tidak ada pintasan lain yang dijalankan selain yang tercantum di atas.
          </p>
        </Card>

        <Card title="Alamat penting" description="Alamat internal yang bisa dibuka langsung di browser.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-3 font-semibold">Alamat</th>
                  <th className="px-3 py-3 font-semibold">Kegunaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {addresses.map((address) => (
                  <tr key={address.path} className="hover:bg-surface-muted/60">
                    <td className="px-3 py-3">
                      <Link href={address.path} className="font-semibold text-navy underline">
                        {address.path}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{address.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="Masalah umum" description="Solusi cepat sebelum menghubungi owner/pendeta/pengurus gereja.">
        <ul className="grid gap-2 text-sm text-muted sm:grid-cols-2">
          {commonIssues.map((issue) => (
            <li key={issue} className="rounded-xl border border-line bg-surface px-3 py-2 text-xs">
              {issue}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">
          Bila masalah tetap terjadi, hubungi owner/pendeta/pengurus gereja. Untuk isu tingkat platform, hubungi super admin
          melalui kanal resmi instalasi Anda.
        </p>
      </Card>
    </div>
  );
}
