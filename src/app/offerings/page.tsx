'use client';

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  HandCoins,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useToast } from '@/context/ToastContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
import { useAutosave } from '@/hooks/useAutosave';
import { AutoForm } from '@/components/AutoForm';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SkeletonCards,
  SkeletonTable,
  StatCard,
  StatusBadge,
} from '@/components/ui';
import { FINANCE_ROLES, hasAnyRole } from '@/lib/permissions';
import { downloadXlsx } from '@/lib/excel';
import { downloadTablePdf } from '@/lib/pdf';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';

type OfferingRecord = {
  id: string;
  church_id: string;
  offering_date: string;
  category: string;
  amount: number;
  payment_method: string;
  donor_name?: string | null;
  donor_user_id?: string | null;
  is_anonymous?: boolean | null;
  proof_image_url?: string | null;
  proof_path?: string | null;
  status?: string | null;
  is_verified: boolean;
  verified_by?: string | null;
  verified_at?: string | null;
  notes?: string | null;
  private_note?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at?: string | null;
};

type OfferingFormValues = {
  offering_date: string;
  category: string;
  payment_method: string;
  amount: string;
  donor_name: string;
  is_anonymous: boolean;
  notes: string;
  private_note: string;
  proof_path: string;
};

type OfferingSummary = {
  total_verified: number;
  total_pending: number;
  count: number;
  by_category: Record<string, number>;
};

const CATEGORIES = [
  { value: 'persembahan_umum', label: 'Persembahan umum' },
  { value: 'perpuluhan', label: 'Perpuluhan' },
  { value: 'umum', label: 'Umum' },
  { value: 'persepuluhan', label: 'Persepuluhan' },
  { value: 'syukur', label: 'Syukur' },
  { value: 'misi', label: 'Misi' },
  { value: 'pembangunan', label: 'Pembangunan' },
  { value: 'khusus', label: 'Khusus' },
  { value: 'diakonia', label: 'Diakonia' },
  { value: 'lainnya', label: 'Lainnya' },
];

const PAYMENT_METHODS = [
  { value: 'tunai', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'qris', label: 'QRIS' },
];

const STATUS_OPTIONS = [
  { value: 'menunggu_verifikasi', label: 'Menunggu verifikasi' },
  { value: 'terverifikasi', label: 'Terverifikasi' },
  { value: 'ditolak', label: 'Ditolak' },
];

const BUCKET = 'church-documents';

function amountOf(row: OfferingRecord) {
  const value = Number(row.amount);
  return Number.isFinite(value) ? value : 0;
}

function statusOf(row: OfferingRecord) {
  return row.status ?? (row.is_verified ? 'terverifikasi' : 'menunggu_verifikasi');
}

function categoryLabel(value: string) {
  return CATEGORIES.find((item) => item.value === value)?.label ?? (value || '-');
}

function methodLabel(value: string) {
  return PAYMENT_METHODS.find((item) => item.value === value)?.label ?? (value || '-');
}

function donorLabel(row: OfferingRecord) {
  if (row.is_anonymous) return 'Anonim';
  return row.donor_name?.trim() || '-';
}

function isImagePath(path: string) {
  return /\.(png|jpe?g|webp)$/i.test(path);
}

