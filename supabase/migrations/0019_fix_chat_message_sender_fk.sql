-- 0019 — Perbaiki FK pengirim pesan chat.
--
-- Skema lama mengarahkan chat_messages.sender_id ke public.user_profiles.
-- Tabel profil legacy tidak berisi semua akun auth, sehingga anggota gereja
-- yang valid bisa gagal mengirim pesan dengan error 23503. Kolom ini menyimpan
-- auth.uid(), jadi FK yang benar adalah ke auth.users.

alter table public.chat_messages
  drop constraint if exists chat_messages_sender_id_fkey;

alter table public.chat_messages
  add constraint chat_messages_sender_id_fkey
  foreign key (sender_id) references auth.users(id) on delete cascade;
