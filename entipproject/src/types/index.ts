export type Role = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role_id: string | null;
  status: 'active' | 'suspended' | 'invited';
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  role?: Role | null;
};

export type ThreatEvent = {
  id: string;
  source_ip: string | null;
  destination_ip: string | null;
  source_port: number | null;
  destination_port: number | null;
  protocol: string | null;
  event_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'new' | 'investigating' | 'resolved' | 'false_positive';
  description: string | null;
  raw_payload: Record<string, unknown> | null;
  features: Record<string, number> | null;
  detected_at: string;
  created_at: string;
  updated_at: string;
};

export type Prediction = {
  id: string;
  threat_event_id: string;
  model_id: string | null;
  attack_class: string;
  confidence: number;
  is_anomaly: boolean;
  anomaly_score: number | null;
  shap_values: Record<string, number> | null;
  explanation: string | null;
  created_at: string;
  threat_event?: ThreatEvent | null;
  model?: ModelRecord | null;
};

export type Alert = {
  id: string;
  threat_event_id: string | null;
  prediction_id: string | null;
  title: string;
  message: string | null;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved' | 'dismissed';
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  assignee?: Profile | null;
};

export type AuditLog = {
  id: string;
  user_id: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  details: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  user?: Profile | null;
};

export type ModelRecord = {
  id: string;
  name: string;
  version: string;
  type: 'classifier' | 'anomaly_detector' | 'ensemble';
  status: 'registered' | 'staging' | 'production' | 'archived';
  metrics: Record<string, number>;
  features: string[];
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type DriftRecord = {
  id: string;
  model_id: string;
  psi: number;
  feature_drift: Record<string, number>;
  threshold: number;
  is_drifted: boolean;
  created_at: string;
  model?: ModelRecord | null;
};

export type Notification = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string | null;
  read: boolean;
  created_at: string;
};
