-- Apply after reviewing duplicate active visits and duplicate prescriptions.
-- Existing duplicates must be resolved before these indexes can be created.
CREATE UNIQUE INDEX IF NOT EXISTS visits_one_active_per_patient_idx
ON visits (clinic_id, patient_id)
WHERE status IN ('waiting', 'calling', 'ready', 'consulting');

CREATE UNIQUE INDEX IF NOT EXISTS prescriptions_one_per_visit_idx
ON prescriptions (visit_id);

CREATE TABLE IF NOT EXISTS patient_deletion_audit (
  id SERIAL PRIMARY KEY,
  clinic_id INTEGER NOT NULL,
  patient_id INTEGER NOT NULL,
  patient_name TEXT NOT NULL,
  actor_id INTEGER NOT NULL,
  actor_name TEXT NOT NULL,
  deleted_at TIMESTAMP NOT NULL DEFAULT NOW()
);
