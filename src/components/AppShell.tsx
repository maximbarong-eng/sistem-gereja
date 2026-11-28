'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  Cake,
  ChevronDown,
  ClipboardList,
  FileText,
  HandCoins,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useChurchRegistration } from '@/hooks/useChurchRegistration';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { AUDIT_VIEWER_ROLES, hasAnyRole, roleLabel, STAFF_ROLES } from '@/lib/permissions';
import { NotificationBell } from '@/components/NotificationBell';
import { AppLogo } from '@/components/AppLogo';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
  staffOnly?: boolean;
};

const mainNavigation: NavItem[] = [
  { href: '/', label: 'Beranda', icon: Home, keywords: 'dashboard statistik' },
  { href: '/members', label: 'Data Jemaat', icon: Users, keywords: 'anggota anggota jemaat' },
  { href: '/families', label: 'Keluarga', icon: Users, keywords: 'keluarga kepala keluarga' },
  { href: '/letters', label: 'Administrasi Surat', icon: FileText, keywords: 'surat baptis nikah rekomendasi' },
  { href: '/warta', label: 'Warta', icon: BookOpen, keywords: 'warta mingguan buletin' },
  { href: '/announcements', label: 'Pengumuman', icon: Bell, keywords: 'pengumuman info' },
  { href: '/schedules', label: 'Jadwal & Kalender', icon: CalendarDays, keywords: 'jadwal kalender ibadah' },
  { href: '/birthdays', label: 'Ulang Tahun', icon: Cake, keywords: 'ulang tahun ucapan whatsapp' },
  { href: '/offerings', label: 'Persembahan', icon: HandCoins, keywords: 'persembahan perpuluhan donasi transfer' },
  { href: '/assets', label: 'Inventaris', icon: Package, keywords: 'aset inventaris pemeliharaan' },
  { href: '/chat', label: 'Live Chat', icon: MessageCircle, keywords: 'chat pesan realtime' },
  { href: '/reports', label: 'Laporan', icon: BarChart3, keywords: 'laporan grafik ekspor', staffOnly: true },
  { href: '/users', label: 'Pengguna & Tim', icon: UserCog, keywords: 'pengguna tim peran akses', staffOnly: true },
  { href: '/settings', label: 'Pengaturan', icon: Settings, keywords: 'pengaturan gereja tema keamanan', staffOnly: true },
  { href: '/super-admin', label: 'Super Admin', icon: ShieldCheck, keywords: 'platform tenant langganan' },
];

const helpNavigation: NavItem[] = [
  { href: '/aktivitas', label: 'Audit Aktivitas', icon: ClipboardList, keywords: 'audit log aktivitas' },
  { href: '/bantuan', label: 'Bantuan', icon: BookOpen, keywords: 'panduan bantuan dokumentasi' },
];

