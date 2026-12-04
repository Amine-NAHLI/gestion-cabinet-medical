const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);

  console.log("Checking clinic_settings columns...");

  await sql`
    ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS prescription_paper_type text DEFAULT 'blank';
  `;
  await sql`
    ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS prescription_paper_size text DEFAULT 'a5';
  `;
  await sql`
    ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS secretary_permissions json;
  `;

  console.log("CLINIC_SETTINGS_MIGRATION_OK");
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
