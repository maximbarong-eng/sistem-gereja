'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { logAudit } from '@/lib/audit';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useToast } from '@/context/ToastContext';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import {
  CONTENT_DELETER_ROLES,
  CONTENT_MANAGER_ROLES,
  hasAnyRole,
  roleLabel,
} from '@/lib/permissions';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SkeletonTable,
  StatusBadge,
} from '@/components/ui';
import { downloadTablePdf } from '@/lib/pdf';
import { downloadXlsx } from '@/lib/excel';
import type { Family, Member } from '@/lib/types';

type FamilyValues = {
  family_name: string;
  family_card_number: string;
  head_member_id: string;
  head_of_family_name: string;
  region_rayon: string;
  address: string;
  phone: string;
  notes: string;
};

function emptyValues(): FamilyValues {
  return {
    family_name: '',
    family_card_number: '',
    head_member_id: '',
    head_of_family_name: '',
    region_rayon: '',
    address: '',
    phone: '',
    notes: '',
  };
}

function valuesFromFamily(row: Family): FamilyValues {
  return {
    family_name: row.family_name ?? '',
    family_card_number: row.family_card_number ?? '',
    head_member_id: row.head_member_id ?? '',
    head_of_family_name: row.head_of_family_name ?? '',
    region_rayon: row.region_rayon ?? '',
    address: row.address ?? '',
    phone: row.phone ?? '',
    notes: row.notes ?? '',
  };
}

