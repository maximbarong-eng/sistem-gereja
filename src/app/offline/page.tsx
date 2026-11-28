import Link from 'next/link';
import { CloudOff, RefreshCw } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="app-card w-full max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-muted">
          <CloudOff className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-lg font-bold">Sedang offline</h1>
        <p className="mt-2 text-sm text-muted">
          Koneksi terputus. Perubahan yang sedang Anda ketik tetap tersimpan di perangkat dan akan
          disinkronkan saat jaringan kembali.
        </p>
        <Link href="/" className="app-btn app-btn-primary mt-6">
          <RefreshCw className="h-4 w-4" />
          Coba lagi
        </Link>
      </div>
    </main>
  );
}
