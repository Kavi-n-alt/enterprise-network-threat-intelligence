import { useEffect, useState, useCallback } from 'react';
import { Bell, RefreshCw, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, SeverityBadge, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import type { Alert, Profile } from '@/types';

const STATUSES = ['open', 'acknowledged', 'resolved', 'dismissed'] as const;
const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;

export default function Alerts() {
  const { profile } = useAuth();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [sevFilter, setSevFilter] = useState('');
  const [assignees, setAssignees] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Alert | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from('alerts').select('*, assignee:profiles(*)').order('created_at', { ascending: false });
    if (statusFilter) q = q.eq('status', statusFilter);
    if (sevFilter) q = q.eq('severity', sevFilter);
    const { data, error } = await q;
    if (error) console.error(error);
    setAlerts(data ?? []);
    setLoading(false);
  }, [statusFilter, sevFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    supabase.from('profiles').select('*').then(({ data }) => setAssignees((data ?? []) as Profile[]));
  }, []);

  const updateAlert = async (id: string, patch: Partial<Alert>) => {
    await supabase.from('alerts').update(patch).eq('id', id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    if (selected?.id === id) setSelected({ ...selected, ...patch });

    // Insert audit log entry with underscore: user_id
    const {error: auditErr } = await supabase.from('audit_logs').insert([
      {
        user_id: profile?.id ?? null,
        action: 'ALERT_UPDATED',
        resource_type: 'alerts',
        resource_id: id,
        details: patch,
        created_at: new Date().toISOString(),
      },
    ]);
    if(auditErr){
      console.error('Alert Audit Log Failed:',auditErr);
    }
  };

  return (
    <div>
      <PageHeader title="Alerts" subtitle="Manage and triage security alerts" actions={
        <button onClick={load} className="btn-secondary"><RefreshCw className="w-4 h-4" /> Refresh</button>
      } />

      <div className="card p-4 mb-4 flex flex-col sm:flex-row gap-3">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input !w-auto">
          <option value="">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value)} className="input !w-auto">
          <option value="">All Severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {(statusFilter || sevFilter) && (
          <button onClick={() => { setStatusFilter(''); setSevFilter(''); }} className="btn-ghost"><X className="w-4 h-4" /> Clear</button>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
        ) : alerts.length === 0 ? (
          <EmptyState icon={Bell} title="No alerts" message="No alerts match your filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Title</th>
                  <th className="text-left px-4 py-3 font-medium">Severity</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Assignee</th>
                  <th className="text-left px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {alerts.map((a) => (
                  <tr key={a.id} onClick={() => setSelected(a)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{a.title}</td>
                    <td className="px-4 py-3"><SeverityBadge severity={a.severity} /></td>
                    <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                    <td className="px-4 py-3 text-slate-500">{a.assignee?.full_name ?? a.assignee?.email ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(a.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setSelected(null)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 shadow-xl overflow-y-auto animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Alert Detail</h2>
              <button onClick={() => setSelected(null)} className="btn-ghost !p-2"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex gap-2"><SeverityBadge severity={selected.severity} /><StatusBadge status={selected.status} /></div>
              <div><label className="text-xs font-medium text-slate-500">Title</label><p className="text-sm text-slate-900 dark:text-white">{selected.title}</p></div>
              {selected.message && <div><label className="text-xs font-medium text-slate-500">Message</label><p className="text-sm text-slate-900 dark:text-white">{selected.message}</p></div>}
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">Status</label>
                <select value={selected.status} onChange={(e) => updateAlert(selected.id, { status: e.target.value as Alert['status'] })} className="input">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">Assignee</label>
                <select
                  value={selected.assigned_to ?? ''}
                  onChange={(e) => updateAlert(selected.id, { assigned_to: e.target.value || null })}
                  className="input"
                >
                  <option value="">Unassigned</option>
                  {assignees.map((p) => <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