function FamilyForm({
  editing,
  members,
  onSave,
  onSaved,
  onCancel,
}: {
  editing: Family | null;
  members: Member[];
  onSave: (values: FamilyValues) => Promise<boolean>;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<FamilyValues>(() =>
    editing ? valuesFromFamily(editing) : emptyValues(),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function setField<K extends keyof FamilyValues>(key: K, value: FamilyValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!values.family_name.trim()) {
      setError('Nama keluarga wajib diisi.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await onSave(values);
      if (saved) await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan data keluarga.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="app-card space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 className="text-base font-bold">
            {editing ? `Edit keluarga: ${editing.family_name}` : 'Tambah keluarga baru'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Kepala keluarga dapat dipilih dari data jemaat yang sudah terdaftar.
          </p>
        </div>
        {editing && (
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>
            <X className="h-4 w-4" /> Batal edit
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Nama keluarga" required>
          <input
            className="app-input"
            value={values.family_name}
            placeholder="Contoh: Keluarga Bpk. Yohanes"
            required
            onChange={(event) => setField('family_name', event.target.value)}
          />
        </Field>
        <Field label="Nomor kartu keluarga">
          <input
            className="app-input"
            value={values.family_card_number}
            placeholder="16 digit nomor KK"
            onChange={(event) => setField('family_card_number', event.target.value)}
          />
        </Field>
        <Field label="Kepala keluarga (dari jemaat)">
          <select
            className="app-input"
            value={values.head_member_id}
            onChange={(event) => {
              const memberId = event.target.value;
              const member = members.find((item) => item.id === memberId);
              setValues((current) => ({
                ...current,
                head_member_id: memberId,
                head_of_family_name: member ? member.full_name : current.head_of_family_name,
              }));
            }}
          >
            <option value="">-- Pilih jemaat --</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.full_name}{member.member_number ? ` · ${member.member_number}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nama kepala keluarga" hint="Diisi otomatis saat memilih jemaat, atau ketik manual.">
          <input
            className="app-input"
            value={values.head_of_family_name}
            placeholder="Nama kepala keluarga"
            onChange={(event) => setField('head_of_family_name', event.target.value)}
          />
        </Field>
        <Field label="Rayon / wilayah">
          <input
            className="app-input"
            value={values.region_rayon}
            placeholder="Contoh: Rayon Timur"
            onChange={(event) => setField('region_rayon', event.target.value)}
          />
        </Field>
        <Field label="Telepon">
          <input
            className="app-input"
            value={values.phone}
            placeholder="08xxxxxxxxxx"
            onChange={(event) => setField('phone', event.target.value)}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Alamat">
            <textarea
              className="app-input min-h-20"
              rows={3}
              value={values.address}
              onChange={(event) => setField('address', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Catatan">
          <textarea
            className="app-input min-h-20"
            rows={3}
            value={values.notes}
            onChange={(event) => setField('notes', event.target.value)}
          />
        </Field>
      </div>

      {error && <p className="text-sm font-medium text-rose-600 dark:text-rose-300">{error}</p>}

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button type="submit" className="app-btn app-btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {editing ? 'Simpan perubahan' : 'Simpan keluarga'}
        </button>
        {editing && (
          <button type="button" className="app-btn app-btn-ghost" onClick={onCancel}>Batal</button>
        )}
      </div>
    </form>
  );
}

export default function FamiliesPage() {
  const { activeChurch, activeChurchId } = useChurch();
  const { role } = useChurchMembership();
  const toast = useToast();
  const { rows, loading, error, reload } = useTenantRecords<Family>('families');
  const { rows: memberRows, reload: reloadMembers } = useTenantRecords<Member>('members');

  const [editing, setEditing] = useState<Family | null>(null);
  const [search, setSearch] = useState('');
  const [rayonFilter, setRayonFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Family | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [memberTarget, setMemberTarget] = useState<Family | null>(null);
  const [assigning, setAssigning] = useState('');

  const canManage = hasAnyRole(role, CONTENT_MANAGER_ROLES);
  const canDelete = hasAnyRole(role, CONTENT_DELETER_ROLES);

  const liveFamilies = useMemo(() => rows.filter((row) => !row.deleted_at), [rows]);
  const liveMembers = useMemo(() => memberRows.filter((row) => !row.deleted_at), [memberRows]);
  const rayonOptions = useMemo(
    () =>
      Array.from(
        new Set(
          liveFamilies
            .map((family) => family.region_rayon)
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [liveFamilies],
  );

  const membersByFamily = useMemo(() => {
    const map = new Map<string, Member[]>();
    for (const member of liveMembers) {
      if (!member.family_id) continue;
      const list = map.get(member.family_id) ?? [];
      list.push(member);
      map.set(member.family_id, list);
    }
    return map;
  }, [liveMembers]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return liveFamilies.filter((family) => {
      if (
        query &&
        ![family.family_name, family.family_card_number, family.head_of_family_name, family.phone, family.address]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(query))
      ) {
        return false;
      }
      if (rayonFilter && family.region_rayon !== rayonFilter) return false;
      return true;
    });
  }, [liveFamilies, search, rayonFilter]);

  const availableMembers = useMemo(
    () => liveMembers.filter((member) => !member.family_id || member.family_id === memberTarget?.id),
    [liveMembers, memberTarget],
  );
  const targetMembers = memberTarget ? (membersByFamily.get(memberTarget.id) ?? []) : [];

  async function handleSave(values: FamilyValues) {
    if (!activeChurchId) {
      toast.error('Pilih gereja aktif terlebih dahulu.');
      return false;
    }
    const nullable = (value: string) => value.trim() || null;
    const payload = {
      family_name: values.family_name.trim(),
      family_card_number: nullable(values.family_card_number),
      head_member_id: values.head_member_id || null,
      head_of_family_name: nullable(values.head_of_family_name),
      region_rayon: nullable(values.region_rayon),
      address: nullable(values.address),
      phone: nullable(values.phone),
      notes: nullable(values.notes),
    };

    if (editing) {
      const { error: updateError } = await supabase
        .from('families')
        .update(payload)
        .eq('id', editing.id)
        .eq('church_id', activeChurchId);
      if (updateError) {
        toast.error(updateError.message);
        return false;
      }
    } else {
      const { error: insertError } = await supabase
        .from('families')
        .insert({ ...payload, church_id: activeChurchId });
      if (insertError) {
        toast.error(insertError.message);
        return false;
      }
    }

    void logAudit(
      activeChurchId,
      editing ? 'keluarga.diubah' : 'keluarga.ditambah',
      'family',
      editing?.id ?? null,
      { family_name: payload.family_name, family_card_number: payload.family_card_number },
    );
    toast.success(editing ? 'Data keluarga diperbarui.' : 'Keluarga berhasil ditambahkan.');
    return true;
  }

  async function handleSaved() {
    setEditing(null);
    await reload();
  }

  async function handleDelete() {
    if (!deleteTarget || !activeChurchId) return;
    setDeleting(true);
    const { error: updateError } = await supabase
      .from('families')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deleteTarget.id)
      .eq('church_id', activeChurchId);
    setDeleting(false);

    if (updateError) {
      toast.error(updateError.message);
      return;
    }

    void logAudit(activeChurchId, 'keluarga.dihapus', 'family', deleteTarget.id, {
      family_name: deleteTarget.family_name,
    });
    toast.success('Keluarga dihapus (arsip lunak).');
    setDeleteTarget(null);
    if (memberTarget?.id === deleteTarget.id) setMemberTarget(null);
    await reload();
  }

  async function handleAssignMember(memberId: string, familyId: string | null) {
    if (!activeChurchId || !memberId) return;
    const { error: updateError } = await supabase
      .from('members')
      .update({ family_id: familyId })
      .eq('id', memberId)
      .eq('church_id', activeChurchId);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    void logAudit(activeChurchId, familyId ? 'jemaat.masuk_keluarga' : 'jemaat.keluar_keluarga', 'member', memberId, {
      family_id: familyId,
    });
    toast.success(familyId ? 'Anggota ditambahkan ke keluarga.' : 'Anggota dikeluarkan dari keluarga.');
    setAssigning('');
    await reloadMembers();
  }

  function handleExportXlsx() {
    downloadXlsx(`keluarga-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Keluarga',
        rows: filteredRows.map((family) => ({
          'Nama keluarga': family.family_name,
          'No. KK': family.family_card_number ?? '',
          'Kepala keluarga': family.head_of_family_name ?? '',
          Rayon: family.region_rayon ?? '',
          Alamat: family.address ?? '',
          Telepon: family.phone ?? '',
          'Jumlah anggota': membersByFamily.get(family.id)?.length ?? 0,
          Catatan: family.notes ?? '',
        })),
      },
      {
        name: 'Anggota per keluarga',
        rows: filteredRows.flatMap((family) =>
          (membersByFamily.get(family.id) ?? []).map((member) => ({
            Keluarga: family.family_name,
            'No. Induk': member.member_number ?? '',
            Nama: member.full_name,
            Telepon: member.phone ?? '',
            Status: member.membership_status,
          })),
        ),
      },
    ]);
    toast.success(`${filteredRows.length} keluarga diekspor ke Excel.`);
  }

  function handleExportPdf() {
    downloadTablePdf(
      `keluarga-${activeChurch?.slug ?? 'gereja'}.pdf`,
      'Data Keluarga Jemaat',
      ['Nama keluarga', 'No. KK', 'Kepala keluarga', 'Rayon', 'Telepon', 'Anggota'],
      filteredRows.map((family) => [
        family.family_name,
        family.family_card_number ?? '-',
        family.head_of_family_name ?? '-',
        family.region_rayon ?? '-',
        family.phone ?? '-',
        String(membersByFamily.get(family.id)?.length ?? 0),
      ]),
      `${activeChurch?.name ?? 'Gereja'} · ${filteredRows.length} keluarga`,
    );
    toast.success('Data keluarga diekspor ke PDF.');
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Keluarga Jemaat"
          description={`Data kartu keluarga, kepala keluarga, dan anggota${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
          actions={
            <>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportXlsx}>
                <FileSpreadsheet className="h-4 w-4" /> Excel
              </button>
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExportPdf}>
                <FileText className="h-4 w-4" /> PDF
              </button>
            </>
          }
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>Role Anda: <strong className="text-navy">{role ? roleLabel(role) : '-'}</strong></span>
          <span aria-hidden="true">·</span>
          <span>{canManage ? 'Dapat mengelola data keluarga' : 'Hanya dapat melihat data keluarga'}</span>
        </div>

        {error && (
          <div className="app-card border-rose-200 p-4 text-sm text-rose-600 dark:border-rose-900">{error}</div>
        )}

        {canManage && (
          <FamilyForm
            key={editing?.id ?? 'new'}
            editing={editing}
            members={liveMembers}
            onSave={handleSave}
            onSaved={handleSaved}
            onCancel={() => setEditing(null)}
          />
        )}

        <section className="app-card space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <Field label="Cari keluarga">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    className="app-input pl-9"
                    value={search}
                    placeholder="Nama, no. KK, kepala keluarga, atau telepon"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
              </Field>
            </div>
            <Field label="Rayon">
              <select className="app-input" value={rayonFilter} onChange={(event) => setRayonFilter(event.target.value)}>
                <option value="">Semua rayon</option>
                {rayonOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </Field>
            <span className="ml-auto pb-2 text-xs text-muted">
              {filteredRows.length} dari {liveFamilies.length} keluarga
            </span>
          </div>

          {loading ? (
            <SkeletonTable rows={6} />
          ) : filteredRows.length === 0 ? (
            <EmptyState title="Belum ada keluarga" description="Tambahkan keluarga atau ubah filter pencarian." icon={Users} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-surface-muted text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-3 font-semibold">Nama keluarga</th>
                    <th className="px-3 py-3 font-semibold">No. KK</th>
                    <th className="px-3 py-3 font-semibold">Kepala keluarga</th>
                    <th className="px-3 py-3 font-semibold">Rayon</th>
                    <th className="px-3 py-3 font-semibold">Telepon</th>
                    <th className="px-3 py-3 font-semibold">Anggota</th>
                    <th className="px-3 py-3 font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-surface">
                  {filteredRows.map((family) => {
                    const count = membersByFamily.get(family.id)?.length ?? 0;
                    return (
                      <tr key={family.id} className="hover:bg-surface-muted/60">
                        <td className="px-3 py-2.5 font-semibold text-navy">
                          {family.family_name}
                          {family.address && <span className="block text-[11px] font-normal text-muted">{family.address}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-muted">{family.family_card_number ?? '-'}</td>
                        <td className="px-3 py-2.5 text-muted">{family.head_of_family_name ?? '-'}</td>
                        <td className="px-3 py-2.5 text-muted">{family.region_rayon ?? '-'}</td>
                        <td className="px-3 py-2.5 text-muted">{family.phone ?? '-'}</td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-1 text-xs font-medium text-navy hover:opacity-80"
                            onClick={() => setMemberTarget(family)}
                          >
                            <Users className="h-3 w-3" /> {count} anggota
                          </button>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                              onClick={() => setMemberTarget(family)}
                            >
                              Lihat anggota
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                                onClick={() => setEditing(family)}
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                className="app-btn app-btn-ghost px-2 py-1 text-[11px] text-rose-600"
                                onClick={() => setDeleteTarget(family)}
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Hapus
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus keluarga?"
        description={`Data ${deleteTarget?.family_name ?? ''} akan diarsipkan (soft delete). Anggota tidak ikut terhapus.`}
        confirmLabel="Hapus keluarga"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(memberTarget)}
        title={`Anggota keluarga: ${memberTarget?.family_name ?? ''}`}
        onClose={() => setMemberTarget(null)}
        wide
      >
        <div className="space-y-4">
          {memberTarget && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>No. KK: <strong className="text-navy">{memberTarget.family_card_number ?? '-'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Kepala: <strong className="text-navy">{memberTarget.head_of_family_name ?? '-'}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Rayon: <strong className="text-navy">{memberTarget.region_rayon ?? '-'}</strong></span>
            </div>
          )}

          {targetMembers.length === 0 ? (
            <EmptyState title="Belum ada anggota" description="Tambahkan jemaat ke keluarga ini." icon={Users} />
          ) : (
            <ul className="space-y-2">
              {targetMembers.map((member) => (
                <li key={member.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-muted text-xs font-bold text-muted">
                    {member.full_name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-navy">{member.full_name}</p>
                    <p className="text-[11px] text-muted">
                      {member.member_number ?? 'Tanpa no. induk'} · {member.phone ?? 'Tanpa telepon'}
                    </p>
                  </div>
                  <StatusBadge status={member.membership_status} />
                  {canManage && (
                    <button
                      type="button"
                      className="app-btn app-btn-ghost px-2 py-1 text-[11px]"
                      onClick={() => void handleAssignMember(member.id, null)}
                    >
                      <X className="h-3.5 w-3.5" /> Keluarkan
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canManage && memberTarget && (
            <div className="flex flex-wrap items-end gap-2 border-t border-line pt-4">
              <div className="min-w-56 flex-1">
                <Field label="Tambahkan jemaat ke keluarga ini">
                  <select
                    className="app-input"
                    value={assigning}
                    onChange={(event) => setAssigning(event.target.value)}
                  >
                    <option value="">-- Pilih jemaat --</option>
                    {availableMembers.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.full_name}{member.member_number ? ` · ${member.member_number}` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <button
                type="button"
                className="app-btn app-btn-primary"
                disabled={!assigning}
                onClick={() => void handleAssignMember(assigning, memberTarget.id)}
              >
                <UserPlus className="h-4 w-4" /> Tambahkan
              </button>
            </div>
          )}
        </div>
      </Modal>
    </main>
  );
}