const publicPaths = [
  '/login',
  '/daftar',
  '/auth',
  '/verifikasi',
  '/offline',
  '/manifest.webmanifest',
  '/icon.svg',
  '/favicon.ico',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading: authLoading, isSuperAdmin, signOut } = useAuth();
  const { churches, activeChurch, activeChurchId, setActiveChurchId, loading: churchLoading } = useChurch();
  const { role, isMember, loading: membershipLoading, join } = useChurchMembership();
  const { register } = useChurchRegistration();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const pendingRef = useRef(false);

  const isPublic = publicPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
    pathname.startsWith('/g/');

  useEffect(() => {
    if (isPublic) return;
    const pending = user?.user_metadata?.church_registration;
    if (pathname === '/daftar' || pathname === '/login') return;
    if (!user || !pending || pendingRef.current) return;

    pendingRef.current = true;
    void register(pending as Record<string, unknown>).then((result) => {
      if (result.error) pendingRef.current = false;
      else window.location.reload();
    });
  }, [isPublic, pathname, register, user]);

  const allNavigation = useMemo(() => [...mainNavigation, ...helpNavigation], []);
  const filteredSearch = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    return allNavigation
      .filter((item) => `${item.label} ${item.keywords ?? ''}`.toLowerCase().includes(term))
      .slice(0, 6);
  }, [allNavigation, search]);

  if (isPublic) return <>{children}</>;

  function isActive(href: string) {
    return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavItem(item: NavItem) {
    if (item.href === '/super-admin' && !isSuperAdmin) return null;
    if (item.href === '/aktivitas' && !hasAnyRole(role, AUDIT_VIEWER_ROLES)) return null;
    if (item.staffOnly && !hasAnyRole(role, STAFF_ROLES)) return null;
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={() => setSidebarOpen(false)}
          className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
            isActive(item.href)
              ? 'bg-navy/10 text-navy dark:bg-navy/20'
              : 'text-muted hover:bg-surface-muted hover:text-foreground'
          }`}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
          {isActive(item.href) && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold" />}
        </Link>
      </li>
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-line px-4">
          <AppLogo size={36} priority className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">Sistem Gereja</p>
            <p className="truncate text-[10px] text-muted">Terintegrasi & aman</p>
          </div>
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-muted lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-muted">Menu utama</p>
          <ul className="space-y-0.5">{mainNavigation.map(renderNavItem)}</ul>
          <p className="mb-2 mt-6 px-3 text-[10px] font-bold uppercase tracking-wider text-muted">Lainnya</p>
          <ul className="space-y-0.5">{helpNavigation.map(renderNavItem)}</ul>
        </nav>

        <div className="border-t border-line p-3">
          {user && activeChurchId && !membershipLoading && !isMember && (
            <button
              type="button"
              onClick={() => void join().then((message) => {
                if (message) toast.error(message);
                else toast.success('Berhasil bergabung dengan gereja');
              })}
              className="app-btn app-btn-ghost w-full"
            >
              <UserPlus className="h-4 w-4" />
              Gabung gereja ini
            </button>
          )}
          {activeChurch && (
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2">
              <Building2 className="h-4 w-4 shrink-0 text-muted" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold">{activeChurch.name}</p>
                <p className="text-[10px] text-muted">{activeChurch.church_code}</p>
              </div>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            aria-label="Buka menu"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-muted hover:bg-surface-muted lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative hidden max-w-sm flex-1 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari menu..."
              aria-label="Cari menu"
              className="app-input pl-9"
            />
            {filteredSearch.length > 0 && (
              <div className="app-card app-enter absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden p-1">
                {filteredSearch.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSearch('')}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs hover:bg-surface-muted"
                    >
                      <Icon className="h-3.5 w-3.5 text-muted" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <label className="sr-only" htmlFor="active-church-top">
              Gereja aktif
            </label>
            <select
              id="active-church-top"
              value={activeChurchId ?? ''}
              onChange={(event) => setActiveChurchId(event.target.value)}
              disabled={churchLoading || churches.length === 0}
              className="hidden max-w-48 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] md:block"
            >
              {churches.length === 0 && <option value="">Belum ada gereja</option>}
              {churches.map((church) => (
                <option key={church.id} value={church.id}>
                  {church.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              onClick={toggleTheme}
              className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground"
            >
              {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>

            <NotificationBell />

            {authLoading ? (
              <span className="hidden text-[11px] text-muted sm:block">Memeriksa sesi...</span>
            ) : user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((current) => !current)}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-muted"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-white">
                    {(user.email ?? 'U').slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-32 truncate text-[11px] font-medium sm:block">{user.email}</span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted sm:block" />
                </button>
                {profileOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Tutup profil"
                      className="fixed inset-0 z-30 cursor-default"
                      onClick={() => setProfileOpen(false)}
                    />
                    <div className="app-card app-enter absolute right-0 z-40 mt-2 w-60 p-2">
                      <div className="border-b border-line px-2 py-2">
                        <p className="truncate text-xs font-semibold">{user.email}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {isSuperAdmin ? 'Super Admin' : role ? roleLabel(role) : 'Belum bergabung'}
                        </p>
                      </div>
                      <Link
                        href="/settings"
                        onClick={() => setProfileOpen(false)}
                        className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-xs hover:bg-surface-muted"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Pengaturan akun
                      </Link>
                      <button
                        type="button"
                        onClick={() => void signOut()}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Keluar
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <Link href="/daftar" className="app-btn app-btn-ghost hidden sm:inline-flex">
                  Daftar gereja
                </Link>
                <Link href="/login" className="app-btn app-btn-primary">
                  Masuk
                </Link>
              </>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="border-t border-line px-6 py-4 text-center text-[11px] text-muted">
          Sistem Informasi Gereja Terintegrasi · Data terisolasi per tenant dan dilindungi RLS
        </footer>
      </div>
    </div>
  );
}
