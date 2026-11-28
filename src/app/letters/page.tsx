'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  FileSignature,
  Pencil,
  Plus,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
// @ts-expect-error - paket qrcode tidak menyertakan deklarasi TypeScript bawaan.
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { useAutosave } from '@/hooks/useAutosave';
import { useToday } from '@/hooks/useToday';
import { useToast } from '@/context/ToastContext';
import {
  hasAnyRole,
  LETTER_APPROVER_ROLES,
  LETTER_SUBMITTER_ROLES,
} from '@/lib/permissions';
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
import type { Church, LetterRequest } from '@/lib/types';

type DetailField = {
  key: string;
  label: string;
  type?: 'text' | 'date' | 'textarea';
  required?: boolean;
  placeholder?: string;
};

type LetterValues = {
  letter_type: string;
  applicant_name: string;
  requested_date: string;
  purpose: string;
  details: Record<string, string>;
};

const LETTER_TYPES = [
  { value: 'baptis', label: 'Surat Baptis' },
  { value: 'nikah', label: 'Surat Nikah' },
  { value: 'penyerahan_anak', label: 'Surat Penyerahan Anak' },
  { value: 'rekomendasi', label: 'Surat Rekomendasi' },
  { value: 'sidi', label: 'Surat Sidi' },
  { value: 'keanggotaan', label: 'Surat Keanggotaan' },
  { value: 'domisili', label: 'Surat Domisili' },
  { value: 'pindah_anggota', label: 'Surat Pindah Anggota' },
  { value: 'kunjungan', label: 'Surat Kunjungan' },
  { value: 'lainnya', label: 'Surat Lainnya' },
] as const;

const DETAIL_FIELDS: Record<string, DetailField[]> = {
  baptis: [
    { key: 'father_name', label: 'Nama ayah', required: true },
    { key: 'mother_name', label: 'Nama ibu', required: true },
    { key: 'baptism_date', label: 'Tanggal baptis', type: 'date', required: true },
    { key: 'place_of_birth', label: 'Tempat lahir' },
  ],
  nikah: [
    { key: 'spouse_name', label: 'Nama pasangan', required: true },
    { key: 'marriage_date', label: 'Tanggal pernikahan', type: 'date', required: true },
    { key: 'witness_1', label: 'Saksi 1' },
    { key: 'witness_2', label: 'Saksi 2' },
  ],
  penyerahan_anak: [
    { key: 'child_name', label: 'Nama anak', required: true },
    { key: 'father_name', label: 'Nama ayah', required: true },
    { key: 'mother_name', label: 'Nama ibu', required: true },
    { key: 'service_date', label: 'Tanggal penyerahan', type: 'date', required: true },
  ],
  rekomendasi: [
    { key: 'destination', label: 'Instansi / alamat tujuan', required: true },
    { key: 'need', label: 'Keperluan detail', type: 'textarea', required: true },
    { key: 'valid_until', label: 'Berlaku sampai', type: 'date' },
  ],
  sidi: [
    { key: 'father_name', label: 'Nama ayah' },
    { key: 'mother_name', label: 'Nama ibu' },
    { key: 'sidi_date', label: 'Tanggal sidi', type: 'date', required: true },
  ],
};

const GENERIC_DETAILS: DetailField[] = [
  { key: 'keterangan', label: 'Keterangan tambahan', type: 'textarea', required: true },
];

const STATUS_OPTIONS = [
  'draft',
  'diajukan',
  'diproses',
  'disetujui',
  'ditolak',
  'terbit',
  'selesai',
];

const EDITABLE_STATUSES = new Set(['draft', 'diajukan', 'diproses', 'ditolak']);

function labelOf(type: string) {
  return LETTER_TYPES.find((item) => item.value === type)?.label ?? (type || 'Surat');
}

function fieldsOf(type: string) {
  return DETAIL_FIELDS[type] ?? GENERIC_DETAILS;
}

