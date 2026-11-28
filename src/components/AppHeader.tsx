'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Church,
  House,
  Users,
  CalendarDays,
  FileText,
  HandCoins,
  History,
  LogIn,
  LogOut,
  UserCog,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { useChurch } from '@/context/ChurchContext';
import { useAuth } from '@/context/AuthContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useChurchRegistration } from '@/hooks/useChurchRegistration';
import { AUDIT_VIEWER_ROLES, hasAnyRole } from '@/lib/permissions';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
};

const navigation: NavItem[] = [
  { href: '/', label: 'Beranda', icon: House },
  { href: '/members', label: 'Data Jemaat', icon: Users },
  { href: '/schedules', label: 'Jadwal & Warta', icon: CalendarDays },
  { href: '/letters', label: 'Administrasi Surat', icon: FileText },
  { href: '/offerings', label: 'Persembahan', icon: HandCoins },
  { href: '/profil-gereja', label: 'Profil Gereja', icon: Building2 },
  { href: '/tim', label: 'Tim Gereja', icon: UserCog },
  { href: '/aktivitas', label: 'Aktivitas', icon: History, ownerOnly: true },
];

export function AppHeader() {
  const pathname = usePathname();
  const { churches, activeChurchId, setActiveChurchId, loading } = useChurch();
  const { user, loading: authLoading, signOut } = useAuth();
  const { role, isMember, loading: membershipLoading, join } = useChurchMembership();
  const { register } = useChurchRegistration();
  const pendingRef = useRef(false);
  const visibleNavigation = navigation.filter(
    (item) => !item.ownerOnly || hasAnyRole(role, AUDIT_VIEWER_ROLES),
  );

  useEffect(() => {
    const pending = user?.user_metadata?.church_registration;
    if (pathname === '/daftar' || pathname === '/login') return;
    if (!user || !pending || pendingRef.current) return;

    pendingRef.current = true;
    void register(pending as Record<string, unknown>).then((result) => {
      if (result.error) pendingRef.current = false;
      else window.location.reload();
    });
  }, [pathname, user, register]);

  async function handleJoin() {
    await join();
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-indigo-600 p-2 text-white">
            <Church className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Sistem Informasi Gereja</p>
            <p className="text-xs text-slate-500">Portal Manajemen Jemaat & Pelayanan</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="active-church">
            Gereja aktif
          </label>
          <select
            id="active-church"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
            value={activeChurchId ?? ''}
            onChange={(event) => setActiveChurchId(event.target.value)}
            disabled={loading || churches.length === 0}
          >
            {churches.length === 0 && <option value="">Belum ada gereja</option>}
            {churches.map((church) => (
              <option key={church.id} value={church.id}>
                {church.name} ({church.church_code})
              </option>
            ))}
          </select>

          {user && activeChurchId && !membershipLoading && !isMember && (
            <button
              type="button"
              onClick={handleJoin}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              Gabung gereja ini
            </button>
          )}

          {user && isMember && role && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
              {role}
            </span>
          )}

          {authLoading ? (
            <span className="text-xs text-slate-400">Memeriksa sesi...</span>
          ) : user ? (
            <div className="flex items-center gap-2">
              <span className="max-w-[180px] truncate text-xs text-slate-600" title={user.email ?? ''}>
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          ) : (
            <>
              <Link
                href="/daftar"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Daftar gereja
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                Masuk
              </Link>
            </>
          )}
        </div>
      </div>

      <nav className="border-t border-slate-100 bg-slate-50">
        <ul className="mx-auto flex max-w-6xl flex-wrap gap-1 px-6 py-2">
          {visibleNavigation.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
