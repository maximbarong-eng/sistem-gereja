'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Copy,
 Download,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react';
import { logAudit } from '@/lib/audit';
import { downloadXlsx } from '@/lib/excel';
import { formatDate } from '@/lib/format';
import {
  ADMIN_ROLES,
  CHURCH_ROLES,
  hasAnyRole,
  OWNER_ROLES,
  roleLabel,
} from '@/lib/permissions';
import type { ChurchUser } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useChurchTeam } from '@/hooks/useChurchTeam';
import { useToast } from '@/context/ToastContext';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SkeletonTable,
  StatusBadge,
} from '@/components/ui';

const MANAGE_ROLES = ADMIN_ROLES;

export default function UsersPage() {
  const { user } = useAuth();
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const {
    rows,
    inviteCode,
    loading,
    error: loadError,
    reload,
    loadInviteCode,
    addMember,
    updateRole,
    setActive,
    removeMember,
  } = useChurchTeam();

  const [addOpen, setAddOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [newRole, setNewRole] = useState('member');
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ChurchUser | null>(null);
  const [copying, setCopying] = useState(false);

  const canManage = hasAnyRole(role, MANAGE_ROLES);
  const isOwnerLike = hasAnyRole(role, OWNER_ROLES);
  const activeOwnerCount = rows.filter(
    (row) => hasAnyRole(row.role, OWNER_ROLES) && row.is_active,
  ).length;
  const roleOptions = useMemo(
    () => CHURCH_ROLES.filter((option) => isOwnerLike || option !== 'owner'),
    [isOwnerLike],
  );

  const requestInviteCode = useCallback(async () => {
    if (!canManage || !activeChurchId) return;
    const code = await loadInviteCode();
    if (!code) toast.error('Kode undangan belum tersedia. Periksa izin owner/pendeta/pengurus.');
  }, [activeChurchId, canManage, loadInviteCode, toast]);

  useEffect(() => {
    void requestInviteCode();
  }, [requestInviteCode]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error('Email anggota wajib diisi.');
      return;
    }

    setBusy(true);
    const message = await addMember(cleanEmail, newRole);
    setBusy(false);

    if (message) {
      toast.error(message);
      return;
    }

    void logAudit(activeChurchId, 'tim.ditambah', 'church_user', null, {
      email: cleanEmail,
      role: newRole,
    });
    toast.success(`${cleanEmail} ditambahkan ke tim.`);
    setAddOpen(false);
    setEmail('');
    setNewRole('member');
  }

  async function handleRole(row: ChurchUser, nextRole: string) {
    if (row.role === nextRole) return;
    setBusy(true);
    const message = await updateRole(row.user_id, nextRole);
    setBusy(false);

    if (message) {
      toast.error(message);
      return;
    }

    void logAudit(activeChurchId, 'tim.peran_diubah', 'church_user', row.id, {
      from_role: row.role,
      to_role: nextRole,
    });
    toast.success(`Peran ${row.full_name || row.email} diubah menjadi ${roleLabel(nextRole)}.`);
  }

  async function handleActive(row: ChurchUser) {
    setBusy(true);
    const next = !row.is_active;
    const message = await setActive(row.user_id, next);
    setBusy(false);

    if (message) {
      toast.error(message);
      return;
    }

    void logAudit(activeChurchId, next ? 'tim.diaktifkan' : 'tim.dinonaktifkan', 'church_user', row.id, {});
    toast.success(next ? 'Akses anggota diaktifkan.' : 'Akses anggota dinonaktifkan.');
  }

  async function handleRemove() {
    if (!removeTarget) return;
    setBusy(true);
    const message = await removeMember(removeTarget.user_id);
    setBusy(false);

    if (message) {
      toast.error(message);
      return;
    }

    void logAudit(activeChurchId, 'tim.dihapus', 'church_user', removeTarget.id, {
      email: removeTarget.email,
    });
    toast.success(`${removeTarget.full_name || removeTarget.email} dihapus dari tim.`);
    setRemoveTarget(null);
  }

  function handleExport() {
    if (rows.length === 0) {
      toast.info('Tidak ada anggota tim untuk diekspor.');
      return;
    }

    downloadXlsx(`tim-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Tim Gereja',
        rows: rows.map((row) => ({
          Email: row.email,
          'Nama Lengkap': row.full_name,
          Peran: roleLabel(row.role),
          Akses: row.is_active ? 'Aktif' : 'Nonaktif',
          'Bergabung': formatDate(row.created_at),
        })),
      },
    ]);
    toast.success('Data tim diekspor ke Excel.');
  }

  async function handleCopy() {
    if (!inviteCode) {
      toast.error('Kode undangan belum tersedia.');
      return;
    }

    setCopying(true);
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success('Kode undangan disalin.');
    } catch {
      toast.error('Gagal menyalin. Silakan pilih dan salin kode secara manual.');
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengguna & Tim"
        description={`Kelola akun pengurus, peran, dan akses ${activeChurch ? `di ${activeChurch.name}` : 'gereja aktif'}.`}
        actions={
          <>
            <button
              type="button"
              className="app-btn app-btn-ghost"
              onClick={handleExport}
              disabled={rows.length === 0}
            >
              <Download className="h-4 w-4" /> Ekspor Excel
            </button>
            {canManage && (
              <button
                type="button"
                className="app-btn app-btn-primary"
                onClick={() => setAddOpen(true)}
              >
                <Plus className="h-4 w-4" /> Tambah anggota
              </button>
            )}
          </>
        }
      />

      {!user ? (
        <Card title="Perlu login">
          <p className="text-sm text-muted">
            Silakan <Link href="/login" className="font-semibold text-navy underline">masuk</Link>{' '}
            untuk melihat dan mengelola tim gereja.
          </p>
        </Card>
      ) : (
        <>
          {role && (
            <div className="app-card p-4 text-xs text-muted">
              Role Anda di gereja ini: <strong className="text-navy">{roleLabel(role)}</strong>.{' '}
              {canManage ? 'Anda dapat mengelola tim.' : 'Anda hanya dapat melihat daftar tim.'}
            </div>
          )}

          {loadError && (
            <div className="app-card border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
              Gagal memuat tim: {loadError}{' '}
              <button type="button" onClick={() => void reload()} className="font-semibold underline">
                Coba lagi
              </button>
            </div>
          )}

          {canManage && (
            <Card
              title="Kode undangan gereja"
              description="Bagikan kepada pengurus/jemaat yang sudah memiliki akun. Kode tidak bisa menaikkan peran."
            >
              <div className="flex flex-wrap items-center gap-3">
                <code className="rounded-lg bg-surface-muted px-4 py-2 text-lg font-bold tracking-widest text-navy">
                  {inviteCode ?? 'Memuat...'}
                </code>
                <button
                  type="button"
                  className="app-btn app-btn-ghost"
                  onClick={() => void handleCopy()}
                  disabled={!inviteCode || copying}
                >
                  {copying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
                  Salin kode
                </button>
                <Link href="/login" className="text-xs font-semibold text-navy underline">
                  Tukar kode di halaman masuk
                </Link>
              </div>
              <p className="mt-3 text-[11px] text-muted">
                Halaman <code>/daftar</code> belum membaca parameter <code>?code=</code>, karena itu gunakan
                halaman masuk untuk bergabung dengan kode undangan.
              </p>
            </Card>
          )}

          {loading && rows.length === 0 ? (
            <SkeletonTable rows={5} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={UserCog}
              title="Belum ada anggota tim"
              description={
                canManage
                  ? 'Tambahkan pengurus berdasarkan email akun yang sudah terdaftar.'
                  : 'Anda belum terdaftar sebagai anggota gereja aktif.'
              }
              action={
                canManage ? (
                  <button type="button" className="app-btn app-btn-primary" onClick={() => setAddOpen(true)}>
                    <Plus className="h-4 w-4" /> Tambah anggota
                  </button>
                ) : (
                  <Link href="/" className="app-btn app-btn-ghost">Kembali ke beranda</Link>
                )
              }
            />
          ) : (
            <section className="app-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold">Daftar anggota tim</h2>
                  <p className="mt-0.5 text-xs text-muted">{rows.length} akun terdaftar</p>
                </div>
                <StatusBadge status={activeChurch?.is_active ? 'aktif' : 'nonaktif'} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Anggota</th>
                      <th className="px-4 py-3 font-semibold">Peran</th>
                      <th className="px-4 py-3 font-semibold">Akses</th>
                      <th className="px-4 py-3 font-semibold">Bergabung</th>
                      {canManage && <th className="px-5 py-3 text-right font-semibold">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((row) => {
                      const isLastOwner =
                        hasAnyRole(row.role, OWNER_ROLES) && activeOwnerCount <= 1;
                      const isSelf = row.user_id === user?.id;
                      return (
                        <tr key={row.user_id} className="hover:bg-surface-muted/60">
                          <td className="px-5 py-3">
                            <span className="block font-semibold text-navy">{row.full_name || '-'}</span>
                            <span className="block text-xs text-muted">{row.email}</span>
                          </td>
                          <td className="px-4 py-3">
                            {canManage ? (
                              <select
                                aria-label={`Peran ${row.full_name || row.email}`}
                                className="app-input max-w-44 py-1.5 text-xs"
                                value={row.role}
                                disabled={busy || isLastOwner}
                                onChange={(event) => void handleRole(row, event.target.value)}
                              >
                                {roleOptions.map((option) => (
                                  <option key={option} value={option}>{roleLabel(option)}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-semibold">
                                {roleLabel(row.role)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3"><StatusBadge status={row.is_active ? 'aktif' : 'nonaktif'} /></td>
                          <td className="px-4 py-3 text-xs text-muted">{formatDate(row.created_at)}</td>
                          {canManage && (
                            <td className="px-5 py-3">
                              <div className="flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  className="app-btn app-btn-ghost px-2.5 py-1.5 text-[11px]"
                                  disabled={busy || (row.is_active && (isSelf || isLastOwner))}
                                  title={
                                    row.is_active && isSelf
                                      ? 'Akun sendiri tidak dapat dinonaktifkan'
                                      : row.is_active && isLastOwner
                                        ? 'Gereja harus memiliki minimal satu owner/pendeta aktif'
                                        : undefined
                                  }
                                  onClick={() => void handleActive(row)}
                                >
                                  {row.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                                <button
                                  type="button"
                                  className="app-btn px-2.5 py-1.5 text-[11px] bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-200"
                                  disabled={busy || isLastOwner}
                                  onClick={() => setRemoveTarget(row)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Hapus
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-line px-5 py-3 text-[11px] text-muted">
                <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
                Menghapus anggota tim hanya mencabut akses akun; data jemaat tidak dihapus. Owner/pendeta
                terakhir dan akun sendiri dilindungi oleh sistem.
              </div>
            </section>
          )}
        </>
      )}

      <Modal open={addOpen} title="Tambah anggota tim" onClose={() => setAddOpen(false)}>
        <form className="space-y-4" onSubmit={handleAdd}>
          <Field
            label="Email akun terdaftar"
            required
            hint="Akun harus sudah terdaftar/masuk ke aplikasi minimal sekali."
          >
            <input
              type="email"
              className="app-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="pengurus@gereja.com"
              required
            />
          </Field>
          <Field label="Peran" required hint="Peran owner hanya dapat diberikan oleh owner/pendeta.">
            <select className="app-input" value={newRole} onChange={(event) => setNewRole(event.target.value)}>
              {roleOptions.map((option) => (
                <option key={option} value={option}>{roleLabel(option)}</option>
              ))}
            </select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="app-btn app-btn-ghost" onClick={() => setAddOpen(false)} disabled={busy}>
              Batal
            </button>
            <button type="submit" className="app-btn app-btn-primary" disabled={busy}>
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Tambah ke tim
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={removeTarget !== null}
        title="Hapus anggota tim?"
        description={`${(removeTarget?.full_name || removeTarget?.email) ?? ''} akan kehilangan akses ke gereja ini. Data jemaat tetap tersimpan.`}
        confirmLabel="Hapus dari tim"
        loading={busy}
        onConfirm={() => void handleRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
