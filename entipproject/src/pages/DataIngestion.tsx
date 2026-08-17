import { useState } from 'react';
import { Upload, Play, Zap, FileText, Activity, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, Spinner } from '@/components/ui';
import { classify, severityFromResult, generateSyntheticTraffic, parseCsvLine, type TrafficFeatures, type InferenceResult } from '@/lib/ml-engine';

type IngestStatus = 'idle' | 'ingesting' | 'done' | 'error';
type IngestSummary = {
  total: number;
  attacks: number;
  normal: number;
  anomalies: number;
  byClass: Record<string, number>;
  bySeverity: Record<string, number>;
  avgConfidence: number;
  alertsGenerated: number;
} | null;

export default function DataIngestion() {
  const { profile, role } = useAuth();
  const canIngest = role?.name === 'admin' || role?.name === 'analyst';
  const [mode, setMode] = useState<'csv' | 'json' | 'synthetic'>('synthetic');
  const [csvText, setCsvText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [syntheticCount, setSyntheticCount] = useState(50);
  const [syntheticAttackRatio, setSyntheticAttackRatio] = useState(0.4);
  const [status, setStatus] = useState<IngestStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState<IngestSummary>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ features: TrafficFeatures; result: InferenceResult }[]>([]);

  const runIngestion = async () => {
    if (!canIngest) { setError('You need analyst or admin role to ingest data.'); return; }
    setStatus('ingesting');
    setProgress(0);
    setError(null);
    setSummary(null);
    setResults([]);

    let featuresList: TrafficFeatures[] = [];

    if (mode === 'synthetic') {
      featuresList = generateSyntheticTraffic(syntheticCount, syntheticAttackRatio);
    } else if (mode === 'csv') {
      const lines = csvText.trim().split('\n').filter((l) => l.trim());
      for (const line of lines) {
        const f = parseCsvLine(line);
        if (f) featuresList.push(f);
      }
      if (featuresList.length === 0) {
        setError('No valid CSV rows parsed. Ensure columns match KDD format (duration,protocol_type,service,flag,src_bytes,...).');
        setStatus('error');
        return;
      }
    } else if (mode === 'json') {
      try {
        const parsed = JSON.parse(jsonText);
        const arr: TrafficFeatures[] = Array.isArray(parsed) ? parsed : [parsed];
        featuresList = arr;
      } catch {
        setError('Invalid JSON. Provide an array of traffic feature objects.');
        setStatus('error');
        return;
      }
    }

    // Run inference + insert into database
    const allResults: { features: TrafficFeatures; result: InferenceResult }[] = [];
    const byClass: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    let attacks = 0, normal = 0, anomalies = 0, confSum = 0, alertsGenerated = 0;
    const batchSize = 10;

    // Get production model IDs
    const { data: models } = await supabase.from('models').select('id, name').eq('status', 'production').limit(2);
    const classifierModel = models?.find((m) => m.name.includes('Classifier') || m.name.includes('XGB'));
    const anomalyModel = models?.find((m) => m.name.includes('Anomaly') || m.name.includes('IF'));
    const defaultModelId = classifierModel?.id ?? anomalyModel?.id ?? models?.[0]?.id ?? null;

    for (let i = 0; i < featuresList.length; i += batchSize) {
      const batch = featuresList.slice(i, i + batchSize);
      const threatRows: Record<string, unknown>[] = [];
      const predictionRows: Record<string, unknown>[] = [];
      const alertRows: Record<string, unknown>[] = [];

      for (const f of batch) {
        const result = classify(f);
        allResults.push({ features: f, result });

        const severity = severityFromResult(result);
        const srcIp = `${Math.floor(Math.random() * 200) + 10}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
        const dstIp = `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
        const eventType = result.attack_class === 'normal' ? 'Normal Traffic' : `${result.attack_class.toUpperCase()} Attack`;

        byClass[result.attack_class] = (byClass[result.attack_class] ?? 0) + 1;
        bySeverity[severity] = (bySeverity[severity] ?? 0) + 1;
        if (result.attack_class === 'normal') normal++; else attacks++;
        if (result.is_anomaly) anomalies++;
        confSum += result.confidence;

        const threatRow = {
          source_ip: srcIp,
          destination_ip: dstIp,
          source_port: Math.floor(Math.random() * 64000) + 1024,
          destination_port: ['tcp', 'icmp'].includes(f.protocol_type) ? (f.service === 'http' ? 80 : f.service === 'https' ? 443 : f.service === 'ftp' ? 21 : f.service === 'ssh' ? 22 : 80) : 0,
          protocol: f.protocol_type.toUpperCase(),
          event_type: eventType,
          severity,
          status: 'new' as const,
          description: result.explanation,
          features: f as unknown as Record<string, unknown>,
          detected_at: new Date(Date.now() - (featuresList.length - i) * 1000).toISOString(),
        };
        threatRows.push(threatRow);
      }

      // Insert threat events
      const { data: insertedThreats, error: threatError } = await supabase
        .from('threat_events')
        .insert(threatRows)
        .select('id, severity, event_type, detected_at');

      if (threatError) {
        setError(`Database error: ${threatError.message}`);
        setStatus('error');
        return;
      }

      // Insert predictions + alerts for each threat
      for (let j = 0; j < insertedThreats.length; j++) {
        const threat = insertedThreats[j];
        const f = batch[j];
        const result = allResults[allResults.length - batch.length + j].result;

        predictionRows.push({
          threat_event_id: threat.id,
          model_id: defaultModelId,
          attack_class: result.attack_class,
          confidence: result.confidence,
          is_anomaly: result.is_anomaly,
          anomaly_score: result.anomaly_score,
          shap_values: result.shap_values,
          explanation: result.explanation,
        });

        if ((threat.severity === 'high' || threat.severity === 'critical') && result.attack_class !== 'normal') {
          alertRows.push({
            threat_event_id: threat.id,
            title: `Alert: ${threat.event_type} detected`,
            message: `${result.explanation} Source: threat ${threat.id.slice(0, 8)}.`,
            severity: threat.severity,
            status: 'open' as const,
          });
          alertsGenerated++;
        }
      }

      if (predictionRows.length > 0) {
        await supabase.from('predictions').insert(predictionRows);
      }
      if (alertRows.length > 0) {
        const { data: insertedAlerts } = await supabase.from('alerts').insert(alertRows).select('id, threat_event_id');
        // Create notifications for current user
        if (insertedAlerts && profile) {
          const notifs = insertedAlerts.map((a) => ({
            user_id: profile.id,
            type: 'alert',
            title: `New ${a.threat_event_id ? 'threat' : 'system'} alert`,
            message: `Alert generated for threat event ${a.threat_event_id?.slice(0, 8) ?? 'unknown'}.`,
            read: false,
          }));
          await supabase.from('notifications').insert(notifs);
        }
      }

      setProgress(Math.round(((i + batchSize) / featuresList.length) * 100));
    }

    setResults(allResults.slice(0, 20)); // show first 20 in preview
    setSummary({
      total: featuresList.length,
      attacks,
      normal,
      anomalies,
      byClass,
      bySeverity,
      avgConfidence: featuresList.length > 0 ? confSum / featuresList.length : 0,
      alertsGenerated,
    });// Insert into audit_logs table after ingestion completes
    const { error :auditError } = await supabase.from('audit_logs').insert([{
      user_id: profile?.id ?? null,
      action: 'DATA_INGESTION_COMPLETED',
      entity_type: 'threat_events',
      entity_id: null,
      details: {
        source_mode: mode,
        total_samples: featuresList.length,
        attacks_found: attacks,
        normal_found: normal,
        alerts_created: alertsGenerated,
        avg_confidence: `${((confSum / featuresList.length) * 100).toFixed(1)}%`,
      },
      created_at: new Date().toISOString(),
    },
  ]);
  if(auditError){
    console.error('Audit Log Inser Failed:',auditError)
  }
    setStatus('done');
  };

  return (
    <div>
      <PageHeader title="Data Ingestion & ML Inference" subtitle="Feed network traffic data into the ML pipeline and run real-time inference" />

      {!canIngest && (
        <div className="card p-4 mb-4 flex items-center gap-2 text-sm text-warning-700 dark:text-warning-300 bg-warning-50 dark:bg-warning-950">
          <AlertCircle className="w-4 h-4" />
          You need analyst or admin privileges to ingest data. Your data will be read-only.
        </div>
      )}

      {/* Mode tabs */}
      <div className="card p-1 mb-4 inline-flex gap-1">
        {([
          { key: 'synthetic', label: 'Synthetic Generator', icon: Zap },
          { key: 'csv', label: 'CSV Paste', icon: FileText },
          { key: 'json', label: 'JSON Paste', icon: Upload },
        ] as const).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setMode(tab.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              mode === tab.key ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <tab.icon className="w-4 h-4" /> {tab.label}
          </button>
        ))}
      </div>

      {/* Input area */}
      <div className="card p-5 mb-4">
        {mode === 'synthetic' && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Number of traffic samples</label>
              <input type="number" min={1} max={500} value={syntheticCount} onChange={(e) => setSyntheticCount(Math.min(500, Math.max(1, parseInt(e.target.value) || 1)))} className="input !w-40" />
              <p className="text-xs text-slate-500 mt-1">Generates realistic network traffic with a mix of normal and attack patterns (KDD-style features).</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Attack ratio: {Math.round(syntheticAttackRatio * 100)}%</label>
              <input type="range" min={0} max={1} step={0.1} value={syntheticAttackRatio} onChange={(e) => setSyntheticAttackRatio(parseFloat(e.target.value))} className="w-full max-w-md" />
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>All normal</span>
                <span>Balanced</span>
                <span>All attacks</span>
              </div>
            </div>
          </div>
        )}

        {mode === 'csv' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Paste CSV data (KDD/NSL-KDD format)</label>
            <textarea
              className="input font-mono text-xs"
              rows={8}
              placeholder="0,tcp,http,SF,181,5450,0,0,0,0,0,1,0,0,0,0,0,0,8,8,0,0,1,0,0,9,9,1,0,0,0,0,0,1,normal"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <p className="text-xs text-slate-500 mt-1">One row per line. Columns: duration,protocol_type,service,flag,src_bytes,dst_bytes,land,wrong_fragment,urgent,hot,num_failed_logins,num_compromised,root_shell,su_attempted,num_root,num_file_creations,num_shells,...,count,srv_count,serror_rate,rerror_rate,same_srv_rate,diff_srv_rate,dst_host_count,dst_host_srv_count</p>
          </div>
        )}

        {mode === 'json' && (
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Paste JSON (array of traffic feature objects)</label>
            <textarea
              className="input font-mono text-xs"
              rows={8}
              placeholder='[{"duration":0,"protocol_type":"tcp","service":"http","flag":"SF","src_bytes":181,"dst_bytes":5450,"count":8,"serror_rate":0}]'
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <p className="text-xs text-slate-500 mt-1">Fields: duration, protocol_type, service, flag, src_bytes, dst_bytes, count, srv_count, serror_rate, same_srv_rate, diff_srv_rate, etc.</p>
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <button onClick={runIngestion} disabled={status === 'ingesting' || !canIngest} className="btn-primary">
            {status === 'ingesting' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {status === 'ingesting' ? 'Running Inference…' : 'Run ML Inference'}
          </button>
          {status === 'ingesting' && (
            <div className="flex-1 max-w-xs">
              <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-primary-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs text-slate-500 mt-1">{progress}%</span>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-error-300 bg-error-50 dark:border-error-800 dark:bg-error-950 p-3 text-sm text-error-700 dark:text-error-300">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
          </div>
        )}
      </div>

      {/* Summary */}
      {status === 'done' && summary && (
        <div className="space-y-4 animate-fade-in">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <CheckCircle className="w-5 h-5 text-success-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Inference Complete</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
              <Stat label="Total Samples" value={summary.total} color="text-slate-900 dark:text-white" />
              <Stat label="Attacks" value={summary.attacks} color="text-error-600 dark:text-error-400" />
              <Stat label="Normal" value={summary.normal} color="text-success-600 dark:text-success-400" />
              <Stat label="Anomalies" value={summary.anomalies} color="text-warning-600 dark:text-warning-400" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Stat label="Alerts Generated" value={summary.alertsGenerated} color="text-primary-600 dark:text-primary-400" />
              <Stat label="Avg Confidence" value={`${(summary.avgConfidence * 100).toFixed(1)}%`} color="text-slate-900 dark:text-white" />
              <div>
                <div className="text-xs text-slate-500 mb-1">By Class</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(summary.byClass).map(([k, v]) => (
                    <span key={k} className="badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-mono text-xs">{k}: {v}</span>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 mb-1">By Severity</div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(summary.bySeverity).map(([k, v]) => (
                    <span key={k} className={`badge text-xs ${
                      k === 'critical' ? 'bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300' :
                      k === 'high' ? 'bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300' :
                      k === 'medium' ? 'bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300' :
                      'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}>{k}: {v}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Prediction preview */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4" /> Prediction Preview (first 20)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">#</th>
                    <th className="text-left px-3 py-2 font-medium">Class</th>
                    <th className="text-left px-3 py-2 font-medium">Confidence</th>
                    <th className="text-left px-3 py-2 font-medium">Anomaly</th>
                    <th className="text-left px-3 py-2 font-medium">Severity</th>
                    <th className="text-left px-3 py-2 font-medium">Top SHAP Features</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {results.map((r, i) => {
                    const sev = severityFromResult(r.result);
                    return (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-3 py-2 text-slate-400 font-mono">{i + 1}</td>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{r.result.attack_class}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <div className="w-12 bg-slate-100 dark:bg-slate-800 rounded-full h-1.5">
                              <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${r.result.confidence * 100}%` }} />
                            </div>
                            <span className="text-xs text-slate-500">{(r.result.confidence * 100).toFixed(1)}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {r.result.is_anomaly ? <span className="badge bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300 text-xs">{(r.result.anomaly_score * 100).toFixed(0)}%</span> : <span className="text-xs text-slate-400">—</span>}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`badge text-xs ${
                            sev === 'critical' ? 'bg-error-600 text-white' :
                            sev === 'high' ? 'bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300' :
                            sev === 'medium' ? 'bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300' :
                            'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}>{sev}</span>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {Object.entries(r.result.shap_values).slice(0, 3).map(([k, v]) => `${k}: ${v > 0 ? '+' : ''}${v.toFixed(2)}`).join(', ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-xl font-bold ${color}`}>{value}</div>
    </div>
  );
}
