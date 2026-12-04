const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);
  await sql`ALTER TABLE clinic_settings ADD COLUMN IF NOT EXISTS custom_additional_acts json;`;
  console.log("PHASE_6_CUSTOM_ACTS_OK");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
