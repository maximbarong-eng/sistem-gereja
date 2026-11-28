'use client';

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  History,
  IdCard,
  ImagePlus,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useToast } from '@/context/ToastContext';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
import { useAutosave } from '@/hooks/useAutosave';
import {
  CONTENT_DELETER_ROLES,
  CONTENT_MANAGER_ROLES,
  hasAnyRole,
  roleLabel,
} from '@/lib/permissions';
import {
  AutoForm,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SkeletonTable,
  StatusBadge,
} from '@/components/ui';
import { downloadMemberCard, downloadTablePdf } from '@/lib/pdf';
import { downloadTemplate, downloadXlsx, readXlsxFile } from '@/lib/excel';
import { formatDate, formatDateTime } from '@/lib/format';
import type { Family, Member } from '@/lib/types';

type MemberValues = {
  full_name: string;
  member_number: string;
  gender: string;
  birth_date: string;
  place_of_birth: string;
  marital_status: string;
  occupation: string;
  phone: string;
  email: string;
  address: string;
  rayon: string;
  sector: string;
  cell_group: string;
  baptism_status: string;
  baptism_date: string;
  membership_status: string;
  join_date: string;
  spouse_name: string;
  father_name: string;
  mother_name: string;
  service_group: string;
  notes: string;
  family_id: string;
  photo_url: string;
};

type MemberHistoryRow = {
  id: string;
  action: string;
  changes: Record<string, unknown>;
  actor_id: string | null;
  created_at: string;
};

const GENDER_OPTIONS = [
  { value: 'L', label: 'Laki-laki' },
  { value: 'P', label: 'Perempuan' },
];
const MARITAL_OPTIONS = [
  { value: 'belum_menikah', label: 'Belum menikah' },
  { value: 'menikah', label: 'Menikah' },
  { value: 'duda', label: 'Duda' },
  { value: 'janda', label: 'Janda' },
];
const BAPTISM_OPTIONS = [
  { value: 'belum', label: 'Belum dibaptis' },
  { value: 'sudah', label: 'Sudah dibaptis' },
];
const MEMBERSHIP_OPTIONS = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'pindah', label: 'Pindah' },
  { value: 'meninggal', label: 'Meninggal' },
  { value: 'nonaktif', label: 'Nonaktif' },
];
const HISTORY_VIEWER_ROLES = ['owner', 'pendeta', 'admin', 'sekretariat'];
const PHOTO_BUCKETS = ['church-private-assets', 'church-documents', 'church-photos'];
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const IMPORT_HEADERS = [
  'Nama lengkap', 'No. Induk', 'Jenis kelamin', 'Tanggal lahir', 'Tempat lahir',
  'Status pernikahan', 'Pekerjaan', 'Telepon', 'Email', 'Alamat',
  'Rayon', 'Sektor', 'Kelompok sel', 'Status baptisan', 'Tanggal baptis',
  'Status keanggotaan', 'Tanggal bergabung', 'Nama pasangan', 'Nama ayah',
  'Nama ibu', 'Kelompok pelayanan', 'Catatan',
];

function emptyMemberValues(today: string): MemberValues {
  return {
    full_name: '',
    member_number: '',
    gender: '',
    birth_date: '',
    place_of_birth: '',
    marital_status: 'belum_menikah',
    occupation: '',
    phone: '',
    email: '',
    address: '',
    rayon: '',
    sector: '',
    cell_group: '',
    baptism_status: 'belum',
    baptism_date: '',
    membership_status: 'aktif',
    join_date: today.slice(0, 10),
    spouse_name: '',
    father_name: '',
    mother_name: '',
    service_group: '',
    notes: '',
    family_id: '',
    photo_url: '',
  };
}

function valuesFromMember(row: Member): MemberValues {
  return {
    full_name: row.full_name ?? '',
    member_number: row.member_number ?? '',
    gender: row.gender ?? '',
    birth_date: row.birth_date ?? '',
    place_of_birth: row.place_of_birth ?? '',
    marital_status: row.marital_status ?? 'belum_menikah',
    occupation: row.occupation ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    address: row.address ?? '',
    rayon: row.rayon ?? '',
    sector: row.sector ?? '',
    cell_group: row.cell_group ?? '',
    baptism_status: row.baptism_status ?? 'belum',
    baptism_date: row.baptism_date ?? '',
    membership_status: row.membership_status ?? 'aktif',
    join_date: row.join_date ?? '',
    spouse_name: row.spouse_name ?? '',
    father_name: row.father_name ?? '',
    mother_name: row.mother_name ?? '',
    service_group: row.service_group ?? '',
    notes: row.notes ?? '',
    family_id: row.family_id ?? '',
    photo_url: row.photo_url ?? '',
  };
}

