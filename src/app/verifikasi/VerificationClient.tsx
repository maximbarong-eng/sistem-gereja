'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  FileText,
  Search,
  ShieldX,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';
import { formatDate } from '@/lib/format';
import { Card, EmptyState, Field, PageHeader, SkeletonCards, StatusBadge } from '@/components/ui';

type VerificationResult = {
  valid: boolean;
  church_name?: string | null;
  letter_number?: string | null;
  letter_type?: string | null;
  applicant_name?: string | null;
  status?: string | null;
  issued_date?: string | null;
  signed_by?: string | null;
};

function DetailItem({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
      <p className="app-label flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 text-muted" /> {label}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-navy">{value || '-'}</p>
    </div>
  );
}

export default function VerificationClient() {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get('token') ?? '';
  const toast = useToast();

  const [token, setToken] = useState(urlToken);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [checkedToken, setCheckedToken] = useState('');
  const [loading, setLoading] = useState(false);

  const verify = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim();
      setCheckedToken(trimmed);
      setResult(null);
      if (!trimmed) {
        toast.error('Masukkan kode token surat terlebih dahulu.');
        return;
      }

      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('verify_letter_token', { p_token: trimmed });
        if (error) throw new Error(error.message);
        const payload = (Array.isArray(data) ? data[0] : data) as VerificationResult | null | undefined;
        setResult(payload?.valid ? payload : { valid: false });
      } catch (cause) {
        setResult({ valid: false });
        toast.error(cause instanceof Error ? cause.message : 'Verifikasi surat gagal dilakukan.');
      } finally {
        setLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!urlToken) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void verify(urlToken);
    });
    return () => {
      active = false;
    };
  }, [urlToken, verify]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void verify(token);
  }

  function reset() {
    setToken('');
    setCheckedToken('');
    setResult(null);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verifikasi Surat Gereja"
        description="Periksa keaslian surat melalui kode token yang tertera pada surat. Tidak perlu login."
      />

      <Card
        title="Cek kode token"
        description="Token tersedia pada surat yang telah disetujui dan diterbitkan gereja."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field
            label="Kode token surat"
            required
            hint="Tempel kode token dari surat atau tautan verifikasi yang Anda terima."
          >
            <input
              className="app-input"
              value={token}
              placeholder="Masukkan kode token verifikasi"
              onChange={(event) => setToken(event.target.value)}
            />
          </Field>
          <button type="submit" className="app-btn app-btn-primary" disabled={loading}>
            <Search className="h-3.5 w-3.5" /> {loading ? 'Memeriksa...' : 'Verifikasi surat'}
          </button>
        </form>
      </Card>

      {loading ? (
        <SkeletonCards count={2} />
      ) : result?.valid ? (
        <Card title="Hasil verifikasi" description="Surat dinyatakan sah berdasarkan data di sistem gereja.">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="terverifikasi" />
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <BadgeCheck className="h-4 w-4" /> Surat ini terverifikasi
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <DetailItem icon={Building2} label="Gereja penerbit" value={result.church_name ?? '-'} />
            <DetailItem icon={FileText} label="Nomor surat" value={result.letter_number ?? '-'} />
            <DetailItem icon={FileText} label="Jenis surat" value={result.letter_type ?? '-'} />
            <DetailItem icon={UserRound} label="Nama pemohon" value={result.applicant_name ?? '-'} />
            <DetailItem icon={FileText} label="Status surat" value={result.status ?? '-'} />
            <DetailItem icon={CalendarDays} label="Tanggal terbit" value={formatDate(result.issued_date)} />
            <DetailItem icon={UserRound} label="Penandatangan" value={result.signed_by ?? '-'} />
          </div>
          <p className="mt-4 break-all text-[11px] text-muted">Kode token: {checkedToken}</p>
        </Card>
      ) : result ? (
        <Card title="Hasil verifikasi">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <StatusBadge status="ditolak" />
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
              <ShieldX className="h-4 w-4" /> Surat tidak valid
            </span>
          </div>
          <EmptyState
            icon={ShieldX}
            title="Surat tidak ditemukan atau belum memenuhi syarat"
            description="Pastikan kode token benar dan surat sudah disetujui serta diterbitkan oleh gereja."
            action={
              <button type="button" className="app-btn app-btn-ghost" onClick={reset}>
                Coba token lain
              </button>
            }
          />
        </Card>
      ) : (
        <EmptyState
          icon={FileText}
          title="Belum ada surat yang diperiksa"
          description="Masukkan kode token surat untuk melihat hasil verifikasinya di sini."
        />
      )}
    </div>
  );
}
