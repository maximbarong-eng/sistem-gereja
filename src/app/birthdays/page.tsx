'use client';

import { useMemo, useState } from 'react';
import {
  Cake,
  CalendarDays,
  Copy,
  Download,
  MessageCircle,
  PhoneOff,
  Search,
  Users,
} from 'lucide-react';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useToast } from '@/context/ToastContext';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useToday } from '@/hooks/useToday';
import { roleLabel } from '@/lib/permissions';
import {
  Card,
  EmptyState,
  Field,
  PageHeader,
  SkeletonTable,
  StatCard,
} from '@/components/ui';
import { downloadXlsx } from '@/lib/excel';
import { formatDate } from '@/lib/format';
import type { Member } from '@/lib/types';

type Period = 'month' | 'week';

function shiftMonthDay(today: string, days: number) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function isThisWeek(birthDate: string, today: string) {
  const monthDay = birthDate.slice(5, 10);
  const start = shiftMonthDay(today, 0);
  const end = shiftMonthDay(today, 6);
  return start <= end
    ? monthDay >= start && monthDay <= end
    : monthDay >= start || monthDay <= end;
}

function whatsappNumber(phone: string | null | undefined) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function greetingMessage(member: Member, churchName: string) {
  return `Selamat ulang tahun, ${member.full_name}! Semoga Tuhan memberkati hari-hari Anda dengan sehat, sukacita, dan berkat melimpah. — ${churchName}`;
}

function ageOn(birthDate: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const age = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return birthDate.slice(5) > today.slice(5) ? age - 1 : age;
}

