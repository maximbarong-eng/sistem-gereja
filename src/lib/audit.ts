import { supabase } from '@/lib/supabase';

export type AuditDetailValue = string | number | boolean | null | undefined;

/**
 * Tulis jejak aktivitas. Gagal menulis audit tidak boleh menggagalkan aksi
 * utama, jadi error hanya dicatat di konsol.
 */
export async function logAudit(
  churchId: string | null | undefined,
  action: string,
  entityType: string,
  entityId?: string | null,
  details?: Record<string, AuditDetailValue>,
) {
  if (!churchId) return;

  const safeDetails = Object.fromEntries(
    Object.entries(details ?? {}).map(([key, value]) => [key, value ?? null]),
  );

  const { error } = await supabase.rpc('log_audit', {
    p_church_id: churchId,
    p_action: action,
    p_entity_type: entityType,
    p_entity_id: entityId ?? null,
    p_details: safeDetails,
  });

  if (error) {
    console.warn('Gagal menulis audit log:', error.message);
  }
}
