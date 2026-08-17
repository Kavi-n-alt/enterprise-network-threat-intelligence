/*
# Welcome notification trigger

## Purpose
When a new profile row is created (on signup), automatically insert a welcome
notification so the user sees something in their notifications inbox immediately.

## Changes
- New function `create_welcome_notification()` that inserts into notifications.
- Trigger `trg_profiles_welcome_notification` AFTER INSERT on profiles.
*/

CREATE OR REPLACE FUNCTION create_welcome_notification()
RETURNS trigger AS $$
BEGIN
  INSERT INTO notifications (user_id, type, title, message, read, created_at)
  VALUES (NEW.id, 'system', 'Welcome to ENTIP', 'Your account is ready. Start monitoring threats from the SOC dashboard.', false, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_profiles_welcome_notification ON profiles;
CREATE TRIGGER trg_profiles_welcome_notification
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION create_welcome_notification();
