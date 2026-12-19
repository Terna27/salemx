BEGIN;
CREATE TABLE IF NOT EXISTS ad_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT true,
 daily_limit integer NOT NULL DEFAULT 3 CHECK(daily_limit BETWEEN 1 AND 100),
 cooldown_minutes integer NOT NULL DEFAULT 30 CHECK(cooldown_minutes BETWEEN 1 AND 1440),
 updated_by bigint REFERENCES users(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ad_policy(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS ad_exposure_history ON ad_delivery_events(user_id,created_at DESC) WHERE event_type='impression';
COMMIT;
