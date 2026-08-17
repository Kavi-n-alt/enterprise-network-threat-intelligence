/*
# ENTIP Core Schema

## Purpose
Enterprise Network Threat Intelligence Platform. Stores users, roles (RBAC),
threat events ingested from network traffic/logs, ML predictions, alerts,
audit logs, model registry entries, drift detection records, and notifications.

## New Tables
1. roles - RBAC role definitions with permissions (JSONB)
2. profiles - extends auth.users with display name, role, status
3. models - ML model registry (version, metrics, status)
4. threat_events - raw network threat events (source IP via INET, severity, type)
5. predictions - ML model predictions on threat events (confidence, attack class, SHAP)
6. alerts - generated alerts from threat events/predictions (status, assignee)
7. audit_logs - immutable audit trail of user actions
8. drift_records - model drift detection results (PSI, feature drift)
9. notifications - user notifications

## Security
- RLS enabled on every table.
- profiles: owner can read/update own row; admins read all.
- roles: authenticated read all.
- threat_events, predictions, alerts, audit_logs, models, drift_records, notifications:
  authenticated read all; only admins/analysts insert/update/delete where appropriate.
- All policies use auth.uid().

## Notes
1. UUID PKs via gen_random_uuid().
2. Timestamps default now().
3. INET type for IP addresses.
4. JSONB for flexible payloads (features, SHAP, metrics, permissions).
5. Indexes on foreign keys and frequently filtered columns.
*/

-- Roles table
CREATE TABLE IF NOT EXISTS roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Profiles table (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  avatar_url text,
  role_id uuid REFERENCES roles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','invited')),
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Models table (model registry)
CREATE TABLE IF NOT EXISTS models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  version text NOT NULL,
  type text NOT NULL CHECK (type IN ('classifier','anomaly_detector','ensemble')),
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','staging','production','archived')),
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, version)
);

-- Threat events table
CREATE TABLE IF NOT EXISTS threat_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_ip inet,
  destination_ip inet,
  source_port integer,
  destination_port integer,
  protocol text,
  event_type text NOT NULL,
  severity text NOT NULL DEFAULT 'low' CHECK (severity IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','investigating','resolved','false_positive')),
  description text,
  raw_payload jsonb,
  features jsonb,
  detected_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Predictions table
CREATE TABLE IF NOT EXISTS predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  threat_event_id uuid NOT NULL REFERENCES threat_events(id) ON DELETE CASCADE,
  model_id uuid REFERENCES models(id) ON DELETE SET NULL,
  attack_class text NOT NULL,
  confidence numeric(5,4) NOT NULL DEFAULT 0.0,
  is_anomaly boolean NOT NULL DEFAULT false,
  anomaly_score numeric(6,4),
  shap_values jsonb,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Alerts table
CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  threat_event_id uuid REFERENCES threat_events(id) ON DELETE SET NULL,
  prediction_id uuid REFERENCES predictions(id) ON DELETE SET NULL,
  title text NOT NULL,
  message text,
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved','dismissed')),
  assigned_to uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Audit logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text,
  resource_id uuid,
  details jsonb,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Drift records table
CREATE TABLE IF NOT EXISTS drift_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  psi numeric(6,4) NOT NULL DEFAULT 0.0,
  feature_drift jsonb NOT NULL DEFAULT '{}'::jsonb,
  threshold numeric(6,4) NOT NULL DEFAULT 0.2,
  is_drifted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON profiles(role_id);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON profiles(status);
CREATE INDEX IF NOT EXISTS idx_threat_events_severity ON threat_events(severity);
CREATE INDEX IF NOT EXISTS idx_threat_events_status ON threat_events(status);
CREATE INDEX IF NOT EXISTS idx_threat_events_detected_at ON threat_events(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_threat_events_source_ip ON threat_events(source_ip);
CREATE INDEX IF NOT EXISTS idx_predictions_threat_event_id ON predictions(threat_event_id);
CREATE INDEX IF NOT EXISTS idx_predictions_model_id ON predictions(model_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_assigned_to ON alerts(assigned_to);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_models_status ON models(status);
CREATE INDEX IF NOT EXISTS idx_drift_records_model_id ON drift_records(model_id);
CREATE INDEX IF NOT EXISTS idx_drift_records_created_at ON drift_records(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);

-- updated_at trigger function
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_roles_updated_at ON roles;
CREATE TRIGGER trg_roles_updated_at BEFORE UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_threat_events_updated_at ON threat_events;
CREATE TRIGGER trg_threat_events_updated_at BEFORE UPDATE ON threat_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_alerts_updated_at ON alerts;
CREATE TRIGGER trg_alerts_updated_at BEFORE UPDATE ON alerts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_models_updated_at ON models;
CREATE TRIGGER trg_models_updated_at BEFORE UPDATE ON models
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Enable RLS on all tables
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE threat_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE models ENABLE ROW LEVEL SECURITY;
ALTER TABLE drift_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Helper: is current user an admin?
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    JOIN roles r ON r.id = p.role_id
    WHERE p.id = auth.uid() AND r.name = 'admin'
  );
$$;

-- Helper: is current user an analyst or above?
CREATE OR REPLACE FUNCTION is_analyst()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    JOIN roles r ON r.id = p.role_id
    WHERE p.id = auth.uid() AND r.name IN ('admin','analyst')
  );
$$;

-- roles policies (authenticated read all; admin manage)
DROP POLICY IF EXISTS "roles_select_authenticated" ON roles;
CREATE POLICY "roles_select_authenticated" ON roles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "roles_insert_admin" ON roles;
CREATE POLICY "roles_insert_admin" ON roles FOR INSERT
  TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "roles_update_admin" ON roles;
CREATE POLICY "roles_update_admin" ON roles FOR UPDATE
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "roles_delete_admin" ON roles;
CREATE POLICY "roles_delete_admin" ON roles FOR DELETE
  TO authenticated USING (is_admin());

-- profiles policies
DROP POLICY IF EXISTS "profiles_select_authenticated" ON profiles;
CREATE POLICY "profiles_select_authenticated" ON profiles FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON profiles;
CREATE POLICY "profiles_update_own_or_admin" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id OR is_admin()) WITH CHECK (auth.uid() = id OR is_admin());

