import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, Legend,
} from 'recharts';
import { ShieldAlert, Bell, Brain, TrendingDown, ArrowRight, Activity, TrendingUp, Minus, Gauge, Zap } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, SeverityBadge, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import type { ThreatEvent, Alert, ModelRecord, DriftRecord } from '@/types';

const SEVERITY_COLORS: Record<string, string> = {
  low: '#64748b', medium: '#f59e0b', high: '#ef4444', critical: '#dc2626',
};

type RateOfChange = {
  threatsDelta: number;
  alertsDelta: number;
  predictionsDelta: number;
  threatsRate: number; // per hour
  alertsRate: number;
  period: string;
};

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ threats: 0, alerts: 0, predictions: 0, drifted: 0 });
  const [recentThreats, setRecentThreats] = useState<ThreatEvent[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<Alert[]>([]);
  const [severityData, setSeverityData] = useState<{ name: string; value: number }[]>([]);
  const [trendData, setTrendData] = useState<{ date: string; threats: number; alerts: number }[]>([]);
  const [typeData, setTypeData] = useState<{ name: string; count: number }[]>([]);
  const [prodModels, setProdModels] = useState<ModelRecord[]>([]);
  const [driftRecords, setDriftRecords] = useState<DriftRecord[]>([]);
  const [rate, setRate] = useState<RateOfChange>({ threatsDelta: 0, alertsDelta: 0, predictionsDelta: 0, threatsRate: 0, alertsRate: 0, period: '1h' });
  const [classDistribution, setClassDistribution] = useState<{ name: string; value: number }[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();

    const [threats, alerts, predictions, drift, sev, types, models, driftRecs, predictionsList, threatsLast1h, threatsPrev1h, alertsLast1h, alertsPrev1h, predsLast1h, predsPrev1h, classData] = await Promise.all([
      supabase.from('threat_events').select('id, severity, status, event_type, detected_at, source_ip, destination_ip').order('detected_at', { ascending: false }).limit(50),
      supabase.from('alerts').select('id, title, severity, status, created_at').order('created_at', { ascending: false }).limit(5),
      supabase.from('predictions').select('id', { count: 'exact', head: true }),
      supabase.from('drift_records').select('id, is_drifted', { count: 'exact', head: true }).eq('is_drifted', true),
      supabase.from('threat_events').select('severity'),
      supabase.from('threat_events').select('event_type'),
      supabase.from('models').select('*').eq('status', 'production'),
      supabase.from('drift_records').select('*, model:models(*)').order('created_at', { ascending: false }).limit(5),
      supabase.from('predictions').select('attack_class'),
      supabase.from('threat_events').select('id', { count: 'exact', head: true }).gte('detected_at', oneHourAgo),
      supabase.from('threat_events').select('id', { count: 'exact', head: true }).gte('detected_at', twoHoursAgo).lt('detected_at', oneHourAgo),
      supabase.from('alerts').select('id', { count: 'exact', head: true }).gte('created_at', oneHourAgo),
      supabase.from('alerts').select('id', { count: 'exact', head: true }).gte('created_at', twoHoursAgo).lt('created_at', oneHourAgo),
      supabase.from('predictions').select('id', { count: 'exact', head: true }).gte('created_at', oneHourAgo),
      supabase.from('predictions').select('id', { count: 'exact', head: true }).gte('created_at', twoHoursAgo).lt('created_at', oneHourAgo),
      supabase.from('predictions').select('attack_class'),
    ]);

    const threatList = (threats.data ?? []) as ThreatEvent[];
    setRecentThreats(threatList.slice(0, 5));
    setRecentAlerts((alerts.data ?? []) as Alert[]);
    setProdModels(models.data ?? []);
    setDriftRecords(driftRecs.data ?? []);
    setStats({
      threats: threatList.length,
      alerts: alerts.data?.length ?? 0,
      predictions: predictions.count ?? 0,
      drifted: drift.count ?? 0,
    });

    // severity distribution
    const sevMap: Record<string, number> = {};
    (sev.data ?? []).forEach((t: { severity: string }) => { sevMap[t.severity] = (sevMap[t.severity] ?? 0) + 1; });
    setSeverityData(['low', 'medium', 'high', 'critical'].map((s) => ({ name: s, value: sevMap[s] ?? 0 })));

    // type distribution
    const typeMap: Record<string, number> = {};
    (types.data ?? []).forEach((t: { event_type: string }) => { typeMap[t.event_type] = (typeMap[t.event_type] ?? 0) + 1; });
    setTypeData(Object.entries(typeMap).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6));

    // class distribution (predictions)
    const classMap: Record<string, number> = {};
    (classData.data ?? []).forEach((p: { attack_class: string }) => { classMap[p.attack_class] = (classMap[p.attack_class] ?? 0) + 1; });
    setClassDistribution(Object.entries(classMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value));

    // trend (last 7 days)
    const days: { date: string; threats: number; alerts: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({ date: key.slice(5), threats: 0, alerts: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.date, d]));
    (threats.data ?? []).forEach((t: { detected_at: string }) => {
      const key = new Date(t.detected_at).toISOString().slice(5, 10);
      const entry = dayMap.get(key);
      if (entry) entry.threats += 1;
    });
    (alerts.data ?? []).forEach((a: { created_at: string }) => {
      const key = new Date(a.created_at).toISOString().slice(5, 10);
      const entry = dayMap.get(key);
      if (entry) entry.alerts += 1;
    });
    setTrendData(days);

    // rate of change (last 1h vs previous 1h)
    const threatsNow = threatsLast1h.count ?? 0;
    const threatsPrev = threatsPrev1h.count ?? 0;
    const alertsNow = alertsLast1h.count ?? 0;
    const alertsPrev = alertsPrev1h.count ?? 0;
    const predsNow = predsLast1h.count ?? 0;
    const predsPrev = predsPrev1h.count ?? 0;
    setRate({
      threatsDelta: threatsNow - threatsPrev,
      alertsDelta: alertsNow - alertsPrev,
      predictionsDelta: predsNow - predsPrev,
      threatsRate: threatsNow,
      alertsRate: alertsNow,
      period: '1h',
    });

    setLastUpdated(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // Realtime: refresh when threat_events or alerts change
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'threat_events' }, () => load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alerts' }, () => load())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'predictions' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  if (loading) {
    return <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>;
  }

  const statCards = [
    { label: 'Threat Events', value: stats.threats, delta: rate.threatsDelta, rate: rate.threatsRate, icon: ShieldAlert, color: 'text-error-500', bg: 'bg-error-50 dark:bg-error-950', link: '/threats' },
    { label: 'Open Alerts', value: stats.alerts, delta: rate.alertsDelta, rate: rate.alertsRate, icon: Bell, color: 'text-warning-500', bg: 'bg-warning-50 dark:bg-warning-950', link: '/alerts' },
    { label: 'Predictions', value: stats.predictions, delta: rate.predictionsDelta, rate: 0, icon: Brain, color: 'text-primary-500', bg: 'bg-primary-50 dark:bg-primary-950', link: '/predictions' },
    { label: 'Drift Detected', value: stats.drifted, delta: 0, rate: 0, icon: TrendingDown, color: 'text-accent-500', bg: 'bg-accent-50 dark:bg-accent-950', link: '/drift' },
  ];

  return (
    <div>
      <PageHeader title="SOC Dashboard" subtitle="Real-time threat intelligence overview" actions={
        <div className="flex items-center gap-3">
          {lastUpdated && <span className="text-xs text-slate-400">Updated {lastUpdated.toLocaleTimeString()}</span>}
          <Link to="/ingest" className="btn-primary"><Zap className="w-4 h-4" /> Ingest Data</Link>
        </div>
      } />

      {/* Stat cards with rate of change */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((s) => (
          <Link to={s.link} key={s.label} className="card p-5 hover:shadow-md transition-shadow group">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-slate-500">{s.label}</div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white mt-1">{s.value}</div>
              </div>
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${s.bg}`}>
                <s.icon className={`w-6 h-6 ${s.color}`} />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <DeltaIndicator delta={s.delta} />
              {s.rate > 0 && (
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Gauge className="w-3 h-3" /> {s.rate}/h
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>

      {/* Rate of change banner */}
      <div className="card p-4 mb-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary-500" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Rate of Change (last 1 hour vs previous hour)</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <RateMetric label="Threats" now={rate.threatsRate} delta={rate.threatsDelta} />
            <RateMetric label="Alerts" now={rate.alertsRate} delta={rate.alertsDelta} />
            <RateMetric label="Predictions" now={rate.threatsRate} delta={rate.predictionsDelta} />
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="card p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Threat & Alert Trend (7 days)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={trendData}>
              <defs>
                <linearGradient id="threatGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="alertGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#94a3b8" />
              <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" allowDecimals={false} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
              <Area type="monotone" dataKey="threats" stroke="#ef4444" fill="url(#threatGrad)" strokeWidth={2} />
              <Area type="monotone" dataKey="alerts" stroke="#f59e0b" fill="url(#alertGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Severity Distribution</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={severityData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2}>
                {severityData.map((entry) => (
                  <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Attack Type Distribution</h3>
          {typeData.length === 0 ? (
            <EmptyState icon={Activity} title="No data" message="No threat events recorded yet." />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={typeData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 12 }} stroke="#94a3b8" allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" width={100} />
                <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Recent threats */}
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Threat Events</h3>
            <Link to="/threats" className="text-xs text-primary-500 hover:text-primary-400">View all</Link>
          </div>
          {recentThreats.length === 0 ? (
            <EmptyState icon={ShieldAlert} title="No threats yet" message="Threat events will appear here once detected." />
          ) : (
            <div className="space-y-2">
              {recentThreats.map((t) => (
                <Link to={`/threats`} key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{t.event_type}</div>
                    <div className="text-xs text-slate-500 font-mono">{t.source_ip ?? '—'} → {t.destination_ip ?? '—'}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SeverityBadge severity={t.severity} />
                    <StatusBadge status={t.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ML class distribution + Recent alerts + Production models */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">ML Prediction Classes</h3>
          {classDistribution.length === 0 ? (
            <EmptyState icon={Brain} title="No predictions" message="ML predictions will appear after inference." />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={classDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="value" fill="#06b6d4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Alerts</h3>
            <Link to="/alerts" className="text-xs text-primary-500 hover:text-primary-400">View all</Link>
          </div>
          {recentAlerts.length === 0 ? (
            <EmptyState icon={Bell} title="No alerts" message="Alerts will appear here when triggered." />
          ) : (
            <div className="space-y-2">
              {recentAlerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{a.title}</div>
                    <div className="text-xs text-slate-500">{new Date(a.created_at).toLocaleString()}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SeverityBadge severity={a.severity} />
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Production models */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Production Models & Drift</h3>
          <Link to="/models" className="text-xs text-primary-500 hover:text-primary-400">View all</Link>
        </div>
        {prodModels.length === 0 ? (
          <EmptyState icon={Brain} title="No production models" message="Registered models will appear here." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {prodModels.map((m) => {
              const drift = driftRecords.find((d) => d.model_id === m.id);
              return (
                <div key={m.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-slate-900 dark:text-white">{m.name}</div>
                    <span className="text-xs text-slate-500 font-mono">v{m.version}</span>
                  </div>
                  <div className="text-xs text-slate-500 capitalize mt-0.5">{m.type.replace('_', ' ')}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-slate-500">PSI: {drift ? drift.psi.toFixed(3) : '—'}</span>
                    {drift && drift.is_drifted && (
                      <span className="badge bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300">Drifted</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function DeltaIndicator({ delta }: { delta: number }) {
  if (delta > 0) {
    return <span className="text-xs text-error-600 dark:text-error-400 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> +{delta} vs prev hr</span>;
  }
  if (delta < 0) {
    return <span className="text-xs text-success-600 dark:text-success-400 flex items-center gap-1"><TrendingDown className="w-3 h-3" /> {delta} vs prev hr</span>;
  }
  return <span className="text-xs text-slate-400 flex items-center gap-1"><Minus className="w-3 h-3" /> No change</span>;
}

function RateMetric({ label, now, delta }: { label: string; now: number; delta: number }) {
  const color = delta > 0 ? 'text-error-600 dark:text-error-400' : delta < 0 ? 'text-success-600 dark:text-success-400' : 'text-slate-500';
  return (
    <div className="flex items-center gap-2">
      <span className="text-slate-500">{label}:</span>
      <span className="font-semibold text-slate-900 dark:text-white">{now}</span>
      <span className={`text-xs ${color}`}>
        {delta > 0 ? `(+${delta})` : delta < 0 ? `(${delta})` : '(0)'}
      </span>
    </div>
  );
}
