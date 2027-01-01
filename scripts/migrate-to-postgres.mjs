import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import pg from "pg";

const { Pool } = pg;

// Load .env.local manually
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL in .env.local");
  process.exit(1);
}

const sqlite = new Database(path.join(process.cwd(), "closet.db"));
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  console.log("Creating tables in Supabase Postgres...");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      status TEXT DEFAULT 'draft',
      front_photo TEXT,
      tag_photo TEXT,
      flaw_photo TEXT,
      attributes_json TEXT,
      search_queries_json TEXT,
      pricing_json TEXT,
      listing_copy_json TEXT,
      clarifications_json TEXT DEFAULT '{}',
      closet TEXT DEFAULT 'Main Closet',
      keywords_json TEXT DEFAULT '[]',
      ai_model_photo TEXT,
      try_on_count INTEGER DEFAULT 0,
      try_on_ref_index INTEGER DEFAULT 0,
      priced_at TEXT,
      pricing_sources TEXT,
      borrowed_by TEXT DEFAULT '',
      listing_sites_json TEXT DEFAULT '[]',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS account_credits (
      id TEXT PRIMARY KEY,
      credits_remaining INTEGER DEFAULT 50,
      monthly_allowance INTEGER DEFAULT 50,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const credits = sqlite.prepare("SELECT * FROM account_credits").all();
  for (const row of credits) {
    await pool.query(
      `INSERT INTO account_credits (id, credits_remaining, monthly_allowance, updated_at)
       VALUES ($1, $2, $3, COALESCE($4::timestamptz, CURRENT_TIMESTAMP))
       ON CONFLICT (id) DO UPDATE SET
         credits_remaining = EXCLUDED.credits_remaining,
         monthly_allowance = EXCLUDED.monthly_allowance,
         updated_at = EXCLUDED.updated_at`,
      [row.id, row.credits_remaining, row.monthly_allowance, row.updated_at || null]
    );
  }
  console.log(`Migrated ${credits.length} account_credits row(s).`);

  const items = sqlite.prepare("SELECT * FROM items").all();
  for (const row of items) {
    await pool.query(
      `INSERT INTO items (
        id, status, front_photo, tag_photo, flaw_photo,
        attributes_json, search_queries_json, pricing_json, listing_copy_json,
        clarifications_json, closet, keywords_json, ai_model_photo,
        try_on_count, try_on_ref_index, priced_at, pricing_sources,
        borrowed_by, listing_sites_json, created_at
      ) VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15, $16, $17,
        $18, $19, COALESCE($20::timestamptz, CURRENT_TIMESTAMP)
      )
      ON CONFLICT (id) DO NOTHING`,
      [
        row.id,
        row.status ?? "draft",
        row.front_photo ?? null,
        row.tag_photo ?? null,
        row.flaw_photo ?? null,
        row.attributes_json ?? "{}",
        row.search_queries_json ?? "{}",
        row.pricing_json ?? "{}",
        row.listing_copy_json ?? "{}",
        row.clarifications_json ?? "{}",
        row.closet ?? "Main Closet",
        row.keywords_json ?? "[]",
        row.ai_model_photo ?? null,
        row.try_on_count ?? 0,
        row.try_on_ref_index ?? 0,
        row.priced_at ?? null,
        row.pricing_sources ?? null,
        row.borrowed_by ?? "",
        row.listing_sites_json ?? "[]",
        row.created_at ?? null
      ]
    );
  }
  console.log(`Migrated ${items.length} item(s) to Supabase Postgres.`);

  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});