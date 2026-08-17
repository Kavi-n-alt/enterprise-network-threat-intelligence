import { useEffect, useState, useCallback } from 'react';
import { Brain, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, Spinner } from '@/components/ui';
import type { Prediction } from '@/types';

export default function Predictions() {
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    const { data, count, error } = await supabase
      .from('predictions')
      .select('*, threat_event:threat_events(*), model:models(*)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1);
    if (error) console.error(error);
    setPredictions(data ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <PageHeader title="ML Predictions" subtitle={`${total} predictions generated`} actions={
        <button onClick={load} className="btn-secondary"><RefreshCw className="w-4 h-4" /> Refresh</button>
      } />

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
        ) : predictions.length === 0 ? (
          <EmptyState icon={Brain} title="No predictions" message="ML predictions will appear here once models process threat events." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Attack Class</th>
                  <th className="text-left px-4 py-3 font-medium">Confidence</th>
                  <th className="text-left px-4 py-3 font-medium">Anomaly</th>
                  <th className="text-left px-4 py-3 font-medium">Anomaly Score</th>
                  <th className="text-left px-4 py-3 font-medium">Model</th>
                  <th className="text-left px-4 py-3 font-medium">Event Type</th>
                  <th className="text-left px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {predictions.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{p.attack_class}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                          <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${p.confidence * 100}%` }} />
                        </div>
                        <span className="text-xs text-slate-500">{(p.confidence * 100).toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {p.is_anomaly ? <span className="badge bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300">Yes</span> : <span className="badge bg-slate-100 text-slate-500 dark:bg-slate-800">No</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-500 font-mono text-xs">{p.anomaly_score?.toFixed(3) ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{p.model ? `${p.model.name} v${p.model.version}` : '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{p.threat_event?.event_type ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{new Date(p.created_at).toLocaleString()}</td>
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
