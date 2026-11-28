'use client';

import { useMemo, useState } from 'react';
import { BookOpen, Download, FileText, HandCoins, Package, Users } from 'lucide-react';
import { useChurch } from '@/context/ChurchContext';
import { useToast } from '@/context/ToastContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
import { Card, PageHeader, SkeletonCards, SkeletonTable, StatCard } from '@/components/ui';
import { REPORT_VIEWER_ROLES, hasAnyRole } from '@/lib/permissions';
import { downloadXlsx, type XlsxSheet } from '@/lib/excel';
import { downloadTablePdf } from '@/lib/pdf';
import { formatCurrency, formatDate } from '@/lib/format';
import type { Announcement, Asset, LetterRequest, Member, Warta } from '@/lib/types';

type OfferingReportRow = {
  id: string;
  church_id: string;
  offering_date: string;
  category: string;
  amount: number;
  status?: string | null;
  is_verified: boolean;
  donor_user_id?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

type ChartItem = { label: string; value: number };
type Preset = 'semua' | 'bulan_ini' | 'bulan_lalu' | 'tahun_ini' | 'custom';

function countBy<T>(rows: T[], keyOf: (row: T) => string): ChartItem[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row) || 'Lainnya';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([label, value]) => ({ label, value })).sort(
    (a, b) => b.value - a.value || a.label.localeCompare(b.label),
  );
}

function sumBy<T>(rows: T[], keyOf: (row: T) => string, amountOf: (row: T) => number): ChartItem[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row) || 'Lainnya';
    totals.set(key, (totals.get(key) ?? 0) + amountOf(row));
  }
  return Array.from(totals, ([label, value]) => ({ label, value })).sort(
    (a, b) => b.value - a.value || a.label.localeCompare(b.label),
  );
}

