import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { ids, item_type } = await req.json();
    if (!Array.isArray(ids) || ids.length === 0 || !item_type) {
      return NextResponse.json(
        { error: "Item IDs and target category are required" },
        { status: 400 }
      );
    }

    for (const id of ids) {
      const { rows } = await query<{ attributes_json?: string }>(
        "SELECT attributes_json FROM items WHERE id = $1",
        [id]
      );
      const row = rows[0];
      if (!row) continue;
      const attrs = JSON.parse(row.attributes_json || "{}");
      attrs.item_type = item_type;
      await query("UPDATE items SET attributes_json = $1 WHERE id = $2", [
        JSON.stringify(attrs),
        id
      ]);
    }

    return NextResponse.json({ ok: true, movedCount: ids.length, item_type });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}