function emptyValues(today: string): LetterValues {
  return {
    letter_type: 'baptis',
    applicant_name: '',
    requested_date: today,
    purpose: '',
    details: {},
  };
}

function fromRow(row: LetterRequest): LetterValues {
  const source = row.letter_details ?? {};
  const details: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== null && value !== undefined) details[key] = String(value);
  }
  return {
    letter_type: row.letter_type,
    applicant_name: row.applicant_name ?? '',
    requested_date: row.requested_date ?? '',
    purpose: row.purpose ?? '',
    details,
  };
}

function validate(values: LetterValues, requireDetails: boolean): string | null {
  if (!values.letter_type) return 'Jenis surat wajib dipilih.';
  if (!values.applicant_name.trim()) return 'Nama pemohon wajib diisi.';
  if (!requireDetails) return null;
  for (const field of fieldsOf(values.letter_type)) {
    if (field.required && !(values.details[field.key] ?? '').trim()) {
      return `${field.label} wajib diisi.`;
    }
  }
  return null;
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Terjadi kesalahan yang tidak diketahui.';
}

function detailSummary(row: LetterRequest) {
  const details = row.letter_details ?? {};
  return fieldsOf(row.letter_type)
    .map((field) => {
      const value = details[field.key];
      return value ? `${field.label}: ${String(value)}` : '';
    })
    .filter(Boolean)
    .join(' · ');
}

function verificationUrl(row: LetterRequest) {
  if (!row.qr_token || typeof window === 'undefined') return '';
  return `${window.location.origin}/verifikasi?token=${encodeURIComponent(row.qr_token)}`;
}

function downloadLetterPdf(row: LetterRequest, church: Church | null) {
  const detailLines: PdfLine[] = fieldsOf(row.letter_type)
    .filter((field) => Boolean(row.letter_details?.[field.key]))
    .map((field) => ({
      label: field.label,
      value: String(row.letter_details?.[field.key] ?? '-'),
    }));
  const url = verificationUrl(row);
  const lines: PdfLine[] = [
    { label: 'Nomor surat', value: row.letter_number ?? 'Belum dinomori' },
    { label: 'Tanggal pengajuan', value: formatDate(row.requested_date) },
    { label: 'Tanggal terbit', value: formatDate(row.issued_date) },
    { label: 'Nama pemohon', value: row.applicant_name },
    { label: 'Jenis surat', value: labelOf(row.letter_type) },
    { label: 'Keperluan', value: row.purpose ?? '-' },
    ...detailLines,
    { label: 'Penandatangan', value: row.signature_name ?? church?.pastor_name ?? '-' },
    { label: 'Status', value: row.status },
    ...(row.qr_token
      ? [
          { label: 'Token verifikasi', value: row.qr_token },
          { label: 'Tautan verifikasi', value: url },
        ]
      : []),
  ];

  downloadSimplePdf(
    `surat-${(row.letter_number ?? row.applicant_name).replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`,
    labelOf(row.letter_type).toUpperCase(),
    church?.name ?? 'Gereja',
    lines,
    row.qr_token
      ? ['Pindai QR pada aplikasi atau buka tautan verifikasi untuk memeriksa keaslian surat ini.']
      : ['Nomor surat akan ditambahkan setelah disetujui oleh pengurus gereja.'],
  );
}

