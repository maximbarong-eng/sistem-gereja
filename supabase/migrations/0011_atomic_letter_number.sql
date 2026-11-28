-- Penomoran surat atomik di database.
-- Jalankan SETELAH 0010_church_assets_storage.sql. Aman dijalankan berulang.

-- 1. Urutan nomor surat per gereja per tahun, dikunci saat pemakaian.
create table if not exists public.letter_sequences (
  church_id uuid not null references public.churches(id) on delete cascade,
  year integer not null check (year between 1900 and 9999),
  next_seq integer not null default 1 check (next_seq > 0),
  primary key (church_id, year)
);

alter table public.letter_sequences enable row level security;
revoke all on public.letter_sequences from anon, authenticated;

-- 2. Cegah duplikat nomor surat dalam satu gereja.
create unique index if not exists idx_letter_requests_church_number_unique
  on public.letter_requests (church_id, letter_number)
  where letter_number is not null and btrim(letter_number) <> '';

-- 3. Isi ulang urutan dari surat yang sudah ada. Perhitungan memakai angka di
--    awal nomor bila ada; jika tidak, jumlah surat menjadi batas bawah agar
--    nomor baru tidak bertabrakan dengan data lama.
insert into public.letter_sequences (church_id, year, next_seq)
select
  church_id,
  year,
  greatest(max(seq), count(*)::integer) + 1 as next_seq
from (
  select
    lr.church_id,
    coalesce(
      nullif(left(lr.issued_date::text, 4), ''),
      nullif(left(lr.requested_date::text, 4), '')
    )::integer as year,
    coalesce(nullif(substring(lr.letter_number from '^([0-9]+)'), '')::integer, 0) as seq
  from public.letter_requests lr
  where lr.letter_number is not null and btrim(lr.letter_number) <> ''
) parsed
where year is not null
group by church_id, year
on conflict (church_id, year) do update
set next_seq = greatest(public.letter_sequences.next_seq, excluded.next_seq);

-- 4. Fungsi atomik: mengambil dan menaikkan nomor dalam satu transaksi.
create or replace function public.next_letter_number(
  p_church_id uuid,
  p_letter_type text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local_date date := (clock_timestamp() at time zone 'Asia/Jakarta')::date;
  v_year integer := extract(year from v_local_date)::integer;
  v_month integer := extract(month from v_local_date)::integer;
  v_roman text[] := array['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  v_seq integer;
  v_format text;
  v_code text;
  v_type text;
  v_result text;
begin
  if auth.uid() is null then
    raise exception 'Harus login terlebih dahulu';
  end if;

  if not public.is_church_member(p_church_id) then
    raise exception 'Anda bukan anggota gereja ini';
  end if;

  if not public.has_church_role(p_church_id, array['owner', 'admin', 'sekretariat']::text[]) then
    raise exception 'Hanya owner/admin/sekretariat yang dapat menerbitkan nomor surat';
  end if;

  insert into public.letter_sequences (church_id, year, next_seq)
  values (p_church_id, v_year, 1)
  on conflict (church_id, year) do nothing;

  select next_seq into v_seq
  from public.letter_sequences
  where church_id = p_church_id and year = v_year
  for update;

  select
    coalesce(nullif(btrim(letter_number_format), ''), '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}'),
    coalesce(nullif(btrim(church_code), ''), 'GRJ')
  into v_format, v_code
  from public.churches
  where id = p_church_id;

  if not found then
    raise exception 'Gereja tidak ditemukan';
  end if;

  v_type := upper(regexp_replace(coalesce(p_letter_type, 'surat'), '[^A-Za-z0-9]+', '', 'g'));
  if v_type = '' then
    v_type := 'SURAT';
  end if;

  v_result := v_format;
  v_result := replace(v_result, '{SEQ}', lpad(v_seq::text, 3, '0'));
  v_result := replace(v_result, '{TYPE}', v_type);
  v_result := replace(v_result, '{CODE}', v_code);
  v_result := replace(v_result, '{ROMAN_MONTH}', v_roman[v_month]);
  v_result := replace(v_result, '{MONTH}', lpad(v_month::text, 2, '0'));
  v_result := replace(v_result, '{YEAR}', v_year::text);
  v_result := replace(v_result, '{SHORT_YEAR}', right(v_year::text, 2));

  update public.letter_sequences
  set next_seq = next_seq + 1
  where church_id = p_church_id and year = v_year;

  return v_result;
end;
$$;

revoke all on function public.next_letter_number(uuid, text) from public;
grant execute on function public.next_letter_number(uuid, text) to authenticated;
