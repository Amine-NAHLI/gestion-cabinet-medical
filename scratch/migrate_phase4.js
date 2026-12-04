const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);

  console.log("Applying Phase 4 migrations...");

  // 1. Ajouter prescription_print_options sur clinic_settings
  await sql`ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS prescription_print_options json;`;

  // 2. Ajouter has_seen_update_announcement avec DEFAULT false pour tous les utilisateurs EXISTANTS
  //    puis basculer le DEFAULT à true pour tous les FUTURS utilisateurs !
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS has_seen_update_announcement boolean DEFAULT false NOT NULL;`;
  await sql`ALTER TABLE users ALTER COLUMN has_seen_update_announcement SET DEFAULT true;`;

  console.log("PHASE_4_MIGRATION_OK");
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
