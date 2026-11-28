'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Church, PlatformStats } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useToast } from '@/context/ToastContext';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SkeletonCards,
  SkeletonTable,
  StatCard,
  StatusBadge,
} from '@/components/ui';

type PlatformAdmin = {
  user_id: string;
  email: string | null;
  is_active: boolean;
  created_at: string;
};

type SubscriptionPlan = {
  code: string;
  name: string;
  max_churches: number | null;
  max_members: number | null;
  price_monthly: number;
  features: unknown;
  is_active: boolean;
};

type PlatformAudit = {
  id: string;
  actor_id: string | null;
  action: string;
  details: unknown;
  created_at: string;
};

type SectionErrors = {
  stats: string | null;
  churches: string | null;
  admins: string | null;
  plans: string | null;
};

type AccessState = 'checking' | 'granted' | 'denied';

const EMPTY_ERRORS: SectionErrors = {
  stats: null,
  churches: null,
  admins: null,
  plans: null,
};

const EMPTY_STATS: PlatformStats = {
  total_churches: 0,
  active_churches: 0,
  total_members: 0,
  total_users: 0,
  total_super_admins: 0,
};

const CHURCH_COLUMNS = 'id, name, slug, church_code, subscription_plan, is_active, registered_at';
const PLAN_COLUMNS = 'code, name, max_churches, max_members, price_monthly, features, is_active';
const AUDIT_COLUMNS = 'id, actor_id, action, details, created_at';