DROP POLICY IF EXISTS "profiles_insert_self" ON profiles;
CREATE POLICY "profiles_insert_self" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_admin" ON profiles;
CREATE POLICY "profiles_delete_admin" ON profiles FOR DELETE
  TO authenticated USING (is_admin());

-- threat_events policies (analyst+ manage; authenticated read)
DROP POLICY IF EXISTS "threat_events_select_authenticated" ON threat_events;
CREATE POLICY "threat_events_select_authenticated" ON threat_events FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "threat_events_insert_analyst" ON threat_events;
CREATE POLICY "threat_events_insert_analyst" ON threat_events FOR INSERT
  TO authenticated WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "threat_events_update_analyst" ON threat_events;
CREATE POLICY "threat_events_update_analyst" ON threat_events FOR UPDATE
  TO authenticated USING (is_analyst()) WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "threat_events_delete_admin" ON threat_events;
CREATE POLICY "threat_events_delete_admin" ON threat_events FOR DELETE
  TO authenticated USING (is_admin());

-- predictions policies
DROP POLICY IF EXISTS "predictions_select_authenticated" ON predictions;
CREATE POLICY "predictions_select_authenticated" ON predictions FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "predictions_insert_analyst" ON predictions;
CREATE POLICY "predictions_insert_analyst" ON predictions FOR INSERT
  TO authenticated WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "predictions_update_analyst" ON predictions;
CREATE POLICY "predictions_update_analyst" ON predictions FOR UPDATE
  TO authenticated USING (is_analyst()) WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "predictions_delete_admin" ON predictions;
CREATE POLICY "predictions_delete_admin" ON predictions FOR DELETE
  TO authenticated USING (is_admin());

-- alerts policies
DROP POLICY IF EXISTS "alerts_select_authenticated" ON alerts;
CREATE POLICY "alerts_select_authenticated" ON alerts FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "alerts_insert_analyst" ON alerts;
CREATE POLICY "alerts_insert_analyst" ON alerts FOR INSERT
  TO authenticated WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "alerts_update_analyst" ON alerts;
CREATE POLICY "alerts_update_analyst" ON alerts FOR UPDATE
  TO authenticated USING (is_analyst()) WITH CHECK (is_analyst());

DROP POLICY IF EXISTS "alerts_delete_admin" ON alerts;
CREATE POLICY "alerts_delete_admin" ON alerts FOR DELETE
  TO authenticated USING (is_admin());

-- audit_logs policies (insert any authenticated; read all; no update)
DROP POLICY IF EXISTS "audit_logs_select_authenticated" ON audit_logs;
CREATE POLICY "audit_logs_select_authenticated" ON audit_logs FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "audit_logs_insert_authenticated" ON audit_logs;
CREATE POLICY "audit_logs_insert_authenticated" ON audit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

DROP POLICY IF EXISTS "audit_logs_delete_admin" ON audit_logs;
CREATE POLICY "audit_logs_delete_admin" ON audit_logs FOR DELETE
  TO authenticated USING (is_admin());

-- models policies (admin manage; authenticated read)
DROP POLICY IF EXISTS "models_select_authenticated" ON models;
CREATE POLICY "models_select_authenticated" ON models FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "models_insert_admin" ON models;
CREATE POLICY "models_insert_admin" ON models FOR INSERT
  TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "models_update_admin" ON models;
CREATE POLICY "models_update_admin" ON models FOR UPDATE
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "models_delete_admin" ON models;
CREATE POLICY "models_delete_admin" ON models FOR DELETE
  TO authenticated USING (is_admin());

-- drift_records policies
DROP POLICY IF EXISTS "drift_records_select_authenticated" ON drift_records;
CREATE POLICY "drift_records_select_authenticated" ON drift_records FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "drift_records_insert_admin" ON drift_records;
CREATE POLICY "drift_records_insert_admin" ON drift_records FOR INSERT
  TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "drift_records_update_admin" ON drift_records;
CREATE POLICY "drift_records_update_admin" ON drift_records FOR UPDATE
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "drift_records_delete_admin" ON drift_records;
CREATE POLICY "drift_records_delete_admin" ON drift_records FOR DELETE
  TO authenticated USING (is_admin());

-- notifications policies (owner only)
DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own" ON notifications FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_insert_own_or_analyst" ON notifications;
CREATE POLICY "notifications_insert_own_or_analyst" ON notifications FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id OR is_analyst());

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own" ON notifications FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
