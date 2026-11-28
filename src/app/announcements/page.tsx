'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  Eye,
  EyeOff,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useAutosave } from '@/hooks/useAutosave';
import { useToast } from '@/context/ToastContext';
import { CHURCH_ROLES, CONTENT_MANAGER_ROLES, hasAnyRole } from '@/lib/permissions';
import { formatDateTime } from '@/lib/format';
import { downloadXlsx } from '@/lib/excel';
import {
  AutoForm,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  PageHeader,
  SkeletonCards,
  SkeletonTable,
  StatCard,
  StatusBadge,
} from '@/components/ui';
import type { Announcement } from '@/lib/types';

type AnnouncementValues = {
  title: string;
  body: string;
  audience: string;
  expires_at: string;
  is_pinned: boolean;
  is_published: boolean;
};

const AUDIENCES = [
  { value: 'semua', label: 'Semua pengguna gereja' },
  { value: 'pengurus', label: 'Pengurus gereja' },
  { value: 'jemaat', label: 'Anggota jemaat' },
  { value: 'pendeta', label: 'Pendeta / gembala' },
  { value: 'pemuda', label: 'Pemuda & remaja' },
] as const;

const AUDIENCE_ROLES: Record<string, string[]> = {
  semua: [...CHURCH_ROLES],
  pengurus: ['owner', 'admin', 'sekretariat', 'bendahara', 'pelayan', 'pendeta'],
  jemaat: ['member'],
  pendeta: ['pendeta'],
  pemuda: ['member', 'pelayan'],
};

function emptyValues(): AnnouncementValues {
  return {
    title: '',
    body: '',
    audience: 'semua',
    expires_at: '',
    is_pinned: false,
    is_published: false,
  };
}

function fromRow(row: Announcement): AnnouncementValues {
  return {
    title: row.title ?? '',
    body: row.body ?? '',
    audience: row.audience ?? 'semua',
    expires_at: toLocalInput(row.expires_at),
    is_pinned: Boolean(row.is_pinned),
    is_published: Boolean(row.is_published),
  };
}

