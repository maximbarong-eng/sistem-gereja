'use client';

import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useChurch } from '@/context/ChurchContext';
import { useToast } from '@/context/ToastContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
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
import { ADMIN_ROLES, ASSET_MANAGER_ROLES, hasAnyRole } from '@/lib/permissions';
import { downloadXlsx } from '@/lib/excel';
import { downloadTablePdf } from '@/lib/pdf';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format';
import type { Asset, AssetMaintenance } from '@/lib/types';

type AssetFormValues = {
  asset_code: string;
  name: string;
  category: string;
  quantity: string;
  purchase_date: string;
  purchase_price: string;
  condition_status: string;
  status: string;
  location: string;
  responsible_person: string;
  notes: string;
  photo_url: string;
};

type MaintenanceFormValues = {
  maintenance_date: string;
  description: string;
  cost: string;
  performed_by: string;
};

const CATEGORIES = [
  'Elektronik',
  'Furnitur',
  'Gedung',
  'Kendaraan',
  'Alat musik',
  'Komputer & jaringan',
  'Perlengkapan ibadah',
  'Lainnya',
];

const CONDITIONS = ['baik', 'rusak', 'perbaikan', 'hilang'];
const ASSET_STATUSES = ['aktif', 'nonaktif'];
const STORAGE_BUCKET = 'church-assets';

function emptyAssetForm(): AssetFormValues {
  return {
    asset_code: '',
    name: '',
    category: '',
    quantity: '1',
    purchase_date: '',
    purchase_price: '',
    condition_status: 'baik',
    status: 'aktif',
    location: '',
    responsible_person: '',
    notes: '',
    photo_url: '',
  };
}

function toAssetForm(row: Asset): AssetFormValues {
  return {
    asset_code: row.asset_code ?? '',
    name: row.name ?? '',
    category: row.category ?? '',
    quantity: String(row.quantity ?? 1),
    purchase_date: row.purchase_date ?? '',
    purchase_price: row.purchase_price != null ? String(row.purchase_price) : '',
    condition_status: row.condition_status || 'baik',
    status: row.status || 'aktif',
    location: row.location ?? '',
    responsible_person: row.responsible_person ?? '',
    notes: row.notes ?? '',
    photo_url: row.photo_url ?? '',
  };
}