function uniqueId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function OfferingForm({
  churchId,
  userId,
  draftKey,
  canManage,
  initialValues,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  churchId: string;
  userId: string;
  draftKey: string;
  canManage: boolean;
  initialValues: OfferingFormValues;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (values: OfferingFormValues) => Promise<string | null>;
}) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const autosave = useAutosave<OfferingFormValues>({
    key: draftKey,
    churchId,
    initialValues,
  });

  async function handleProofChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp', 'pdf'].includes(extension)) {
      toast.error('Bukti harus berupa gambar PNG/JPG/WebP atau PDF.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ukuran bukti maksimal 10 MB.');
      input.value = '';
      return;
    }

    setUploading(true);
    const path = `${churchId}/${userId}/offerings/${uniqueId()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
    setUploading(false);
    input.value = '';

    if (uploadError) {
      toast.error(`Gagal mengunggah bukti: ${uploadError.message}`);
      return;
    }

    autosave.setField('proof_path', path);
    toast.success('Bukti transfer berhasil diunggah.');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(autosave.values.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Nominal persembahan harus lebih dari 0.');
      return;
    }
    if (!autosave.values.offering_date) {
      toast.error('Tanggal persembahan wajib diisi.');
      return;
    }

    setSaving(true);
    const message = await onSubmit(autosave.values);
    setSaving(false);
    if (message) {
      toast.error(message);
      return;
    }
    await autosave.discardDraft();
  }

  return (
    <AutoForm
      status={autosave.status}
      lastSaved={autosave.lastSaved}
      error={autosave.error}
      conflict={autosave.conflict}
      onUseServer={autosave.useServerDraft}
      onUseLocal={autosave.useLocalDraft}
      onSubmit={handleSubmit}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Tanggal persembahan" required>
          <input
            type="date"
            className="app-input"
            value={autosave.values.offering_date}
            onChange={(event) => autosave.setField('offering_date', event.target.value)}
            required
          />
        </Field>
        <Field label="Kategori" required>
          <select
            className="app-input"
            value={autosave.values.category}
            onChange={(event) => autosave.setField('category', event.target.value)}
            required
          >
            {CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Metode pembayaran" required>
          <select
            className="app-input"
            value={autosave.values.payment_method}
            onChange={(event) => autosave.setField('payment_method', event.target.value)}
            required
          >
            {PAYMENT_METHODS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Nominal (Rp)" required>
          <input
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            className="app-input"
            placeholder="0"
            value={autosave.values.amount}
            onChange={(event) => autosave.setField('amount', event.target.value)}
            required
          />
        </Field>
        <Field label="Nama pemberi" hint="Kosongkan jika ingin anonim.">
          <input
            type="text"
            className="app-input"
            placeholder="Nama jemaat"
            value={autosave.values.donor_name}
            onChange={(event) => autosave.setField('donor_name', event.target.value)}
            disabled={autosave.values.is_anonymous}
          />
        </Field>
        <div className="flex items-end pb-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--navy)]"
              checked={autosave.values.is_anonymous}
              onChange={(event) => autosave.setField('is_anonymous', event.target.checked)}
            />
            Sembunyikan identitas pemberi (anonim)
          </label>
        </div>
        <div className="sm:col-span-2">
          <Field label="Catatan" hint="Catatan ini terlihat oleh tim yang berhak.">
            <textarea
              className="app-input min-h-20"
              rows={3}
              placeholder="Contoh: Persembahan minggu pertama"
              value={autosave.values.notes}
              onChange={(event) => autosave.setField('notes', event.target.value)}
            />
          </Field>
        </div>
        {canManage && (
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Catatan privat" hint="Hanya bendahara/admin/owner yang melihat catatan ini.">
              <textarea
                className="app-input min-h-16"
                rows={2}
                placeholder="Contoh: Bukti transfer sudah dicek"
                value={autosave.values.private_note}
                onChange={(event) => autosave.setField('private_note', event.target.value)}
              />
            </Field>
          </div>
        )}
        <div className="sm:col-span-2 lg:col-span-3">
          <Field label="Bukti transfer" hint="PNG, JPG, WebP, atau PDF maksimal 10 MB. Disimpan di penyimpanan privat.">
            <div className="flex flex-wrap items-center gap-3">
              <label className="app-btn app-btn-ghost cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Mengunggah...' : autosave.values.proof_path ? 'Ganti bukti' : 'Pilih bukti'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="sr-only"
                  disabled={uploading}
                  onChange={handleProofChange}
                />
              </label>
              {autosave.values.proof_path && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Bukti terunggah: {autosave.values.proof_path.split('/').pop()}
                </span>
              )}
            </div>
          </Field>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        {onCancel && (
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel} disabled={saving}>
            Batal
          </button>
        )}
        <button type="submit" className="app-btn app-btn-primary" disabled={saving || uploading}>
          {saving ? 'Menyimpan...' : submitLabel}
        </button>
      </div>
    </AutoForm>
  );
}

export default function OfferingsPage() {
  const { user } = useAuth();
  const { activeChurch, activeChurchId } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<OfferingRecord>('offerings');

  const [summaryState, setSummaryState] = useState<{
    churchId: string;
    data: OfferingSummary | null;
    error: string | null;
  } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<OfferingRecord | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [detail, setDetail] = useState<OfferingRecord | null>(null);
  const [proofPreview, setProofPreview] = useState<{ row: OfferingRecord; url: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OfferingRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canManage = hasAnyRole(role, FINANCE_ROLES);

  useEffect(() => {
    let active = true;
    if (!activeChurchId) return;

    void supabase
      .rpc('get_offering_summary', { p_church_id: activeChurchId })
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        if (rpcError) {
          setSummaryState({ churchId: activeChurchId, data: null, error: rpcError.message });
          return;
        }
        const raw = (data ?? {}) as unknown as Record<string, unknown>;
        setSummaryState({
          churchId: activeChurchId,
          error: null,
          data: {
            total_verified: toNumber(raw.total_verified),
            total_pending: toNumber(raw.total_pending),
            count: toNumber(raw.count),
            by_category:
              raw.by_category && typeof raw.by_category === 'object'
                ? (raw.by_category as Record<string, number>)
                : {},
          },
        });
      });

    return () => {
      active = false;
    };
  }, [activeChurchId]);

  const summaryForChurch = summaryState?.churchId === activeChurchId ? summaryState : null;
  const summary = summaryForChurch?.data ?? null;
  const summaryError = summaryForChurch?.error ?? null;

  const activeRows = useMemo(
    () => rows.filter((row) => !row.deleted_at),
    [rows],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (query) {
        const haystack = [donorLabel(row), categoryLabel(row.category), row.notes ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (categoryFilter && row.category !== categoryFilter) return false;
      if (statusFilter && statusOf(row) !== statusFilter) return false;
      if (methodFilter && row.payment_method !== methodFilter) return false;
      if (dateFrom && row.offering_date < dateFrom) return false;
      if (dateTo && row.offering_date > dateTo) return false;
      return true;
    });
  }, [activeRows, search, categoryFilter, statusFilter, methodFilter, dateFrom, dateTo]);

  const canSeeAmount = useCallback(
    (row: OfferingRecord) => canManage || (Boolean(user) && row.donor_user_id === user?.id),
    [canManage, user],
  );

  const displayedAmount = useCallback(
    (row: OfferingRecord) => (canSeeAmount(row) ? formatCurrency(amountOf(row)) : 'Disembunyikan'),
    [canSeeAmount],
  );

  const formInitialValues = useMemo<OfferingFormValues>(
    () =>
      editing
        ? {
            offering_date: editing.offering_date ?? today,
            category: editing.category || 'persembahan_umum',
            payment_method: editing.payment_method || 'tunai',
            amount: String(amountOf(editing)),
            donor_name: editing.donor_name ?? '',
            is_anonymous: Boolean(editing.is_anonymous),
            notes: editing.notes ?? '',
            private_note: editing.private_note ?? '',
            proof_path: editing.proof_path ?? '',
          }
        : {
            offering_date: today,
            category: 'persembahan_umum',
            payment_method: 'tunai',
            amount: '',
            donor_name: '',
            is_anonymous: false,
            notes: '',
            private_note: '',
            proof_path: '',
          },
    [editing, today],
  );

  function openCreateForm() {
    if (!canManage) return;
    setEditing(null);
    setShowForm(true);
  }

  function openEditForm(row: OfferingRecord) {
    setEditing(row);
    setShowForm(true);
  }

  async function handleSubmit(values: OfferingFormValues): Promise<string | null> {
    if (!activeChurchId || !user) return 'Gereja aktif atau akun pengguna tidak ditemukan.';

    const payload: Record<string, unknown> = {
      offering_date: values.offering_date,
      category: values.category,
      payment_method: values.payment_method,
      amount: Number(values.amount),
      donor_name: values.is_anonymous ? null : values.donor_name.trim() || null,
      is_anonymous: values.is_anonymous,
      notes: values.notes.trim() || null,
      private_note: canManage ? values.private_note.trim() || null : null,
      proof_path: values.proof_path || null,
    };

    const query = editing
      ? supabase
          .from('offerings')
          .update(payload)
          .eq('id', editing.id)
          .eq('church_id', activeChurchId)
          .select('id')
          .maybeSingle()
      : supabase
          .from('offerings')
          .insert({
            ...payload,
            church_id: activeChurchId,
            donor_user_id: user.id,
            status: 'menunggu_verifikasi',
            is_verified: false,
          })
          .select('id')
          .maybeSingle();

    const { data, error: writeError } = await query;
    if (writeError) return writeError.message;

    void logAudit(
      activeChurchId,
      editing ? 'persembahan.diubah' : 'persembahan.ditambah',
      'offering',
      data?.id ?? editing?.id ?? null,
      { category: values.category, offering_date: values.offering_date },
    );

    toast.success(editing ? 'Persembahan diperbarui.' : 'Persembahan berhasil dicatat.');
    setShowForm(false);
    setEditing(null);
    await reload();
    return null;
  }

  async function handleVerification(row: OfferingRecord, mode: 'verifikasi' | 'tolak' | 'batal') {
    if (!activeChurchId || !canManage) return;
    setBusyId(row.id);

    const payload: Record<string, unknown> =
      mode === 'verifikasi'
        ? {
            is_verified: true,
            status: 'terverifikasi',
            verified_by: user?.id ?? null,
            verified_at: new Date().toISOString(),
          }
        : mode === 'tolak'
          ? {
              is_verified: false,
              status: 'ditolak',
              verified_by: null,
              verified_at: null,
            }
          : {
              is_verified: false,
              status: 'menunggu_verifikasi',
              verified_by: null,
              verified_at: null,
            };

    const { error: updateError } = await supabase
      .from('offerings')
      .update(payload)
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);

    if (updateError) {
      toast.error(`Gagal memperbarui status: ${updateError.message}`);
      return;
    }

    void logAudit(
      activeChurchId,
      mode === 'verifikasi'
        ? 'persembahan.diverifikasi'
        : mode === 'tolak'
          ? 'persembahan.ditolak'
          : 'persembahan.batal_verifikasi',
      'offering',
      row.id,
      { status: mode },
    );

    toast.success(
      mode === 'verifikasi'
        ? 'Persembahan terverifikasi.'
        : mode === 'tolak'
          ? 'Persembahan ditolak.'
          : 'Verifikasi dibatalkan.',
    );
    await reload();
  }

  async function handleSoftDelete() {
    const row = deleteTarget;
    if (!row || !activeChurchId || !canManage) return;
    setBusyId(row.id);

    const { error: deleteError } = await supabase
      .from('offerings')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);

    if (deleteError) {
      toast.error(`Gagal menghapus persembahan: ${deleteError.message}`);
      return;
    }

    void logAudit(activeChurchId, 'persembahan.dihapus', 'offering', row.id, {
      category: row.category,
    });
    toast.success('Persembahan dihapus dari daftar.');
    setDeleteTarget(null);
    if (detail?.id === row.id) setDetail(null);
    await reload();
  }

  async function getSignedUrl(path: string) {
    const { data, error: signedError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 60 * 60);
    if (signedError || !data?.signedUrl) {
      toast.error(`Gagal membuka bukti: ${signedError?.message ?? 'URL tidak tersedia'}`);
      return null;
    }
    return data.signedUrl;
  }

  async function handleOpenProof(row: OfferingRecord) {
    if (!row.proof_path) return;
    if (!canSeeAmount(row)) {
      toast.error('Anda tidak memiliki akses ke bukti persembahan ini.');
      return;
    }
    const url = await getSignedUrl(row.proof_path);
    if (url) setProofPreview({ row, url });
  }

  async function handleDownloadProof(row: OfferingRecord) {
    if (!row.proof_path) return;
    if (!canSeeAmount(row)) {
      toast.error('Anda tidak memiliki akses ke bukti persembahan ini.');
      return;
    }
    const url = await getSignedUrl(row.proof_path);
    if (!url) return;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.download = `bukti-${row.offering_date}-${row.id.slice(0, 8)}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function handleCopyAccount() {
    const account = activeChurch?.bank_account_number;
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.info(`Nomor rekening: ${account}`);
    }
  }

  function exportRows() {
    return filteredRows.map((row) => ({
      Tanggal: formatDate(row.offering_date),
      Kategori: categoryLabel(row.category),
      Pemberi: donorLabel(row),
      Nominal: displayedAmount(row),
      'Metode bayar': methodLabel(row.payment_method),
      Status: statusOf(row),
      Catatan: row.notes ?? '',
      Bukti: row.proof_path ? 'Ada' : 'Tidak ada',
    }));
  }

  function handleExportExcel() {
    downloadXlsx(`persembahan-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      { name: 'Persembahan', rows: exportRows() },
    ]);
    toast.success('Excel persembahan diunduh.');
  }

  function handleExportPdf() {
    downloadTablePdf(
      `persembahan-${activeChurch?.slug ?? 'gereja'}.pdf`,
      'Laporan Persembahan',
      ['Tanggal', 'Kategori', 'Pemberi', 'Nominal', 'Metode', 'Status'],
      filteredRows.map((row) => [
        formatDate(row.offering_date),
        categoryLabel(row.category),
        donorLabel(row),
        displayedAmount(row),
        methodLabel(row.payment_method),
        statusOf(row),
      ]),
      `${activeChurch?.name ?? 'Gereja'} · ${filteredRows.length} transaksi`,
    );
    toast.success('PDF persembahan diunduh.');
  }

  const loadingPage = loading || membershipLoading;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title="Persembahan Digital"
          description={`Pencatatan, verifikasi, dan rekap persembahan${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
          actions={
            <>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportExcel}>
                <Download className="h-3.5 w-3.5" /> Excel
              </button>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportPdf}>
                <FileText className="h-3.5 w-3.5" /> PDF
              </button>
              {canManage && (
                <button type="button" className="app-btn app-btn-primary" onClick={openCreateForm}>
                  <HandCoins className="h-3.5 w-3.5" /> Catat persembahan
                </button>
              )}
            </>
          }
        />

        {loadingPage ? (
          <>
            <SkeletonCards count={3} />
            <SkeletonTable rows={6} />
          </>
        ) : (
          <>
            {error && (
              <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:text-rose-300">
                Gagal memuat data persembahan: {error}
              </div>
            )}

            <section className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Total terverifikasi"
                value={summary ? formatCurrency(summary.total_verified) : '—'}
                icon={CheckCircle2}
                tone="green"
                hint={summaryError ?? 'Dari ringkasan gereja'}
              />
              <StatCard
                label="Menunggu verifikasi"
                value={summary ? formatCurrency(summary.total_pending) : '—'}
                icon={RotateCcw}
                tone="gold"
              />
              <StatCard
                label="Jumlah transaksi"
                value={summary ? String(summary.count) : '—'}
                icon={HandCoins}
                tone="navy"
                hint="Seluruh persembahan tercatat"
              />
            </section>

            <Card title="Informasi pembayaran gereja" description="Gunakan rekening/QRIS resmi gereja sebelum mengunggah bukti transfer.">
              <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="app-label">Bank</dt>
                    <dd className="font-medium">{activeChurch?.bank_name || '-'}</dd>
                  </div>
                  <div>
                    <dt className="app-label">Atas nama</dt>
                    <dd className="font-medium">{activeChurch?.bank_account_holder || '-'}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="app-label">Nomor rekening</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold tracking-wide">
                        {activeChurch?.bank_account_number || '-'}
                      </span>
                      {activeChurch?.bank_account_number && (
                        <button
                          type="button"
                          className="app-btn app-btn-ghost"
                          onClick={() => void handleCopyAccount()}
                        >
                          <Copy className="h-3.5 w-3.5" /> {copied ? 'Tersalin' : 'Salin'}
                        </button>
                      )}
                    </dd>
                  </div>
                </dl>
                <div className="text-center">
                  <p className="app-label">QRIS</p>
                  {activeChurch?.qris_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeChurch.qris_image_url}
                      alt="QRIS gereja"
                      className="mx-auto h-36 w-36 rounded-xl border border-line bg-white object-contain p-2"
                    />
                  ) : (
                    <p className="rounded-xl border border-dashed border-line px-4 py-8 text-xs text-muted">
                      QRIS belum diisi.
                    </p>
                  )}
                  <Link href="/profil-gereja" className="mt-2 inline-block text-xs font-semibold text-navy underline">
                    Ubah di profil gereja
                  </Link>
                </div>
              </div>
            </Card>

            {canManage && showForm && (
              <Card
                title={editing ? 'Ubah persembahan' : 'Catat persembahan baru'}
                description="Draf form tersimpan otomatis; bukti transfer disimpan di storage privat."
              >
                <OfferingForm
                  key={`${editing?.id ?? 'baru'}-${draftKey(editing)}`}
                  churchId={activeChurchId ?? ''}
                  userId={user?.id ?? ''}
                  draftKey={`offering:${editing?.id ?? 'baru'}`}
                  canManage={canManage}
                  initialValues={formInitialValues}
                  submitLabel={editing ? 'Simpan perubahan' : 'Simpan persembahan'}
                  onCancel={() => {
                    setShowForm(false);
                    setEditing(null);
                  }}
                  onSubmit={handleSubmit}
                />
              </Card>
            )}

            <Card title="Daftar persembahan" description={`Menampilkan ${filteredRows.length} dari ${activeRows.length} catatan.`}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <div>
                  <label className="app-label">Pencarian</label>
                  <input
                    type="search"
                    className="app-input"
                    placeholder="Nama/kategori/catatan"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div>
                  <label className="app-label">Kategori</label>
                  <select className="app-input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                    <option value="">Semua kategori</option>
                    {CATEGORIES.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="app-label">Status</label>
                  <select className="app-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="">Semua status</option>
                    {STATUS_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="app-label">Metode</label>
                  <select className="app-input" value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
                    <option value="">Semua metode</option>
                    {PAYMENT_METHODS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="app-label">Dari tanggal</label>
                  <input type="date" className="app-input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
                </div>
                <div>
                  <label className="app-label">Sampai tanggal</label>
                  <input type="date" className="app-input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                {filteredRows.length === 0 ? (
                  <EmptyState
                    title="Tidak ada persembahan"
                    description="Belum ada data yang cocok dengan filter yang dipilih."
                    icon={HandCoins}
                    action={
                      canManage ? (
                        <button type="button" className="app-btn app-btn-primary" onClick={openCreateForm}>
                          Catat persembahan
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-3 font-semibold">Tanggal</th>
                        <th className="px-3 py-3 font-semibold">Kategori</th>
                        <th className="px-3 py-3 font-semibold">Pemberi</th>
                        <th className="px-3 py-3 font-semibold">Nominal</th>
                        <th className="px-3 py-3 font-semibold">Metode</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-3 py-3 font-semibold">Bukti</th>
                        <th className="px-3 py-3 font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredRows.map((row) => (
                        <tr key={row.id} className="hover:bg-surface-muted/60">
                          <td className="whitespace-nowrap px-3 py-3">{formatDate(row.offering_date)}</td>
                          <td className="px-3 py-3">{categoryLabel(row.category)}</td>
                          <td className="px-3 py-3">{donorLabel(row)}</td>
                          <td className="whitespace-nowrap px-3 py-3 font-medium">{displayedAmount(row)}</td>
                          <td className="px-3 py-3">{methodLabel(row.payment_method)}</td>
                          <td className="px-3 py-3"><StatusBadge status={statusOf(row)} /></td>
                          <td className="px-3 py-3">
                            {row.proof_path && canSeeAmount(row) ? (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost"
                                onClick={() => void handleOpenProof(row)}
                              >
                                <Eye className="h-3.5 w-3.5" /> Lihat
                              </button>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button type="button" className="app-btn app-btn-ghost" onClick={() => setDetail(row)}>
                                Detail
                              </button>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    className="app-btn app-btn-ghost"
                                    disabled={busyId === row.id}
                                    onClick={() => openEditForm(row)}
                                  >
                                    <Pencil className="h-3.5 w-3.5" /> Ubah
                                  </button>
                                  {statusOf(row) === 'terverifikasi' ? (
                                    <button
                                      type="button"
                                      className="app-btn app-btn-ghost"
                                      disabled={busyId === row.id}
                                      onClick={() => void handleVerification(row, 'batal')}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" /> Batal verifikasi
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="app-btn app-btn-ghost"
                                      disabled={busyId === row.id}
                                      onClick={() => void handleVerification(row, 'verifikasi')}
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" /> Verifikasi
                                    </button>
                                  )}
                                  {statusOf(row) !== 'ditolak' && (
                                    <button
                                      type="button"
                                      className="app-btn app-btn-ghost"
                                      disabled={busyId === row.id}
                                      onClick={() => void handleVerification(row, 'tolak')}
                                    >
                                      <XCircle className="h-3.5 w-3.5" /> Tolak
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="app-btn app-btn-ghost text-rose-600 dark:text-rose-300"
                                    disabled={busyId === row.id}
                                    onClick={() => setDeleteTarget(row)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" /> Hapus
                                  </button>
                                </>
                              )}
                              {row.proof_path && canSeeAmount(row) && (
                                <button
                                  type="button"
                                  className="app-btn app-btn-ghost"
                                  disabled={busyId === row.id}
                                  onClick={() => void handleDownloadProof(row)}
                                >
                                  <Download className="h-3.5 w-3.5" /> Unduh bukti
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>

            {summary && Object.keys(summary.by_category).length > 0 && (
              <Card title="Ringkasan per kategori" description="Agar jemaat tidak melihat nominal per transaksi orang lain, hanya total agregat yang ditampilkan.">
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(summary.by_category).map(([key, value]) => (
                    <li key={key} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/40 px-4 py-3 text-sm">
                      <span>{categoryLabel(key)}</span>
                      <span className="font-semibold">{formatCurrency(toNumber(value))}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </div>

      <Modal open={Boolean(detail)} title="Detail persembahan" onClose={() => setDetail(null)}>
        {detail && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="app-label">Tanggal</dt>
              <dd>{formatDate(detail.offering_date)}</dd>
            </div>
            <div>
              <dt className="app-label">Status</dt>
              <dd><StatusBadge status={statusOf(detail)} /></dd>
            </div>
            <div>
              <dt className="app-label">Kategori</dt>
              <dd>{categoryLabel(detail.category)}</dd>
            </div>
            <div>
              <dt className="app-label">Metode</dt>
              <dd>{methodLabel(detail.payment_method)}</dd>
            </div>
            <div>
              <dt className="app-label">Pemberi</dt>
              <dd>{canManage && detail.donor_name ? detail.donor_name : donorLabel(detail)}</dd>
            </div>
            <div>
              <dt className="app-label">Nominal</dt>
              <dd className="font-semibold">{displayedAmount(detail)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="app-label">Catatan</dt>
              <dd>{detail.notes || '-'}</dd>
            </div>
            {canManage && (
              <div className="sm:col-span-2">
                <dt className="app-label">Catatan privat</dt>
                <dd>{detail.private_note || '-'}</dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="app-label">Dibuat</dt>
              <dd className="text-muted">{formatDateTime(detail.created_at)}</dd>
            </div>
            {detail.verified_at && (
              <div className="sm:col-span-2">
                <dt className="app-label">Diverifikasi</dt>
                <dd className="text-muted">{formatDateTime(detail.verified_at)}</dd>
              </div>
            )}
          </dl>
        )}
      </Modal>

      <Modal open={Boolean(proofPreview)} title="Bukti transfer" onClose={() => setProofPreview(null)} wide>
        {proofPreview && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Tautan privat berlaku 1 jam · {formatDate(proofPreview.row.offering_date)} ·{' '}
              {donorLabel(proofPreview.row)}
            </p>
            {isImagePath(proofPreview.row.proof_path ?? '') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={proofPreview.url}
                alt="Bukti transfer"
                className="mx-auto max-h-[70vh] w-auto rounded-xl border border-line bg-white object-contain"
              />
            ) : (
              <a
                href={proofPreview.url}
                target="_blank"
                rel="noreferrer"
                className="app-btn app-btn-primary"
              >
                <FileText className="h-3.5 w-3.5" /> Buka bukti PDF
              </a>
            )}
            <div className="flex justify-end">
              <button type="button" className="app-btn app-btn-ghost" onClick={() => setProofPreview(null)}>
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus persembahan?"
        description={`Catatan ${formatDate(deleteTarget?.offering_date ?? '')} akan disembunyikan dari daftar (soft delete).`}
        confirmLabel="Hapus"
        loading={busyId === deleteTarget?.id}
        onConfirm={() => void handleSoftDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}

function draftKey(row: OfferingRecord | null) {
  return row?.id ?? 'baru';
}
