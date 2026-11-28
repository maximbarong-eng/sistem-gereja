'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useChurch } from '@/context/ChurchContext';

export function useTenantRecords<T>(table: string, select = '*', enabled = true) {
  const { activeChurchId } = useChurch();
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isActive: () => boolean = () => true) => {
      if (!enabled || !activeChurchId) {
        setRows([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      const { data, error: queryError } = await supabase
        .from(table)
        .select(select)
        .eq('church_id', activeChurchId)
        .order('created_at', { ascending: false });

      if (!isActive()) return;

      if (queryError) {
        setError(queryError.message);
        setRows([]);
      } else {
        setRows((data ?? []) as T[]);
      }
      setLoading(false);
    },
    [activeChurchId, table, select, enabled],
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(() => active);
    });
    return () => {
      active = false;
    };
  }, [load]);

  return { rows, loading, error, reload: load };
}
