const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);

  console.log("Applying migrations...");

  await sql`
    ALTER TABLE clinics ADD COLUMN IF NOT EXISTS prescription_paper_type text DEFAULT 'blank';
  `;
  await sql`
    ALTER TABLE clinics ADD COLUMN IF NOT EXISTS prescription_paper_size text DEFAULT 'a5';
  `;
  await sql`
    ALTER TABLE clinics ADD COLUMN IF NOT EXISTS secretary_permissions json;
  `;

  await sql`
    ALTER TABLE visits ADD COLUMN IF NOT EXISTS biological_tests json;
  `;
  await sql`
    ALTER TABLE visits ADD COLUMN IF NOT EXISTS radiological_tests json;
  `;
  await sql`
    ALTER TABLE visits ADD COLUMN IF NOT EXISTS consultation_fee decimal(10, 2);
  `;
  await sql`
    ALTER TABLE visits ADD COLUMN IF NOT EXISTS consultation_is_refundable boolean DEFAULT true;
  `;
  await sql`
    ALTER TABLE visits ADD COLUMN IF NOT EXISTS additional_acts json;
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS custom_clinical_tests (
      id serial PRIMARY KEY,
      clinic_id integer REFERENCES clinics(id) ON DELETE CASCADE,
      type text NOT NULL,
      category text,
      name text NOT NULL,
      default_instructions text,
      created_at timestamp DEFAULT now() NOT NULL
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS prescription_templates (
      id serial PRIMARY KEY,
      clinic_id integer REFERENCES clinics(id) ON DELETE CASCADE,
      name text NOT NULL,
      disease text,
      diagnosis text,
      medicines json NOT NULL,
      biological_tests json,
      radiological_tests json,
      notes text,
      created_at timestamp DEFAULT now() NOT NULL
    );
  `;

  console.log("MIGRATION_SUCCESSFUL");
}

run().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
