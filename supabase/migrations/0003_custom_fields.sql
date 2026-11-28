-- Field tambahan hasil konfirmasi user (sebelum modul frontend dibangun)
-- Jalankan SETELAH 0001_multi_tenant_schema.sql dan 0002_rls_tenant_policies.sql

-- 1. Data Jemaat: identitas, wilayah, dan status tambahan
alter table public.members
  add column if not exists member_number text,
  add column if not exists place_of_birth text,
  add column if not exists marital_status text not null default 'belum_menikah'
    check (marital_status in ('belum_menikah', 'menikah', 'duda', 'janda')),
  add column if not exists occupation text,
  add column if not exists join_date date,
  add column if not exists sector text,
  add column if not exists cell_group text;

-- Nomor induk jemaat wajib unik di dalam satu gereja (NULL diperbolehkan)
create unique index if not exists idx_members_church_member_number
  on public.members (church_id, member_number)
  where member_number is not null;

-- 2. Administrasi Surat: jenis surat tambahan & audit ringan
-- Hapus check lama pada letter_type apa pun namanya, lalu pasang yang baru.
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.letter_requests'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%letter_type%'
  loop
    execute format('alter table public.letter_requests drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.letter_requests
  add constraint letter_requests_letter_type_check
  check (letter_type in (
    'baptis', 'sidi', 'nikah', 'keanggotaan', 'rekomendasi',
    'domisili', 'pindah_anggota', 'kunjungan', 'lainnya'
  ));

alter table public.letter_requests
  add column if not exists requested_date date,
  add column if not exists issued_by uuid references auth.users(id) on delete set null;
