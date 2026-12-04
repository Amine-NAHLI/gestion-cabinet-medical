import dotenv from "dotenv";
import { sql } from "drizzle-orm";

dotenv.config({ path: ".env" });

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL absent");
  const { db } = await import("../db/index");
  const apply = process.argv.includes("--apply");
  const verify = process.argv.includes("--verify");

  const active = await db.execute(sql`
    SELECT clinic_id, patient_id, count(*)::int AS count,
      array_agg(id ORDER BY id) AS ids
    FROM visits
    WHERE status IN ('waiting', 'calling', 'ready', 'consulting')
    GROUP BY clinic_id, patient_id HAVING count(*) > 1
    LIMIT 50
  `);
  const prescriptions = await db.execute(sql`
    SELECT visit_id, count(*)::int AS count, array_agg(id ORDER BY id) AS ids
    FROM prescriptions
    GROUP BY visit_id HAVING count(*) > 1
    LIMIT 50
  `);

  console.log("Doublons de visites actives :", active.rows.length);
  console.log("Doublons d'ordonnances :", prescriptions.rows.length);
  if (active.rows.length) console.log("Visites à examiner :", active.rows);
  if (prescriptions.rows.length) console.log("Ordonnances à examiner :", prescriptions.rows);
  if (active.rows.length || prescriptions.rows.length) {
    console.log("Migration arrêtée : aucun dossier n'a été modifié.");
    process.exitCode = 2;
    return;
  }
  if (!apply && !verify) {
    console.log("Précontrôle terminé. Relancer avec --apply pour créer les contraintes.");
    return;
  }

  if (apply) {
    await db.execute(sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS visits_one_active_per_patient_idx
    ON visits (clinic_id, patient_id)
    WHERE status IN ('waiting', 'calling', 'ready', 'consulting')`));
    await db.execute(sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS prescriptions_one_per_visit_idx
    ON prescriptions (visit_id)`));
    await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS patient_deletion_audit (
    id SERIAL PRIMARY KEY, clinic_id INTEGER NOT NULL, patient_id INTEGER NOT NULL,
    patient_name TEXT NOT NULL, actor_id INTEGER NOT NULL, actor_name TEXT NOT NULL,
    deleted_at TIMESTAMP NOT NULL DEFAULT NOW()
  )`));
  }

  const indexes = await db.execute(sql`
    SELECT indexname, indexdef FROM pg_indexes
    WHERE schemaname = current_schema()
      AND indexname IN ('visits_one_active_per_patient_idx', 'prescriptions_one_per_visit_idx')
    ORDER BY indexname
  `);
  const audit = await db.execute(sql`SELECT to_regclass('patient_deletion_audit') AS table_name`);
  const indexMap = new Map(indexes.rows.map((row) => [String(row.indexname), String(row.indexdef)]));
  const visitIndex = indexMap.get("visits_one_active_per_patient_idx") || "";
  const prescriptionIndex = indexMap.get("prescriptions_one_per_visit_idx") || "";
  const auditColumns = await db.execute(sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'patient_deletion_audit'
  `);
  const columnNames = new Set(auditColumns.rows.map((row) => String(row.column_name)));
  if (indexes.rows.length !== 2 || !visitIndex.includes("UNIQUE INDEX") ||
      !visitIndex.includes("(clinic_id, patient_id)") || !visitIndex.includes("status") ||
      !prescriptionIndex.includes("UNIQUE INDEX") || !prescriptionIndex.includes("(visit_id)") ||
      !audit.rows[0]?.table_name ||
      ["clinic_id", "patient_id", "patient_name", "actor_id", "actor_name", "deleted_at"]
        .some((column) => !columnNames.has(column))) {
    throw new Error("Migration incomplète : vérifiez les index et la table d'audit.");
  }
  console.log("Migration appliquée et vérifiée :", indexes.rows.map((row) => row.indexname));
  console.log("Table d'audit :", audit.rows[0].table_name);
}

main().catch((error) => {
  console.error("Migration échouée :", error instanceof Error ? error.message : error);
  if (error instanceof Error && error.cause instanceof Error) {
    console.error("Cause :", error.cause.message);
  }
  process.exitCode = 1;
});
