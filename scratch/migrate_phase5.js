const { neon } = require("@neondatabase/serverless");
const dotenv = require("dotenv");
const path = require("path");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function run() {
  const sql = neon(process.env.DATABASE_URL);
  await sql`ALTER TABLE patients ADD COLUMN IF NOT EXISTS birth_date text;`;
  console.log("PHASE_5_BIRTHDATE_OK");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
