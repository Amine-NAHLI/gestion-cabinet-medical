const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);

  console.log("Applying Phase 3 migrations...");

  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_substitute boolean DEFAULT false NOT NULL;`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS substitute_start_date timestamp;`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS substitute_end_date timestamp;`;
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS substitute_permissions json;`;

  await sql`ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS custom_pathologies json;`;
  await sql`ALTER TABLE patients ADD COLUMN IF NOT EXISTS pathologies json;`;

  await sql`ALTER TABLE visits ADD COLUMN IF NOT EXISTS performed_by_user_id integer;`;
  await sql`ALTER TABLE visits ADD COLUMN IF NOT EXISTS performed_by_name text;`;
  await sql`ALTER TABLE visits ADD COLUMN IF NOT EXISTS is_performed_by_substitute boolean DEFAULT false NOT NULL;`;

  console.log("PHASE_3_MIGRATION_OK");
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
