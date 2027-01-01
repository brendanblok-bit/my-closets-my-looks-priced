import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// Load .env.local manually for a standalone Node script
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

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "my-closets-my-looks-priced";
const R2_PUBLIC_URL = (
  process.env.R2_PUBLIC_URL || "https://pub-ae65adc8235b4b6b84e747ac657d034c.r2.dev"
).replace(/\/$/, "");

if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
  console.error("Missing R2 credentials in .env.local");
  process.exit(1);
}

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY
  }
});

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".png") return "image/png";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

async function uploadBuffer(buffer, key, contentType) {
  await r2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: contentType
    })
  );
  return `${R2_PUBLIC_URL}/${key}`;
}

async function uploadLocalFile(webPath, itemId) {
  const relativePath = webPath.replace(/^\/+/, "");
  const fullPath = path.join(process.cwd(), "public", relativePath);
  if (!fs.existsSync(fullPath)) {
    console.warn(`File not found, skipping: ${fullPath}`);
    return null;
  }
  const buffer = fs.readFileSync(fullPath);
  const contentType = getContentType(fullPath);
  const filename = path.basename(fullPath);
  const key = `items/${itemId}/${filename}`;
  return uploadBuffer(buffer, key, contentType);
}

async function uploadDataUrl(dataUrl, itemId) {
  const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) return null;
  const contentType = matches[1];
  const buffer = Buffer.from(matches[2], "base64");
  const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "webp";
  const key = `items/${itemId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  return uploadBuffer(buffer, key, contentType);
}

const db = new Database(path.join(process.cwd(), "closet.db"));
const rows = db
  .prepare("SELECT id, front_photo, tag_photo, flaw_photo, ai_model_photo FROM items")
  .all();
const photoCols = ["front_photo", "tag_photo", "flaw_photo", "ai_model_photo"];

let uploaded = 0;

for (const row of rows) {
  for (const col of photoCols) {
    const val = row[col];
    if (typeof val !== "string" || !val || val.startsWith("http")) continue;

    let url = null;
    if (val.startsWith("data:")) {
      url = await uploadDataUrl(val, row.id);
    } else if (val.startsWith("/")) {
      url = await uploadLocalFile(val, row.id);
    }

    if (url) {
      db.prepare(`UPDATE items SET ${col} = ? WHERE id = ?`).run(url, row.id);
      uploaded += 1;
      console.log(`Uploaded ${row.id} (${col}) -> ${url}`);
    }
  }
}

console.log(`Done! Migrated ${uploaded} photo(s) to Cloudflare R2.`);