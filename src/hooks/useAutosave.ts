'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import {
  deleteOfflineDraft,
  getOfflineDraft,
  saveOfflineDraft,
} from '@/lib/idb';
import type { AutosaveState } from '@/components/ui';

type AutosaveOptions<T> = {
  /** Kunci unik per form, misalnya `member:baru` atau `letter:<id>`. */
  key: string;
  churchId: string | null;
  initialValues: T;
  debounceMs?: number;
  /** Dipanggil setelah draf berhasil disimpan. Boleh menulis ke tabel akhir. */
  onSave?: (values: T) => Promise<void>;
};

type Conflict<T> = {
  server: T;
  local: T;
};

export function useAutosave<T extends object>({
  key,
  churchId,
  initialValues,
  debounceMs = 900,
  onSave,
}: AutosaveOptions<T>) {
  const { user } = useAuth();
  const [values, setValuesState] = useState<T>(initialValues);
  const [status, setStatus] = useState<AutosaveState>('idle');
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Conflict<T> | null>(null);

  const valuesRef = useRef(values);
  const hydratedRef = useRef(false);
  const skipNextRef = useRef(true);
  const timerRef = useRef<number | null>(null);
  const onlineRef = useRef(true);
  const saveRef = useRef(onSave);

  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  const draftKey = `${churchId ?? 'no-church'}:${user?.id ?? 'anon'}:${key}`;

  const setValues = useCallback((next: T | ((current: T) => T)) => {
    setValuesState((current) => {
      const resolved = typeof next === 'function' ? (next as (value: T) => T)(current) : next;
      valuesRef.current = resolved;
      return resolved;
    });
  }, []);

  const setField = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      setValues((current) => ({ ...current, [field]: value }));
    },
    [setValues],
  );

  const persist = useCallback(async () => {
    if (!hydratedRef.current || !churchId || !user) return;
    const snapshot = valuesRef.current;
    setError(null);

    if (!onlineRef.current || typeof navigator !== 'undefined' && !navigator.onLine) {
      try {
        await saveOfflineDraft({
          key: draftKey,
          churchId,
          values: snapshot as Record<string, unknown>,
          updatedAt: Date.now(),
          synced: false,
        });
      } catch {
        // IndexedDB bisa diblokir; status tetap memberi tahu pengguna.
      }
      setStatus('offline');
      return;
    }

    setStatus('menyimpan');
    const now = new Date();
    const { error: saveError } = await supabase
      .from('saved_drafts')
      .upsert(
        {
          church_id: churchId,
          user_id: user.id,
          draft_key: key,
          data: snapshot as Record<string, unknown>,
          updated_at: now.toISOString(),
        },
        { onConflict: 'church_id,user_id,draft_key' },
      );

    if (saveError) {
      try {
        await saveOfflineDraft({
          key: draftKey,
          churchId,
          values: snapshot as Record<string, unknown>,
          updatedAt: Date.now(),
          synced: false,
        });
      } catch {
        // Abaikan kegagalan IndexedDB, pesan utama tetap dari Supabase.
      }
      setStatus('gagal');
      setError(saveError.message);
      return;
    }

    try {
      if (saveRef.current) await saveRef.current(snapshot);
      await deleteOfflineDraft(draftKey);
      setStatus('tersimpan');
      setLastSaved(now);
    } catch (saveErr) {
      setStatus('gagal');
      setError(saveErr instanceof Error ? saveErr.message : 'Gagal menyimpan draf');
    }
  }, [churchId, draftKey, key, user]);

  const flush = useCallback(async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    await persist();
  }, [persist]);

  useEffect(() => {
    valuesRef.current = values;
    if (!hydratedRef.current) return;
    if (skipNextRef.current) {
      skipNextRef.current = false;
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void persist();
    }, debounceMs);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [values, persist, debounceMs]);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      if (!churchId || !user) {
        hydratedRef.current = true;
        skipNextRef.current = true;
        setValues(initialValues);
        return;
      }

      let local: Awaited<ReturnType<typeof getOfflineDraft>> | undefined;
      try {
        local = await getOfflineDraft(draftKey);
      } catch {
        local = undefined;
      }

      const { data: serverDraft } = await supabase
        .from('saved_drafts')
        .select('data, updated_at')
        .eq('church_id', churchId)
        .eq('user_id', user.id)
        .eq('draft_key', key)
        .maybeSingle();

      if (!active) return;

      const server = serverDraft?.data as T | undefined;
      const localValues = local?.values as T | undefined;

      if (server && localValues) {
        const serverTime = serverDraft?.updated_at
          ? new Date(serverDraft.updated_at).getTime()
          : 0;
        const different = JSON.stringify(server) !== JSON.stringify(localValues);
        if (different && Math.abs(serverTime - (local?.updatedAt ?? 0)) > 2000) {
          setConflict({ server, local: localValues });
        }
      }

      const useServer =
        server &&
        (!localValues ||
          !local ||
          new Date(serverDraft?.updated_at ?? 0).getTime() >= local.updatedAt);

      hydratedRef.current = true;
      skipNextRef.current = true;
      setValues((useServer ? server : localValues) ?? initialValues);
      if (localValues && !local?.synced) setStatus('offline');
    }

    queueMicrotask(() => {
      hydratedRef.current = false;
      skipNextRef.current = true;
      setStatus('idle');
      setConflict(null);
      void hydrate();
    });
    return () => {
      active = false;
    };
    // initialValues sengaja tidak masuk dependency agar tidak menimpa draf saat props berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, churchId, user?.id, draftKey, setValues]);

  useEffect(() => {
    const updateOnline = () => {
      onlineRef.current = navigator.onLine;
      if (navigator.onLine) void flush();
      else setStatus('offline');
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    onlineRef.current = typeof navigator === 'undefined' ? true : navigator.onLine;
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, [flush]);

  const discardDraft = useCallback(async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (churchId && user) {
      await supabase
        .from('saved_drafts')
        .delete()
        .eq('church_id', churchId)
        .eq('user_id', user.id)
        .eq('draft_key', key);
    }
    try {
      await deleteOfflineDraft(draftKey);
    } catch {
      // IndexedDB tidak tersedia.
    }
    skipNextRef.current = true;
    setValues(initialValues);
    setStatus('idle');
    setLastSaved(null);
    setConflict(null);
  }, [churchId, draftKey, initialValues, key, setValues, user]);

  const useServerDraft = useCallback(() => {
    if (!conflict) return;
    skipNextRef.current = true;
    setValues(conflict.server);
    setConflict(null);
  }, [conflict, setValues]);

  const useLocalDraft = useCallback(() => {
    if (!conflict) return;
    skipNextRef.current = true;
    setValues(conflict.local);
    setConflict(null);
  }, [conflict, setValues]);

  return {
    values,
    setValues,
    setField,
    status,
    lastSaved,
    error,
    conflict: Boolean(conflict),
    useServerDraft,
    useLocalDraft,
    flush,
    discardDraft,
  };
}
