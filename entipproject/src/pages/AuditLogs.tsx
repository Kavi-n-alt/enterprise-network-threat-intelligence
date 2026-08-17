import { useEffect, useState, useCallback } from 'react';
import { ScrollText, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, Spinner } from '@/components/ui';
import type { AuditLog } from '@/types';

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const pageSize = 25;

  const load = useCallback(async () => {
    setLoading(true);
    const { data, count, error } = await supabase
      .from('audit_logs')
      .select('*, user:profiles(*)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);
    if (error) console.error(error);
    setLogs(data ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <PageHeader title="Audit Logs" subtitle={`${total} entries — immutable activity trail`} actions={
        <button onClick={load} className="btn-secondary"><RefreshCw className="w-4 h-4" /> Refresh</button>
      } />

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
        ) : logs.length === 0 ? (
          <EmptyState icon={ScrollText} title="No audit logs" message="User actions will be recorded here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Action</th>
                  <th className="text-left px-4 py-3 font-medium">User</th>
                  <th className="text-left px-4 py-3 font-medium">Resource</th>
                  <th className="text-left px-4 py-3 font-medium">IP</th>
                  <th className="text-left px-4 py-3 font-medium">Details</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 dark:text-white">{l.action}</td>
                    <td className="px-4 py-3 text-slate-500">{l.user?.full_name ?? l.user?.email ?? 'system'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{(l.entity_type ?? l.resource_type) ?? '—'}{(l.entity_id ?? l.resource_id) ? `:${(l.entity_id ?? l.resource_id).slice(0, 8)}` : ''}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{l.ip_address ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">{l.details ? JSON.stringify(l.details) : '—'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-sm">
            <span className="text-slate-500">Page {page + 1} of {totalPages}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="btn-secondary !py-1.5">Previous</button>
              <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1} className="btn-secondary !py-1.5">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
