'use client';

import { useEffect, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  FileQuestion,
  Loader2,
  X,
  type LucideIcon,
} from 'lucide-react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="app-enter flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`app-card ${className}`}>
      {(title || actions) && (
        <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {title && <h2 className="text-sm font-bold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const statTones = {
  navy: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  gold: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'navy',
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  hint?: string;
  tone?: keyof typeof statTones;
}) {
  return (
    <div className="app-card app-enter p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-[11px] text-muted">{hint}</p>}
        </div>
        <span className={`rounded-xl p-2.5 ${statTones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`app-skeleton ${className}`} aria-hidden="true" />;
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="app-card space-y-3 p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="app-card space-y-3 p-5">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-28 sm:block" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = FileQuestion,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="app-card flex flex-col items-center px-6 py-12 text-center">
      <span className="rounded-2xl bg-surface-muted p-4 text-muted">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-sm font-bold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const statusStyles: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  diajukan: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
  diproses: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  disetujui: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  terbit: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  selesai: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  ditolak: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  published: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  terverifikasi: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  menunggu_verifikasi: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  baik: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  rusak: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  perbaikan: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  hilang: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  aktif: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  nonaktif: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

const statusLabels: Record<string, string> = {
  draft: 'Draf',
  diajukan: 'Diajukan',
  diproses: 'Diproses',
  disetujui: 'Disetujui',
  terbit: 'Terbit',
  selesai: 'Selesai',
  ditolak: 'Ditolak',
  published: 'Diterbitkan',
  terverifikasi: 'Terverifikasi',
  menunggu_verifikasi: 'Menunggu verifikasi',
  baik: 'Baik',
  rusak: 'Rusak',
  perbaikan: 'Perbaikan',
  hilang: 'Hilang',
  aktif: 'Aktif',
  nonaktif: 'Nonaktif',
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const key = status ?? '-';
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        statusStyles[key] ?? 'bg-surface-muted text-muted'
      }`}
    >
      {statusLabels[key] ?? key}
    </span>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Hapus',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="app-card app-enter w-full max-w-md p-5" role="dialog" aria-modal="true">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-rose-50 p-2.5 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <h3 className="text-sm font-bold">{title}</h3>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" aria-label="Tutup" onClick={onCancel} className="rounded p-1 text-muted hover:bg-surface-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel} disabled={loading}>
            Batal
          </button>
          <button type="button" className="app-btn bg-rose-600 text-white hover:bg-rose-700" onClick={onConfirm} disabled={loading}>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export type AutosaveState =
  | 'idle'
  | 'menyimpan'
  | 'tersimpan'
  | 'gagal'
  | 'offline'
  | 'konflik';

export function AutoSaveStatus({
  status,
  lastSaved,
  error,
  conflict,
  onUseServer,
  onUseLocal,
}: {
  status: AutosaveState;
  lastSaved?: Date | null;
  error?: string | null;
  conflict?: boolean;
  onUseServer?: () => void;
  onUseLocal?: () => void;
}) {
  const label = {
    idle: 'Belum ada perubahan',
    menyimpan: 'Menyimpan...',
    tersimpan: lastSaved
      ? `Tersimpan pukul ${lastSaved.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
      : 'Tersimpan',
    gagal: 'Gagal menyimpan',
    offline: 'Tersimpan offline',
    konflik: 'Ada draf bertabrakan',
  }[status];

  return (
    <div className="flex flex-col items-end gap-1 text-right">
      <div
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
          status === 'gagal' || status === 'konflik'
            ? 'text-rose-600 dark:text-rose-300'
            : status === 'offline'
              ? 'text-amber-600 dark:text-amber-300'
              : 'text-muted'
        }`}
      >
        {status === 'menyimpan' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {status === 'tersimpan' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
        {status === 'offline' && <CloudOff className="h-3.5 w-3.5" />}
        {(status === 'gagal' || status === 'konflik') && <AlertTriangle className="h-3.5 w-3.5" />}
        {label}
      </div>
      {error && <span className="max-w-xs text-[10px] text-rose-500">{error}</span>}
      {conflict && (
        <div className="flex gap-2 text-[11px]">
          {onUseServer && (
            <button type="button" onClick={onUseServer} className="font-semibold text-navy underline">
              Pakai draf server
            </button>
          )}
          {onUseLocal && (
            <button type="button" onClick={onUseLocal} className="font-semibold text-navy underline">
              Pakai draf lokal
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Formulir dengan indikator autosave. Dipakai halaman dengan `useAutosave`.
 * Didefinisikan di sini agar `AutoForm` bisa diimpor bersama komponen UI lain
 * tanpa menciptakan impor melingkar (`ui` → `AutoForm` → `ui`).
 */
export function AutoForm({
  status,
  lastSaved,
  error,
  conflict,
  onUseServer,
  onUseLocal,
  onSubmit,
  children,
  className = 'space-y-5',
}: {
  status: AutosaveState;
  lastSaved?: Date | null;
  error?: string | null;
  conflict?: boolean;
  onUseServer?: () => void;
  onUseLocal?: () => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form onSubmit={onSubmit} className={className}>
      <div className="flex min-h-6 items-start justify-end">
        <AutoSaveStatus
          status={status}
          lastSaved={lastSaved}
          error={error}
          conflict={conflict}
          onUseServer={onUseServer}
          onUseLocal={onUseLocal}
        />
      </div>
      {conflict && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Draf lokal dan server berbeda. Pilih versi yang ingin dipakai sebelum melanjutkan.
        </div>
      )}
      {children}
    </form>
  );
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="app-label">
        {label}
        {required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-[11px] text-rose-500">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[11px] text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm sm:p-8">
      <div className={`app-card app-enter my-auto w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'}`} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-sm font-bold">{title}</h3>
          <button type="button" aria-label="Tutup" onClick={onClose} className="rounded p-1 text-muted hover:bg-surface-muted">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
