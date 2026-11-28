'use client';

import { useMemo, useState } from 'react';
import { ClipboardList, Download, LockKeyhole } from 'lucide-react';
import { useChurch } from '@/context/ChurchContext';
import { useChurchMembership } from '@/hooks/useChurchMembership';
import { useTenantRecords } from '@/hooks/useTenantRecords';
import { Card, EmptyState, Modal, PageHeader, SkeletonTable } from '@/components/ui';
import { AUDIT_VIEWER_ROLES, hasAnyRole } from '@/lib/permissions';
import { downloadXlsx } from '@/lib/excel';
import { formatDateTime } from '@/lib/format';
import type { AuditLog } from '@/lib/types';

type AuditLogRecord = AuditLog & {
  old_data?: unknown;
  new_data?: unknown;
  entity_name?: string | null;
};

function jsonText(value: unknown) {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export default function AktivitasPage() {
  const { activeChurch } = useChurch();
  const { role, loading: membershipLoading } = useChurchMembership();
  const canView = hasAnyRole(role, AUDIT_VIEWER_ROLES);
  const { rows, loading, error } = useTenantRecords<AuditLogRecord>('audit_logs', '*', canView);

  const [actionFilter, setActionFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [detail, setDetail] = useState<AuditLogRecord | null>(null);

  const actionOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.action).filter(Boolean))).sort(),
    [rows],
  );
  const entityOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.entity_type).filter(Boolean))).sort(),
    [rows],
  );

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (actionFilter && row.action !== actionFilter) return false;
      if (entityFilter && row.entity_type !== entityFilter) return false;
      const date = row.created_at?.slice(0, 10) ?? '';
      if (dateFrom && date < dateFrom) return false;
      if (dateTo && date > dateTo) return false;
      return true;
    });
  }, [rows, actionFilter, entityFilter, dateFrom, dateTo]);

  function handleExport() {
    downloadXlsx(`aktivitas-${activeChurch?.slug ?? 'gereja'}.xlsx`, [
      {
        name: 'Audit Log',
        rows: filteredRows.map((row) => ({
          Waktu: formatDateTime(row.created_at),
          Aksi: row.action,
          'Jenis data': row.entity_type,
          'ID data': row.entity_id ?? '',
          Pelaku: row.actor_id ?? 'Sistem',
          Detail: jsonText(row.details),
          'Data lama': jsonText(row.old_data),
          'Data baru': jsonText(row.new_data),
        })),
      },
    ]);
  }

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageHeader
          title="Audit Aktivitas"
          description={`Jejak perubahan data${activeChurch ? ` di ${activeChurch.name}` : ''}.`}
          actions={
            canView ? (
              <button type="button" className="app-btn app-btn-ghost" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> Ekspor Excel
              </button>
            ) : undefined
          }
        />

        {membershipLoading || (canView && loading) ? (
          <SkeletonTable rows={8} />
        ) : !canView ? (
          <Card title="Akses ditolak">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-amber-50 p-2.5 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300">
                <LockKeyhole className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-medium">Hanya owner dan admin gereja yang dapat melihat log aktivitas.</p>
                <p className="mt-1 text-sm text-muted">
                  Role Anda: <strong>{role ?? 'tidak diketahui'}</strong>. Hubungi owner/pendeta/pengurus jika memerlukan akses audit.
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <Card
            title="Riwayat perubahan"
            description={`${filteredRows.length} dari ${rows.length} entri audit.`}
          >
            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-600 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                Gagal memuat log: {error}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="app-label">Aksi</label>
                <select className="app-input" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)}>
                  <option value="">Semua aksi</option>
                  {actionOptions.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="app-label">Jenis data</label>
                <select className="app-input" value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)}>
                  <option value="">Semua jenis data</option>
                  {entityOptions.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="app-label">Dari tanggal</label>
                <input type="date" className="app-input" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
              </div>
              <div>
                <label className="app-label">Sampai tanggal</label>
                <input type="date" className="app-input" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              {filteredRows.length === 0 ? (
                <EmptyState
                  title="Tidak ada aktivitas"
                  description="Belum ada entri audit yang cocok dengan filter yang dipilih."
                  icon={ClipboardList}
                />
              ) : (
                <table className="w-full min-w-[860px] text-left text-sm">
                  <thead className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-3 py-3 font-semibold">Waktu</th>
                      <th className="px-3 py-3 font-semibold">Aksi</th>
                      <th className="px-3 py-3 font-semibold">Jenis data</th>
                      <th className="px-3 py-3 font-semibold">ID data</th>
                      <th className="px-3 py-3 font-semibold">Pelaku</th>
                      <th className="px-3 py-3 font-semibold">Keterangan</th>
                      <th className="px-3 py-3 font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredRows.map((row) => {
                      const details = row.details && Object.keys(row.details).length > 0
                        ? Object.entries(row.details)
                            .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`)
                            .join(', ')
                        : '-';
                      return (
                        <tr key={row.id} className="hover:bg-surface-muted/60">
                          <td className="whitespace-nowrap px-3 py-3 text-muted">{formatDateTime(row.created_at)}</td>
                          <td className="px-3 py-3">
                            <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
                              {row.action}
                            </span>
                          </td>
                          <td className="px-3 py-3">{row.entity_type}</td>
                          <td className="px-3 py-3 font-mono text-xs">{row.entity_id?.slice(0, 8) ?? '-'}</td>
                          <td className="px-3 py-3 font-mono text-xs">{row.actor_id?.slice(0, 8) ?? 'Sistem'}</td>
                          <td className="max-w-xs truncate px-3 py-3 text-muted" title={details}>{details}</td>
                          <td className="px-3 py-3">
                            <button type="button" className="app-btn app-btn-ghost" onClick={() => setDetail(row)}>
                              Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        )}
      </div>

      <Modal open={Boolean(detail)} title="Detail aktivitas" onClose={() => setDetail(null)} wide>
        {detail && (
          <div className="space-y-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="app-label">Waktu</dt>
                <dd>{formatDateTime(detail.created_at)}</dd>
              </div>
              <div>
                <dt className="app-label">Pelaku</dt>
                <dd className="font-mono text-xs">{detail.actor_id ?? 'Sistem'}</dd>
              </div>
              <div>
                <dt className="app-label">Aksi</dt>
                <dd>{detail.action}</dd>
              </div>
              <div>
                <dt className="app-label">Jenis data</dt>
                <dd>{detail.entity_type}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="app-label">ID data</dt>
                <dd className="break-all font-mono text-xs">{detail.entity_id ?? '-'}</dd>
              </div>
            </dl>

            {[
              { title: 'Detail', value: detail.details },
              { title: 'Data lama', value: detail.old_data },
              { title: 'Data baru', value: detail.new_data },
            ].map((section) => (
              <div key={section.title}>
                <p className="app-label">{section.title}</p>
                <pre className="max-h-72 overflow-auto rounded-xl border border-line bg-surface-muted/50 p-4 text-xs leading-relaxed">
                  {jsonText(section.value)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </main>
  );
}
