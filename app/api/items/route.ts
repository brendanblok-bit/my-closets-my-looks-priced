import { NextResponse } from "next/server";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const { rows } = await query("SELECT * FROM items ORDER BY created_at DESC");
    const items = rows.map((r: any) => ({
      ...r,
      attributes: JSON.parse(r.attributes_json || "{}"),
      search_queries: JSON.parse(r.search_queries_json || "{}"),
      pricing: JSON.parse(r.pricing_json || "{}"),
      listing_copy: JSON.parse(r.listing_copy_json || "{}"),
      keywords: JSON.parse(r.keywords_json || "[]"),
      borrowed_by: r.borrowed_by || "",
      listing_sites: JSON.parse(r.listing_sites_json || "[]")
    }));
    return NextResponse.json(items);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}