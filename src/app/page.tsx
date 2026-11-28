'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  ArrowRight,
  Cake,
  CalendarDays,
  FileText,
  HandCoins,
  History,
  LockKeyhole,
  Megaphone,
  Users,
  UsersRound,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
import {
  Card,
  EmptyState,
  PageHeader,
  Skeleton,
  SkeletonCards,
  SkeletonTable,
  StatCard,
} from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  AUDIT_VIEWER_ROLES,
  FINANCE_ROLES,
  hasAnyRole,
  roleLabel,
} from '@/lib/permissions';
import type {
  Announcement,
  AuditLog,
  Family,
  Member,
  Offering,
  Schedule,
} from '@/lib/types';

const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

type ChartPoint = { key: string; label: string; value: number };

/** Enam bulan terakhir dihitung dari tanggal klien, bukan saat prerender. */
function lastSixMonths(today: string): Array<{ key: string; label: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return [];
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (5 - index), 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    return { key, label: MONTH_LABELS[date.getUTCMonth()] };
  });
}

function notDeleted<T extends { deleted_at?: string | null }>(rows: T[]): T[] {
  return rows.filter((row) => !row.deleted_at);
}

function formatRupiah(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

function recentSort(a: string | null | undefined, b: string | null | undefined) {
  return (b ?? '').localeCompare(a ?? '');
}

function BarChart({
  data,
  barClass,
  formatValue,
}: {
  data: ChartPoint[];
  barClass: string;
  formatValue?: (value: number) => string;
}) {
  const max = Math.max(1, ...data.map((point) => point.value));
  return (
    <div
      className="flex h-48 items-end gap-2 sm:gap-3"
      role="img"
      aria-label={data.map((point) => `${point.label}: ${point.value}`).join(', ')}
    >
      {data.map((point) => (
        <div key={point.key} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <span className="truncate text-[10px] font-medium text-muted" title={formatValue ? formatValue(point.value) : String(point.value)}>
            {formatValue ? formatValue(point.value) : point.value}
          </span>
          <div className="flex h-28 w-full items-end overflow-hidden rounded-lg bg-surface-muted">
            <div
              className={`w-full rounded-lg transition-all ${barClass}`}
              style={{ height: `${point.value > 0 ? Math.max(6, (point.value / max) * 100) : 2}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-muted">{point.label}</span>
        </div>
      ))}
    </div>
  );
}

function SectionSkeleton() {
  return (
    <div className="space-y-3 p-1">
      <div className="h-3 w-28 rounded bg-surface-muted" />
      <SkeletonTable rows={3} />
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();
  const { activeChurch, churches, loading: churchLoading } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const today = useToday();

  const {
    rows: memberRows,
    loading: membersLoading,
    error: membersError,
  } = useTenantRecords<Member>('members');
  const {
    rows: familyRows,
    loading: familiesLoading,
    error: familiesError,
  } = useTenantRecords<Family>('families');
  const {
    rows: letterRows,
    loading: lettersLoading,
    error: lettersError,
  } = useTenantRecords<{ id: string; status: string; deleted_at?: string | null }>('letter_requests', 'id, status, deleted_at');
  const {
    rows: scheduleRows,
    loading: schedulesLoading,
    error: schedulesError,
  } = useTenantRecords<Schedule>('schedules');
  const {
    rows: announcementRows,
    loading: announcementsLoading,
    error: announcementsError,
  } = useTenantRecords<Announcement>('announcements');

  const canViewOfferings =
    !membershipLoading && hasAnyRole(role, [...FINANCE_ROLES, 'pendeta']);
  const canViewAudit = !membershipLoading && hasAnyRole(role, AUDIT_VIEWER_ROLES);

  const {
    rows: offeringRows,
    loading: offeringsLoading,
    error: offeringsError,
  } = useTenantRecords<Offering>('offerings', '*', canViewOfferings);
  const {
    rows: auditRows,
    loading: auditLoading,
    error: auditError,
  } = useTenantRecords<AuditLog>('audit_logs', '*', canViewAudit);

  const months = useMemo(() => lastSixMonths(today), [today]);
  const monthKeys = useMemo(() => new Set(months.map((month) => month.key)), [months]);

  const liveMembers = useMemo(() => notDeleted(memberRows), [memberRows]);
  const liveFamilies = useMemo(() => notDeleted(familyRows), [familyRows]);
  const activeMembers = useMemo(
    () => liveMembers.filter((member) => member.membership_status === 'aktif'),
    [liveMembers],
  );
  const pendingLetters = useMemo(
    () => notDeleted(letterRows).filter((letter) => ['diajukan', 'diproses'].includes(letter.status)).length,
    [letterRows],
  );

  const verifiedOfferings = useMemo(
    () =>
      offeringRows.filter(
        (offering) =>
          offering.is_verified &&
          Boolean(offering.offering_date) &&
          monthKeys.has(offering.offering_date.slice(0, 7)),
      ),
    [offeringRows, monthKeys],
  );
  const verifiedTotal = useMemo(
    () => verifiedOfferings.reduce((total, row) => total + Number(row.amount ?? 0), 0),
    [verifiedOfferings],
  );

  const offeringSeries = useMemo<ChartPoint[]>(
    () =>
      months.map((month) => ({
        key: month.key,
        label: month.label,
        value: verifiedOfferings
          .filter((row) => row.offering_date.startsWith(month.key))
          .reduce((total, row) => total + Number(row.amount ?? 0), 0),
      })),
    [months, verifiedOfferings],
  );
  const memberSeries = useMemo<ChartPoint[]>(
    () =>
      months.map((month) => ({
        key: month.key,
        label: month.label,
        value: liveMembers.filter((member) => member.join_date?.startsWith(month.key)).length,
      })),
    [months, liveMembers],
  );

  const upcomingSchedules = useMemo(() => {
    if (!today) return [];
    return scheduleRows
      .filter((row) => row.is_published && row.event_date >= today)
      .sort((a, b) =>
        `${a.event_date} ${a.start_time ?? ''}`.localeCompare(`${b.event_date} ${b.start_time ?? ''}`),
      )
      .slice(0, 5);
  }, [scheduleRows, today]);

  const recentAnnouncements = useMemo(() => {
    if (!today) return [];
    return notDeleted(announcementRows)
      .filter(
        (row) =>
          row.is_published &&
          (!row.expires_at || row.expires_at.slice(0, 10) >= today),
      )
      .sort((a, b) => recentSort(b.published_at ?? b.created_at, a.published_at ?? a.created_at))
      .slice(0, 4);
  }, [announcementRows, today]);

  const birthdaysThisMonth = useMemo(() => {
    const month = today.slice(5, 7);
    if (!month) return [];
    return liveMembers
      .filter((member) => member.birth_date?.slice(5, 7) === month)
      .sort((a, b) => (a.birth_date ?? '').localeCompare(b.birth_date ?? ''))
      .slice(0, 5);
  }, [liveMembers, today]);

  const recentActivity = useMemo(
    () => [...auditRows].sort((a, b) => recentSort(a.created_at, b.created_at)).slice(0, 5),
    [auditRows],
  );

  const busy =
    !today ||
    churchLoading ||
    membershipLoading ||
    membersLoading ||
    familiesLoading ||
    lettersLoading ||
    schedulesLoading ||
    announcementsLoading ||
    (canViewOfferings && offeringsLoading) ||
    (canViewAudit && auditLoading);

  const loadError =
    membersError ??
    familiesError ??
    lettersError ??
    schedulesError ??
    announcementsError ??
    (canViewOfferings ? offeringsError : null) ??
    (canViewAudit ? auditError : null);

  const greeting = user?.email ? user.email.split('@')[0] : 'Pengguna';

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title={`Selamat datang, ${greeting}`}
          description={
            activeChurch
              ? `Ringkasan operasional ${activeChurch.name}. ${churches.length} gereja tersedia pada akun Anda.`
              : 'Pilih gereja aktif di header untuk melihat ringkasan operasional.'
          }
          actions={
            hasAnyRole(role, ['owner', 'admin', 'sekretariat', 'pendeta']) ? (
              <Link href="/members" className="app-btn app-btn-primary">
                Kelola jemaat <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link href="/birthdays" className="app-btn app-btn-ghost">
                Lihat ulang tahun
              </Link>
            )
          }
        />

        {loadError && (
          <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:border-rose-900">
            Sebagian statistik belum dapat dimuat: {loadError}
          </div>
        )}

        {busy ? (
          <SkeletonCards />
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total jemaat"
              value={liveMembers.length}
              icon={Users}
              hint={`${activeMembers.length} berstatus aktif`}
              tone="navy"
            />
            <StatCard
              label="Keluarga jemaat"
              value={liveFamilies.length}
              icon={UsersRound}
              hint="Kartu keluarga terdaftar"
              tone="violet"
            />
            <StatCard
              label="Surat menunggu proses"
              value={pendingLetters}
              icon={FileText}
              hint="Diajukan atau diproses"
              tone="gold"
            />
            <StatCard
              label="Persembahan terverifikasi"
              value={
                canViewOfferings ? (
                  formatRupiah(verifiedTotal)
                ) : (
                  <span className="text-base font-medium text-muted">Tersembunyi</span>
                )
              }
              icon={HandCoins}
              hint={
                canViewOfferings
                  ? `${verifiedOfferings.length} transaksi dalam 6 bulan terakhir`
                  : `Hanya ${roleLabel('bendahara')}, admin, dan pendeta`
              }
              tone="green"
            />
          </section>
        )}

        <section className="grid gap-4 lg:grid-cols-2">
          <Card
            title="Persembahan terverifikasi"
            description="Rekap enam bulan terakhir"
          >
            {busy ? (
              <Skeleton className="h-44 w-full" />
            ) : !canViewOfferings ? (
              <div className="flex items-start gap-3 rounded-xl bg-surface-muted p-4 text-sm text-muted">
                <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
                Nominal persembahan hanya ditampilkan untuk bendahara, admin gereja, dan pendeta.
              </div>
            ) : (
              <BarChart data={offeringSeries} barClass="bg-emerald-500" formatValue={formatRupiah} />
            )}
          </Card>

          <Card
            title="Jemaat bergabung"
            description="Jumlah anggota baru per bulan, enam bulan terakhir"
          >
            {busy ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <BarChart data={memberSeries} barClass="bg-sky-500" />
            )}
          </Card>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <Card
            title="Pengumuman terbaru"
            description="Informasi yang diterbitkan untuk jemaat"
            actions={
              <Link href="/announcements" className="text-xs font-semibold text-navy hover:underline">
                Semua
              </Link>
            }
          >
            {busy ? (
              <SectionSkeleton />
            ) : recentAnnouncements.length === 0 ? (
              <EmptyState title="Belum ada pengumuman" description="Pengumuman yang diterbitkan akan muncul di sini." icon={Megaphone} />
            ) : (
              <ul className="space-y-3">
                {recentAnnouncements.map((announcement) => (
                  <li key={announcement.id} className="rounded-xl border border-line bg-surface p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold">{announcement.title}</p>
                      <span className="text-[11px] text-muted">
                        {formatDate((announcement.published_at ?? announcement.created_at).slice(0, 10))}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{announcement.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Jadwal terdekat"
            description="Kegiatan dan ibadah yang akan datang"
            actions={
              <Link href="/schedules" className="text-xs font-semibold text-navy hover:underline">
                Lihat kalender
              </Link>
            }
          >
            {busy ? (
              <SectionSkeleton />
            ) : upcomingSchedules.length === 0 ? (
              <EmptyState title="Belum ada jadwal" description="Jadwal yang diterbitkan akan muncul di sini." icon={CalendarDays} />
            ) : (
              <ul className="space-y-2">
                {upcomingSchedules.map((schedule) => (
                  <li key={schedule.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div>
                      <p className="text-sm font-semibold">{schedule.title}</p>
                      <p className="text-[11px] text-muted">
                        {schedule.location || 'Lokasi belum ditentukan'}
                        {schedule.speaker_or_leader ? ` · ${schedule.speaker_or_leader}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-navy">
                      {formatDate(schedule.event_date)}
                      {schedule.start_time ? ` · ${schedule.start_time.slice(0, 5)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <Card
            title="Ulang tahun bulan ini"
            description="Jemaat yang merayakan ulang tahun pada bulan ini"
            actions={
              <Link href="/birthdays" className="text-xs font-semibold text-navy hover:underline">
                Kirim ucapan
              </Link>
            }
          >
            {busy ? (
              <SectionSkeleton />
            ) : birthdaysThisMonth.length === 0 ? (
              <EmptyState title="Belum ada ulang tahun" description="Tidak ada jemaat dengan tanggal lahir di bulan ini." icon={Cake} />
            ) : (
              <ul className="space-y-2">
                {birthdaysThisMonth.map((member) => (
                  <li key={member.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      {(member.full_name ?? '?').slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{member.full_name}</p>
                      <p className="text-[11px] text-muted">{member.rayon ?? member.sector ?? 'Tanpa rayon'}</p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-navy">
                      {formatDate(member.birth_date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Aktivitas terbaru"
            description="Jejak perubahan data gereja"
            actions={
              canViewAudit ? (
                <Link href="/aktivitas" className="text-xs font-semibold text-navy hover:underline">
                  Semua aktivitas
                </Link>
              ) : undefined
            }
          >
            {busy ? (
              <SectionSkeleton />
            ) : !canViewAudit ? (
              <div className="flex items-start gap-3 rounded-xl bg-surface-muted p-4 text-sm text-muted">
                <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
                Log aktivitas hanya dapat dilihat oleh owner dan admin gereja.
              </div>
            ) : recentActivity.length === 0 ? (
              <EmptyState title="Belum ada aktivitas" description="Perubahan data akan dicatat di sini." icon={History} />
            ) : (
              <ul className="space-y-2">
                {recentActivity.map((log) => (
                  <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{log.action}</p>
                      <p className="text-[11px] text-muted">
                        {log.entity_type}
                        {log.details && Object.keys(log.details).length > 0
                          ? ` · ${Object.values(log.details).slice(0, 2).filter(Boolean).join(', ') || 'detail'}`
                          : ''}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted">{formatDateTime(log.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { href: '/members', label: 'Data Jemaat', icon: Users, description: 'Profil, status, dan rayon jemaat' },
            { href: '/families', label: 'Keluarga', icon: UsersRound, description: 'Kartu keluarga dan anggotanya' },
            { href: '/letters', label: 'Administrasi Surat', icon: FileText, description: 'Pengajuan dan penerbitan surat' },
            { href: '/offerings', label: 'Persembahan', icon: HandCoins, description: 'Pencatatan dan verifikasi' },
          ].map((module) => {
            const Icon = module.icon;
            return (
              <Link
                key={module.href}
                href={module.href}
                className="app-card app-enter group space-y-2 p-5 transition hover:border-navy/40 hover:shadow-md"
              >
                <Icon className="h-5 w-5 text-navy" />
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">{module.label}</h2>
                  <ArrowRight className="h-3.5 w-3.5 text-muted transition group-hover:translate-x-0.5" />
                </div>
                <p className="text-xs text-muted">{module.description}</p>
              </Link>
            );
          })}
        </section>

        {role && (
          <p className="text-center text-[11px] text-muted">
            Hak akses Anda di gereja ini: <span className="font-semibold text-navy">{roleLabel(role)}</span>
          </p>
        )}
      </div>
    </main>
  );
}
