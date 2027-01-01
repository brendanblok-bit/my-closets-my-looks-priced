import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    if (body.status !== undefined) {
      await query("UPDATE items SET status = $1 WHERE id = $2", [body.status, id]);
    }

    if (body.closet !== undefined) {
      await query("UPDATE items SET closet = $1 WHERE id = $2", [
        String(body.closet).trim() || "Primary Walk-In",
        id
      ]);
    }

    if (body.keywords !== undefined) {
      const normalized = Array.isArray(body.keywords)
        ? body.keywords.map((k: string) => String(k).trim()).filter(Boolean)
        : String(body.keywords)
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean);
      await query("UPDATE items SET keywords_json = $1 WHERE id = $2", [
        JSON.stringify(normalized),
        id
      ]);
    }

    if (body.borrowed_by !== undefined) {
      await query("UPDATE items SET borrowed_by = $1 WHERE id = $2", [
        String(body.borrowed_by || "").trim(),
        id
      ]);
    }

    if (body.listing_sites !== undefined) {
      const normalizedSites = Array.isArray(body.listing_sites)
        ? body.listing_sites.map((s: string) => String(s).trim()).filter(Boolean)
        : String(body.listing_sites)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
      await query("UPDATE items SET listing_sites_json = $1 WHERE id = $2", [
        JSON.stringify(normalizedSites),
        id
      ]);
    }

    if (body.item_type !== undefined) {
      const { rows } = await query<{ attributes_json?: string }>(
        "SELECT attributes_json FROM items WHERE id = $1",
        [id]
      );
      const row = rows[0];
      if (row) {
        const attrs = JSON.parse(row.attributes_json || "{}");
        attrs.item_type = body.item_type;
        await query("UPDATE items SET attributes_json = $1 WHERE id = $2", [
          JSON.stringify(attrs),
          id
        ]);
      }
    }

    return NextResponse.json({ ok: true, id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await query("DELETE FROM items WHERE id = $1", [id]);
    return NextResponse.json({ ok: true, id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}