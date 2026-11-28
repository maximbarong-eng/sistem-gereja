'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Building2,
  Copy,
  Loader2,
  LockKeyhole,
  Moon,
  Save,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { LETTER_NUMBER_TOKENS } from '@/lib/letterNumber';
import { ADMIN_ROLES, hasAnyRole } from '@/lib/permissions';
import type { Church } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useAutosave } from '@/hooks/useAutosave';
import { ChurchAssetUpload, type ChurchAssetUploadResult } from '@/components/ChurchAssetUpload';
import {
  AutoSaveStatus,
  Card,
  EmptyState,
  Field,
  PageHeader,
  SkeletonCards,
} from '@/components/ui';

type Plan = {
  code: string;
  name: string;
  price_monthly: number;
  is_active: boolean;
};

type ProfileValues = {
  name: string;
  denomination: string;
  registration_number: string;
  founded_year: string;
  pastor_name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  province: string;
  postal_code: string;
  contact_name: string;
  contact_phone: string;
  vision: string;
  mission: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  letter_number_format: string;
  subscription_plan: string;
  logo_url: string;
  qris_image_url: string;
};

function text(value: string | number | null | undefined) {
  return value === null || value === undefined ? '' : String(value);
}

function toValues(church: Church): ProfileValues {
  return {
    name: church.name ?? '',
    denomination: text(church.denomination),
    registration_number: text(church.registration_number),
    founded_year: text(church.founded_year),
    pastor_name: text(church.pastor_name),
    phone: text(church.phone),
    email: text(church.email),
    address: text(church.address),
    city: text(church.city),
    province: text(church.province),
    postal_code: text(church.postal_code),
    contact_name: text(church.contact_name),
    contact_phone: text(church.contact_phone),
    vision: text(church.vision),
    mission: text(church.mission),
    bank_name: text(church.bank_name),
    bank_account_number: text(church.bank_account_number),
    bank_account_holder: text(church.bank_account_holder),
    letter_number_format: text(church.letter_number_format),
    subscription_plan: text(church.subscription_plan) || 'free',
    logo_url: text(church.logo_url),
    qris_image_url: text(church.qris_image_url),
  };
}

