import { useEffect, useState, useCallback } from 'react';
import { Database, RefreshCw, Plus, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, StatusBadge, EmptyState, Spinner } from '@/components/ui';
import type { ModelRecord } from '@/types';

const TYPES = ['classifier', 'anomaly_detector', 'ensemble'] as const;
const STATUSES = ['registered', 'staging', 'production', 'archived'] as const;

export default function ModelRegistry() {
  const { role } = useAuth();
  const isAdmin = role?.name === 'admin';
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', version: '1.0.0', type: 'classifier' as ModelRecord['type'], description: '', metrics: '', features: '' });

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('models').select('*').order('created_at', { ascending: false });
    if (error) console.error(error);
    setModels(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const createModel = async (e: React.FormEvent) => {
    e.preventDefault();
    const metrics: Record<string, number> = {};
    form.metrics.split(',').forEach((pair) => {
      const [k, v] = pair.split(':');
      if (k && v) metrics[k.trim()] = parseFloat(v.trim());
    });
    const features = form.features.split(',').map((f) => f.trim()).filter(Boolean);
    const { error } = await supabase.from('models').insert({
      name: form.name, version: form.version, type: form.type, description: form.description, metrics, features,
    });
    if (error) { alert(error.message); return; }
    setShowForm(false);
    setForm({ name: '', version: '1.0.0', type: 'classifier', description: '', metrics: '', features: '' });
    load();
  };

  const updateStatus = async (id: string, status: string) => {
    await supabase.from('models').update({ status }).eq('id', id);
    setModels((prev) => prev.map((m) => (m.id === id ? { ...m, status: status as ModelRecord['status'] } : m)));
  };

  return (
    <div>
      <PageHeader title="Model Registry" subtitle="ML model versions and lifecycle management" actions={
        isAdmin && <button onClick={() => setShowForm(true)} className="btn-primary"><Plus className="w-4 h-4" /> Register Model</button>
      } />

      {loading ? (
        <div className="flex justify-center py-20"><Spinner className="text-2xl" /></div>
      ) : models.length === 0 ? (
        <div className="card"><EmptyState icon={Database} title="No models registered" message="Register ML models to track versions and deploy to production." /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {models.map((m) => (
            <div key={m.id} className="card p-5">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{m.name}</h3>
                  <div className="text-xs text-slate-500 font-mono">v{m.version}</div>
                </div>
                <StatusBadge status={m.status} />
              </div>
              <div className="text-xs text-slate-500 capitalize mb-3">{m.type.replace('_', ' ')}</div>
              {m.description && <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">{m.description}</p>}
              {Object.keys(m.metrics).length > 0 && (
                <div className="mb-3">
                  <div className="text-xs text-slate-500 mb-1">Metrics</div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(m.metrics).map(([k, v]) => (
                      <span key={k} className="badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-mono">{k}: {typeof v === 'number' ? v.toFixed(3) : v}</span>
                    ))}
                  </div>
                </div>
              )}
              {m.features.length > 0 && (
                <div className="mb-3">
                  <div className="text-xs text-slate-500 mb-1">Features ({m.features.length})</div>
                  <div className="flex flex-wrap gap-1">
                    {m.features.slice(0, 4).map((f) => <span key={f} className="text-xs text-slate-500 font-mono">{f}</span>)}
                    {m.features.length > 4 && <span className="text-xs text-slate-400">+{m.features.length - 4}</span>}
                  </div>
                </div>
              )}
              {isAdmin && (
                <select value={m.status} onChange={(e) => updateStatus(m.id, e.target.value)} className="input mt-3">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setShowForm(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative card p-6 w-full max-w-md animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Register Model</h2>
              <button onClick={() => setShowForm(false)} className="btn-ghost !p-2"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={createModel} className="space-y-3">
              <input className="input" placeholder="Model name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <input className="input" placeholder="Version (e.g. 1.0.0)" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} required />
              <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ModelRecord['type'] })}>
                {TYPES.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
              </select>
              <input className="input" placeholder="Metrics (key:value, key:value)" value={form.metrics} onChange={(e) => setForm({ ...form, metrics: e.target.value })} />
              <input className="input" placeholder="Features (comma-separated)" value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
              <textarea className="input" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
              <button type="submit" className="btn-primary w-full">Register</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