function toLocalInput(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function toIso(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isExpired(row: Announcement) {
  if (!row.expires_at) return false;
  const time = new Date(row.expires_at).getTime();
  return Number.isFinite(time) && time < Date.now();
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Terjadi kesalahan yang tidak diketahui.';
}

function audienceLabel(value: string) {
  return AUDIENCES.find((item) => item.value === value)?.label ?? value;
}

function AnnouncementForm({
  row,
  churchId,
  onDone,
  onCancel,
}: {
  row: Announcement | null;
  churchId: string;
  onDone: (notify: boolean, saved: Pick<Announcement, 'id' | 'title' | 'body' | 'audience'> | null) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [sendNotification, setSendNotification] = useState(true);
  const initialValues = useMemo<AnnouncementValues>(() => (row ? fromRow(row) : emptyValues()), [row]);
  const autosave = useAutosave<AnnouncementValues>({
    key: row ? `announcement:${row.id}` : 'announcement:baru',
    churchId,
    initialValues,
  });
  const { values, setField } = autosave;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.title.trim()) {
      toast.error('Judul pengumuman wajib diisi.');
      return;
    }
    if (!values.body.trim()) {
      toast.error('Isi pengumuman wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: values.title.trim(),
        body: values.body.trim(),
        audience: values.audience,
        expires_at: toIso(values.expires_at),
        is_pinned: values.is_pinned,
        is_published: values.is_published,
        published_at: values.is_published
          ? row?.published_at ?? new Date().toISOString()
          : null,
      };
      let id = row?.id ?? null;
      if (row) {
        const { error } = await supabase
          .from('announcements')
          .update(payload)
          .eq('id', row.id)
          .eq('church_id', churchId);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await supabase
          .from('announcements')
          .insert({ ...payload, church_id: churchId })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        id = data?.id ?? null;
      }

      void logAudit(churchId, row ? 'pengumuman.diubah' : 'pengumuman.ditambah', 'announcement', id, {
        title: values.title.trim(),
        audience: values.audience,
      });
      toast.success(row ? 'Pengumuman diperbarui.' : 'Pengumuman dibuat.');
      await autosave.discardDraft();
      onDone(
        sendNotification && values.is_published && Boolean(id),
        id ? { id, title: values.title.trim(), body: values.body.trim(), audience: values.audience } : null,
      );
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title={row ? `Edit pengumuman: ${row.title}` : 'Pengumuman baru'}
      description="Tentukan audiens, masa berlaku, dan status publikasi."
    >
      <AutoForm
        status={autosave.status}
        lastSaved={autosave.lastSaved}
        error={autosave.error}
        conflict={autosave.conflict}
        onUseServer={autosave.useServerDraft}
        onUseLocal={autosave.useLocalDraft}
        onSubmit={(event) => void save(event)}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Judul" required>
            <input
              className="app-input"
              value={values.title}
              placeholder="Judul pengumuman"
              onChange={(event) => setField('title', event.target.value)}
            />
          </Field>
          <Field label="Audiens" required hint="Menentukan peran yang menerima notifikasi">
            <select
              className="app-input"
              value={values.audience}
              onChange={(event) => setField('audience', event.target.value)}
            >
              {AUDIENCES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Isi pengumuman" required>
          <textarea
            className="app-input min-h-32"
            value={values.body}
            placeholder="Tulis pengumuman untuk jemaat"
            onChange={(event) => setField('body', event.target.value)}
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Berlaku sampai" hint="Kosongkan jika tidak ada batas waktu">
            <input
              type="datetime-local"
              className="app-input"
              value={values.expires_at}
              onChange={(event) => setField('expires_at', event.target.value)}
            />
          </Field>
          <div className="space-y-3 rounded-xl border border-line bg-surface-muted/40 p-4">
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={values.is_published}
                onChange={(event) => setField('is_published', event.target.checked)}
              />
              <span>
                <span className="font-semibold text-navy">Terbitkan pengumuman</span>
                <span className="block text-[11px] text-muted">Audiens dapat melihat pengumuman ini.</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={values.is_pinned}
                onChange={(event) => setField('is_pinned', event.target.checked)}
              />
              <span>
                <span className="font-semibold text-navy">Sematkan</span>
                <span className="block text-[11px] text-muted">Tampilkan lebih atas pada daftar.</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={sendNotification}
                onChange={(event) => setSendNotification(event.target.checked)}
              />
              <span>
                <span className="font-semibold text-navy">Kirim notifikasi</span>
                <span className="block text-[11px] text-muted">
                  Notifikasi dikirim ke peran: {(AUDIENCE_ROLES[values.audience] ?? []).join(', ')}.
                </span>
              </span>
            </label>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="app-btn app-btn-primary" disabled={saving}>
            <Bell className="h-3.5 w-3.5" /> {saving ? 'Menyimpan...' : 'Simpan pengumuman'}
          </button>
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
            Batal
          </button>
        </div>
        <p className="text-[11px] text-muted">
          Draf disimpan otomatis dengan kunci <code>{row ? `announcement:${row.id}` : 'announcement:baru'}</code>.
        </p>
      </AutoForm>
    </Card>
  );
}

export default function AnnouncementsPage() {
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const { rows, loading, error, reload } = useTenantRecords<Announcement>('announcements');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [formRow, setFormRow] = useState<Announcement | null | undefined>(undefined);
  const [deleteRow, setDeleteRow] = useState<Announcement | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManage = hasAnyRole(role, CONTENT_MANAGER_ROLES);
  const activeRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows
      .filter((row) => {
        if (query && ![row.title, row.body].some((value) => (value ?? '').toLowerCase().includes(query))) {
          return false;
        }
        if (filter === 'published' && !row.is_published) return false;
        if (filter === 'draft' && row.is_published) return false;
        if (filter === 'pinned' && !row.is_pinned) return false;
        if (filter === 'expired' && !isExpired(row)) return false;
        return true;
      })
      .sort((a, b) => {
        if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) return Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
        return (b.published_at ?? b.created_at).localeCompare(a.published_at ?? a.created_at);
      });
  }, [activeRows, search, filter]);

  const stats = useMemo(
    () => ({
      total: activeRows.length,
      published: activeRows.filter((row) => row.is_published).length,
      pinned: activeRows.filter((row) => row.is_pinned).length,
      expired: activeRows.filter((row) => isExpired(row)).length,
    }),
    [activeRows],
  );

  async function sendNotification(row: Pick<Announcement, 'id' | 'title' | 'body' | 'audience'>) {
    if (!activeChurchId) return;
    const roles = AUDIENCE_ROLES[row.audience] ?? AUDIENCE_ROLES.semua;
    setBusyId(row.id);
    try {
      const { data, error: rpcError } = await supabase.rpc('notify_church_role', {
        p_church_id: activeChurchId,
        p_roles: roles,
        p_title: row.title,
        p_body: row.body,
        p_link: '/announcements',
        p_category: 'pengumuman',
      });
      if (rpcError) throw new Error(rpcError.message);
      toast.success(`Notifikasi dikirim ke ${String(data ?? roles.length)} penerima.`);
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function togglePublish(row: Announcement) {
    if (!activeChurchId || busyId) return;
    setBusyId(row.id);
    const publishing = !row.is_published;
    const { error: updateError } = await supabase
      .from('announcements')
      .update({
        is_published: publishing,
        published_at: publishing ? row.published_at ?? new Date().toISOString() : null,
      })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, publishing ? 'pengumuman.diterbitkan' : 'pengumuman.ditarik', 'announcement', row.id, {
      title: row.title,
    });
    toast.success(publishing ? 'Pengumuman diterbitkan.' : 'Pengumuman dikembalikan ke draf.');
    await reload();
    if (publishing) await sendNotification(row);
  }

  async function togglePin(row: Announcement) {
    if (!activeChurchId || busyId) return;
    setBusyId(row.id);
    const { error: updateError } = await supabase
      .from('announcements')
      .update({ is_pinned: !row.is_pinned })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    toast.success(row.is_pinned ? 'Sematkan dibatalkan.' : 'Pengumuman disematkan.');
    await reload();
  }

  async function handleDelete() {
    if (!activeChurchId || !deleteRow) return;
    setBusyId(deleteRow.id);
    const { error: updateError } = await supabase
      .from('announcements')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteRow.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, 'pengumuman.dihapus', 'announcement', deleteRow.id, { title: deleteRow.title });
    setDeleteRow(null);
    toast.success('Pengumuman dihapus.');
    await reload();
  }

  function handleExport() {
    downloadXlsx(`pengumuman-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Pengumuman',
        rows: filtered.map((row) => ({
          Judul: row.title,
          Isi: row.body,
          Audiens: audienceLabel(row.audience),
          Status: row.is_published ? 'Diterbitkan' : 'Draf',
          Disematkan: row.is_pinned ? 'Ya' : 'Tidak',
          Kedaluwarsa: isExpired(row) ? 'Ya' : 'Tidak',
          'Diterbitkan Pada': formatDateTime(row.published_at),
          'Berlaku Sampai': formatDateTime(row.expires_at),
        })),
      },
    ]);
    toast.success('Data pengumuman diekspor ke Excel.');
  }

  const statusOf = (row: Announcement) => (isExpired(row) ? 'Kedaluwarsa' : row.is_published ? 'published' : 'draft');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengumuman"
        description={`Kelola informasi untuk jemaat dan pengurus${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
        actions={
          <>
            <button type="button" className="app-btn app-btn-ghost" onClick={handleExport}>
              Ekspor Excel
            </button>
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={() => setFormRow(null)}
              disabled={!activeChurchId || !canManage}
            >
              <Plus className="h-3.5 w-3.5" /> Pengumuman baru
            </button>
          </>
        }
      />

      {role && (
        <p className="text-xs text-muted">
          Role Anda: <strong className="text-navy">{role}</strong>
          {canManage ? ' — dapat menerbitkan dan mengirim notifikasi.' : ' — hanya dapat melihat pengumuman.'}
        </p>
      )}

      {loading ? (
        <>
          <SkeletonCards />
          <SkeletonTable rows={5} />
        </>
      ) : !activeChurchId ? (
        <EmptyState title="Gereja aktif belum dipilih" description="Pilih gereja aktif di header aplikasi." />
      ) : (
        <>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              Gagal memuat pengumuman: {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total pengumuman" value={stats.total} icon={Bell} tone="navy" />
            <StatCard label="Diterbitkan" value={stats.published} icon={Eye} tone="green" />
            <StatCard label="Disematkan" value={stats.pinned} icon={Pin} tone="gold" />
            <StatCard label="Kedaluwarsa" value={stats.expired} icon={BellRing} tone="violet" />
          </div>

          {formRow !== undefined && canManage && (
            <AnnouncementForm
              key={formRow?.id ?? 'baru'}
              row={formRow}
              churchId={activeChurchId}
              onCancel={() => setFormRow(undefined)}
              onDone={(notify, saved) => {
                setFormRow(undefined);
                void reload();
                if (notify && saved) void sendNotification(saved);
              }}
            />
          )}

          <Card title="Daftar pengumuman" description={`${filtered.length} dari ${activeRows.length} pengumuman`}>
            <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_200px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  className="app-input pl-9"
                  placeholder="Cari judul atau isi pengumuman"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <select className="app-input" value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="all">Semua pengumuman</option>
                <option value="published">Diterbitkan</option>
                <option value="draft">Draf</option>
                <option value="pinned">Disematkan</option>
                <option value="expired">Kedaluwarsa</option>
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="Belum ada pengumuman"
                description="Buat pengumuman baru atau ubah filter pencarian."
                action={
                  canManage ? (
                    <button type="button" className="app-btn app-btn-primary" onClick={() => setFormRow(null)}>
                      <Plus className="h-3.5 w-3.5" /> Pengumuman baru
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-3">
                {filtered.map((row) => (
                  <article
                    key={row.id}
                    className={`rounded-xl border border-line bg-surface p-4 ${row.is_pinned ? 'border-l-4 border-l-gold' : ''}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {row.is_pinned && <Pin className="h-3.5 w-3.5 text-gold" />}
                          <h3 className="text-sm font-bold text-navy">{row.title}</h3>
                          <StatusBadge status={statusOf(row)} />
                        </div>
                        <p className="mt-1 whitespace-pre-line text-sm text-muted">{row.body}</p>
                        <p className="mt-2 text-[11px] text-muted">
                          Audiens: {audienceLabel(row.audience)} · Diterbitkan: {formatDateTime(row.published_at)} ·
                          Berlaku sampai: {formatDateTime(row.expires_at)}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex flex-wrap gap-1.5">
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
                            {row.is_published ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {row.is_published ? 'Tarik' : 'Terbitkan'}
                          </button>
                          <button
                            type="button"
                            className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                            disabled={busyId === row.id}
                            onClick={() => void togglePin(row)}
                          >
                            {row.is_pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                            {row.is_pinned ? 'Lepas' : 'Sematkan'}
                          </button>
                          <button
                            type="button"
                            className="app-btn app-btn-primary px-2 py-1 text-[11px]"
                            disabled={busyId === row.id}
                            onClick={() => void sendNotification(row)}
                          >
                            <Send className="h-3 w-3" /> Notifikasi
                          </button>
                          <button
                            type="button"
                            className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                            onClick={() => setDeleteRow(row)}
                          >
                            <Trash2 className="h-3 w-3" /> Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteRow)}
        title="Hapus pengumuman?"
        description={`Pengumuman "${deleteRow?.title ?? ''}" akan disembunyikan dari daftar.`}
        loading={busyId === deleteRow?.id}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteRow(null)}
      />
    </div>
  );
}
