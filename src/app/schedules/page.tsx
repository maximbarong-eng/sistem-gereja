'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  UserRound,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useAutosave } from '@/hooks/useAutosave';
import { useToday } from '@/hooks/useToday';
import { useToast } from '@/context/ToastContext';
import { CONTENT_MANAGER_ROLES, CONTENT_DELETER_ROLES, hasAnyRole } from '@/lib/permissions';
import { formatDate, formatTime } from '@/lib/format';
import { downloadXlsx } from '@/lib/excel';
import { downloadTablePdf } from '@/lib/pdf';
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
import type { Schedule } from '@/lib/types';

type ScheduleRow = Schedule & { deleted_at?: string | null; officers?: string | null };
type SavedSchedule = Pick<
  ScheduleRow,
  'id' | 'title' | 'category' | 'event_date' | 'start_time' | 'end_time'
>;

type ScheduleValues = {
  title: string;
  category: string;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  speaker_or_leader: string;
  notes: string;
  is_published: boolean;
  notify: boolean;
};

const CATEGORIES = [
  { value: 'ibadah_minggu', label: 'Ibadah Minggu' },
  { value: 'ibadah_tengah_minggu', label: 'Ibadah Tengah Minggu' },
  { value: 'ibadah_doa', label: 'Ibadah Doa' },
  { value: 'doa', label: 'Doa' },
  { value: 'pemuda_remaja', label: 'Pemuda & Remaja' },
  { value: 'sekolah_minggu', label: 'Sekolah Minggu' },
  { value: 'perjamuan_kudus', label: 'Perjamuan Kudus' },
  { value: 'baptisan', label: 'Baptisan' },
  { value: 'pernikahan', label: 'Pernikahan' },
  { value: 'kkr', label: 'KKR' },
  { value: 'komisi', label: 'Komisi' },
  { value: 'warta', label: 'Warta' },
  { value: 'khusus', label: 'Kegiatan Khusus' },
  { value: 'ibadah', label: 'Ibadah' },
  { value: 'lainnya', label: 'Lainnya' },
] as const;

const NOTIFY_ROLES = ['owner', 'admin', 'sekretariat', 'pendeta', 'pelayan', 'member'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function categoryLabel(value: string) {
  return CATEGORIES.find((item) => item.value === value)?.label ?? value;
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Terjadi kesalahan yang tidak diketahui.';
}

function emptyValues(defaultDate: string): ScheduleValues {
  return {
    title: '',
    category: 'ibadah_minggu',
    event_date: defaultDate,
    start_time: '',
    end_time: '',
    location: '',
    speaker_or_leader: '',
    notes: '',
    is_published: true,
    notify: false,
  };
}

function fromRow(row: ScheduleRow): ScheduleValues {
  return {
    title: row.title ?? '',
    category: row.category ?? 'ibadah',
    event_date: row.event_date?.slice(0, 10) ?? '',
    start_time: row.start_time?.slice(0, 5) ?? '',
    end_time: row.end_time?.slice(0, 5) ?? '',
    location: row.location ?? '',
    speaker_or_leader: row.speaker_or_leader ?? '',
    notes: row.notes ?? '',
    is_published: Boolean(row.is_published),
    notify: false,
  };
}

function monthCells(year: number, month: number) {
  const leading = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, month, 0).getDate();
  const cells: Array<{ key: string; date: string; day: number | null }> = [];

  for (let index = 0; index < leading; index += 1) {
    cells.push({ key: `leading-${index}`, date: '', day: null });
  }
  for (let day = 1; day <= totalDays; day += 1) {
    const date = `${year}-${pad(month)}-${pad(day)}`;
    cells.push({ key: date, date, day });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ key: `trailing-${cells.length}`, date: '', day: null });
  }
  return cells;
}