function ProfileForm({
  church,
  plans,
  canManage,
  stampPreview,
  onStampPreview,
}: {
  church: Church;
  plans: Plan[];
  canManage: boolean;
  stampPreview: string;
  onStampPreview: (url: string) => void;
}) {
  const toast = useToast();
  const { reload } = useChurch();
  const [saving, setSaving] = useState(false);
  const {
    values,
    setField,
    status,
    lastSaved,
    error: autosaveError,
    conflict,
    useServerDraft,
    useLocalDraft,
    flush,
  } = useAutosave<ProfileValues>({
    key: `settings:profile:${church.id}`,
    churchId: church.id,
    initialValues: toValues(church),
    debounceMs: 900,
  });

  function input(key: keyof ProfileValues) {
    return (
      <input
        className="app-input"
        value={values[key]}
        readOnly={!canManage}
        onChange={(event) => setField(key, event.target.value)}
      />
    );
  }

  function textarea(key: keyof ProfileValues, rows = 3) {
    return (
      <textarea
        className="app-input resize-y"
        rows={rows}
        value={values[key]}
        readOnly={!canManage}
        onChange={(event) => setField(key, event.target.value)}
      />
    );
  }

  async function persistAsset(
    field: 'logo_url' | 'qris_image_url' | 'stamp_url',
    result: ChurchAssetUploadResult,
  ): Promise<string | null> {
    if (!canManage) return 'Hanya owner/pendeta/pengurus yang dapat mengunggah aset gereja.';
    const payload: Record<string, string | null> =
      field === 'stamp_url'
        ? { stamp_object_path: result.path, stamp_url: null }
        : { [field]: result.url };

    const { error } = await supabase.from('churches').update(payload).eq('id', church.id);
    if (error) {
      toast.error(error.message);
      return error.message;
    }

    void logAudit(church.id, `profil.aset.${field}`, 'church', church.id, {
      field,
      private: field === 'stamp_url',
    });

    if (field === 'stamp_url') onStampPreview(result.url);
    if (field === 'logo_url') setField('logo_url', result.url);
    if (field === 'qris_image_url') setField('qris_image_url', result.url);
    toast.success('Aset gereja berhasil disimpan.');
    await reload();
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) {
      toast.error('Hanya owner/pendeta/pengurus yang dapat menyimpan profil gereja.');
      return;
    }
    if (!values.name.trim()) {
      toast.error('Nama gereja wajib diisi.');
      return;
    }
    if (values.founded_year && !/^\d{4}$/.test(values.founded_year.trim())) {
      toast.error('Tahun berdiri harus berupa 4 digit angka.');
      return;
    }

    setSaving(true);
    await flush();
    const { error } = await supabase
      .from('churches')
      .update({
        name: values.name.trim(),
        denomination: values.denomination || null,
        registration_number: values.registration_number || null,
        founded_year: values.founded_year ? Number(values.founded_year) : null,
        pastor_name: values.pastor_name || null,
        phone: values.phone || null,
        email: values.email || null,
        address: values.address || null,
        city: values.city || null,
        province: values.province || null,
        postal_code: values.postal_code || null,
        contact_name: values.contact_name || null,
        contact_phone: values.contact_phone || null,
        vision: values.vision || null,
        mission: values.mission || null,
        bank_name: values.bank_name || null,
        bank_account_number: values.bank_account_number || null,
        bank_account_holder: values.bank_account_holder || null,
        letter_number_format: values.letter_number_format || null,
        subscription_plan: values.subscription_plan || 'free',
        logo_url: values.logo_url || null,
        qris_image_url: values.qris_image_url || null,
      })
      .eq('id', church.id);
    setSaving(false);

    if (error) {
      toast.error(error.message);
      return;
    }

    void logAudit(church.id, 'profil.diubah', 'church', church.id, { name: values.name.trim() });
    toast.success('Profil gereja disimpan.');
    await reload();
  }

  const planOptions = plans.some((plan) => plan.code === values.subscription_plan)
    ? plans
    : [
        ...plans,
        {
          code: values.subscription_plan,
          name: values.subscription_plan.toUpperCase(),
          price_monthly: 0,
          is_active: true,
        },
      ];

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <Card
        title="Identitas gereja"
        description="Perubahan disimpan otomatis sebagai draf, lalu diterapkan dengan tombol Simpan profil."
        actions={
          <AutoSaveStatus
            status={status}
            lastSaved={lastSaved}
            error={autosaveError}
            conflict={conflict}
            onUseServer={useServerDraft}
            onUseLocal={useLocalDraft}
          />
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama gereja" required><div>{input('name')}</div></Field>
          <Field label="Denominasi"><div>{input('denomination')}</div></Field>
          <Field label="Nomor registrasi"><div>{input('registration_number')}</div></Field>
          <Field label="Tahun berdiri"><div>{input('founded_year')}</div></Field>
          <Field label="Pendeta / pimpinan"><div>{input('pastor_name')}</div></Field>
          <Field label="Kode gereja" hint="Dibuat otomatis saat pendaftaran dan tidak diubah di sini.">
            <input className="app-input" value={church.church_code ?? ''} readOnly />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Alamat lengkap"><div>{textarea('address')}</div></Field>
          </div>
          <Field label="Kota"><div>{input('city')}</div></Field>
          <Field label="Provinsi"><div>{input('province')}</div></Field>
          <Field label="Kode pos"><div>{input('postal_code')}</div></Field>
          <Field label="Paket langganan">
            <select
              className="app-input"
              value={values.subscription_plan}
              disabled={!canManage}
              onChange={(event) => setField('subscription_plan', event.target.value)}
            >
              {planOptions.map((plan) => (
                <option key={plan.code} value={plan.code}>{plan.name}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Visi"><div>{textarea('vision', 2)}</div></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Misi"><div>{textarea('mission', 2)}</div></Field>
          </div>
        </div>
      </Card>

      <Card title="Kontak & administrasi" description="Digunakan pada surat, pengumuman, dan halaman publik gereja.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telepon gereja"><div>{input('phone')}</div></Field>
          <Field label="Email gereja"><div>{input('email')}</div></Field>
          <Field label="Nama kontak"><div>{input('contact_name')}</div></Field>
          <Field label="Telepon kontak"><div>{input('contact_phone')}</div></Field>
          <Field
            label="Format nomor surat"
            hint={`Token: ${LETTER_NUMBER_TOKENS.join(' ')}. Diterapkan otomatis saat surat disetujui/diterbitkan.`}
          >
            <div>{input('letter_number_format')}</div>
          </Field>
          <div className="flex items-end">
            <Link href="/letters" className="app-btn app-btn-ghost">Lihat administrasi surat</Link>
          </div>
        </div>
      </Card>

      <Card title="Rekening & QRIS" description="Rekening dan QRIS ditampilkan pada modul persembahan.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama bank"><div>{input('bank_name')}</div></Field>
          <Field label="Nomor rekening"><div>{input('bank_account_number')}</div></Field>
          <Field label="Atas nama rekening"><div>{input('bank_account_holder')}</div></Field>
          <Field label="URL gambar QRIS" hint="Boleh ditempel manual atau diunggah melalui aset di bawah.">
            <div>{input('qris_image_url')}</div>
          </Field>
          <Field label="URL logo" hint="Boleh ditempel manual atau diunggah melalui aset di bawah.">
            <div>{input('logo_url')}</div>
          </Field>
        </div>
      </Card>

      {canManage && (
        <>
          <Card
            title="Aset gereja"
            description="Logo dan QRIS publik; stempel disimpan privat dan dibuka sebagai tautan bertanda tangan saat mencetak surat."
          >
            <div className="grid gap-3 md:grid-cols-3">
              <ChurchAssetUpload
                churchId={church.id}
                kind="logo"
                label="Logo gereja"
                value={church.logo_url ?? ''}
                onUploaded={(result) => persistAsset('logo_url', result)}
              />
              <ChurchAssetUpload
                churchId={church.id}
                kind="stamp"
                label="Stempel gereja"
                value={stampPreview}
                onUploaded={(result) => persistAsset('stamp_url', result)}
              />
              <ChurchAssetUpload
                churchId={church.id}
                kind="qris"
                label="Gambar QRIS"
                value={church.qris_image_url ?? ''}
                onUploaded={(result) => persistAsset('qris_image_url', result)}
              />
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Draf tersimpan otomatis di akun Anda. Tombol di samping akan menulis ke profil gereja.
            </p>
            <button type="submit" className="app-btn app-btn-primary" disabled={saving}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Simpan profil
            </button>
          </div>
        </>
      )}
    </form>
  );
}

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const { activeChurch, churches, setActiveChurchId, loading: churchesLoading } = useChurch();
  const { role } = useChurchMembership();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [stampPreview, setStampPreview] = useState('');
  const [busy, setBusy] = useState(false);

  const canManage = hasAnyRole(role, ADMIN_ROLES);

  useEffect(() => {
    let active = true;
    void supabase
      .from('subscription_plans')
      .select('code, name, price_monthly, is_active')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        if (!active || error) return;
        setPlans((data ?? []) as Plan[]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      setInviteCode(null);
      if (!canManage || !activeChurch) return;
      void supabase
        .rpc('get_church_invite_code', { p_church_id: activeChurch.id })
        .then(({ data, error }) => {
          if (!active) return;
          if (error) {
            toast.error(error.message);
            return;
          }
          setInviteCode((data as string) ?? null);
        });
    });
    return () => {
      active = false;
    };
  }, [canManage, activeChurch, toast]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      setStampPreview('');
      const path = activeChurch?.stamp_object_path;
      if (!path) return;
      void supabase.storage
        .from('church-private-assets')
        .createSignedUrl(path, 60 * 60)
        .then(({ data, error }) => {
          if (active && !error && data?.signedUrl) setStampPreview(data.signedUrl);
        });
    });
    return () => {
      active = false;
    };
  }, [activeChurch?.id, activeChurch?.stamp_object_path]);

  async function handleCopyInvite() {
    if (!inviteCode) {
      toast.error('Kode undangan belum tersedia.');
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success('Kode undangan disalin.');
    } catch {
      toast.error('Gagal menyalin kode. Silakan salin manual.');
    }
  }

  async function handleResetPassword() {
    if (!user?.email) return;
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(user.email);
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success('Tautan penggantian kata sandi dikirim ke email akun.');
  }

  async function handleSignOut() {
    await signOut();
    toast.info('Sesi Anda telah diakhiri.');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        description="Profil gereja, kode undangan, tampilan, dan keamanan akun."
        actions={
          activeChurch ? (
            <select
              aria-label="Gereja aktif"
              className="app-input max-w-56"
              value={activeChurch.id}
              onChange={(event) => setActiveChurchId(event.target.value)}
            >
              {churches.map((church) => (
                <option key={church.id} value={church.id}>{church.name}</option>
              ))}
            </select>
          ) : null
        }
      />

      {!user ? (
        <Card title="Perlu login">
          <p className="text-sm text-muted">
            Silakan <Link href="/login" className="font-semibold text-navy underline">masuk</Link> untuk
            mengatur gereja dan akun Anda.
          </p>
        </Card>
      ) : churchesLoading ? (
        <SkeletonCards count={3} />
      ) : !activeChurch ? (
        <EmptyState
          icon={Building2}
          title="Belum ada gereja aktif"
          description="Daftarkan gereja terlebih dahulu sebelum mengatur profil dan preferensi."
          action={<Link href="/daftar" className="app-btn app-btn-primary">Daftarkan gereja</Link>}
        />
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Kode undangan" description="Hanya owner/pendeta/pengurus yang dapat melihat kode ini.">
              {canManage ? (
                <div className="space-y-3">
                  <code className="block rounded-lg bg-surface-muted px-3 py-2 text-center text-lg font-bold tracking-widest text-navy">
                    {inviteCode ?? 'Memuat...'}
                  </code>
                  <button
                    type="button"
                    className="app-btn app-btn-ghost w-full"
                    onClick={() => void handleCopyInvite()}
                    disabled={!inviteCode}
                  >
                    <Copy className="h-3.5 w-3.5" /> Salin kode
                  </button>
                  <p className="text-[11px] text-muted">
                    Kode dipakai di halaman masuk untuk bergabung sebagai <strong>member</strong>. Kelola peran
                    di <Link href="/users" className="font-semibold text-navy underline">Pengguna & Tim</Link>.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted">Kode undangan hanya tersedia untuk owner/pendeta/pengurus.</p>
              )}
            </Card>

            <Card title="Tampilan" description="Preferensi tersimpan di perangkat ini.">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={`app-btn ${theme === 'light' ? 'app-btn-primary' : 'app-btn-ghost'}`}
                  onClick={() => setTheme('light')}
                >
                  <Sun className="h-3.5 w-3.5" /> Terang
                </button>
                <button
                  type="button"
                  className={`app-btn ${theme === 'dark' ? 'app-btn-primary' : 'app-btn-ghost'}`}
                  onClick={() => setTheme('dark')}
                >
                  <Moon className="h-3.5 w-3.5" /> Gelap
                </button>
              </div>
              <p className="mt-3 text-[11px] text-muted">
                Tombol di header juga dapat mengubah tema tanpa membuka halaman ini.
              </p>
            </Card>

            <Card title="Akun & keamanan" description="Sesi dikelola oleh Supabase Auth.">
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Email login</dt>
                  <dd className="truncate font-semibold text-navy">{user.email}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Peran gereja</dt>
                  <dd className="font-semibold text-navy">{role ?? 'Belum bergabung'}</dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="app-btn app-btn-ghost"
                  onClick={() => void handleResetPassword()}
                  disabled={busy}
                >
                  <LockKeyhole className="h-3.5 w-3.5" /> Kirim tautan ganti sandi
                </button>
                <button type="button" className="app-btn app-btn-ghost" onClick={() => void handleSignOut()}>
                  <ShieldCheck className="h-3.5 w-3.5" /> Keluar dari sesi
                </button>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Data setiap gereja dipisahkan oleh kebijakan RLS di database. Hanya anggota gereja aktif
                yang dapat membaca datanya, dan peran menentukan aksi yang diizinkan.
              </p>
            </Card>
          </div>

          <ProfileForm
            key={activeChurch.id}
            church={activeChurch}
            plans={plans}
            canManage={canManage}
            stampPreview={stampPreview}
            onStampPreview={setStampPreview}
          />

          <Card title="Layanan yang belum tersedia" description="Informasi konfigurasi, bukan tombol aktif.">
            <ul className="space-y-2 text-xs text-muted">
              <li><strong className="text-navy">WhatsApp / notifikasi push:</strong> belum terhubung. Pengumuman tetap tersimpan di modul Pengumuman.</li>
              <li><strong className="text-navy">Payment gateway:</strong> belum diintegrasikan. QRIS gereja saat ini hanya sebagai gambar untuk transfer manual.</li>
              <li><strong className="text-navy">Backup otomatis:</strong> belum dijadwalkan oleh aplikasi. Gunakan ekspor Excel/CSV pada modul terkait sebagai cadangan operasional.</li>
            </ul>
            <Link href="/bantuan" className="mt-3 inline-block text-xs font-semibold text-navy underline">
             Lihat panduan penggunaan
            </Link>
          </Card>
        </>
      )}
    </div>
  );
}
