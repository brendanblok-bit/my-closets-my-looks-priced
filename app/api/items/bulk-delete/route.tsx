import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { ids } = await req.json();
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "No item IDs provided" }, { status: 400 });
    }

    await query("DELETE FROM items WHERE id = ANY($1::text[])", [ids]);

    return NextResponse.json({ ok: true, deletedCount: ids.length });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}