function ScheduleForm({
  row,
  churchId,
  defaultDate,
  canNotify,
  onDone,
  onCancel,
}: {
  row: ScheduleRow | null;
  churchId: string;
  defaultDate: string;
  canNotify: boolean;
  onDone: (notify: boolean, saved: SavedSchedule | null) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [initialValues] = useState<ScheduleValues>(() => (row ? fromRow(row) : emptyValues(defaultDate)));
  const autosave = useAutosave<ScheduleValues>({
    key: row ? `schedule:${row.id}` : 'schedule:baru',
    churchId,
    initialValues,
  });
  const { values, setField } = autosave;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.title.trim()) {
      toast.error('Judul kegiatan wajib diisi.');
      return;
    }
    if (!values.event_date) {
      toast.error('Tanggal kegiatan wajib diisi.');
      return;
    }
    if (values.start_time && values.end_time && values.end_time < values.start_time) {
      toast.error('Jam selesai harus setelah jam mulai.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: values.title.trim(),
        category: values.category,
        event_date: values.event_date,
        start_time: values.start_time || null,
        end_time: values.end_time || null,
        location: values.location.trim() || null,
        speaker_or_leader: values.speaker_or_leader.trim() || null,
        notes: values.notes.trim() || null,
        is_published: values.is_published,
      };

      let id = row?.id ?? null;
      if (row) {
        const { error: updateError } = await supabase
          .from('schedules')
          .update(payload)
          .eq('id', row.id)
          .eq('church_id', churchId);
        if (updateError) throw new Error(updateError.message);
      } else {
        const { data, error: insertError } = await supabase
          .from('schedules')
          .insert({ ...payload, church_id: churchId })
          .select('id')
          .single();
        if (insertError) throw new Error(insertError.message);
        id = data?.id ?? null;
      }

      const saved: SavedSchedule | null = id
        ? {
            id,
            title: payload.title,
            category: payload.category,
            event_date: payload.event_date,
            start_time: payload.start_time,
            end_time: payload.end_time,
          }
        : null;
      void logAudit(churchId, row ? 'jadwal.diubah' : 'jadwal.ditambah', 'schedule', id, {
        title: payload.title,
        category: payload.category,
      });
      toast.success(row ? 'Jadwal diperbarui.' : 'Jadwal dibuat.');
      await autosave.discardDraft();
      onDone(canNotify && values.notify && values.is_published && Boolean(id), saved);
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title={row ? `Edit jadwal: ${row.title}` : 'Jadwal baru'}
      description="Isi detail kegiatan; draf tersimpan otomatis sebelum disimpan ke database."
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
          <Field label="Judul kegiatan" required>
            <input
              className="app-input"
              value={values.title}
              placeholder="Contoh: Ibadah Minggu Pagi"
              onChange={(event) => setField('title', event.target.value)}
            />
          </Field>
          <Field label="Kategori" required>
            <select
              className="app-input"
              value={values.category}
              onChange={(event) => setField('category', event.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal" required>
            <input
              type="date"
              className="app-input"
              value={values.event_date}
              onChange={(event) => setField('event_date', event.target.value)}
            />
          </Field>
          <Field label="Jam mulai & selesai" hint="Kosongkan jika kegiatan sehari penuh">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                aria-label="Jam mulai"
                className="app-input"
                value={values.start_time}
                onChange={(event) => setField('start_time', event.target.value)}
              />
              <input
                type="time"
                aria-label="Jam selesai"
                className="app-input"
                value={values.end_time}
                onChange={(event) => setField('end_time', event.target.value)}
              />
            </div>
          </Field>
          <Field label="Lokasi">
            <input
              className="app-input"
              value={values.location}
              placeholder="Contoh: Gedung Utama"
              onChange={(event) => setField('location', event.target.value)}
            />
          </Field>
          <Field label="Pembicara / pemimpin">
            <input
              className="app-input"
              value={values.speaker_or_leader}
              placeholder="Nama pendeta atau pemimpin"
              onChange={(event) => setField('speaker_or_leader', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Catatan">
          <textarea
            className="app-input min-h-24"
            value={values.notes}
            placeholder="Catatan tambahan untuk jemaat"
            onChange={(event) => setField('notes', event.target.value)}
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
              <span className="font-semibold text-navy">Terbitkan jadwal</span>
              <span className="block text-[11px] text-muted">Jadwal tampil sebagai diterbitkan pada daftar.</span>
            </span>
          </label>
          {canNotify && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={values.notify}
                onChange={(event) => setField('notify', event.target.checked)}
              />
              <span>
                <span className="font-semibold text-navy">Kirim notifikasi setelah disimpan</span>
                <span className="block text-[11px] text-muted">
                  Notifikasi dikirim ke pengurus dan jemaat gereja ini.
                </span>
              </span>
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="app-btn app-btn-primary" disabled={saving}>
            <Plus className="h-3.5 w-3.5" /> {saving ? 'Menyimpan...' : row ? 'Simpan perubahan' : 'Simpan jadwal'}
          </button>
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
            Batal
          </button>
        </div>
        <p className="text-[11px] text-muted">
          Draf disimpan otomatis dengan kunci{' '}
          <code>{row ? `schedule:${row.id}` : 'schedule:baru'}</code>.
        </p>
      </AutoForm>
    </Card>
  );
}

export default function SchedulesPage() {
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<ScheduleRow>('schedules');

  const [manualMonthKey, setManualMonthKey] = useState<string | null>(null);
  const monthKey = manualMonthKey ?? (today ? today.slice(0, 7) : null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [formRow, setFormRow] = useState<ScheduleRow | null | undefined>(undefined);
  const [detailRow, setDetailRow] = useState<ScheduleRow | null>(null);
  const [deleteRow, setDeleteRow] = useState<ScheduleRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManage = hasAnyRole(role, CONTENT_MANAGER_ROLES);
  const canDelete = hasAnyRole(role, CONTENT_DELETER_ROLES);
  const canNotify = hasAnyRole(role, ['owner', 'admin', 'sekretariat', 'pendeta']);
  const activeRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);

  const [viewYear, viewMonth] = useMemo(() => {
    const [year, month] = (monthKey ?? '1970-01').split('-').map(Number);
    return [year || 1970, month || 1];
  }, [monthKey]);
  const cells = useMemo(() => monthCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const monthPrefix = `${viewYear}-${pad(viewMonth)}-`;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows
      .filter((row) => {
        if (!row.event_date?.startsWith(monthPrefix)) return false;
        if (categoryFilter !== 'all' && row.category !== categoryFilter) return false;
        if (
          query &&
          ![row.title, row.location, row.speaker_or_leader, row.notes].some((value) =>
            (value ?? '').toLowerCase().includes(query),
          )
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          a.event_date.localeCompare(b.event_date) ||
          (a.start_time ?? '').localeCompare(b.start_time ?? ''),
      );
  }, [activeRows, categoryFilter, monthPrefix, search]);

  const byDate = useMemo(() => {
    const grouped = new Map<string, ScheduleRow[]>();
    for (const row of filtered) {
      const list = grouped.get(row.event_date) ?? [];
      list.push(row);
      grouped.set(row.event_date, list);
    }
    return grouped;
  }, [filtered]);

  const stats = useMemo(
    () => ({
      total: filtered.length,
      published: filtered.filter((row) => row.is_published).length,
      draft: filtered.filter((row) => !row.is_published).length,
      warta: filtered.filter((row) => row.category === 'warta').length,
    }),
    [filtered],
  );

  function changeMonth(delta: number) {
    const date = new Date(viewYear, viewMonth - 1 + delta, 1);
    setManualMonthKey(`${date.getFullYear()}-${pad(date.getMonth() + 1)}`);
  }

  function goToToday() {
    setManualMonthKey(today ? today.slice(0, 7) : null);
  }

  async function sendNotification(row: SavedSchedule) {
    if (!activeChurchId || !canNotify) return;
    setBusyId(row.id);
    try {
      const { data, error: rpcError } = await supabase.rpc('notify_church_role', {
        p_church_id: activeChurchId,
        p_roles: NOTIFY_ROLES,
        p_title: `Jadwal baru: ${row.title}`,
        p_body: `${categoryLabel(row.category)}, ${formatDate(row.event_date)} ${formatTime(row.start_time ?? null)}.`,
        p_link: '/schedules',
        p_category: 'jadwal',
      });
      if (rpcError) throw new Error(rpcError.message);
      toast.success(`Notifikasi dikirim ke ${String(data ?? 0)} penerima.`);
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function togglePublish(row: ScheduleRow) {
    if (!activeChurchId || busyId) return;
    setBusyId(row.id);
    const publishing = !row.is_published;
    const { error: updateError } = await supabase
      .from('schedules')
      .update({ is_published: publishing })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, publishing ? 'jadwal.diterbitkan' : 'jadwal.ditarik', 'schedule', row.id, {
      title: row.title,
    });
    toast.success(publishing ? 'Jadwal diterbitkan.' : 'Jadwal dikembalikan ke draf.');
    await reload();
  }

  async function handleDelete() {
    if (!activeChurchId || !deleteRow) return;
    setBusyId(deleteRow.id);
    const { error: updateError } = await supabase
      .from('schedules')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteRow.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, 'jadwal.dihapus', 'schedule', deleteRow.id, { title: deleteRow.title });
    setDeleteRow(null);
    toast.success('Jadwal dihapus.');
    await reload();
  }

  function handleExportExcel() {
    downloadXlsx(`jadwal-${activeChurch?.slug ?? 'gereja'}-${monthKey ?? 'bulan'}.xlsx`, [
      {
        name: 'Jadwal',
        rows: filtered.map((row) => ({
          Tanggal: formatDate(row.event_date),
          'Jam Mulai': formatTime(row.start_time),
          'Jam Selesai': formatTime(row.end_time),
          Kegiatan: row.title,
          Kategori: categoryLabel(row.category),
          Lokasi: row.location ?? '',
          Pemimpin: row.speaker_or_leader ?? '',
          Catatan: row.notes ?? '',
          Status: row.is_published ? 'Diterbitkan' : 'Draf',
        })),
      },
    ]);
    toast.success('Jadwal diekspor ke Excel.');
  }

  function handleExportPdf() {
    downloadTablePdf(
      `jadwal-${activeChurch?.slug ?? 'gereja'}-${monthKey ?? 'bulan'}.pdf`,
      `Jadwal ${activeChurch?.name ?? 'Gereja'}`,
      ['Tanggal', 'Jam', 'Kegiatan', 'Kategori', 'Lokasi', 'Pemimpin'],
      filtered.map((row) => [
        formatDate(row.event_date),
        `${formatTime(row.start_time)} - ${formatTime(row.end_time)}`,
        row.title,
        categoryLabel(row.category),
        row.location ?? '-',
        row.speaker_or_leader ?? '-',
      ]),
      `Bulan ${viewYear}-${pad(viewMonth)}`,
    );
    toast.success('Jadwal diekspor ke PDF.');
  }

  if (monthKey === null) {
    return (
      <div className="space-y-6">
        <SkeletonCards />
        <SkeletonTable />
      </div>
    );
  }

  const activeCategories = Array.from(new Set(activeRows.map((row) => row.category))).sort();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jadwal & Warta"
        description={`Kelola kalender kegiatan gereja${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
        actions={
          <>
            <button type="button" className="app-btn app-btn-ghost" onClick={handleExportExcel}>
              <Download className="h-3.5 w-3.5" /> Excel
            </button>
            <button type="button" className="app-btn app-btn-ghost" onClick={handleExportPdf}>
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={() => setFormRow(null)}
              disabled={!activeChurchId || !canManage}
            >
              <Plus className="h-3.5 w-3.5" /> Jadwal baru
            </button>
          </>
        }
      />

      {role && (
        <p className="text-xs text-muted">
          Role Anda: <strong className="text-navy">{role}</strong>
          {canManage ? ' — dapat mengelola jadwal.' : ' — hanya dapat melihat jadwal.'}
        </p>
      )}

      {loading ? (
        <>
          <SkeletonCards />
          <SkeletonTable rows={6} />
        </>
      ) : !activeChurchId ? (
        <EmptyState title="Gereja aktif belum dipilih" description="Pilih gereja aktif di header aplikasi." />
      ) : (
        <>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              Gagal memuat jadwal: {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Kegiatan bulan ini" value={stats.total} icon={CalendarDays} tone="navy" />
            <StatCard label="Diterbitkan" value={stats.published} icon={Eye} tone="green" />
            <StatCard label="Draf" value={stats.draft} icon={EyeOff} tone="gold" />
            <StatCard label="Warta" value={stats.warta} icon={FileText} tone="violet" />
          </div>

          {formRow !== undefined && canManage && (
            <ScheduleForm
              key={formRow?.id ?? 'baru'}
              row={formRow}
              churchId={activeChurchId}
              defaultDate={today || monthKey}
              canNotify={canNotify}
              onCancel={() => setFormRow(undefined)}
              onDone={(notify, saved) => {
                setFormRow(undefined);
                void reload();
                if (notify && saved) void sendNotification(saved);
              }}
            />
          )}

          <Card
            title={`Kalender ${viewYear}-${pad(viewMonth)}`}
            description="Klik kegiatan pada tanggal untuk melihat detailnya."
            actions={
              <div className="flex flex-wrap gap-2">
                <button type="button" className="app-btn app-btn-ghost" onClick={() => changeMonth(-1)}>
                  <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
                </button>
                <button type="button" className="app-btn app-btn-ghost" onClick={goToToday}>
                  Bulan ini
                </button>
                <button type="button" className="app-btn app-btn-ghost" onClick={() => changeMonth(1)}>
                  Berikutnya <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line text-center">
              {WEEKDAYS.map((day) => (
                <div key={day} className="bg-surface-muted px-2 py-2 text-[11px] font-semibold text-muted">
                  {day}
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
              {cells.map((cell) => {
                const items = cell.date ? byDate.get(cell.date) ?? [] : [];
                const isToday = Boolean(cell.date && cell.date === today);
                return (
                  <div
                    key={cell.key}
                    className={`min-h-24 bg-surface p-2 ${cell.date ? '' : 'opacity-50'} ${isToday ? 'ring-2 ring-inset ring-sky-400' : ''}`}
                  >
                    {cell.day !== null && (
                      <span className={`text-[11px] font-semibold ${isToday ? 'text-sky-600' : 'text-muted'}`}>
                        {cell.day}
                      </span>
                    )}
                    <div className="mt-1 space-y-1">
                      {items.slice(0, 3).map((row) => (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => setDetailRow(row)}
                          title={row.title}
                          className={`block w-full truncate rounded px-1.5 py-1 text-left text-[10px] ${
                            row.is_published
                              ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                              : 'bg-surface-muted text-muted'
                          }`}
                        >
                          {row.start_time ? `${formatTime(row.start_time)} ` : ''}
                          {row.title}
                        </button>
                      ))}
                      {items.length > 3 && (
                        <span className="block px-1 text-[10px] text-muted">+{items.length - 3} lagi</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title="Daftar kegiatan" description={`${filtered.length} jadwal pada bulan ini`}>
            <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  className="app-input pl-9"
                  placeholder="Cari kegiatan, lokasi, atau pemimpin"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <select
                className="app-input"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="all">Semua kategori</option>
                {activeCategories.map((value) => (
                  <option key={value} value={value}>
                    {categoryLabel(value)}
                  </option>
                ))}
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="Belum ada jadwal"
                description="Tambah jadwal baru atau ubah bulan dan filter pencarian."
                action={
                  canManage ? (
                    <button type="button" className="app-btn app-btn-primary" onClick={() => setFormRow(null)}>
                      <Plus className="h-3.5 w-3.5" /> Jadwal baru
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="divide-y divide-line">
                {filtered.map((row) => (
                  <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-navy">{row.title}</span>
                        <StatusBadge status={row.is_published ? 'published' : 'draft'} />
                        <span className="text-[11px] text-muted">{categoryLabel(row.category)}</span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" /> {formatDate(row.event_date)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {formatTime(row.start_time)} - {formatTime(row.end_time)}
                        </span>
                        {row.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {row.location}
                          </span>
                        )}
                        {row.speaker_or_leader && (
                          <span className="inline-flex items-center gap-1">
                            <UserRound className="h-3 w-3" /> {row.speaker_or_leader}
                          </span>
                        )}
                      </p>
                      {row.notes && <p className="mt-1 whitespace-pre-line text-xs text-muted">{row.notes}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                        onClick={() => setDetailRow(row)}
                      >
                        Detail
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
                            {row.is_published ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {row.is_published ? 'Tarik' : 'Terbitkan'}
                          </button>
                          {canNotify && row.is_published && (
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              disabled={busyId === row.id}
                              onClick={() =>
                                void sendNotification({
                                  id: row.id,
                                  title: row.title,
                                  category: row.category,
                                  event_date: row.event_date,
                                  start_time: row.start_time,
                                  end_time: row.end_time,
                                })
                              }
                            >
                              <Send className="h-3 w-3" /> Notifikasi
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                              onClick={() => setDeleteRow(row)}
                            >
                              <Trash2 className="h-3 w-3" /> Hapus
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <Modal
        open={Boolean(detailRow)}
        title={detailRow?.title ?? 'Detail jadwal'}
        onClose={() => setDetailRow(null)}
        wide
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detailRow.is_published ? 'published' : 'draft'} />
              <span className="text-xs text-muted">{categoryLabel(detailRow.category)}</span>
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <p className="text-muted">
                <span className="app-label">Tanggal</span>
                {formatDate(detailRow.event_date)}
              </p>
              <p className="text-muted">
                <span className="app-label">Jam</span>
                {formatTime(detailRow.start_time)} - {formatTime(detailRow.end_time)}
              </p>
              <p className="text-muted">
                <span className="app-label">Lokasi</span>
                {detailRow.location ?? '-'}
              </p>
              <p className="text-muted">
                <span className="app-label">Pemimpin</span>
                {detailRow.speaker_or_leader ?? '-'}
              </p>
            </div>
            {detailRow.notes && (
              <p className="whitespace-pre-line rounded-xl border border-line bg-surface-muted/40 p-4 text-sm text-muted">
                {detailRow.notes}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {canManage && (
                <button
                  type="button"
                  className="app-btn app-btn-primary"
                  onClick={() => {
                    setFormRow(detailRow);
                    setDetailRow(null);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit jadwal
                </button>
              )}
              <button type="button" className="app-btn app-btn-ghost" onClick={() => setDetailRow(null)}>
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteRow)}
        title="Hapus jadwal?"
        description={`Jadwal "${deleteRow?.title ?? ''}" akan disembunyikan dari daftar.`}
        loading={busyId === deleteRow?.id}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteRow(null)}
      />
    </div>
  );
}
