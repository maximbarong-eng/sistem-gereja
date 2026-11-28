'use client';

import { useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

type RegistrationResult = {
  churchId: string | null;
  error: string | null;
};

/** Menyelesaikan pendaftaran tenant setelah akun terbuat. Idempoten di sisi database. */
export function useChurchRegistration() {
  const busyRef = useRef(false);

  const register = useCallback(
    async (profile: Record<string, unknown>): Promise<RegistrationResult> => {
      if (busyRef.current) {
        return { churchId: null, error: 'Pendaftaran sedang diproses.' };
      }

      busyRef.current = true;
      const { data, error } = await supabase.rpc('register_church', { p_profile: profile });
      busyRef.current = false;

      if (error) {
        return { churchId: null, error: error.message };
      }

      // Hapus data pendaftaran sementara dari metadata agar tidak diproses ulang.
      await supabase.auth.updateUser({ data: { church_registration: null } });
      window.dispatchEvent(new Event('church-membership-changed'));
      window.dispatchEvent(new Event('church-list-changed'));

      return { churchId: (data as string) ?? null, error: null };
    },
    [],
  );

  return { register };
}