function isHttpUrl(value: string) {
  return /^https?:\/\//i.test(value);
}

/** Foto disimpan sebagai path objek privat; URL ditandatangani ulang saat ditampilkan. */
async function signedPhotoUrl(path: string): Promise<string | null> {
  for (const bucket of PHOTO_BUCKETS) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 60);
    if (!error && data?.signedUrl) return data.signedUrl;
  }
  return null;
}

function memberPayload(values: MemberValues) {
  const nullable = (value: string) => value.trim() || null;
  return {
    full_name: values.full_name.trim(),
    member_number: nullable(values.member_number),
    gender: values.gender || null,
    birth_date: values.birth_date || null,
    place_of_birth: nullable(values.place_of_birth),
    marital_status: values.marital_status || 'belum_menikah',
    occupation: nullable(values.occupation),
    phone: nullable(values.phone),
    email: nullable(values.email),
    address: nullable(values.address),
    rayon: nullable(values.rayon),
    sector: nullable(values.sector),
    cell_group: nullable(values.cell_group),
    baptism_status: values.baptism_status || 'belum',
    baptism_date: values.baptism_date || null,
    membership_status: values.membership_status || 'aktif',
    join_date: values.join_date || null,
    spouse_name: nullable(values.spouse_name),
    father_name: nullable(values.father_name),
    mother_name: nullable(values.mother_name),
    service_group: nullable(values.service_group),
    notes: nullable(values.notes),
    family_id: values.family_id || null,
    photo_url: values.photo_url || null,
  };
}

function cellText(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return '';
}

function asDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) return `${slash[3]}-${slash[2].padStart(2, '0')}-${slash[1].padStart(2, '0')}`;
  const serial = Number(text);
  if (Number.isFinite(serial) && serial > 20000 && serial < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  }
  return null;
}

function normalizeChoice(value: string, allowed: readonly string[], fallback = '') {
  return allowed.includes(value) ? value : fallback;
}

function historyText(changes: Record<string, unknown>) {
  return Object.entries(changes ?? {})
    .map(([key, value]) => {
      const shown = value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '-');
      return `${key}: ${shown}`;
    })
    .join(' · ');
}

