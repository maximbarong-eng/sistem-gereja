'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';

export function TenantAccessNotice() {
  const { user, loading: authLoading } = useAuth();
  const { isMember, loading, error, join } = useChurchMembership();
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  if (authLoading || loading) {
    return <>Memeriksa akses tenant...</>;
  }

  if (!user) {
    return (
      <>
        Anda belum login. Silakan <Link className="font-medium underline" href="/login">masuk</Link>{' '}
        lalu gabung ke gereja aktif untuk melihat dan mengubah data.
      </>
    );
  }

  if (!isMember) {
    async function handleJoin() {
      setJoining(true);
      setJoinError(null);
      const message = await join();
      setJoinError(message);
      setJoining(false);
    }

    return (
      <span className="block space-y-2">
        <span>
          Akun <strong>{user?.email}</strong> belum terdaftar di gereja ini.{' '}
          <button
            type="button"
            onClick={handleJoin}
            disabled={joining}
            className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {joining ? 'Menghubungkan...' : 'Gabung ke gereja ini'}
          </button>
        </span>
        {(joinError || error) && (
          <span className="block text-rose-600">{joinError ?? error}</span>
        )}
      </span>
    );
  }

  return <>Akses tenant aktif. Data hanya menampilkan gereja yang dipilih di header.</>;
}
