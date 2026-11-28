'use client';

import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useAutosave } from '@/hooks/useAutosave';
import { useToday } from '@/hooks/useToday';
import { useToast } from '@/context/ToastContext';
import { ADMIN_ROLES, hasAnyRole } from '@/lib/permissions';
import { formatDate, formatDateTime } from '@/lib/format';
import { downloadSimplePdf, type PdfLine } from '@/lib/pdf';
import { downloadXlsx } from '@/lib/excel';
import {
  AutoForm,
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
import type { Warta } from '@/lib/types';

type WartaValues = {
  title: string;
  issue_date: string;
  service_info: string;
  offering_info: string;
  schedule_info: string;
  activities: string;
  prayer_points: string;
  announcements: string;
  photo_url: string;
};

const WARTA_MANAGER_ROLES = ['owner', 'admin', 'sekretariat', 'pendeta'] as const;
const UPLOADER_ROLES = ADMIN_ROLES;
const MAX_PHOTO = 5 * 1024 * 1024;

const SECTIONS: Array<{ key: keyof WartaValues; label: string; hint: string }> = [
  { key: 'service_info', label: 'Info ibadah', hint: 'Tema, firman, dan pelayan ibadah' },
  { key: 'offering_info', label: 'Info persembahan', hint: 'Totongan, perpuluhan, atau keterangan persembahan' },
  { key: 'schedule_info', label: 'Jadwal minggu ini', hint: 'Ibadah dan kegiatan yang akan datang' },
  { key: 'activities', label: 'Kegiatan gereja', hint: 'Kegiatan yang sudah atau akan berlangsung' },
  { key: 'prayer_points', label: 'Pokok doa', hint: 'Satu pokok doa per baris' },
  { key: 'announcements', label: 'Pengumuman', hint: 'Pengumuman singkat untuk jemaat' },
];

function emptyValues(today: string): WartaValues {
  return {
    title: '',
    issue_date: today,
    service_info: '',
    offering_info: '',
    schedule_info: '',
    activities: '',
    prayer_points: '',
    announcements: '',
    photo_url: '',
  };
}

function fromRow(row: Warta): WartaValues {
  return {
    title: row.title ?? '',
    issue_date: row.issue_date ?? '',
    service_info: row.service_info ?? '',
    offering_info: row.offering_info ?? '',
    schedule_info: row.schedule_info ?? '',
    activities: row.activities ?? '',
    prayer_points: row.prayer_points ?? '',
    announcements: row.announcements ?? '',
    photo_url: row.photo_url ?? '',
  };
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Terjadi kesalahan yang tidak diketahui.';
}

function downloadWartaPdf(row: Warta, churchName: string) {
  const lines: PdfLine[] = [
    { label: 'Judul', value: row.title },
    { label: 'Tanggal edisi', value: formatDate(row.issue_date) },
    { label: 'Status', value: row.status === 'published' ? 'Diterbitkan' : 'Draf' },
    { label: 'Diterbitkan pada', value: formatDateTime(row.published_at) },
    ...SECTIONS.map((section) => ({
      label: section.label,
      value: String(row[section.key] ?? '-'),
    })),
  ];
  downloadSimplePdf(
    `warta-${row.issue_date}-${row.title.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`,
    'WARTA JEMAAT',
    `${churchName} — Edisi ${formatDate(row.issue_date)}`,
    lines,
    ['Warta ini diterbitkan oleh sistem informasi gereja.'],
  );
}

function WartaForm({
  row,
  churchId,
  churchName,
  today,
  canUpload,
  onDone,
  onCancel,
}: {
  row: Warta | null;
  churchId: string;
  churchName: string;
  today: string;
  canUpload: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState<'draft' | 'published' | null>(null);
  const [uploading, setUploading] = useState(false);
  const initialValues = useMemo<WartaValues>(() => (row ? fromRow(row) : emptyValues(today)), [row, today]);
  const autosave = useAutosave<WartaValues>({
    key: row ? `warta:${row.id}` : 'warta:baru',
    churchId,
    initialValues,
  });
  const { values, setField } = autosave;

  async function save(status: 'draft' | 'published') {
    if (!values.title.trim()) {
      toast.error('Judul warta wajib diisi.');
      return;
    }
    if (!values.issue_date) {
      toast.error('Tanggal edisi wajib diisi.');
      return;
    }

    setSaving(status);
    try {
      const payload = {
        title: values.title.trim(),
        issue_date: values.issue_date,
        service_info: values.service_info.trim() || null,
        offering_info: values.offering_info.trim() || null,
        schedule_info: values.schedule_info.trim() || null,
        activities: values.activities.trim() || null,
        prayer_points: values.prayer_points.trim() || null,
        announcements: values.announcements.trim() || null,
        photo_url: values.photo_url.trim() || null,
        status,
        published_at: status === 'published' ? row?.published_at ?? new Date().toISOString() : null,
      };
      const query = row
        ? supabase
            .from('warta')
            .update({ ...payload, updated_by: user?.id ?? null })
            .eq('id', row.id)
            .eq('church_id', churchId)
        : supabase.from('warta').insert({
            ...payload,
            church_id: churchId,
            created_by: user?.id ?? null,
            updated_by: user?.id ?? null,
          });
      const { error } = await query;
      if (error) throw new Error(error.message);

      void logAudit(churchId, status === 'published' ? 'warta.diterbitkan' : 'warta.disimpan', 'warta', row?.id ?? null, {
        title: values.title.trim(),
        status,
      });
      toast.success(status === 'published' ? 'Warta berhasil diterbitkan.' : 'Draf warta tersimpan.');
      await autosave.discardDraft();
      onDone();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(null);
    }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!canUpload) {
      toast.error('Unggah gambar hanya tersedia untuk owner/pendeta/pengurus gereja.');
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      toast.error('Gunakan gambar PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > MAX_PHOTO) {
      toast.error('Ukuran gambar maksimal 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const path = `${churchId}/warta-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('church-assets')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw new Error(uploadError.message);
      const { data } = supabase.storage.from('church-assets').getPublicUrl(path);
      setField('photo_url', data.publicUrl);
      toast.success('Gambar warta berhasil diunggah.');
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card
      title={row ? `Edit warta: ${row.title}` : 'Buat warta baru'}
      description="Isi edisi mingguan. Perubahan tersimpan otomatis sebagai draf lokal."
      actions={
        <StatusBadge status={row?.status ?? 'draft'} />
      }
    >
      <AutoForm
        status={autosave.status}
        lastSaved={autosave.lastSaved}
        error={autosave.error}
        conflict={autosave.conflict}
        onUseServer={autosave.useServerDraft}
        onUseLocal={autosave.useLocalDraft}
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void save('published');
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Judul edisi" required>
            <input
              className="app-input"
              value={values.title}
              placeholder="Contoh: Warta Jemaat Minggu I"
              onChange={(event) => setField('title', event.target.value)}
            />
          </Field>
          <Field label="Tanggal edisi" required>
            <input
              type="date"
              className="app-input"
              value={values.issue_date}
              onChange={(event) => setField('issue_date', event.target.value)}
            />
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {SECTIONS.map((section) => (
            <Field key={section.key} label={section.label} hint={section.hint}>
              <textarea
                className="app-input min-h-28"
                value={values[section.key]}
                onChange={(event) => setField(section.key, event.target.value)}
              />
            </Field>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="URL gambar sampul" hint="Boleh tempel tautan gambar jika tidak dapat mengunggah">
            <input
              className="app-input"
              value={values.photo_url}
              placeholder="https://..."
              onChange={(event) => setField('photo_url', event.target.value)}
            />
          </Field>
          <Field
            label="Unggah gambar"
            hint={canUpload ? 'PNG/JPG/WebP maks. 5 MB (owner/pendeta/pengurus)' : 'Hanya owner/pendeta/pengurus yang dapat mengunggah'}
          >
            <div className="flex items-center gap-3">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="app-input"
                disabled={!canUpload || uploading}
                onChange={(event) => void uploadPhoto(event)}
              />
              {values.photo_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={values.photo_url} alt="Pratinjau sampul" className="h-14 w-14 rounded-lg border border-line object-cover" />
              )}
            </div>
          </Field>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="app-btn app-btn-ghost"
            disabled={saving !== null}
            onClick={() => void save('draft')}
          >
            Simpan draf
          </button>
          <button type="submit" className="app-btn app-btn-primary" disabled={saving !== null}>
            <Eye className="h-3.5 w-3.5" />
            {saving === 'published' ? 'Menerbitkan...' : 'Simpan & terbitkan'}
          </button>
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
            Batal
          </button>
        </div>
        <p className="text-[11px] text-muted">
          Draf disimpan dengan kunci <code>{row ? `warta:${row.id}` : 'warta:baru'}</code>. Nama gereja: {churchName}.
        </p>
      </AutoForm>
    </Card>
  );
}

function WartaPreview({ row, churchName, onClose }: { row: Warta; churchName: string; onClose: () => void }) {
  return (
    <Modal open wide title={`Pratinjau: ${row.title}`} onClose={onClose}>
      <article className="space-y-4 text-sm">
        <header className="border-b border-line pb-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{churchName}</p>
          <h2 className="mt-1 text-lg font-bold text-navy">{row.title}</h2>
          <p className="text-xs text-muted">Edisi {formatDate(row.issue_date)}</p>
        </header>
        {row.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.photo_url} alt="Sampul warta" className="mx-auto max-h-64 w-full rounded-xl border border-line object-cover" />
        )}
        {SECTIONS.filter((section) => Boolean(row[section.key])).map((section) => (
          <section key={section.key}>
            <h3 className="text-xs font-bold uppercase tracking-wide text-navy">{section.label}</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-muted">{String(row[section.key])}</p>
          </section>
        ))}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            className="app-btn app-btn-primary"
            onClick={() => downloadWartaPdf(row, churchName)}
          >
            <Download className="h-3.5 w-3.5" /> Unduh PDF
          </button>
          <button type="button" className="app-btn app-btn-ghost" onClick={onClose}>
            Tutup
          </button>
        </div>
      </article>
    </Modal>
  );
}

export default function WartaPage() {
  const { user } = useAuth();
  const { activeChurch, activeChurchId, loading: churchLoading } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<Warta>('warta');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formRow, setFormRow] = useState<Warta | null | undefined>(undefined);
  const [preview, setPreview] = useState<Warta | null>(null);
  const [deleteRow, setDeleteRow] = useState<Warta | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManage = hasAnyRole(role, WARTA_MANAGER_ROLES);
  const canUpload = hasAnyRole(role, UPLOADER_ROLES);
  const activeRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (query && !(row.title ?? '').toLowerCase().includes(query)) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      return true;
    });
  }, [activeRows, search, statusFilter]);

  const stats = useMemo(
    () => ({
      total: activeRows.length,
      published: activeRows.filter((row) => row.status === 'published').length,
      draft: activeRows.filter((row) => row.status === 'draft').length,
      latest: activeRows.reduce((latest, row) => (row.issue_date > latest ? row.issue_date : latest), ''),
    }),
    [activeRows],
  );

  function handleExport() {
    downloadXlsx(`warta-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Warta',
        rows: filtered.map((row) => ({
          Judul: row.title,
          'Tanggal Edisi': formatDate(row.issue_date),
          Status: row.status,
          'Diterbitkan Pada': formatDateTime(row.published_at),
          ...Object.fromEntries(SECTIONS.map((section) => [section.label, String(row[section.key] ?? '')])),
          'URL Gambar': row.photo_url ?? '',
        })),
      },
    ]);
    toast.success('Data warta diekspor ke Excel.');
  }

  async function togglePublish(row: Warta) {
    if (!activeChurchId || busyId) return;
    setBusyId(row.id);
    const publishing = row.status !== 'published';
    const { error: updateError } = await supabase
      .from('warta')
      .update({
        status: publishing ? 'published' : 'draft',
        published_at: publishing ? row.published_at ?? new Date().toISOString() : null,
        updated_by: user?.id ?? null,
      })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, publishing ? 'warta.diterbitkan' : 'warta.ditarik', 'warta', row.id, {
      title: row.title,
    });
    toast.success(publishing ? 'Warta diterbitkan.' : 'Warta dikembalikan ke draf.');
    await reload();
  }

  async function handleDelete() {
    if (!activeChurchId || !deleteRow) return;
    setBusyId(deleteRow.id);
    const { error: updateError } = await supabase
      .from('warta')
      .update({
        deleted_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
      })
      .eq('id', deleteRow.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, 'warta.dihapus', 'warta', deleteRow.id, { title: deleteRow.title });
    if (preview?.id === deleteRow.id) setPreview(null);
    setDeleteRow(null);
    toast.success('Warta dihapus.');
    await reload();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warta Mingguan"
        description={`Susun, terbitkan, dan arsipkan warta jemaat${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
        actions={
          <>
            <button type="button" className="app-btn app-btn-ghost" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> Ekspor Excel
            </button>
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={() => setFormRow(null)}
              disabled={!activeChurchId || !canManage}
            >
              <Plus className="h-3.5 w-3.5" /> Warta baru
            </button>
          </>
        }
      />

      {role && (
        <p className="text-xs text-muted">
          Role Anda: <strong className="text-navy">{role}</strong>
          {canManage ? ' — dapat mengelola dan menerbitkan warta.' : ' — hanya dapat melihat warta yang diterbitkan.'}
        </p>
      )}

      {churchLoading || membershipLoading || loading ? (
        <>
          <SkeletonCards />
          <SkeletonTable rows={5} />
        </>
      ) : !activeChurchId ? (
        <EmptyState
          title="Belum ada gereja aktif"
          description="Daftarkan gereja terlebih dahulu, lalu pilih gereja tersebut di header aplikasi untuk mengelola warta."
          action={
            <Link href="/daftar" className="app-btn app-btn-primary">
              Daftarkan gereja
            </Link>
          }
        />
      ) : (
        <>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              Gagal memuat warta: {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total edisi" value={stats.total} icon={BookOpen} tone="navy" />
            <StatCard label="Diterbitkan" value={stats.published} icon={Eye} tone="green" />
            <StatCard label="Draf" value={stats.draft} icon={Pencil} tone="gold" />
            <StatCard label="Edisi terbaru" value={stats.latest || '-'} icon={BookOpen} tone="violet" />
          </div>

          {formRow !== undefined && canManage && (
            <WartaForm
              key={formRow?.id ?? 'baru'}
              row={formRow}
              churchId={activeChurchId}
              churchName={activeChurch?.name ?? 'Gereja'}
              today={today}
              canUpload={canUpload}
              onDone={() => {
                setFormRow(undefined);
                void reload();
              }}
              onCancel={() => setFormRow(undefined)}
            />
          )}

          <Card title="Arsip warta" description={`${filtered.length} dari ${activeRows.length} edisi`}>
            <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_180px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  className="app-input pl-9"
                  placeholder="Cari judul warta"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <select className="app-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">Semua status</option>
                <option value="published">Diterbitkan</option>
                <option value="draft">Draf</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="Belum ada warta"
                description="Buat edisi baru atau ubah filter pencarian."
                action={
                  canManage ? (
                    <button type="button" className="app-btn app-btn-primary" onClick={() => setFormRow(null)}>
                      <Plus className="h-3.5 w-3.5" /> Warta baru
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
                      <th className="px-2 py-2">Edisi</th>
                      <th className="px-2 py-2">Judul</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2">Diterbitkan</th>
                      <th className="px-2 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filtered.map((row) => (
                      <tr key={row.id} className="hover:bg-surface-muted/50">
                        <td className="px-2 py-3 text-xs text-muted">{formatDate(row.issue_date)}</td>
                        <td className="px-2 py-3">
                          <p className="font-medium text-navy">{row.title}</p>
                          <p className="line-clamp-1 text-[11px] text-muted">{row.service_info ?? '-'}</p>
                        </td>
                        <td className="px-2 py-3"><StatusBadge status={row.status} /></td>
                        <td className="px-2 py-3 text-xs text-muted">{formatDateTime(row.published_at)}</td>
                        <td className="px-2 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              onClick={() => setPreview(row)}
                            >
                              <Eye className="h-3 w-3" /> Pratinjau
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                  onClick={() => setFormRow(row)}
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                  disabled={busyId === row.id}
                                  onClick={() => void togglePublish(row)}
                                >
                                  {row.status === 'published' ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                                  {row.status === 'published' ? 'Tarik' : 'Terbitkan'}
                                </button>
                                <button
                                  type="button"
                                  className="app-btn app-btn-primary px-2 py-1 text-[11px]"
                                  onClick={() => downloadWartaPdf(row, activeChurch?.name ?? 'Gereja')}
                                >
                                  <Download className="h-3 w-3" /> PDF
                                </button>
                                <button
                                  type="button"
                                  className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                                  onClick={() => setDeleteRow(row)}
                                >
                                  <Trash2 className="h-3 w-3" /> Hapus
                                </button>
                              </>
                            )}
                            {!canManage && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                onClick={() => downloadWartaPdf(row, activeChurch?.name ?? 'Gereja')}
                              >
                                <Download className="h-3 w-3" /> PDF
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
          </Card>
        </>
      )}

      {preview && (
        <WartaPreview row={preview} churchName={activeChurch?.name ?? 'Gereja'} onClose={() => setPreview(null)} />
      )}
      <ConfirmDialog
        open={Boolean(deleteRow)}
        title="Hapus warta?"
        description={`Edisi "${deleteRow?.title ?? ''}" akan disembunyikan dari arsip.`}
        loading={busyId === deleteRow?.id}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteRow(null)}
      />
    </div>
  );
}
