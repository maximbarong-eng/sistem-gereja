import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { BookOpen, CalendarDays, Church, Clock3, Mail, MapPin, Phone } from 'lucide-react';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import type { PublicChurchPage, PublicChurchWarta } from '@/lib/types';

const PUBLIC_WARTA_FIELDS: Array<{
  key: 'service_info' | 'offering_info' | 'schedule_info' | 'activities' | 'prayer_points' | 'announcements';
  label: string;
}> = [
  { key: 'service_info', label: 'Info ibadah' },
  { key: 'offering_info', label: 'Info persembahan' },
  { key: 'schedule_info', label: 'Jadwal minggu ini' },
  { key: 'activities', label: 'Kegiatan gereja' },
  { key: 'prayer_points', label: 'Pokok doa' },
  { key: 'announcements', label: 'Pengumuman' },
];

function safeImageUrl(url?: string | null) {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

/**
 * Rute dinamis ini memakai header bersama yang membaca pathname di klien.
 * Opt-out static shell hanya untuk rute ini agar prerender tidak diblokir.
 */
export const instant = false;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export default function PublicChurchPageRoute({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="min-h-[calc(100vh-8rem)] bg-slate-50 px-6 py-10 text-slate-800">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href="/daftar" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
          ← Kembali
        </Link>
        <Suspense fallback={<p className="text-sm text-slate-500">Memuat halaman gereja...</p>}>
          {params.then(({ slug }) => <PublicChurchContent slug={slug} />)}
        </Suspense>
      </div>
    </main>
  );
}

function PublicWartaCard({ warta }: { warta: PublicChurchWarta }) {
  const photo = safeImageUrl(warta.photo_url);
  return (
    <li className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{warta.title}</h3>
          <p className="text-xs text-slate-500">Edisi {formatDate(warta.issue_date)}</p>
        </div>
        {warta.published_at && (
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
            {formatDateTime(warta.published_at)}
          </span>
        )}
      </header>

      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt={`Sampul ${warta.title}`}
          className="max-h-64 w-full rounded-lg border border-slate-100 object-cover"
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {PUBLIC_WARTA_FIELDS.filter((field) => Boolean(warta[field.key])).map((field) => (
          <div key={field.key}>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</h4>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{warta[field.key]}</p>
          </div>
        ))}
      </div>
    </li>
  );
}

async function PublicChurchContent({ slug }: { slug: string }) {
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc('get_public_church_page', { p_slug: slug });
  if (error || !data) notFound();

  const church = data as unknown as PublicChurchPage;
  const address = [church.address, church.city, church.province, church.postal_code]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          {safeImageUrl(church.logo_url) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeImageUrl(church.logo_url)!}
              alt={`Logo ${church.name}`}
              className="h-16 w-16 rounded-xl border border-slate-100 object-contain"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-indigo-600">
              <Church className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-wide">Halaman publik gereja</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{church.name}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {[church.denomination, church.church_code && `Kode ${church.church_code}`]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>
        </div>

        <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
          {church.pastor_name && <p><strong>Pimpinan:</strong> {church.pastor_name}</p>}
          {church.founded_year && <p><strong>Berdiri:</strong> {church.founded_year}</p>}
          {address && (
            <p className="flex items-start gap-1.5 sm:col-span-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {address}
            </p>
          )}
          {church.phone && (
            <p className="flex items-center gap-1.5">
              <Phone className="h-4 w-4 text-slate-400" /> {church.phone}
            </p>
          )}
          {church.email && (
            <p className="flex items-center gap-1.5 break-all">
              <Mail className="h-4 w-4 shrink-0 text-slate-400" /> {church.email}
            </p>
          )}
        </div>

        {(church.vision || church.mission) && (
          <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
            {church.vision && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Visi</h2>
                <p className="mt-1 text-sm text-slate-700">{church.vision}</p>
              </div>
            )}
            {church.mission && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Misi</h2>
                <p className="mt-1 text-sm text-slate-700">{church.mission}</p>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-indigo-600" />
          <h2 className="text-lg font-semibold text-slate-900">Jadwal mendatang</h2>
        </div>

        {church.schedules.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Belum ada jadwal yang dipublikasikan.
          </p>
        ) : (
          <ul className="space-y-3">
            {church.schedules.map((schedule, index) => (
              <li
                key={`${schedule.event_date}-${schedule.title}-${index}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{schedule.title}</p>
                    <p className="text-xs text-slate-500">{schedule.category}</p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                    {formatDate(schedule.event_date)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                    {formatTime(schedule.start_time)} — {formatTime(schedule.end_time)}
                  </span>
                  {schedule.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" /> {schedule.location}
                    </span>
                  )}
                  {schedule.speaker_or_leader && <span>Pimpinan: {schedule.speaker_or_leader}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-indigo-600" />
          <h2 className="text-lg font-semibold text-slate-900">Warta terbaru</h2>
        </div>

        {!church.wartas?.length ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Belum ada warta yang diterbitkan.
          </p>
        ) : (
          <ul className="space-y-4">
            {church.wartas.map((warta, index) => (
              <PublicWartaCard key={`${warta.issue_date}-${warta.title}-${index}`} warta={warta} />
            ))}
          </ul>
        )}
      </section>

      <p className="text-center text-[11px] text-slate-400">
        Halaman ini hanya menampilkan identitas gereja, jadwal, dan warta yang diterbitkan.
        Data jemaat, surat, dan persembahan tidak tersedia untuk umum.
      </p>
    </>
  );
}
