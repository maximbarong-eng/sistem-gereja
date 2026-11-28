-- 0016 — Perbaiki FK donor persembahan.
--
-- Skema lama mengarahkan offerings.donor_user_id ke public.user_profiles.
-- Tabel profil legacy tidak berisi semua akun auth, sehingga akun yang valid
-- bisa gagal mencatat persembahan dengan error 23503. Like audit_logs, kolom
-- ini menyimpan auth.uid(), jadi FK yang benar adalah ke auth.users.

alter table public.offerings
  drop constraint if exists offerings_donor_user_id_fkey;

alter table public.offerings
  add constraint offerings_donor_user_id_fkey
  foreign key (donor_user_id) references auth.users(id) on delete set null;
