'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building2, Contact, CreditCard, FileText, Globe2, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useChurchRegistration } from '@/hooks/useChurchRegistration';
import { AppLogo } from '@/components/AppLogo';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  name?: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'textarea' | 'select';
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
};

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

function Field({
  label,
  value,
  onChange,
  type = 'text',
  options,
  required,
  placeholder,
  disabled,
}: FieldProps) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-slate-600">
        {label}{required && <span className="text-rose-500"> *</span>}
      </span>
      {type === 'textarea' ? (
        <textarea
          rows={3}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass}
        />
      ) : type === 'select' ? (
        <select
          required={required}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass}
        >
          {(options ?? []).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={inputClass}
        />
      )}
    </label>
  );
}

const initialProfile: Record<string, string> = {
  name: '',
  denomination: '',
  registration_number: '',
  founded_year: '',
  pastor_name: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  province: '',
  postal_code: '',
  contact_name: '',
  contact_phone: '',
  member_count: '',
  subscription_plan: 'free',
  vision: '',
  mission: '',
  bank_name: '',
  bank_account_number: '',
  bank_account_holder: '',
  letter_number_format: '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}',
  logo_url: '',
  stamp_url: '',
  qris_image_url: '',
};

const plans = [
  { value: 'free', label: 'Free' },
  { value: 'basic', label: 'Basic' },
  { value: 'pro', label: 'Pro' },
];