export default function BirthdaysPage() {
  const { activeChurch } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error } = useTenantRecords<Member>('members');
  const [period, setPeriod] = useState<Period>('month');
  const [search, setSearch] = useState('');
  const [rayonFilter, setRayonFilter] = useState('');

  const liveMembers = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);
  const withBirthDate = useMemo(
    () => liveMembers.filter((member) => /^\d{4}-\d{2}-\d{2}$/.test(member.birth_date ?? '')),
    [liveMembers],
  );

  const thisMonth = useMemo(() => {
    const month = today.slice(5, 7);
    if (!month) return [];
    return withBirthDate.filter((member) => member.birth_date?.slice(5, 7) === month);
  }, [withBirthDate, today]);

  const thisWeek = useMemo(() => {
    if (!today) return [];
    return withBirthDate.filter((member) => isThisWeek(member.birth_date as string, today));
  }, [withBirthDate, today]);

  const rayonOptions = useMemo(
    () =>
      Array.from(
        new Set(
          withBirthDate
            .map((member) => member.rayon ?? member.sector)
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [withBirthDate],
  );

  const visibleRows = useMemo(() => {
    const source = period === 'month' ? thisMonth : thisWeek;
    const query = search.trim().toLowerCase();
    return source
      .filter((member) => {
        if (
          query &&
          ![member.full_name, member.phone, member.rayon, member.sector]
            .filter(Boolean)
            .some((value) => value!.toLowerCase().includes(query))
        ) {
          return false;
        }
        if (rayonFilter && (member.rayon ?? member.sector) !== rayonFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const left = `${(a.birth_date ?? '').slice(5)}-${a.full_name}`;
        const right = `${(b.birth_date ?? '').slice(5)}-${b.full_name}`;
        return left.localeCompare(right);
      });
  }, [period, thisMonth, thisWeek, search, rayonFilter]);

  const reachableCount = useMemo(
    () => visibleRows.filter((member) => Boolean(whatsappNumber(member.phone))).length,
    [visibleRows],
  );

  function handleWhatsApp(member: Member) {
    const number = whatsappNumber(member.phone);
    if (!number) {
      toast.error('Nomor telepon jemaat belum tersedia.');
      return;
    }
    const message = greetingMessage(member, activeChurch?.name ?? 'Gereja');
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  }

  async function handleCopy(member: Member) {
    const message = greetingMessage(member, activeChurch?.name ?? 'Gereja');
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Ucapan disalin ke papan klip.');
    } catch {
      toast.error('Browser tidak mengizinkan akses papan klip.');
    }
  }

  function handleExport() {
    downloadXlsx(`ulang-tahun-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Ulang Tahun',
        rows: visibleRows.map((member) => ({
          Nama: member.full_name,
          'Tanggal lahir': formatDate(member.birth_date),
          Umur: ageOn(member.birth_date as string, today) ?? '',
          Rayon: member.rayon ?? member.sector ?? '',
          Telepon: member.phone ?? '',
          WhatsApp: whatsappNumber(member.phone) ?? '',
          'Status keanggotaan': member.membership_status,
          Ucapan: greetingMessage(member, activeChurch?.name ?? 'Gereja'),
        })),
      },
    ]);
    toast.success(`${visibleRows.length} data ulang tahun diekspor ke Excel.`);
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Ulang Tahun Jemaat"
          description={`Daftar jemaat yang merayakan ulang tahun${activeChurch ? ` di ${activeChurch.name}` : ''} beserta ucapan WhatsApp.`}
          actions={
            <button type="button" className="app-btn app-btn-ghost" onClick={handleExport}>
              <Download className="h-4 w-4" /> Ekspor Excel
            </button>
          }
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Role Anda: <strong className="text-navy">{role ? roleLabel(role) : '-'}</strong></span>
          <span aria-hidden="true">·</span>
          <span>Hari ini: <strong className="text-navy">{formatDate(today)}</strong></span>
        </div>

        {error && (
          <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:border-rose-900">{error}</div>
        )}

        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Ulang tahun bulan ini" value={thisMonth.length} icon={Cake} tone="gold" hint="Berdasarkan tanggal lahir" />
          <StatCard label="Dalam 7 hari ke depan" value={thisWeek.length} icon={CalendarDays} tone="navy" hint="Termasuk hari ini" />
          <StatCard label="Dapat dihubungi" value={reachableCount} icon={MessageCircle} tone="green" hint="Memiliki nomor telepon" />
        </section>

        <Card
          title="Daftar ulang tahun"
          description="Pilih periode dan kirim ucapan langsung melalui WhatsApp"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`app-btn ${period === 'month' ? 'app-btn-primary' : 'app-btn-ghost'}`}
                  onClick={() => setPeriod('month')}
                >
                  Bulan ini
                </button>
                <button
                  type="button"
                  className={`app-btn ${period === 'week' ? 'app-btn-primary' : 'app-btn-ghost'}`}
                  onClick={() => setPeriod('week')}
                >
                  Minggu ini
                </button>
              </div>
              <div className="min-w-56 flex-1">
                <Field label="Cari jemaat">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      className="app-input pl-9"
                      value={search}
                      placeholder="Nama atau telepon"
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                </Field>
              </div>
              <Field label="Rayon">
                <select className="app-input" value={rayonFilter} onChange={(event) => setRayonFilter(event.target.value)}>
                  <option value="">Semua rayon</option>
                  {rayonOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </Field>
              <span className="ml-auto pb-2 text-xs text-muted">{visibleRows.length} jemaat</span>
            </div>

            {loading || !today ? (
              <SkeletonTable rows={5} />
            ) : visibleRows.length === 0 ? (
              <EmptyState
                title="Tidak ada ulang tahun"
                description="Tidak ditemukan jemaat dengan tanggal lahir pada periode dan filter ini."
                icon={Cake}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-3 py-3 font-semibold">Jemaat</th>
                      <th className="px-3 py-3 font-semibold">Tanggal lahir</th>
                      <th className="px-3 py-3 font-semibold">Umur</th>
                      <th className="px-3 py-3 font-semibold">Rayon</th>
                      <th className="px-3 py-3 font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line bg-surface">
                    {visibleRows.map((member) => {
                      const number = whatsappNumber(member.phone);
                      return (
                        <tr key={member.id} className="hover:bg-surface-muted/60">
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                {member.full_name.slice(0, 1).toUpperCase()}
                              </span>
                              <div>
                                <p className="font-semibold text-navy">{member.full_name}</p>
                                <p className="text-[11px] text-muted">
                                  {member.phone ?? 'Nomor telepon belum tersedia'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-muted">{formatDate(member.birth_date)}</td>
                          <td className="px-3 py-3 text-muted">{ageOn(member.birth_date as string, today) ?? '-'} tahun</td>
                          <td className="px-3 py-3 text-muted">{member.rayon ?? member.sector ?? '-'}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                className="app-btn app-btn-primary px-2 py-1 text-[11px]"
                                disabled={!number}
                                onClick={() => handleWhatsApp(member)}
                                title={number ? 'Kirim ucapan via WhatsApp' : 'Nomor telepon belum tersedia'}
                              >
                                {number ? <MessageCircle className="h-3.5 w-3.5" /> : <PhoneOff className="h-3.5 w-3.5" />}
                                Ucapan WhatsApp
                              </button>
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                onClick={() => void handleCopy(member)}
                              >
                                <Copy className="h-3.5 w-3.5" /> Salin ucapan
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>

        <p className="flex items-center gap-2 text-xs text-muted">
          <Users className="h-3.5 w-3.5" />
          Data diambil langsung dari tanggal lahir jemaat aktif di database gereja.
        </p>
      </div>
    </main>
  );
}
