'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import type { ChurchUser } from '@/lib/types';

export const CHURCH_ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'pendeta', label: 'Pendeta / Gembala' },
  { value: 'admin', label: 'Pengurus Gereja' },
  { value: 'sekretariat', label: 'Sekretariat' },
  { value: 'bendahara', label: 'Bendahara' },
  { value: 'pelayan', label: 'Pelayan' },
  { value: 'member', label: 'Jemaat' },
] as const;

function messageOf(error: { message: string } | null): string | null {
  return error?.message ?? null;
}

export function useChurchTeam() {
  const { user } = useAuth();
  const { activeChurchId, reload: reloadChurches } = useChurch();
  const [rows, setRows] = useState<ChurchUser[]>([]);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    async (isActive: () => boolean = () => true) => {
      if (!user || !activeChurchId) {
        setRows([]);
        setInviteCode(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      const { data, error: queryError } = await supabase.rpc('list_church_team', {
        p_church_id: activeChurchId,
      });
      if (!isActive()) return;

      if (queryError) {
        setError(queryError.message);
        setRows([]);
      } else {
        setRows((data ?? []) as ChurchUser[]);
      }
      setLoading(false);
    },
    [user, activeChurchId],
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

  const loadInviteCode = useCallback(async (): Promise<string | null> => {
    if (!activeChurchId) return null;
    const { data, error: rpcError } = await supabase.rpc('get_church_invite_code', {
      p_church_id: activeChurchId,
    });
    if (rpcError) {
      setError(rpcError.message);
      return null;
    }
    const code = (data as string) ?? null;
    setInviteCode(code);
    return code;
  }, [activeChurchId]);

  const addMember = useCallback(
    async (email: string, role: string): Promise<string | null> => {
      if (!activeChurchId) return 'Pilih gereja aktif terlebih dahulu.';
      const { error: rpcError } = await supabase.rpc('add_church_member', {
        p_church_id: activeChurchId,
        p_email: email.trim(),
        p_role: role,
      });
      if (rpcError) return messageOf(rpcError);
      await reload();
      return null;
    },
    [activeChurchId, reload],
  );

  const updateRole = useCallback(
    async (userId: string, role: string): Promise<string | null> => {
      if (!activeChurchId) return 'Pilih gereja aktif terlebih dahulu.';
      const { error: rpcError } = await supabase.rpc('set_church_member_role', {
        p_church_id: activeChurchId,
        p_user_id: userId,
        p_role: role,
      });
      if (rpcError) return messageOf(rpcError);
      await reload();
      if (userId === user?.id) {
        window.dispatchEvent(new Event('church-membership-changed'));
      }
      return null;
    },
    [activeChurchId, reload, user?.id],
  );

  const setActive = useCallback(
    async (userId: string, isActive: boolean): Promise<string | null> => {
      if (!activeChurchId) return 'Pilih gereja aktif terlebih dahulu.';
      const { error: rpcError } = await supabase.rpc('set_church_member_active', {
        p_church_id: activeChurchId,
        p_user_id: userId,
        p_active: isActive,
      });
      if (rpcError) return messageOf(rpcError);
      await reload();
      if (userId === user?.id) {
        window.dispatchEvent(new Event('church-membership-changed'));
      }
      return null;
    },
    [activeChurchId, reload, user?.id],
  );

  const removeMember = useCallback(
    async (userId: string): Promise<string | null> => {
      if (!activeChurchId) return 'Pilih gereja aktif terlebih dahulu.';
      const { error: rpcError } = await supabase.rpc('remove_church_member', {
        p_church_id: activeChurchId,
        p_user_id: userId,
      });
      if (rpcError) return messageOf(rpcError);
      await reload();
      if (userId === user?.id) {
        window.dispatchEvent(new Event('church-membership-changed'));
      }
      return null;
    },
    [activeChurchId, reload, user?.id],
  );

  const joinByCode = useCallback(
    async (code: string): Promise<string | null> => {
      const { data, error: rpcError } = await supabase.rpc('join_church_by_code', {
        p_code: code.trim(),
      });
      if (rpcError) return messageOf(rpcError);

      await reload();
      await reloadChurches();
      window.dispatchEvent(new Event('church-membership-changed'));
      window.dispatchEvent(new Event('church-list-changed'));

      const churchId = data as string;
      if (churchId) {
        window.localStorage.setItem('sistem-gereja:active-church', churchId);
      }
      return null;
    },
    [reload, reloadChurches],
  );

  return {
    rows,
    inviteCode,
    loading,
    error,
    reload,
    loadInviteCode,
    addMember,
    updateRole,
    setActive,
    removeMember,
    joinByCode,
  };
}
