import { useEffect, useState, useCallback } from 'react';
import { Search, Filter, ShieldAlert, X, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, SeverityBadge, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import type { ThreatEvent, Prediction } from '@/types';

const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
const STATUSES = ['new', 'investigating', 'resolved', 'false_positive'] as const;

export default function ThreatEvents() {
  const [events, setEvents] = useState<ThreatEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<ThreatEvent | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [predLoading, setPredLoading] = useState(false);
  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    let query = supabase.from('threat_events').select('*', { count: 'exact' });
    if (severityFilter) query = query.eq('severity', severityFilter);
    if (statusFilter) query = query.eq('status', statusFilter);
    if (search) query = query.or(`event_type.ilike.%${search}%,description.ilike.%${search}%,source_ip.eq.${search}`);
    query = query.order('detected_at', { ascending: false }).range(page * pageSize, (page + 1) * pageSize - 1);
    const { data, count, error } = await query;
    if (error) console.error(error);
    setEvents(data ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [severityFilter, statusFilter, search, page]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (event: ThreatEvent) => {
    setSelected(event);
    setPredLoading(true);
    const { data } = await supabase
      .from('predictions')
      .select('*, model:models(*)')
      .eq('threat_event_id', event.id)
      .order('created_at', { ascending: false });
    setPredictions(data ?? []);
    setPredLoading(false);
  };

  const updateStatus = async (id: string, status: string) => {
    await supabase.from('threat_events').update({ status }).eq('id', id);
    setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, status: status as ThreatEvent['status'] } : e)));
    if (selected?.id === id) setSelected({ ...selected, status: status as ThreatEvent['status'] });
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <PageHeader title="Threat Events" subtitle={`${total} events detected`} actions={
        <button onClick={load} className="btn-secondary"><RefreshCw className="w-4 h-4" /> Refresh</button>
      } />

      {/* Filters */}
      <div className="card p-4 mb-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by type, description, or IP…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              className="input pl-10"
            />
          </div>
          <div className="flex gap-3">
            <select value={severityFilter} onChange={(e) => { setSeverityFilter(e.target.value); setPage(0); }} className="input !w-auto">
              <option value="">All Severities</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} className="input !w-auto">
              <option value="">All Statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
            {(severityFilter || statusFilter || search) && (
              <button onClick={() => { setSeverityFilter(''); setStatusFilter(''); setSearch(''); setPage(0); }} className="btn-ghost">
                <X className="w-4 h-4" /> Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
        ) : events.length === 0 ? (
          <EmptyState icon={ShieldAlert} title="No threat events" message="No events match your filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Type</th>
                  <th className="text-left px-4 py-3 font-medium">Source → Destination</th>
                  <th className="text-left px-4 py-3 font-medium">Protocol</th>
                  <th className="text-left px-4 py-3 font-medium">Severity</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Detected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {events.map((e) => (
                  <tr key={e.id} onClick={() => openDetail(e)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{e.event_type}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{e.source_ip ?? '—'} → {e.destination_ip ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{e.protocol ?? '—'}</td>
                    <td className="px-4 py-3"><SeverityBadge severity={e.severity} /></td>
                    <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(e.detected_at).toLocaleString()}</td>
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

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setSelected(null)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 shadow-xl overflow-y-auto animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Threat Event Detail</h2>
              <button onClick={() => setSelected(null)} className="btn-ghost !p-2"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={selected.severity} />
                <StatusBadge status={selected.status} />
              </div>
              <Field label="Event Type" value={selected.event_type} />
              <div className="grid grid-cols-2 gap-4">
                <Field label="Source IP" value={selected.source_ip ?? '—'} mono />
                <Field label="Destination IP" value={selected.destination_ip ?? '—'} mono />
                <Field label="Source Port" value={selected.source_port?.toString() ?? '—'} mono />
                <Field label="Destination Port" value={selected.destination_port?.toString() ?? '—'} mono />
                <Field label="Protocol" value={selected.protocol ?? '—'} />
                <Field label="Detected At" value={new Date(selected.detected_at).toLocaleString()} />
              </div>
              {selected.description && <Field label="Description" value={selected.description} />}

              {/* Status update */}
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">Update Status</label>
                <select
                  value={selected.status}
                  onChange={(e) => updateStatus(selected.id, e.target.value)}
                  className="input"
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </select>
              </div>

              {/* Features */}
              {selected.features && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1.5">ML Features</label>
                  <pre className="rounded-lg bg-slate-900 text-slate-300 p-3 text-xs overflow-x-auto font-mono">{JSON.stringify(selected.features, null, 2)}</pre>
                </div>
              )}

              {/* Predictions */}
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">ML Predictions</label>
                {predLoading ? (
                  <div className="flex justify-center py-4"><Spinner /></div>
                ) : predictions.length === 0 ? (
                  <p className="text-sm text-slate-500">No predictions for this event.</p>
                ) : (
                  <div className="space-y-2">
                    {predictions.map((p) => (
                      <div key={p.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-slate-900 dark:text-white">{p.attack_class}</span>
                          <div className="flex items-center gap-2">
                            {p.is_anomaly && <span className="badge bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300">Anomaly</span>}
                            <span className="text-xs text-slate-500">{(p.confidence * 100).toFixed(1)}%</span>
                          </div>
                        </div>
                        {p.model && <div className="text-xs text-slate-500 mt-1">{p.model.name} v{p.model.version}</div>}
                        {p.shap_values && (
                          <div className="mt-2">
                            <div className="text-xs text-slate-500 mb-1">SHAP (top features)</div>
                            <div className="space-y-1">
                              {Object.entries(p.shap_values).slice(0, 5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, v]) => (
                                <div key={k} className="flex items-center gap-2 text-xs">
                                  <span className="text-slate-500 w-32 truncate">{k}</span>
                                  <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                                    <div className={`h-1.5 rounded-full ${v >= 0 ? 'bg-primary-500' : 'bg-error-500'}`} style={{ width: `${Math.min(100, Math.abs(v) * 50)}%` }} />
                                  </div>
                                  <span className="text-slate-400 font-mono w-12 text-right">{v.toFixed(3)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-500 mb-1">{label}</label>
      <div className={`text-sm text-slate-900 dark:text-white ${mono ? 'font-mono' : ''}`}>{value}</div>
    </div>
  );
}
