import Link from 'next/link';
import { Church, SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 px-6 py-12 text-slate-800">
      <div className="w-full max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto w-fit rounded-full bg-indigo-50 p-3 text-indigo-600">
          <SearchX className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900">Halaman tidak ditemukan</h1>
          <p className="text-sm text-slate-600">
            Alamat yang Anda buka tidak tersedia, atau gereja yang dicari belum terdaftar/aktif.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Church className="h-4 w-4" /> Ke beranda
          </Link>
          <Link
            href="/daftar"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Daftarkan gereja
          </Link>
        </div>
      </div>
    </main>
  );
}
