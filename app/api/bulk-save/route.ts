import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import crypto from "crypto";
import { query } from "@/lib/db";
import { uploadBufferToR2, uploadDataUrlToR2 } from "@/lib/r2";

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".png") return "image/png";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

async function ensureR2Url(
  photo: string | null | undefined,
  itemId: string
): Promise<string | null> {
  if (!photo) return null;
  if (photo.startsWith("http://") || photo.startsWith("https://")) {
    return photo;
  }
  if (photo.startsWith("data:")) {
    return uploadDataUrlToR2(photo, `items/${itemId}`);
  }
  if (photo.startsWith("/")) {
    const relativePath = photo.replace(/^\/+/, "");
    const fullPath = path.join(process.cwd(), "public", relativePath);
    if (!existsSync(fullPath)) return photo;
    const buffer = await readFile(fullPath);
    const contentType = getMimeType(fullPath);
    const filename = path.basename(fullPath);
    return uploadBufferToR2(buffer, `items/${itemId}/${filename}`, contentType);
  }
  return photo;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      front_photo,
      tag_photo,
      flaw_photo,
      attributes,
      pricing,
      listing_copy,
      clarification_question,
      clarification_answer,
      closet,
      keywords
    } = body;

    const itemId = `item_${crypto.randomBytes(4).toString("hex")}`;

    const [frontUrl, tagUrl, flawUrl] = await Promise.all([
      ensureR2Url(front_photo, itemId),
      ensureR2Url(tag_photo, itemId),
      ensureR2Url(flaw_photo, itemId)
    ]);

    const updatedDescription = clarification_answer
      ? `${listing_copy?.description || ""}\n\nNote: ${clarification_answer}`.trim()
      : listing_copy?.description || "";

    const normalizedKeywords = Array.isArray(keywords)
      ? keywords.map((k: string) => String(k).trim()).filter(Boolean)
      : typeof keywords === "string"
      ? keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean)
      : [];

    await query(
      `INSERT INTO items (
        id, front_photo, tag_photo, flaw_photo,
        attributes_json, search_queries_json, pricing_json, listing_copy_json, clarifications_json,
        closet, keywords_json
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        itemId,
        frontUrl,
        tagUrl,
        flawUrl,
        JSON.stringify(attributes || {}),
        JSON.stringify({
          exact: `${attributes?.brand || ""} ${attributes?.item_type || ""} ${attributes?.color || ""} ${attributes?.size || ""}`.trim(),
          comparable: `${attributes?.brand || ""} ${attributes?.item_type || ""}`.trim()
        }),
        JSON.stringify(pricing || {}),
        JSON.stringify({
          ebay_title_80: `${attributes?.brand || ""} ${attributes?.item_type || ""} Men's ${attributes?.size || ""} ${attributes?.color || ""}`.trim(),
          description: updatedDescription
        }),
        JSON.stringify({
          question: clarification_question || null,
          answer: clarification_answer || null,
          saved_at: new Date().toISOString()
        }),
        String(closet || "Main Closet").trim() || "Main Closet",
        JSON.stringify(normalizedKeywords)
      ]
    );

    return NextResponse.json({
      ok: true,
      id: itemId,
      front_photo: frontUrl,
      tag_photo: tagUrl,
      flaw_photo: flawUrl
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}