import type { ReactNode } from 'react';
import { AlertCircle, Info } from 'lucide-react';

type ModuleShellProps = {
  title: string;
  description: string;
  notice?: ReactNode;
  loading?: boolean;
  error?: string | null;
  children: ReactNode;
};

export function ModuleShell({
  title,
  description,
  notice,
  loading,
  error,
  children,
}: ModuleShellProps) {
  return (
    <main className="min-h-[calc(100vh-8rem)] bg-slate-50 text-slate-800">
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat data...
          </div>
        ) : (
          children
        )}
      </div>
    </main>
  );
}
