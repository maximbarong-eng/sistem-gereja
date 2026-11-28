'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

type AuthResult = {
  error: string | null;
  needsConfirmation?: boolean;
};

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isSuperAdmin: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (
    email: string,
    password: string,
    metadata?: Record<string, unknown>,
  ) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    let active = true;

    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!active) return;

      // Cookie bisa tertinggal setelah sesi dicabut di sisi Auth server
      // (session_not_found). getSession() mempercayai cookie, jadi validasi
      // dengan getUser() agar UI tidak menampilkan status login yang palsu.
      if (!sessionData.session) {
        queueMicrotask(() => {
          if (!active) return;
          setSession(null);
          setUser(null);
          setLoading(false);
        });
        return;
      }

      const { data, error } = await supabase.auth.getUser();
      if (!active) return;

      if (error || !data.user) {
        await supabase.auth.signOut({ scope: 'local' });
        queueMicrotask(() => {
          if (!active) return;
          setSession(null);
          setUser(null);
          setLoading(false);
        });
        return;
      }

      const { data: refreshed } = await supabase.auth.getSession();
      queueMicrotask(() => {
        if (!active) return;
        setSession(refreshed.session ?? sessionData.session);
        setUser(data.user);
        setLoading(false);
      });
    })();

    const { data: authData } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      authData.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!user) {
      queueMicrotask(() => {
        if (active) setIsSuperAdmin(false);
      });
      return () => {
        active = false;
      };
    }

    void supabase.rpc('is_super_admin').then(({ data, error }) => {
      if (!active) return;
      queueMicrotask(() => {
        if (!active) return;
        setIsSuperAdmin(!error && Boolean(data));
      });
    });

    return () => {
      active = false;
    };
  }, [user]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      metadata?: Record<string, unknown>,
    ) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: metadata ? { data: metadata } : undefined,
      });
      if (error) return { error: error.message };

      // Supabase tidak mengirim email konfirmasi untuk alamat yang sudah terdaftar.
      // Responsnya tampak seperti pendaftaran baru, tetapi identities kosong.
      const identities = (data.user as { identities?: unknown[] } | null)?.identities;
      if (!data.session && Array.isArray(identities) && identities.length === 0) {
        return {
          error: 'Email ini sudah terdaftar. Masuk dengan email tersebut, lalu daftarkan gereja dari halaman ini.',
        };
      }

      return { error: null, needsConfirmation: !data.session };
    },
    [],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    window.localStorage.removeItem('sistem-gereja:active-church');
    // replace (bukan push) agar tombol kembali tidak membuka halaman terlindungi.
    router.replace('/login');
    router.refresh();
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, session, loading, isSuperAdmin, signIn, signUp, signOut }),
    [user, session, loading, isSuperAdmin, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus dipakai di dalam AuthProvider');
  }
  return context;
}
