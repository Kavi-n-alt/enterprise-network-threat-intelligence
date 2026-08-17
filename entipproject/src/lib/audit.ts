import { supabase } from '@/lib/supabase';

export async function logAuditEvent({
  action,
  entityType,
  entityId,
  details,
  userId,
}: {
  action: string;
  entityType?: string;
  entityId?: string;
  details?: Record<string, any> | string;
  userId?: string;
}) {
  try {
    await supabase.from('audit_logs').insert([
      {
        user_id: userId ?? null,
        action,
        entity_type: entityType ?? 'system',
        entity_id: entityId ?? null,
        details: typeof details === 'object' ? details : { message: details },
        created_at: new Date().toISOString(),
      },
    ]);
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}