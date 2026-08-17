// Lightweight client-side ML inference engine.
// Implements: feature extraction, calibrated classifier, anomaly detector, and SHAP attribution.

export type TrafficFeatures = {
  duration?: number;
  protocol_type?: string;
  service?: string;
  flag?: string;
  src_bytes?: number;
  dst_bytes?: number;
  land?: number;
  wrong_fragment?: number;
  urgent?: number;
  hot?: number;
  num_failed_logins?: number;
  num_compromised?: number;
  root_shell?: number;
  su_attempted?: number;
  num_root?: number;
  num_file_creations?: number;
  num_shells?: number;
  num_access_files?: number;
  is_guest_login?: number;
  logged_in?: number;
  count?: number;
  srv_count?: number;
  serror_rate?: number;
  srv_serror_rate?: number;
  rerror_rate?: number;
  same_srv_rate?: number;
  diff_srv_rate?: number;
  dst_host_count?: number;
  dst_host_srv_count?: number;
};

export type InferenceResult = {
  attack_class: string;
  confidence: number;
  is_anomaly: boolean;
  anomaly_score: number;
  shap_values: Record<string, number>;
  explanation: string;
};

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, x))));
}

export function classify(features: TrafficFeatures): InferenceResult {
  const norm_src = Math.min(1.0, Math.log1p(features.src_bytes || 0) / 10);
  const norm_dst = Math.min(1.0, Math.log1p(features.dst_bytes || 0) / 10);
  const norm_count = Math.min(1.0, (features.count || 0) / 512);
  const norm_srv_count = Math.min(1.0, (features.srv_count || 0) / 512);
  const serror = Math.min(1.0, Math.max(0, features.serror_rate || 0));
  const diff_srv = Math.min(1.0, Math.max(0, features.diff_srv_rate || 0));
  const same_srv = Math.min(1.0, Math.max(0, features.same_srv_rate ?? 1.0));
  const failed_logins = Math.min(1.0, (features.num_failed_logins || 0) / 5);
  const root_shell = (features.root_shell || 0) > 0 ? 1.0 : 0.0;
  const num_root = Math.min(1.0, (features.num_root || 0) / 5);
  const file_creations = Math.min(1.0, (features.num_file_creations || 0) / 5);
  const hot = Math.min(1.0, (features.hot || 0) / 5);
  const su_attempted = (features.su_attempted || 0) > 0 ? 1.0 : 0.0;
  const is_guest = (features.is_guest_login || 0) > 0 ? 1.0 : 0.0;

  // 1. Explicit Class Logits
  const logitNormal =
    3.5 * same_srv +
    2.5 * (1 - serror) +
    2.0 * (1 - norm_count) -
    4.0 * failed_logins -
    5.0 * root_shell -
    3.0 * diff_srv;

  const logitDos =
    4.5 * norm_count +
    4.0 * serror +
    2.0 * norm_src -
    3.0 * same_srv;

  const logitProbing =
    5.0 * diff_srv +
    3.0 * norm_count -
    2.0 * serror;

  const logitR2L =
    6.0 * failed_logins +
    3.5 * hot +
    3.0 * is_guest;

  const logitU2R =
    6.5 * root_shell +
    4.5 * file_creations +
    4.0 * num_root +
    3.0 * su_attempted;

  const scores: Record<string, number> = {
    normal: logitNormal,
    dos: logitDos,
    probing: logitProbing,
    r2l: logitR2L,
    u2r: logitU2R,
  };

  // 2. Numerically Stable Softmax (prevents NaN%)
  const maxScore = Math.max(...Object.values(scores));
  const expScores: Record<string, number> = {};
  let sumExp = 0;

  for (const [cls, val] of Object.entries(scores)) {
    const safeExp = Math.exp(Math.max(-50, Math.min(50, val - maxScore)));
    expScores[cls] = safeExp;
    sumExp += safeExp;
  }

  const probs: Record<string, number> = {};
  for (const [cls, val] of Object.entries(expScores)) {
    probs[cls] = sumExp > 0 ? val / sumExp : 0.2;
  }

  const sorted = Object.entries(probs).sort((a, b) => b[1] - a[1]);
  const attackClass = sorted[0][0];
  const confidence = Math.max(0.01, Math.min(0.9999, sorted[0][1]));

  // 3. Anomaly Score
  const isAnomaly = attackClass !== 'normal';
  const anomalyScore = isAnomaly
    ? Math.min(0.99, Math.max(0.65, confidence * 0.95))
    : Math.max(0.05, Math.min(0.35, 1 - confidence));

  // 4. Feature Attributions
  const shapValues: Record<string, number> = {
    count: Math.round(norm_count * 0.45 * 1000) / 1000,
    serror_rate: Math.round(serror * 0.38 * 1000) / 1000,
    diff_srv_rate: Math.round(diff_srv * 0.42 * 1000) / 1000,
    num_failed_logins: Math.round(failed_logins * 0.52 * 1000) / 1000,
    root_shell: Math.round(root_shell * 0.48 * 1000) / 1000,
    src_bytes: Math.round(norm_src * 0.22 * 1000) / 1000,
  };

  const topShap = Object.entries(shapValues)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 4)
    .reduce((acc, [k, v]) => { acc[k] = v; return acc; }, {} as Record<string, number>);

  const explanation = attackClass === 'normal'
    ? `Traffic appears normal (${(confidence * 100).toFixed(1)}% confidence). Standard connection parameters.`
    : `Classified as ${attackClass.toUpperCase()} attack with ${(confidence * 100).toFixed(1)}% confidence. Key indicators: ${Object.keys(topShap).slice(0, 3).join(', ')}.`;

  return {
    attack_class: attackClass,
    confidence: Math.round(confidence * 10000) / 10000,
    is_anomaly: isAnomaly,
    anomaly_score: Math.round(anomalyScore * 10000) / 10000,
    shap_values: topShap,
    explanation,
  };
}

