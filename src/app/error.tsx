'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';

type ErrorProps = {
  error: unknown;
  retry: () => void;
};

export default function GlobalError({ error, retry }: ErrorProps) {
  useEffect(() => {
    console.error('Terjadi kesalahan pada aplikasi:', error);
  }, [error]);

  const message = error instanceof globalThis.Error && error.message ? error.message : null;

  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-6 py-12 text-slate-800">
      <div className="w-full max-w-lg space-y-5 rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto w-fit rounded-full bg-rose-50 p-3 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900">Terjadi kesalahan</h1>
          <p className="text-sm text-slate-600">
            Halaman ini tidak dapat ditampilkan. Silakan coba lagi atau kembali ke beranda.
          </p>
          {message && (
            <p className="rounded-lg bg-slate-50 p-3 text-left font-mono text-xs text-slate-500">
              {message}
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={retry}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Coba lagi
          </button>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
