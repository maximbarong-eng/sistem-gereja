-- Skema inti multi-tenant untuk Sistem Informasi Gereja
-- Sumber: instruksi Gemini (chat 324b8f8c12e38309)
-- Aman dijalankan berulang. Tidak mengubah tabel public.churches yang sudah ada.

-- 1. Aktifkan ekstensi UUID jika belum ada
create extension if not exists "pgcrypto";

-- 2. Pastikan kolom id pada public.churches siap direferensikan
--    (public.churches sudah memiliki id uuid primary key)

-- 3. Tabel keanggotaan & peran user per gereja (untuk multi-tenant & RLS)
create table if not exists public.church_users (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'admin', 'sekretariat', 'bendahara', 'pelayan', 'member')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (church_id, user_id)
);

-- 4. Modul 1: Data Jemaat
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  full_name text not null,
  gender text check (gender in ('L', 'P')),
  birth_date date,
  phone text,
  email text,
  address text,
  rayon text,
  baptism_status text not null default 'belum' check (baptism_status in ('belum', 'sudah')),
  membership_status text not null default 'aktif' check (membership_status in ('aktif', 'pindah', 'meninggal', 'nonaktif')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Modul 2: Jadwal Ibadah & Warta
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null,
  category text not null default 'ibadah' check (category in ('ibadah', 'doa', 'komisi', 'warta')),
  event_date date not null,
  start_time time,
  end_time time,
  location text,
  speaker_or_leader text,
  notes text,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Modul 3: Administrasi Surat
create table if not exists public.letter_requests (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  letter_number text,
  letter_type text not null check (letter_type in ('baptis', 'sidi', 'nikah', 'keanggotaan', 'rekomendasi', 'lainnya')),
  applicant_name text not null,
  purpose text,
  status text not null default 'diajukan' check (status in ('diajukan', 'diproses', 'disetujui', 'ditolak', 'terbit')),
  issued_date date,
  created_at timestamptz not null default now()
);

-- 7. Modul 4: Persembahan
create table if not exists public.offerings (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  offering_date date not null default current_date,
  category text not null default 'persembahan_umum' check (category in ('persembahan_umum', 'perpuluhan', 'syukur', 'pembangunan', 'diakonia', 'lainnya')),
  amount numeric(14, 2) not null check (amount >= 0),
  payment_method text not null default 'tunai' check (payment_method in ('tunai', 'transfer', 'qris')),
  donor_name text,
  notes text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- 8. Index untuk performa query multi-tenant
create index if not exists idx_church_users_church_user on public.church_users(church_id, user_id);
create index if not exists idx_members_church_id on public.members(church_id);
create index if not exists idx_schedules_church_date on public.schedules(church_id, event_date);
create index if not exists idx_letter_requests_church_status on public.letter_requests(church_id, status);
create index if not exists idx_offerings_church_date on public.offerings(church_id, offering_date);
