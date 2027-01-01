import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const { rows: items } = await query("SELECT * FROM items ORDER BY created_at DESC");
    return NextResponse.json({
      exported_at: new Date().toISOString(),
      version: 1,
      item_count: items.length,
      items
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const items = Array.isArray(body?.items) ? body.items : [];

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Backup file contained no items to import." },
        { status: 400 }
      );
    }

    let importedCount = 0;

    for (const row of items) {
      if (!row?.id) continue;
      await query(
        `INSERT INTO items (
          id, status, front_photo, tag_photo, flaw_photo,
          attributes_json, search_queries_json, pricing_json, listing_copy_json,
          clarifications_json, closet, keywords_json, ai_model_photo
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          front_photo = EXCLUDED.front_photo,
          tag_photo = EXCLUDED.tag_photo,
          flaw_photo = EXCLUDED.flaw_photo,
          attributes_json = EXCLUDED.attributes_json,
          search_queries_json = EXCLUDED.search_queries_json,
          pricing_json = EXCLUDED.pricing_json,
          listing_copy_json = EXCLUDED.listing_copy_json,
          clarifications_json = EXCLUDED.clarifications_json,
          closet = EXCLUDED.closet,
          keywords_json = EXCLUDED.keywords_json,
          ai_model_photo = EXCLUDED.ai_model_photo`,
        [
          row.id,
          row.status || "draft",
          row.front_photo || null,
          row.tag_photo || null,
          row.flaw_photo || null,
          typeof row.attributes_json === "string"
            ? row.attributes_json
            : JSON.stringify(row.attributes || {}),
          typeof row.search_queries_json === "string"
            ? row.search_queries_json
            : JSON.stringify(row.search_queries || {}),
          typeof row.pricing_json === "string"
            ? row.pricing_json
            : JSON.stringify(row.pricing || {}),
          typeof row.listing_copy_json === "string"
            ? row.listing_copy_json
            : JSON.stringify(row.listing_copy || {}),
          typeof row.clarifications_json === "string"
            ? row.clarifications_json
            : JSON.stringify({}),
          row.closet || "Main Closet",
          typeof row.keywords_json === "string"
            ? row.keywords_json
            : JSON.stringify(row.keywords || []),
          row.ai_model_photo || null
        ]
      );
      importedCount++;
    }

    return NextResponse.json({ ok: true, importedCount });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}