function MemberForm({
  churchId,
  editing,
  families,
  today,
  onSave,
  onSaved,
  onCancel,
}: {
  churchId: string | null;
  editing: Member | null;
  families: Family[];
  today: string;
  onSave: (values: MemberValues) => Promise<boolean>;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const toast = useToast();
  const { user } = useAuth();
  const initialValues = useMemo(
    () => (editing ? valuesFromMember(editing) : emptyMemberValues(today)),
    [editing, today],
  );
  const {
    values,
    setField,
    status,
    lastSaved,
    error: autosaveError,
    conflict,
    useServerDraft,
    useLocalDraft,
    discardDraft,
  } = useAutosave<MemberValues>({
    key: editing ? `member:${editing.id}` : 'member:baru',
    churchId,
    initialValues,
    debounceMs: 800,
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function resolvePreview() {
      const path = values.photo_url;
      if (!path) {
        setPhotoPreview(null);
        return;
      }
      if (isHttpUrl(path)) {
        setPhotoPreview(path);
        return;
      }
      const url = await signedPhotoUrl(path);
      if (active) setPhotoPreview(url);
    }
    void resolvePreview();
    return () => {
      active = false;
    };
  }, [values.photo_url]);

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !churchId || !user) return;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      toast.error('Gunakan gambar PNG, JPG, atau WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      toast.error('Ukuran foto maksimal 5 MB.');
      event.target.value = '';
      return;
    }

    const unique =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    // Folder kedua adalah user id agar policy storage mengenali pemilik objek.
    const objectPath = `${churchId}/${user.id}/members/${unique}.${extension}`;

    setUploading(true);
    try {
      let uploaded = false;
      let lastError = '';
      for (const bucket of PHOTO_BUCKETS) {
        const { error } = await supabase.storage
          .from(bucket)
          .upload(objectPath, file, { contentType: file.type, upsert: false });
        if (!error) {
          uploaded = true;
          break;
        }
        lastError = error.message;
      }
      if (!uploaded) throw new Error(lastError || 'Gagal mengunggah foto.');
      setField('photo_url', objectPath);
      toast.success('Foto berhasil diunggah.');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.full_name.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const saved = await onSave(values);
      if (!saved) return;
      await discardDraft();
      await onSaved();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Gagal menyimpan data jemaat.');
    } finally {
      setSaving(false);
    }
  }

  function textField(name: keyof MemberValues, label: string, options?: { required?: boolean; placeholder?: string; type?: string }) {
    return (
      <Field key={name} label={label} required={options?.required}>
        <input
          className="app-input"
          type={options?.type ?? 'text'}
          value={values[name]}
          placeholder={options?.placeholder}
          required={options?.required}
          onChange={(event) => setField(name, event.target.value)}
        />
      </Field>
    );
  }

  function selectField(name: keyof MemberValues, label: string, options: Array<{ value: string; label: string }>, placeholder = '-- Pilih --') {
    return (
      <Field key={name} label={label}>
        <select
          className="app-input"
          value={values[name]}
          onChange={(event) => setField(name, event.target.value)}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </Field>
    );
  }

  function areaField(name: keyof MemberValues, label: string, placeholder?: string) {
    return (
      <Field key={name} label={label}>
        <textarea
          className="app-input min-h-20"
          rows={3}
          value={values[name]}
          placeholder={placeholder}
          onChange={(event) => setField(name, event.target.value)}
        />
      </Field>
    );
  }

  return (
    <AutoForm
      status={status}
      lastSaved={lastSaved}
      error={autosaveError}
      conflict={conflict}
      onUseServer={useServerDraft}
      onUseLocal={useLocalDraft}
      onSubmit={handleSubmit}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-base font-bold">
            {editing ? `Edit jemaat: ${editing.full_name}` : 'Tambah jemaat baru'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Draf tersimpan otomatis pada kunci {editing ? `member:${editing.id}` : 'member:baru'}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editing && (
            <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
              <X className="h-4 w-4" /> Batal edit
            </button>
          )}
          <button
            type="button"
            className="app-btn app-btn-ghost"
            onClick={() => void discardDraft().then(() => toast.info('Draf form dikosongkan.'))}
          >
            Kosongkan draf
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-4">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-muted">
          {photoPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoPreview} alt="Pratinjau foto jemaat" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] text-muted">Tanpa foto</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold">Foto jemaat</p>
          <p className="mt-0.5 text-[11px] text-muted">PNG/JPG/WebP, maksimal 5 MB. Disimpan di storage privat.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <label className={`app-btn app-btn-ghost cursor-pointer ${uploading ? 'opacity-60' : ''}`}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {uploading ? 'Mengunggah...' : values.photo_url ? 'Ganti foto' : 'Unggah foto'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={handlePhotoChange}
              />
            </label>
            {values.photo_url && (
              <button type="button" className="app-btn app-btn-ghost" onClick={() => setField('photo_url', '')}>
                Hapus foto
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {textField('full_name', 'Nama lengkap', { required: true, placeholder: 'Nama jemaat' })}
        {textField('member_number', 'Nomor induk jemaat', { placeholder: 'Contoh: JMA-001' })}
        {selectField('gender', 'Jenis kelamin', GENDER_OPTIONS)}
        {textField('birth_date', 'Tanggal lahir', { type: 'date' })}
        {textField('place_of_birth', 'Tempat lahir')}
        {selectField('marital_status', 'Status pernikahan', MARITAL_OPTIONS)}
        {textField('occupation', 'Pekerjaan')}
        {textField('phone', 'Telepon / WhatsApp', { placeholder: '08xxxxxxxxxx' })}
        {textField('email', 'Email', { type: 'email', placeholder: 'nama@contoh.com' })}
        {textField('rayon', 'Rayon', { placeholder: 'Contoh: Rayon Timur' })}
        {textField('sector', 'Sektor / wilayah', { placeholder: 'Contoh: Sektor 1' })}
        {textField('cell_group', 'Kelompok sel', { placeholder: 'Contoh: KS Pemuda' })}
        {selectField('baptism_status', 'Status baptisan', BAPTISM_OPTIONS)}
        {textField('baptism_date', 'Tanggal baptis', { type: 'date' })}
        {selectField('membership_status', 'Status keanggotaan', MEMBERSHIP_OPTIONS)}
        {textField('join_date', 'Tanggal bergabung', { type: 'date' })}
        {selectField(
          'family_id',
          'Keluarga',
          families.map((family) => ({ value: family.id, label: family.family_name })),
          '-- Tanpa keluarga --',
        )}
        {textField('spouse_name', 'Nama pasangan')}
        {textField('father_name', 'Nama ayah')}
        {textField('mother_name', 'Nama ibu')}
        {textField('service_group', 'Kelompok pelayanan')}
        {areaField('address', 'Alamat', 'Alamat lengkap')}
        {areaField('notes', 'Catatan', 'Catatan tambahan')}
      </div>

      {(formError || conflict) && (
        <p className="text-sm font-medium text-rose-600 dark:text-rose-300">
          {formError ?? 'Selesaikan konflik draf terlebih dahulu.'}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <button type="submit" className="app-btn app-btn-primary" disabled={saving || uploading || Boolean(conflict)}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {editing ? 'Simpan perubahan' : 'Simpan jemaat'}
        </button>
        {editing && (
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>Batal</button>
        )}
      </div>
    </AutoForm>
  );
}

export default function MembersPage() {
  const { user } = useAuth();
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<Member>('members');
  const { rows: familyRows } = useTenantRecords<Family>('families');

  const [editing, setEditing] = useState<Member | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [rayonFilter, setRayonFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<Member | null>(null);
  const [historyRows, setHistoryRows] = useState<MemberHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const canManage = hasAnyRole(role, CONTENT_MANAGER_ROLES);
  const canDelete = hasAnyRole(role, CONTENT_DELETER_ROLES);
  const canViewHistory = hasAnyRole(role, HISTORY_VIEWER_ROLES);

  const liveRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);
  const rayonOptions = useMemo(
    () =>
      Array.from(
        new Set(
          liveRows
            .map((row) => row.rayon ?? row.sector)
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [liveRows],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return liveRows.filter((row) => {
      if (
        query &&
        ![row.full_name, row.member_number, row.phone, row.email, row.address]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(query))
      ) {
        return false;
      }
      if (statusFilter && row.membership_status !== statusFilter) return false;
      if (rayonFilter && (row.rayon ?? row.sector) !== rayonFilter) return false;
      return true;
    });
  }, [liveRows, search, statusFilter, rayonFilter]);

  useEffect(() => {
    let active = true;
    const pending = liveRows.filter((row) => row.photo_url && !isHttpUrl(row.photo_url));
    if (pending.length === 0) {
      queueMicrotask(() => setPhotoUrls({}));
      return;
    }
    void Promise.all(
      pending.map(async (row) => [row.id, await signedPhotoUrl(row.photo_url as string)] as const),
    ).then((entries) => {
      if (!active) return;
      setPhotoUrls(
        Object.fromEntries(entries.filter((entry) => entry[1]) as Array<[string, string]>),
      );
    });
    return () => {
      active = false;
    };
  }, [liveRows]);

  useEffect(() => {
    if (!historyTarget || !activeChurchId) return;
    let active = true;
    queueMicrotask(() => {
      setHistoryLoading(true);
      void supabase
        .from('member_history')
        .select('id, action, changes, actor_id, created_at')
        .eq('church_id', activeChurchId)
        .eq('member_id', historyTarget.id)
        .order('created_at', { ascending: false })
        .limit(50)
        .then(({ data, error: queryError }) => {
          if (!active) return;
          if (queryError) {
            toast.error(queryError.message);
            setHistoryRows([]);
          } else {
            setHistoryRows((data ?? []) as MemberHistoryRow[]);
          }
          setHistoryLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [historyTarget, activeChurchId, toast]);

  async function handleSave(values: MemberValues) {
    if (!activeChurchId || !user) {
      toast.error('Pilih gereja aktif dan pastikan Anda telah masuk.');
      return false;
    }
    const payload = memberPayload(values);
    let memberId = editing?.id ?? null;

    if (editing) {
      const { data, error: updateError } = await supabase
        .from('members')
        .update(payload)
        .eq('id', editing.id)
        .eq('church_id', activeChurchId)
        .select('id')
        .maybeSingle();
      if (updateError) {
        toast.error(updateError.message);
        return false;
      }
      memberId = data?.id ?? editing.id;
    } else {
      const { data, error: insertError } = await supabase
        .from('members')
        .insert({ ...payload, church_id: activeChurchId })
        .select('id')
        .single();
      if (insertError) {
        toast.error(insertError.message);
        return false;
      }
      memberId = data?.id ?? null;
    }

    void logAudit(
      activeChurchId,
      editing ? 'jemaat.diubah' : 'jemaat.ditambah',
      'member',
      memberId,
      { full_name: payload.full_name, member_number: payload.member_number },
    );
    void supabase.from('member_history').insert({
      church_id: activeChurchId,
      member_id: memberId,
      action: editing ? 'update' : 'create',
      changes: payload,
      actor_id: user.id,
    });
    toast.success(editing ? 'Data jemaat diperbarui.' : 'Jemaat berhasil ditambahkan.');
    return true;
  }

  async function handleSaved() {
    setEditing(null);
    await reload();
  }

  async function handleDelete() {
    if (!deleteTarget || !activeChurchId || !user) return;
    setDeleting(true);
    const deletedAt = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('members')
      .update({ deleted_at: deletedAt })
      .eq('id', deleteTarget.id)
      .eq('church_id', activeChurchId);
    setDeleting(false);

    if (updateError) {
      toast.error(updateError.message);
      return;
    }

    void logAudit(activeChurchId, 'jemaat.dihapus', 'member', deleteTarget.id, {
      full_name: deleteTarget.full_name,
    });
    void supabase.from('member_history').insert({
      church_id: activeChurchId,
      member_id: deleteTarget.id,
      action: 'delete',
      changes: { deleted_at: deletedAt, full_name: deleteTarget.full_name },
      actor_id: user.id,
    });
    toast.success('Data jemaat dihapus (arsip lunak).');
    setDeleteTarget(null);
    await reload();
  }

  function handleExportXlsx() {
    downloadXlsx(`jemaat-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Jemaat',
        rows: filteredRows.map((row) => ({
          'Nama lengkap': row.full_name,
          'No. Induk': row.member_number ?? '',
          'Jenis kelamin': row.gender === 'L' ? 'Laki-laki' : row.gender === 'P' ? 'Perempuan' : '',
          'Tanggal lahir': row.birth_date ?? '',
          'Tempat lahir': row.place_of_birth ?? '',
          'Status pernikahan': row.marital_status ?? '',
          Pekerjaan: row.occupation ?? '',
          Telepon: row.phone ?? '',
          Email: row.email ?? '',
          Alamat: row.address ?? '',
          Rayon: row.rayon ?? row.sector ?? '',
          Sektor: row.sector ?? '',
          'Kelompok sel': row.cell_group ?? '',
          'Status baptisan': row.baptism_status,
          'Tanggal baptis': row.baptism_date ?? '',
          'Status keanggotaan': row.membership_status,
          'Tanggal bergabung': row.join_date ?? '',
          'Nama pasangan': row.spouse_name ?? '',
          'Nama ayah': row.father_name ?? '',
          'Nama ibu': row.mother_name ?? '',
          'Kelompok pelayanan': row.service_group ?? '',
          Catatan: row.notes ?? '',
        })),
      },
    ]);
    toast.success(`${filteredRows.length} data jemaat diekspor ke Excel.`);
  }

  function handleExportPdf() {
    downloadTablePdf(
      `jemaat-${activeChurch?.slug ?? 'gereja'}.pdf`,
      'Database Jemaat',
      ['No. Induk', 'Nama', 'Rayon', 'Status', 'Telepon', 'Bergabung'],
      filteredRows.map((row) => [
        row.member_number ?? '-',
        row.full_name,
        row.rayon ?? row.sector ?? '-',
        row.membership_status,
        row.phone ?? '-',
        formatDate(row.join_date),
      ]),
      `${activeChurch?.name ?? 'Gereja'} · ${filteredRows.length} jemaat`,
    );
    toast.success('Data jemaat diekspor ke PDF.');
  }

  function handleMemberCard(row: Member) {
    downloadMemberCard(`kartu-${row.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`, {
      churchName: activeChurch?.name ?? 'Gereja',
      memberNumber: row.member_number ?? '-',
      name: row.full_name,
      status: row.membership_status,
      phone: row.phone,
    });
    toast.success(`Kartu anggota ${row.full_name} dibuat.`);
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !activeChurchId || !user) return;
    setImporting(true);
    try {
      const rawRows = await readXlsxFile(file);
      if (rawRows.length === 0) {
        toast.error('File tidak memiliki baris data.');
        return;
      }

      const payloads: Array<Record<string, unknown>> = [];
      let skipped = 0;
      for (const row of rawRows) {
        const fullName = cellText(row, ['Nama lengkap', 'Nama', 'full_name']);
        if (!fullName) {
          skipped += 1;
          continue;
        }
        payloads.push({
          church_id: activeChurchId,
          full_name: fullName,
          member_number: cellText(row, ['No. Induk', 'Nomor induk jemaat', 'member_number']) || null,
          gender: normalizeChoice(cellText(row, ['Jenis kelamin', 'gender']), ['L', 'P']) || null,
          birth_date: asDate(row['Tanggal lahir'] ?? row.birth_date),
          place_of_birth: cellText(row, ['Tempat lahir', 'place_of_birth']) || null,
          marital_status: normalizeChoice(
            cellText(row, ['Status pernikahan', 'marital_status']),
            ['belum_menikah', 'menikah', 'duda', 'janda'],
            'belum_menikah',
          ),
          occupation: cellText(row, ['Pekerjaan', 'occupation']) || null,
          phone: cellText(row, ['Telepon', 'Telepon / WhatsApp', 'phone']) || null,
          email: cellText(row, ['Email', 'email']) || null,
          address: cellText(row, ['Alamat', 'address']) || null,
          rayon: cellText(row, ['Rayon', 'rayon']) || null,
          sector: cellText(row, ['Sektor', 'Sektor / wilayah', 'sector']) || null,
          cell_group: cellText(row, ['Kelompok sel', 'cell_group']) || null,
          baptism_status: normalizeChoice(
            cellText(row, ['Status baptisan', 'baptism_status']),
            ['belum', 'sudah'],
            'belum',
          ),
          baptism_date: asDate(row['Tanggal baptis'] ?? row.baptism_date),
          membership_status: normalizeChoice(
            cellText(row, ['Status keanggotaan', 'membership_status']),
            ['aktif', 'pindah', 'meninggal', 'nonaktif'],
            'aktif',
          ),
          join_date: asDate(row['Tanggal bergabung'] ?? row.join_date),
          spouse_name: cellText(row, ['Nama pasangan', 'spouse_name']) || null,
          father_name: cellText(row, ['Nama ayah', 'father_name']) || null,
          mother_name: cellText(row, ['Nama ibu', 'mother_name']) || null,
          service_group: cellText(row, ['Kelompok pelayanan', 'service_group']) || null,
          notes: cellText(row, ['Catatan', 'notes']) || null,
          created_by: user.id,
        });
      }

      if (payloads.length === 0) {
        toast.error('Tidak ada baris dengan nama lengkap yang valid.');
        return;
      }

      for (let index = 0; index < payloads.length; index += 100) {
        const { error: insertError } = await supabase
          .from('members')
          .insert(payloads.slice(index, index + 100));
        if (insertError) throw new Error(insertError.message);
      }

      void logAudit(activeChurchId, 'jemaat.diimpor', 'member', null, {
        imported: payloads.length,
        skipped,
      });
      toast.success(
        `${payloads.length} jemaat diimpor.${skipped ? ` ${skipped} baris tanpa nama dilewati.` : ''}`,
      );
      await reload();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Gagal mengimpor data jemaat.');
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Data Jemaat"
          description={`Manajemen profil anggota, keluarga, wilayah, dan status baptisan${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
          actions={
            <>
              <button
                type="button"
                className="app-btn app-btn-ghost"
                onClick={() => downloadTemplate('template-jemaat.xlsx', IMPORT_HEADERS)}
              >
                <FileSpreadsheet className="h-4 w-4" /> Unduh template
              </button>
              {canManage && (
                <label className={`app-btn app-btn-ghost cursor-pointer ${importing ? 'opacity-60' : ''}`}>
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {importing ? 'Mengimpor...' : 'Impor Excel'}
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="sr-only"
                    disabled={importing}
                    onChange={handleImport}
                  />
                </label>
              )}
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportXlsx}>
                <Download className="h-4 w-4" /> Excel
              </button>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportPdf}>
                <FileText className="h-4 w-4" /> PDF
              </button>
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Role Anda: <strong className="text-navy">{role ? roleLabel(role) : '-'}</strong></span>
          <span aria-hidden="true">·</span>
          <span>{canManage ? 'Dapat mengelola data jemaat' : 'Hanya dapat melihat data jemaat'}</span>
        </div>

        {error && (
          <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:border-rose-900">{error}</div>
        )}

        {canManage && (
          <MemberForm
            key={editing?.id ?? 'new'}
            churchId={activeChurchId}
            editing={editing}
            families={familyRows.filter((family) => !family.deleted_at)}
            today={today}
            onSave={handleSave}
            onSaved={handleSaved}
            onCancel={() => setEditing(null)}
          />
        )}

        <section className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <Field label="Cari jemaat">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    className="app-input pl-9"
                    value={search}
                    placeholder="Nama, no. induk, telepon, atau email"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
              </Field>
            </div>
            <Field label="Status keanggotaan">
              <select className="app-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">Semua status</option>
                {MEMBERSHIP_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Rayon / wilayah">
              <select className="app-input" value={rayonFilter} onChange={(event) => setRayonFilter(event.target.value)}>
                <option value="">Semua rayon</option>
                {rayonOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </Field>
            <span className="ml-auto pb-2 text-xs text-muted">
              {filteredRows.length} dari {liveRows.length} jemaat
            </span>
          </div>

          {loading ? (
            <SkeletonTable rows={6} />
          ) : filteredRows.length === 0 ? (
            <EmptyState
              title="Tidak ada jemaat"
              description="Ubah filter atau tambahkan data jemaat baru."
              icon={Search}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-3 font-semibold">Foto</th>
                    <th className="px-3 py-3 font-semibold">Nama</th>
                    <th className="px-3 py-3 font-semibold">No. Induk</th>
                    <th className="px-3 py-3 font-semibold">Rayon</th>
                    <th className="px-3 py-3 font-semibold">Baptisan</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 font-semibold">Bergabung</th>
                    <th className="px-3 py-3 font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-surface">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-muted/60">
                      <td className="px-3 py-2.5">
                        {(() => {
                          const url = row.photo_url && isHttpUrl(row.photo_url) ? row.photo_url : photoUrls[row.id];
                          return url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={url} alt={row.full_name} className="h-9 w-9 rounded-full border border-line object-cover" />
                          ) : (
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-xs font-bold text-muted">
                              {row.full_name.slice(0, 1).toUpperCase()}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-navy">
                        {row.full_name}
                        {row.phone && <span className="block text-[11px] font-normal text-muted">{row.phone}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-muted">{row.member_number ?? '-'}</td>
                      <td className="px-3 py-2.5 text-muted">{row.rayon ?? row.sector ?? '-'}</td>
                      <td className="px-3 py-2.5 text-muted">{row.baptism_status === 'sudah' ? 'Sudah' : 'Belum'}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={row.membership_status} /></td>
                      <td className="px-3 py-2.5 text-muted">{formatDate(row.join_date)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                            onClick={() => handleMemberCard(row)}
                            title="Unduh kartu anggota"
                          >
                            <IdCard className="h-3.5 w-3.5" /> Kartu
                          </button>
                          {canViewHistory && (
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              onClick={() => setHistoryTarget(row)}
                            >
                              <History className="h-3.5 w-3.5" /> Riwayat
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              onClick={() => setEditing(row)}
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                              onClick={() => setDeleteTarget(row)}
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus data jemaat?"
        description={`Data ${deleteTarget?.full_name ?? ''} akan diarsipkan (soft delete) dan tidak lagi tampil dalam daftar.`}
        confirmLabel="Hapus data"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(historyTarget)}
        title={`Riwayat perubahan: ${historyTarget?.full_name ?? ''}`}
        onClose={() => setHistoryTarget(null)}
        wide
      >
        {historyLoading ? (
          <SkeletonTable rows={4} />
        ) : historyRows.length === 0 ? (
          <EmptyState title="Belum ada riwayat" description="Perubahan data jemaat akan tercatat di sini." icon={History} />
        ) : (
          <ul className="space-y-3">
            {historyRows.map((entry) => (
              <li key={entry.id} className="rounded-xl border border-line bg-surface p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-navy">{entry.action}</span>
                  <span className="text-[11px] text-muted">{formatDateTime(entry.created_at)}</span>
                </div>
                <p className="mt-1 break-all text-xs text-muted">{historyText(entry.changes)}</p>
                {entry.actor_id && (
                  <p className="mt-1 text-[10px] text-muted">Pelaku: {entry.actor_id.slice(0, 8)}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </main>
  );
}