function quantityOf(row: Asset) {
  const value = Number(row.quantity);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function priceOf(row: Asset) {
  const value = Number(row.purchase_price);
  return Number.isFinite(value) ? value : 0;
}

function assetValue(row: Asset) {
  return priceOf(row) * quantityOf(row);
}

function uniqueId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function AssetForm({
  churchId,
  canUploadPhoto,
  initialValues,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  churchId: string;
  canUploadPhoto: boolean;
  initialValues: AssetFormValues;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (values: AssetFormValues) => Promise<string | null>;
}) {
  const toast = useToast();
  const [values, setValues] = useState<AssetFormValues>(initialValues);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  function setField<K extends keyof AssetFormValues>(key: K, value: AssetFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      toast.error('Foto aset harus berupa PNG, JPG, atau WebP.');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 5 MB.');
      input.value = '';
      return;
    }

    setUploading(true);
    const path = `${churchId}/assets/${uniqueId()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    setUploading(false);
    input.value = '';

    if (uploadError) {
      toast.error(`Gagal mengunggah foto: ${uploadError.message}`);
      return;
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    setField('photo_url', data.publicUrl);
    toast.success('Foto aset berhasil diunggah.');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.asset_code.trim() || !values.name.trim()) {
      toast.error('Kode dan nama aset wajib diisi.');
      return;
    }
    const quantity = Number(values.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error('Jumlah aset harus berupa bilangan bulat minimal 1.');
      return;
    }
    if (values.purchase_price && Number(values.purchase_price) < 0) {
      toast.error('Harga beli tidak boleh negatif.');
      return;
    }

    setSaving(true);
    const message = await onSubmit(values);
    setSaving(false);
    if (message) toast.error(message);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Kode aset" required hint="Unik di dalam gereja, misalnya AST-2026-001.">
          <input
            className="app-input"
            value={values.asset_code}
            onChange={(event) => setField('asset_code', event.target.value)}
            placeholder="AST-2026-001"
            required
          />
        </Field>
        <Field label="Nama aset" required>
          <input
            className="app-input"
            value={values.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="Contoh: Meja rapat"
            required
          />
        </Field>
        <Field label="Kategori">
          <input
            className="app-input"
            list="asset-category-options"
            value={values.category}
            onChange={(event) => setField('category', event.target.value)}
            placeholder="Pilih atau ketik kategori"
          />
          <datalist id="asset-category-options">
            {CATEGORIES.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </Field>
        <Field label="Jumlah" required>
          <input
            type="number"
            min="1"
            step="1"
            className="app-input"
            value={values.quantity}
            onChange={(event) => setField('quantity', event.target.value)}
            required
          />
        </Field>
        <Field label="Tanggal beli">
          <input
            type="date"
            className="app-input"
            value={values.purchase_date}
            onChange={(event) => setField('purchase_date', event.target.value)}
          />
        </Field>
        <Field label="Harga beli per unit (Rp)">
          <input
            type="number"
            min="0"
            step="1"
            className="app-input"
            value={values.purchase_price}
            onChange={(event) => setField('purchase_price', event.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label="Kondisi" required>
          <select
            className="app-input"
            value={values.condition_status}
            onChange={(event) => setField('condition_status', event.target.value)}
          >
            {CONDITIONS.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </Field>
        <Field label="Status penggunaan" required>
          <select
            className="app-input"
            value={values.status}
            onChange={(event) => setField('status', event.target.value)}
          >
            {ASSET_STATUSES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </Field>
        <Field label="Lokasi">
          <input
            className="app-input"
            value={values.location}
            onChange={(event) => setField('location', event.target.value)}
            placeholder="Contoh: Ruang rapat lantai 2"
          />
        </Field>
        <Field label="Penanggung jawab">
          <input
            className="app-input"
            value={values.responsible_person}
            onChange={(event) => setField('responsible_person', event.target.value)}
            placeholder="Nama penanggung jawab"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Catatan">
            <textarea
              className="app-input min-h-20"
              rows={3}
              value={values.notes}
              onChange={(event) => setField('notes', event.target.value)}
              placeholder="Keterangan tambahan aset"
            />
          </Field>
        </div>
      </div>

      <Field label="Foto aset" hint="PNG, JPG, atau WebP maksimal 5 MB. Hanya owner/pendeta/pengurus yang dapat mengunggah foto.">
        <div className="flex flex-wrap items-center gap-4">
          {values.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={values.photo_url}
              alt="Pratinjau aset"
              className="h-20 w-20 rounded-xl border border-line bg-surface object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-line text-muted">
              <ImagePlus className="h-5 w-5" />
            </div>
          )}
          {canUploadPhoto && (
            <label className="app-btn app-btn-ghost cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5" />
              {uploading ? 'Mengunggah...' : values.photo_url ? 'Ganti foto' : 'Pilih foto'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={handlePhotoChange}
              />
            </label>
          )}
        </div>
      </Field>

      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="app-btn app-btn-ghost" onClick={onCancel} disabled={saving}>
          Batal
        </button>
        <button type="submit" className="app-btn app-btn-primary" disabled={saving || uploading}>
          {saving ? 'Menyimpan...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function AssetsPage() {
  const { activeChurch, activeChurchId } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<Asset>('assets');
  const {
    rows: maintenanceRows,
    loading: maintenanceLoading,
    reload: reloadMaintenance,
  } = useTenantRecords<AssetMaintenance>('asset_maintenance');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [maintenanceForm, setMaintenanceForm] = useState<MaintenanceFormValues>({
    maintenance_date: today,
    description: '',
    cost: '',
    performed_by: '',
  });
  const [photoPreview, setPhotoPreview] = useState<Asset | null>(null);

  const canManage = hasAnyRole(role, ASSET_MANAGER_ROLES);
  const canUploadPhoto = hasAnyRole(role, ADMIN_ROLES);

  const activeRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);

  const categoryOptions = useMemo(
    () =>
      Array.from(new Set(activeRows.map((row) => row.category).filter(Boolean) as string[]))
        .sort()
        .map((value) => ({ value, label: value })),
    [activeRows],
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (
        query &&
        ![
          row.asset_code,
          row.name,
          row.location ?? '',
          row.responsible_person ?? '',
          row.category ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      if (categoryFilter && row.category !== categoryFilter) return false;
      if (conditionFilter && row.condition_status !== conditionFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      return true;
    });
  }, [activeRows, search, categoryFilter, conditionFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      totalItems: activeRows.reduce((sum, row) => sum + quantityOf(row), 0),
      totalValue: activeRows.reduce((sum, row) => sum + assetValue(row), 0),
      good: activeRows.filter((row) => row.condition_status === 'baik').length,
      attention: activeRows.filter((row) => ['rusak', 'perbaikan', 'hilang'].includes(row.condition_status)).length,
    }),
    [activeRows],
  );

  const formInitialValues = useMemo(
    () => (editing ? toAssetForm(editing) : emptyAssetForm()),
    [editing],
  );

  function openCreateForm() {
    setEditing(null);
    setShowForm(true);
  }

  function openEditForm(row: Asset) {
    setEditing(row);
    setShowForm(true);
  }

  async function handleSubmit(values: AssetFormValues): Promise<string | null> {
    if (!activeChurchId || !canManage) return 'Anda tidak memiliki akses untuk mengelola aset.';

    const duplicate = activeRows.find(
      (row) =>
        row.id !== editing?.id &&
        row.asset_code.trim().toLowerCase() === values.asset_code.trim().toLowerCase(),
    );
    if (duplicate) return `Kode ${values.asset_code} sudah digunakan oleh aset lain.`;

    const payload: Record<string, unknown> = {
      asset_code: values.asset_code.trim(),
      name: values.name.trim(),
      category: values.category.trim() || null,
      quantity: Number(values.quantity),
      purchase_date: values.purchase_date || null,
      purchase_price: values.purchase_price ? Number(values.purchase_price) : null,
      condition_status: values.condition_status,
      status: values.status,
      location: values.location.trim() || null,
      responsible_person: values.responsible_person.trim() || null,
      notes: values.notes.trim() || null,
      photo_url: values.photo_url || null,
    };

    const query = editing
      ? supabase
          .from('assets')
          .update(payload)
          .eq('id', editing.id)
          .eq('church_id', activeChurchId)
          .select('id')
          .maybeSingle()
      : supabase
          .from('assets')
          .insert({ ...payload, church_id: activeChurchId })
          .select('id')
          .maybeSingle();

    const { data, error: writeError } = await query;
    if (writeError) return writeError.message;

    void logAudit(
      activeChurchId,
      editing ? 'aset.diubah' : 'aset.ditambah',
      'asset',
      data?.id ?? editing?.id ?? null,
      { asset_code: values.asset_code.trim(), name: values.name.trim() },
    );

    toast.success(editing ? 'Aset diperbarui.' : 'Aset ditambahkan.');
    setShowForm(false);
    setEditing(null);
    await reload();
    return null;
  }

  async function handleSoftDelete() {
    const row = deleteTarget;
    if (!row || !activeChurchId || !canManage) return;
    setBusyId(row.id);

    const { error: deleteError } = await supabase
      .from('assets')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);

    if (deleteError) {
      toast.error(`Gagal menghapus aset: ${deleteError.message}`);
      return;
    }

    void logAudit(activeChurchId, 'aset.dihapus', 'asset', row.id, { asset_code: row.asset_code });
    toast.success('Aset dihapus dari inventaris.');
    setDeleteTarget(null);
    if (selectedAsset?.id === row.id) setSelectedAsset(null);
    await reload();
  }

  async function handleAddMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeChurchId || !selectedAsset || !canManage) return;
    if (!maintenanceForm.description.trim()) {
      toast.error('Deskripsi pemeliharaan wajib diisi.');
      return;
    }
    if (maintenanceForm.cost && Number(maintenanceForm.cost) < 0) {
      toast.error('Biaya pemeliharaan tidak boleh negatif.');
      return;
    }

    setBusyId(selectedAsset.id);
    const { error: insertError } = await supabase.from('asset_maintenance').insert({
      church_id: activeChurchId,
      asset_id: selectedAsset.id,
      maintenance_date: maintenanceForm.maintenance_date || today,
      description: maintenanceForm.description.trim(),
      cost: maintenanceForm.cost ? Number(maintenanceForm.cost) : null,
      performed_by: maintenanceForm.performed_by.trim() || null,
    });
    setBusyId(null);

    if (insertError) {
      toast.error(`Gagal menambah pemeliharaan: ${insertError.message}`);
      return;
    }

    void logAudit(activeChurchId, 'aset.pemeliharaan_ditambah', 'asset', selectedAsset.id, {
      asset_code: selectedAsset.asset_code,
    });
    toast.success('Riwayat pemeliharaan ditambahkan.');
    setMaintenanceForm({ maintenance_date: today, description: '', cost: '', performed_by: '' });
    await Promise.all([reloadMaintenance(), reload()]);
  }

  function handleExportExcel() {
    const visibleIds = new Set(filteredRows.map((row) => row.id));
    downloadXlsx(`inventaris-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Aset',
        rows: filteredRows.map((row) => ({
          'Kode aset': row.asset_code,
          Nama: row.name,
          Kategori: row.category ?? '',
          Jumlah: quantityOf(row),
          Kondisi: row.condition_status,
          Status: row.status,
          Lokasi: row.location ?? '',
          'Penanggung jawab': row.responsible_person ?? '',
          'Tanggal beli': formatDate(row.purchase_date),
          'Harga satuan': priceOf(row),
          'Nilai total': assetValue(row),
          Catatan: row.notes ?? '',
        })),
      },
      {
        name: 'Pemeliharaan',
        rows: maintenanceRows
          .filter((row) => visibleIds.has(row.asset_id))
          .map((row) => ({
            'Kode aset': filteredRows.find((asset) => asset.id === row.asset_id)?.asset_code ?? '',
            Tanggal: formatDate(row.maintenance_date),
            Deskripsi: row.description,
            Biaya: Number(row.cost ?? 0),
            'Dilakukan oleh': row.performed_by ?? '',
          })),
      },
    ]);
    toast.success('Excel inventaris diunduh.');
  }

  function handleExportPdf() {
    downloadTablePdf(
      `inventaris-${activeChurch?.slug ?? 'gereja'}.pdf`,
      'Laporan Inventaris Aset',
      ['Kode', 'Nama', 'Kategori', 'Jumlah', 'Kondisi', 'Lokasi', 'Nilai'],
      filteredRows.map((row) => [
        row.asset_code,
        row.name,
        row.category ?? '-',
        quantityOf(row),
        row.condition_status,
        row.location ?? '-',
        formatCurrency(assetValue(row)),
      ]),
      `${activeChurch?.name ?? 'Gereja'} · ${filteredRows.length} aset`,
    );
    toast.success('PDF inventaris diunduh.');
  }

  const loadingPage = loading || membershipLoading || maintenanceLoading;

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title="Inventaris Aset"
          description={`Daftar aset gereja, kondisi, dan riwayat pemeliharaan${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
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
                  <Plus className="h-3.5 w-3.5" /> Tambah aset
                </button>
              )}
            </>
          }
        />

        {loadingPage ? (
          <>
            <SkeletonCards count={4} />
            <SkeletonTable rows={6} />
          </>
        ) : (
          <>
            {error && (
              <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:text-rose-300">
                Gagal memuat data aset: {error}
              </div>
            )}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Jumlah unit" value={String(stats.totalItems)} icon={Package} tone="navy" />
              <StatCard label="Total nilai aset" value={formatCurrency(stats.totalValue)} icon={FileText} tone="gold" />
              <StatCard label="Kondisi baik" value={String(stats.good)} icon={CheckCircle2} tone="green" />
              <StatCard label="Perlu perhatian" value={String(stats.attention)} icon={Wrench} tone="violet" />
            </section>

            {showForm && canManage && (
              <Card
                title={editing ? `Ubah aset: ${editing.name}` : 'Tambah aset baru'}
                description="Kode aset harus unik di dalam gereja."
              >
                <AssetForm
                  key={editing?.id ?? `baru-${today}`}
                  churchId={activeChurchId ?? ''}
                  canUploadPhoto={canUploadPhoto}
                  initialValues={formInitialValues}
                  submitLabel={editing ? 'Simpan perubahan' : 'Simpan aset'}
                  onCancel={() => {
                    setShowForm(false);
                    setEditing(null);
                  }}
                  onSubmit={handleSubmit}
                />
              </Card>
            )}

            <Card title="Daftar aset" description={`Menampilkan ${filteredRows.length} dari ${activeRows.length} aset aktif.`}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                <div className="sm:col-span-2">
                  <label className="app-label">Pencarian</label>
                  <input
                    type="search"
                    className="app-input"
                    placeholder="Kode, nama, lokasi, penanggung jawab"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div>
                  <label className="app-label">Kategori</label>
                  <select className="app-input" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                    <option value="">Semua kategori</option>
                    {categoryOptions.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="app-label">Kondisi</label>
                  <select className="app-input" value={conditionFilter} onChange={(event) => setConditionFilter(event.target.value)}>
                    <option value="">Semua kondisi</option>
                    {CONDITIONS.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="app-label">Status</label>
                  <select className="app-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="">Semua status</option>
                    {ASSET_STATUSES.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                {filteredRows.length === 0 ? (
                  <EmptyState
                    title="Tidak ada aset"
                    description="Belum ada aset yang cocok dengan filter yang dipilih."
                    icon={Package}
                    action={
                      canManage ? (
                        <button type="button" className="app-btn app-btn-primary" onClick={openCreateForm}>
                          Tambah aset
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  <table className="w-full min-w-[1080px] text-left text-sm">
                    <thead className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-3 font-semibold">Foto</th>
                        <th className="px-3 py-3 font-semibold">Kode</th>
                        <th className="px-3 py-3 font-semibold">Nama</th>
                        <th className="px-3 py-3 font-semibold">Kategori</th>
                        <th className="px-3 py-3 font-semibold">Jumlah</th>
                        <th className="px-3 py-3 font-semibold">Kondisi</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-3 py-3 font-semibold">Lokasi</th>
                        <th className="px-3 py-3 font-semibold">Penanggung jawab</th>
                        <th className="px-3 py-3 font-semibold">Nilai</th>
                        <th className="px-3 py-3 font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredRows.map((row) => (
                        <tr key={row.id} className="hover:bg-surface-muted/60">
                          <td className="px-3 py-3">
                            {row.photo_url ? (
                              <button type="button" onClick={() => setPhotoPreview(row)} aria-label="Lihat foto aset">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={row.photo_url}
                                  alt={row.name}
                                  className="h-10 w-10 rounded-lg border border-line bg-surface object-cover"
                                />
                              </button>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{row.asset_code}</td>
                          <td className="px-3 py-3 font-medium">{row.name}</td>
                          <td className="px-3 py-3">{row.category ?? '-'}</td>
                          <td className="px-3 py-3">{quantityOf(row)}</td>
                          <td className="px-3 py-3"><StatusBadge status={row.condition_status} /></td>
                          <td className="px-3 py-3"><StatusBadge status={row.status} /></td>
                          <td className="px-3 py-3">{row.location ?? '-'}</td>
                          <td className="px-3 py-3">{row.responsible_person ?? '-'}</td>
                          <td className="whitespace-nowrap px-3 py-3">{formatCurrency(assetValue(row))}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                className="app-btn app-btn-ghost"
                                onClick={() => {
                                  setSelectedAsset(row);
                                  setMaintenanceForm({
                                    maintenance_date: today,
                                    description: '',
                                    cost: '',
                                    performed_by: '',
                                  });
                                }}
                              >
                                <Wrench className="h-3.5 w-3.5" /> Pemeliharaan
                              </button>
                              {canManage && (
                                <>
                                  <button type="button" className="app-btn app-btn-ghost" onClick={() => openEditForm(row)}>
                                    <Pencil className="h-3.5 w-3.5" /> Ubah
                                  </button>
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
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>
          </>
        )}
      </div>

      <Modal
        open={Boolean(selectedAsset)}
        title={selectedAsset ? `Pemeliharaan: ${selectedAsset.name}` : 'Pemeliharaan aset'}
        onClose={() => setSelectedAsset(null)}
        wide
      >
        {selectedAsset && (
          <div className="space-y-6">
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="app-label">Kode aset</p>
                <p className="font-mono text-xs">{selectedAsset.asset_code}</p>
              </div>
              <div>
                <p className="app-label">Kondisi</p>
                <StatusBadge status={selectedAsset.condition_status} />
              </div>
              <div>
                <p className="app-label">Lokasi</p>
                <p>{selectedAsset.location ?? '-'}</p>
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-bold">Riwayat pemeliharaan</h3>
              {maintenanceRows.filter((row) => row.asset_id === selectedAsset.id).length === 0 ? (
                <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                  Belum ada riwayat pemeliharaan untuk aset ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Tanggal</th>
                        <th className="px-3 py-2 font-semibold">Deskripsi</th>
                        <th className="px-3 py-2 font-semibold">Biaya</th>
                        <th className="px-3 py-2 font-semibold">Oleh</th>
                        <th className="px-3 py-2 font-semibold">Dicatat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {maintenanceRows
                        .filter((row) => row.asset_id === selectedAsset.id)
                        .sort((a, b) => b.maintenance_date.localeCompare(a.maintenance_date))
                        .map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2">{formatDate(row.maintenance_date)}</td>
                            <td className="px-3 py-2">{row.description}</td>
                            <td className="whitespace-nowrap px-3 py-2">{formatCurrency(Number(row.cost ?? 0))}</td>
                            <td className="px-3 py-2">{row.performed_by ?? '-'}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDateTime(row.created_at)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {canManage && (
              <form onSubmit={handleAddMaintenance} className="space-y-4 border-t border-line pt-5">
                <h3 className="text-sm font-bold">Tambah pemeliharaan</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tanggal pemeliharaan" required>
                    <input
                      type="date"
                      className="app-input"
                      value={maintenanceForm.maintenance_date}
                      onChange={(event) =>
                        setMaintenanceForm((current) => ({ ...current, maintenance_date: event.target.value }))
                      }
                      required
                    />
                  </Field>
                  <Field label="Biaya (Rp)">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className="app-input"
                      value={maintenanceForm.cost}
                      onChange={(event) =>
                        setMaintenanceForm((current) => ({ ...current, cost: event.target.value }))
                      }
                      placeholder="0"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Deskripsi" required>
                      <input
                        className="app-input"
                        value={maintenanceForm.description}
                        onChange={(event) =>
                          setMaintenanceForm((current) => ({ ...current, description: event.target.value }))
                        }
                        placeholder="Contoh: Ganti lampu ruang rapat"
                        required
                      />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Dilakukan oleh">
                      <input
                        className="app-input"
                        value={maintenanceForm.performed_by}
                        onChange={(event) =>
                          setMaintenanceForm((current) => ({ ...current, performed_by: event.target.value }))
                        }
                        placeholder="Nama teknisi/petugas"
                      />
                    </Field>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="submit" className="app-btn app-btn-primary" disabled={busyId === selectedAsset.id}>
                    <Plus className="h-3.5 w-3.5" /> Simpan pemeliharaan
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(photoPreview)} title={photoPreview ? `Foto: ${photoPreview.name}` : 'Foto aset'} onClose={() => setPhotoPreview(null)} wide>
        {photoPreview?.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoPreview.photo_url}
            alt={photoPreview.name}
            className="mx-auto max-h-[70vh] w-auto rounded-xl border border-line bg-surface object-contain"
          />
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus aset?"
        description={`Aset ${deleteTarget?.asset_code ?? ''} akan disembunyikan dari inventaris (soft delete).`}
        confirmLabel="Hapus"
        loading={busyId === deleteTarget?.id}
        onConfirm={() => void handleSoftDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </main>
  );
}
