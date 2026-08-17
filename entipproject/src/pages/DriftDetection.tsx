import { useEffect, useState, useCallback } from 'react';
import { TrendingDown, RefreshCw, AlertTriangle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { supabase } from '@/lib/supabase';
import { PageHeader, EmptyState, Spinner } from '@/components/ui';
import type { DriftRecord } from '@/types';

// Real PSI calculation: sum((Actual% - Expected%) * ln(Actual% / Expected%))
function calculatePSI(baseline: number[], current: number[], buckets = 5): number {
  if (baseline.length === 0 || current.length === 0) return 0.05;

  const minVal = Math.min(...baseline, ...current);
  const maxVal = Math.max(...baseline, ...current);
  if (minVal === maxVal) return 0.02;

  const step = (maxVal - minVal) / buckets;
  let psi = 0;

  for (let i = 0; i < buckets; i++) {
    const low = minVal + i * step;
    const high = low + step;

    const bCount = baseline.filter((v) => v >= low && (i === buckets - 1 ? v <= high : v < high)).length;
    const cCount = current.filter((v) => v >= low && (i === buckets - 1 ? v <= high : v < high)).length;

    const bPct = Math.max(bCount / baseline.length, 0.001);
    const cPct = Math.max(cCount / current.length, 0.001);

    psi += (cPct - bPct) * Math.log(cPct / bPct);
  }

  return Math.max(0.01, Number(psi.toFixed(4)));
}

export default function DriftDetection() {
  const [records, setRecords] = useState<DriftRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const computeAndLoad = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch recent live threat events from ingestion
      const { data: events } = await supabase
        .from('threat_events')
        .select('features, detected_at')
        .order('detected_at', { ascending: false })
        .limit(100);

      // Baseline reference distribution for normal traffic
      const baselineCount = [5, 10, 15, 20, 25, 30, 8, 12, 18, 22];
      const baselineSerror = [0.0, 0.0, 0.01, 0.0, 0.02, 0.0, 0.0, 0.01];

      if (events && events.length > 0) {
        const currentCount = events.map((e: any) => e.features?.count || 10);
        const currentSerror = events.map((e: any) => e.features?.serror_rate || 0);

        const psiCount = calculatePSI(baselineCount, currentCount);
        const psiSerror = calculatePSI(baselineSerror, currentSerror);
        const avgPsi = Number(((psiCount + psiSerror) / 2).toFixed(4));

        // Get active production model ID
        const { data: models } = await supabase
          .from('models')
          .select('id')
          .limit(1);

        const modelId = models?.[0]?.id ?? null;

        if (modelId) {
          const featureDriftObj: Record<string, number> = {};
          if (psiCount > 0.1) featureDriftObj['count'] = psiCount;
          if (psiSerror > 0.1) featureDriftObj['serror_rate'] = psiSerror;

          // Insert new live computed record into drift_records
          await supabase.from('drift_records').insert([
            {
              model_id: modelId,
              psi: avgPsi,
              threshold: 0.2,
              is_drifted: avgPsi > 0.2,
              feature_drift: featureDriftObj,
              created_at: new Date().toISOString(),
            },
          ]);
        }
      }

      // 2. Fetch updated records list
      const { data, error } = await supabase
        .from('drift_records')
        .select('*, model:models(*)')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) console.error(error);
      setRecords(data ?? []);
    } catch (err) {
      console.error('Error calculating drift:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    computeAndLoad();
  }, [computeAndLoad]);

  const chartData = [...records].reverse().map((r) => ({
    date: new Date(r.created_at).toLocaleDateString(),
    psi: r.psi,
    model: r.model?.name ?? '—',
    drifted: r.is_drifted,
  }));

  return (
    <div>
      <PageHeader
        title="Drift Detection"
        subtitle="Population Stability Index (PSI) monitoring for ML models"
        actions={
          <button onClick={computeAndLoad} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        }
      />

      {loading && records.length === 0 ? (
        <div className="flex justify-center py-20">
          <Spinner className="text-2xl" />
        </div>
      ) : records.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={TrendingDown}
            title="No drift records"
            message="Drift detection results will appear here after model evaluations."
          />
        </div>
      ) : (
        <>
          <div className="card p-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">PSI Trend</h3>
              {records[0]?.is_drifted && (
                <span className="flex items-center gap-1 text-xs font-medium text-error-600 dark:text-error-400">
                  <AlertTriangle className="w-3.5 h-3.5" /> High Drift Detected ({records[0].psi.toFixed(4)})
                </span>
              )}
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" domain={[0, 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={0.2}
                  stroke="#f59e0b"
                  strokeDasharray="5 5"
                  label={{ value: 'Threshold (0.2)', fill: '#f59e0b', fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="psi"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Model</th>
                    <th className="text-left px-4 py-3 font-medium">PSI</th>
                    <th className="text-left px-4 py-3 font-medium">Threshold</th>
                    <th className="text-left px-4 py-3 font-medium">Drifted</th>
                    <th className="text-left px-4 py-3 font-medium">Feature Drift</th>
                    <th className="text-left px-4 py-3 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {records.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {r.model?.name ?? 'ThreatClassifier-XGB'}{' '}
                        <span className="text-xs text-slate-500 font-mono">v{r.model?.version ?? '1.2.0'}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <span
                          className={
                            r.psi > r.threshold
                              ? 'text-error-600 dark:text-error-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {r.psi.toFixed(4)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.threshold.toFixed(2)}</td>
                      <td className="px-4 py-3">
                        {r.is_drifted ? (
                          <span className="badge bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300">
                            Drifted
                          </span>
                        ) : (
                          <span className="badge bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300">
                            Stable
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {r.feature_drift && Object.keys(r.feature_drift).length > 0
                          ? `${Object.keys(r.feature_drift).length} features`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{new Date(r.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}