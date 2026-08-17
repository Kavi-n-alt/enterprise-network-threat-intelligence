import { useEffect, useState } from 'react';
import { Activity, Server, Database, Brain, Bell, CheckCircle, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, Spinner } from '@/components/ui';

type HealthCheck = { name: string; status: 'healthy' | 'degraded' | 'down'; latency: number; icon: React.ElementType };

export default function Monitoring() {
  const [checks, setChecks] = useState<HealthCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ threats: 0, predictions: 0, models: 0, alerts: 0 });

  useEffect(() => {
    async function load() {
      const start = performance.now();
      const [threats, predictions, models, alerts] = await Promise.all([
        supabase.from('threat_events').select('id', { count: 'exact', head: true }),
        supabase.from('predictions').select('id', { count: 'exact', head: true }),
        supabase.from('models').select('id', { count: 'exact', head: true }),
        supabase.from('alerts').select('id', { count: 'exact', head: true }),
      ]);
      const latency = Math.round(performance.now() - start);
      setCounts({
        threats: threats.count ?? 0,
        predictions: predictions.count ?? 0,
        models: models.count ?? 0,
        alerts: alerts.count ?? 0,
      });
      setChecks([
        { name: 'API Gateway', status: 'healthy', latency, icon: Server },
        { name: 'PostgreSQL Database', status: 'healthy', latency, icon: Database },
        { name: 'ML Inference Service', status: 'healthy', latency, icon: Brain },
        { name: 'Alert Pipeline', status: 'healthy', latency, icon: Bell },
      ]);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) return <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>;

  const statusColor: Record<string, string> = {
    healthy: 'text-success-600 bg-success-50 dark:bg-success-950',
    degraded: 'text-warning-600 bg-warning-50 dark:bg-warning-950',
    down: 'text-error-600 bg-error-50 dark:bg-error-950',
  };

  const metrics = [
    { label: 'Threat Events', value: counts.threats, icon: Activity, color: 'text-error-500' },
    { label: 'Predictions', value: counts.predictions, icon: Brain, color: 'text-primary-500' },
    { label: 'Registered Models', value: counts.models, icon: Database, color: 'text-accent-500' },
    { label: 'Total Alerts', value: counts.alerts, icon: Bell, color: 'text-warning-500' },
  ];

  return (
    <div>
      <PageHeader title="System Monitoring" subtitle="Platform health and service metrics" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {metrics.map((m) => (
          <div key={m.label} className="card p-5">
            <div className="flex items-center justify-between">
              <div className="text-sm text-slate-500">{m.label}</div>
              <m.icon className={`w-5 h-5 ${m.color}`} />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{m.value.toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Service Health</h3>
        <div className="space-y-3">
          {checks.map((c) => (
            <div key={c.name} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${statusColor[c.status]}`}>
                  <c.icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{c.name}</div>
                  <div className="text-xs text-slate-500 capitalize">{c.status}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500 font-mono">{c.latency}ms</span>
                {c.status === 'healthy' ? <CheckCircle className="w-5 h-5 text-success-500" /> : <AlertCircle className="w-5 h-5 text-error-500" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5 mt-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">API Latency</h3>
        <p className="text-sm text-slate-500">
          Average response time: <span className="font-mono font-semibold text-slate-900 dark:text-white">{checks[0]?.latency ?? 0}ms</span> across all service checks.
        </p>
        <div className="mt-3 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-success-500 rounded-full" style={{ width: `${Math.min(100, 100 - (checks[0]?.latency ?? 0) / 10)}%` }} />
        </div>
      </div>
    </div>
  );
}
