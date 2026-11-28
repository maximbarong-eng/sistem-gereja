'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';

export function useChurchMembership() {
  const { user, isSuperAdmin } = useAuth();
  const { activeChurchId } = useChurch();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    async (isActive: () => boolean = () => true) => {
      if (!user || !activeChurchId) {
        setRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      // Super admin platform berhak mengelola data gereja mana pun tanpa
      // perlu menjadi anggota gereja tersebut. UI memakai peran owner.
      if (isSuperAdmin) {
        setRole('owner');
        setLoading(false);
        return;
      }

      const { data, error: queryError } = await supabase
        .from('church_users')
        .select('role')
        .eq('church_id', activeChurchId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!isActive()) return;

      if (queryError) {
        setError(queryError.message);
        setRole(null);
      } else {
        setRole(data?.role ?? null);
      }
      setLoading(false);
    },
    [user, activeChurchId, isSuperAdmin],
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void reload(() => active);
    });

    const handleChange = () => {
      if (active) void reload(() => active);
    };
    window.addEventListener('church-membership-changed', handleChange);

    return () => {
      active = false;
      window.removeEventListener('church-membership-changed', handleChange);
    };
  }, [reload]);

  const join = useCallback(async () => {
    if (!activeChurchId) return 'Pilih gereja aktif terlebih dahulu.';

    const { error: rpcError } = await supabase.rpc('join_church', {
      target_church_id: activeChurchId,
    });
    if (rpcError) return rpcError.message;

    await reload();
    window.dispatchEvent(new Event('church-membership-changed'));
    return null;
  }, [activeChurchId, reload]);

  return {
    role,
    isMember: role !== null,
    isSuperAdmin,
    loading,
    error,
    join,
  };
}
