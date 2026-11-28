'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { supabase } from '@/lib/supabase';
import type { Church } from '@/lib/types';

type ChurchContextValue = {
  churches: Church[];
  activeChurch: Church | null;
  activeChurchId: string | null;
  setActiveChurchId: (id: string) => void;
  reload: () => Promise<void>;
  loading: boolean;
  error: string | null;
};

const ChurchContext = createContext<ChurchContextValue | null>(null);
const STORAGE_KEY = 'sistem-gereja:active-church';
const CHURCH_COLUMNS = [
  'id', 'name', 'slug', 'church_code', 'denomination', 'registration_number',
  'founded_year', 'pastor_name', 'phone', 'email', 'address', 'vision', 'mission',
  'logo_url', 'stamp_url', 'stamp_object_path', 'bank_name', 'bank_account_number', 'bank_account_holder',
  'qris_image_url', 'letter_number_format', 'subscription_plan', 'contact_name',
  'contact_phone', 'city', 'province', 'postal_code', 'member_count',
  'registered_by', 'registered_at', 'invite_code', 'is_active',
].join(', ');

export function ChurchProvider({ children }: { children: React.ReactNode }) {
  const [churches, setChurches] = useState<Church[]>([]);
  const [activeChurchId, setActiveChurchIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from('churches')
      .select(CHURCH_COLUMNS)
      .eq('is_active', true)
      .order('name');

    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }

    const list = (data ?? []) as unknown as Church[];
    setChurches(list);
    setError(null);
    setLoading(false);

    setActiveChurchIdState((current) => {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (current && list.some((church) => church.id === current)) return current;
      if (saved && list.some((church) => church.id === saved)) return saved;
      return list[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });

    const handleChange = () => {
      void load();
    };
    window.addEventListener('church-list-changed', handleChange);

    return () => {
      window.removeEventListener('church-list-changed', handleChange);
    };
  }, [load]);

  const setActiveChurchId = useCallback((id: string) => {
    setActiveChurchIdState(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  }, []);

  const activeChurch = useMemo(
    () => churches.find((church) => church.id === activeChurchId) ?? null,
    [churches, activeChurchId],
  );

  const value = useMemo<ChurchContextValue>(
    () => ({
      churches,
      activeChurch,
      activeChurchId,
      setActiveChurchId,
      reload: load,
      loading,
      error,
    }),
    [churches, activeChurch, activeChurchId, setActiveChurchId, load, loading, error],
  );

  return <ChurchContext.Provider value={value}>{children}</ChurchContext.Provider>;
}

export function useChurch() {
  const context = useContext(ChurchContext);
  if (!context) {
    throw new Error('useChurch harus dipakai di dalam ChurchProvider');
  }
  return context;
}