function LetterForm({
  row,
  churchId,
  church,
  today,
  onDone,
  onCancel,
}: {
  row: LetterRequest | null;
  churchId: string | null;
  church: Church | null;
  today: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [saving, setSaving] = useState<'draft' | 'diajukan' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const initialValues = useMemo<LetterValues>(
    () => (row ? fromRow(row) : emptyValues(today)),
    [row, today],
  );
  const autosave = useAutosave<LetterValues>({
    key: row ? `letter:${row.id}` : 'letter:baru',
    churchId,
    initialValues,
  });
  const { values, setField } = autosave;
  const detailFields = fieldsOf(values.letter_type);

  async function persist(status: 'draft' | 'diajukan') {
    const message = validate(values, status === 'diajukan');
    if (message) {
      setValidationError(message);
      toast.error(message);
      return;
    }
    if (!churchId) {
      toast.error('Pilih gereja aktif terlebih dahulu.');
      return;
    }

    setValidationError(null);
    setSaving(status);
    try {
      const cleanDetails: Record<string, string> = {};
      for (const field of detailFields) {
        const value = (values.details[field.key] ?? '').trim();
        if (value) cleanDetails[field.key] = value;
      }
      const payload = {
        letter_type: values.letter_type,
        applicant_name: values.applicant_name.trim(),
        requested_date: values.requested_date || today,
        purpose: values.purpose.trim() || null,
        letter_details: cleanDetails,
        status,
      };
      const query = row
        ? supabase
            .from('letter_requests')
            .update(payload)
            .eq('id', row.id)
            .eq('church_id', churchId)
        : supabase.from('letter_requests').insert({
            ...payload,
            church_id: churchId,
            requested_by: null,
          });
      const { error } = await query;
      if (error) throw new Error(error.message);

      void logAudit(
        churchId,
        row ? 'surat.diubah' : status === 'draft' ? 'surat.draf_disimpan' : 'surat.diajukan',
        'letter_request',
        row?.id ?? null,
        { applicant_name: values.applicant_name.trim(), letter_type: values.letter_type, status },
      );
      toast.success(status === 'draft' ? 'Draf surat tersimpan.' : 'Pengajuan surat berhasil dikirim.');
      await autosave.discardDraft();
      onDone();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void persist('diajukan');
  }

  return (
    <Card
      title={row ? `Edit pengajuan: ${row.applicant_name}` : 'Pengajuan surat baru'}
      description="Isi data sesuai jenis surat. Draf tersimpan otomatis di perangkat Anda."
    >
      <AutoForm
        status={autosave.status}
        lastSaved={autosave.lastSaved}
        error={autosave.error}
        conflict={autosave.conflict}
        onUseServer={autosave.useServerDraft}
        onUseLocal={autosave.useLocalDraft}
        onSubmit={handleSubmit}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Jenis surat" required>
            <select
              className="app-input"
              value={values.letter_type}
              onChange={(event) => setField('letter_type', event.target.value)}
            >
              {LETTER_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nama pemohon" required>
            <input
              className="app-input"
              value={values.applicant_name}
              placeholder="Nama lengkap"
              onChange={(event) => setField('applicant_name', event.target.value)}
            />
          </Field>
          <Field label="Tanggal pengajuan" required>
            <input
              type="date"
              className="app-input"
              value={values.requested_date || today}
              onChange={(event) => setField('requested_date', event.target.value)}
            />
          </Field>
          <Field label="Keperluan" hint="Tujuan penggunaan surat secara umum">
            <textarea
              className="app-input min-h-20"
              value={values.purpose}
              placeholder="Contoh: untuk persyaratan administrasi"
              onChange={(event) => setField('purpose', event.target.value)}
            />
          </Field>
        </div>

        <div className="rounded-xl border border-line bg-surface-muted/40 p-4">
          <p className="mb-3 text-xs font-bold text-navy">Detail sesuai jenis surat</p>
          <div className="grid gap-4 md:grid-cols-2">
            {detailFields.map((field) => (
              <Field
                key={field.key}
                label={field.label}
                required={field.required}
                hint={field.type === 'date' ? 'Format tanggal diisi melalui kalender' : undefined}
              >
                {field.type === 'textarea' ? (
                  <textarea
                    className="app-input min-h-20"
                    value={values.details[field.key] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setField('details', { ...values.details, [field.key]: event.target.value })
                    }
                  />
                ) : (
                  <input
                    type={field.type === 'date' ? 'date' : 'text'}
                    className="app-input"
                    value={values.details[field.key] ?? ''}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setField('details', { ...values.details, [field.key]: event.target.value })
                    }
                  />
                )}
              </Field>
            ))}
          </div>
        </div>

        {validationError && (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="app-btn app-btn-ghost"
            disabled={saving !== null}
            onClick={() => void persist('draft')}
          >
            Simpan draf
          </button>
          <button type="submit" className="app-btn app-btn-primary" disabled={saving !== null}>
            <Send className="h-3.5 w-3.5" />
            {saving === 'diajukan' ? 'Mengirim...' : 'Ajukan surat'}
          </button>
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
            Batal
          </button>
        </div>
        {church && (
          <p className="text-[11px] text-muted">
            Draf terkait surat ini disimpan dengan kunci <code>{row ? `letter:${row.id}` : 'letter:baru'}</code>.
          </p>
        )}
      </AutoForm>
    </Card>
  );
}

function ApprovalDialog({
  row,
  church,
  churchId,
  today,
  onClose,
  onApproved,
}: {
  row: LetterRequest;
  church: Church | null;
  churchId: string;
  today: string;
  onClose: () => void;
  onApproved: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [signatureName, setSignatureName] = useState(
    row.signature_name || church?.pastor_name || user?.email || '',
  );
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!selected) return;
    const extension = selected.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['png', 'jpg', 'jpeg', 'webp'].includes(extension)) {
      setError('Tanda tangan harus berupa PNG, JPG, atau WebP.');
      setFile(null);
      return;
    }
    if (selected.size > 2 * 1024 * 1024) {
      setError('Ukuran tanda tangan maksimal 2 MB.');
      setFile(null);
      return;
    }
    setError(null);
    setFile(selected);
  }

  async function approve() {
    if (!signatureName.trim()) {
      setError('Nama penandatangan wajib diisi.');
      return;
    }
    if (!user) {
      setError('Sesi login tidak ditemukan.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let signaturePath = row.signature_path ?? null;
      if (file) {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? 'png';
        const path = `${churchId}/${user.id}/signatures/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from('church-documents')
          .upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error(uploadError.message);
        signaturePath = path;
      }

      const { error: approveError } = await supabase.rpc('approve_letter', {
        p_letter_id: row.id,
        p_signature_name: signatureName.trim(),
        p_signature_path: signaturePath,
      });
      if (approveError) throw new Error(approveError.message);

      let numberProblem: string | null = null;
      if (!row.letter_number) {
        const { data: numberData, error: numberError } = await supabase.rpc('next_letter_number', {
          p_church_id: churchId,
          p_letter_type: row.letter_type,
        });
        if (numberError) {
          numberProblem = numberError.message;
        } else {
          const { error: updateError } = await supabase
            .from('letter_requests')
            .update({
              letter_number: numberData as string,
              issued_date: today,
              issued_by: user.id,
              issued_at: new Date().toISOString(),
            })
            .eq('id', row.id)
            .eq('church_id', churchId);
          if (updateError) numberProblem = updateError.message;
        }
      }

      void logAudit(churchId, 'surat.disetujui', 'letter_request', row.id, {
        applicant_name: row.applicant_name,
        signature_name: signatureName.trim(),
      });
      if (numberProblem) {
        toast.error(`Surat disetujui, tetapi nomor gagal dibuat: ${numberProblem}`);
      } else {
        toast.success('Surat disetujui, dinomori, dan QR verifikasi tersedia.');
      }
      onApproved();
    } catch (cause) {
      setError(errorMessage(cause));
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Setujui surat" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-xl border border-line bg-surface-muted/40 p-3 text-xs text-muted">
          <p>
            <strong className="text-navy">{row.applicant_name}</strong> · {labelOf(row.letter_type)}
          </p>
          <p className="mt-1">Nomor saat ini: {row.letter_number ?? 'belum ada'}</p>
        </div>
        <Field label="Nama penandatangan" required>
          <input
            className="app-input"
            value={signatureName}
            onChange={(event) => setSignatureName(event.target.value)}
            placeholder="Nama pendeta / penandatangan"
          />
        </Field>
        <Field
          label="Tanda tangan digital"
          hint="Opsional · PNG/JPG/WebP maks. 2 MB · disimpan privat di church-documents"
        >
          <input type="file" accept="image/png,image/jpeg,image/webp" className="app-input" onChange={handleFile} />
        </Field>
        {row.signature_path && (
          <SignaturePreview path={row.signature_path} label="Tanda tangan tersimpan" />
        )}
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="app-btn app-btn-ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="button" className="app-btn app-btn-primary" onClick={() => void approve()} disabled={busy}>
            <ShieldCheck className="h-3.5 w-3.5" />
            {busy ? 'Memproses...' : 'Setujui & beri nomor'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function SignaturePreview({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.storage
      .from('church-documents')
      .createSignedUrl(path, 60 * 60)
      .then(({ data, error }) => {
        if (active && !error && data?.signedUrl) setUrl(data.signedUrl);
      });
    return () => {
      active = false;
    };
  }, [path]);

  return (
    <div className="rounded-lg border border-line bg-surface p-2">
      <p className="mb-1 text-[10px] text-muted">{label}</p>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={label} className="h-16 max-w-48 object-contain" />
      ) : (
        <span className="text-[11px] text-muted">Tanda tangan tidak dapat ditampilkan.</span>
      )}
    </div>
  );
}

function LetterDetailDialog({
  row,
  church,
  onClose,
}: {
  row: LetterRequest;
  church: Church | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    const qrToken = row.qr_token;
    if (!qrToken || typeof window === 'undefined') return;
    const link = `${window.location.origin}/verifikasi?token=${encodeURIComponent(qrToken)}`;
    let active = true;
    void QRCode.toDataURL(link, { margin: 1, width: 180 })
      .then((data: string) => {
        if (active) setQr(data);
      })
      .catch(() => {
        if (active) setQr(null);
      });
    return () => {
      active = false;
    };
  }, [row.qr_token]);

  async function copyLink() {
    const link = verificationUrl(row);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Tautan verifikasi disalin.');
    } catch {
      toast.error('Browser tidak mengizinkan penyalinan otomatis.');
    }
  }

  return (
    <Modal open wide title={`Detail surat: ${row.applicant_name}`} onClose={onClose}>
      <div className="grid gap-5 md:grid-cols-[1fr_auto]">
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={row.status} />
            <span className="text-xs text-muted">{labelOf(row.letter_type)}</span>
          </div>
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] text-muted">Nomor surat</dt>
              <dd className="font-semibold text-navy">{row.letter_number ?? '-'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Tanggal terbit</dt>
              <dd>{formatDate(row.issued_date)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Diajukan</dt>
              <dd>{formatDate(row.requested_date)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Disetujui</dt>
              <dd>{formatDateTime(row.approved_at)}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Penandatangan</dt>
              <dd>{row.signature_name ?? church?.pastor_name ?? '-'}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted">Keperluan</dt>
              <dd>{row.purpose ?? '-'}</dd>
            </div>
          </dl>
          {detailSummary(row) && (
            <div className="rounded-lg border border-line bg-surface-muted/40 p-3 text-xs">
              <p className="mb-1 font-bold text-navy">Detail surat</p>
              {fieldsOf(row.letter_type)
                .filter((field) => Boolean(row.letter_details?.[field.key]))
                .map((field) => (
                  <p key={field.key}>
                    {field.label}: <span className="text-muted">{String(row.letter_details?.[field.key])}</span>
                  </p>
                ))}
            </div>
          )}
          {row.signature_path && <SignaturePreview path={row.signature_path} label="Tanda tangan digital" />}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="app-btn app-btn-primary"
              onClick={() => downloadLetterPdf(row, church)}
              disabled={!row.letter_number}
            >
              <Download className="h-3.5 w-3.5" /> Unduh PDF
            </button>
            {row.qr_token && (
              <button type="button" className="app-btn app-btn-ghost" onClick={() => void copyLink()}>
                <Copy className="h-3.5 w-3.5" /> Salin tautan verifikasi
              </button>
            )}
            <Link className="app-btn app-btn-ghost" href="/verifikasi">
              Buka halaman verifikasi
            </Link>
          </div>
        </div>
        <div className="flex w-full flex-col items-center gap-2 border-t border-line pt-4 md:w-56 md:border-l md:border-t-0 md:pt-0 md:pl-5">
          <p className="text-xs font-bold text-navy">QR Verifikasi</p>
          {row.qr_token ? (
            <>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR verifikasi surat" className="h-44 w-44 rounded-lg bg-white p-2" />
              ) : (
                <div className="app-skeleton h-44 w-44" />
              )}
              <p className="break-all text-center text-[10px] text-muted">{row.qr_token}</p>
            </>
          ) : (
            <p className="text-center text-xs text-muted">QR tersedia setelah surat disetujui.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function LettersPage() {
  const { user } = useAuth();
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const today = useToday();
  const { rows, loading, error, reload } = useTenantRecords<LetterRequest>('letter_requests');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formRow, setFormRow] = useState<LetterRequest | null | undefined>(undefined);
  const [approvalRow, setApprovalRow] = useState<LetterRequest | null>(null);
  const [detailRow, setDetailRow] = useState<LetterRequest | null>(null);
  const [deleteRow, setDeleteRow] = useState<LetterRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canApprove = hasAnyRole(role, LETTER_APPROVER_ROLES);
  const canSubmit = hasAnyRole(role, LETTER_SUBMITTER_ROLES);
  const activeRows = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (
        query &&
        ![row.applicant_name, row.letter_number, row.purpose, detailSummary(row)]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
      ) {
        return false;
      }
      if (typeFilter && row.letter_type !== typeFilter) return false;
      if (statusFilter && row.status !== statusFilter) return false;
      return true;
    });
  }, [activeRows, search, typeFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: activeRows.length,
      pending: activeRows.filter((row) => ['diajukan', 'diproses'].includes(row.status)).length,
      approved: activeRows.filter((row) => ['disetujui', 'terbit', 'selesai'].includes(row.status)).length,
      draft: activeRows.filter((row) => row.status === 'draft').length,
    }),
    [activeRows],
  );

  function handleExport() {
    downloadXlsx(`surat-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Surat',
        rows: filtered.map((row) => ({
          'No. Surat': row.letter_number ?? '',
          'Jenis Surat': labelOf(row.letter_type),
          Pemohon: row.applicant_name,
          Keperluan: row.purpose ?? '',
          Detail: detailSummary(row),
          Status: row.status,
          'Tanggal Pengajuan': formatDate(row.requested_date),
          'Tanggal Terbit': formatDate(row.issued_date),
          Penandatangan: row.signature_name ?? '',
          'Token Verifikasi': row.qr_token ?? '',
        })),
      },
    ]);
    toast.success('Data surat diekspor ke Excel.');
  }

  async function handleIssue(row: LetterRequest) {
    if (!activeChurchId || !user || busyId) return;
    setBusyId(row.id);
    try {
      let letterNumber = row.letter_number;
      const update: Record<string, string | null> = { status: 'terbit' };
      if (!letterNumber) {
        const { data, error: numberError } = await supabase.rpc('next_letter_number', {
          p_church_id: activeChurchId,
          p_letter_type: row.letter_type,
        });
        if (numberError) throw new Error(numberError.message);
        letterNumber = data as string;
        update.letter_number = letterNumber;
        update.issued_date = today;
        update.issued_by = user.id;
        update.issued_at = new Date().toISOString();
      }
      const { error: updateError } = await supabase
        .from('letter_requests')
        .update(update)
        .eq('id', row.id)
        .eq('church_id', activeChurchId);
      if (updateError) throw new Error(updateError.message);

      void logAudit(activeChurchId, 'surat.diterbitkan', 'letter_request', row.id, {
        letter_number: letterNumber ?? null,
      });
      toast.success('Surat berstatus terbit.');
      await reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(row: LetterRequest) {
    if (!activeChurchId || busyId) return;
    setBusyId(row.id);
    const { error: updateError } = await supabase
      .from('letter_requests')
      .update({ status: 'ditolak' })
      .eq('id', row.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, 'surat.ditolak', 'letter_request', row.id, {
      applicant_name: row.applicant_name,
    });
    toast.success('Pengajuan surat ditolak.');
    await reload();
  }

  async function handleDelete() {
    if (!activeChurchId || !deleteRow) return;
    setBusyId(deleteRow.id);
    const { error: updateError } = await supabase
      .from('letter_requests')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteRow.id)
      .eq('church_id', activeChurchId);
    setBusyId(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, 'surat.dihapus', 'letter_request', deleteRow.id, {
      applicant_name: deleteRow.applicant_name,
    });
    setDeleteRow(null);
    toast.success('Pengajuan surat dihapus.');
    await reload();
  }

  const headerActions = (
    <>
      <button type="button" className="app-btn app-btn-ghost" onClick={handleExport}>
        <Download className="h-3.5 w-3.5" /> Ekspor Excel
      </button>
      {canSubmit && (
        <button
          type="button"
          className="app-btn app-btn-primary"
          onClick={() => setFormRow(null)}
          disabled={!activeChurchId}
        >
          <Plus className="h-3.5 w-3.5" /> Ajukan surat
        </button>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrasi Surat"
        description={`Pengajuan, persetujuan, penomoran, dan verifikasi surat gereja${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
        actions={headerActions}
      />

      {role && (
        <p className="text-xs text-muted">
          Role Anda: <strong className="text-navy">{role}</strong>
          {canApprove
            ? ' — dapat menyetujui, menomori, dan menerbitkan surat.'
            : canSubmit
              ? ' — dapat mengajukan surat; proses lanjutan oleh sekretariat/pengurus/pendeta.'
              : ' — hanya dapat melihat surat; pengajuan dibuat oleh staf gereja.'}
        </p>
      )}

      {loading ? (
        <>
          <SkeletonCards />
          <SkeletonTable rows={6} />
        </>
      ) : !activeChurchId ? (
        <EmptyState
          title="Gereja aktif belum dipilih"
          description="Pilih gereja aktif di header aplikasi terlebih dahulu."
        />
      ) : (
        <>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              Gagal memuat surat: {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total pengajuan" value={stats.total} icon={FileSignature} tone="navy" />
            <StatCard label="Menunggu proses" value={stats.pending} icon={Send} tone="gold" />
            <StatCard label="Disetujui / terbit" value={stats.approved} icon={ShieldCheck} tone="green" />
            <StatCard label="Draf tersimpan" value={stats.draft} icon={Pencil} tone="violet" />
          </div>

          {canSubmit && formRow !== undefined && (
            <LetterForm
              key={formRow?.id ?? 'baru'}
              row={formRow}
              churchId={activeChurchId}
              church={activeChurch}
              today={today}
              onCancel={() => setFormRow(undefined)}
              onDone={() => {
                setFormRow(undefined);
                void reload();
              }}
            />
          )}

          <Card
            title="Daftar pengajuan"
            description={`${filtered.length} dari ${activeRows.length} surat ditampilkan`}
          >
            <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_180px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  className="app-input pl-9"
                  placeholder="Cari nama, nomor, keperluan, atau detail"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <select className="app-input" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="">Semua jenis</option>
                {LETTER_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select className="app-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">Semua status</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="Belum ada surat"
                description={canSubmit ? 'Ajukan surat baru atau ubah filter pencarian.' : 'Ubah filter pencarian untuk melihat surat.'}
                action={
                  canSubmit ? (
                    <button type="button" className="app-btn app-btn-primary" onClick={() => setFormRow(null)}>
                      <Plus className="h-3.5 w-3.5" /> Ajukan surat
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
                      <th className="px-2 py-2">No. Surat</th>
                      <th className="px-2 py-2">Pemohon</th>
                      <th className="px-2 py-2">Jenis</th>
                      <th className="px-2 py-2">Tanggal</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filtered.map((row) => (
                      <tr key={row.id} className="hover:bg-surface-muted/50">
                        <td className="px-2 py-3 font-medium text-navy">{row.letter_number ?? '-'}</td>
                        <td className="px-2 py-3">
                          <p className="font-medium">{row.applicant_name}</p>
                          <p className="text-[11px] text-muted">{row.purpose ?? '-'}</p>
                        </td>
                        <td className="px-2 py-3 text-xs">{labelOf(row.letter_type)}</td>
                        <td className="px-2 py-3 text-xs text-muted">
                          {formatDate(row.requested_date)}
                          {row.issued_date && <span className="block">terbit {formatDate(row.issued_date)}</span>}
                        </td>
                        <td className="px-2 py-3">
                          <StatusBadge status={row.status} />
                          {row.qr_token && <Check className="ml-1 inline h-3 w-3 text-emerald-600" />}
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              onClick={() => setDetailRow(row)}
                            >
                              <QrCode className="h-3 w-3" /> Detail
                            </button>
                            {canApprove && EDITABLE_STATUSES.has(row.status) && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                onClick={() => setFormRow(row)}
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            )}
                            {canApprove && ['diajukan', 'diproses', 'ditolak'].includes(row.status) && (
                              <button
                                type="button"
                                className="app-btn app-btn-primary px-2 py-1 text-[11px]"
                                onClick={() => setApprovalRow(row)}
                              >
                                <ShieldCheck className="h-3 w-3" /> Setujui
                              </button>
                            )}
                            {canApprove && row.status === 'disetujui' && (
                              <button
                                type="button"
                                className="app-btn app-btn-primary px-2 py-1 text-[11px]"
                                disabled={busyId === row.id}
                                onClick={() => void handleIssue(row)}
                              >
                                Terbitkan
                              </button>
                            )}
                            {canApprove && row.status === 'diajukan' && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                disabled={busyId === row.id}
                                onClick={() => void handleReject(row)}
                              >
                                Tolak
                              </button>
                            )}
                            {row.letter_number && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                onClick={() => downloadLetterPdf(row, activeChurch)}
                              >
                                <Download className="h-3 w-3" /> PDF
                              </button>
                            )}
                            {canApprove && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                                onClick={() => setDeleteRow(row)}
                              >
                                <Trash2 className="h-3 w-3" /> Hapus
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

          <p className="text-[11px] text-muted">
            Format penomoran mengikuti profil gereja. Lihat pengaturan di{' '}
            <Link href="/profil-gereja" className="font-semibold text-navy underline">
              profil gereja
            </Link>
            . Halaman verifikasi publik: <code>/verifikasi?token=...</code>
          </p>
        </>
      )}

      {approvalRow && activeChurchId && (
        <ApprovalDialog
          row={approvalRow}
          church={activeChurch}
          churchId={activeChurchId}
          today={today}
          onClose={() => setApprovalRow(null)}
          onApproved={() => {
            setApprovalRow(null);
            void reload();
          }}
        />
      )}
      {detailRow && <LetterDetailDialog row={detailRow} church={activeChurch} onClose={() => setDetailRow(null)} />}
      <ConfirmDialog
        open={Boolean(deleteRow)}
        title="Hapus pengajuan surat?"
        description={`Pengajuan atas nama ${deleteRow?.applicant_name ?? ''} akan disembunyikan dari daftar.`}
        loading={busyId === deleteRow?.id}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteRow(null)}
      />
    </div>
  );
}