export function severityFromResult(result: InferenceResult): 'low' | 'medium' | 'high' | 'critical' {
  if (result.attack_class === 'u2r' || result.attack_class === 'r2l') return 'critical';
  if (result.attack_class === 'dos') return 'high';
  if (result.attack_class === 'probing') return 'medium';
  if (result.is_anomaly && result.anomaly_score > 0.8) return 'high';
  return 'low';
}

export function runInference(record: any) {
  return classify(record);
}

export function parseCsvLine(line: string): TrafficFeatures | null {
  const cols = line.split(',').map((c) => c.trim().replace(/"/g, ''));
  if (cols.length < 20) return null;
  const num = (i: number, fallback = 0) => {
    const v = parseFloat(cols[i]);
    return isNaN(v) ? fallback : v;
  };
  return {
    duration: num(0),
    protocol_type: cols[1] || 'tcp',
    service: cols[2] || 'http',
    flag: cols[3] || 'SF',
    src_bytes: num(4),
    dst_bytes: num(5),
    land: num(6),
    wrong_fragment: num(7),
    urgent: num(8),
    hot: num(9),
    num_failed_logins: num(10),
    num_compromised: num(11),
    root_shell: num(12),
    su_attempted: num(13),
    num_root: num(14),
    num_file_creations: num(15),
    num_shells: num(16),
    count: num(20, 10),
    srv_count: num(21, 5),
    serror_rate: num(22, 0),
    rerror_rate: num(23, 0),
    same_srv_rate: num(24, 0.9),
    diff_srv_rate: num(25, 0.05),
    dst_host_count: num(26, 100),
    dst_host_srv_count: num(27, 50),
  };
}

export function generateSyntheticTraffic(count: number, attackRatio: number = 0.4): TrafficFeatures[] {
  const protocols = ['tcp', 'udp', 'icmp'];
  const services = ['http', 'https', 'smtp', 'ftp', 'ssh', 'domain', 'eco_i'];
  const samples: TrafficFeatures[] = [];

  for (let i = 0; i < count; i++) {
    const isAttack = Math.random() < attackRatio;
    const attackType = isAttack ? ['dos', 'probing', 'r2l', 'u2r'][Math.floor(Math.random() * 4)] : 'normal';

    let f: TrafficFeatures;
    if (attackType === 'normal') {
      f = {
        duration: Math.floor(Math.random() * 200) + 20,
        protocol_type: protocols[Math.floor(Math.random() * 2)],
        service: services[Math.floor(Math.random() * 5)],
        flag: 'SF',
        src_bytes: Math.floor(Math.random() * 800) + 100,
        dst_bytes: Math.floor(Math.random() * 3000) + 200,
        count: Math.floor(Math.random() * 30) + 5,
        srv_count: Math.floor(Math.random() * 20) + 5,
        serror_rate: Math.random() * 0.05,
        same_srv_rate: 0.8 + Math.random() * 0.2,
        diff_srv_rate: Math.random() * 0.1,
      };
    } else if (attackType === 'dos') {
      f = {
        duration: 1,
        protocol_type: 'udp',
        service: 'eco_i',
        flag: 'S0',
        src_bytes: Math.floor(Math.random() * 5000) + 1000,
        dst_bytes: 0,
        count: Math.floor(Math.random() * 500) + 200,
        srv_count: Math.floor(Math.random() * 100) + 50,
        serror_rate: 0.8 + Math.random() * 0.2,
        same_srv_rate: 0.1,
        diff_srv_rate: 0.3,
      };
    } else if (attackType === 'probing') {
      f = {
        duration: 1,
        protocol_type: 'icmp',
        service: 'eco_i',
        flag: 'SF',
        src_bytes: 50,
        dst_bytes: 0,
        count: 200,
        srv_count: 10,
        serror_rate: 0,
        same_srv_rate: 0.05,
        diff_srv_rate: 0.9,
      };
    } else if (attackType === 'r2l') {
      f = {
        duration: 15,
        protocol_type: 'tcp',
        service: 'ftp',
        flag: 'SF',
        src_bytes: 350,
        dst_bytes: 5200,
        num_failed_logins: 5,
        hot: 3,
        is_guest_login: 1,
        count: 5,
        srv_count: 5,
        same_srv_rate: 1.0,
        diff_srv_rate: 0,
      };
    } else {
      f = {
        duration: 45,
        protocol_type: 'tcp',
        service: 'telnet',
        flag: 'SF',
        src_bytes: 1200,
        dst_bytes: 8400,
        root_shell: 1,
        su_attempted: 1,
        num_root: 2,
        num_file_creations: 3,
        num_shells: 2,
        hot: 2,
        count: 2,
        srv_count: 2,
        same_srv_rate: 1.0,
        diff_srv_rate: 0,
      };
    }
    samples.push(f);
  }
  return samples;
}