function numberInRange(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function BarChart({
  items,
  formatter,
  emptyText = 'Belum ada data pada periode ini.',
}: {
  items: ChartItem[];
  formatter?: (value: number) => string;
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{emptyText}</p>;
  }

  const max = Math.max(1, ...items.map((item) => item.value));
  const show = items.slice(0, 10);

  return (
    <div className="space-y-3">
      {show.map((item) => (
        <div key={item.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs">
          <span className="truncate font-medium" title={item.label}>{item.label}</span>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-navy"
              style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }}
            />
          </div>
          <span className="whitespace-nowrap font-semibold tabular-nums">
            {formatter ? formatter(item.value) : String(item.value)}
          </span>
        </div>
      ))}
      {items.length > show.length && (
        <p className="text-[11px] text-muted">Menampilkan {show.length} dari {items.length} kategori.</p>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { activeChurch } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const toast = useToast();
  const today = useToday();

  const [preset, setPreset] = useState<Preset>('semua');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');

  const canViewReports = hasAnyRole(role, REPORT_VIEWER_ROLES);

  const { rows: memberRows, loading: membersLoading } = useTenantRecords<Member>('members');
  const { rows: letterRows, loading: lettersLoading } = useTenantRecords<LetterRequest>('letter_requests');
  const { rows: assetRows, loading: assetsLoading } = useTenantRecords<Asset>('assets');
  const { rows: wartaRows, loading: wartaLoading } = useTenantRecords<Warta>('warta');
  const { rows: announcementRows, loading: announcementsLoading } = useTenantRecords<Announcement>('announcements');
  const { rows: offeringRows, loading: offeringsLoading } = useTenantRecords<OfferingReportRow>(
    'offerings',
    '*',
    canViewReports,
  );

  function applyPreset(next: string) {
    const value = next as Preset;
    setPreset(value);
    const reference = today || new Date().toISOString().slice(0, 10);
    const month = reference.slice(0, 7);

    if (value === 'bulan_ini') {
      setDari(`${month}-01`);
      setSampai(reference);
    } else if (value === 'bulan_lalu') {
      const previous = new Date(`${month}-01T00:00:00Z`);
      previous.setUTCMonth(previous.getUTCMonth() - 1);
      const previousMonth = previous.toISOString().slice(0, 7);
      const lastDay = new Date(previous.getUTCFullYear(), previous.getUTCMonth() + 1, 0)
        .toISOString()
        .slice(0, 10);
      setDari(`${previousMonth}-01`);
      setSampai(lastDay);
    } else if (value === 'tahun_ini') {
      setDari(`${reference.slice(0, 4)}-01-01`);
      setSampai(reference);
    } else {
      setDari('');
      setSampai('');
    }
  }

  function inPeriod(date?: string | null) {
    if (!date) return preset === 'semua' && !dari && !sampai;
    const value = date.slice(0, 10);
    if (dari && value < dari) return false;
    if (sampai && value > sampai) return false;
    return true;
  }

  const members = useMemo(
    () => memberRows.filter((row) => !row.deleted_at && inPeriod(row.join_date ?? row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memberRows, preset, dari, sampai],
  );

  const letters = useMemo(
    () => letterRows.filter((row) => !row.deleted_at && inPeriod(row.requested_date ?? row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [letterRows, preset, dari, sampai],
  );

  const assets = useMemo(
    () => assetRows.filter((row) => !row.deleted_at && inPeriod(row.purchase_date ?? row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assetRows, preset, dari, sampai],
  );

  const wartas = useMemo(
    () => wartaRows.filter((row) => !row.deleted_at && inPeriod(row.issue_date ?? row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wartaRows, preset, dari, sampai],
  );

  const announcements = useMemo(
    () => announcementRows.filter((row) => !row.deleted_at && inPeriod(row.published_at ?? row.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [announcementRows, preset, dari, sampai],
  );

  const offerings = useMemo(
    () => offeringRows.filter((row) => !row.deleted_at && inPeriod(row.offering_date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [offeringRows, preset, dari, sampai],
  );

  const charts = useMemo(
    () => ({
      memberStatus: countBy(members, (row) => row.membership_status || 'tidak diketahui'),
      memberRayon: countBy(members, (row) => row.rayon ?? row.sector ?? 'Tanpa rayon'),
      letterType: countBy(letters, (row) => row.letter_type || 'lainnya'),
      letterStatus: countBy(letters, (row) => row.status || 'diajukan'),
      letterMonth: countBy(letters, (row) => (row.requested_date ?? row.created_at).slice(0, 7)),
      offeringCategory: sumBy(offerings, (row) => row.category, (row) => numberInRange(row.amount)),
      offeringMonth: sumBy(offerings, (row) => row.offering_date.slice(0, 7), (row) => numberInRange(row.amount)),
      assetCondition: countBy(assets, (row) => row.condition_status || 'baik'),
      assetValue: sumBy(
        assets,
        (row) => row.condition_status || 'baik',
        (row) => numberInRange(row.purchase_price) * Math.max(0, Math.floor(numberInRange(row.quantity))),
      ),
      wartaStatus: countBy(wartas, (row) => row.status || 'draft'),
      announcementMonth: countBy(announcements, (row) => (row.published_at ?? row.created_at).slice(0, 7)),
    }),
    [members, letters, offerings, assets, wartas, announcements],
  );

  const periodLabel = dari || sampai ? `${dari || 'Awal'} s.d. ${sampai || 'Akhir'}` : 'Seluruh periode';

  function handleExportExcel() {
    const sheets: XlsxSheet[] = [
      {
        name: 'Ringkasan',
        rows: [
          {
            Gereja: activeChurch?.name ?? '-',
            Periode: periodLabel,
            Jemaat: members.length,
            Surat: letters.length,
            Aset: assets.length,
            Persembahan: canViewReports ? offerings.length : 'Tidak tersedia',
            Warta: wartas.length,
            Pengumuman: announcements.length,
          },
        ],
      },
      {
        name: 'Jemaat',
        rows: members.map((row) => ({
          'No. induk': row.member_number ?? '',
          Nama: row.full_name,
          Status: row.membership_status,
          Rayon: row.rayon ?? row.sector ?? '',
          'Tanggal bergabung': formatDate(row.join_date),
        })),
      },
      {
        name: 'Surat',
        rows: letters.map((row) => ({
          'No. surat': row.letter_number ?? '',
          Jenis: row.letter_type,
          Status: row.status,
          Pemohon: row.applicant_name,
          Tanggal: formatDate(row.requested_date ?? row.created_at),
        })),
      },
      {
        name: 'Aset',
        rows: assets.map((row) => ({
          'Kode aset': row.asset_code,
          Nama: row.name,
          Kondisi: row.condition_status,
          Jumlah: numberInRange(row.quantity),
          'Nilai': canViewReports
            ? numberInRange(row.purchase_price) * numberInRange(row.quantity)
            : 'Disembunyikan',
          Lokasi: row.location ?? '',
        })),
      },
      {
        name: 'WartaPengumuman',
        rows: [
          ...wartas.map((row) => ({
            Jenis: 'Warta',
            Judul: row.title,
            Status: row.status,
            Tanggal: formatDate(row.issue_date),
          })),
          ...announcements.map((row) => ({
            Jenis: 'Pengumuman',
            Judul: row.title,
            Status: row.is_published ? 'published' : 'draft',
            Tanggal: formatDate(row.published_at ?? row.created_at),
          })),
        ],
      },
    ];

    if (canViewReports) {
      sheets.push({
        name: 'Persembahan',
        rows: offerings.map((row) => ({
          Tanggal: formatDate(row.offering_date),
          Kategori: row.category,
          Nominal: numberInRange(row.amount),
          Status: row.status ?? (row.is_verified ? 'terverifikasi' : 'menunggu_verifikasi'),
        })),
      });
    }

    downloadXlsx(`laporan-${activeChurch?.slug ?? 'gereja'}.xlsx`, sheets);
    toast.success('Laporan Excel multi-sheet diunduh.');
  }

  function handleExportPdf() {
    const rows: Array<Array<unknown>> = [];
    const append = (section: string, items: ChartItem[], suffix = '') => {
      for (const item of items) rows.push([section, item.label, item.value, suffix]);
    };

    append('Jemaat/status', charts.memberStatus);
    append('Jemaat/rayon', charts.memberRayon);
    append('Surat/jenis', charts.letterType);
    append('Surat/status', charts.letterStatus);
    append('Surat/bulan', charts.letterMonth);
    append('Aset/kondisi', charts.assetCondition);
    if (canViewReports) {
      append('Aset/nilai', charts.assetValue, 'Rp');
      append('Persembahan/kategori', charts.offeringCategory, 'Rp');
      append('Persembahan/bulan', charts.offeringMonth, 'Rp');
    }
    append('Warta/status', charts.wartaStatus);
    append('Pengumuman/bulan', charts.announcementMonth);

    downloadTablePdf(
      `laporan-${activeChurch?.slug ?? 'gereja'}.pdf`,
      'Laporan Gereja',
      ['Bagian', 'Kategori', 'Jumlah', 'Satuan'],
      rows,
      `${activeChurch?.name ?? 'Gereja'} · ${periodLabel}`,
    );
    toast.success('Laporan PDF diunduh.');
  }

  const loadingPage =
    membershipLoading ||
    membersLoading ||
    lettersLoading ||
    assetsLoading ||
    wartaLoading ||
    announcementsLoading ||
    (canViewReports && offeringsLoading);

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title="Laporan"
          description={`Rekap jemaat, surat, persembahan, aset, warta, dan pengumuman${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
          actions={
            <>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportExcel}>
                <Download className="h-3.5 w-3.5" /> Excel multi-sheet
              </button>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportPdf}>
                <FileText className="h-3.5 w-3.5" /> PDF
              </button>
            </>
          }
        />

        <Card title="Filter periode" description="Filter ini dipakai untuk seluruh bagian laporan dan ekspor.">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="app-label">Periode cepat</label>
              <select className="app-input" value={preset} onChange={(event) => applyPreset(event.target.value)}>
                <option value="semua">Seluruh periode</option>
                <option value="bulan_ini">Bulan ini</option>
                <option value="bulan_lalu">Bulan lalu</option>
                <option value="tahun_ini">Tahun ini</option>
                <option value="custom">Rentang manual</option>
              </select>
            </div>
            <div>
              <label className="app-label">Dari tanggal</label>
              <input
                type="date"
                className="app-input"
                value={dari}
                onChange={(event) => {
                  setPreset('custom');
                  setDari(event.target.value);
                }}
              />
            </div>
            <div>
              <label className="app-label">Sampai tanggal</label>
              <input
                type="date"
                className="app-input"
                value={sampai}
                onChange={(event) => {
                  setPreset('custom');
                  setSampai(event.target.value);
                }}
              />
            </div>
            <div className="flex items-end">
              <p className="text-xs text-muted">Periode aktif: <strong className="text-foreground">{periodLabel}</strong></p>
            </div>
          </div>
        </Card>

        {loadingPage ? (
          <>
            <SkeletonCards count={4} />
            <SkeletonTable rows={6} />
          </>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Jemaat" value={String(members.length)} icon={Users} tone="navy" />
              <StatCard label="Surat" value={String(letters.length)} icon={FileText} tone="gold" />
              <StatCard label="Aset" value={String(assets.length)} icon={Package} tone="green" />
              <StatCard
                label="Persembahan"
                value={canViewReports ? String(offerings.length) : '—'}
                icon={HandCoins}
                tone="violet"
                hint={canViewReports ? 'Jumlah transaksi' : 'Hanya untuk REPORT_VIEWER_ROLES'}
              />
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <Card title="Jemaat — status" description={`${members.length} anggota pada periode ini.`}>
                <BarChart items={charts.memberStatus} />
              </Card>
              <Card title="Jemaat — rayon" description="Sebaran anggota berdasarkan rayon atau sektor.">
                <BarChart items={charts.memberRayon} />
              </Card>
            </section>

            <section className="grid gap-4 lg:grid-cols-3">
              <Card title="Surat — jenis" description="Jumlah permohonan per jenis surat.">
                <BarChart items={charts.letterType} />
              </Card>
              <Card title="Surat — status" description="Status administrasi surat.">
                <BarChart items={charts.letterStatus} />
              </Card>
              <Card title="Surat — bulan" description="Surat berdasarkan bulan permohonan.">
                <BarChart items={charts.letterMonth} />
              </Card>
            </section>

            {canViewReports ? (
              <section className="grid gap-4 lg:grid-cols-2">
                <Card title="Persembahan — kategori" description="Total nominal per kategori (hanya untuk peran yang berhak).">
                  <BarChart items={charts.offeringCategory} formatter={formatCurrency} />
                </Card>
                <Card title="Persembahan — bulan" description="Total nominal per bulan pengajuan.">
                  <BarChart items={charts.offeringMonth} formatter={formatCurrency} />
                </Card>
              </section>
            ) : (
              <Card title="Persembahan" description="Ringkasan nominal persembahan tidak ditampilkan untuk peran Anda.">
                <p className="text-sm text-muted">
                  Data persembahan hanya tersedia untuk owner, admin, bendahara, dan pendeta.
                </p>
              </Card>
            )}

            <section className="grid gap-4 lg:grid-cols-2">
              <Card title="Aset — kondisi" description={`${assets.length} aset tercatat pada periode ini.`}>
                <BarChart items={charts.assetCondition} />
              </Card>
              <Card
                title={canViewReports ? 'Aset — nilai per kondisi' : 'Aset — distribusi'}
                description={canViewReports ? 'Total nilai aset berdasarkan kondisi.' : 'Nilai aset disembunyikan untuk peran Anda.'}
              >
                <BarChart
                  items={canViewReports ? charts.assetValue : charts.assetCondition}
                  formatter={canViewReports ? formatCurrency : undefined}
                />
              </Card>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <Card title="Warta — status" description="Jumlah warta berdasarkan status penerbitan.">
                <BarChart items={charts.wartaStatus} />
              </Card>
              <Card title="Pengumuman — bulan" description="Pengumuman berdasarkan tanggal terbit.">
                <BarChart items={charts.announcementMonth} />
              </Card>
            </section>

            <Card title="Ringkasan angka" description="Angka ini mengikuti filter periode di atas.">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Jemaat', value: String(members.length), icon: Users },
                  { label: 'Surat', value: String(letters.length), icon: FileText },
                  { label: 'Aset', value: String(assets.length), icon: Package },
                  { label: 'Warta & pengumuman', value: String(wartas.length + announcements.length), icon: BookOpen },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-muted/40 px-4 py-3">
                      <div>
                        <p className="text-xs text-muted">{item.label}</p>
                        <p className="mt-1 text-lg font-bold">{item.value}</p>
                      </div>
                      <Icon className="h-5 w-5 text-muted" />
                    </div>
                  );
                })}
              </div>
            </Card>
          </>
        )}
      </div>
    </main>
  );
}
