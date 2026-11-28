'use client';

import { useSyncExternalStore, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ShieldCheck, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useChurchRegistration } from '@/hooks/useChurchRegistration';
import { useChurchTeam } from '@/hooks/useChurchTeam';
import { AppLogo } from '@/components/AppLogo';

const LOGIN_LIMIT = 8;
const LOGIN_WINDOW = 300;
const CLIENT_KEY = 'sistem-gereja:login-client';

type RateResult = { allowed: boolean; remaining: number; retry_seconds: number };

function subscribe() {
  return () => {};
}

function getAuthErrorSnapshot() {
  return new URLSearchParams(window.location.search).get('error');
}

function getServerAuthErrorSnapshot() {
  return null;
}

function redirectTarget() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

function clientId() {
  let value = window.localStorage.getItem(CLIENT_KEY);
  if (!value) {
    value =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(CLIENT_KEY, value);
  }
  return value;
}

function rateKey(email: string) {
  return `${clientId()}:${email.trim().toLowerCase()}`;
}

export default function LoginPage() {
  const router = useRouter();
  const { user, signIn } = useAuth();
  const { register } = useChurchRegistration();
  const { joinByCode } = useChurchTeam();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rate, setRate] = useState<RateResult | null>(null);
  const authError = useSyncExternalStore(
    subscribe,
    getAuthErrorSnapshot,
    getServerAuthErrorSnapshot,
  );
  const visibleMessage = message ?? authError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);

    const key = rateKey(email);
    const { data: check } = await supabase.rpc('check_login_rate_limit', {
      p_key: key,
      p_limit: LOGIN_LIMIT,
      p_window_seconds: LOGIN_WINDOW,
    });

    if (check && !check.allowed) {
      setRate(check as RateResult);
      setMessage(
        `Terlalu banyak percobaan login. Coba lagi dalam ${check.retry_seconds} detik.`,
      );
      setBusy(false);
      return;
    }

    const result = await signIn(email, password);

    if (result.error) {
      const { data: failure } = await supabase.rpc('record_login_failure', {
        p_key: key,
        p_limit: LOGIN_LIMIT,
        p_window_seconds: LOGIN_WINDOW,
      });
      if (failure) setRate(failure as RateResult);
      setBusy(false);
      setMessage(result.error);
      return;
    }

    await supabase.rpc('reset_login_rate_limit', { p_key: key });

    const { data } = await supabase.auth.getUser();
    const pending = data.user?.user_metadata?.church_registration;

    if (pending) {
      const registration = await register(pending as Record<string, unknown>);
      setBusy(false);
      if (registration.error) {
        setMessage(`Gagal menyelesaikan profil gereja: ${registration.error}`);
        return;
      }
      router.push(redirectTarget());
      router.refresh();
      return;
    }

    setBusy(false);
    router.push(redirectTarget());
    router.refresh();
  }

  async function handleJoinCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinBusy(true);
    setMessage(null);

    const error = await joinByCode(joinCode);
    setJoinBusy(false);

    if (error) {
      setMessage(error);
      return;
    }

    setMessage('Berhasil bergabung dengan gereja sebagai member.');
    setJoinCode('');
    router.push(redirectTarget());
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="app-card app-enter w-full max-w-md space-y-6 p-7 sm:p-8">
        <div className="flex items-center gap-3">
          <AppLogo size={40} priority className="shrink-0" />
          <div>
            <h1 className="text-lg font-bold">Masuk ke sistem</h1>
            <p className="text-xs text-muted">Akses data sesuai gereja dan peran Anda</p>
          </div>
        </div>

        {user && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            Sedang login sebagai <strong>{user.email}</strong>.{' '}
            <Link className="underline" href="/">
              Kembali ke beranda
            </Link>
          </p>
        )}

        <section className="space-y-3 rounded-xl border border-line bg-surface-muted p-4">
          <p className="text-xs font-bold">Gabung dengan kode undangan</p>
          {user ? (
            <form onSubmit={handleJoinCode} className="flex gap-2">
              <input
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value)}
                placeholder="Kode undangan"
                aria-label="Kode undangan"
                className="app-input min-w-0 flex-1 uppercase"
              />
              <button
                type="submit"
                disabled={joinBusy || !joinCode.trim()}
                className="app-btn app-btn-primary"
              >
                {joinBusy ? 'Memproses...' : 'Gabung'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-muted">
              Masuk terlebih dahulu, lalu masukkan kode undangan dari owner/pendeta/pengurus gereja.
            </p>
          )}
          <p className="text-[11px] text-muted">
            Kode undangan hanya menambahkan Anda sebagai <strong>member</strong>; peran lain
            ditetapkan pengurus.
          </p>
        </section>

        <div className="flex justify-end">
          <Link href="/daftar" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy hover:underline">
            <UserPlus className="h-3.5 w-3.5" /> Daftar gereja baru
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="app-label">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="app-input"
              placeholder="nama@contoh.com"
            />
          </label>
          <label className="block">
            <span className="app-label">Kata sandi</span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="app-input"
              placeholder="Minimal 6 karakter"
            />
          </label>

          {visibleMessage && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {visibleMessage}
            </p>
          )}

          {rate && rate.remaining > 0 && rate.remaining < LOGIN_LIMIT && (
            <p className="text-[11px] text-muted">
              Sisa percobaan pada perangkat ini: {rate.remaining} dari {LOGIN_LIMIT}.
            </p>
          )}

          <button type="submit" disabled={busy} className="app-btn app-btn-primary w-full">
            {busy ? 'Memproses...' : 'Masuk'}
          </button>
        </form>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted">
          <ShieldCheck className="h-3.5 w-3.5" />
          Sesi dilindungi Supabase Auth dan pembatasan percobaan login.
        </p>
      </div>
    </main>
  );
}