export default function DaftarGerejaPage() {
  const router = useRouter();
  const { signUp, signOut, user } = useAuth();
  const { register } = useChurchRegistration();
  const [profile, setProfile] = useState<Record<string, string>>(initialProfile);
  const [adminName, setAdminName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [portalSlug, setPortalSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function setField(name: string, value: string) {
    setProfile((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!user && password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setBusy(true);

    if (!user) {
      const result = await signUp(email.trim(), password, {
        full_name: adminName.trim(),
        church_registration: profile,
      });

      if (result.error) {
        setBusy(false);
        setError(result.error);
        return;
      }

      if (result.needsConfirmation) {
        setBusy(false);
        setNotice('Akun dibuat. Silakan buka email konfirmasi, lalu masuk untuk menyelesaikan profil gereja.');
        return;
      }
    }

    const registration = await register(profile);
    setBusy(false);

    if (registration.error) {
      setError(`Akun dibuat, tetapi profil gereja gagal disimpan: ${registration.error}. Silakan masuk untuk mengulang.`);
      return;
    }

    router.push('/');
    router.refresh();
  }

  function handleOpenPortal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slug = portalSlug.trim();
    if (slug) router.push(`/g/${encodeURIComponent(slug)}`);
  }

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-slate-50 px-6 py-10 text-slate-800">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href="/" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke beranda
        </Link>

        <div className="flex items-center gap-3">
          <AppLogo size={44} priority className="shrink-0" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Daftarkan gereja Anda</h1>
            <p className="mt-1 text-sm text-slate-600">
              {user
                ? 'Lengkapi profil gereja dengan akun yang sedang masuk. Tidak perlu konfirmasi email.'
                : 'Buat akun administrator dan lengkapi profil gereja sebagai pelanggan aplikasi.'}
            </p>
          </div>
        </div>

        {user && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
            <p>
              Anda masuk sebagai <strong>{user.email}</strong>. Gereja baru akan didaftarkan untuk akun ini.
            </p>
            <p className="mt-1 text-xs text-indigo-700">
              Untuk memakai email lain, keluar terlebih dahulu. Email yang sudah terdaftar tidak akan menerima
              email konfirmasi karena akunnya sudah aktif.
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-2 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              Keluar dan pakai email lain
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Akun administrator</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama administrator" required value={adminName} onChange={setAdminName} placeholder="Nama pengelola" />
              <Field
                label="Email login"
                type="email"
                required
                disabled={Boolean(user)}
                value={user?.email ?? email}
                onChange={setEmail}
                placeholder="admin@gereja.com"
              />
              {!user && (
                <>
                  <Field label="Kata sandi" type="password" required value={password} onChange={setPassword} placeholder="Minimal 6 karakter" />
                  <Field label="Konfirmasi kata sandi" type="password" required value={confirmPassword} onChange={setConfirmPassword} />
                </>
              )}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Building2 className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Identitas gereja</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama gereja" required value={profile.name} onChange={(value) => setField('name', value)} placeholder="Contoh: GPdI Pusat" />
              <Field label="Denominasi" value={profile.denomination} onChange={(value) => setField('denomination', value)} placeholder="Contoh: GPdI" />
              <Field label="Nomor registrasi gereja" value={profile.registration_number} onChange={(value) => setField('registration_number', value)} />
              <Field label="Tahun berdiri" type="number" value={profile.founded_year} onChange={(value) => setField('founded_year', value)} placeholder="Contoh: 1995" />
              <Field label="Nama pendeta/pimpinan" value={profile.pastor_name} onChange={(value) => setField('pastor_name', value)} />
              <Field label="Telepon gereja" value={profile.phone} onChange={(value) => setField('phone', value)} placeholder="08xxxxxxxxxx" />
              <Field label="Email gereja" type="email" value={profile.email} onChange={(value) => setField('email', value)} />
              <Field label="Jumlah jemaat" type="number" value={profile.member_count} onChange={(value) => setField('member_count', value)} />
              <div className="sm:col-span-2">
                <Field label="Alamat lengkap" type="textarea" value={profile.address} onChange={(value) => setField('address', value)} />
              </div>
              <Field label="Kota" value={profile.city} onChange={(value) => setField('city', value)} />
              <Field label="Provinsi" value={profile.province} onChange={(value) => setField('province', value)} />
              <Field label="Kode pos" value={profile.postal_code} onChange={(value) => setField('postal_code', value)} />
              <Field label="Format nomor surat" value={profile.letter_number_format} onChange={(value) => setField('letter_number_format', value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Visi" type="textarea" value={profile.vision} onChange={(value) => setField('vision', value)} />
              <Field label="Misi" type="textarea" value={profile.mission} onChange={(value) => setField('mission', value)} />
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Contact className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Kontak & langganan</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama kontak" value={profile.contact_name} onChange={(value) => setField('contact_name', value)} />
              <Field label="Telepon kontak" value={profile.contact_phone} onChange={(value) => setField('contact_phone', value)} />
              <Field label="Paket langganan" type="select" value={profile.subscription_plan} onChange={(value) => setField('subscription_plan', value)} options={plans} />
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <CreditCard className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Data pembayaran & identitas visual</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama bank" value={profile.bank_name} onChange={(value) => setField('bank_name', value)} />
              <Field label="Nomor rekening" value={profile.bank_account_number} onChange={(value) => setField('bank_account_number', value)} />
              <Field label="Atas nama rekening" value={profile.bank_account_holder} onChange={(value) => setField('bank_account_holder', value)} />
              <Field label="URL gambar QRIS" value={profile.qris_image_url} onChange={(value) => setField('qris_image_url', value)} placeholder="https://..." />
              <Field label="URL logo" value={profile.logo_url} onChange={(value) => setField('logo_url', value)} placeholder="https://..." />
              <Field label="URL stempel" value={profile.stamp_url} onChange={(value) => setField('stamp_url', value)} placeholder="https://..." />
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">Selesaikan pendaftaran</h2>
            </div>
            <p className="text-xs text-slate-500">
              Kode gereja dan slug dibuat otomatis. Akun Anda akan menjadi <strong>owner</strong> dengan akses penuh.
            </p>
            {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {busy ? 'Memproses...' : 'Daftarkan gereja'}
              </button>
              <Link href="/login" className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm text-slate-600 hover:bg-slate-100">
                Sudah punya akun? Masuk
              </Link>
            </div>
          </section>
        </form>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Globe2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Lihat halaman publik gereja</h2>
          </div>
          <p className="text-xs text-slate-500">
            Setiap gereja memiliki halaman publik di <code>/g/slug</code>. Masukkan slug gereja untuk
            melihat identitas dan jadwal ibadah yang dipublikasikan. Data jemaat dan surat tidak ditampilkan.
          </p>
          <form onSubmit={handleOpenPortal} className="flex flex-wrap gap-2">
            <input
              value={portalSlug}
              onChange={(event) => setPortalSlug(event.target.value)}
              placeholder="Contoh: gereja-contoh-pusat"
              aria-label="Slug gereja"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={!portalSlug.trim()}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
            >
              Buka portal
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