function numberValue(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function limitText(value: number | null): string {
  if (value === null || value === undefined) return 'Tanpa batas';
  return value.toLocaleString('id-ID');
}

function planFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function detailsText(value: unknown): string {
  if (value === null || value === undefined) return '-';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function shortId(value: string | null): string {
  if (!value) return '-';
  return value.slice(0, 8);
}

export default function SuperAdminPage() {
  const { user, loading: authLoading } = useAuth();
  const { reload: reloadChurches } = useChurch();
  const toast = useToast();

  const [access, setAccess] = useState<AccessState>('checking');
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [churches, setChurches] = useState<Church[]>([]);
  const [admins, setAdmins] = useState<PlatformAdmin[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [audit, setAudit] = useState<PlatformAudit[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<SectionErrors>(EMPTY_ERRORS);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminTarget, setAdminTarget] = useState<PlatformAdmin | null>(null);
  const [churchTarget, setChurchTarget] = useState<Church | null>(null);

  const verifyAccess = useCallback(async () => {
    if (!user) {
      setAccess('denied');
      return;
    }

    setAccess('checking');
    const { data, error } = await supabase.rpc('is_super_admin');
    if (error) {
      setAccess('denied');
      toast.error(`Gagal memeriksa akses super admin: ${error.message}`);
      return;
    }
    setAccess(Boolean(data) ? 'granted' : 'denied');
  }, [toast, user]);

  useEffect(() => {
    if (!authLoading) queueMicrotask(() => void verifyAccess());
  }, [authLoading, verifyAccess]);

  const loadAudit = useCallback(async () => {
    if (access !== 'granted') return;
    setLoadingAudit(true);
    const { data, error } = await supabase
      .from('platform_audit_logs')
      .select(AUDIT_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(25);

    setAudit(error ? [] : ((data ?? []) as PlatformAudit[]));
    setAuditError(error?.message ?? null);
    setLoadingAudit(false);
  }, [access]);

  const loadData = useCallback(async () => {
    if (access !== 'granted') return;

    setLoading(true);
    const [statsResult, churchesResult, adminsResult, plansResult] = await Promise.all([
      supabase.rpc('get_platform_stats'),
      supabase.from('churches').select(CHURCH_COLUMNS).order('name'),
      supabase.rpc('list_platform_admins'),
      supabase.from('subscription_plans').select(PLAN_COLUMNS).order('price_monthly'),
    ]);

    const nextErrors: SectionErrors = { ...EMPTY_ERRORS };

    if (statsResult.error) {
      nextErrors.stats = statsResult.error.message;
      setStats(null);
    } else {
      const raw = statsResult.data as Partial<PlatformStats> | null;
      setStats({
        total_churches: numberValue(raw?.total_churches),
        active_churches: numberValue(raw?.active_churches),
        total_members: numberValue(raw?.total_members),
        total_users: numberValue(raw?.total_users),
        total_super_admins: numberValue(raw?.total_super_admins),
      });
    }

    if (churchesResult.error) {
      nextErrors.churches = churchesResult.error.message;
      setChurches([]);
    } else {
      setChurches((churchesResult.data ?? []) as Church[]);
    }

    if (adminsResult.error) {
      nextErrors.admins = adminsResult.error.message;
      setAdmins([]);
    } else {
      setAdmins((adminsResult.data ?? []) as PlatformAdmin[]);
    }

    if (plansResult.error) {
      nextErrors.plans = plansResult.error.message;
      setPlans([]);
    } else {
      setPlans((plansResult.data ?? []) as SubscriptionPlan[]);
    }

    setErrors(nextErrors);
    await loadAudit();
    setLoading(false);
  }, [access, loadAudit]);

  useEffect(() => {
    if (access === 'granted') queueMicrotask(() => void loadData());
  }, [access, loadData]);

  const activeChurchCount = useMemo(
    () => churches.filter((church) => church.is_active).length,
    [churches],
  );
  const activeAdminCount = useMemo(
    () => admins.filter((admin) => admin.is_active).length,
    [admins],
  );

  async function setChurchActive(church: Church, nextActive: boolean) {
    setBusyAction(`church:${church.id}`);
    const { error } = await supabase.rpc('set_church_active', {
      p_church_id: church.id,
      p_active: nextActive,
    });
    setBusyAction(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(nextActive ? `${church.name} diaktifkan.` : `${church.name} dinonaktifkan.`);
    await loadData();
    await reloadChurches();
  }

  async function handleConfirmChurch() {
    if (!churchTarget) return;
    const target = churchTarget;
    setChurchTarget(null);
    await setChurchActive(target, false);
  }

  async function handleAddAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = adminEmail.trim();
    if (!email) {
      toast.error('Email super admin wajib diisi.');
      return;
    }

    setBusyAction('admin:add');
    const { error } = await supabase.rpc('set_platform_admin', {
      p_email: email,
      p_active: true,
    });
    setBusyAction(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`${email} ditetapkan sebagai super admin.`);
    setAdminEmail('');
    setAdminOpen(false);
    await loadData();
  }

  async function setAdminActive(target: PlatformAdmin, nextActive: boolean) {
    setBusyAction(`admin:${target.user_id}`);
    const { error } = await supabase.rpc('set_platform_admin', {
      p_email: target.email ?? '',
      p_active: nextActive,
    });
    setBusyAction(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(
      nextActive
        ? `${target.email ?? target.user_id} diaktifkan sebagai super admin.`
        : `${target.email ?? target.user_id} dinonaktifkan.`,
    );
    await loadData();
  }

  async function handleConfirmAdmin() {
    if (!adminTarget) return;
    const target = adminTarget;
    setAdminTarget(null);
    await setAdminActive(target, false);
  }

  if (authLoading || access === 'checking') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Konsol Super Admin"
          description="Memeriksa hak akses platform..."
        />
        <SkeletonCards count={5} />
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (access === 'denied') {
    return (
      <div className="space-y-6">
        <PageHeader title="Konsol Super Admin" description="Area khusus pengelola platform." />
        <EmptyState
          icon={ShieldCheck}
          title="Akses super admin diperlukan"
          description="Halaman ini hanya tersedia untuk akun yang ditetapkan sebagai super admin platform oleh sistem."
          action={
            <Link href="/" className="app-btn app-btn-primary">
              Kembali ke beranda
            </Link>
          }
        />
      </div>
    );
  }

  const shownStats = stats ?? EMPTY_STATS;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Konsol Super Admin"
        description={`Pantau tenant, admin platform, paket langganan, dan jejak aktivitas. Masuk sebagai ${user?.email ?? 'super admin'}.`}
        actions={
          <button
            type="button"
            className="app-btn app-btn-ghost"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Muat ulang
          </button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total gereja"
          value={shownStats.total_churches}
          icon={Building2}
          hint="Seluruh tenant terdaftar"
          tone="navy"
        />
        <StatCard
          label="Gereja aktif"
          value={shownStats.active_churches}
          icon={CheckCircle2}
          hint="Berstatus aktif"
          tone="green"
        />
        <StatCard
          label="Total jemaat"
          value={shownStats.total_members}
          icon={Users}
          hint="Data jemaat tidak terhapus"
          tone="violet"
        />
        <StatCard
          label="Pengguna gereja"
          value={shownStats.total_users}
          icon={UserCog}
          hint="Akun yang terdaftar di tenant"
          tone="gold"
        />
        <StatCard
          label="Super admin"
          value={shownStats.total_super_admins}
          icon={ShieldCheck}
          hint="Admin platform aktif"
          tone="navy"
        />
      </section>

      {errors.stats && (
        <div className="app-card border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
          Statistik gagal dimuat: {errors.stats}
        </div>
      )}

      <Card
        title="Gereja terdaftar"
        description={`${churches.length} tenant ditemukan. ${activeChurchCount} di antaranya aktif.`}
      >
        {errors.churches ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
            {errors.churches}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void loadData()}>
              Coba lagi
            </button>
          </div>
        ) : loading && churches.length === 0 ? (
          <SkeletonTable rows={5} />
        ) : churches.length === 0 ? (
          <p className="text-sm text-muted">Belum ada gereja terdaftar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-3 font-semibold">Gereja</th>
                  <th className="px-3 py-3 font-semibold">Kode</th>
                  <th className="px-3 py-3 font-semibold">Paket</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Didaftarkan</th>
                  <th className="px-3 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {churches.map((church) => {
                  const isLastActive = church.is_active && activeChurchCount <= 1;
                  const isBusy = busyAction === `church:${church.id}`;
                  return (
                    <tr key={church.id} className="hover:bg-surface-muted/60">
                      <td className="px-3 py-3">
                        <span className="block font-semibold text-navy">{church.name}</span>
                        <span className="block text-xs text-muted">/g/{church.slug}</span>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">{church.church_code}</td>
                      <td className="px-3 py-3 text-xs text-muted">{church.subscription_plan ?? '-'}</td>
                      <td className="px-3 py-3"><StatusBadge status={church.is_active ? 'aktif' : 'nonaktif'} /></td>
                      <td className="px-3 py-3 text-xs text-muted">{formatDateTime(church.registered_at)}</td>
                      <td className="px-3 py-3 text-right">
                        {church.is_active ? (
                          <button
                            type="button"
                            className="app-btn app-btn-ghost px-2.5 py-1.5 text-[11px]"
                            disabled={isBusy || isLastActive}
                            title={isLastActive ? 'Gereja aktif terakhir tidak boleh dinonaktifkan' : undefined}
                            onClick={() => setChurchTarget(church)}
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Nonaktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="app-btn app-btn-primary px-2.5 py-1.5 text-[11px]"
                            disabled={isBusy}
                            onClick={() => void setChurchActive(church, true)}
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Aktifkan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Admin platform"
        description={`${activeAdminCount} super admin aktif dari ${admins.length} akun.`}
        actions={
          <button
            type="button"
            className="app-btn app-btn-primary"
            onClick={() => setAdminOpen(true)}
          >
            Tambah super admin
          </button>
        }
      >
        {errors.admins ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
            {errors.admins}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void loadData()}>
              Coba lagi
            </button>
          </div>
        ) : loading && admins.length === 0 ? (
          <SkeletonTable rows={4} />
        ) : admins.length === 0 ? (
          <p className="text-sm text-muted">Belum ada super admin platform yang terdaftar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-3 font-semibold">Email</th>
                  <th className="px-3 py-3 font-semibold">Bergabung</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {admins.map((admin) => {
                  const isLastActive = admin.is_active && activeAdminCount <= 1;
                  const isBusy = busyAction === `admin:${admin.user_id}`;
                  return (
                    <tr key={admin.user_id} className="hover:bg-surface-muted/60">
                      <td className="px-3 py-3">
                        <span className="font-semibold text-navy">{admin.email ?? '-'}</span>
                        <span className="block text-[11px] text-muted">{shortId(admin.user_id)}</span>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted">{formatDateTime(admin.created_at)}</td>
                      <td className="px-3 py-3"><StatusBadge status={admin.is_active ? 'aktif' : 'nonaktif'} /></td>
                      <td className="px-3 py-3 text-right">
                        {admin.is_active ? (
                          <button
                            type="button"
                            className="app-btn app-btn-ghost px-2.5 py-1.5 text-[11px]"
                            disabled={isBusy || isLastActive}
                            title={isLastActive ? 'Super admin aktif terakhir tidak boleh dinonaktifkan' : undefined}
                            onClick={() => setAdminTarget(admin)}
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Nonaktifkan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="app-btn app-btn-primary px-2.5 py-1.5 text-[11px]"
                            disabled={isBusy}
                            onClick={() => void setAdminActive(admin, true)}
                          >
                            {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Aktifkan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Paket langganan"
        description="Daftar paket yang tersedia untuk tenant. Dikelola melalui database, bukan dari halaman ini."
      >
        {errors.plans ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
            {errors.plans}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void loadData()}>
              Coba lagi
            </button>
          </div>
        ) : loading && plans.length === 0 ? (
          <SkeletonCards count={3} />
        ) : plans.length === 0 ? (
          <p className="text-sm text-muted">Belum ada paket langganan aktif.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {plans.map((plan) => {
              const features = planFeatures(plan.features);
              return (
                <div key={plan.code} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">{plan.name}</h3>
                      <p className="mt-0.5 text-[11px] text-muted">Kode: {plan.code}</p>
                    </div>
                    <StatusBadge status={plan.is_active ? 'aktif' : 'nonaktif'} />
                  </div>
                  <p className="mt-3 text-xl font-bold text-navy">{formatCurrency(numberValue(plan.price_monthly))}</p>
                  <p className="text-[11px] text-muted">per bulan</p>
                  <dl className="mt-4 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Maks. gereja</dt>
                      <dd className="font-semibold">{limitText(plan.max_churches)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Maks. jemaat</dt>
                      <dd className="font-semibold">{limitText(plan.max_members)}</dd>
                    </div>
                  </dl>
                  {features.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-1.5">
                      {features.map((feature) => (
                        <li
                          key={feature}
                          className="rounded-full bg-surface-muted px-2 py-1 text-[10px] font-medium text-muted"
                        >
                          {feature}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card
        title="Jejak audit platform"
        description="25 aktivitas terbaru yang dicatat oleh RPC super admin."
        actions={
          <button
            type="button"
            className="app-btn app-btn-ghost"
            onClick={() => void loadAudit()}
            disabled={loadingAudit}
          >
            {loadingAudit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Muat ulang
          </button>
        }
      >
        {auditError ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Gagal memuat riwayat audit platform.</p>
                <p className="mt-1 text-xs">
                  Periksa koneksi atau hak akses super admin, lalu coba muat ulang. Detail: {auditError}
                </p>
              </div>
            </div>
          </div>
        ) : loadingAudit ? (
          <SkeletonTable rows={4} />
        ) : audit.length === 0 ? (
          <p className="text-sm text-muted">Belum ada aktivitas platform yang tercatat.</p>
        ) : (
          <div className="divide-y divide-line">
            {audit.map((row) => (
              <div key={row.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-navy">
                    <Activity className="h-3.5 w-3.5 shrink-0 text-muted" />
                    {row.action}
                  </p>
                  <p className="mt-0.5 break-all text-[11px] text-muted">{detailsText(row.details)}</p>
                </div>
                <div className="shrink-0 text-right text-[11px] text-muted">
                  <span className="block">{formatDateTime(row.created_at)}</span>
                  <span>Aktor: {shortId(row.actor_id)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={adminOpen}
        title="Tambah super admin"
        onClose={() => setAdminOpen(false)}
      >
        <form className="space-y-4" onSubmit={handleAddAdmin}>
          <Field
            label="Email akun terdaftar"
            required
            hint="Akun harus sudah terdaftar di Supabase Auth. Peran diterapkan melalui RPC."
          >
            <input
              type="email"
              className="app-input"
              value={adminEmail}
              onChange={(event) => setAdminEmail(event.target.value)}
              placeholder="admin@platform.com"
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="app-btn app-btn-ghost"
              onClick={() => setAdminOpen(false)}
              disabled={busyAction === 'admin:add'}
            >
              Batal
            </button>
            <button type="submit" className="app-btn app-btn-primary" disabled={busyAction === 'admin:add'}>
              {busyAction === 'admin:add' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tetapkan
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={churchTarget !== null}
        title="Nonaktifkan gereja?"
        description={`${churchTarget?.name ?? '-'} tidak dapat mengakses aplikasi sampai diaktifkan kembali. Data tenant tetap tersimpan.`}
        confirmLabel="Nonaktifkan"
        loading={churchTarget !== null && busyAction === `church:${churchTarget.id}`}
        onConfirm={() => void handleConfirmChurch()}
        onCancel={() => setChurchTarget(null)}
      />

      <ConfirmDialog
        open={adminTarget !== null}
        title="Nonaktifkan super admin?"
        description={`${adminTarget?.email ?? '-'} akan kehilangan akses konsol platform. Super admin aktif terakhir dilindungi sistem.`}
        confirmLabel="Nonaktifkan"
        loading={adminTarget !== null && busyAction === `admin:${adminTarget.user_id}`}
        onConfirm={() => void handleConfirmAdmin()}
        onCancel={() => setAdminTarget(null)}
      />
    </div>
  );
}
