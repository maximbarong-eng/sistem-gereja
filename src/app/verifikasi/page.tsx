import { Suspense } from 'react';
import { SkeletonCards } from '@/components/ui';
import VerificationClient from './VerificationClient';

export const metadata = {
  title: 'Verifikasi Surat',
  description: 'Periksa keaslian surat gereja melalui kode token verifikasi.',
};

export default function VerifikasiPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Suspense
        fallback={
          <div className="space-y-6">
            <SkeletonCards count={2} />
          </div>
        }
      >
        <VerificationClient />
      </Suspense>
    </main>
  );
}
